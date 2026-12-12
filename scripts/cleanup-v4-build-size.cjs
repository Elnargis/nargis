'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const files=["backend.js","app.js","n02.js","n03.js","n04.js","n05.js","n06.js","n07.js","demo.js","n09.js","n12.js","n13.js","n14.js","n15.js","n16.js","n18.js","reference-ui.js","notices-v52.js","video-ui05.js","n29-roles.js"];
const dir=process.argv[2]||'dist';
const runtime=fs.readFileSync(path.join(dir,'legacy-runtime.js'),'utf8');
const sw=fs.readFileSync(path.join(dir,'sw.js'),'utf8');
assert.ok(runtime.includes('nargisRelevantV52'),'combined runtime missing');
let eliminated=0;
for(const file of files){
 const input=file==='n29-roles.js'?'scripts/'+file:file;
 eliminated+=fs.statSync(input).size;
 assert.ok(!fs.existsSync(path.join(dir,file)),'duplicate output '+file);
 assert.ok(!sw.includes("'./"+file+"'"),'duplicate precache '+file);
}
for(const entry of ['index.html','business.html','control.html']){
 const html=fs.readFileSync(path.join(dir,entry),'utf8');
 assert.ok(html.includes('legacy-runtime.js'));
 for(const file of files)assert.ok(!new RegExp('(?:src|href)=[\\x22\\x27](?:\\./|/)?'+file.replace('.','\\.')+'[\\x22\\x27]').test(html),'standalone HTML dependency '+file);
}
const all=fs.readdirSync(dir,{recursive:true}).filter(f=>fs.statSync(path.join(dir,f)).isFile());
console.log('PASS V4 duplicate source outputs='+files.length+' eliminated_source_bytes='+eliminated+' files='+all.length+' bytes='+all.reduce((sum,f)=>sum+fs.statSync(path.join(dir,f)).size,0));
