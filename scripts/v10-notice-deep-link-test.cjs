'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync('sw.js','utf8'),id='10000000-0000-4000-8000-000000000001';
async function scenario(role,mode,destination,expected){
 const host={resident:'elnargis.pages.dev',business:'nargis-business.pages.dev',control:'nargis-admin.pages.dev'}[role],root='https://'+host+'/',handlers={},calls=[],target=root+'?notice='+id+expected;
 const foreign={url:'https://nargis-admin.pages.dev/#admin-center',focus:async()=>{throw Error('cross role focus')}};
 const next={url:target,focus:async()=>calls.push('next-focus'),postMessage:m=>calls.push(['message',m.type,m.destination,m.id])};
 const client={url:mode==='exact'?target:root+'#account',visibilityState:'visible',navigate:async u=>{calls.push(['navigate',u]);if(mode==='reject')throw Error('navigation rejected');if(mode==='null')return null;return next},focus:async()=>calls.push('old-focus'),postMessage:m=>calls.push(['message',m.type,m.destination,m.id])};
 const windows=mode==='closed'?[]:mode==='foreign'?[foreign]:role==='control'?[client]:[foreign,client];
 const self={location:new URL(root+'sw.js'),addEventListener:(n,h)=>handlers[n]=h,clients:{matchAll:async()=>windows,openWindow:async u=>{calls.push(['open',u]);return next}},registration:{showNotification:async()=>{}}};
 vm.runInNewContext(src,{self,URL,Set,Map,Object,Request,Response,console});
 let promise;handlers.notificationclick({notification:{data:{id,destination},close:()=>calls.push('close')},waitUntil:p=>promise=p});await promise;
 assert.equal(calls[0],'close');
 if(mode==='closed'||mode==='foreign'||mode==='reject'||mode==='null'){assert.ok(calls.some(x=>Array.isArray(x)&&x[0]==='open'&&x[1]===target));}
 else if(mode==='exact'){assert.ok(calls.includes('old-focus'));assert.ok(!calls.some(x=>Array.isArray(x)&&x[0]==='navigate'));}
 else{assert.ok(calls.some(x=>Array.isArray(x)&&x[0]==='navigate'&&x[1]===target));assert.ok(calls.includes('next-focus'));assert.ok(!calls.includes('old-focus'));}
 assert.ok(calls.some(x=>x==='next-focus'||x==='old-focus'));
 console.log('PASS notification click '+role+' '+mode+' '+expected);
}
(async()=>{for(const path of ['#listing/offer/','#listing/product/','#store/','#post/']){await scenario('resident','closed',path+id,path+id);await scenario('resident','navigate',path+id,path+id);await scenario('business','closed',path+id,'#notices');}await scenario('resident','closed','#listing/offer/not-a-uuid','#notices');await scenario('resident','closed','#listing/product/'+id+'/extra','#notices');await scenario('resident','closed','https://example.invalid/#store/'+id,'#notices');})().catch(e=>{console.error(e);process.exitCode=1});
