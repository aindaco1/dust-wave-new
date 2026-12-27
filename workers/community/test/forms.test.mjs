import test from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { sha256Hex } from '@dustwave/worker-core/crypto';
import { createApp } from '../src/app.js';
import { migrateFixture } from './fixtures.mjs';
import { drainFormEmails, purgeForms } from '../src/forms.js';
import { contactForm } from '../../../src/js/community/form-model.js';
import en from '../../../src/_data/i18n/en.json' with { type: 'json' };
import es from '../../../src/_data/i18n/es.json' with { type: 'json' };

const origin = 'http://localhost:8787', admin = 'admin@example.test', slot = '/forms/slots/contact';
async function fixture(t) {
  const mf = new Miniflare(convertV4MiniflareOptions({ workers: [{ name:'forms', modules:true, script:'export default {fetch(){return new Response()}}',
    compatibilityDate:'2026-09-07', d1Databases:['COMMUNITY_DB'] }] }));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database('COMMUNITY_DB');
  await migrateFixture(db);
  const env = { SITE_BASE:origin, APP_MODE:'local', COMMUNITY_DB:db, FORMS_ENABLED:'true', LOCAL_CHALLENGE_BYPASS:'true',
    FORM_EMAILS_ENABLED:'true', FORM_FROM:'Forms <team@example.test>', RESEND_API_KEY:'fake' };
  await db.prepare('INSERT INTO community_sessions(hash,email,csrf,expires_at) VALUES(?,?,?,?)')
    .bind(await sha256Hex('fixture'),admin,'csrf',Date.now()+3600000).run();
  const app = createApp();
  const call = async (route,body,headers={}) => {
    const request = new Request(origin+'/api/community/v1'+route,{ method:body?'POST':'GET',
      headers:{Origin:origin,'Content-Type':'application/json',...(route.startsWith('/admin')?{Cookie:'dw_community_session=fixture','x-dustwave-csrf':'csrf'}:{}),...headers},
      body:JSON.stringify(body) });
    return app.fetch(request,env);
  };
  const ok = async (...args) => {
    const res = await call(...args), data = await res.json();
    assert.ok(res.ok, JSON.stringify(data)); return data;
  };
  const draft = contactForm(en.pages.contact, es.pages.contact);
  draft.recipients = [admin];
  const {id} = await ok('/admin/forms',{draft});
  const path = '/admin/forms/'+id;
  await ok(path,{action:'publish',revision:1,slotRevision:0,slot:'contact',draft});
  const send = {id,version:2,language:'en',submissionKey:crypto.randomUUID(),token:'local',
    answers:{name:'One',email:'visitor@example.test',message:'<b>Hello</b>\nAnother line'}};
  const submit = slot+'/submissions';
  const jobs = async () => (await db.prepare('SELECT * FROM form_mail').all()).results;
  return {db,env,call,ok,draft,id,path,send,submit,jobs};
}

test('drafts stay private, publishing checks both revisions and history survives replacement',async t=>{
  const {call,ok,draft,path,send,submit}=await fixture(t);
  const {id}=await ok(submit,send);
  const before=await ok(slot+'?lang=es');
  assert.equal(before.fields[0].label,es.pages.contact.email);
  assert.doesNotMatch(JSON.stringify(before),/recipients|example\.test|replyTo|draft/u);
  draft.fields[0].label.en='New email label';
  const save={action:'save',revision:2,draft};
  await ok(path,save);
  assert.equal((await call(path,save)).status,409);
  assert.equal((await ok(slot)).version,2);
  const publish={action:'publish',revision:3,slotRevision:0,slot:'contact',draft};
  assert.equal((await call(path,publish)).status,409);
  await ok(path,{...publish,slotRevision:1});
  assert.equal((await ok(slot)).fields[0].label,'New email label');
  assert.equal((await call(submit,{...send,submissionKey:crypto.randomUUID()})).status,409);
  assert.equal((await ok(submit,send)).id,id);
  assert.equal((await ok(path+'/entries/'+id)).fields[0].label,en.pages.contact.email);
  await ok(path,{action:'restore',revision:4,version:2});
  assert.equal((await ok(path)).draft.fields[0].label.en,en.pages.contact.email);
  await ok(path,{action:'pause',revision:5});
  assert.equal((await call(slot)).status,410);
  await ok(path,{action:'resume',revision:6});
  assert.equal((await ok(slot)).version,4);
  await ok(path,{action:'archive',revision:7});
  assert.equal((await call(slot)).status,404);
});

