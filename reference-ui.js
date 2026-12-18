'use strict';
// VIDEO-LOCK-V1; presentation only. All existing write and authorization paths remain unchanged.
const refIcons={
home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
directory:'<path d="M21 6h-8m8 6h-8m8 6h-8M3 6h4v12h4M7 12h4"/>',
news:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8m-8 4h8m-8 4h4"/>',
qa:'<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4m.1 3h.01"/>',
menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
tag:'<path d="M20 13 11 4H4v7l9 9a2 2 0 0 0 3 0l4-4a2 2 0 0 0 0-3z"/><circle cx="8.5" cy="8.5" r="1"/>',
siren:'<path d="M7 18v-6a5 5 0 0 1 10 0v6M3 18h18v3H3zM12 2v2M4 6l2 2m14-2-2 2"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
chevron:'<path d="m15 18-6-6 6-6"/>',
pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.5"/>'
};
function refIcon(name,size=20){return '<svg aria-hidden="true" focusable="false" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(refIcons[name]||refIcons.menu)+'</svg>';}

Object.assign(refIcons,{
compass:'<circle cx="12" cy="12" r="10"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5z"/>',
shop:'<path d="M3 9l3-6h12l3 6v3a3 3 0 0 1-4.5 2.6 3 3 0 0 1-4.5 0 3 3 0 0 1-4.5 0A3 3 0 0 1 3 12zM5 15v6h14v-6M10 21v-6h4v6"/>',
wrench:'<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L3 18l3 3 5.8-5.8a4.5 4.5 0 0 0 5.9-5.9L15 12l-3-3z"/>',
filter:'<path d="M3 4h18l-7 8v7l-4 2v-9z"/>',
sort:'<path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6"/>',
close:'<path d="m6 6 12 12M18 6 6 18"/>',
arrow:'<path d="M20 12H4m7-7-7 7 7 7"/>',
bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',
spark:'<path d="M12 2l2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3z"/>',
cup:'<path d="M4 8h12v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 9h2a3 3 0 1 1 0 6h-2M7 2v3m5-3v3"/>',
building:'<path d="M4 21V6h6V3h10v18zM8 10h2m4-3h2m-2 4h2m-2 4h2m-6 6v-5h4v5"/>'
});
const videoTabs=[['#home','اكتشف','compass'],['#directory-ui','الدليل','shop'],['#offers-ui','العروض','tag'],['#maintenance-ui','الصيانة','wrench']];
const videoMenu=[['#home','الرئيسية','home'],['#directory-ui','المحلات والخدمات','directory'],['#offers-ui','العروض','tag'],['#category/requests','مين عنده؟','qa'],['#notices','الإشعارات','bell'],['#account','حسابي','user'],['#category/news','أخبار المنطقة','news'],['#favorites','المفضلة','bookmark'],['#publish','شارك مع جيرانك','plus'],['#compare','أوفر فين؟','tag'],['#groups','الشراء الجماعي','tag'],['#my-reports','بلاغاتي','qa']];
const videoCats=[['','الكل','',''],['dining','مطاعم وكافيهات','shops','مطاعم وكافيهات'],['restaurants','مطاعم','shops','مطاعم'],['cafes','كافيهات','shops','كافيهات'],['bakery','مخبوزات','shops','مخبوزات'],['pharmacy','صيدليات','shops','صيدليات'],['market','سوبر ماركت','shops','سوبر ماركت'],['services','خدمات ومهن','services',''],['fitness','جيم ورياضة','services','جيم ولياقة بدنية'],['nursery','حضانات أطفال','education','حضانة'],['beauty','عناية وجمال','services','مراكز تجميل وعناية شخصية'],['women-salon','كوافير حريمي','services','كوافير حريمي'],['men-salon','حلاقة رجالي','services','حلاق وكوافير رجالي'],...categories.filter(c=>businessCategories.has(c[0])&&!['services'].includes(c[0])).map(c=>[c[0],c[1],c[0],''])];
const videoAreas=[['all','الكل'],['n1','النرجس 1'],['n2','النرجس 2']];
const videoState={cat:'',q:'',sort:'auto',page:0};
// Keep return state in memory only, never in persistent storage or public URLs.
let videoRenderedHash=location.hash||'#home',videoDetailOrigin=null,videoPendingReturn=null;
const videoDetailKey=h=>{const [p,id='']=String(h).replace(/^#/,'').split('/');return ['store','demo-store'].includes(p)&&id?p+'/'+id:'';};
function videoOpenDirectory(q='',cat=''){
 videoState.q=String(q).trim().slice(0,80);videoState.cat=videoCats.some(c=>c[0]===cat)?cat:'';videoState.page=0;videoState.sort='auto';
 if(location.hash==='#directory-ui')route();else location.hash='directory-ui';
}
function videoRememberDetail(e){
 if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 const link=e.target.closest('a[href]');if(!link)return;const detail=videoDetailKey(link.getAttribute('href'));
 const source=location.hash||'#home';if(!detail||!['#home','#directory-ui','#offers-ui','#category/offers'].includes(source))return;
 videoDetailOrigin={detail,source,scroll:window.scrollY,rail:main.querySelector('.video-featured>.feature-grid')?.scrollLeft||0};
}
main.addEventListener('click',videoRememberDetail);
function videoOption(list,val){return list.map(([id,label])=>'<option value="'+esc(id)+'"'+(id===val?' selected':'')+'>'+esc(label)+'</option>').join('');}
function videoActive(hash){
 const [p,k='']=(hash.replace(/^#/,'')||'home').split('/');
 if(p==='home')return '#home';
 if(p==='offers-ui'||(p==='category'&&k==='offers'))return '#offers-ui';
 if(p==='maintenance-ui'||p==='urgent-now'||(p==='category'&&k==='services')||(p==='community'&&k==='urgent'))return '#maintenance-ui';
 if(['directory-ui','directory','specialty','discover','search','store','demo-store','explore'].includes(p)||(p==='category'&&businessCategories.has(k)))return '#directory-ui';
 return '';
}
function videoMark(){const [p,k='']=(location.hash.slice(1)||'home').split('/');document.body.dataset.refPage=p==='category'&&k==='offers'?'offers-ui':p;for(const a of document.querySelectorAll('#nav a')){if(a.hash===videoActive(location.hash))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}const t=videoTabs.find(x=>x[0]===videoActive(location.hash));if(t)document.title=t[1]+' | النرجس';}
function videoDialog(title,eyebrow,body,trigger){
 const prev=trigger||document.activeElement,openedHash=location.hash;document.querySelector('#video-dialog')?.remove();
 const d=document.createElement('dialog');d.id='video-dialog';d.className='video-sheet';d.setAttribute('aria-labelledby','video-sheet-title');
 d.innerHTML='<div class="video-sheet-inner"><div class="video-grip"></div><header class="video-sheet-head"><div><small class="video-kicker">'+esc(eyebrow)+'</small><h2 id="video-sheet-title">'+esc(title)+'</h2></div><button type="button" class="video-circle" data-close aria-label="إغلاق">'+refIcon('close')+'</button></header>'+body+'</div>';
 document.body.append(d);d.querySelector('[data-close]').onclick=()=>d.close();d.addEventListener('click',e=>{if(e.target===d)d.close();});d.addEventListener('close',()=>{d.remove();if(prev?.isConnected&&location.hash===openedHash)prev.focus({preventScroll:true});},{once:true});d.showModal();return d;
}
function videoSetArea(a){if(!videoAreas.some(x=>x[0]===a))return;region.value=a;storage.set('nargis-region',a);videoState.page=0;}
async function videoMenuOpen(trigger){
 const activeIds=new Set(await window.nargisVisibleSectionIds().catch(()=>[])),directoryIds=['shops','food','services','homebiz','delivery','property','health','education','games','car_services'];
 const visible=item=>{const href=item[0];if(href==='#directory-ui')return directoryIds.some(id=>activeIds.has(id));if(href==='#offers-ui')return activeIds.has('offers');if(href==='#category/requests')return activeIds.has('requests');if(href==='#category/news')return activeIds.has('news');return true;};
 const primaryItems=videoMenu.slice(0,6).filter(visible),extraItems=videoMenu.slice(6).filter(visible);
 const rows=items=>items.map(([url,label,icon])=>'<a href="'+url+'"><span>'+refIcon(icon,21)+esc(label)+'</span>'+refIcon('chevron',17)+'</a>').join('');
 const extras='<details class="video-menu-extra"><summary>المزيد من الخدمات '+refIcon('chevron',17)+'</summary><div class="video-menu-list">'+rows(extraItems)+'</div><label class="field video-menu-area">منطقتك<select id="video-menu-area">'+videoOption(videoAreas,region.value)+'</select></label>'+(demoAllowed()?'<button type="button" class="btn secondary video-wide" id="video-toggle-demo">'+(demoOn()?'عرض البيانات الحقيقية':'شوف أمثلة العرض')+'</button>':'')+'</details>';
 const d=videoDialog('القائمة','', '<div class="video-menu-list video-menu-primary">'+rows(primaryItems)+'</div>'+extras,trigger);d.classList.add('video-menu-sheet');
 d.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>d.close()));d.querySelector('#video-menu-area').onchange=e=>{videoSetArea(e.target.value);d.close();route();};const demoToggle=d.querySelector('#video-toggle-demo');if(demoToggle)demoToggle.onclick=()=>{storage.set('nargis-demo',!demoOn());window.dispatchEvent(new Event('nargis-demo-change'));d.close();route();};
}
function videoDemoNotice(){demoNotice();const n=document.querySelector('#demo-mode');if(n){n.querySelector('span').textContent=demoOn()?'أمثلة توضيحية — ليست أنشطة حقيقية':'البيانات الحقيقية';n.querySelector('button').onclick=()=>{storage.set('nargis-demo',!demoOn());window.dispatchEvent(new Event('nargis-demo-change'));route();};}}
function directorySpecialtyId(value){const v=String(value||'');return v.startsWith('specialty:')&&validId(v.slice(10))?v.slice(10):null;}
async function videoDirectoryRows(state,stillCurrent=()=>true,signal){
 const specialty=directorySpecialtyId(state.cat),selected=videoCats.find(x=>x[0]===state.cat)||null;
 let sectionId=selected?.[2]||'',subIds=specialty?[specialty]:[];
 if(specialty){if(demoOn())return [];const rows=await api.rest('business_subcategories',{select:'id,category_id',id:'eq.'+specialty,enabled:'eq.true',limit:'1'},{signal});if(!stillCurrent()||!rows.length||!businessCategories.has(rows[0].category_id))return [];sectionId=rows[0].category_id;}
 else if(selected?.[3]){const names=({dining:'in.(مطاعم,كافيهات)',nursery:'in.(حضانة,حضانة أطفال)',fitness:'in.(جيم ولياقة بدنية,أكاديميات رياضية)',beauty:'in.(مراكز تجميل وعناية شخصية,كوافير حريمي,حلاق وكوافير رجالي)'})[state.cat]||'eq.'+selected[3];const rows=await api.rest('business_subcategories',{select:'id',category_id:'eq.'+sectionId,name:names,enabled:'eq.true',limit:'10'},{signal});if(!stillCurrent())return [];subIds=rows.map(x=>x.id).filter(validId);if(!subIds.length)return [];}
 if(demoOn()){let rows=demoSearch(state.q,sectionId);if(state.area&&state.area!=='all')rows=rows.filter(row=>row.area_id===state.area);const aliases={dining:['مطعم','مطاعم','كافيه','كافيهات','مقهى','مقاهي'],restaurants:['مطعم','مطاعم'],cafes:['كافيه','كافيهات','مقهى','مقاهي'],bakery:['مخبز','مخابز','مخبوزات'],pharmacy:['صيدلية','صيدليات'],market:['سوبر ماركت'],beauty:['عناية وجمال','صالون','كوافير']};if(selected?.[3]){const terms=aliases[state.cat]||[selected[3],selected[1]];rows=rows.filter(r=>terms.some(term=>normalize(r.name).includes(normalize(term))));}return rows.slice(state.page*24,state.page*24+25);}
 if(!sectionId){const params=queryParams('businesses',{q:state.q,area:state.area||region.value,offset:state.page*24});params.limit='25';if(state.sort==='latest')params.order='created_at.desc,id.asc';const rows=await api.rest('businesses',params,{signal});return stillCurrent()?rows:[];}
 const params={select:'business_id,businesses!inner('+businessFields+')',section_id:'eq.'+sectionId,'businesses.status':'eq.approved','businesses.paused':'eq.false','businesses.deleted_at':'is.null',order:'created_at.desc,business_id.asc',limit:'25',offset:String(state.page*24)};
 const area=state.area||region.value;if(area==='n1'||area==='n2')params['businesses.area_id']='eq.'+area;if(subIds.length)params['businesses.subcategory_id']='in.('+subIds.join(',')+')';const term=cleanSearch(state.q);if(term)params['businesses.name']='ilike.*'+term+'*';const memberships=await api.rest('business_directory_sections',params,{signal});if(!stillCurrent())return [];return memberships.map(row=>row.businesses).filter(row=>row&&validId(row.id));
}
function decorateAccountBrand(){
 const panel=main.querySelector('section.auth-flow');if(!panel||panel.querySelector('.lock-auth-brand'))return;
 const role=document.body.dataset.appRole;
 const brand=document.createElement('div');brand.className='lock-auth-brand';
 const img=document.createElement('img');img.src='assets/visual-lock/'+(role==='resident'?'resident-logo.webp':role+'-symbol.webp');img.alt='';
 brand.append(img);const title=document.createElement('strong');title.textContent=role==='business'?'النرجس بيزنس':role==='control'?'إدارة النرجس':'النرجس';brand.append(title);panel.prepend(brand);
}
function videoDecor(){const p=(location.hash.slice(1)||'home').split('/')[0];videoMark();if(p==='account')decorateAccountBrand();if(['store','demo-store'].includes(p)){const back=main.querySelector(':scope > a.back');if(back&&videoDetailOrigin?.detail===videoDetailKey(location.hash)){back.href=videoDetailOrigin.source;back.textContent='‹ رجوع';}const a=main.querySelector('article.business,article.demo-card');if(a){a.classList.add('video-profile');const cover=a.querySelector('.activity-cover,.demo-art');const fav=a.querySelector('[data-fav]');if(cover&&fav&&!fav.classList.contains('video-bookmark')){fav.classList.add('video-bookmark');fav.setAttribute('aria-label','حفظ النشاط');cover.append(fav);fav.innerHTML=refIcon('bookmark',19);}const heading=main.querySelector(':scope > h1');if(heading&&a.querySelector('h2'))heading.classList.add('video-sr');if(cover&&!cover.querySelector('.video-area-badge')){const tag=a.querySelector('.tag');if(tag){const l=document.createElement('span');l.className='video-area-badge';l.textContent=tag.textContent;cover.append(l);}}}}}
const videoBeforeRoute=route,videoBeforeView=setView;
setView=function(v,html){const ok=videoBeforeView(v,html);if(ok)videoDecor();return ok;};
route=function(){
 const [p,cat='']=(location.hash.slice(1)||'home').split('/');
 const next=location.hash||'#home',previous=videoRenderedHash;videoRenderedHash=next;
 if(next!==previous){videoPendingReturn=null;if(videoDetailOrigin){if(next===videoDetailOrigin.source&&videoDetailKey(previous)===videoDetailOrigin.detail){videoPendingReturn=videoDetailOrigin;videoDetailOrigin=null;}else if(next!==videoDetailOrigin.source&&videoDetailKey(next)!==videoDetailOrigin.detail&&p!=='account')videoDetailOrigin=null;}}
 document.querySelector('#video-dialog')?.close();
 if(['home','directory-ui','offers-ui','maintenance-ui','more'].includes(p)||(p==='category'&&cat==='offers')){
  const v=++viewVersion;videoDemoNotice();videoMark();
  if(p==='more'){location.replace('#home');}
  else if(!window.nargisReactOwnsRoute?.())fail(v);return;
 }
 videoBeforeRoute();videoDecor();
};
if(!window.nargisReactShell){
 document.querySelector('#nav').innerHTML=videoTabs.map(([url,label,icon])=>'<a href="'+url+'">'+refIcon(icon,24)+'<span>'+label+'</span></a>').join('');
 document.querySelector('#ref-head-actions').innerHTML='<button class="video-circle" id="video-menu" type="button" aria-label="فتح القائمة">'+refIcon('menu',24)+'</button>';
}
const menuButton=document.querySelector('#video-menu');
if(menuButton)menuButton.onclick=e=>videoMenuOpen(e.currentTarget);
// Initial navigation is owned by the final UI layer.

// React resident home consumes the same live public feed and directory navigation as the legacy app.
window.nargisHomeFeed=async function(forceRefresh=false,{signal}={}){
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();
 const demo=demoOn();
 const rows=demo?demoRegion(demoData).slice(0,6):await api.rest('businesses',{...queryParams('businesses',{area:region.value}),limit:'6'},{public:true,forceRefresh,signal});
 ensureActive();
 return {demo,rows:rows.map(row=>({id:String(row.id),name:String(row.name||''),area:areaName(row.area_id),category:catName(row.category_id),publicPhone:demo?'':String(row.public_phone||''),demo}))};
};
// The React discovery cards request one approved public cover only when visible.
function nargisCacheEventMatches(event,endpoints){const endpoint=String(event?.detail?.endpoint||'').split('?')[0];return !endpoint||endpoints.includes(endpoint);}
const approvedBusinessPhotoCache=new Map(),approvedBusinessPhotoQueue=new Map(),approvedBusinessPhotoInFlight=new Map();
const approvedBusinessPhotoCacheTtlMs=300000;
let approvedBusinessPhotoTimer=null,approvedBusinessPhotoEpoch=0;
function approvedBusinessPhotoData(data){return typeof data==='string'&&data.length>=16&&data.length<=128000&&data.length%4===0&&/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(data)?'data:image/jpeg;base64,'+data:'';}
function rememberApprovedBusinessPhoto(id,value){
 approvedBusinessPhotoCache.delete(id);approvedBusinessPhotoCache.set(id,{value,at:Date.now()});
 while(approvedBusinessPhotoCache.size>30)approvedBusinessPhotoCache.delete(approvedBusinessPhotoCache.keys().next().value);
}
function settleApprovedBusinessPhotoConsumer(consumer,value){
 if(consumer.settled)return;
 consumer.settled=true;
 if(consumer.signal&&consumer.onAbort)consumer.signal.removeEventListener('abort',consumer.onAbort);
 consumer.resolve(value);
}
function approvedBusinessPhotoBatchCanAbort(batch){return batch.entries.every(([,entry])=>entry.consumers.size===0);}
function detachApprovedBusinessPhotoConsumer(consumer){
 const entry=consumer.entry;if(!entry)return;
 entry.consumers.delete(consumer);consumer.entry=null;
 if(entry.batch){
  if(approvedBusinessPhotoBatchCanAbort(entry.batch)){
   const batch=entry.batch;
   for(const [id,batchEntry] of batch.entries)if(approvedBusinessPhotoInFlight.get(id)===batchEntry)approvedBusinessPhotoInFlight.delete(id);
   batch.controller.abort();
  }
 }else if(!entry.consumers.size){
  for(const [id,queued] of approvedBusinessPhotoQueue)if(queued===entry)approvedBusinessPhotoQueue.delete(id);
  if(!approvedBusinessPhotoQueue.size&&approvedBusinessPhotoTimer){clearTimeout(approvedBusinessPhotoTimer);approvedBusinessPhotoTimer=null;}
 }
}
async function flushApprovedBusinessPhotos(){
 if(approvedBusinessPhotoTimer){clearTimeout(approvedBusinessPhotoTimer);approvedBusinessPhotoTimer=null;}
 const ids=[...approvedBusinessPhotoQueue.keys()].slice(0,8);if(!ids.length)return;
 const batch={controller:new AbortController(),epoch:approvedBusinessPhotoEpoch,entries:[]};
 for(const id of ids){
  const entry=approvedBusinessPhotoQueue.get(id);if(!entry?.consumers.size){approvedBusinessPhotoQueue.delete(id);continue;}
  approvedBusinessPhotoQueue.delete(id);entry.batch=batch;batch.entries.push([id,entry]);approvedBusinessPhotoInFlight.set(id,entry);
 }
 if(!batch.entries.length)return;
 const activeIds=batch.entries.map(([id])=>id);
 try{
  const rows=await api.rest('entity_photos',{select:'business_id,image_b64',business_id:'in.('+activeIds.join(',')+')',status:'eq.approved'},{signal:batch.controller.signal});
  const byId=new Map((Array.isArray(rows)?rows:[]).map(row=>[row.business_id,approvedBusinessPhotoData(row.image_b64)]));
  for(const [id,entry] of batch.entries){
   if(approvedBusinessPhotoInFlight.get(id)===entry)approvedBusinessPhotoInFlight.delete(id);
   if(batch.epoch===approvedBusinessPhotoEpoch&&entry.consumers.size){
    const value=byId.get(id)||'';rememberApprovedBusinessPhoto(id,value);
    for(const consumer of [...entry.consumers])settleApprovedBusinessPhotoConsumer(consumer,value);
   }else for(const consumer of [...entry.consumers])settleApprovedBusinessPhotoConsumer(consumer,'');
   entry.consumers.clear();
  }
 }catch{
  for(const [id,entry] of batch.entries){
   if(approvedBusinessPhotoInFlight.get(id)===entry)approvedBusinessPhotoInFlight.delete(id);
   for(const consumer of [...entry.consumers])settleApprovedBusinessPhotoConsumer(consumer,'');
   entry.consumers.clear();
  }
 }
 if(approvedBusinessPhotoQueue.size&&!approvedBusinessPhotoTimer)approvedBusinessPhotoTimer=setTimeout(flushApprovedBusinessPhotos,30);
}
function invalidateApprovedBusinessPhotos(){
 approvedBusinessPhotoEpoch++;approvedBusinessPhotoCache.clear();
 if(approvedBusinessPhotoTimer)clearTimeout(approvedBusinessPhotoTimer);approvedBusinessPhotoTimer=null;
 for(const entry of approvedBusinessPhotoQueue.values())for(const consumer of [...entry.consumers])settleApprovedBusinessPhotoConsumer(consumer,'');
 approvedBusinessPhotoQueue.clear();
 const batches=new Set([...approvedBusinessPhotoInFlight.values()].map(entry=>entry.batch));
 for(const batch of batches)batch.controller.abort();
 for(const entry of approvedBusinessPhotoInFlight.values())for(const consumer of [...entry.consumers])settleApprovedBusinessPhotoConsumer(consumer,'');
 approvedBusinessPhotoInFlight.clear();
}
if(typeof window!=='undefined'){
 window.addEventListener('nargis-auth-changed',invalidateApprovedBusinessPhotos);
 window.addEventListener('nargis-data-cache-invalidated',event=>{if(nargisCacheEventMatches(event,['/rest/v1/entity_photos']))invalidateApprovedBusinessPhotos();});
}
window.nargisApprovedBusinessPhoto=async function(id,{signal}={}){
 if(demoOn()||!validId(id)||signal?.aborted)return '';
 if(approvedBusinessPhotoCache.has(id)){const cached=approvedBusinessPhotoCache.get(id);if(Date.now()-cached.at<approvedBusinessPhotoCacheTtlMs){approvedBusinessPhotoCache.delete(id);approvedBusinessPhotoCache.set(id,cached);return cached.value;}approvedBusinessPhotoCache.delete(id);}
 return new Promise(resolve=>{
  const consumer={resolve,signal,onAbort:null,settled:false,entry:null};
  const existing=approvedBusinessPhotoInFlight.get(id);
  let entry=existing&&!existing.batch.controller.signal.aborted?existing:approvedBusinessPhotoQueue.get(id);
  if(!entry){entry={consumers:new Set(),batch:null};approvedBusinessPhotoQueue.set(id,entry);}
  consumer.entry=entry;entry.consumers.add(consumer);
  if(signal){
   consumer.onAbort=()=>{detachApprovedBusinessPhotoConsumer(consumer);settleApprovedBusinessPhotoConsumer(consumer,'');};
   signal.addEventListener('abort',consumer.onAbort,{once:true});
   if(signal.aborted)consumer.onAbort();
  }
  if(!entry.batch&&!approvedBusinessPhotoTimer)approvedBusinessPhotoTimer=setTimeout(flushApprovedBusinessPhotos,30);
 });
};
// V5 listing photographs are fetched independently of shop photographs.
function listingPhotoKeyV5(kind){return kind==='product'?'catalog_id':kind==='offer'?'offer_id':null;}
window.nargisListingPhotoV5=async function(kind,id,owner=false,{signal}={}){
 const key=listingPhotoKeyV5(kind);if(!key||!validId(id)||demoOn())return null;
 if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}
 const params={select:'id,image_b64,status,review_revision',[key]:'eq.'+id,limit:'1'};
 if(!owner)params.status='eq.approved';
 const [row]=await api.rest('listing_photos_v5',params,{signal});
 if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}
  if(!row)return null;
 const src=photoDataURL(row.image_b64);
 return src?{id:row.id,src,status:row.status,revision:row.review_revision}:null;
};
window.nargisPrepareListingPhotoV5=async file=>photoDataURL(await compressPhoto(file));
window.nargisSaveListingPhotoV5=async function(kind,id,src){
 const key=listingPhotoKeyV5(kind);
 if(!key||!validId(id)||demoOn()||!api.hasSession())throw Error('سجّل الدخول إلى نشاطك أولًا.');
 const match=typeof src==='string'?/^data:image\/(?:jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(src):null,data=match?.[1]||'';
 if(!data||photoDataURL(data)!==src)throw Error('صيغة الصورة غير صالحة.');
 const old=await window.nargisListingPhotoV5(kind,id,true);
 if(old?.status==='suspended')throw Error('الصورة موقوفة من الإدارة.');
 const rows=await api.rest('listing_photos_v5',old?{id:'eq.'+old.id,review_revision:'eq.'+old.revision}:{},{method:old?'PATCH':'POST',body:old?{image_b64:data}:{[key]:id,image_b64:data},prefer:'return=representation'});
 if(!rows?.length||rows[0].status!=='approved')throw Error('تعذر حفظ الصورة. أعد المحاولة.');
 return true;
};
window.nargisOpenDirectory=(q='',cat='')=>videoOpenDirectory(q,cat);
window.nargisSaveFavorite=async function(id){
 if(!validId(id)||demoOn())return 'invalid';
 if(!api.hasSession()){storage.set('nargis-auth-intent13','#store/'+id);location.hash='account';return 'signed-out';}
 const notify=()=>{if(typeof window!=='undefined'&&typeof window.dispatchEvent==='function'&&typeof Event==='function')window.dispatchEvent(new Event('nargis-favorites-invalidated'));};
 try{await api.rest('favorites',{}, {method:'POST',body:{business_id:id},prefer:'return=minimal'});notify();return 'saved';}
 catch(e){if(e.status===409){notify();return 'saved';}throw e;}
};
window.nargisFavoriteBusinessIds=async function(ids,{signal}={}){
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();
 const businessIds=[...new Set((Array.isArray(ids)?ids:[]).filter(validId))].slice(0,30);
 if(!api.hasSession())return {ids:[],signedOut:true};
 if(!businessIds.length)return {ids:[],signedOut:false};
 const user=await api.user();ensureActive();
 if(!user)return {ids:[],signedOut:true};
 const rows=await api.rest('favorites',{select:'business_id,businesses!inner(id)',user_id:'eq.'+user.id,business_id:'in.('+businessIds.join(',')+')','businesses.status':'eq.approved','businesses.paused':'eq.false',limit:String(businessIds.length)},{signal});
 ensureActive();
 return {ids:rows.map(row=>String(row.business_id)),signedOut:false};
};

window.nargisRoleHomeFeed=async function(role,{signal}={}){
 const user=await api.sessionUser({timeoutMs:10000,diagnosticScope:role==='control'?'admin-review':'role-home'});if(signal?.aborted){const e=new Error('Request cancelled');e.name='AbortError';e.code='NARGIS_ABORTED';throw e;}if(!user)return {state:'signed-out'};
 if(role==='business'){
  const [profile,rows]=await Promise.all([api.rest('profiles',{select:'display_name,contact_phone,area_id,building_number',id:'eq.'+user.id,limit:'1'},{timeoutMs:10000,signal}),api.rest('businesses',{select:'id,name,status,category_id,area_id,paused,deleted_at',owner_id:'eq.'+user.id,order:'created_at.desc,id.desc',limit:'25'},{timeoutMs:10000,signal})]);if(!profileComplete02(profile[0],'business'))return {state:'profile-required'};
  return {state:'ready',businesses:rows.map(row=>({id:String(row.id),name:String(row.name||''),status:String(row.status||''),paused:!!row.paused,area:areaName(row.area_id),category:catName(row.category_id),deletedAt:row.deleted_at||null}))};
 }
 const rows=await api.rpc('admin_queue_counts',{}, {timeoutMs:5000,diagnosticScope:'admin-review',signal});if(!Array.isArray(rows)||!rows.length)return {state:'unauthorized'};const queue=Object.fromEntries((rows||[]).map(row=>[String(row.entity_type),Math.max(0,Number(row.total)||0)]));const total=Object.values(queue).reduce((sum,count)=>sum+count,0);
 return {state:'ready',queue,total};
};

window.nargisAdminSectionsFeed=async function({signal}={}){
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();
 const user=await api.user();ensureActive();if(!user)return {state:'signed-out'};
 const admins=await api.rest('admin_members',{select:'user_id',user_id:'eq.'+user.id,limit:'1'},{signal});ensureActive();if(!admins.length)return {state:'unauthorized'};
 const [sections,audit]=await Promise.all([api.rest('app_sections',{select:'id,name,description,sort_order,is_enabled,revision,updated_at',order:'sort_order.asc,id.asc',limit:'100'},{signal}),api.rest('app_section_audit',{select:'id,section_id,actor_id,previous_enabled,new_enabled,created_at',order:'created_at.desc,id.desc',limit:'20'},{signal}).catch(error=>{if(signal?.aborted||error?.name==='AbortError'||error?.code==='NARGIS_ABORTED')throw error;return [];})]);
 ensureActive();
 return {state:'ready',sections,audit};
};
window.nargisSetSectionVisibility=async function(id,enabled,revision){
 if(!/^[a-z][a-z0-9_]{1,39}$/.test(String(id||''))||typeof enabled!=='boolean'||!Number.isSafeInteger(Number(revision)))throw Error('بيانات القسم غير صالحة.');
 const rows=await api.rpc('admin_set_app_section_visibility',{p_section_id:id,p_enabled:enabled,p_expected_revision:Number(revision)});
 if(!Array.isArray(rows)||!rows.length)throw Error('تعذر حفظ حالة القسم.');return rows[0];
};
window.nargisCachedVisibleSectionIds=()=>{const rows=api.cached('/rest/v1/app_sections?select=id&is_enabled=eq.true&limit=100');return Array.isArray(rows)?rows.map(x=>x.id):null;};
window.nargisVisibleSectionIds=async function(forceRefresh=false,{signal}={}){
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();
 const rows=await api.rest('app_sections',{select:'id',is_enabled:'eq.true',limit:'100'},{public:true,forceRefresh,signal});
 ensureActive();
 return rows.map(x=>x.id);
};
window.nargisDirectorySelection=()=>({q:videoState.q||'',cat:videoState.cat||'',sort:videoState.sort||'auto',page:videoState.page||0});
window.nargisDirectoryUpdate=({q=videoState.q,cat=videoState.cat,sort=videoState.sort,page=videoState.page}={})=>{videoState.q=String(q||'').trim().slice(0,80);videoState.cat=videoCats.some(row=>row[0]===cat)||directorySpecialtyId(cat)?cat:'';videoState.sort=sort==='latest'?'latest':'auto';videoState.page=Number.isInteger(page)&&page>=0?Math.min(page,100):0;};
window.nargisDirectoryFilters=async function({signal}={}){
 const rows=await api.rest('app_sections',{select:'id',is_enabled:'eq.true',limit:'100'},{signal});
 if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}
 const active=new Set(rows.map(x=>x.id));return videoCats.filter(row=>row[0]&&(!row[2]||active.has(row[2]))).map(([id,label])=>[id,label]);
};
window.nargisDirectorySpecialties=async function({signal}={}){
 const rows=await api.rest('business_subcategories',{select:'id,name,category_id',enabled:'eq.true',order:'category_id.asc,name.asc,id.asc',limit:'1000'},{signal});
 if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}
 return rows.filter(r=>validId(r.id)&&businessCategories.has(r.category_id)).map(r=>({id:'specialty:'+r.id,name:r.name,group:catName(r.category_id)}));
};
const directoryPageCache=new Map(),directoryPageCacheTtlMs=30000,directoryPageCacheMax=20;
let directoryPageRequestEpoch=0;
const directoryPageCacheKey=state=>JSON.stringify([state.q,state.cat,state.sort,state.page,state.area,state.demo]);
const rememberDirectoryPage=(key,value,epoch)=>{if(epoch!==directoryPageRequestEpoch)return;directoryPageCache.delete(key);directoryPageCache.set(key,{at:Date.now(),value});while(directoryPageCache.size>directoryPageCacheMax)directoryPageCache.delete(directoryPageCache.keys().next().value);};
const directoryCacheEndpoints=['/rest/v1/businesses','/rest/v1/business_directory_sections','/rest/v1/business_subcategories','/rest/v1/app_sections','/rest/v1/catalog_items','/rest/v1/offers','/rest/v1/community_posts','/rest/v1/rpc/save_business_directory_sections','/rest/v1/rpc/admin_set_app_section_visibility','/rest/v1/rpc/change_post_lifecycle','/rest/v1/rpc/merchant_soft_delete_business','/rest/v1/rpc/merchant_restore_business','/rest/v1/rpc/set_business_control_v1'];
const invalidateDirectoryPageCache=event=>{if(!nargisCacheEventMatches(event,directoryCacheEndpoints))return;directoryPageRequestEpoch++;directoryPageCache.clear();if(typeof window.dispatchEvent==='function'&&typeof CustomEvent==='function')window.dispatchEvent(new CustomEvent('nargis-directory-cache-invalidated',{detail:{endpoint:String(event?.detail?.endpoint||'').split('?')[0]}}));};
window.nargisCancelDirectoryPage=()=>{directoryPageRequestEpoch++;};
window.nargisDirectoryCachedPage=({q='',cat='',sort='auto',page=0,area='all'}={})=>{
 const safeCat=videoCats.some(row=>row[0]===cat)||directorySpecialtyId(cat)?cat:'',safePage=Number.isInteger(page)&&page>=0?Math.min(page,100):0,scope=area==='n1'||area==='n2'?area:'all';
 const state={q:cleanSearch(q),cat:safeCat,sort:sort==='latest'?'latest':'auto',page:safePage,area:scope,demo:demoOn()},key=directoryPageCacheKey(state),entry=directoryPageCache.get(key);
 if(!entry)return null;
 if(Date.now()-entry.at>120000){directoryPageCache.delete(key);return null;}
 directoryPageCache.delete(key);directoryPageCache.set(key,entry);
 return entry.value;
};
window.addEventListener('nargis-data-cache-invalidated',invalidateDirectoryPageCache);
window.addEventListener('nargis-auth-changed',invalidateDirectoryPageCache);
window.addEventListener('nargis-demo-change',invalidateDirectoryPageCache);
window.nargisDirectoryPage=async function({q='',cat='',sort='auto',page=0,area='all',signal}={}){
 const requestEpoch=++directoryPageRequestEpoch,stillCurrent=()=>requestEpoch===directoryPageRequestEpoch;
 const safeCat=videoCats.some(row=>row[0]===cat)||directorySpecialtyId(cat)?cat:'',safePage=Number.isInteger(page)&&page>=0?Math.min(page,100):0;
 const scope=area==='n1'||area==='n2'?area:'all',term=cleanSearch(q),demo=demoOn(),state={q:term,cat:safeCat,sort:sort==='latest'?'latest':'auto',page:safePage,area:scope,demo},cacheKey=directoryPageCacheKey(state),cached=directoryPageCache.get(cacheKey);
 if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}
 if(cached&&Date.now()-cached.at<directoryPageCacheTtlMs){directoryPageCache.delete(cacheKey);directoryPageCache.set(cacheKey,cached);return cached.value;}
 const shopResult=row=>({id:String(row.id),name:String(row.name||''),area:areaName(row.area_id),category:catName(row.category_id),publicPhone:demo?'':String(row.public_phone||''),demo});
 if(!term||demo){const rows=await videoDirectoryRows(state,stillCurrent,signal);if(!stillCurrent())return null;const value={demo,hasMore:rows.length>24,items:rows.slice(0,24).map(shopResult),listings:[],posts:[]};rememberDirectoryPage(cacheKey,value,requestEpoch);return value;}
 const shops=await videoDirectoryRows(state,stillCurrent,signal);if(!stillCurrent())return null;
 const businessIds=shops.slice(0,24).map(x=>x.id).filter(validId);
 const listingQuery=table=>{if(safeCat&&!businessIds.length)return Promise.resolve([]);const p=queryParams(table,{q:term,area:scope,offset:safePage*24});p.limit='25';if(safeCat)p.business_id='in.('+businessIds.join(',')+')';return api.rest(table,p,{signal});};
 const postQuery=()=>{if(safeCat)return Promise.resolve([]);const p={select:'id,kind,area_id,title,description,created_at',status:'eq.approved',closed:'eq.false',expires_at:'gt.'+new Date().toISOString(),...smartSearchV51(term,['title','description']),order:'created_at.desc,id.asc',limit:'25',offset:String(safePage*24)};if(scope!=='all')p.area_id='eq.'+scope;return api.rest('community_posts',p,{signal});};
 const [products,offers,posts]=await Promise.all([listingQuery('catalog_items'),listingQuery('offers'),postQuery()]);
 if(!stillCurrent())return null;
 const found=new Map(shops.slice(0,24).map(x=>[x.id,shopResult(x)]));
 const listings=[...products.slice(0,24).map(x=>({...x,type:'product',title:x.name})),...offers.slice(0,24).map(x=>({...x,type:'offer'}))].filter(x=>validId(x.id)&&x.businesses&&validId(x.businesses.id));
 for(const x of listings){const shop=x.businesses,existing=found.get(shop.id)||shopResult(shop);existing.matches=[...new Set([...(existing.matches||[]),x.title])].slice(0,5);found.set(shop.id,existing);}
 const value={demo:false,hasMore:[shops,products,offers,posts].some(x=>x.length>24),items:[...found.values()],listings:listings.map(x=>({id:x.id,type:x.type,title:x.title,description:x.description,price:x.price,businessId:x.business_id,business:x.businesses.name})),posts:posts.slice(0,24).map(x=>({id:x.id,title:x.title,kind:communityKinds[x.kind]||'منشور',area:areaName(x.area_id)}))};
 rememberDirectoryPage(cacheKey,value,requestEpoch);
 return value;
};
window.nargisOffersFeed=async function({q='',cat='',page=0,signal}={}){
 const [offerSection]=await api.rest('app_sections',{select:'id,is_enabled',id:'eq.offers',limit:'1'},{signal});if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}if(!offerSection?.is_enabled)return {disabled:true,demo:false,hasMore:false,offers:[]};
 const demo=demoOn(),safeCat=businessCategories.has(cat)?cat:'',safePage=Number.isSafeInteger(page)&&page>=0?Math.min(page,100):0;let rows;
 if(demo)rows=demoSearch(String(q).slice(0,80),safeCat).filter(row=>row.price!=null).slice(safePage*24,safePage*24+25);
 else{const params=queryParams('offers',{area:region.value,q:String(q).slice(0,80),cat:safeCat,offset:safePage*24});params.limit='25';rows=await api.rest('offers',params,{signal});}
 return {demo,hasMore:rows.length>24,offers:rows.slice(0,24).map(row=>demo?{id:String(row.id),title:String(row.item||''),description:String(row.description||''),business:String(row.name||''),area:areaName(row.area_id),price:row.price,oldPrice:null,url:'#demo-store/'+encodeURIComponent(row.id),report:null}:{id:String(row.id),businessId:String(row.business_id||''),title:String(row.title||''),description:String(row.description||''),business:String(row.businesses?.name||'نشاط محلي'),area:areaName(row.businesses?.area_id),price:row.price,oldPrice:row.old_price,endsAt:row.ends_at,url:'#listing/offer/'+encodeURIComponent(row.id),report:'#report/offer_id/'+encodeURIComponent(row.id)})};
};
window.nargisOfferCategories=async({signal}={})=>{const rows=await api.rest('app_sections',{select:'id',is_enabled:'eq.true',limit:'100'},{signal});if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}const active=new Set(rows.map(x=>x.id));return categories.filter(row=>businessCategories.has(row[0])&&active.has(row[0])).map(([id,label])=>({id,label}));};
const residentStoreDataCache=new Map(),residentStoreDataCacheTtlMs=15000,residentStoreDataCacheMax=20;let residentStoreDataCacheEpoch=0;
const residentStoreCacheEndpoints=['/rest/v1/businesses','/rest/v1/catalog_items','/rest/v1/offers','/rest/v1/entity_photos','/rest/v1/business_availability','/rest/v1/rpc/merchant_soft_delete_business','/rest/v1/rpc/merchant_restore_business','/rest/v1/rpc/set_business_control_v1'];
function clearResidentStoreDataCache(event){if(!nargisCacheEventMatches(event,residentStoreCacheEndpoints))return;residentStoreDataCacheEpoch++;residentStoreDataCache.clear();}
if(typeof window!=='undefined'){
 window.addEventListener('nargis-data-cache-invalidated',clearResidentStoreDataCache);
 window.addEventListener('nargis-auth-changed',clearResidentStoreDataCache);
 window.addEventListener('nargis-demo-change',clearResidentStoreDataCache);
}
window.nargisResidentStoreData=async function(id,itemPage=0,offerPage=0,{signal}={}){
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();if(!validId(id))return {state:'unavailable'};
 const page=value=>Number.isSafeInteger(Number(value))&&Number(value)>=0&&Number(value)<=10000?Number(value):0;
 const ip=page(itemPage),op=page(offerPage),area=region?.value||'all',demo=demoOn(),cacheKey=[id,ip,op,area,demo?'demo':'live'].join('|'),requestEpoch=residentStoreDataCacheEpoch,cached=residentStoreDataCache.get(cacheKey);
 if(cached&&Date.now()-cached.at<residentStoreDataCacheTtlMs){residentStoreDataCache.delete(cacheKey);residentStoreDataCache.set(cacheKey,cached);return cached.value;}
 if(cached)residentStoreDataCache.delete(cacheKey);
 const businesses=await api.rest('businesses',{select:businessFields,id:'eq.'+id,status:'eq.approved',paused:'eq.false',deleted_at:'is.null',limit:'1'},{signal});ensureActive();
 if(!businesses.length)return {state:'unavailable'};
 const params=(type,offset)=>({...queryParams(type,{area}),business_id:'eq.'+id,limit:'25',offset:String(offset*24)});
 const [items,offers,photos,availability]=await Promise.all([api.rest('catalog_items',params('catalog_items',ip),{signal}),api.rest('offers',params('offers',op),{signal}),api.rest('entity_photos',{select:'image_b64,business_id',business_id:'eq.'+id,status:'eq.approved',limit:'1'},{signal}).catch(error=>{if(signal?.aborted)throw error;return []}),api.rest('business_availability',{select:'state,expires_at',business_id:'eq.'+id,limit:'1'},{signal}).catch(error=>{if(signal?.aborted)throw error;return []})]);
 ensureActive();if(requestEpoch!==residentStoreDataCacheEpoch){const error=new Error('Data changed during request');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}const value={state:'ready',business:businesses[0],items:items.slice(0,24),offers:offers.slice(0,24),hasMoreItems:items.length>24,hasMoreOffers:offers.length>24,itemPage:ip,offerPage:op,photo:photos[0]?.image_b64||null,availabilityText:availability?.[0]&&Date.parse(availability[0].expires_at)>Date.now()?availabilityText12(availability[0]):''};
 residentStoreDataCache.delete(cacheKey);residentStoreDataCache.set(cacheKey,{at:Date.now(),value});while(residentStoreDataCache.size>residentStoreDataCacheMax)residentStoreDataCache.delete(residentStoreDataCache.keys().next().value);
 return value;
};
// Restore the approved loyalty workflow on the React-owned store.
window.nargisStoreLoyalty=async function(id,{signal}={}){
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();
 if(!validId(id)||demoOn())return {state:'unavailable'};
 const programs=await api.rest('loyalty_programs',{select:'id,reward,target',business_id:'eq.'+id,status:'eq.approved',limit:'1'},{signal});
 ensureActive();
 const program=programs[0];if(!program||!validId(program.id))return {state:'unavailable'};
 const u=await api.user();
 ensureActive();
 if(!u)return {state:'signed-out',program};
 const members=await api.rest('loyalty_members',{select:'id,balance',program_id:'eq.'+program.id,resident_id:'eq.'+u.id,limit:'1'},{signal});
 ensureActive();
 return {state:members.length?'joined':'eligible',program,member:members[0]||null};
};
window.nargisJoinStoreLoyalty=async function(id){
 if(!validId(id)||demoOn())throw Error('النشاط غير متاح.');
 if(!api.hasSession()){storage.set('nargis-auth-intent13','#store/'+id);location.hash='account';return 'signed-out';}
 const data=await window.nargisStoreLoyalty(id);
 if(data.state==='joined')return 'joined';
 if(data.state!=='eligible')throw Error('برنامج الولاء غير متاح.');
 try{await write05('loyalty_members',{program_id:data.program.id});}
 catch(e){if(e.status!==409)throw e;const latest=await window.nargisStoreLoyalty(id);if(latest.state!=='joined')throw e;}
 return 'joined';
};
window.nargisRecordStoreInteraction=(id,event)=>record05(id,event);
const businessSocialHosts={facebook:['facebook.com','fb.com'],instagram:['instagram.com'],tiktok:['tiktok.com'],youtube:['youtube.com','youtu.be']};
function normalizeBusinessSocialLinks(value){
 const source=value&&typeof value==='object'&&!Array.isArray(value)?value:{},result={};
 for(const key of ['facebook','instagram','tiktok','youtube','website']){
  const raw=String(source[key]||'').trim();if(!raw)continue;
  if(raw.length>300)throw Error('رابط '+key+' أطول من المسموح.');
  let url;try{url=new URL(raw)}catch{throw Error('أدخل رابطًا كاملًا وصحيحًا لحساب '+key+'.');}
  if(url.protocol!=='https:'||url.username||url.password)throw Error('استخدم رابط HTTPS آمنًا لحساب '+key+'.');
  if(key!=='website'&&!businessSocialHosts[key].some(host=>url.hostname===host||url.hostname.endsWith('.'+host)))throw Error('الرابط لا يطابق منصة '+key+'.');
  result[key]=url.href;
 }
 return result;
}
window.nargisBusinessFormData=async function(id='',{signal}={}){
 const user=await api.user();if(!user)return {state:'signed-out'};if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});const profile=await api.rest('profiles',{select:'display_name,contact_phone,area_id,building_number',id:'eq.'+user.id,limit:'1'},{signal});if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});if(!profileComplete02(profile[0],'business'))return {state:'profile-required'};
 const [directorySections,categoryRows]=await Promise.all([api.rest('app_sections',{select:'id,name,sort_order',is_enabled:'eq.true',order:'sort_order.asc,id.asc',limit:'100'},{signal}),api.rest('categories',{select:'id,name,business_enabled',business_enabled:'eq.true',order:'name.asc',limit:'100'},{signal})]);
 if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});
 const activeIds=new Set(directorySections.map(x=>x.id)),businessTypes=categoryRows.filter(row=>activeIds.has(row.id)).map(row=>[row.id,row.name]),modes={...serviceModes12};
 let business={name:'',category_id:'shops',subcategory_id:'',area_id:region.value==='n2'?'n2':'n1',description:'',public_location:'',hours_text:'',service_mode:'contact',public_phone:'',social_links:{facebook:'',instagram:'',tiktok:'',youtube:'',website:''},contact_consent:false,directory_section_ids:['shops']};
 if(id){if(!validId(id))return {state:'error'};const rows=await api.rest('businesses',{select:'id,name,category_id,subcategory_id,area_id,description,public_location,hours_text,service_mode,public_phone,social_links,status,deleted_at',id:'eq.'+id,owner_id:'eq.'+user.id,limit:'1'},{signal});if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});if(!rows.length||rows[0].status==='suspended'||rows[0].deleted_at)return {state:'error'};business={...business,...rows[0],contact_consent:false};const memberships=await api.rpc('get_business_directory_sections',{p_business_id:id},{signal});if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});business.directory_section_ids=(memberships||[]).map(row=>row.section_id).filter(sectionId=>activeIds.has(sectionId));}
 else{const draft=storage.get('nargis-preview-draft',{});if(draft&&typeof draft==='object')business={...business,name:typeof draft.name==='string'?draft.name.slice(0,40):'',description:typeof draft.description==='string'?draft.description.slice(0,500):'',category_id:businessTypes.some(row=>row[0]===draft.category_id)?draft.category_id:(businessTypes[0]?.[0]||''),area_id:['n1','n2'].includes(draft.area_id)?draft.area_id:business.area_id};}
 if(!id&&!businessTypes.some(row=>row[0]===business.category_id)){business.category_id=businessTypes[0]?.[0]||'';business.directory_section_ids=business.category_id?[business.category_id]:[];}
 if(id&&business.category_id&&!businessTypes.some(row=>row[0]===business.category_id))businessTypes.push([business.category_id,catName(business.category_id)]);
 if(activeIds.has(business.category_id)&&!business.directory_section_ids.includes(business.category_id))business.directory_section_ids.push(business.category_id);
 const [specialties,directorySectionMappings]=await Promise.all([api.rest('business_subcategories',{select:'id,name,category_id,enabled',order:'name.asc,id.asc',limit:'1000'},{signal}),api.rest('business_subcategory_directory_sections',{select:'subcategory_id,section_id',limit:'1000'},{signal})]);if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});
 return {state:'ready',categories:businessTypes,directorySections,directorySectionMappings,modes,specialties:specialties.filter(row=>row.enabled||row.id===business.subcategory_id),business};
};
window.nargisSaveBusiness=async function(id,form){
 const user=await api.user();if(!user)throw Error('سجّل الدخول قبل إرسال النشاط.');const profile=await api.rest('profiles',{select:'display_name,contact_phone,area_id,building_number',id:'eq.'+user.id,limit:'1'});if(!profileComplete02(profile[0],'business'))throw Error('كمّل بيانات حسابك أولًا.');
 if(!form.contact_consent)throw Error('وافق على نشر رقم التواصل بعد اعتماد النشاط.');
 const phone=String(form.public_phone||'');
 if(!/^01[0125][0-9]{8}$/.test(phone))throw Error('أدخل رقم هاتف مصري صحيحًا.');
 if(!['n1','n2'].includes(form.area_id)||!Object.hasOwn(serviceModes12,form.service_mode))throw Error('اختر منطقة وطريقة خدمة صحيحة.');
 const payload={name:String(form.name||'').trim(),category_id:form.category_id,subcategory_id:form.subcategory_id||null,area_id:form.area_id,description:String(form.description||'').trim(),public_location:String(form.public_location||'').trim()||null,hours_text:String(form.hours_text||'').trim()||null,service_mode:Object.hasOwn(serviceModes12,form.service_mode)?form.service_mode:'contact',public_phone:phone,social_links:normalizeBusinessSocialLinks(form.social_links),contact_consent:true};
 if(payload.name.length<2||payload.name.length>40||payload.description.length<5||payload.description.length>500)throw Error('راجع اسم النشاط والوصف.');
 const editing=Boolean(id);if(editing&&!validId(id))throw Error('معرّف النشاط غير صالح.');
 if(!payload.subcategory_id)throw Error('اختار تخصص النشاط قبل الحفظ.');
 const [enabledCategories,activeSections]=await Promise.all([api.rest('categories',{select:'id',id:'eq.'+payload.category_id,business_enabled:'eq.true',limit:'1'}),api.rest('app_sections',{select:'id',is_enabled:'eq.true',limit:'100'})]);
 const activeIds=new Set(activeSections.map(row=>row.id));
 if(!enabledCategories.length||!activeIds.has(payload.category_id))throw Error('التصنيف الأساسي غير متاح حاليًا. اختار تصنيفًا ظاهرًا في الدليل.');
 const matches=await api.rest('business_subcategories',{select:'id',id:'eq.'+payload.subcategory_id,category_id:'eq.'+payload.category_id,enabled:'eq.true',limit:'1'});
 if(!matches.length)throw Error('التخصص غير متاح لهذا التصنيف. اختر تخصصًا آخر.');
 const allowedMappings=await api.rest('business_subcategory_directory_sections',{select:'section_id',subcategory_id:'eq.'+payload.subcategory_id,limit:'100'});
 const allowedExtraIds=new Set(allowedMappings.map(row=>row.section_id));
 const selected=[...new Set([...(Array.isArray(form.directory_section_ids)?form.directory_section_ids:[]),payload.category_id])];
 if(selected.length>3)throw Error('اختار التصنيف الأساسي ودليلين إضافيين بحد أقصى.');
 if(selected.some(sectionId=>!activeIds.has(sectionId)))throw Error('أحد الأدلة المختارة لم يعد متاحًا. حدّث الاختيارات وحاول مرة أخرى.');
 if(selected.some(sectionId=>sectionId!==payload.category_id&&!allowedExtraIds.has(sectionId)))throw Error('أحد الأدلة الإضافية غير مناسب للتخصص المختار. راجع اختيارات الأدلة.');
 const rows=await api.rest('businesses',editing?{id:'eq.'+id,owner_id:'eq.'+user.id}:{},{method:editing?'PATCH':'POST',body:editing?{...payload,status:'pending'}:payload,prefer:'return=representation'});if(!rows?.length)throw Error('تعذر إرسال النشاط. تأكد من صلاحية الحساب والبيانات.');
 const savedBusiness=rows[0];
 // Clear the create draft as soon as the business row is confirmed saved; a later directory error must not invite duplicate creation.
 if(!editing)storage.set('nargis-preview-draft',{});
 try{
  await api.rpc('save_business_directory_sections',{p_business_id:savedBusiness.id,p_section_ids:selected});
 }catch(cause){const error=new Error('تم حفظ بيانات النشاط بالفعل، لكن تعذر تحديث الأدلة التي يظهر فيها. لا تعِد إرسال النشاط؛ راجع أنشطتي وتواصل مع الدعم لتصحيح الأدلة.');error.code='NARGIS_BUSINESS_SAVED_DIRECTORY_SECTIONS_FAILED';error.businessId=savedBusiness.id;error.savedBusiness=savedBusiness;error.cause=cause;throw error;}
 return savedBusiness;
};
window.nargisSoftDeleteBusiness=async function(id){
 if(!validId(id))throw Error('معرّف النشاط غير صالح.');
 const user=await api.user();if(!user)throw Error('سجّل الدخول أولًا.');
 const result=await api.rpc('merchant_soft_delete_business',{p_business_id:id});
 if(result!==true&&result?.success!==true)throw Error('تعذر إخفاء النشاط. تأكد من ملكيته وحاول مرة أخرى.');
 return true;
};
window.nargisRestoreBusiness=async function(id){
 if(!validId(id))throw Error('معرّف النشاط غير صالح.');
 const user=await api.user();if(!user)throw Error('سجّل الدخول أولًا.');
 const result=await api.rpc('merchant_restore_business',{p_business_id:id});
 if(result!==true&&result?.success!==true)throw Error('تعذر إعادة النشاط. تأكد من ملكيته وحاول مرة أخرى.');
 return true;
};
window.nargisBusinessManageFeed=async function(id,{signal}={}){
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();
 const user=await api.user();ensureActive();if(!user)return {state:'signed-out'};if(!validId(id))return {state:'unavailable'};
 const businesses=await api.rest('businesses',{select:'id,name,description,status,category_id,area_id,paused,deleted_at,social_links',id:'eq.'+id,owner_id:'eq.'+user.id,limit:'1'},{signal});ensureActive();if(!businesses.length)return {state:'unavailable'};
 const [items,offers,metrics]=await Promise.all([api.rest('catalog_items',{select:'id,business_id,kind,name,description,price,available,status,created_at',business_id:'eq.'+id,order:'created_at.desc,id.desc',limit:'25'},{signal}),api.rest('offers',{select:'id,business_id,title,description,price,old_price,starts_at,ends_at,status,created_at',business_id:'eq.'+id,order:'created_at.desc,id.desc',limit:'25'},{signal}),api.rpc('merchant_metrics',{p_business:id}).catch(()=>null)]);
 ensureActive();
 const metricRows=Array.isArray(metrics)?metrics:null;
 return {state:'ready',business:businesses[0],items,offers,metrics:metricRows};
};
window.nargisBusinessItemFormData=async function(type,businessId,itemId='',{signal}={}){
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();
 const user=await api.user();ensureActive();if(!user)return {state:'signed-out'};if(!['catalog_items','offers'].includes(type)||!validId(businessId)||(itemId&&!validId(itemId)))return {state:'unavailable'};
 const businesses=await api.rest('businesses',{select:'id,name,status,owner_id,deleted_at',id:'eq.'+businessId,owner_id:'eq.'+user.id,limit:'1'},{signal});ensureActive();const business=businesses[0];if(!business||business.status!=='approved'||business.deleted_at)return {state:'unavailable'};
 const fresh=type==='offers'?{title:'',description:'',price:'',old_price:'',starts_at:new Date().toISOString(),ends_at:new Date(Date.now()+86400000).toISOString()}:{name:'',kind:'product',description:'',price:'',available:true};let item=fresh;
 if(itemId){const fields=type==='offers'?offerFields:catalogFields;const rows=await api.rest(type,{select:fields,id:'eq.'+itemId,business_id:'eq.'+businessId,limit:'1'},{signal});ensureActive();if(!rows.length||rows[0].status==='suspended')return {state:'unavailable'};item=rows[0];}
 ensureActive();
 return {state:'ready',business,item};
};
window.nargisSaveBusinessItem=async function(type,businessId,itemId,form){
 const user=await api.user();if(!user)throw Error('سجّل الدخول قبل الحفظ.');if(!['catalog_items','offers'].includes(type)||!validId(businessId)||(itemId&&!validId(itemId)))throw Error('بيانات العنصر غير صالحة.');
 const businesses=await api.rest('businesses',{select:'id,status,deleted_at',id:'eq.'+businessId,owner_id:'eq.'+user.id,limit:'1'});if(!businesses[0]||businesses[0].status!=='approved'||businesses[0].deleted_at)throw Error('اعتماد النشاط وظهوره مطلوب قبل إضافة العناصر.');
 const editing=Boolean(itemId);if(editing){const prior=await api.rest(type,{select:'id,status',id:'eq.'+itemId,business_id:'eq.'+businessId,limit:'1'});if(!prior[0]||prior[0].status==='suspended')throw Error('العنصر غير متاح للتعديل.');}
 let payload;
 if(type==='offers'){
  const title=String(form.title||'').trim(),description=String(form.description||'').trim(),price=Number(form.price),oldPrice=form.old_price===''||form.old_price==null?null:Number(form.old_price),start=new Date(form.starts_at),end=new Date(form.ends_at);
  if(title.length<2||title.length>100||description.length<5||description.length>500||form.price==null||String(form.price).trim()===''||!Number.isFinite(price)||price<0||price>9999999999)throw Error('راجع اسم العرض والوصف والسعر.');
  if(oldPrice!==null&&(!Number.isFinite(oldPrice)||oldPrice<=price||oldPrice>9999999999))throw Error('السعر السابق يجب أن يكون أعلى من سعر العرض.');
  if(Number.isNaN(+start)||Number.isNaN(+end)||end<=start)throw Error('نهاية العرض يجب أن تكون بعد بدايته.');
  payload={title,description,price,old_price:oldPrice,starts_at:start.toISOString(),ends_at:end.toISOString()};
 }else{
  const name=String(form.name||'').trim(),description=String(form.description||'').trim(),price=form.price===''||form.price==null?null:Number(form.price);
  if(name.length<2||name.length>100||description.length>500||(price!==null&&(!Number.isFinite(price)||price<0||price>9999999999))||!['product','menu','service'].includes(form.kind))throw Error('راجع اسم العنصر والوصف والسعر والنوع.');
  payload={name,kind:form.kind,description,price,available:form.available!==false};
 }
 const rows=await api.rest(type,editing?{id:'eq.'+itemId,business_id:'eq.'+businessId}:{},{method:editing?'PATCH':'POST',body:editing?{...payload,status:'pending'}:{...payload,business_id:businessId},prefer:'return=representation'});
 if(!rows?.length)throw Error('تعذر حفظ العنصر. راجع البيانات وصلاحية النشاط.');return rows[0];
};

