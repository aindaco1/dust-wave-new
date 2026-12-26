import { normalizeRecipients } from '../../../shared/dust-wave-platform/packages/form-core/src/contract.js';
import { fail, id } from './domain.js';
import { bodyJson, json, localMode, requestLimit, requireAdmin } from './security.js';
import { loadUsers, requireSuperAdmin } from './users.js';
import { placements, surveyReport } from '../../../src/js/community/placements.js';
import { definitionIssues, localizeForm } from '../../../src/js/community/form-model.js';

const states = ['new','read','archived','spam'];
const uuid = /^[a-f0-9-]{36}$/;
export const defaultRecipients = ['alonso@dustwave.xyz'];
async function adminAddresses(db) {
  return (await loadUsers(db)).users.filter(user=>user.role==='super_admin').map(user=>user.email);
}
function audit(db,actor,action,revision,guard='',params=[]) {
  return db.prepare(`INSERT INTO community_audit(id,actor,action,revision,created_at) SELECT ?,?,?,?,? ${guard}`)
    .bind(id(),actor,action,revision,Date.now(),...params);
}

async function formDetails(db,formId) {
  const row=await db.prepare('SELECT id,draft,revision,live,state FROM forms WHERE id=?').bind(formId).first();
  if (!row) fail('not_found',404);
  const history=await db.prepare('SELECT version,created FROM form_versions WHERE form_id=? ORDER BY version DESC LIMIT 50').bind(formId).all();
  const slots=await db.prepare('SELECT s.*, f.name AS form_name FROM form_slots s LEFT JOIN forms f ON f.id=s.form_id').all();
  return {...row,draft:JSON.parse(row.draft),versions:history.results,slots:slots.results};
}

async function validateDraft(db,draft,publish) {
  const recipients=normalizeRecipients(draft?.recipients);
  if (!recipients) fail('form_recipient',422);
  const normalized={...draft,recipients};
  // Only the server can classify addresses at publication. Existing admin
  // recipients keep their directory revocation check on every retry.
  delete normalized.externalRecipients;
  const issues=definitionIssues(normalized,publish);
  if (issues.length) fail(issues[0],422);
  if (publish) {
    const admins=await adminAddresses(db);
    normalized.externalRecipients=recipients.filter(address=>!admins.includes(address));
  }
  const value=JSON.stringify(normalized);
  if (new TextEncoder().encode(value).length>60000) fail('file_too_large',413);
  return value;
}

export async function createForm(db,draft,actor) {
  const formId=id(), value=await validateDraft(db,draft,false);
  await db.batch([
    db.prepare("INSERT INTO forms(id,name,draft,revision,state,mutation,updated) VALUES (?,?,?,1,'draft',?,?)")
      .bind(formId,draft.name,value,id(),Date.now()),
    audit(db,actor,'form:create:'+formId,1)
  ]);
  return {id:formId};
}

export async function updateForm(db,formId,data,actor) {
  const {action,revision,slot,slotRevision}=data;
  const current=await db.prepare('SELECT * FROM forms WHERE id=?').bind(formId).first();
  if (!current) fail('not_found',404);
  if (revision!==current.revision) fail('form_changed',409);
  const publishing=action==='publish', placing=publishing && Boolean(slot);
  let draft=JSON.parse(current.draft), state=current.state, live=current.live;
  if (action==='restore') {
    if (!Number.isSafeInteger(data.version)) fail('invalid_fields');
    const old=await db.prepare('SELECT definition FROM form_versions WHERE form_id=? AND version=?').bind(formId,data.version).first();
    if (!old) fail('not_found',404);
    draft=JSON.parse(old.definition);
    if (state==='archived') state='draft';
  } else if (publishing || action==='save') {
    draft=data.draft;
    if (publishing) {
      if (placing && (typeof slot!=='string' || !Number.isSafeInteger(slotRevision))) fail('invalid_fields');
      live=revision+1;
      state='live';
    } else if (state==='archived') state='draft';
  } else if (action==='pause' && state==='live') state='paused';
  else if (action==='resume' && state==='paused') state='live';
  else if (action==='archive') state='archived';
  else fail('invalid_fields');

  // Revoking a recipient must never block an emergency pause or archive.
  const value=publishing || action==='save' ? await validateDraft(db,draft,publishing) : JSON.stringify(draft);
  // A move checks both page revisions in the same compare-and-swap.
  const release=publishing && data.release;
  if (placing && !Object.hasOwn(placements,slot)) fail('form_changed',409);
  if (release && (typeof release.name!=='string' || !Object.hasOwn(placements,release.name) ||
    release.name===slot || !Number.isSafeInteger(release.revision))) fail('invalid_fields');
  const conditions=[], params=[];
  if (placing) {
    conditions.push('EXISTS(SELECT 1 FROM form_slots WHERE name=? AND revision=?)');
    params.push(slot,slotRevision);
    conditions.push('NOT EXISTS(SELECT 1 FROM form_slots WHERE form_id=? AND name NOT IN (?,?))');
    params.push(formId,slot,release?.name||slot);
  }
  if (release) {
    conditions.push('EXISTS(SELECT 1 FROM form_slots WHERE form_id=? AND name=? AND revision=?)');
    params.push(formId,release.name,release.revision);
  }
  const mutation=id(), now=Date.now();
  // Only this successful compare-and-swap can authorize the following writes.
  const guard='WHERE EXISTS(SELECT 1 FROM forms WHERE id=? AND mutation=?)';
  const proof=[formId,mutation];
  const statements=[db.prepare(`UPDATE forms SET name=?,draft=?,revision=revision+1,live=?,state=?,mutation=?,updated=?
    WHERE id=? AND revision=? ${conditions.map(sql=>' AND '+sql).join('')}`)
    .bind(draft.name,value,live,state,mutation,now,formId,revision,...params)];
  if (publishing) statements.push(db.prepare(`INSERT INTO form_versions(form_id,version,definition,created)
    SELECT ?,?,?,? ${guard}`).bind(formId,live,value,now,...proof));
  if (release) statements.push(db.prepare(`UPDATE form_slots SET form_id=NULL, revision=revision+1 ${guard} AND name=?`)
    .bind(...proof,release.name));
  if (placing) statements.push(db.prepare(`UPDATE form_slots SET form_id=?, revision=revision+1 ${guard} AND name=?`)
    .bind(formId,...proof,slot));
  if (action==='archive') statements.push(db.prepare(`UPDATE form_slots SET form_id=NULL,revision=revision+1 ${guard} AND form_id=?`)
    .bind(...proof,formId));
  statements.push(audit(db,actor,'form:'+action+':'+formId,revision+1,guard,proof));
  const [saved]=await db.batch(statements);
  if (!saved.meta.changes) fail('form_changed',409);
  return {id:formId,revision:revision+1};
}

