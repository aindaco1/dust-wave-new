// Build only from the checked-out public sources. Never read a local draft directory.
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { store, record, fields, roots, filmTags } from './review.mjs';
import { listing } from './media.mjs';

const target=process.argv[2];
if(!['dev','docs'].includes(target))throw new Error('Choose dev or docs.');
const scratch=mkdtempSync(join(tmpdir(),'content-catalog-'));
try{
  const source=store(scratch),items=source.list(),rows={};
  const add=id=>{
    const {base,fields:_,...row}=source.open(id);
    const {doc,regions}=record(id);
    rows[id]={...row,source:doc.body,regions:regions.map(({start,end})=>[start,end])};
    if(row.companion&&!rows[row.companion])add(row.companion);
  };
  for(const item of items)add(item.id);
  mkdirSync(target+'/admin/community',{recursive:true});
  writeFileSync(target+'/admin/community/content.json',JSON.stringify({
    roots,fields,items,rows,filmTags:filmTags(),media:listing(),peaks:readdirSync('src/peaks').filter(n=>n.endsWith('.json')).map(n=>'/peaks/'+n)
  }));
}finally{rmSync(scratch,{recursive:true,force:true});}
