import {prepare} from '../scripts/content/release.mjs';
import {editFilm} from './film-editor.mjs';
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
  await db.prepare('UPDATE community_admin_directory SET users=? WHERE id=1').bind(JSON.stringify([
    {name:'Owner',email:'owner@example.test',role:'super_admin'},
    {name:'Editor',email:'admin@example.test',role:'limited_admin'}])).run();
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
  assert.equal(await page.$('#community-tab-users'),null);
  assert.equal(await page.evaluate(async url=>(await fetch(url)).status,api+'users'),403);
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
  await editFilm({page,click,wait});
  await click('publish');
  await wait('.tiles.posts');
  const film=await db.prepare("SELECT * FROM content_drafts WHERE id='posts/manana-s-sky'").first();
  assert.equal(film.state,'queued');
  assert.equal(film.sha,null);
  const data=JSON.parse(film.data);
  assert.deepEqual(data.directors,['Alex Example','Sam Example']);
  assert.deepEqual(data.tags,['drama']);
  assert.equal(data.es.title,'El cielo de mañana');
  assert.equal(data.es.blocks[0].text,'**Fin.**');
  assert.ok(!(await (await fetch(origin+'/admin/community/content.json')).text()).includes('El cielo de mañana'));
  assert.deepEqual(errors,[]);
  assert.ok(!(await (await fetch(origin+'/admin/community/content.json')).text()).includes('Editorial note'));
  // Drive the same authenticated endpoints with no publisher or external dispatch.
  for(const job of [
    {id:'news/test-sky',values:{title:'Test sky',date:'2026-12-05',summary:'Description',img:'/img/stills/big-sword.jpg',body:['First paragraph']}},
    {id:'members/test-editor',values:{slug:'test-editor',name:'Test Editor',img:'/img/about/ben.jpg',column:'left',order:1}}
  ]){
    const statuses=await page.evaluate(async({api,job})=>{
      const {csrfToken}=await (await fetch(api+'session')).json();
      const post=(op,body)=>fetch(api+'content/record',{method:'POST',headers:{'Content-Type':'application/json','X-Dustwave-CSRF':csrfToken},
        body:JSON.stringify({id:job.id,sha:null,op,...body})});
      const invalid=await post('save',{revision:null,data:{...job.values,og_video:'/img/bad.mov'}});
      const save=await post('save',{revision:null,data:job.values});
      const {revision}=await save.json();
      const preview=await post('preview',{revision});
      const {key}=await preview.json();
      const publish=await post('publish',{revision,key});
      return [invalid.status,save.status,preview.status,publish.status];
    },{api,job});
    assert.deepEqual(statuses,[422,200,200,200]);
    const queued=await db.prepare("SELECT * FROM content_drafts WHERE id=?").bind(job.id).first();
    assert.equal(queued.state,'queued');
    const release=prepare({...job,sha:null,values:JSON.parse(queued.data)});
    assert.ok(release.files.has('src/'+job.id+'.md'));
  }
  await page.goto(origin+'/es/admin/community/');
  await wait('[data-do="tab:posts"]');
  await click('tab:posts');
  await click('entry:posts/accessory-to-murder');
  assert.equal(await page.$eval('[data-directors] label',e=>e.textContent),'Dirección');
  await (await wait('details.box summary')).click();
  await click('pick:hoverVideoWebm:file');
  await wait('dialog .library button');
  assert.ok(await page.$$eval('dialog .library button',buttons=>buttons.every(b=>b.textContent.endsWith('.webm'))));
  await click('close');
  await click('preview');
  const preview=await (await wait('iframe')).contentFrame();
  const laurel=await preview.waitForSelector('.film-awards img',{timeout:6000});
  assert.equal(await laurel.evaluate(img=>img.getAttribute('src')),'/img/stills/darkredstill.jpg');
  await click('close');
  await click('back');
  await wait('.tiles.posts');
  await click('entry:posts/tecolote');
  await (await wait('details.box summary')).click();
  await wait('.caption-preview a');
  assert.equal(await page.$$eval('.caption-preview a',links=>links.length),2);
  await click('entry:es/tecolote');
  await (await wait('[data-credits=cast] summary')).click();
  const actor='[data-credits=cast] [data-credit="0"] [data-part=name]';
  await (await wait(actor)).evaluate(el=>el.select());
  await page.keyboard.type('Nombre de prueba');
  await click('save');
  await wait('[data-do=discard]');
  await click('back');
  await wait('.tiles.posts');
  await click('entry:posts/tecolote');
  await click('entry:es/tecolote');
  await (await wait('[data-credits=cast] summary')).click();
  assert.equal(await page.$eval(actor,el=>el.value),'Nombre de prueba');
  await click('preview');
  const project=await (await wait('iframe')).contentFrame();
  await project.waitForSelector('.film-credits__cast dd',{timeout:6000});
  assert.deepEqual(await project.$eval('.film-credits__cast dl',el=>[el.querySelector('dt').textContent,el.querySelector('dd').textContent]),['Vidal Hidalgo','Nombre de prueba']);
  assert.equal(await project.$eval('.film-credits__thanks h3',el=>el.textContent),'Agradecimientos');
  await click('close');
  await click('discard');
  await click('tab:members');
  await click('entry:members/ben-arndt');
  await wait('[data-key=website]');
  assert.equal(await page.$eval('[data-key=website]',el=>el.type),'url');
  assert.deepEqual(await page.$eval('[data-key=order]',el=>[el.min,el.max,el.step]),['1','100000','1']);
  assert.deepEqual(errors,[]);
});
