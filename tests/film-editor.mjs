import assert from 'node:assert/strict';

// Exercise the same editor against the local Eleventy preview and the hosted D1 adapter.
export async function editFilm({page,click,wait,fit}){
  const fill=(key,value)=>page.$eval('[data-key="'+key+'"]',(input,text)=>{
    input.value=text;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  },value);
  for(const [kind,label,slug,key] of [['members','María León','maria-leon','name'],['news','Sky & Sea','sky-and-sea','title']]){
    await click('tab:'+kind);
    await click('create');
    const input=await wait('[data-entry-title]');
    await input.type(label);
    assert.equal(await page.$eval('[data-filename]',e=>e.textContent),slug+'.md');
    await input.press('Backspace');
    assert.notEqual(await page.$eval('[data-filename]',e=>e.textContent),slug+'.md');
    await input.type(label.at(-1));
    await input.press('Enter');
    await wait('[data-key="'+key+'"]');
    assert.equal(await page.$eval('[data-key="'+key+'"]',el=>el.value),label);
    assert.ok((await page.$eval('#community-content aside',el=>el.textContent)).includes(slug+'.md'));
    await click('back');
  }
  await click('tab:posts');
  await click('create');
  await (await wait('[data-entry-title]')).type('Big Sword');
  assert.equal(await page.$eval('[data-filename]',e=>e.value),'big-sword.md');
  await click('start-entry');
  await wait('[data-entry-error]:not(:empty)');
  await page.$eval('[data-entry-title]',el=>el.value="Mañana's Sky");
  await click('start-entry');
  await wait('[data-film-tags]');
  await click('save');
  await wait('[data-do=discard]');
  await click('preview');
  await page.waitForFunction(()=>{
    const panel=document.querySelector('#community-content');
    return !panel.hasAttribute('aria-busy') && panel.querySelector('[data-feedback]')?.textContent;
  });
  assert.equal(await page.$('#community-content [data-do=publish]'),null);
  await click('back');
  await click('entry:posts/manana-s-sky');
  await wait('[data-film-tags]');
  await fill('directors','Alex Example, Sam Example');
  assert.equal(await page.$$eval('[data-directors] .admin-items__item',items=>items.length),2);
  await page.click('[data-directors] button[aria-label$="Sam Example"]');
  await (await wait('[data-key=directors]')).type('Sam Example');
  await page.keyboard.press('Enter');
  await fill('date','2026-03-18');
  await page.select('[data-film-tags]','drama');
  await page.select('[data-film-tags]','animation');
  await click('untag:animation');
  await click('pick:img:image');
  await (await wait('dialog input[type=search]')).type('stills/big-sword.jpg');
  await (await wait('dialog .library button')).click();
  await wait('.asset img');
  await fill('summary','A short film');
  await fill('imgAlt','The open sky');
  await page.type('.dw-editor__surface','English story.');
  await (await wait('[data-do="language:es"]')).press('Enter');
  await wait('[data-do="language:es"][aria-pressed="true"]');
  await wait('[data-key="es.title"]');
  await fill('es.title','El cielo de mañana');
  await fill('es.summary','Un cortometraje');
  await fill('es.imgAlt','El cielo abierto');
  await page.type('.dw-editor__surface','Historia en español.');
  await click('block');
  await page.keyboard.type('**Fin.**');
  if(fit)for(const width of [320,390,768,1360])await fit(width);
  await click('save');
  await page.waitForSelector('#community-content [data-do=save]:disabled');
  await click('preview');
  const frame=await (await wait('iframe')).contentFrame();
  await frame.waitForFunction(()=>document.body.innerText.includes('Historia en español.')&&document.body.innerText.includes('Fin.'));
  assert.equal(await page.$eval('[data-preview-path]',el=>el.textContent),'/es/project/manana-s-sky.html');
  await page.select('[data-preview-language]','en');
  await frame.waitForFunction(()=>document.body.innerText.includes('English story.'));
  assert.equal(await page.$eval('[data-preview-path]',el=>el.textContent),'/project/manana-s-sky.html');
  assert.ok(!await frame.evaluate(()=>document.body.innerText.includes('Historia en español.')));
}
