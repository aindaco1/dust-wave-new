// Runs only in the protected main-branch publication workflow.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { check, record, documents, pageFor, library, taxonomyPath } from './review.mjs';
import { checkBlock } from '../../workers/community/src/blocks.js';

const hash=value=>createHash('sha256').update(value).digest('hex');
const upload=/^\/img\/content\/[a-f0-9]{64}\.(jpeg|png|webp)$/;
export function prepare({id,sha,values}){
  const row=record(id,true);
  check(row.sha===sha,'The original changed.',409);
  const uploads=new Map(),allowed=new Set();
  if(values.issue){
    checkBlock(values.issue,allowed);
    allowed.add(values.img);
  }
  for(const [path,asset] of Object.entries(values.assets||{})){
    const peak=/^\/peaks\/[\w-]+\.json$/.test(path);
    check(allowed.has(path) && !existsSync('src'+path) &&
      (peak||/^\/img\/digest\/(?:header|\d{4}-\d\d-\d\d)\/[\w.-]+\.jpe?g$/i.test(path)) &&
      typeof asset==='string' && /^\/img\/content\/[a-f0-9]{64}\.(jpeg|json)$/.test(asset) &&
      asset.endsWith(peak?'.json':'.jpeg'),'Invalid Digest media.');
    uploads.set(path,asset);
  }
  function visit(value){
    if(value && typeof value==='object')return Object.values(value).forEach(visit);
    if(typeof value==='string'&&upload.test(value)&&!existsSync('src'+value))uploads.set(value,value);
  }
  for(const [key,v] of Object.entries(values))if(key!=='assets')visit(v);
  check(uploads.size<=80,'Too many uploads.');
  const files=documents(row,values,uploads);
  const source=files.get(row.path);
  check(source!==row.source,'Nothing changed.');
  for(const path of uploads.keys())check([...files.values()].some(text=>text.includes(path)),'Unreferenced media.');
  if(row.kind!=='members'){
    const url=pageFor({...row,values});
    check(/^\/[a-z0-9/-]+\.html$/.test(url),'Invalid URL.');
    if(row.sha)check(url===pageFor(row),'Review URL changes in source.');
    else check(!library().some(r=>pageFor(record(r.id))===url),'Duplicate URL.');
  }
  return {source,files,uploads};
}

const endpoint = 'https://dustwave.xyz/api/community/v1/content/publications';
const run = (cmd, ...args) => execFileSync(cmd,args,{ encoding:'utf8',maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe'] }).trim();
const git = (...args) => run('git',...args);
async function client() {
  const tokenURL = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  tokenURL.searchParams.set('audience',endpoint);
  const oidc = await fetch(tokenURL,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}});
  check(oidc.ok,'Cannot verify publisher.');
  const {value} = await oidc.json();
  return async (url = '', receipt) => {
    const res = await fetch(endpoint + url,{method:receipt?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{Authorization:'Bearer '+value,'Content-Type':'application/json'},body:receipt&&JSON.stringify(receipt)});
    check(res.ok,'Cannot read approved changes.');
    return res;
  };
}

async function publish() {
  const api = await client();
  const job = await (await api()).json();
  if (!job) return;
  const {revision} = job;
  check(/^[0-9a-f-]{36}$/.test(revision),'Invalid revision.');
  const message = 'Publish website content '+revision;
  let path;
  try { path=record(job.id,true).path; }
  catch { await api('',{revision,commit:null});throw new Error('Invalid record.'); }
  // A completed push can outlive the response. Reconcile before attempting another write.
  let commit = git('log','--fixed-strings','--grep='+message,'--format=%H','-1','--',path);
  let digest;
  if (commit) digest = hash(execFileSync('git',['show',commit+':'+path]));
  else {
    try {
      const {source,files:changes,uploads} = prepare(job);
      digest = hash(source);
      const files = [...changes.keys()];
      for (const [target,image] of uploads) {
        const bytes = Buffer.from(await (await api('?path='+encodeURIComponent(image))).arrayBuffer());
        check(bytes.length<=8388608 && image.endsWith('/'+hash(bytes)+'.'+image.split('.').at(-1)),'Invalid upload.');
        if(image.endsWith('.json')){
          const peaks=JSON.parse(bytes.toString('utf8'));
          check(Array.isArray(peaks.data)&&peaks.data.every(Number.isFinite),'Invalid waveform.');
        }else{
        const photo = sharp(bytes,{limitInputPixels:24000000});
        const info = await photo.metadata();
        check(!info.pages && image.endsWith('.'+info.format),'Unsupported image.');
        await photo.stats();
        }
        const file = 'src'+target;
        mkdirSync(dirname(file),{recursive:true});
        writeFileSync(file,bytes,{flag:'wx'});
        files.push(file);
      }
      for(const [file,text] of changes){
        writeFileSync(file,text,{flag:job.sha || file===taxonomyPath ? 'w':'wx'});
      }
      if(changes.has(taxonomyPath))run('node','--test','tests/project-taxonomy.test.mjs');
      // Suppress build output because diagnostic excerpts can contain unpublished text.
      run('npm','run','build');
      git('add','--',...files);
      check(git('diff','--cached','--name-only'),'No source changes.');
      git('-c','user.name=Dust Wave Publishing','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com',
        'commit','--quiet','-m',message,'--',...files);
      commit = git('rev-parse','HEAD');
    } catch {
      await api('',{revision,commit:null});
      throw new Error('Revision rejected. Review the private draft.');
    }
    // A stale checkout cannot overwrite a newer head. Leave ambiguous results queued.
    git('push','origin','HEAD:refs/heads/main');
  }
  await api('',{revision,commit,digest});
  appendFileSync(process.env.GITHUB_OUTPUT,'published=true\n');
  console.log('Publication submitted at '+commit);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  publish().catch(() => { console.error('Publication stopped. Check the private queue and main branch.'); process.exitCode=1; });
}
