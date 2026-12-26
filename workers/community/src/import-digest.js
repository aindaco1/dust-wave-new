import { parseDocument } from 'yaml';

const accepted = new Set(['title','date','summary','img','imgAlt','author','syndicate','og_image','og_alt','share_text']);
export function digestId(title) {
  const number=/^DIY Filmmaker Digest ([1-9]\d{0,5})\b/.exec(title)?.[1];
  if (!number) throw new Error('Use the generated DIY Filmmaker Digest title with its issue number.');
  return 'digests/diy-digest-'+number;
}

export function importDigest(source) {
  const invalid=()=>{throw new Error('Choose a generated Digest Markdown file with its original header and body.');};
  if(typeof source!=='string'||source.length>180000)invalid();
  const header=/^\uFEFF?---\r?\n([\s\S]{1,8192}?)\r?\n---[ \t]*\r?\n/.exec(source);
  if(!header)invalid();
  const doc=parseDocument(header[1],{schema:'core',stringKeys:true});
  if(doc.errors.length||doc.warnings.length)invalid();
  const fields=doc.toJS({maxAliasCount:0});
  if(!fields||!['title','date','summary','img'].every(k=>typeof fields[k]==='string'&&fields[k].trim()))invalid();
  for(const [key,value] of Object.entries(fields)){
    if(!accepted.has(key))invalid();
    if(key==='syndicate'){
      if(!Array.isArray(value)||!value.every(v=>['substack','fediverse'].includes(v)))invalid();
    }else if(typeof value!=='string'||/[<>\0]|\{[{%#]/.test(value))invalid();
  }
  const issue=source.slice(header[0].length);
  if(!issue.trim())invalid();
  return {id:digestId(fields.title),values:{...fields,issue}};
}