// Smart navigation and bounded advertising; all writes remain subject to database RLS.
const listingDetailCache=new Map(),listingDetailCacheTtlMs=10000,listingDetailCacheMax=30;let listingDetailCacheEpoch=0;
const listingDetailCacheEndpoints=['/rest/v1/businesses','/rest/v1/catalog_items','/rest/v1/offers','/rest/v1/rpc/merchant_soft_delete_business','/rest/v1/rpc/merchant_restore_business','/rest/v1/rpc/set_business_control_v1'];
function clearListingDetailCache(event){if(!nargisCacheEventMatches(event,listingDetailCacheEndpoints))return;listingDetailCacheEpoch++;listingDetailCache.clear();}
if(typeof window!=='undefined'){
 window.addEventListener('nargis-data-cache-invalidated',clearListingDetailCache);
 window.addEventListener('nargis-auth-changed',clearListingDetailCache);
 window.addEventListener('nargis-demo-change',clearListingDetailCache);
}
window.nargisListingData=async function(kind,id,{signal}={}){
 if(!validId(id)||!['product','offer'].includes(kind))return null;
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();
 const key=kind+'|'+id,requestEpoch=listingDetailCacheEpoch,cached=listingDetailCache.get(key);
 if(cached&&Date.now()-cached.at<listingDetailCacheTtlMs){ensureActive();listingDetailCache.delete(key);listingDetailCache.set(key,cached);return cached.value;}
 if(cached)listingDetailCache.delete(key);
 const table=kind==='offer'?'offers':'catalog_items',p=queryParams(table,{area:'all'});
 p.id='eq.'+id;p.limit='1';
 const [row]=await api.rest(table,p,{signal});
 ensureActive();
 if(requestEpoch!==listingDetailCacheEpoch){const error=new Error('Data changed during request');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}
 if(!row)return null;
 listingDetailCache.delete(key);listingDetailCache.set(key,{at:Date.now(),value:row});
 while(listingDetailCache.size>listingDetailCacheMax)listingDetailCache.delete(listingDetailCache.keys().next().value);
 return row;
};
window.nargisAdsRead=async function(admin=false,{signal,slot}={}){const ensureActive=()=>{if(signal?.aborted){const e=new Error('Request cancelled');e.name='AbortError';e.code='NARGIS_ABORTED';throw e;}};ensureActive();if(admin){const u=await api.user();ensureActive();if(!u)return {state:'signed-out'};const a=await api.rest('admin_members',{select:'user_id',user_id:'eq.'+u.id,limit:'1'},{signal});ensureActive();if(!a.length)return {state:'unauthorized'};}const p={select:'slot,title,media_type,target_kind,target_value,enabled,starts_at,ends_at',order:'slot.asc',limit:'3'};if(slot!==undefined&&slot!==null){const n=Number(slot);if(!Number.isInteger(n)||n<1||n>3)throw Error('خانة إعلانية غير صالحة');p.slot='eq.'+n;p.limit='1';}if(!admin){const now=new Date().toISOString();p.enabled='eq.true';p.starts_at='lte.'+now;p.ends_at='gt.'+now;}const rows=await api.rest('home_ad_slots',p,{signal});ensureActive();return {state:'ready',rows};};
window.nargisAdMedia=async function(slot,admin=false,{signal}={}){if(![1,2,3].includes(Number(slot)))return null;const p={select:'media_type,media_b64',slot:'eq.'+slot,limit:'1'};if(!admin){const now=new Date().toISOString();p.enabled='eq.true';p.starts_at='lte.'+now;p.ends_at='gt.'+now;}const [row]=await api.rest('home_ad_slots',p,{signal});if(signal?.aborted){const e=new Error('Request cancelled');e.name='AbortError';e.code='NARGIS_ABORTED';throw e;}return row||null;};
window.nargisAdTargets=async function(kind,{signal}={}){if(!['business','product','offer','post'].includes(kind))return [];if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});const table={business:'businesses',product:'catalog_items',offer:'offers',post:'community_posts'}[kind];const p=kind==='post'?{select:'id,title',status:'eq.approved',closed:'eq.false',expires_at:'gt.'+new Date().toISOString()}:queryParams(table,{area:'all'});p.limit='100';const rows=await api.rest(table,p,{signal});if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});return rows.map(x=>({id:x.id,label:x.title||x.name}));};
window.nargisAdSave=async function(slot,row){const u=await api.user();if(!u)throw Error('سجّل الدخول');const admins=await api.rest('admin_members',{select:'user_id',user_id:'eq.'+u.id,limit:'1'});if(!admins.length||![1,2,3].includes(Number(slot)))throw Error('غير مصرح');const old=await api.rest('home_ad_slots',{select:'slot',slot:'eq.'+slot,limit:'1'});const data=await api.rest('home_ad_slots',old.length?{slot:'eq.'+slot}:{},{method:old.length?'PATCH':'POST',body:old.length?row:{...row,slot},prefer:'return=representation'});if(!data?.length)throw Error('لم يتم الحفظ');return data[0];};
window.nargisAdDelete=async function(slot){if(![1,2,3].includes(Number(slot)))throw Error('خانة غير صالحة');const u=await api.user();if(!u)throw Error('سجّل الدخول');const admins=await api.rest('admin_members',{select:'user_id',user_id:'eq.'+u.id,limit:'1'});if(!admins.length)throw Error('غير مصرح');const rows=await api.rest('home_ad_slots',{slot:'eq.'+slot},{method:'DELETE',prefer:'return=representation'});if(!Array.isArray(rows)||rows.length!==1)throw Error('لم يتم حذف الإعلان');return true;};

