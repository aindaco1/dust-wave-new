import { projectCredits } from '../../../lib/project-credits.mjs';
import { checkAwards } from './content-awards.js';
import { checkCredits } from './content-credits.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { sha256BytesHex } from '@dustwave/worker-core/crypto';
import { boundedBytes, bodyJson as body, json } from './security.js';
import { fail } from './domain.js';
import { filmPages } from './film.js';
import { importDigest } from './import-digest.js';
import { videoMatches } from './content-media.js';
import { checkBlock, markdown } from './blocks.js';
function require(ok,code,status){if(!ok)fail(code,status);}
export async function readDigest(request){
  const {source}=await body(request,384*1024);
  try {
    const result=importDigest(source);
    const paths=new Set([result.values.img]);
    checkBlock(result.values.issue,paths);
    return json({...result,paths:[...paths]});
  } catch(error) {
    return json({error:'invalid_digest',message:error.status?error.message:'Check the Digest header, title and issue number.'},422);
  }
}
const identifier = /^(members|news|digests|posts|es)\/[a-z0-9][\w-]{0,124}$/;
const imagePath = /^\/img\/content\/[a-f0-9]{64}\.(jpeg|png|webp|json)$/;
const conflict = 'The draft changed. Reload and review the current version.';
const issuer = 'https://token.actions.githubusercontent.com';
const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks'));

async function workflow(request, env) {
  const auth = request.headers.get('Authorization');
  require(auth?.startsWith('Bearer '), 'unauthorized', 401);
  const verified = await jwtVerify(auth.slice(7), keys, { issuer, audience:'https://dustwave.xyz/api/community/v1/content/publications',
    algorithms:['RS256'], requiredClaims:['exp','sub','repository_id','workflow_ref','ref','event_name'] }).catch(() => null);
  const c = verified?.payload;
  require(c?.repository_id === '681399387' && c.ref === 'refs/heads/main' &&
    c.workflow_ref === 'aindaco1/dust-wave-new/.github/workflows/content.yml@refs/heads/main' &&
    ['schedule','workflow_dispatch'].includes(c.event_name), 'unauthorized', 403);
}

const record = row => ({ id:row.id, revision:row.revision, sha:row.sha, state:row.state, updatedAt:row.updated,
  values:JSON.parse(row.data), commit:row.commit_id, digest:row.digest });

async function mutate(db, statement, actor, action, revision) {
  const log = db.prepare(`INSERT INTO content_log(record,revision,actor,action,created)
    SELECT id,revision,?,?,? FROM content_drafts WHERE revision=? AND changes()=1`)
    .bind(actor,action,Date.now(),revision);
  const [result] = await db.batch([statement,log]);
  require(result.meta.changes === 1,conflict,409);
}

export async function finish(db,{revision,commit,digest}) {
  require(typeof revision === 'string' && (commit === null ||
    (/^[a-f0-9]{40}$/.test(commit) && /^[a-f0-9]{64}$/.test(digest))), 'Invalid receipt.',422);
  const state = commit ? 'committed' : 'failed';
  await mutate(db,db.prepare(`UPDATE content_drafts SET state=?,commit_id=?,digest=?,updated=?
    WHERE revision=? AND state='queued'`).bind(state,commit,digest || null,Date.now(),revision),'workflow',state,revision);
  return json({ok:true});
}

async function image(env,path,publications=false) {
  require(imagePath.test(path) && (publications || !path.endsWith('.json')), 'not_found',404);
  const file=await env.COMMUNITY_FILES.get('content/'+path.split('/').at(-1));
  require(file,'not_found',404);
  return new Response(file.body,{headers:{
    'Content-Type':path.endsWith('.json')?'application/json':'image/'+path.split('.').at(-1),
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"
  }});
}

async function upload(request,env,peaks) {
  const bytes=await boundedBytes(request,8*1024*1024);
  const signature=String.fromCharCode(...bytes.slice(0,12));
  const type=peaks?'json':signature.startsWith('\x89PNG\r\n\x1a\n')?'png':
    signature.startsWith('\xff\xd8\xff')?'jpeg':/^RIFF....WEBP/s.test(signature)?'webp':null;
  require(type,'invalid_upload',422);
  if(peaks){
    try{ require(Array.isArray(JSON.parse(new TextDecoder().decode(bytes)).data),'invalid_upload',422); }
    catch{fail('invalid_upload',422);}
  }
  const name=await sha256BytesHex(bytes)+'.'+type;
  await env.COMMUNITY_FILES.put('content/'+name,bytes);
  return json({image:'/img/content/'+name});
}

// Only the main-branch publisher can read approved jobs. No Git credential is stored here.
export async function publications(request,env,url) {
  await workflow(request,env);
  const db = env.COMMUNITY_DB;
  if (request.method === 'POST') return finish(db,await body(request,1024));

  const row = await db.prepare("SELECT * FROM content_drafts WHERE state='queued' ORDER BY updated LIMIT 1").first();
  if (url.searchParams.has('path')){
    const path=url.searchParams.get('path');
    require(row && row.data.includes(JSON.stringify(path)),'not_found',404);
    return image(env,path,true);
  }
  return json(row ? record(row) : null);
}

