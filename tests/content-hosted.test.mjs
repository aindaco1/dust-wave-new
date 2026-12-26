import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import puppeteer from 'puppeteer';
import {startPreview} from '../workers/community/preview-forms.mjs';

test('hosted importer, block, preview, revision conflicts and explicit approval use only private D1',async t=>{
  const {origin,db,dispose}=await startPreview(18791,'dev','hosted');
  t.after(dispose);
  const api=origin+'/api/community/v1/admin/';
  assert.equal((await fetch(api+'content/drafts')).status,401);
  assert.equal((await fetch(origin+'/api/community/v1/content/publications')).status,401);
  const login=await fetch(api+'auth/start',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({email:'admin@example.test'})});
  const browser=await puppeteer.launch({headless:true,args:process.env.CI?['--no-sandbox']:[]});
  t.after(()=>browser.close());
  const page=await browser.newPage(),errors=[];
  await page.setRequestInterception(true);
  page.on('request',r=>r.url().startsWith(origin+'/')||r.url().startsWith('data:')?r.continue():r.abort());
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  const wait=s=>page.waitForSelector('#community-content '+s,{visible:true,timeout:10000});
  const click=async op=>(await wait('[data-do="'+op+'"]')).click();
  await page.goto((await login.json()).localLoginUrl);
  await page.waitForSelector('#community-tab-content',{timeout:10000});
  await page.click('#community-tab-content');
  await click('tab:digests');
  await click('import');
  const raw=await readFile('src/news/digests/diy-digest-15.md','utf8');
  await page.$eval('[data-source]',(el,v)=>el.value=v,raw);
  await click('read');
  const field=await wait('[data-key=issue]');
  assert.ok(raw.endsWith(await field.evaluate(e=>e.value)));
  await click('block');
  await page.keyboard.type('**Editorial note**');
  await click('save');
  await wait('[data-do=discard]');
  const draft=await db.prepare('SELECT * FROM content_drafts').first();
  assert.equal(draft.state,'draft');
  assert.equal(JSON.parse(draft.data).blocks[0].text,'**Editorial note**');
  const conflict=await page.evaluate(async ({api,draft})=>{
    const session=await (await fetch(api+"session")).json();
    const send=async (op,revision,key)=>fetch(api+'content/record',{method:'POST',headers:{'Content-Type':'application/json','X-Dustwave-CSRF':session.csrfToken},
      body:JSON.stringify({id:draft.id,sha:draft.sha,op,revision,key,data:JSON.parse(draft.data)})}).then(r=>r.status);
    return [await send('save',null),await send('publish',draft.revision,'unreviewed')];
  },{api,draft});
  assert.deepEqual(conflict,[409,409]);
  await click('preview');
  const frame=await (await wait('iframe')).contentFrame();
  await frame.waitForFunction(()=>document.body.innerText.includes('Editorial note'),{timeout:7000});
  await click('publish');
  await wait('.tiles');
  const queued=await db.prepare('SELECT * FROM content_drafts').first();
  assert.equal(queued.state,'queued');
  assert.equal(queued.preview,null);
  assert.deepEqual(errors,[]);
  assert.ok(!(await (await fetch(origin+'/admin/community/content.json')).text()).includes('Editorial note'));
});