test('receipt race commits one entry and one notification, failures roll back and access stays private',async t=>{
  const {db,env,call,ok,path,send,submit,jobs}=await fixture(t);
  for (const answers of [{...send.answers,extra:'x'},{...send.answers,email:'a@b.c\r\nBcc:x@y.z'},{...send.answers,message:{}},{...send.answers,name:' '}]) {
    assert.equal((await call(submit,{...send,answers})).status,422);
  }
  assert.equal((await call(submit,send,{Origin:'https://other.test'})).status,403);
  assert.equal((await call(submit,{...send,x:'x'.repeat(32768)})).status,413);
  assert.equal((await call(path,{}, {'x-dustwave-csrf':''})).status,403);
  assert.equal((await call(path,undefined,{Cookie:''})).status,401);
  env.FORMS_ENABLED='false';assert.equal((await call(slot)).status,404);env.FORMS_ENABLED='true';
  env.APP_MODE='production';assert.equal((await call(submit,send)).status,503);env.APP_MODE='local';
  await db.prepare("CREATE TRIGGER fail_insert BEFORE INSERT ON form_mail BEGIN SELECT RAISE(ABORT,'fixture'); END").run();
  assert.equal((await call(submit,send)).status,500);
  assert.equal((await ok(path+'/entries')).entries.length,0);
  await db.prepare('DROP TRIGGER fail_insert').run();
  const receipts=await Promise.all([ok(submit,send),ok(submit,{...send,token:'new'})]);
  assert.deepEqual(receipts[0],receipts[1]);
  assert.equal((await jobs()).length,1);
  assert.equal((await call(submit,{...send,answers:{...send.answers,name:'Other'}})).status,409);
  assert.equal((await ok(path+'/entries')).entries.length,1);
  assert.doesNotMatch(JSON.stringify(await ok('/admin/state')),/visitor@example|Another line/);
  await db.prepare('UPDATE community_admin_directory SET users=?').bind(JSON.stringify([{email:admin,role:'limited_admin'}])).run();
  for (const route of ['/admin/forms',path,path+'/entries',path+'/entries/'+receipts[0].id]) assert.equal((await call(route)).status,200);
  assert.equal((await ok('/admin/state')).formsEnabled,true);
  assert.equal((await call('/admin/users')).status,403);
});

test('an admin can publish and internal notifications stop when the account is revoked',async t=>{
  const {ok,db,path,draft,submit,send,env,jobs}=await fixture(t);
  await db.prepare('UPDATE community_admin_directory SET users=?').bind(JSON.stringify([
    {email:admin,role:'limited_admin'},{email:'owner@example.test',role:'super_admin'}])).run();
  await ok(path,{action:'publish',revision:2,draft});
  await ok(submit,{...send,version:3});
  assert.deepEqual((await jobs()).map(job=>job.recipient),[admin]);
  await db.prepare('UPDATE community_admin_directory SET users=?').bind('[]').run();
  await drainFormEmails({...env,APP_MODE:'production'},{fetcher:()=>assert.fail('revoked admin')});
  assert.equal((await jobs())[0].status,'cancelled');
});

