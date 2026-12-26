import { sha256Hex } from '@dustwave/worker-core/crypto';
import { createOutboxJobId, stableOutboxStringify } from '@dustwave/worker-core/outbox';
import { prepareResendEmail } from '@dustwave/worker-core/email';
import { verifyTurnstile } from '@dustwave/worker-core/turnstile';
import { localizeForm, validateAnswers } from '../../../src/js/community/form-model.js';
import { completion, displayAnswer, placements } from '../../../src/js/community/placements.js';
import { fail, id, locale } from './domain.js';
import { bodyJson, json, localMode, requestLimit, siteOrigin, verifyOrigin } from './security.js';
import { rateLimit } from './repository.js';
import { findAdmin } from './users.js';
import { drainEmails } from './delivery.js';
import { communityNotice } from './notice.js';
import { formAdmin } from './form-admin.js';

const retention=90*86400000;
const actionFor=formId=>'form_'+formId.replaceAll('-','').slice(0,24);
const simulate=env=>localMode(env) && env.LOCAL_CHALLENGE_BYPASS==='true';

async function live(db,slot) {
  const row=await db.prepare(`SELECT f.id,f.state,f.live AS version,v.definition FROM form_slots s
    JOIN forms f ON f.id=s.form_id JOIN form_versions v ON v.form_id=f.id AND v.version=f.live WHERE s.name=?`).bind(slot).first();
  if (!row) fail('not_found',404);
  if (row.state!=='live') fail('form_closed',410);
  return {...row,definition:JSON.parse(row.definition)};
}

const headings = {contact:'Contact inquiry', 'branded-content':'Branded Content inquiry', survey:'Survey response'};

function formNotice(env,slot,definition,language,values,key) {
  const detail=localizeForm(definition,language).fields
    .filter(f=>definition.include.includes(f.id) && values[f.id]?.length)
    .map(f=>({label:f.label,value:displayAnswer(f,values[f.id],language)}));
  const heading=slot==='contact'?'A new inquiry is available in Forms.':'New response in Forms · '+slot;
  const href=siteOrigin(env)+'/admin/community/#forms';
  const text=[heading,...detail.map(f=>f.label+'\n'+f.value),'Reference '+key,href].join('\n\n');
  const html=communityNotice(headings[slot], [
    ...detail, {label:'Reference',value:key}, {label:'Open Forms',href}
  ]);
  return {subject:'New form submission | Dust Wave',text,html};
}

async function notifications(env,slot,definition,language,values,key,now) {
  const db=env.COMMUNITY_DB;
  if (!definition.recipients.length) return [];
  if (!env.FORM_FROM && !localMode(env)) fail('form_unavailable',503);
  const message=formNotice(env,slot,definition,language,values,key);
  const replyTo=values[definition.replyTo] || env.FORM_REPLY_TO || '';
  return Promise.all(definition.recipients.map(async recipient=>{
    const job=await createOutboxJobId({kind:'form-notice',dedupeKey:key+'/'+recipient});
    const payload=prepareResendEmail({from:env.FORM_FROM || 'Preview <forms@example.test>',to:[recipient],
      ...message},{replyTo});
    return db.prepare(`INSERT INTO form_mail(id,kind,record_id,recipient,payload,created_at,next_attempt_at)
      SELECT ?,'notice',?,?,?,?,? WHERE EXISTS(SELECT 1 FROM form_entries WHERE id=?)`)
      .bind(job,key,recipient,JSON.stringify(payload),now,now,key);
  }));
}

async function eligibility(env,job) {
  if (env.APP_MODE!=='production' && job.recipient!=='delivered@resend.dev') return 'preview_recipient_blocked';
  const row=await env.COMMUNITY_DB.prepare(`SELECT e.status,f.state,v.definition FROM form_entries e
    JOIN forms f ON f.id=e.form_id JOIN form_versions v ON v.form_id=f.id AND v.version=f.live
    WHERE e.id=? AND e.expires>?`).bind(job.record_id,Date.now()).first();
  if (!row || row.status==='spam' || row.state==='archived') return 'entry_removed';
  const active=JSON.parse(row.definition);
  if (!active.recipients.includes(job.recipient)) return 'recipient_removed';
  if (!active.externalRecipients?.includes(job.recipient) &&
      (await findAdmin(env.COMMUNITY_DB,job.recipient))?.role!=='super_admin') return 'admin_removed';
  return '';
}

export async function drainFormEmails(env,options) {
  if (env.FORMS_ENABLED==='true' && env.FORM_EMAILS_ENABLED==='true') {
    await drainEmails(env,'form_mail',eligibility,options);
  }
}
export async function deliverFormEmails(env) {
  try { await drainFormEmails(env); } catch { console.error('form_delivery_failed'); }
}

