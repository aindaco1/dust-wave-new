import test from 'node:test';
import {responseFor} from './fixtures/podcast-admin-mock-api.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import puppeteer from 'puppeteer';
import {startPreview} from '../workers/community/preview-forms.mjs';

test('shared dashboard keeps workspace boundaries and locale',{timeout:60000},async t=>{
  const preview=await startPreview(18836);
  t.after(()=>preview.dispose());
  const browser=await puppeteer.launch({args:process.env.CI?['--no-sandbox']:[]});
  t.after(()=>browser.close());
  const page=await browser.newPage(), requests=[];
  await page.setRequestInterception(true);
  page.on('request',r=>{
    const url=new URL(r.url());
    requests.push(url.pathname);
    if(url.origin!==preview.origin)return r.abort();
    if(url.pathname==='/v1/admin/session')return r.respond({status:401,contentType:'application/json',body:'{}'});
    return r.continue();
  });
  for(const [locale,width] of [['',1440],['/es',320]]){
    await page.setViewport({width,height:860});
    await page.goto(preview.origin+locale+'/admin/community/');
    await page.evaluate(()=>sessionStorage.setItem('dw:workspace','https://invalid.test/'));
    await page.goto(preview.origin+locale+'/admin/').catch(e=>{if(!e.message.includes('ERR_ABORTED'))throw e;});
    await page.waitForSelector('[data-admin-login]',{visible:true});
    // The production widget waits for a measurable host before adding its iframe.
    // The local auth fixture leaves this container empty, just as it is at first render.
    const hostWidth=await page.$eval('[data-admin-login] [data-community-challenge]',el=>el.getBoundingClientRect().width);
    assert.ok(hostWidth>=150 && hostWidth<=300,'An empty Turnstile host must be measurable');
    assert.equal(hostWidth===300,width===1440);
    assert.equal(new URL(page.url()).pathname,locale+'/admin/community/');
    assert.equal(await page.$$eval('.dw-bar nav a',els=>els.length),2);
    const colors=await page.$eval('.dw-bar [aria-current]',el=>{
      const style=getComputedStyle(el);
      return [style.color,style.backgroundColor];
    });
    assert.deepEqual(colors,['rgb(21, 21, 21)','rgb(246, 241, 233)']);
    assert.equal(await page.$eval('.dw-bar [aria-current]',el=>el.pathname),locale+'/admin/community/');
    assert.ok(!requests.some(p=>p==='/v1/admin/session'||p.includes('podcast-admin.js')));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await Promise.all([page.waitForNavigation(),page.click('.dw-bar nav a:last-child')]);
    assert.equal(new URL(page.url()).pathname,locale+'/admin/podcasts/');
    assert.equal(await page.$eval('.dw-bar [aria-current]',el=>el.pathname),locale+'/admin/podcasts/');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    requests.length=0;
  }
  await page.evaluate(()=>sessionStorage.setItem('dw:workspace','podcastAdmin'));
  await page.goto(preview.origin+'/es/admin/?target=ignore#magic-link=ignore').catch(e=>{
    if(!e.message.includes('ERR_ABORTED'))throw e;
  });
  await page.waitForSelector('[data-podcast-auth]');
  assert.equal(page.url(),preview.origin+'/es/admin/podcasts/');
  assert.ok(!requests.some(p=>p==='/api/community/v1/admin/session'));
  // Open the original link directly. Neither a saved preference nor a failure
  // on the other API may interrupt this sign-in or a later edit.
  const response=await fetch(preview.origin+'/api/community/v1/admin/auth/start',{
    method:'POST',headers:{Origin:preview.origin,'Content-Type':'application/json'},
    body:JSON.stringify({email:'admin@example.test'})
  });
  requests.length=0;
  await page.setViewport({width:1440,height:900});
  await page.goto((await response.json()).localLoginUrl);
  await page.waitForSelector('#community-tab-users',{visible:true});
  assert.equal(new URL(page.url()).hash,'');
  await page.click('#community-tab-users');
  const field='[data-user-card] [name=name]';
  await page.waitForSelector(field,{visible:true});
  await page.type(field,' unsaved');
  const before=await page.$eval(field,input=>input.value);
  for(const selector of ['.dw-bar nav a:last-child','.dw-bar__language']){
    const pending=new Promise(resolve=>page.once('dialog',async dialog=>{
      await dialog.dismiss();
      resolve(dialog.type());
    }));
    await page.click(selector);
    assert.equal(await pending,'beforeunload');
    assert.equal(await page.$eval(field,input=>input.value),before);
    assert.equal(await page.$eval('#community-tab-users',el=>el.getAttribute('aria-selected')),'true');
  }
  assert.ok(!requests.includes('/v1/admin/session'));
  page.once('dialog',dialog=>dialog.accept());
  await page.click('[data-users-discard]');
  await page.waitForFunction(selector=>!document.querySelector(selector).value.includes('unsaved'),{},field);
  await page.click('.dw-account button:nth-child(2)');
  await page.waitForSelector('[data-admin-login]',{visible:true});
  await page.waitForFunction(()=>document.querySelector('[data-admin-status]').textContent.includes('Could not confirm'));
  assert.ok(!requests.some(path=>path.endsWith('/admin/users/save')));
  const clockRoot=preview.origin+'/shared/dust-wave-platform/packages/worker-core/src/';
  for(const file of ['date-time.js','timezones.js','index.js']){
    const asset=await fetch(clockRoot+file);
    assert.equal(asset.status,file==='index.js'?404:200,file);
    await asset.body.cancel();
  }
  await exercisePodcastReview(browser,preview.origin);
  const entry=await readFile('dev/admin/index.html','utf8');
  assert.match(entry,/noindex/);
  assert.doesNotMatch(entry,/podcast-admin\.js|community\/admin\.js/);
});