window.nargisUnreadV51=async function(){
 if(!api.hasSession())return false;
 const u=await api.user();if(!u?.id)return false;
 const rows=await api.rest('account_notices',{select:'id',recipient_id:'eq.'+u.id,is_read:'eq.false',limit:'1'});
 if(Array.isArray(rows)&&rows.length>0)return true;
 if((await window.nargisSmartInbox(u,true).catch(()=>[])).length)return true;
 const [tasks,relevant]=await Promise.all([window.nargisRoleTasksV51(u),window.nargisRelevantV52(u).catch(()=>[])]);
 return tasks.length>0||relevant.some(x=>!x.seen);
};
window.nargisRoleTasksV51=async function(user){
 if(!api.hasSession())return [];
 const u=user||await api.user();if(!u?.id)return [];
 const role=document.body.dataset.appRole;
 if(role==='control')return window.nargisAdminTasksV51(u);
 if(role!=='business')return [];
 // Real, actionable reminders for the merchant's own approved offers only.
 const now=new Date(),until=new Date(+now+24*3600000);
 const offers=await api.rest('offers',{select:'id,title,business_id,ends_at,businesses!inner(owner_id,status,paused)',status:'eq.approved','businesses.owner_id':'eq.'+u.id,'businesses.status':'eq.approved','businesses.paused':'eq.false',starts_at:'lte.'+now.toISOString(),and:'(ends_at.gt.'+now.toISOString()+',ends_at.lte.'+until.toISOString()+')',order:'ends_at.asc,id.asc',limit:'8'});
 return offers.filter(x=>validId(x.id)&&validId(x.business_id)&&Date.parse(x.ends_at)>+now&&Date.parse(x.ends_at)<=+until).map(x=>({label:'عرض ينتهي خلال 24 ساعة: '+String(x.title||'').slice(0,80),href:'#item/offers/'+x.business_id+'/'+x.id}));
};
window.nargisAdminTasksV51=async function(user){
 if(!api.hasSession())return [];
 const u=user||await api.user();if(!u?.id)return [];
 const members=await api.rest('admin_members',{select:'user_id',user_id:'eq.'+u.id,limit:'1'});if(!members.length)return [];
 const specs=[['businesses','أنشطة جديدة تحتاج الاعتماد','#moderate/businesses/pending/0'],['reports','بلاغات تحتاج المراجعة','#moderate/reports/pending/0'],['business_verifications','طلبات توثيق جديدة','#moderate/business_verifications/pending/0'],['moderation_appeals','اعتراضات تحتاج المراجعة','#request-admin/moderation_appeals/pending/0'],['account_requests','طلبات حسابات تحتاج الإجراء','#request-admin/account_requests/pending/0']];
 const [counts,role]=await Promise.all([api.rpc('admin_queue_counts',{}),api.rpc('v5_admin_access_status',{})]);
 const totals=Object.fromEntries((counts||[]).map(x=>[x.entity_type,Number(x.total)]));
 const tasks=specs.filter(([table])=>totals[table]>0).map(([table,label,href])=>({label:label+' ('+totals[table]+')',href}));
 if(role==='super_admin'){const rows=await api.rpc('v5_admin_access_list',{p_offset:0});if(rows.some(x=>x.state==='pending'))tasks.push({label:'طلب صلاحية إدارة يحتاج قرارك',href:'#account'});}
 return tasks;
};

