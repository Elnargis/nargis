'use strict';
// Server-side filters: literal words only, no PostgREST syntax injection.
const PAGE_SIZE=24;
const validId=s=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const cleanSearch=s=>String(s||'').normalize('NFKC').replace(/[\u0640\u064b-\u065f\u0670]/g,'').replace(/[^\p{L}\p{N}\s]/gu,' ').trim().replace(/\s+/g,' ').slice(0,80);
const personalInterestAliasesV1={
 pizza:['بيتزا','بيتسه','pizza'],restaurant:['مطعم','مطاعم','اكل','وجبات','restaurants','مطاعم وكافيهات','كافيه','كافيهات','dining','cafes'],
 dessert:['حلويات','تورت','عصير','عصائر'],market:['سوبر ماركت','ماركت','بقاله','market'],produce:['خضار','فاكهه'],
 ac:['تكييف','تكيف','تكييفات','مكيف','مكيفات','صيانة تكييف','تصليح تكييف','اصلاح تكييف','فني تكييف','شحن فريون','تكييف سبليت'],
 appliance:['اجهزه كهربائيه','اجهزه منزليه','ثلاجه','ثلاجات','غساله','غسالات','ديب فريزر'],electrician:['كهربائي','كهرباء'],
 plumbing:['سباك','سباكه','تصليح سباكه','تسريب مياه'],sanitary:['ادوات صحيه','مواسير'],
 fitness:['جيم','رياضه','gym','fitness','جيم ورياضه','جيم ولياقه بدنيه'],sportswear:['ملابس رياضيه','لبس رياضي'],
 nursery:['حضانه','حضانات','حضانات اطفال','nursery'],kidswear:['ملابس اطفال','لبس اطفال'],stationery:['مكتبه','ادوات مدرسيه'],
 furniture:['اثاث','عفش','موبيليا'],moving:['نقل عفش','نقل اثاث','شركه نقل عفش'],curtain:['ستاير','ستائر','تفصيل ستائر'],
 salonWomen:['كوافير حريمي','صالون تجميل','women salon'],salonMen:['كوافير رجالي','حلاق','men salon'],
 cosmetics:['مستحضرات تجميل','ميكب'],pharmacy:['صيدليه','صيدليات','pharmacy'],services:['خدمات منزليه','صنايعيه','services','خدمات ومهن']
};
function personalInterestNormalizeV1(value){
 return String(value||'').normalize('NFKC').toLowerCase().replace(/[ـًٌٍَُِّْ]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^\p{L}\p{N}\s]/gu,' ').trim().replace(/\s+/g,' ');
}
function personalInterestTopicsV1(query){
 const q=' '+personalInterestNormalizeV1(query)+' ';
 if(q.trim().length<2)return [];
 return Object.entries(personalInterestAliasesV1).filter(([,terms])=>terms.some(term=>{
  const normalized=personalInterestNormalizeV1(term);
  return normalized&&q.includes(' '+normalized+' ');
 })).map(([topic])=>topic).slice(0,3);
}

