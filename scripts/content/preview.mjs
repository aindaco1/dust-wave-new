import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, mkdirSync } from 'node:fs';
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { store, record, check, documents, pageFor, filmTags } from './review.mjs';
import { startPreview } from '../../workers/community/preview-forms.mjs';

const execute=promisify(execFile);
const read=path=>readFile(path,'utf8');
import { listing } from './media.mjs';

export async function render(input,language='en',staged=new Map()) {
  const row=record(input.id,true);
  check(row.sha===input.sha,'Source changed. Reopen this record.',409);
  const files=withAssets(input.values,staged);
  const changes=documents(row,input.values,files);
  const page=pageFor({...row,values:input.values});
  const url=row.kind==='members' && language==='es'?'/es/about.html':page;
  check(/^\/[a-z0-9/-]+\.html$/.test(url),'Check the page title.');
  const dir=await mkdtemp(join(tmpdir(),'dust-content-'));
  try {
    const exclude=['img','peaks','pdf'];
    await cp('src',join(dir,'src'),{recursive:true,filter:path=>!exclude.some(f=>path==='src/'+f)});
    for(const item of ['node_modules','shared','lib','package.json',...exclude.map(f=>'src/'+f)]) {
      await symlink(resolve(item),join(dir,item));
    }
    await cp('.eleventy.js',join(dir,'.eleventy.js'));
    for(const [path,source] of changes)await writeFile(join(dir,path),source);
    // Run only the website renderer, in an isolated directory without service credentials.
    await execute(process.execPath,['node_modules/.bin/eleventy','--quiet'],{
      cwd:dir,timeout:60000,maxBuffer:2**21,env:{PATH:process.env.PATH,ELEVENTY_ENV:'development',
        CONTACT_FORMS:'true',BRANDED_CONTENT_FORMS:'true',SURVEY_FORMS:'true'}
    });
    async function output(url){
      let html=await read(dir+'/dev'+url);
      for(const [path,file] of files) if(html.includes(path)&&!path.endsWith('.json')){
        const uri='data:image/'+file.split('.').at(-1)+';base64,'+(await readFile(file)).toString('base64');
        html=html.replaceAll(path,uri);
      }
      return {html,url};
    }
    const feed=[];
    for(const path of ['/feed/feed.xml','/feed/index.xml','/substack-export'+url]){
      if(!existsSync(dir+'/dev'+path))continue;
      const next=await read(dir+'/dev'+path);
      if (!existsSync('dev'+path) || next!==await read('dev'+path))feed.push(path);
    }
    const result={...await output(url),feed};
    if(changes.size>1)result.es=await output(pageFor({kind:'es',slug:row.slug}));
    return result;
  } finally {await rm(dir,{recursive:true,force:true});}
}

function withAssets(values,staged){
  const all=new Map(staged);
  for(const [path,image] of Object.entries(values.assets||{})){
    check(staged.has(image),'Missing upload.');
    all.set(path,staged.get(image));
  }
  return all;
}

export function contentService(directory){
  const folder=join(directory,'uploads');
  mkdirSync(folder,{recursive:true,mode:0o700});
  const staged=new Map();
  for(const file of readdirSync(folder).filter(n=>/^[a-f0-9]{64}\.(webp|jpeg|json)$/.test(n))){
    staged.set('/img/review/'+file,join(folder,file));
  }
  const drafts=store(directory,staged),media=listing(),paths=new Set(media);
  const json=value=>Response.json(value,{headers:{'Cache-Control':'private, no-store'}});
  let busy=false;
  return async request=>{
    const url=new URL(request.url);
    const op=url.pathname.split('/').at(-1);
    try {
      if(request.method==='GET'){
        if(op==='library')return json({items:drafts.list(),filmTags:filmTags(),media:[...staged.keys(),...media],peaks:readdirSync('src/peaks').map(n=>'/peaks/'+n)});
        if(op==='record')return json(drafts.open(url.searchParams.get('id'),url.searchParams.has('create')));
        if(op==='thumb'){
          const image=url.searchParams.get('path');
          check((staged.has(image)||paths.has(image))&&!/\.(mp4|webm|mov)$/i.test(image),'Unknown artwork.',404);
          const bytes=await sharp(staged.get(image)||'src'+image).rotate().resize(640,430,{fit:'inside',withoutEnlargement:true}).webp().toBuffer();
          return new Response(bytes,{headers:{'Content-Type':'image/webp','Cache-Control':'private, max-age=120'}});
        }
      }
      check(request.method==='POST','Unsupported action.',405);
      if(op==='upload'){
        const input=Buffer.from(await request.arrayBuffer());
        if(url.searchParams.has('peaks')||url.searchParams.has('digest')){
          const peaks=url.searchParams.has('peaks');
          check(peaks?Array.isArray(JSON.parse(input).data):(await sharp(input,{limitInputPixels:24000000}).metadata()).format==='jpeg');
          const name=createHash('sha256').update(input).digest('hex')+(peaks?'.json':'.jpeg');
          const file=join(folder,name),image='/img/review/'+name;
          await writeFile(file,input,{mode:0o600});
          staged.set(image,file);
          return json({image});
        }
        const photo=sharp(input,{limitInputPixels:24000000});
        const meta=await photo.metadata();
        check(['png','jpeg','webp'].includes(meta.format) && !meta.pages,'Choose a still JPEG, WebP or PNG.');
        const bytes=await photo.rotate().webp({quality:90}).toBuffer();
        const name=createHash('sha256').update(bytes).digest('hex')+'.webp';
        const file=join(folder,name),image='/img/review/'+name;
        if(!staged.has(image))await writeFile(file,bytes,{mode:0o600});
        staged.set(image,file);
        return json({image});
      }
      const data=await request.json();
      if(op==='save')return json(drafts.save(data));
      if(op==='discard')return json(drafts.discard(data));
      check(op==='preview','Unsupported action.',404);
      check(!busy,'A preview is in progress.',409);
      busy=true;
      try {return json(await render(data,data.language,staged));} finally {busy=false;}
    }catch(error){
      const status=error.status||422;
      return Response.json({error:'content_review',message:error.status?error.message:'Unable to render. Check the fields, filename and existing URLs.'},{status});
    }
  };
}

export function startContent(port=18798,dir='.cache/content-review/drafts'){
  return startPreview(port,'dev',contentService(dir));
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const {origin}=await startContent(Number(process.env.CONTENT_PORT||18798));
  console.log(origin+'/admin/community/#content · admin@example.test · Local drafts only');
}