// Smart Ads V1: only placement IDs are sent to the server; search context stays in memory.
window.nargisSmartAdList=async function(placements,{signal}={}){
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();
 const ids=[...new Set(Array.isArray(placements)?placements:[])].filter(x=>/^A(?:0[1-9]|10)$/.test(x));
 if(!ids.length)return [];
 const now=new Date(Math.floor(Date.now()/10000)*10000).toISOString(),select='id,business_id,title,target_kind,target_value,placements,topics,keywords,areas,starts_at,ends_at,enabled,approval_status,payment_status,priority,quality';
 // Keep campaign visibility checks in one table query; fetch creative IDs separately
 // so PostgREST does not expand both tables' nested RLS policies into one join plan.
 const batch=await api.rest('ad_campaigns_v1',{select,placements:'ov.{'+ids.join(',')+'}',enabled:'eq.true',approval_status:'eq.approved',payment_status:'eq.confirmed',starts_at:'lte.'+now,ends_at:'gt.'+now,order:'id.asc',limit:'1000',offset:'0'},{signal});
 ensureActive();
 if(!Array.isArray(batch))throw Error('تعذر تحميل الإعلانات');
 if(batch.length>=1000)throw Error('كتالوج الإعلانات تجاوز حد التحميل');
 if(!batch.length)return [];
 const campaignIds=batch.map(x=>x.id).filter(validId),creativeIds=new Set();
 for(let start=0;start<campaignIds.length;start+=100){
  ensureActive();
  const chunk=campaignIds.slice(start,start+100);
  const creatives=await api.rest('ad_creatives_v1',{select:'campaign_id',campaign_id:'in.('+chunk.join(',')+')',limit:String(chunk.length)},{signal});
  ensureActive();
  for(const row of Array.isArray(creatives)?creatives:[])if(validId(row.campaign_id))creativeIds.add(row.campaign_id);
 }
 // RLS on ad_campaigns_v1 and the database campaign guard already exclude
 // deleted advertisers and destinations. Avoid a second businesses read here.
 const eligible=batch.filter(row=>creativeIds.has(row.id));
 if(!eligible.length)return [];
 const loads=new Map();
 try{
  for(let start=0;start<eligible.length;start+=100){
   ensureActive();
   // Use the REST GET path: api.rpc sends POST and rejects guest sessions.
   const chunk=eligible.slice(start,start+100),values=await api.rest('rpc/ad_delivery_load_v2',{p_ids:'{'+chunk.map(x=>x.id).join(',')+'}'},{signal});
   ensureActive();
   for(const x of Array.isArray(values)?values:[]){if(!loads.has(x.campaign_id))loads.set(x.campaign_id,{});loads.get(x.campaign_id)[x.placement_id]=Math.max(0,Number(x.load_bucket)||0);}
  }
 }catch(error){if(signal?.aborted||error?.name==='AbortError'||error?.code==='NARGIS_ABORTED')throw error;}
 return eligible.map(x=>({...x,delivery_load:loads.get(x.id)||{}}));
};
window.nargisSmartAdCreative=async function(id,{signal}={}){
 if(!validId(id))return null;
 const [row]=await api.rest('ad_creatives_v1',{select:'media_type,media_b64',campaign_id:'eq.'+id,limit:'1'},{signal});
 if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}
 return row||null;
};