export async function purgeForms(db,now=Date.now()) {
  await db.batch([
    db.prepare('DELETE FROM form_entries WHERE id IN (SELECT id FROM form_entries WHERE expires<=? LIMIT 200)').bind(now),
    db.prepare('UPDATE form_entries SET challenge=NULL WHERE id IN (SELECT id FROM form_entries WHERE challenge IS NOT NULL AND created<? LIMIT 500)').bind(now-600000)
  ]);
}

async function submit(request,env,slot) {
  verifyOrigin(request,env);
  await requestLimit(request,env,'form',30,900);
  const db=env.COMMUNITY_DB, data=await bodyJson(request);
  const {id:formId,version,submissionKey,answers,language,token}=data;
  if (typeof submissionKey!=='string' || !/^[a-f0-9-]{36}$/.test(submissionKey) || typeof formId!=='string' ||
    !Number.isSafeInteger(version) || language!==locale(language) || !answers || typeof answers!=='object' ||
    Object.keys(data).some(k=>!['id','version','submissionKey','answers','language','token',...(slot==='branded-content'?['companyUrl']:[])].includes(k))) fail('invalid_fields');
  if (data.companyUrl!==undefined && data.companyUrl!=='') fail('invalid_fields',422);
  if (Array.isArray(answers) || Object.values(answers).some(v=>typeof v!=='string' &&
    !(Array.isArray(v) && v.length<=40 && v.every(key=>typeof key==='string')))) return json({error:'invalid_fields'},422);
  const keyHash=await sha256Hex(submissionKey);
  const fingerprint=await sha256Hex(stableOutboxStringify({slot,formId,version,language,answers}));
  const existing=async()=>{
    const row=await db.prepare('SELECT id,fingerprint FROM form_entries WHERE key_hash=?').bind(keyHash).first();
    if (row && row.fingerprint!==fingerprint) fail('form_key_changed',409);
    return row && json({ok:true,id:row.id});
  };
  const previous=await existing();
  if (previous) return previous;
  const form=await live(db,slot);
  if (formId!==form.id || version!==form.version) fail('form_changed',409);
  const {invalid,values}=validateAnswers(form.definition.fields,answers);
  if (invalid.length) return json({error:'invalid_fields',fields:invalid},422);
  let digest=null;
  if (!simulate(env)) {
    if (!env.TURNSTILE_SITE_KEY || !env.SITE_BASE) fail('challenge_not_configured',503);
    if (typeof token!=='string') fail('challenge_required');
    const result=await verifyTurnstile(request,env,token,{expectedHostname:new URL(siteOrigin(env)).hostname,action:actionFor(formId)});
    if (!result.ok) {
      const saved=await existing();
      if (saved) return saved;
      fail(result.code,result.status);
    }
    digest=await sha256Hex(token.trim());
  }
  await rateLimit(db,'form:'+slot,100,3600);
  const key=id(), now=Date.now();
  const insert=db.prepare(`INSERT INTO form_entries(id,form_id,version,slot,language,answers,key_hash,fingerprint,challenge,created,expires)
    SELECT ?,?,?,?,?,?,?,?,?,?,? FROM forms f JOIN form_slots s ON s.form_id=f.id
    WHERE s.name=? AND f.id=? AND f.live=? AND f.state='live' ON CONFLICT DO NOTHING`)
    .bind(key,formId,version,slot,language,JSON.stringify(values),keyHash,fingerprint,digest,now,now+retention,slot,formId,version);
  const jobs=await notifications(env,slot,form.definition,language,values,key,now);
  const [saved]=await db.batch([insert,...jobs]);
  if (saved.meta.changes) return json({ok:true,id:key},201);
  const winner=await existing();
  if (winner) return winner;
  if (digest && await db.prepare('SELECT 1 FROM form_entries WHERE challenge=?').bind(digest).first()) fail('challenge_failed');
  fail('form_changed',409);
}

export async function formsRoute(request,env,route) {
  if (env.FORMS_ENABLED!=='true') fail('not_found',404);
  if (route.startsWith('/admin/')) return formAdmin(request,env,route);
  const match=route.match(/^\/forms\/slots\/([a-z0-9-]{1,60})(\/submissions)?$/);
  if (!match) fail('not_found',404);
  const [,slot,sending]=match;
  if (!Object.hasOwn(placements,slot)) fail('not_found',404);
  if (sending && request.method==='POST') return submit(request,env,slot);
  if (sending || request.method!=='GET') fail('method_not_allowed',405);
  const lang=locale(new URL(request.url).searchParams.get('lang'));
  const form=await live(env.COMMUNITY_DB,slot);
  return json({id:form.id,version:form.version,...localizeForm(form.definition,lang),
    completion:completion(slot,lang),action:actionFor(form.id),siteKey:env.TURNSTILE_SITE_KEY || '',simulate:simulate(env)});
}
