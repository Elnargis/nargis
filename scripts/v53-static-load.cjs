'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const base='http://127.0.0.1:4173';
const paths=['/','/business.html','/control.html','/legacy-runtime.js','/sw.js'];
(async()=>{
 const js=fs.readFileSync('dist/legacy-runtime.js','utf8');
 assert.ok(js.includes('relevantInFlightV53'));
 const times=[];let count=0;
 const start=performance.now();
 await Promise.all(Array.from({length:20},async(_,worker)=>{
  for(let i=0;i<10;i++){
   const path=paths[(worker+i)%paths.length],t=performance.now();
   const r=await fetch(base+path,{signal:AbortSignal.timeout(10000)});
   assert.equal(r.status,200,path);const body=await r.arrayBuffer();assert.ok(body.byteLength>0,path);
   times.push(performance.now()-t);count++;
  }
 }));
 times.sort((a,b)=>a-b);
 console.log('PERF V5.3 isolated static server '+count+' requests / 20 concurrent workers; p95='+times[Math.ceil(times.length*.95)-1].toFixed(2)+'ms; total='+Math.round(performance.now()-start)+'ms; errors=0');
})().catch(e=>{console.error(e);process.exitCode=1});