async function smartAdAdminAllowed({signal}={}){
  const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
  ensureActive();
  const user=await api.sessionUser({timeoutMs:2400,diagnosticScope:'admin-operations'});ensureActive();if(!user)return 'signed-out';
  const rows=await api.rest('admin_members',{select:'user_id',user_id:'eq.'+user.id,limit:'1'},{timeoutMs:2400,diagnosticScope:'admin-operations',signal});
  ensureActive();
  return rows.length?'ready':'unauthorized';
 }
 const nargisAdminReadCacheV1=new Map(),nargisAdminReadInflightV1=new Map(),nargisAdminReadCacheEpochV1=new Map();
 const nargisBumpAdminReadEpochV1=key=>nargisAdminReadCacheEpochV1.set(key,(nargisAdminReadCacheEpochV1.get(key)||0)+1);
 const nargisAdminReadKeyV1=key=>api.identityKey()+'|'+key;
 function nargisAdminReadCacheClearV1(event){
  const endpoint=String(event?.detail?.endpoint||'').split('?')[0],affected=[];
  if(!endpoint)affected.push('broadcast-admin','smart-ads-admin');
  else{
   if(['/rest/v1/smart_broadcasts_v1','/rest/v1/categories','/rest/v1/admin_members','/rest/v1/rpc/notice_permissions_read_v2','/rest/v1/rpc/notice_permission_set_v2','/rest/v1/rpc/smart_broadcast_v2'].includes(endpoint))affected.push('broadcast-admin');
   if(['/rest/v1/ad_campaigns_v1','/rest/v1/rpc/ad_admin_campaigns_read_v1','/rest/v1/rpc/ad_admin_summary_v1','/rest/v1/rpc/save_smart_ad_v1','/rest/v1/rpc/accept_ad_quote_v1','/rest/v1/rpc/convert_ad_request_v2'].includes(endpoint))affected.push('smart-ads-admin');
  }
  for(const key of affected){
   const full=nargisAdminReadKeyV1(key);
   nargisBumpAdminReadEpochV1(key);
   nargisAdminReadCacheV1.delete(full);
   nargisAdminReadInflightV1.delete(full);
   if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('nargis-admin-cache-invalidated',{detail:{key}}));
  }
 }
 function nargisAdminReadCachedV1(key,loader,ttl=15000){
  const full=nargisAdminReadKeyV1(key),cached=nargisAdminReadCacheV1.get(full);
  const refresh=()=>{
   if(nargisAdminReadInflightV1.has(full))return nargisAdminReadInflightV1.get(full);
   const epoch=nargisAdminReadCacheEpochV1.get(key)||0;
   const task=Promise.resolve().then(loader).then(data=>{
    if(epoch!==(nargisAdminReadCacheEpochV1.get(key)||0)){const error=new Error('Admin data changed during request');error.code='NARGIS_STALE_READ';throw error;}
    if(data?.state==='ready'){
     nargisAdminReadCacheV1.set(full,{at:Date.now(),value:data});
     if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('nargis-admin-data-updated',{detail:{key,data}}));
    }
    return data;
   }).finally(()=>{if(nargisAdminReadInflightV1.get(full)===task)nargisAdminReadInflightV1.delete(full)});
   nargisAdminReadInflightV1.set(full,task);return task;
  };
  if(cached){if(Date.now()-cached.at>=ttl)refresh().catch(()=>{});return Promise.resolve(cached.value);}
  return refresh();
 }
 function nargisAdminReadCachePatchV1(key,patch,guard){
  const full=nargisAdminReadKeyV1(key),entry=nargisAdminReadCacheV1.get(full);
  if(!entry||(guard&&!guard(entry.value)))return;
  const value={...entry.value,...patch};
  nargisAdminReadCacheV1.set(full,{at:Date.now(),value});
  window.dispatchEvent(new CustomEvent('nargis-admin-data-updated',{detail:{key,data:value}}));
 }
 window.nargisAdminReadCacheGet=key=>nargisAdminReadCacheV1.get(nargisAdminReadKeyV1(key))?.value||null;
 window.addEventListener('nargis-auth-changed',nargisAdminReadCacheClearV1);
 window.addEventListener('nargis-data-cache-invalidated',nargisAdminReadCacheClearV1);
 window.nargisSmartAdAdminRead=async function({signal}={}){
  const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
  ensureActive();
  return nargisAdminReadCachedV1('smart-ads-admin',async()=>{
   ensureActive();
   const user=await api.sessionUser({timeoutMs:2400,diagnosticScope:'smart-ads-center'});ensureActive();if(!user)return {state:'signed-out',rows:[],stats:null};
   try{
    const [rows,stats]=await Promise.all([
     api.rpc('ad_admin_campaigns_read_v1',{p_limit:2001,p_offset:0},{timeoutMs:2400,diagnosticScope:'smart-ads-center',signal}),
     api.rpc('ad_admin_summary_v1',{p_days:30},{timeoutMs:2400,diagnosticScope:'smart-ads-center',signal}).catch(error=>{if(signal?.aborted||error?.name==='AbortError'||error?.code==='NARGIS_ABORTED')throw error;return null;})
    ]);
    ensureActive();
    if(!Array.isArray(rows))throw Error('تعذر تحميل الحملات');
    if(rows.length>2000)throw Error('تجاوز عدد الحملات حد التحميل');
    return {state:'ready',rows,stats:Array.isArray(stats)?stats:null};
   }catch(error){
    if([401,403].includes(error?.status)||error?.code==='42501')return {state:'unauthorized',rows:[],stats:null};
    throw error;
   }
  },15000);
 };
 window.nargisSmartAdSave=async function(id,campaign,creative,booking){
 if(id!=null&&!validId(id))throw Error('حملة غير صالحة');
 if(await smartAdAdminAllowed()!=='ready')throw Error('غير مصرح');
 const saved=await api.rpc('save_smart_ad_v1',{p_id:id||null,p_campaign:campaign,p_creative:creative||null,p_booking:booking||null},{diagnosticScope:'smart-ads-center'});
 if(!validId(saved))throw Error('تعذر تأكيد الحفظ');return saved;
};
window.nargisSmartAdPause=async function(id){
 if(!validId(id)||await smartAdAdminAllowed()!=='ready')throw Error('غير مصرح');
 const rows=await api.rest('ad_campaigns_v1',{id:'eq.'+id},{method:'PATCH',body:{enabled:false},prefer:'return=representation',diagnosticScope:'smart-ads-center'});
 if(!Array.isArray(rows)||rows.length!==1)throw Error('تعذر إيقاف الحملة');return true;
};
window.nargisRecordSmartAd=async function(id,placement,event,session){
 if(!validId(id)||!validId(session)||!/^A(?:0[1-9]|10)$/.test(placement)||!['impression','click'].includes(event))return false;
 return api.adEvent({p_campaign_id:id,p_placement:placement,p_event:event,p_session:session});
};