async function inbox(db,formId,params) {
  const clauses=['form_id=?','expires>?'],args=[formId,Date.now()];
  const filter=params.get('status');
  if (filter) {
    if (!states.includes(filter)) fail('invalid_fields');
    clauses.push('status=?');args.push(filter);
  }
  for (const [param,comparison] of [['from','>='],['until','<']]) {
    if (!params.has(param)) continue;
    const time=Number(params.get(param));
    if (!Number.isSafeInteger(time)) fail('invalid_fields');
    clauses.push('created '+comparison+' ?');args.push(time);
  }
  if (params.has('cursor')) {
    const [date,key]=params.get('cursor').split('.');
    if (!uuid.test(key) || !Number.isSafeInteger(Number(date))) fail('invalid_fields');
    clauses.push('(created,id)<(?,?)');args.push(Number(date),key);
  }
  const rows=await db.prepare(`SELECT id,language,status,created,version,
    (SELECT group_concat(DISTINCT status) FROM form_mail WHERE record_id=form_entries.id) AS mail
    FROM form_entries WHERE ${clauses.join(' AND ')} ORDER BY created DESC,id DESC LIMIT 26`).bind(...args).all();
  const entries=rows.results.slice(0,25), last=entries.at(-1);
  return {entries,next:rows.results.length>25?last.created+'.'+last.id:null};
}

async function entry(db,formId,key,request,actor,local) {
  const row=await db.prepare(`SELECT e.*,v.definition FROM form_entries e JOIN form_versions v
    ON e.form_id=v.form_id AND e.version=v.version WHERE e.form_id=? AND e.id=? AND expires>?`)
    .bind(formId,key,Date.now()).first();
  if (!row) fail('not_found',404);
  if (request.method==='POST') {
    const {status}=await bodyJson(request);
    if (!states.includes(status) && status!=='delete') fail('invalid_fields');
    const change=status==='delete'?db.prepare('DELETE FROM form_entries WHERE id=?').bind(key)
      :db.prepare('UPDATE form_entries SET status=? WHERE id=?').bind(status,key);
    await db.batch([change,audit(db,actor,'entry:'+status+':'+key,row.version)]);
    return json({ok:true});
  }
  const definition=JSON.parse(row.definition);
  const mail=await db.prepare(`SELECT recipient,status,attempts,last_error ${local?",json_extract(payload,'$.text') AS preview":''} FROM form_mail WHERE record_id=?`).bind(key).all();
  const answers=JSON.parse(row.answers);
  const report=row.slot==='survey'?surveyReport(definition.fields,answers):undefined;
  return json({id:key,slot:row.slot,report,version:row.version,created:row.created,status:row.status,language:row.language,
    fields:localizeForm(definition,row.language).fields,answers,replyTo:definition.replyTo,mail:mail.results});
}

export async function formAdmin(request,env,route) {
  const session=await requireAdmin(request,env);
  requireSuperAdmin(session);
  const db=env.COMMUNITY_DB, post=request.method==='POST';
  if (!post && request.method!=='GET') fail('method_not_allowed',405);
  if (post) await requestLimit(request,env,'form-admin',120,300);
  const match=route.match(/^\/admin\/forms(?:\/([a-f0-9-]{36})(?:\/(entries)(?:\/([a-f0-9-]{36}))?)?)?$/);
  if (!match) fail('not_found',404);
  const [,formId,entries,key]=match;
  if (key) return entry(db,formId,key,request,session.email,localMode(env));
  if (entries && !post) return json(await inbox(db,formId,new URL(request.url).searchParams));
  if (entries) fail('method_not_allowed',405);
  if (post) {
    const data=await bodyJson(request,65536);
    return json(formId ? await updateForm(db,formId,data,session.email) : await createForm(db,data.draft,session.email));
  }
  if (formId) return json(await formDetails(db,formId));
  const result=await db.prepare(`SELECT f.id,f.name,f.state,f.live,f.revision,
    (SELECT group_concat(name) FROM form_slots WHERE form_id=f.id) AS slots,
    count(e.id) AS total, count(CASE WHEN e.status='new' THEN 1 END) AS unread,
    coalesce(sum(m.queued),0) AS queued, coalesce(sum(m.issues),0) AS issues
    FROM forms f LEFT JOIN form_entries e ON e.form_id=f.id AND e.expires>?
    LEFT JOIN (SELECT record_id, sum(status IN ('pending','sending')) AS queued,
      sum(status IN ('failed','uncertain')) AS issues FROM form_mail GROUP BY record_id) m ON m.record_id=e.id
    GROUP BY f.id ORDER BY f.updated DESC`).bind(Date.now()).all();
  return json({forms:result.results,defaultRecipients,local:env.APP_MODE==='local'});
}
