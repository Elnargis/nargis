'use strict';
(()=>{
 const splash=document.getElementById('boot-splash'),resume=document.getElementById('boot-resume');
 if(!splash||!resume)return;
 const DIAGNOSTICS_KEY='nargis-startup-diagnostics-v1';
 const safeDiagnosticText=value=>String(value??'').replace(/[\\w.+-]+@[\\w.-]+\\.[A-Za-z]{2,}/g,'[email]').replace(/(?:\\+?20|0)?1[0125]\\d{8}/g,'[phone]').replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi,'[id]').replace(/(?:bearer\\s+|sb_secret_|sb_publishable_)[A-Za-z0-9._-]+/gi,'[credential]').replace(/[?#].*$/,'').slice(0,240);
 const safeResource=value=>{try{const u=new URL(value,location.href);return safeDiagnosticText(u.origin===location.origin?u.pathname:u.origin).slice(0,160);}catch{return '';}};
 function record(type,detail={}){
  const row={id:typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),at:new Date().toISOString(),type:safeDiagnosticText(type).slice(0,64),role:document.body?.dataset.appRole||'unknown',page:safeDiagnosticText(location.pathname).slice(0,120)};
  for(const key of ['message','resource','endpoint','method','scope'])if(detail[key]!=null)row[key]=safeDiagnosticText(detail[key]).slice(0,key==='message'?240:key==='resource'?160:120);
  for(const key of ['line','column','status','durationMs','attempt','elapsedMs'])if(detail[key]!=null&&Number.isFinite(Number(detail[key])))row[key]=Number(detail[key]);
  try{const rows=JSON.parse(localStorage.getItem(DIAGNOSTICS_KEY)||'[]');rows.push(row);localStorage.setItem(DIAGNOSTICS_KEY,JSON.stringify(rows.slice(-30)));}catch{}
  try{console.error('[NARGIS startup]',row);}catch{}
  try{window.dispatchEvent(new CustomEvent('nargis-startup-diagnostic',{detail:row}));}catch{}
  return row;
 }
 window.nargisRecordStartupDiagnostic=(type,detail)=>record(String(type||'client-event').slice(0,64),detail&&typeof detail==='object'?detail:{});
 window.nargisGetStartupDiagnostics=()=>{try{return JSON.parse(localStorage.getItem(DIAGNOSTICS_KEY)||'[]');}catch{return [];}};
 window.addEventListener('error',event=>{
  const target=event.target;
  if(target&&target!==window){
   const resource=target.src||target.href;
   if(resource)record('resource-load-failed',{resource:safeResource(resource)});
   return;
  }
  record('javascript-error',{message:String(event.message||'Unknown script error').slice(0,240),resource:safeResource(event.filename||''),line:Number(event.lineno)||0,column:Number(event.colno)||0});
 },true);
 window.addEventListener('unhandledrejection',event=>{
  const reason=event.reason;
  const message=reason&&typeof reason==='object'&&'message' in reason?reason.message:reason;
  record('unhandled-rejection',{message:String(message||'Unhandled promise rejection').slice(0,240)});
 });
 const intro=document.documentElement.dataset.launch==='intro';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const started=performance.now();
 let finishing=false,failed=false;
 const panel=intro?splash:resume;
 const caption=panel.querySelector('span'),retry=panel.querySelector('button');
 function fail(reason='boot-failed'){
  if(finishing||!document.body.hasAttribute('data-booting'))return;
  failed=true;record(reason,{elapsedMs:Math.round(performance.now()-started)});
  panel.setAttribute('data-failed','');
  caption.textContent='تعذر فتح التطبيق. تحقق من الاتصال ثم حاول مرة أخرى.';
  retry.hidden=false;
  const track=panel.querySelector('.boot-track,.resume-track');
  if(track)track.hidden=true;
 }
 async function recover(){
  record('manual-retry');
  const cleanup=async()=>{
   if('serviceWorker' in navigator){
    const registrations=await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map(registration=>registration.unregister()));
   }
   if('caches' in window){
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('nargis-shell-')).map(key=>caches.delete(key)));
   }
  };
  try{await Promise.race([cleanup(),new Promise(resolve=>setTimeout(resolve,1800))]);}
  catch(error){record('retry-cleanup-failed',{message:String(error?.message||error).slice(0,180)});}
  location.reload();
 }
 for(const button of [document.getElementById('boot-retry'),document.getElementById('resume-retry')])button?.addEventListener('click',recover);
 const font=document.createElement('link');font.rel='stylesheet';font.href='https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap';font.media='print';font.onload=()=>{font.media='all';};document.head.append(font);
 const timer=setTimeout(()=>fail('boot-timeout'),12000);
 window.addEventListener('nargis-boot-failed',()=>fail('boot-failed'));
 window.addEventListener('nargis-react-shell-ready',()=>{
  if(!document.body.hasAttribute('data-booting'))return;
  document.body.setAttribute('data-react-shell-ready','');
  performance.mark('nargis-react-shell-visible');
  const role=document.body.dataset.appRole||'unknown';
  performance.measure('nargis-'+role+'-start-to-react-shell','nargis-boot-started','nargis-react-shell-visible');
 },{once:true});
 window.addEventListener('nargis-boot-ready',()=>{
  if(finishing)return;
  finishing=true;record('boot-ready',{elapsedMs:Math.round(performance.now()-started)});
  performance.mark('nargis-legacy-ready');
  const role=document.body.dataset.appRole||'unknown';
  performance.measure('nargis-'+role+'-start-to-legacy-ready','nargis-boot-started','nargis-legacy-ready');
  clearTimeout(timer);
  const finish=()=>{document.body.removeAttribute('data-booting');splash.remove();resume.remove();performance.mark('nargis-boot-visible');};
  const reveal=()=>{if(!reduced&&!failed){panel.classList.add('boot-exit');setTimeout(finish,intro?200:140);}else finish();};
  const remaining=intro&&!reduced&&!failed?Math.max(0,1300-(performance.now()-started)):0;
  if(remaining)setTimeout(reveal,remaining);else reveal();
 },{once:true});
 performance.mark('nargis-boot-started');
})();