window.nargisGrowthRead=async function(admin=false,{signal}={}){
 const u=await api.user();if(!u)return {state:'signed-out'};if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});
 if(admin&&await smartAdAdminAllowed()!=='ready')return {state:'unauthorized'};if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});
 const [packages,requests,businesses,campaigns,trialPolicies]=await Promise.all([
 api.rest('ad_packages_v1',{select:'id,title,placements,duration_days,price,enabled',order:'id.asc'},{signal}),
 api.rest('ad_requests_v1',{select:'id,business_id,package_id,goal,title,notes,preferred_days,budget,creative_type,needs_design,trial_requested,status,quoted_price,admin_message,campaign_id,created_at',...(admin?{}:{requester_id:'eq.'+u.id}),order:'created_at.desc,id.asc',limit:'100'},{signal}),
 admin?[]:api.rest('businesses',{select:'id,name,category_id,area_id',owner_id:'eq.'+u.id,status:'eq.approved',paused:'eq.false',deleted_at:'is.null',limit:'100'},{signal}),
 admin?api.rest('ad_campaigns_v1',{select:'id,title,business_id',order:'created_at.desc,id.asc',limit:'100'},{signal}):api.rpc('merchant_ad_campaigns_v1',{}, {signal}),api.rest('ad_trial_policy_v2',{select:'enabled,duration_days,max_awards',singleton:'eq.true',limit:'1'},{signal})
 ]);if(signal?.aborted)throw Object.assign(new Error('Request cancelled'),{name:'AbortError',code:'NARGIS_ABORTED'});
 return {state:'ready',packages,requests,businesses,campaigns,trialPolicy:trialPolicies[0]||null};
};
window.nargisGrowthRequest=async function(body){
 const rows=await api.rest('ad_requests_v1',{}, {method:'POST',body,prefer:'return=representation'});
 if(!Array.isArray(rows)||rows.length!==1)throw Error('تعذر حفظ الطلب');return rows[0].id;
};
window.nargisGrowthQuote=async function(id,body){
 if(!validId(id)||await smartAdAdminAllowed()!=='ready')throw Error('غير مصرح');
 const rows=await api.rest('ad_requests_v1',{id:'eq.'+id},{method:'PATCH',body,prefer:'return=representation'});
 if(!Array.isArray(rows)||rows.length!==1)throw Error('تعذر حفظ القرار');return true;
};
window.nargisGrowthAccept=async function(id,price){
 if(!validId(id)||await api.rpc('accept_ad_quote_v1',{p_id:id,p_price:price})!==true)throw Error('تغير السعر أو الحالة. حدّث الطلب.');
 return true;
};
window.nargisGrowthPackage=async function(id,body){
 if(!['reach','target','plus'].includes(id)||await smartAdAdminAllowed()!=='ready')throw Error('غير مصرح');
 const rows=await api.rest('ad_packages_v1',{id:'eq.'+id},{method:'PATCH',body,prefer:'return=representation'});
 if(!Array.isArray(rows)||rows.length!==1)throw Error('تعذر حفظ الباقة');return true;
};
window.nargisGrowthCreative=async function(id){
 if(!validId(id))return null;
 const [row]=await api.rest('ad_requests_v1',{select:'creative_type,creative_b64',id:'eq.'+id,limit:'1'});return row||null;
};
window.nargisBroadcastRead=async function({signal}={}){
  const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
  ensureActive();
  return nargisAdminReadCachedV1('broadcast-admin',async()=>{
   ensureActive();
   const user=await api.sessionUser({timeoutMs:2400,diagnosticScope:'notification-center'});ensureActive();if(!user)return {state:'signed-out'};
   const [membershipResult,permissionResult,categoryResult,historyResult]=await Promise.allSettled([
    api.rest('admin_members',{select:'user_id',user_id:'eq.'+user.id,limit:'1'},{timeoutMs:2400,diagnosticScope:'notification-center',signal}),
    api.rpc('notice_permissions_read_v2',{},{timeoutMs:2400,diagnosticScope:'notification-center',signal}),
    api.rest('categories',{select:'id,name',business_enabled:'eq.true',order:'name.asc'},{timeoutMs:2400,diagnosticScope:'notification-center',signal}),
    api.rest('smart_broadcasts_v1',{select:'id,title,body,audience,area,category_id,sound,destination,send_at,recipient_count,created_at,purpose,image_path',order:'created_at.desc,id.asc',limit:'50'},{timeoutMs:2400,forceRefresh:true,diagnosticScope:'notification-center',signal})
   ]);
   ensureActive();
   if(membershipResult.status==='rejected'){const error=membershipResult.reason;if([401,403].includes(error?.status)||error?.code==='42501')return {state:'unauthorized'};throw error;}
   if(!membershipResult.value?.length)return {state:'unauthorized'};
   if(permissionResult.status==='rejected'){
    const error=permissionResult.reason;
    if([401,403].includes(error?.status)||error?.code==='42501')return {state:'unauthorized'};
    throw error;
   }
   const permissions=permissionResult.value;
   if(!permissions?.can_send)return {state:'unauthorized'};
   if(categoryResult.status==='rejected')throw categoryResult.reason;
   if(historyResult.status==='rejected')throw historyResult.reason;
   const categories=categoryResult.value,history=historyResult.value;
   if(history.length){
    const ids=history.map(x=>x.id),cacheEpoch=nargisAdminReadCacheEpochV1.get('broadcast-admin')||0;
    api.rpc('broadcast_stats_v2',{p_ids:ids},{timeoutMs:2400,diagnosticScope:'notification-center',signal}).then(stats=>{
     ensureActive();
     if(cacheEpoch!==(nargisAdminReadCacheEpochV1.get('broadcast-admin')||0))return;
     nargisAdminReadCachePatchV1('broadcast-admin',{stats:Array.isArray(stats)?stats:[]},current=>JSON.stringify((current.history||[]).map(x=>x.id))===JSON.stringify(ids));
    }).catch(()=>{});
   }
   ensureActive();
   return {state:'ready',categories,history,permissions,stats:null};
  },15000);
 };