// Bounded Arabic spelling alternatives; only letters/numbers enter PostgREST predicates.
function smartSearchV51(q,fields=['name','description']){
 const words=cleanSearch(String(q||'').normalize('NFKC').replace(/[\u0640\u064b-\u065f\u0670]/g,'')).split(' ').filter(Boolean).slice(0,5);
 if(!words.length)return {};
 const variants=w=>{
  const base=w.replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي');
  const set=new Set([w,base]);
  for(const v of [w,base]){
   if(v.startsWith('ا'))for(const c of ['أ','إ','آ'])set.add(c+v.slice(1));
   if(v.endsWith('ه'))set.add(v.slice(0,-1)+'ة');
   if(v.endsWith('ة'))set.add(v.slice(0,-1)+'ه');
   if(v.endsWith('ي'))set.add(v.slice(0,-1)+'ى');
   if(v.endsWith('ى'))set.add(v.slice(0,-1)+'ي');
   if(v.startsWith('ال')&&v.length>3)set.add(v.slice(2));
  }
  return [...set].slice(0,8);
 };
 const groups=words.map(w=>variants(w).flatMap(v=>fields.map(f=>f+'.ilike.*'+v+'*')).join(','));
 return groups.length===1?{or:'('+groups[0]+')'}:{and:'('+groups.map(g=>'or('+g+')').join(',')+')'};
}
const catalogFields='id,business_id,kind,name,description,price,available,status,created_at';
const offerFields='id,business_id,title,description,price,old_price,starts_at,ends_at,status,created_at';
const embedded='businesses!inner(id,name,area_id,category_id,public_phone,status)';
const priceText=n=>n==null?'السعر عند التواصل':new Intl.NumberFormat('ar-EG',{maximumFractionDigits:2}).format(Number(n))+' ج.م';
const kinds={product:'منتج',menu:'منيو',service:'خدمة'};
function nargisApplyCursorParams(params,cursor,idField='id'){
 if(!cursor||typeof cursor.created_at!=='string'||typeof cursor.id!=='string')return params;
 const clauses=[];
 if(params.and){const value=String(params.and);clauses.push(value.startsWith('(')&&value.endsWith(')')?value.slice(1,-1):value);}
 if(params.or)clauses.push('or'+String(params.or));
 if(clauses.length)params.and='('+clauses.join(',')+')';
 params.or='(created_at.lt.'+cursor.created_at+',and(created_at.eq.'+cursor.created_at+','+idField+'.gt.'+cursor.id+'))';
 delete params.offset;
 return params;
}
function queryParams(type,{q='',area='all',cat='',offset=0,cursor=undefined,kind='',maxPrice=''}={}){
 const biz=type==='businesses',offer=type==='offers',p={select:biz?businessFields:(offer?offerFields:catalogFields)+','+embedded,status:'eq.approved',order:'created_at.desc,id.asc',limit:String(PAGE_SIZE),offset:String(Math.max(0,offset))};
 const prefix=biz?'':'businesses.';if(!biz)p['businesses.status']='eq.approved';p[prefix+'paused']='eq.false';p[prefix+'deleted_at']='is.null';if(area!=='all')p[prefix+'area_id']='eq.'+area;if(cat)p[prefix+'category_id']='eq.'+cat;
 if(!biz&&!offer){p.available='eq.true';if(kind)p.kind='eq.'+kind;}if(offer){const now=new Date().toISOString();p.starts_at='lte.'+now;p.ends_at='gt.'+now;}
 if(!biz&&maxPrice!==''&&Number.isFinite(Number(maxPrice))&&Number(maxPrice)>=0)p.price='lte.'+Number(maxPrice);
 const term=cleanSearch(q);if(term)Object.assign(p,smartSearchV51(q,[offer?'title':'name','description']));
 if(cursor)nargisApplyCursorParams(p,cursor,'id');else if(cursor===null)delete p.offset;
 return p;
}
function itemCards(rows,type,{manage=false,review=false}={}){const offer=type==='offers';return rows.length?'<div class="feature-grid">'+rows.map(x=>`<article class="panel"><span class="tag">${offer?'عرض':esc(kinds[x.kind]||'منتج')}${x.businesses?' · '+esc(areaName(x.businesses.area_id)):''}</span><h2>${!manage&&!review?`<a href="#listing/${offer?'offer':'product'}/${esc(x.id)}">${esc(offer?x.title:x.name)}</a>`:esc(offer?x.title:x.name)}</h2><p>${esc(x.description)}</p><div class="price-line">${offer&&x.old_price!=null?`<del>${esc(priceText(x.old_price))}</del>`:''}<strong>${esc(priceText(x.price))}</strong></div>${offer?`<p class="muted">حتى ${esc(new Date(x.ends_at).toLocaleString('ar-EG'))}</p>`:''}${manage||review?`<p class="muted">${esc(names[x.status])}${!offer&&!x.available?' · غير متاح':''}</p>`:''}${x.businesses&&!manage&&!review?`<a class="btn secondary" href="#store/${esc(x.business_id)}">${esc(x.businesses.name)}</a>`:''}${manage&&x.status!=='suspended'?`<a class="btn secondary" href="#item/${type}/${esc(x.business_id)}/${esc(x.id)}">تعديل</a>`:''}${!manage&&!review?`<a class="btn secondary" href="#report/${offer?'offer_id':'catalog_id'}/${esc(x.id)}">إبلاغ</a>`:''}${review?`<div class="actions">${['approved','rejected','suspended'].filter(s=>s!==x.status).map(s=>`<button class="btn secondary" data-item-review="${esc(x.id)}" data-table="${type}" data-state="${s}">${names[s]}</button>`).join('')}</div>`:''}</article>`).join('')+'</div>':empty('مفيش نتائج','جرّب تغيير البحث أو المنطقة.');}
function wireStores(){document.querySelectorAll('article.business').forEach(a=>{const fav=a.querySelector('[data-fav]'),edit=a.querySelector('a[href^="#edit/"]');const id=fav?.dataset.fav||edit?.getAttribute('href').split('/')[1];if(id&&!a.querySelector('a[href="#manage/'+id+'"],a[href="#store/'+id+'"]')){const link=document.createElement('a');link.className='btn secondary';link.href=edit?'#manage/'+id:'#store/'+id;link.textContent=edit?'إدارة المتجر':'عرض المتجر';a.append(link)}});}
async function discover(v,initial='',initialType='businesses'){
 let page=0,cursorStack=[null]; const options=`<option value="">كل التصنيفات</option>${categories.filter(c=>businessCategories.has(c[0])).map(c=>`<option value="${c[0]}">${esc(c[1])}</option>`).join('')}`;
 if(!setView(v,`<h1>استكشف النرجس</h1><form id="advanced" class="panel"><label class="field">بتدور على إيه؟<input name="q" type="search" maxlength="80" value="${esc(initial)}"></label><label class="field">نوع النتيجة<select name="type"><option value="businesses">المتاجر والخدمات</option><option value="catalog_items" ${initialType==='catalog_items'?'selected':''}>المنتجات والمنيو</option><option value="offers" ${initialType==='offers'?'selected':''}>العروض</option></select></label><label class="field">التصنيف<select name="cat">${options}</select></label><label class="field">نوع المنتج<select name="kind"><option value="">الكل</option><option value="product">منتج</option><option value="menu">منيو</option><option value="service">خدمة</option></select></label><label class="field">أقصى سعر (جنيه)<input name="maxPrice" type="number" min="0" step="0.01"></label><button class="btn">بحث</button></form><section id="results" aria-live="polite"></section>`))return;
 const form=document.querySelector('#advanced');let seq=0;const result=document.querySelector('#results');
 result.addEventListener('click',event=>{
  const link=event.target.closest('a[href]');if(!link||!result.contains(link)||!api.hasSession())return;
  const href=link.getAttribute('href')||'';
  const match=href.match(/^#store\/([0-9a-f-]{36})$/i)||href.match(/^#listing\/(product|offer)\/([0-9a-f-]{36})$/i);
  if(!match)return;
  const kind=href.startsWith('#store/')?'business':match[1]==='offer'?'offer':'catalog_item';
  const sourceId=href.startsWith('#store/')?match[1]:match[2];
  if(!validId(sourceId))return;
  const topics=personalInterestTopicsV1(new FormData(form).get('q'));
  if(!topics.length)return;
  Promise.resolve(api.rpc('record_personal_search_interest_v1',{p_topics:topics,p_source_kind:kind,p_source_id:sourceId})).catch(()=>{});
 });
 async function load(){const request=++seq;const d=Object.fromEntries(new FormData(form)),cursor=cursorStack[page]||null,previous=result.innerHTML;result.setAttribute('aria-busy','true');try{const rows=await api.rest(d.type,queryParams(d.type,{...d,area:region.value,cursor}));if(!current(v)||request!==seq)return;result.removeAttribute('aria-busy');result.innerHTML=(d.type==='businesses'?cardsBusinesses(rows):itemCards(rows,d.type))+`<div class="actions"><button class="btn secondary" id="prev" ${page===0?'disabled':''}>السابق</button><button class="btn secondary" id="next" ${rows.length<PAGE_SIZE?'disabled':''}>التالي</button></div>`;wireFavorites();wireStores();document.querySelector('#prev').onclick=()=>{if(page>0){page--;load()}};document.querySelector('#next').onclick=()=>{const last=rows[rows.length-1];if(rows.length>=PAGE_SIZE&&last?.created_at&&last?.id){cursorStack[page+1]={created_at:last.created_at,id:last.id};page++;load()}};}catch{if(current(v)&&request===seq){result.removeAttribute('aria-busy');result.innerHTML=previous?previous+`<p class="muted" role="status">تعذر تحديث النتائج. ما زالت النتائج السابقة ظاهرة.</p>`:'<p role="status">تعذر البحث. حاول مرة أخرى.</p>'}}}form.onsubmit=e=>{e.preventDefault();page=0;cursorStack=[null];load()};await load();}
async function storePage(v,id,manage=false,rawItems='0',rawOffers='0'){if(!validId(id))return setView(v,empty('المتجر غير موجود','ارجع إلى استكشف.'));const u=manage?await api.user():null;if(manage&&!u){if(current(v))location.hash='account';return}const p={select:businessFields,id:'eq.'+id};if(manage)p.owner_id='eq.'+u.id;else {p.status='eq.approved';p.paused='eq.false';}const [b]=await api.rest('businesses',p);if(!b){setView(v,empty('المتجر غير متاح','قد يكون قيد المراجعة.'));return}const page=x=>{const n=Number(x);return Number.isSafeInteger(n)&&n>=0&&n<=10000?n:0;},ip=page(rawItems),op=page(rawOffers),base=(manage?'manage/':'store/')+id;const params=type=>({... (manage?{select:type==='offers'?offerFields:catalogFields,order:'created_at.desc,id.desc'}:queryParams(type)),business_id:'eq.'+id,limit:'25',offset:String((type==='offers'?op:ip)*24)});const links=(which,n,more)=>`<div class="actions">${n?`<a class="btn secondary" href="#${base}/${which==='items'?n-1:ip}/${which==='offers'?n-1:op}">السابق</a>`:''}${more?`<a class="btn secondary" href="#${base}/${which==='items'?n+1:ip}/${which==='offers'?n+1:op}">التالي</a>`:''}</div>`;const [items,offers]=await Promise.all(['catalog_items','offers'].map(t=>api.rest(t,params(t))));if(!setView(v,`<a class="back" href="${manage?'#mine':'#discover'}">‹ رجوع</a><h1>${esc(b.name)}</h1>${cardsBusinesses([b],{mine:manage})}${manage&&b.status==='approved'?`<div class="actions"><a class="btn" href="#item/catalog_items/${id}">أضف منتج أو منيو</a><a class="btn" href="#item/offers/${id}">أضف عرض</a></div>`:''}${typeof storeTools12==='function'?storeTools12(b,manage):''}<h2>المنتجات والمنيو والخدمات</h2>${itemCards(items.slice(0,24),'catalog_items',{manage})}${links('items',ip,items.length>24)}<h2>العروض</h2>${itemCards(offers.slice(0,24),'offers',{manage})}${links('offers',op,offers.length>24)}`))return;wireFavorites();if(typeof loadAvailability12==='function')loadAvailability12(v,id,manage);}
async function itemForm(v,type,bid,id){if(!['catalog_items','offers'].includes(type)||!validId(bid)||(id&&!validId(id)))return fail(v);const u=await api.user();if(!u){if(current(v))location.hash='account';return}const [b]=await api.rest('businesses',{select:'id,status',id:'eq.'+bid,owner_id:'eq.'+u.id});if(!b||b.status!=='approved'){setView(v,empty('المتجر غير معتمد','اعتماد النشاط مطلوب أولًا.'));return}const offer=type==='offers',fields=offer?offerFields:catalogFields;let x={};if(id){[x]=await api.rest(type,{select:fields,id:'eq.'+id,business_id:'eq.'+bid});if(!x||x.status==='suspended'){setView(v,empty('العنصر غير متاح','راجع الإدارة.'));return}}const dt=s=>{const d=new Date(s);return Number.isNaN(+d)?'':new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};if(!setView(v,`<a class="back" href="#manage/${bid}">‹ المتجر</a><h1>${offer?'عرض':'منتج أو خدمة'}</h1><form id="item-form" class="panel"><label class="field">الاسم<input name="${offer?'title':'name'}" required minlength="2" maxlength="100" value="${esc(x.title||x.name||'')}"></label>${offer?'':`<label class="field">النوع<select name="kind">${Object.entries(kinds).map(([k,n])=>`<option value="${k}" ${x.kind===k?'selected':''}>${n}</option>`).join('')}</select></label>`}<label class="field">الوصف<textarea name="description" maxlength="500" ${offer?'required minlength="5"':''}>${esc(x.description||'')}</textarea></label><label class="field">السعر بالجنيه<input name="price" type="number" min="0" max="9999999999" step="0.01" ${offer?'required':''} value="${esc(x.price??'')}"></label>${offer?`<label class="field">السعر السابق (اختياري)<input name="old_price" type="number" min="0" step="0.01" value="${esc(x.old_price??'')}"></label><label class="field">بداية العرض<input type="datetime-local" name="starts_at" required value="${dt(x.starts_at||Date.now())}"></label><label class="field">نهاية العرض<input type="datetime-local" name="ends_at" required value="${dt(x.ends_at||Date.now()+86400000)}"></label>`:`<label class="consent"><input name="available" type="checkbox" ${x.available!==false?'checked':''}> متاح</label>`}<button class="btn">حفظ ونشر</button><p id="item-status" role="status"></p></form>`))return;document.querySelector('#item-form').onsubmit=async e=>{e.preventDefault();const f=e.target,d=Object.fromEntries(new FormData(f)),btn=f.querySelector('button');d.price=d.price===''?null:Number(d.price);if(offer){d.old_price=d.old_price===''?null:Number(d.old_price);if(d.old_price!==null&&d.old_price<=d.price){status('item-status','السعر السابق لازم يكون أعلى من سعر العرض.');return}if(new Date(d.ends_at)<=new Date(d.starts_at)){status('item-status','نهاية العرض لازم تكون بعد البداية.');return}d.starts_at=new Date(d.starts_at).toISOString();d.ends_at=new Date(d.ends_at).toISOString()}else d.available=f.available.checked;btn.disabled=true;try{const rows=await api.rest(type,id?{id:'eq.'+id,business_id:'eq.'+bid}:{},{method:id?'PATCH':'POST',body:id?{...d,status:'pending'}:{...d,business_id:bid},prefer:'return=representation'});if(!rows?.length)throw Error('not saved');location.hash='manage/'+bid}catch{status('item-status','تعذر الحفظ. راجع البيانات.');btn.disabled=false}};}
async function reviewItems(v){const u=await api.user();if(!u||!(await api.rest('admin_members',{select:'user_id',user_id:'eq.'+u.id})).length){setView(v,empty('غير مصرح','الإدارة فقط.'));return}const [c,o]=await Promise.all([api.rest('catalog_items',{select:catalogFields,order:'created_at.asc',status:'eq.pending',limit:'100'}),api.rest('offers',{select:offerFields,order:'created_at.asc',status:'eq.pending',limit:'100'})]);if(!setView(v,`<h1>مراجعة المحتوى</h1><a href="#admin">مراجعة الأنشطة</a><h2>المنتجات والمنيو</h2>${itemCards(c,'catalog_items',{review:true})}<h2>العروض</h2>${itemCards(o,'offers',{review:true})}`))return;document.querySelectorAll('[data-item-review]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const r=await api.rest(b.dataset.table,{id:'eq.'+b.dataset.itemReview},{method:'PATCH',body:{status:b.dataset.state},prefer:'return=representation'});if(!r.length)throw Error();route()}catch{b.disabled=false;b.textContent='تعذر التحديث'}})}
const route02=route;
route=function(){const [page,p='',bid='',id='']=(location.hash.slice(1)||'home').split('/');if(['discover','search','store','manage','item','review-items'].includes(page)||(page==='category'&&p==='offers')){const v=++viewVersion;main.innerHTML='<p>جاري التحميل…</p>';let q='';try{q=decodeURIComponent(p)}catch{};const job=page==='store'?storePage(v,p,false,bid,id):page==='manage'?storePage(v,p,true,bid,id):page==='item'?itemForm(v,p,bid,id):page==='review-items'?reviewItems(v):discover(v,page==='search'?q:'',page==='category'?'offers':'businesses');job.catch(()=>fail(v));return}route02();if(page==='home'||page==='explore'){main.insertAdjacentHTML('beforeend','<a class="btn" href="#discover">بحث متقدم في المتاجر والمنتجات والعروض</a>')}if(page==='admin'){const v=viewVersion;const observer=new MutationObserver(()=>{if(!current(v)){observer.disconnect();return}if(main.querySelector('h1')?.textContent==='مراجعة الأنشطة'){observer.disconnect();main.insertAdjacentHTML('afterbegin','<a class="btn" href="#review-items">مراجعة المنتجات والعروض</a>')}});observer.observe(main,{childList:true});}if(page==='mine'||page==='category'||page==='favorites'){const v=viewVersion;const observer=new MutationObserver(()=>{if(!current(v)){observer.disconnect();return}if(main.querySelector('article.business')){observer.disconnect();wireStores()}});observer.observe(main,{childList:true,subtree:true})}};

