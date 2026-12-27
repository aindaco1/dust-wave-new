import { checkAwards } from './content-awards.js';
import { checkCredits } from './content-credits.js';
import { startEntry } from './content-name.js';
import { checkBlock, checkProse } from './blocks.js';

function check(ok,message){
  if(!ok)throw Object.assign(new Error(message),{status:422});
}

// A new film is a single private revision. Shared fields are supplied only once.
// Keep the two short lists local to the creation flow. Published pages use their existing schema.
const shared=['date','img','imgDisplay','imgInvert','hoverVideoWebm','hoverVideoMp4','hoverVideoPoster','hoverVideoWrap'];
export function filmPages(id,values,ready=true){
  check(values && typeof values==='object' && !Array.isArray(values),'Check the film draft.');
  const {es,...en}=values;
  check(es && typeof es==='object' && !Array.isArray(es),'Add the Spanish page.');
  check(startEntry('posts',en.title).id===id,'The English title sets the address. Start a new film to change it.');
  for(const key of [...shared,'tags','directors','syndicate']){
    check(!Object.hasOwn(es,key),'Edit shared film details once.');
  }
  for(const [language,page] of [['English',en],['Spanish',es]]){
    check(Array.isArray(page.body)&&page.body.length===1,'Check the '+language+' body.');
    checkProse(page.body[0]);
    checkCredits(page.credits);
    checkAwards(page.awards);
    check(!page.awards?.some(a=>a.target),'Choose a festival on this page.');
    check(!('issue' in page || 'assets' in page),'Unexpected film fields.');
    if(page.blocks){
      check(Array.isArray(page.blocks)&&page.blocks.length<=20,'Check the content blocks.');
      for(const block of page.blocks){
        check(['start','end'].includes(block?.position),'Choose a block position.');
        checkBlock(block.text);
      }
    }
    if(ready){
      for(const [field,label] of Object.entries({title:'Title',summary:'Short description',imgAlt:'Image alt text'})){
        check(typeof page[field]==='string' && page[field].trim(),language+' · '+label+' is required.');
      }
      check(page.body[0].trim() || page.blocks?.length,language+' · Add the film description.');
    }
  }
  if(ready){
    check(en.img && en.date,'Choose a featured image and release date.');
    check(Array.isArray(en.directors) && en.directors.length && en.directors.every(n=>typeof n==='string'&&n.trim()&&n===n.trim()) &&
      new Set(en.directors).size===en.directors.length,'Enter each director once.');
    check(Array.isArray(en.tags)&&en.tags.length&&new Set(en.tags).size===en.tags.length,'Choose at least one film tag.');
    check(!en.tags.includes('released')||!en.tags.includes('coming-soon'),'Choose either Released or Coming soon.');
  }
  const translated={...es};
  for(const key of shared)if(Object.hasOwn(en,key))translated[key]=en[key];
  return {en,es:translated};
}