export async function content(request,env,url,actor) {
  try {return await editor(request,env,url,actor);}
  catch(error){
    if(error.status && !error.code)return json({error:'content_invalid',message:error.message},error.status);
    throw error;
  }
}
async function editor(request,env,url,actor) {
  const db = env.COMMUNITY_DB;
  const name = url.pathname.slice('/api/community/v1/admin/content/'.length);
  if (request.method === 'GET') {
    if (name === 'thumb') return image(env,url.searchParams.get('path'));
    require(name === 'drafts','not_found',404);
    const {results} = await db.prepare('SELECT * FROM content_drafts').all();
    return json(results.map(record));
  }
  const now = Date.now();
  const count = await db.prepare('SELECT COUNT(*) AS n FROM content_log WHERE actor=? AND created>?').bind(actor,now-60000).first('n');
  require(count<60,'Please wait a moment.',429);
  if (name === 'upload') {
    await db.prepare("INSERT INTO content_log(record,revision,actor,action,created) VALUES('media',?,?,'upload',?)")
      .bind(crypto.randomUUID(),actor,now).run();
    return upload(request,env,url.searchParams.has('peaks'));
  }
  if(name==='render'){
    const {source,projectLanguage}=await body(request,384*1024);
    require(typeof source==='string','invalid_fields',422);
    const html=markdown.render(source);
    return json({html:projectLanguage==='es'||projectLanguage==='en'?projectCredits(html,projectLanguage):html});
  }
  require(name === 'record','not_found',404);
  const {id,op,revision,sha,data,key} = await body(request,384*1024);
  require(typeof id === 'string' && identifier.test(id) && (sha === null || /^[0-9a-f]{64}$/.test(sha)), 'Invalid record.',422);
  const current = await db.prepare('SELECT * FROM content_drafts WHERE id=?').bind(id).first();
  require((current?.revision ?? null) === revision && current?.state !== 'queued',conflict,409);
  if (op === 'save' || op === 'resolve' || op === 'discard') {
    const rev = crypto.randomUUID();
    const discard = op === 'discard';
    require(discard || (data && typeof data === 'object' && !Array.isArray(data)), 'Invalid values.',422);
    if(!discard && sha===null){
      for(const page of [data,data.es].filter(Boolean)){
        for(const name of ['hoverVideoWebm','hoverVideoMp4','og_video']){
          if(page[name])require(typeof page[name]==='string'&&videoMatches(name,page[name]),'Check the video format.',422);
        }
      }
    }
    if(!discard && sha===null && id.startsWith('posts/')){
      filmPages(id,data,false);
    }else if(!discard){
      require(!('es' in data) && !(sha===null && id.startsWith('es/')),'Start a new film from Film projects.',422);
      if('awards' in data){
        require(/^(posts|es)\//.test(id),'invalid_fields',422);
        checkAwards(data.awards);
      }
      if('credits' in data){
        require(/^(posts|es)\//.test(id),'invalid_fields',422);
        checkCredits(data.credits);
      }
      if('issue' in data)checkBlock(data.issue);
      if('blocks' in data){
        require(Array.isArray(data.blocks)&&data.blocks.length<=20,'invalid_fields',422);
        for(const block of data.blocks)checkBlock(block.text);
      }
    }
    const state = discard ? 'discarded' : 'draft';
    await mutate(db,db.prepare(`INSERT INTO content_drafts(id,revision,sha,state,data,updated) VALUES(?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,sha=excluded.sha,state=excluded.state,
      data=excluded.data,updated=excluded.updated,preview=NULL,reviewer=NULL,commit_id=NULL,digest=NULL
      WHERE content_drafts.revision=? AND content_drafts.state<>'queued'`)
      .bind(id,rev,sha,state,JSON.stringify(discard ? {} : data),now,revision),actor,op,rev);
    return json({id,revision:rev,sha,draft:discard ? null : {sha,values:data}});
  }
  require(current?.sha === sha && ['draft','failed'].includes(current.state),conflict,409);
  if(sha===null && id.startsWith('posts/'))filmPages(id,JSON.parse(current.data));
  if (op === 'preview') {
    const token = crypto.randomUUID();
    await mutate(db,db.prepare(`UPDATE content_drafts SET preview=?,reviewer=?,until_ms=?
      WHERE revision=? AND state IN ('draft','failed')`).bind(token,actor,now+900000,revision),actor,op,revision);
    return json({key:token});
  }
  require(op === 'publish' && typeof key === 'string','Preview the latest draft first.',409);
  await mutate(db,db.prepare(`UPDATE content_drafts SET state='queued',updated=?,preview=NULL
    WHERE revision=? AND preview=? AND reviewer=? AND until_ms>? AND state IN ('draft','failed')`)
    .bind(now,revision,key,actor,now),actor,op,revision);

  return json({id,pending:true});
}
