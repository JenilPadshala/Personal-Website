import { readdir, readFile, mkdir, rm, cp, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const source = path.join(root, 'content');
const output = path.join(root, 'public/content');
await mkdir(source, { recursive: true });
await rm(output, { recursive: true, force: true });
await cp(source, output, { recursive: true, filter: file => !path.basename(file).startsWith('.') });
const files = [];
async function scan(directory) {
 for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
  if (entry.name.startsWith('.') || entry.name === '_assets') continue;
  const full = path.join(directory, entry.name);
  if (entry.isDirectory()) {await scan(full); continue;}
  if (!/\.(md|html?|pdf)$/i.test(entry.name)) continue;
  const relative = path.relative(source,full).split(path.sep).join('/');
  const type = /\.md$/i.test(entry.name) ? 'md' : /\.pdf$/i.test(entry.name) ? 'pdf' : 'html';
  const raw = type === 'pdf' ? '' : await readFile(full,'utf8');
  const title = (type === 'md' ? raw.match(/^#\s+(.+)$/m)?.[1] : raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]) || entry.name.replace(/\.[^.]+$/,'').replace(/[-_]/g,' ');
  const description = type === 'md' ? raw.split('\n').find(line => line.trim() && !/^[#>\-`*|\[]/.test(line)) : raw.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1];
  files.push({id:relative,name:entry.name,title,description:description || (type === 'pdf' ? 'A document worth keeping. Open in the PDF reader.' : 'A little piece of the bigger picture.'),type,collection:relative.includes('/') ? relative.split('/')[0] : 'notes',size:(await stat(full)).size,url:'/content/'+relative.split('/').map(encodeURIComponent).join('/')});
 }
}
await scan(source);
await writeFile(path.join(root,'public/manifest.json'),JSON.stringify(files,null,2));
console.log(`Indexed ${files.length} vault documents.`);
