import { readdirSync } from 'node:fs';
import { join } from 'node:path';
export const listing=()=>readdirSync('src/img',{recursive:true,withFileTypes:true})
  .filter(f=>f.isFile() && /\.(jpe?g|gif|webp|avif|png|mp4|webm|mov)$/i.test(f.name))
  .map(f=>join(f.parentPath,f.name).slice(3)).sort();
