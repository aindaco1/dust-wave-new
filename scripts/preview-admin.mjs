import {spawn} from 'node:child_process';
import {startPreview} from '../workers/community/preview-forms.mjs';
import {contentService} from './content/preview.mjs';

// Disposable D1 for Community, local catalog drafts and the existing Podcast mock.
const app=await startPreview(18838,'dev',contentService('.cache/content-review/drafts'),true);
const writer = {name:'Test reader',email:'writer@example.test',role:'limited_admin'};
await app.db.prepare("UPDATE community_admin_directory SET users=json_insert(users,'$[#]',json(?)) WHERE id=1")
  .bind(JSON.stringify(writer)).run();
const api=spawn(process.execPath,['tests/fixtures/podcast-admin-mock-api.mjs'],{
  stdio:'inherit',
  env:{PODCAST_ADMIN_WEBSITE_ORIGIN:app.origin,PODCAST_ADMIN_MOCK_PORT:'18837'}
});
process.once('exit',()=>api.kill());
api.once('exit',async code=>{await app.dispose();process.exitCode=code||0;});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>api.kill());
console.log(`Dashboard ${app.origin}/admin/ · admin@example.test or writer@example.test · Local test links only. Podcasts uses mock data.`);