test('local delivery is inert, retries freeze body and key, retention removes mail and answers', async t=>{
  const {db,env,ok,send,submit,jobs,path}=await fixture(t);
  const receipt=await ok(submit,send);
  const sent=[];let now=Date.now();
  const drain=()=>drainFormEmails(env,{now:()=>now,fetcher:async (_,options)=>{
    sent.push(options);
    return sent.length===1?new Response('',{status:429}):Response.json({id:'mail'});
  }});
  await drain();assert.equal(sent.length,0);
  env.APP_MODE='production';await drain();now+=3600000;
  await Promise.all([drain(),drain()]);
  assert.equal(sent.length,2);
  assert.equal(sent[0].body,sent[1].body);
  assert.equal(sent[0].headers['Idempotency-Key'],sent[1].headers['Idempotency-Key']);
  const body=JSON.parse(sent[0].body);
  assert.deepEqual(body.to,[admin]);
  assert.equal(body.reply_to,send.answers.email);
  assert.equal(body.subject,'New form submission | Dust Wave');
  assert.equal(body.headers['Auto-Submitted'],'auto-generated');
  for (const value of [send.answers.name,send.answers.email,'Another line',receipt.id]) {
    assert.ok(body.text.includes(value));
    assert.ok(body.html.includes(value));
  }
  assert.ok(body.text.includes(send.answers.message));
  assert.match(body.html,/&lt;b&gt;Hello&lt;\/b&gt;<br>Another line/);
  assert.match(body.html,/Dust Wave/);
  assert.ok(body.html.includes(receipt.id));
  assert.ok(body.html.includes('href="'+origin+'/admin/community/#forms"'));
  assert.doesNotMatch(body.html,/<b>Hello|admin@example|submissionKey/);
  assert.equal((await jobs())[0].status,'accepted');
  await ok(path+'/entries/'+receipt.id,{status:'read'});
  await purgeForms(db,now+91*86400000);
  assert.equal((await jobs()).length,0);
  assert.equal((await ok(path+'/entries')).entries.length,0);
});
test('hosted intake verifies exact form, host and a unique challenge even when local flags are set',async t=>{
  const {db,env,call,ok,send,submit,jobs}=await fixture(t);
  env.APP_MODE='production';env.TURNSTILE_SITE_KEY='fixture';env.TURNSTILE_SECRET_KEY='fixture';
  const {action,simulate}=await ok(slot);
  assert.equal(simulate,false);
  let claims={success:true,hostname:'localhost',action};
  const verify=t.mock.method(globalThis,'fetch',async(url)=>{
    assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    return Response.json(claims);
  });
  for(const mismatch of [{action:'community_login'},{hostname:'example.test'},{action:undefined}]){
    claims={success:true,hostname:'localhost',action,...mismatch};
    assert.equal((await call(submit,send)).status,400);
  }
  assert.equal((await jobs()).length,0);
  claims={success:true,hostname:'localhost',action};
  const results=await Promise.all([call(submit,send),call(submit,{...send,submissionKey:crypto.randomUUID()})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[201,400]);
  assert.equal((await jobs()).length,1);
  assert.equal(verify.mock.callCount(),5);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM form_entries').first('n'),1);
});

test('invalid recipient lists are rejected, admin revocation and concurrent editing remain guarded',async t=>{
  const {call,ok,path,draft,send,submit,env,jobs,db}=await fixture(t);
  const save={action:'save',draft,revision:2};
  for(const change of [{recipients:['not-an-email']},{recipients:['ok@example.test\nBcc: bad@example.test']},{replyTo:'message'},{fields:[draft.fields[0],draft.fields[0]]}]){
    assert.equal((await call(path,{...save,draft:{...draft,...change}})).status,422);
  }
  const results=await Promise.all([call(path,save),call(path,{...save,draft:{...draft,name:'Another draft'}})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  await ok(submit,send);
  await db.prepare('UPDATE community_admin_directory SET users=?').bind('[]').run();
  await drainFormEmails({...env,APP_MODE:'production'},{fetcher:()=>assert.fail('removed recipient')});
  assert.equal((await jobs())[0].status,'cancelled');
});
test('a replacement requires the current slot revision and cannot inherit answers or notification settings',async t=>{
  const {ok,call,draft,submit,send,path}=await fixture(t);
  const {id}=await ok('/admin/forms',{draft:{...draft,name:'Replacement',recipients:[],replyTo:''}});
  const replacement='/admin/forms/'+id;
  const record=await ok(replacement);
  const change={action:'publish',draft:record.draft,revision:1,slot:'contact',slotRevision:1};
  assert.equal((await call(replacement,{...change,slot:'unregistered'})).status,409);
  await ok(replacement,change);
  assert.equal((await ok(slot)).id,id);
  assert.equal((await call(submit,send)).status,409);
  const entry=await ok(submit,{...send,id});
  assert.equal((await call(path+'/entries/'+entry.id)).status,404);
  assert.equal((await ok(replacement+'/entries/'+entry.id)).mail.length,0);
  await ok(replacement+'/entries/'+entry.id,{status:'delete'});
  assert.equal((await call(replacement+'/entries/'+entry.id)).status,404);
});

test('pending notices respect recipient removal and a revoked address cannot prevent a pause',async t=>{
  const {ok,call,db,draft,submit,send,path,env,jobs}=await fixture(t);
  await ok(submit,send);
  const {forms}=await ok('/admin/forms');
  assert.equal(forms[0].queued,1);
  await ok(path,{action:'publish',revision:2,draft:{...draft,recipients:[]}});
  await drainFormEmails({...env,APP_MODE:'production'},{fetcher:()=>assert.fail('recipient removed from form')});
  assert.equal((await jobs())[0].status,'cancelled');
  const other='other@example.test';
  const setDirectory=users=>db.prepare('UPDATE community_admin_directory SET users=?').bind(JSON.stringify(
    users.map(email=>({email,role:'super_admin'})))).run();
  await setDirectory([admin,other]);
  await ok(path,{action:'save',revision:3,draft:{...draft,recipients:[other]}});
  await setDirectory([admin]);
  await ok(path,{action:'pause',revision:4});
  assert.equal((await call(slot)).status,410);
});
test('a pause during verification cannot save a response or touch the Writers Group queue',async t=>{
  const {env,ok,call,send,submit,path,db,jobs}=await fixture(t);
  const before=await db.prepare('SELECT * FROM community_meta').first();
  env.APP_MODE='production';env.TURNSTILE_SITE_KEY='fixture';env.TURNSTILE_SECRET_KEY='fixture';
  const {action}=await ok(slot);
  t.mock.method(globalThis,'fetch',async()=>{
    await ok(path,{action:'pause',revision:2});
    return Response.json({success:true,hostname:'localhost',action});
  });
  assert.equal((await call(submit,send)).status,409);
  assert.deepEqual((await ok(path+'/entries')).entries,[]);
  assert.equal((await jobs()).length,0);
  assert.deepEqual(await db.prepare('SELECT * FROM community_meta').first(),before);
});

test('the client budget rejects abuse before verification and leaves no messages or jobs',async t=>{
  const {env,call,send,submit,jobs,db}=await fixture(t);
  env.APP_MODE='production';env.TURNSTILE_SITE_KEY='fixture';env.TURNSTILE_SECRET_KEY='fixture';
  const verify=t.mock.method(globalThis,'fetch',()=>assert.fail('throttled'));
  const ip='192.0.2.42',hash=await sha256Hex(ip);
  const bucket=Math.floor(Date.now()/900000);
  for(const index of [bucket,bucket+1]){
    await db.prepare('INSERT INTO community_rate_limits VALUES (?,30,?)')
      .bind('form:'+hash+':'+index,(index+1)*900000).run();
  }
  assert.equal((await call(submit,send,{'CF-Connecting-IP':ip})).status,429);
  assert.equal(verify.mock.callCount(),0);
  assert.equal((await jobs()).length,0);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM form_entries').first('n'),0);
});

import templates from '../../../src/_data/formStarters.js';

test('branded notifications use only the approved fields and localized answers for every placement',async t=>{
  const {ok,draft,path,send,submit,jobs}=await fixture(t);
  draft.include=['message'];
  await ok(path,{action:'publish',revision:2,draft});
  await ok(submit,{...send,version:3});
  for(const [name,template] of Object.entries(templates)){
    const business=name==='branded-content';
    const draft={...template,recipients:[admin],include:[business?'location':'tech']};
    const {id}=await ok('/admin/forms',{draft});
    await ok('/admin/forms/'+id,{action:'publish',draft,revision:1,slot:name,slotRevision:0});
    const answers=business?{name:'Private name',business:'Cafe',email:'a@example.test',location:'nm',budget:'sweet',story:'My story',creative_trust:'yes'}:
      {name:'Private name',tech:['tech-writing'],'budget-guess':'$230k'};
    await ok('/forms/slots/'+name+'/submissions',{id,version:2,submissionKey:crypto.randomUUID(),language:'es',token:'local',answers});
  }
  const messages=(await jobs()).map(row=>JSON.parse(row.payload));
  assert.equal(messages.length,3);
  const contact=messages.find(m=>m.text.includes('Another line'));
  for (const part of [contact.text,contact.html]) assert.doesNotMatch(part,/visitor@example|\bOne\b/);
  assert.match(contact.html,/&lt;b&gt;Hello&lt;\/b&gt;<br>Another line/);
  for(const [name,template] of Object.entries(templates)){
    const message=messages.find(m=>m.text.includes('· '+name));
    const field=template.fields.find(f=>f.id===(name==='survey'?'tech':'location'));
    const option=field.options.find(o=>o.id===(name==='survey'?'tech-writing':'nm'));
    assert.ok(message.html.includes(option.label.es));
    assert.ok(message.text.includes(option.label.es));
    assert.match(message.html,/Dust Wave/);
    assert.doesNotMatch(message.html,/Private name|My story|230k|a@example|<script/i);
  }
});

test('a page move checks both revisions and cannot leave two active pages',async t=>{
  const {ok,call,draft,path}=await fixture(t);
  const move={action:'publish',revision:2,draft,slot:'survey',slotRevision:0};
  assert.equal((await call(path,move)).status,409);
  assert.equal((await call(path,{...move,release:{name:'contact',revision:0}})).status,409);
  assert.equal((await ok(slot)).version,2);
  await ok(path,{...move,release:{name:'contact',revision:1}});
  assert.equal((await call(slot)).status,404);
  assert.equal((await ok('/forms/slots/survey')).version,3);
});

test('business and survey publish independently, validate typed answers and retain labels and reports',async t=>{
  const {ok,call,db}=await fixture(t);
  for(const [name,template] of Object.entries(templates)){
    const draft=structuredClone(template), business=name==='branded-content';
    if(business)draft.recipients=[admin];
    const {id}=await ok('/admin/forms',{draft});
    const path='/admin/forms/'+id, publicPath='/forms/slots/'+name;
    await ok(path,{action:'publish',draft,revision:1,slot:name,slotRevision:0});
    const view=await ok(publicPath+'?lang=es');
    assert.equal(view.completion,business?'/es/branded-content.html?submitted=1#inquiry':'/es/');
    const answers=business?{name:'A',business:'Cafe',email:'a@example.test',location:'nm',budget:'sweet',story:'My story',creative_trust:'yes'}:
      {name:'A',tech:['tech-writing'],'budget-guess':'$230k'};
    const body={id,version:2,submissionKey:crypto.randomUUID(),language:'es',token:'local',answers};
    const post=publicPath+'/submissions';
    assert.equal((await call(post,{...body,answers:{...answers,...(business?{creative_trust:''}:{tech:['tech-writing','tech-writing']})}})).status,422);
    if(business)assert.equal((await call(post,{...body,companyUrl:'spam'})).status,422);
    assert.equal((await call(post,{...body,redirect:'https://example.test'})).status,400);
    const receipt=await ok(post,body);
    assert.deepEqual(await ok(post,body),receipt);
    if (business)draft.fields.at(-1).label.es='Nuevo acuerdo';
    else draft.fields[2].options[0].label.es='Nueva etiqueta';
    await ok(path,{action:'publish',draft,revision:2,slot:name,slotRevision:1});
    const entry=await ok(path+'/entries/'+receipt.id);
    assert.deepEqual(entry.fields,view.fields);
    if (!business)assert.equal(entry.report['tech-writing'],'Y');
    const release={action:'publish',revision:3,draft,release:{name,revision:1}};
    assert.equal((await call(path,release)).status,409);
    await ok(path,{...release,release:{name,revision:2}});
    assert.equal((await call(publicPath)).status,404);
    assert.equal((await ok(slot)).version,2);
  }
  assert.equal(await db.prepare('SELECT count(*) AS n FROM form_mail').first('n'),1);
});

test('custom recipients are private, versioned and independent of dashboard membership',async t=>{
  const {ok,call,path,draft,submit,send,env,jobs}=await fixture(t);
  assert.deepEqual((await ok('/admin/forms')).defaultRecipients,['alonso@dustwave.xyz']);
  const next={...draft,recipients:[' One@Example.test ','one@example.test','two@example.test']};
  await ok(path,{action:'save',revision:2,draft:next});
  assert.deepEqual((await ok(path)).draft.recipients,['one@example.test','two@example.test']);
  await ok(submit,send);
  assert.deepEqual((await jobs()).map(job=>job.recipient),[admin]);
  await ok(path,{action:'publish',revision:3,draft:next});
  assert.doesNotMatch(JSON.stringify(await ok(slot)),/recipients|example.test/i);
  const fresh={...send,submissionKey:crypto.randomUUID(),version:4};
  assert.equal((await call(submit,{...fresh,recipients:['bad@example.test']})).status,400);
  await ok(submit,fresh);
  await ok(submit,fresh);
  const notices=(await jobs()).filter(job=>job.recipient!==admin);
  assert.equal(notices.length,2);
  assert.equal(new Set(notices.map(job=>job.id)).size,2);
  for (const item of notices) assert.deepEqual(JSON.parse(item.payload).to,[item.recipient]);
  await ok(path,{action:'publish',revision:4,draft:{...draft,recipients:['one@example.test']}});
  const deliveries=[];
  await drainFormEmails({...env,APP_MODE:'production'},{fetcher:async (url,init)=>{
    deliveries.push(JSON.parse(init.body).to);return Response.json({id:'fixture'});
  }});
  assert.deepEqual(deliveries,[['one@example.test']]);
});

test('Survey rollout only upgrades the original unchanged inbox-only publication once',async t=>{
  const {db,draft,id}=await fixture(t);
  const {readFile}=await import('node:fs/promises');
  const sql=await readFile(new URL('../migrations/0007_survey_notifications.sql',import.meta.url),'utf8');
  const migrate=()=>db.batch(sql.split(';').filter(s=>s.trim()).map(s=>db.prepare(s)));
  const previous=JSON.stringify({...draft,recipients:[],include:[]});
  await db.prepare("UPDATE form_slots SET form_id=?,revision=1 WHERE name='survey'").bind(id).run();
  await db.prepare('UPDATE form_versions SET definition=? WHERE version=2').bind(previous).run();
  await db.prepare('UPDATE community_admin_directory SET users=?').bind(JSON.stringify([{role:'super_admin',email:'alonso@dustwave.xyz'}])).run();
  await migrate();
  assert.equal(await db.prepare('SELECT live FROM forms').first('live'),2);
  await db.prepare('UPDATE forms SET draft=?').bind(previous).run();
  await migrate();
  await migrate();
  const versions=(await db.prepare('SELECT definition FROM form_versions ORDER BY version').all()).results;
  assert.equal(versions.length,2);
  assert.equal(versions[0].definition,previous);
  assert.deepEqual(JSON.parse(versions[1].definition),{...JSON.parse(previous),recipients:['alonso@dustwave.xyz']});
  assert.equal(await db.prepare('SELECT live FROM forms').first('live'),3);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM community_audit WHERE actor='migration'").first('n'),1);
});

test('starter notices include submitted fields in both parts, while an empty selection stays private',async t=>{
  const {ok,draft,path,send,submit,jobs}=await fixture(t);
  for (const form of [draft,...Object.values(templates)]) assert.deepEqual(form.include,form.fields.map(f=>f.id));
  await ok(path,{action:'publish',revision:2,draft:{...draft,include:[]}});
  await ok(submit,{...send,version:3});
  for(const [slot,template] of Object.entries(templates)){
    const form={...template,recipients:[admin]};
    const {id}=await ok('/admin/forms',{draft:form});
    await ok('/admin/forms/'+id,{action:'publish',revision:1,slot,slotRevision:0,draft:form});
    const answers=slot==='survey'?{name:'Test filmmaker',tech:['tech-writing'],project:'Documentary'}:
      {name:'Test client',email:'client@example.test',business:'Cafe',location:'nm',budget:'sweet',story:'Our story',creative_trust:'yes'};
    await ok('/forms/slots/'+slot+'/submissions',{id,version:2,submissionKey:crypto.randomUUID(),language:'es',token:'local',answers});
  }
  const notices=(await jobs()).map(row=>JSON.parse(row.payload));
  assert.equal(notices.length,3);
  for(const key of ['text','html']){
    assert.doesNotMatch(notices.find(m=>m.text.includes('new inquiry'))[key],/Another line|visitor@example/);
    const survey=notices.find(m=>m.text.includes('· survey'))[key];
    const business=notices.find(m=>m.text.includes('· branded-content'))[key];
    assert.match(survey,/Test filmmaker/);
    assert.match(survey,/Documentary/);
    assert.doesNotMatch(survey,/tech-writing|—/);
    for(const value of ['Test client','client@example.test','Cafe','Our story','Sí']) assert.ok(business.includes(value));
    assert.doesNotMatch(business,/sweet/);
    assert.ok(!business.includes(templates['branded-content'].fields.find(f=>f.id==='website').label.es));
  }
});

test('email field migration publishes a new version once without touching drafts, custom lists or queued jobs',async t=>{
  const {db,ok,send,submit,jobs,id,draft}=await fixture(t);
  const {readFile}=await import('node:fs/promises');
  const sql=await readFile(new URL('../migrations/0008_email_fields.sql',import.meta.url),'utf8');
  const migrate=()=>db.batch(sql.split(';').filter(s=>s.trim()).map(s=>db.prepare(s)));
  await ok(submit,send);
  const original=await jobs();
  const old={...draft,recipients:['alonso@dustwave.xyz'],include:[]};
  const save=async form=>{
    const value=JSON.stringify(form);
    await db.prepare('UPDATE forms SET draft=? WHERE id=?').bind(value,id).run();
    await db.prepare('UPDATE form_versions SET definition=? WHERE form_id=? AND version=2').bind(value,id).run();
  };
  for(const other of [{...old,include:['name']},{...old,recipients:['custom@example.test']},{...old,recipients:[]}]){
    await save(other);
    await migrate();
    assert.equal(await db.prepare('SELECT live FROM forms').first('live'),2);
  }
  await save(old);
  await db.prepare('UPDATE forms SET draft=?').bind(JSON.stringify({...old,name:'Pending'})).run();
  await migrate();
  assert.equal(await db.prepare('SELECT live FROM forms').first('live'),2);
  await save(old);
  await migrate();
  await migrate();
  const versions=(await db.prepare('SELECT definition FROM form_versions ORDER BY version').all()).results;
  assert.equal(versions.length,2);
  assert.deepEqual(JSON.parse(versions[0].definition),old);
  assert.deepEqual(JSON.parse(versions[1].definition),{...old,include:draft.include});
  assert.equal(await db.prepare('SELECT live FROM forms').first('live'),3);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM community_audit WHERE actor='migration'").first('n'),1);
  assert.deepEqual(await jobs(),original);
});
