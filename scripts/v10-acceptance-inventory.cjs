'use strict';
const fs=require('node:fs');
const sources=['backend.js','app.js','n02.js','n03.js','n04.js','n05.js','n06.js','n07.js','demo.js','n09.js','n12.js','n13.js','n14.js','n15.js','n16.js','reference-ui.js','notices-v52.js','video-ui05.js','scripts/n29-roles.js',...fs.readdirSync('src').filter(x=>/\.(jsx|js)$/.test(x)).map(x=>'src/'+x)];
const links=[],actions=[],rpc=[];
for(const file of sources){const lines=fs.readFileSync(file,'utf8').split('\n');for(let i=0;i<lines.length;i++){const s=lines[i],line=i+1;
 for(const m of s.matchAll(/(?:href\s*=\s*["']#|location\.hash\s*=\s*["']#?)([a-z][a-z0-9-]*)/g))links.push({file,line,route:m[1]});
 for(const m of s.matchAll(/<button\b[^>]*>|\.(?:onclick|onsubmit)\s*=|\b(?:onClick|onSubmit)\s*=|addEventListener\(\s*['"](?:click|submit)['"]/g))actions.push({file,line,kind:m[0].slice(0,180),status:'inventory-only'});
 for(const m of s.matchAll(/(?:\.rpc\(\s*['"]|['"]rpc\/)([a-z][a-z0-9_]*)/g))rpc.push({file,line,name:m[1]});
}}
const matrix=JSON.parse(fs.readFileSync('docs/v10-acceptance-matrix.json','utf8'));
const names=new Set(matrix.rpc.map(x=>x.name));const unknown=[...new Set(rpc.map(x=>x.name).filter(x=>!names.has(x)))];
const report={baseline:matrix.baseline,routeFamilies:matrix.routes,publicRpc:matrix.rpc,links,actions,rpcReferences:rpc,unmatchedRpcReferences:unknown,limitations:['Static matching cannot enumerate runtime-generated controls or prove execution.','Prior fixture evidence does not imply live end-to-end acceptance.']};
fs.mkdirSync('acceptance-evidence',{recursive:true});fs.writeFileSync('acceptance-evidence/v10-inventory.json',JSON.stringify(report,null,2));
console.log('V10 INVENTORY route_families='+matrix.routes.length+' static_links='+links.length+' action_occurrences='+actions.length+' public_rpc='+matrix.rpc.length+' literal_rpc_references='+rpc.length+' unmatched='+JSON.stringify(unknown));
