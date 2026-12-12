'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sw=fs.readFileSync('dist/sw.js','utf8'),roleURLs=JSON.parse(sw.match(/const ROLE_RUNTIME=(\{[^;]*\});/)[1]);
const shared=fs.readFileSync('dist/legacy-runtime.js','utf8');
const exclusive={control:['audit06','moderate07','admin07','moderationSpec','exactReview15','adminAccounts15','accountHistory15','taxonomy13'],business:['verify15','catalogTools13','merchantInbox12','memberSearch16']};
const retired=['videoHome','videoDirectory','videoOfferData','videoOfferPhoto','videoOfferPrices','videoOffers'];
for(const fn of [...retired,...Object.values(exclusive).flat()])assert.doesNotMatch(shared,new RegExp('(?:async )?function '+fn+'\\('));
for(const role of ['business','control']){
 const file='legacy-'+role+'.js',content=fs.readFileSync('dist/'+file);
 const url='./'+file+'?v='+crypto.createHash('sha256').update(content).digest('hex').slice(0,16);
 assert.equal(roleURLs[role],url);
 for(const fn of exclusive[role])assert.match(content.toString(),new RegExp('(?:async )?function '+fn+'\\('));
 for(const fn of exclusive[role==='control'?'business':'control'])assert.doesNotMatch(content.toString(),new RegExp('(?:async )?function '+fn+'\\('));
 for(const entry of ['index','business','control'])assert.equal(fs.readFileSync('dist/'+entry+'.html','utf8').includes('href="'+url+'"'),entry===role);
 console.log('PASS V7 '+role+' role file '+content.length+' bytes; isolated preload');
}
console.log('PASS V7 retired React duplicate renderers absent, common runtime bytes='+Buffer.byteLength(shared));
