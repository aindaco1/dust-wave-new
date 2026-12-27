// A loopback-only Worker with disposable D1 and synthetic users. No account or secrets.
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { extname } from 'node:path';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { migrateFixture } from './test/fixtures.mjs';
import { createForm, updateForm, defaultRecipients } from './src/form-admin.js';
import starters from '../../src/_data/formStarters.js';
import { contactForm } from '../../src/js/community/form-model.js';
import en from '../../src/_data/i18n/en.json' with {type:'json'};
import es from '../../src/_data/i18n/es.json' with {type:'json'};

const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml',
  '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2','.ico':'image/x-icon'};
export async function startPreview(port=18796,directory='dev',content,podcasts=false) {
  const origin='http://127.0.0.1:'+port, adminEmail='admin@example.test';
  const root=new URL('../../'+directory+'/',import.meta.url);
  if (!(await readFile(new URL('contact.html',root),'utf8')).includes('data-dw-form-slot')) throw new Error('Run npm run build:forms first');
  async function assets(request) {
    const path=new URL(request.url).pathname;
    if(path==='/')return Response.redirect(origin+'/contact.html');
    const clockAsset=/^\/shared\/dust-wave-platform\/packages\/worker-core\/src\/(?:date-time|timezones)\.js$/.test(path);
    if(!clockAsset && !/^\/(?:(?:es\/)?(?:(?:contact|survey|branded-content)\.html|index\.html|admin\/(?:(?:community|podcasts)\/)?(?:index\.html|content\.json))|(?:css|js|fonts|img|shared\/dust-wave-platform\/packages\/form-core\/src)\/[\w./-]+)$/.test(path)) return new Response('Outside the Forms preview',{status:404});
    try {
      const body=await readFile(new URL(path.slice(1),root));
      return new Response(body,{headers:{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':'no-store',
        'Content-Security-Policy':"connect-src 'self'"+(podcasts?" http://127.0.0.1:18837":"")+"; form-action 'self'; frame-ancestors 'none'"}});
    } catch {return new Response('Missing asset',{status:404});}
  }
  const bundle=await build({external:['cloudflare:workers'],entryPoints:[fileURLToPath(new URL('./src/index.js',import.meta.url))],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'});
  const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port,workers:[{
    name:'forms-review',modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-09-07',
    d1Databases:['COMMUNITY_DB'],r2Buckets:['COMMUNITY_FILES'],
    bindings:{SITE_BASE:origin,APP_MODE:'local',LOCAL_CHALLENGE_BYPASS:'true',FORMS_ENABLED:'true',CONTENT_ENABLED:content==='hosted'?'true':'false'},
    serviceBindings:{SITE_ASSETS:assets,...(typeof content==='function'?{CONTENT_REVIEW:content}:{})},outboundService:()=>new Response('No external requests',{status:403})
  }]}));
  try {
    const db=await mf.getD1Database('COMMUNITY_DB');
    await migrateFixture(db,{adminEmail});
    const forms={...starters,contact:contactForm(en.pages.contact,es.pages.contact)};
    for(const [slot,template] of Object.entries(forms)) {
      const draft=structuredClone(template);
      draft.recipients=[...defaultRecipients];
      const {id}=await createForm(db,draft,adminEmail);
      await updateForm(db,id,{action:'publish',slot,slotRevision:0,revision:1,draft},adminEmail);
    }
    return {origin,db,dispose:()=>mf.dispose()};
  }catch(error){await mf.dispose();throw error;}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {origin}=await startPreview(Number(process.env.FORMS_PORT||18796),process.argv[2]);
  console.log(`Branded Content ${origin}/branded-content.html#inquiry · Survey ${origin}/survey.html\nContact ${origin}/contact.html · ${origin}/es/contact.html\nAdmin ${origin}/admin/community/#forms · admin@example.test\nLocal D1 resets on restart. Mail and human verification are simulated.`);
}
