'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const ads=fs.readFileSync('src/ads-admin.jsx','utf8');

test('legacy admin ad preview refreshes abort superseded requests and unmount cleanly',()=>{
 assert.match(ads,/refreshController=useRef\(null\)/);
 assert.match(ads,/useEffect\(\(\)=>\(\)=>refreshController\.current\?\.abort\(\),\[\]\)/);
 assert.match(ads,/refreshController\.current\?\.abort\(\);const controller=new AbortController\(\)/);
 assert.match(ads,/nargisAdsRead\(true,\{signal:controller\.signal\}\)/);
 assert.match(ads,/if\(controller\.signal\.aborted\)return/);
 assert.match(ads,/if\(refreshController\.current===controller\)refreshController\.current=null/);
 assert.doesNotMatch(ads,/nargisAdsRead\(true,\{signal:controller\.signal,slot\}\)/);
});
