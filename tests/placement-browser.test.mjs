import { test } from 'node:test';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { startPreview } from '../workers/community/preview-forms.mjs';
import { updateForm } from '../workers/community/src/form-admin.js';

test('real bilingual embeds, revised trust wording, error focus and redirects',async t=>{
  const {origin,dispose,db}=await startPreview(18804,process.env.FORMS_BUILD_DIR);
  let browser;
  t.after(async()=>{try {await browser?.close();}finally{await dispose();}});
  browser=await puppeteer.launch({headless:'shell',args:process.env.CI?['--no-sandbox']:[]});
  const errors=[];
  for (const [language,width] of [['en',1280],['es',375]]) {
    const prefix=language==='es'?'/es':'';
    for(const slot of ['branded-content','survey']) {
      const page=await browser.newPage();
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(10000);
      await page.setViewport({width,height:900});
      await page.setRequestInterception(true);
      page.on('request',r=>r.url().startsWith(origin)||r.url().startsWith('data:')?r.continue():r.abort());
      await page.goto(origin+prefix+'/'+slot+'.html',{waitUntil:'domcontentloaded'});
      const send='.dw-form [type=submit]:enabled';
      await page.waitForSelector(send);
      assert.ok(await page.$eval('.dw-form [data-contact-challenge]',node=>node.offsetWidth<=300));
      assert.equal(await page.$('form[action*="formspree"]'),null);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      await page.click(send);
      assert.ok(await page.$('.dw-form [role=status]:focus a'));
      await page.type('.dw-form [name=name]','Example');
      if(slot==='branded-content'){
        await page.type('.dw-form [name=email]','test@example.test');
        await page.type('[name=business]','Test');
        await page.focus('[name=budget]');
        assert.match(await page.$eval('[name=budget]',e=>getComputedStyle(e).backgroundPositionX),/14px/);
        await page.select('[name=budget]','sweet');
        await page.select('[name=location]','albuquerque');
        await page.type('[name=story]','A film');
        await page.click('[name=creative_trust]');
        const {id,draft,revision}=await db.prepare("SELECT id,draft,revision FROM forms WHERE name='Branded Content'").first();
        const updated=JSON.parse(draft);
        updated.fields.at(-1).label[language]+=' *';
        await updateForm(db,id,{action:'publish',draft:updated,revision},'admin@example.test');
        await page.click(send);
        await page.waitForSelector('.dw-form > p[tabindex="-1"]:first-child');
        assert.equal(await page.$eval('[name=creative_trust]',e=>e.checked),false);
        assert.equal(await page.$eval('[name=budget]',e=>e.value),'sweet');
        await page.click('[name=creative_trust]');
      }else{
        assert.equal((await page.$$('.dw-form input[type=checkbox]')).length,28);
        await page.click('[value=tech-writing]');
      }
      await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.click(send)]);
      assert.equal(page.url(),origin+prefix+(slot==='survey'?'/':'/branded-content.html?submitted=1#inquiry'));
      if(slot==='branded-content')await page.waitForSelector('[data-branded-form-success]:not([hidden])');
      await page.close();
    }
  }
  assert.equal(await db.prepare('SELECT count(*) AS n FROM form_entries').first('n'),4);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM form_mail').first('n'),4);
  assert.deepEqual(errors,[]);
});
