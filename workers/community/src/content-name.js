import slugify from '@sindresorhus/slugify';

// Use Eleventy's rule for both the live filename and the published URL.
export const contentSlug=title=>slugify(title,{decamelize:false});

export function startEntry(kind,title){
  const invalid=()=>{throw Object.assign(new Error('Choose a shorter title or name with letters or numbers.'),{status:422});};
  if(!['posts','news','members'].includes(kind)||typeof title!=='string'||title.length>200||/[<>"\x00-\x1f]|\{[%{#]/.test(title))invalid();
  title=title.trim();
  const slug=contentSlug(title);
  if(!/^[a-z0-9][a-z0-9-]{0,124}$/.test(slug)||slug in Object.prototype)invalid();
  const values=kind==='members'?{name:title}:{title,body:['']};
  if(kind==='posts')values.es={title,body:['']};
  return {id:kind+'/'+slug,values};
}