async function exercisePodcastLayout(page){
  const trigger='.podcast-admin__episode-context .podcast-help';
  await page.focus(trigger);
  await page.waitForSelector('.podcast-tip:not([hidden])',{visible:true});
  assert.equal(await page.$eval('#podcast-selected-episode',control=>{
    const help=document.querySelector('.podcast-tip:not([hidden])');
    return control.getAttribute('aria-describedby').split(' ').includes(help.id);
  }),true);
  await page.keyboard.press('Escape');
  assert.equal(await page.$eval(trigger,button=>button.getAttribute('aria-expanded')),'false');
  assert.equal(await page.$eval('#podcast-embed-code',el=>el.getAttribute('aria-describedby')),
    'podcast-embed-help podcast-embed-status');

  await page.click('#podcast-tab-settings');
  await page.waitForSelector('#podcast-show-title',{visible:true});
  await page.waitForSelector('#podcast-show-create-toggle',{visible:true,timeout:5000});
  const descriptionsShareRow=()=>page.evaluate(()=>
    document.querySelector('#podcast-show-description').getBoundingClientRect().top===
    document.querySelector('#podcast-show-description-en').getBoundingClientRect().top);
  assert.equal(await descriptionsShareRow(),true);
  await page.setViewport({width:390,height:844});
  assert.equal(await descriptionsShareRow(),false);
  assert.ok(await page.$eval('#podcast-show-title',el=>
    el.offsetHeight>=44 && parseFloat(getComputedStyle(el).fontSize)>=16));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  await page.setViewport({width:1440,height:900});
  await page.click('#podcast-tab-episodes');
  await page.waitForSelector('#podcast-panel-episodes [data-workflow-step="media"][aria-selected="true"]');
}

// Route both tabs to fixtures. Never submit a real login or probe a live API.
async function exercisePodcastReview(browser,origin){
  const page=await browser.newPage(), calls=[];
  const shell=(await readFile('dev/admin/podcasts/index.html','utf8'))
    .replace(/data-api-origin="[^"]*"/,'data-api-origin="'+origin+'"');
  const intercept=async tab=>{
    await tab.setRequestInterception(true);
    tab.on('request',r=>{
      const url=new URL(r.url()),path=url.pathname;
      if(url.origin!==origin)return r.abort();
      if(path==='/admin/podcasts/')return r.respond({contentType:'text/html',body:shell});
      if(path.startsWith('/v1/admin/')){
        calls.push(path);
        const route=path==='/v1/admin/auth/exchange'?'/v1/admin/session':path;
        return r.respond(responseFor({url:route+url.search,headers:{host:url.host},method:'GET'},'admin'));
      }
      return r.continue();
    });
  };
  await intercept(page);
  await page.setViewport({width:1440,height:900});
  const query='?show=show_opera_en_la_selva&episode=episode_mock&step=media&target=working_master';
  const review=origin+'/admin/podcasts/'+query;
  await page.goto(review+'#magic-link=fixture');
  await page.waitForFunction(()=>document.querySelector('[data-podcast-current-episode]')?.value==='episode_mock');
  await page.waitForSelector('#podcast-panel-episodes[data-podcast-workflow-step="media"] [data-workflow-step="media"][aria-selected="true"]');
  // The navigator clears review parameters only after resolving the target.
  assert.equal(page.url(),origin+'/admin/podcasts/');
  assert.equal(calls.filter(p=>p==='/v1/admin/auth/exchange').length,1);
  assert.ok(!calls.includes('/v1/admin/session'));
  await exercisePodcastLayout(page);
  await page.evaluate(()=>{
    const title=document.querySelector('[data-podcast-episode-form] [name=title]');
    title.value='Unsaved';
    title.dispatchEvent(new Event('input',{bubbles:true}));
  });
  const other=await browser.newPage();
  await intercept(other);
  await other.goto(origin+'/admin/community/');
  await other.waitForSelector('[data-admin-login]',{visible:true});
  assert.ok(!calls.includes('/v1/admin/session'),'Community must not rotate the Podcast CSRF token');
  await other.close();
  await page.bringToFront();
  const dismissed=new Promise(resolve=>page.once('dialog',async dialog=>{
    await dialog.dismiss();
    resolve(dialog.type());
  }));
  await page.click('.dw-bar nav a:first-child');
  assert.equal(await dismissed,'beforeunload');
  assert.equal(await page.$eval('[data-podcast-episode-form] [name=title]',el=>el.value),'Unsaved');
  await page.close();
}

test('both dashboard entry languages keep the site icons before navigation',async()=>{
  const icons=async path=>{
    const html=await readFile('dev/'+path+'index.html','utf8');
    return html.match(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g);
  };
  const site=await icons('');
  assert.ok(site?.length);
  for(const path of ['admin/','es/admin/'])assert.deepEqual(await icons(path),site,path);
});