window.nargisNoticeTargets=async function(kind,query='',page=0,{signal}={}){
 const ensureActive=()=>{if(signal?.aborted){const error=new Error('Request cancelled');error.name='AbortError';error.code='NARGIS_ABORTED';throw error;}};
 ensureActive();
 if(await smartAdAdminAllowed({signal})!=='ready')throw Error('غير مصرح');
 ensureActive();
 if(!['business','product','offer','post'].includes(kind)||!Number.isSafeInteger(page)||page<0||page>200)return {rows:[],hasMore:false};
 const table={business:'businesses',product:'catalog_items',offer:'offers',post:'community_posts'}[kind],term=cleanSearch(String(query||'').slice(0,80));
 const p=kind==='post'?{select:'id,title',status:'eq.approved',closed:'eq.false',expires_at:'gt.'+new Date().toISOString(),order:'created_at.desc,id.asc',...(term?smartSearchV51(term,['title','description']):{})}:queryParams(table,{q:term,area:'all'});
 p.limit='26';p.offset=String(page*25);
 const rows=await api.rest(table,p,{timeoutMs:2400,diagnosticScope:'notification-center',signal});ensureActive();if(!Array.isArray(rows))throw Error('تعذر تحميل العناصر');
 return {rows:rows.slice(0,25).filter(x=>validId(x.id)).map(x=>({id:x.id,label:x.title||x.name||'عنصر',business:x.businesses?.name||''})),hasMore:rows.length>25};
};
window.nargisBroadcast=async function(body){
 if(await smartAdAdminAllowed()!=='ready')throw Error('غير مصرح');
 return api.rpc('smart_broadcast_v2',body,{diagnosticScope:'notification-center'});
};
window.nargisSmartInbox=async function(user,unread=false){
 const u=user||await api.user(),role=document.body.dataset.appRole;
 if(!u||!['resident','business'].includes(role))return [];
 return api.rest('smart_notice_inbox_v1',{select:'id,title,body,destination,sound,available_at,is_read,purpose,image_path,opened_at',recipient_id:'eq.'+u.id,app_role:'eq.'+role,available_at:'lte.'+new Date(Math.floor(Date.now()/10000)*10000).toISOString(),...(unread?{is_read:'eq.false'}:{}),order:'available_at.desc,id.desc',limit:unread?'1':'50'});
};
window.nargisSmartNoticeRead=async function(id){
 if(!validId(id))throw Error('إشعار غير صالح');
 const rows=await api.rest('smart_notice_inbox_v1',{id:'eq.'+id},{method:'PATCH',body:{is_read:true},prefer:'return=representation'});
 if(!Array.isArray(rows)||rows.length!==1)throw Error('تعذر تحديث الإشعار');
 window.dispatchEvent(new Event('nargis-notices-changed'));return true;
};

