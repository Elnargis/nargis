'use strict';
// Transfer only already-public static build assets. No tokens are written to disk here.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {blake3}=require('@noble/hashes/blake3');
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]),sha=process.argv[4];
assert.match(sha,/^[0-9a-f]{40}$/);fs.mkdirSync(out,{recursive:true});
const mime={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png',webp:'image/webp',ico:'image/x-icon',txt:'text/plain; charset=utf-8'};
const index={commit:sha,project:'nargis-dev-preview',branch:'nargis-visual-v6',headers:fs.readFileSync(path.join(root,'_headers'),'utf8'),manifest:{},assets:{},batches:[]};
assert.ok(index.headers.includes('tvjghotcgsdzafnkeudn.supabase.co'));assert.ok(!index.headers.includes('bgvexegmjzzwjnovikqx.supabase.co'));
let batch=[],length=0;
function flush(){if(!batch.length)return;const name='batch-'+String(index.batches.length).padStart(3,'0')+'.json';fs.writeFileSync(path.join(out,name),JSON.stringify(batch));index.batches.push(name);batch=[];length=0;}
function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory()){walk(file);continue;}assert.ok(entry.isFile());const rel=path.relative(root,file).split(path.sep).join('/');if(rel==='_headers')continue;const ext=path.extname(file).slice(1);assert.ok(mime[ext],rel);const bytes=fs.readFileSync(file);if(['html','js','css','json','webmanifest','txt'].includes(ext)){const source=bytes.toString('utf8');assert.ok(!/sb_secret_[A-Za-z0-9_-]{10,}/.test(source),rel);}
const value=bytes.toString('base64'),key=Buffer.from(blake3(value+ext)).toString('hex').slice(0,32);index.manifest['/'+rel]=key;if(index.assets[key])continue;index.assets[key]={contentType:mime[ext],parts:Math.ceil(value.length/40000)||1,length:value.length};
for(let pos=0,part=0;pos<Math.max(1,value.length);pos+=40000,part++){const item={key,part,value:value.slice(pos,pos+40000)};const size=JSON.stringify(item).length;if(length+size>85000)flush();batch.push(item);length+=size;}
}}
walk(root);flush();assert.ok(index.manifest['/index.html']&&index.manifest['/business.html']&&index.manifest['/control.html']);
const named={resident:{project:'elnargis',entry:'index.html'},business:{project:'nargis-business',entry:'business.html'},control:{project:'nargis-admin',entry:'control.html'}};
// All legacy entry aliases on each named origin resolve to its own role, never another app.
index.named=Object.fromEntries(Object.entries(named).map(([role,{project,entry}])=>[role,{project,branch:'main',manifest:{...index.manifest,...Object.fromEntries(Object.values(named).map(x=>['/'+x.entry,index.manifest['/'+entry]]))}}]));
fs.writeFileSync(path.join(out,'index.json'),JSON.stringify(index));console.log('Prepared',Object.keys(index.manifest).length,'static files and',index.batches.length,'transfer batches; no credentials');
