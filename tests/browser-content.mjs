import {editFilm} from './film-editor.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import puppeteer from 'puppeteer';
import {startContent} from '../scripts/content/preview.mjs';
import {startPreview} from '../workers/community/preview-forms.mjs';

test('private Community content, real previews, reload, staged media and access revocation',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'content-ui-'));
  const server=await startContent(18789,dir);
  t.after(async()=>{await server.dispose();await rm(dir,{recursive:true,force:true});});
  const {origin,db}=server;
  const api=origin+'/api/community/v1/admin/';
  const news='news/dead-ballerina-red-razor-las-cruces-2027';
  const before=await readFile('src/'+news+'.md','utf8');
  assert.equal((await fetch(api+'content/library')).status,401);
  const login=await fetch(api+'auth/start',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({email:'admin@example.test'})});
  const browser=await puppeteer.launch({headless:true,args:process.env.CI?['--no-sandbox']:[]});
  t.after(()=>browser.close());
  const page=await browser.newPage(), errors=[];
  page.setDefaultTimeout(process.env.CI?30000:10000);
  await page.setRequestInterception(true);
  page.on('request',r=>r.url().startsWith(origin+'/')||r.url().startsWith('data:')?r.continue():r.abort());
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',d=>d.accept());
  const action=op=>'#community-content [data-do="'+op+'"]';
  const click=async op=>{await page.waitForSelector(action(op),{visible:true});await page.click(action(op));};
  const wait=selector=>page.waitForSelector('#community-content '+selector,{visible:true});
  const fit=async width=>{
    await page.setViewport({width,height:900});
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished));});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page fits '+width);
  };
  await page.goto((await login.json()).localLoginUrl);
  await wait('.tiles');
  assert.equal(await page.evaluate(async url=>(await fetch(url,{method:'POST',body:'{}'})).status,api+'content/save'),403);
  for(const kind of ['members','posts','digests','news']){
    await click('tab:'+kind);
    await wait('.tiles.'+kind);
    if(kind==='posts')assert.equal(await page.$eval('.posts .tile .label span',e=>e.textContent),'EN + ES');
    for(const width of [320,390,768,1360])await fit(width);
  }
  await click('entry:'+news);
  await wait('.paper');
  await fit(390);
  const author = await page.$eval('[data-key=author]',e=>e.getBoundingClientRect().bottom);
  assert.ok(await page.$eval('[data-key=date]',e=>e.getBoundingClientRect().top)>author);
  await fit(1360);
  const paragraph='[data-prose="0"] [contenteditable]';
  await page.focus(paragraph);
  await page.keyboard.press('Home');
  await page.keyboard.type('Local review. ');
  await click('save');
  await page.waitForFunction(()=>document.querySelector('#community-content [data-status]')?.textContent==='Local draft');
  await page.reload();
  await click('entry:'+news);
  await wait('.paper');
  assert.match(await page.$eval(paragraph,e=>e.innerText),/Local review/);
  await click('preview');
  const frame=await (await wait('iframe')).contentFrame();
  await frame.waitForFunction(()=>document.body.innerText.includes('Local review'));
  assert.equal(await page.$eval('#community-content iframe',e=>e.getAttribute('sandbox')),'');
  await click('phone');
  assert.equal(await page.$eval('#community-content iframe',e=>e.offsetWidth),390);
  await click('close');
  await click('discard');
  await click('tab:members');
  await click('entry:members/ben-arndt');
  await wait('[data-key=name]');
  await click('pick:img:image');
  await (await wait('input[type=file]')).uploadFile('src/img/about/ben.jpg');
  await page.waitForSelector('.asset img[src*="review"]');
  await click('save');
  await wait('[data-do=discard]');
  await click('preview');
  const member=await (await wait('iframe')).contentFrame();
  await member.waitForSelector('img[src^="data:image/webp"]');
  await click('close');
  await click('discard');
  await editFilm({page,click,wait,fit});
  await click('close');
  await click('discard');
  await click('entry:posts/fronteras');
  await click('entry:es/fronteras-micro-film-festival');
  await wait('[data-do="entry:posts/fronteras"]');
  for(const width of [320,390,768,1360])await fit(width);
  assert.equal(await readFile('src/'+news+'.md','utf8'),before);
  await db.prepare('UPDATE community_admin_directory SET users=? WHERE id=1').bind(JSON.stringify([
    {name:'Test owner',email:'owner@example.test',role:'super_admin'},
    {name:'Test admin',email:'admin@example.test',role:'limited_admin'}])).run();
  assert.equal(await page.evaluate(async url=>(await fetch(url)).status,api+'content/library'),404);
  assert.equal(await page.evaluate(async url=>{
    const session=await (await fetch(url+'session')).json();
    return (await fetch(url+'content/save',{method:'POST',headers:{'Content-Type':'application/json','X-Dustwave-CSRF':session.csrfToken},
      body:JSON.stringify({id:'posts/permission-check',sha:null,revision:null,values:{}})})).status;
  },api),404);
  assert.deepEqual(errors,[]);
});

test('the normal form launcher does not bind the content service',async t=>{
  const {origin,dispose}=await startPreview(18790);
  t.after(dispose);
  const api=origin+'/api/community/v1/admin/';
  const post=(op,data)=>fetch(api+op,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
  const login=await (await post('auth/start',{email:'admin@example.test'})).json();
  const token=new URL(login.localLoginUrl).hash.split('=')[1];
  const exchange=await post('auth/exchange',{token});
  const cookie=exchange.headers.get('set-cookie').split(';')[0];
  const state=await (await fetch(api+'state',{headers:{cookie}})).json();
  assert.ok(state.formsEnabled);
  assert.ok(!state.contentEnabled);
  assert.equal((await fetch(api+'content/library',{headers:{cookie}})).status,404);
});