/* Browser notifications: permission is requested only after the user's explicit choice. */
const pushOwnerKeyV1='nargis-push-owner-v1';
const pushPendingKeyV1='nargis-push-pending-v1';
const pushRoleV1=()=>document.body.dataset.appRole;
const pushSupportedV1=()=>typeof Notification!=='undefined'&&'serviceWorker' in navigator&&'PushManager' in window&&window.isSecureContext;
function pushRegistrationV1(){
 return Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('worker unavailable')),5000))]);
}
function pushOwnerV1(){try{return localStorage.getItem(pushOwnerKeyV1)||''}catch{return ''}}
function pushRememberV1(value){try{if(value)localStorage.setItem(pushOwnerKeyV1,value);else localStorage.removeItem(pushOwnerKeyV1)}catch{}}
function pushPendingV1(){try{return localStorage.getItem(pushPendingKeyV1)==='1'}catch{return false}}
function pushRememberPendingV1(value){try{if(value)localStorage.setItem(pushPendingKeyV1,'1');else localStorage.removeItem(pushPendingKeyV1)}catch{}}
function decodePushKeyV1(value){return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4)),x=>x.charCodeAt(0));}
async function pushBusinessEligibleV1(userId){
 if(typeof userId!=='string'||!userId)return false;
 try{
  const rows=await api.rest('businesses',{select:'id',owner_id:'eq.'+userId,status:'eq.approved',paused:'eq.false',deleted_at:'is.null',limit:'1'});
  return Array.isArray(rows)&&rows.length>0;
 }catch{return false}
}
async function pushLinkCurrentSubscriptionV1(){
 const role=pushRoleV1();
 if(!pushSupportedV1()||Notification.permission!=='granted'||!['resident','business'].includes(role)||!api.hasSession())return false;
 const u=await api.user();if(!u?.id)return false;
 if(role==='business'&&!await pushBusinessEligibleV1(u.id))return false;
 const reg=await pushRegistrationV1(),key=await api.rpc('push_public_key_v1',{});
 if(typeof key!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(key))throw Error('خدمة الإشعارات غير متاحة الآن.');
 let sub=await reg.pushManager.getSubscription();
 const owner=pushOwnerV1();
 if(sub&&owner&&owner!==u.id){await sub.unsubscribe();sub=null;pushRememberV1('');}
 if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodePushKeyV1(key)});
 const j=sub.toJSON();
 if(await api.rpc('push_register_v1',{p_role:role,p_endpoint:j.endpoint,p_p256dh:j.keys?.p256dh,p_auth:j.keys?.auth,p_enable:true})!==true)throw Error('تعذر ربط الجهاز.');
 const verified=await api.user();if(verified?.id!==u.id)throw Error('تغير الحساب.');
 pushRememberV1(u.id);pushRememberPendingV1(false);return true;
}
let pushLinkPromiseV1=null;
window.nargisSyncPushRegistration=async function(){
 if(pushLinkPromiseV1)return pushLinkPromiseV1;
 pushLinkPromiseV1=pushLinkCurrentSubscriptionV1().catch(()=>false).finally(()=>{pushLinkPromiseV1=null});
 return pushLinkPromiseV1;
};
window.nargisPushStatus=async function(){
 if(!pushSupportedV1()||!['resident','business'].includes(pushRoleV1()))return 'unsupported';
 if(Notification.permission==='denied')return 'denied';
 if(Notification.permission!=='granted')return 'off';
 try{const u=await api.user(),reg=await pushRegistrationV1(),sub=await reg.pushManager.getSubscription();return u&&sub&&pushOwnerV1()===u.id?'on':'off'}catch{return 'off'}
};
window.nargisPushOfferState=async function(){
 const role=pushRoleV1();
 if(!pushSupportedV1()||!['resident','business'].includes(role)||Notification.permission==='denied')return null;
 if(Notification.permission==='granted'){
  if(pushPendingV1()&&api.hasSession())await window.nargisSyncPushRegistration();
  return null;
 }
 let saved='';try{saved=localStorage.getItem('nargis-push-onboarding-v2:'+role)||''}catch{}
 if(saved==='enabled'||Number(saved)>Date.now())return null;
 return {offer:true,role};
};
window.nargisEnablePush=async function(){
 const role=pushRoleV1();if(!pushSupportedV1()||!['resident','business'].includes(role))throw Error('جهازك أو المتصفح لا يدعم إشعارات الويب.');
 const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
 if(permission!=='granted')throw Error('اسمح بالإشعارات من إعدادات المتصفح أو الهاتف.');
 // Store consent locally first; authenticated linking and subscription creation happen after signup.
 pushRememberPendingV1(true);
 if(api.hasSession())await window.nargisSyncPushRegistration();
 return true;
};
window.nargisDisablePush=async function(stillCurrent=()=>true){
 if(!stillCurrent())return false;
 pushRememberV1('');pushRememberPendingV1(false);
 if(!pushSupportedV1())return true;
 const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager?.getSubscription();
 if(!stillCurrent())return false;
 if(!sub)return true;
 const endpoint=sub.endpoint,removed=await sub.unsubscribe();
 if(!removed&&await reg.pushManager.getSubscription())throw Error('تعذر إيقاف الإشعارات على الجهاز.');
 if(stillCurrent()&&api.hasSession())await api.rpc('push_register_v1',{p_role:pushRoleV1(),p_endpoint:endpoint,p_enable:false}).catch(()=>{});
 return true;
};
window.addEventListener('nargis-auth-changed',()=>{
 (async()=>{
  const saved=pushOwnerV1(),u=await api.user();
  if(saved&&u?.id!==saved){
   pushRememberV1('');
   try{const reg=await navigator.serviceWorker.getRegistration();await (await reg?.pushManager?.getSubscription())?.unsubscribe()}catch{}
   return;
  }
  if(pushPendingV1()&&u?.id)await window.nargisSyncPushRegistration();
 })().catch(()=>{});
});
// Reconcile a permission accepted before signup when the app is opened again.
function pushBootSyncV1(){
 if(pushPendingV1()&&api.hasSession())window.nargisSyncPushRegistration();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',pushBootSyncV1,{once:true});
else Promise.resolve().then(pushBootSyncV1);

window.nargisMerchantDemand=async function(id,{signal}={}){if(!validId(id))throw Error('invalid business');return api.rpc('merchant_demand_v2',{p_business:id},{signal});};
window.nargisConvertAdRequest=async function(id,topics){if(!validId(id)||await smartAdAdminAllowed()!=='ready')throw Error('غير مصرح');const result=await api.rpc('convert_ad_request_v2',{p_request:id,p_topics:topics,p_keywords:[]});if(!validId(result))throw Error('تعذر التحويل');return result;};

window.nargisTrialPolicy=async function(body){if(await smartAdAdminAllowed()!=='ready')throw Error('غير مصرح');const rows=await api.rest('ad_trial_policy_v2',{singleton:'eq.true'},{method:'PATCH',body,prefer:'return=representation'});if(!Array.isArray(rows)||rows.length!==1)throw Error('تعذر الحفظ');return true;};

window.nargisRecordSearchInterest=async function(topics,area,session){if(!Array.isArray(topics)||!topics.length||topics.length>3||!['all','n1','n2'].includes(area)||!validId(session))return false;return api.searchInterest({p_topics:topics,p_area:area,p_session:session});};
window.nargisMerchantSearchInterest=async function(id,{signal}={}){if(!validId(id))throw Error('invalid business');return api.rpc('merchant_search_interest_v2',{p_business:id},{signal});};

window.nargisNoticePermissionSet=async function(id,enabled){if(!validId(id)||typeof enabled!=='boolean')throw Error('invalid permission');return api.rpc('notice_permission_set_v2',{p_user:id,p_send:enabled});};
window.nargisNoticeUpload=async function(file){if(!file||file.size>204800||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('اختار صورة JPG أو PNG أو WebP لا تزيد عن 200 كيلوبايت.');const path=await api.rpc('reserve_notice_image_v2',{p_mime:file.type});await api.uploadNoticeImage(path,file);return path;};
window.nargisNoticeImageUrl=path=>api.noticeImageUrl(path);
window.nargisNoticePreferencesRead=async function(){const role=document.body.dataset.appRole;if(!['resident','business'].includes(role))return null;const [rows,categories]=await Promise.all([api.rest('notice_preferences_v2',{select:'marketing_enabled,categories',app_role:'eq.'+role,limit:'1'}),api.rest('categories',{select:'id,name',business_enabled:'eq.true',order:'name.asc'})]);return {prefs:rows[0]||{marketing_enabled:false,categories:[]},categories};};
window.nargisNoticePreferencesSave=async function(enabled,categories){const role=document.body.dataset.appRole;return api.rpc('save_notice_preferences_v2',{p_role:role,p_enabled:enabled,p_categories:categories});};
window.nargisSmartNoticeOpen=async function(id){if(!validId(id))return false;const role=document.body.dataset.appRole;if(!['resident','business'].includes(role)||!api.hasSession())return false;const result=await api.rpc('open_smart_notice_v2',{p_id:id,p_role:role});if(result)window.dispatchEvent(new Event('nargis-notices-changed'));return result;};
window.nargisNoticeDestinationV3=function(destination,role=document.body.dataset.appRole){
 const allowed=role==='business'?['#notices','#mine','#growth']:role==='control'?['#notices','#admin-center']:['#notices','#home','#offers-ui'];
 if(allowed.includes(destination))return destination;
 if(typeof destination==='string'&&role==='resident'&&/^#(?:listing\/(?:offer|product)|store|post)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(destination))return destination;
 return '#notices';
};
let pendingNoticeV2='',lastOpenedNoticeV2='',openingNoticeV2='',focusNoticeV2='';
function queueNoticeV2(id){if(!validId(id))return;if(id!==lastOpenedNoticeV2)pendingNoticeV2=id;focusNoticeV2=id;}
try{const u=new URL(location.href),id=u.searchParams.get('notice');if(validId(id)){queueNoticeV2(id);u.searchParams.delete('notice');history.replaceState(history.state,'',u.href);}}catch{}
async function openPendingNoticeV2(){if(!pendingNoticeV2||!api.hasSession()||openingNoticeV2)return;const id=pendingNoticeV2;openingNoticeV2=id;try{if(await window.nargisSmartNoticeOpen(id)){lastOpenedNoticeV2=id;if(pendingNoticeV2===id)pendingNoticeV2='';}}catch{}finally{openingNoticeV2='';if(pendingNoticeV2&&pendingNoticeV2!==id)openPendingNoticeV2();}}
window.nargisFocusNoticeV2=function(){if(!focusNoticeV2||location.hash!=='#notices')return;const card=Array.from(document.querySelectorAll('[data-smart-notice-id]')).find(el=>el.dataset.smartNoticeId===focusNoticeV2);if(card){focusNoticeV2='';requestAnimationFrame(()=>{if(card.isConnected){card.scrollIntoView({block:'center',behavior:'instant'});card.focus({preventScroll:true});}})}};
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',event=>{
 const data=event.data;if(data?.type!=='NARGIS_OPEN_NOTICE')return;
 try{const source=new URL(event.source?.scriptURL||'');if(source.origin!==location.origin||!source.pathname.endsWith('/sw.js'))return;}catch{return}
 const role=document.body.dataset.appRole,allowed=role==='business'?['#notices','#mine','#growth']:role==='resident'?['#notices','#home','#offers-ui']:['#notices','#admin-center'];
 const destination=window.nargisNoticeDestinationV3(data.destination,role);
 queueNoticeV2(data.id);if(location.hash!==destination)location.hash=destination;else window.nargisFocusNoticeV2();openPendingNoticeV2();
});
window.addEventListener('nargis-auth-changed',()=>{lastOpenedNoticeV2='';openPendingNoticeV2()});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(openPendingNoticeV2,1000),{once:true});else setTimeout(openPendingNoticeV2,1000);
