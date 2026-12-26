import assert from 'node:assert/strict';
import { test } from 'node:test';
import puppeteer from 'puppeteer';
import { startPreview } from '../workers/community/preview-forms.mjs';

test('edit, preview, publish, recover an uncertain submission and restore Contact in both languages',async t=>{
  const {origin,dispose,db}=await startPreview(18797,process.env.FORMS_BUILD_DIR);
  let browser;
  t.after(async()=>{try{await browser?.close();}finally{await dispose();}});
  browser=await puppeteer.launch({headless:'shell',protocolTimeout:30000,args:process.env.CI?['--no-sandbox']:[]});
  const errors=[];
  async function open(path,width=1280) {
    const page=await browser.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('dialog',dialog=>dialog.accept());
    await page.setViewport({width,height:920});
    await page.setRequestInterception(true);
    page.on('request',r=>r.url().startsWith(origin)||r.url().startsWith('data:')?r.continue():r.abort());
    await page.goto(origin+path);
    return page;
  }
  const admin=await open('/admin/community/');
  await admin.waitForSelector('[data-admin-login]:not([hidden])');
  await admin.type('[data-admin-login] input','admin@example.test');
  await admin.click('[data-admin-login] button');
  const link=await admin.waitForSelector('[data-login-status] a');
  const url=await link.evaluate(a=>a.href);
  await admin.goto('about:blank');await admin.goto(url);
  await admin.waitForSelector('#community-tab-forms');
  await admin.click('#community-tab-forms');
  const root='#community-forms';
  async function click(text,scope=root){
    await admin.bringToFront();
    await admin.waitForFunction((scope,text)=>[...document.querySelectorAll(scope+' button')].some(b=>b.textContent===text && !b.disabled && !b.closest('[inert]')),
      {},scope,text);
    await admin.evaluate((scope,text)=>[...document.querySelectorAll(scope+' button')].find(b=>b.textContent===text).click(),scope,text);
  }
  async function confirm(){
    await admin.waitForSelector('.dw-admin-dialog[open]');
    await admin.click('.dw-admin-dialog[open] .btn-danger');
  }
  const sample='.form-sample';
  await click('Edit form');
  await click('+ Add field');
  const inputs=await admin.$$('.form-field[open] .form-pair:first-of-type input');
  assert.equal(inputs.length,2);
  await inputs[0].type('Your city');
  await inputs[1].type('Tu ciudad');
  await click('ES', '.form-preview');
  assert.match(await admin.$eval(sample,e=>e.textContent),/Tu ciudad/);
  assert.ok(await admin.$eval(sample+' button[type=button]:last-child',e=>e.disabled));
  await click('Save draft');
  await admin.waitForFunction(()=>document.querySelector('#community-forms > [role=status]').textContent==='Draft saved');
  const visitor=await open('/contact.html',375);
  const submit='.dw-form [type=submit]';
  await visitor.waitForSelector(submit+':enabled');
  assert.doesNotMatch(await visitor.$eval('.dw-form',e=>e.textContent),/Your city/);
  await visitor.click(submit);
  await visitor.waitForSelector('.dw-form [role=status] a');
  assert.equal(await visitor.$$eval('.dw-form [aria-invalid=true]',nodes=>nodes.length),3);
  for(const [name,value] of Object.entries({name:'Reader',email:'reader@example.test',message:'<b>An inquiry</b>'})) {
    await visitor.type('.dw-form [name="'+name+'"]',value);
  }
  await click('Publish');await confirm();
  await admin.waitForFunction(()=>document.querySelector('#community-forms > [role=status]').textContent==='Published');
  await visitor.bringToFront();
  await visitor.click(submit);
  await visitor.waitForSelector('.dw-form input[name^="f_"]');
  assert.match(await visitor.$eval('.dw-form',e=>e.textContent),/Review your answers/);
  assert.equal(await visitor.$eval('[name="message"]',e=>e.value),'<b>An inquiry</b>');
  await visitor.type('input[name^="f_"]','Albuquerque');
  assert.equal(await visitor.evaluate(()=>document.documentElement.scrollWidth),375);
  await visitor.evaluate(()=>{
    const send=window.fetch;let lost=false;
    window.fetch=async(...args)=>{
      const response=await send(...args);
      if(!lost && args[1]?.method==='POST' && response.ok){lost=true;throw new TypeError('offline');}
      return response;
    };
  });
  await visitor.click(submit);
  await visitor.waitForSelector('.dw-form [data-state=error]');
  await visitor.click(submit);
  await visitor.waitForSelector('.dw-form [data-state=success]');
  assert.equal(await db.prepare('SELECT count(*) AS n FROM form_entries').first('n'),1);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM form_mail').first('n'),1);
  const spanish=await open('/es/contact.html',320);
  await spanish.waitForSelector(submit+':enabled');
  assert.match(await spanish.$eval('.dw-form',e=>e.textContent),/Tu ciudad/);
  await spanish.evaluate(async()=>{
    const module=await import(document.querySelector('script[src*="form-embed"]').src);
    const second=document.createElement('div');
    second.dataset.dwFormSlot='contact';
    document.querySelector('[data-dw-form-slot]').after(second);
    await module.mountForm(second);
  });
  assert.equal(await spanish.evaluate(()=>new Set([...document.querySelectorAll('.dw-form label')].map(e=>e.htmlFor)).size),8);
  assert.equal(await spanish.evaluate(()=>document.documentElement.scrollWidth),320);
  await click('← All forms');
  await click('Inbox');
  await admin.waitForSelector('.forms-page .form-filters ~ .form-row button');
  await admin.click('.forms-page .form-filters ~ .form-row button');
  await admin.waitForSelector('.form-entry');
  assert.match(await admin.$eval('.form-entry',e=>e.textContent),/<b>An inquiry<\/b>/);
  assert.equal(await admin.$('.form-entry dd b'),null);
  await click('← Inbox');await click('← All forms');await click('Edit form');
  await click('Version history');
  const restore=await admin.$$('.form-settings .form-row button');
  assert.equal(restore.length,2);
  await restore[1].click();await confirm();
  await admin.waitForSelector('.form-field');
  await click('Publish');await confirm();
  await admin.waitForFunction(()=>document.querySelector('#community-forms > [role=status]').textContent==='Published');
  await spanish.bringToFront();await spanish.reload();await spanish.waitForSelector(submit+':enabled');
  assert.doesNotMatch(await spanish.$eval('.dw-form',e=>e.textContent),/Tu ciudad/);
  await admin.bringToFront();
  await click('← All forms');
  await click('Duplicate');
  await click('Save draft');
  await admin.waitForSelector('.form-field');
  const duplicate=await db.prepare("SELECT * FROM forms WHERE state='draft'").first();
  assert.deepEqual(JSON.parse(duplicate.draft).recipients,[]);
  assert.ok(JSON.parse(duplicate.draft).fields.every(field=>field.id.startsWith('f_')));
  assert.equal(duplicate.live,null);
  await click('← All forms');
  await click('Use Contact template');
  assert.equal(await admin.$$eval('.form-sample label',nodes=>nodes.length),3);
  await click('← All forms');
  await click('New form');
  assert.equal(await admin.$$eval('.form-sample label',nodes=>nodes.length),0);
  await admin.setViewport({width:375,height:850});
  assert.equal(await admin.evaluate(()=>document.documentElement.scrollWidth),375);
  await admin.click('[data-admin-logout]');await admin.waitForSelector('[data-admin-login]:not([hidden])');
  assert.equal(await admin.$('#community-forms'),null);
  assert.deepEqual(errors,[]);
});
