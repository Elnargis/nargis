'use strict';
const categories=[['shops','المحلات','🛒','سوبر ماركت صيدلية ملابس مخبز مطاعم'],['food','أكل بيتي','🍲','طعام منيو وجبات حلويات مطبخ'],['offers','العروض','🏷️','خصومات توفير سعر'],['services','الصنايعية','🛠️','سباك كهربائي نجار تكييف صيانة'],['homebiz','مشروعات منزلية','🧶','هاند ميد منتجات من البيت'],['requests','مين عنده؟','🔎','طلب منتج خدمة متاح'],['delivery','التوصيل','🛵','مندوب دليفري'],['used','بيع وشراء المستعمل','🪑','بيع شراء مستعمل'],['news','أخبار المنطقة','📣','مياه كهرباء طريق'],['lost','المفقودات','🔑','مفتاح محفظة حيوان'],['jobs','الوظائف','💼','عمل توظيف'],['property','العقارات','🏠','شقة محل إيجار بيع'],['health','الأطباء','🩺','عيادة طبيب'],['education','التعليم','📚','حضانة مدرس سنتر'],['games','الألعاب','🎮','ألعاب أطفال فيديو ترفيه'],['car_services','خدمات السيارات','🚗','صيانة ميكانيكا قطع غيار سيارات'],['community','مبادرات الجيران','🤝','خير استعارة']];
const main=document.querySelector('#main'), region=document.querySelector('#region');
const storage={get(k,f){try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}};
const savedRegion=storage.get('nargis-region','all');region.value=['all','n1','n2'].includes(savedRegion)?savedRegion:'all';
const regionName=()=>region.options[region.selectedIndex].textContent;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize=s=>s.trim().toLowerCase().replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/[\u064b-\u065f]/g,'');
const categoryGlyphs={shops:'<path d="M3 9 6 3h12l3 6v3a3 3 0 0 1-4.5 2.6 3 3 0 0 1-4.5 0 3 3 0 0 1-4.5 0A3 3 0 0 1 3 12zM5 15v6h14v-6M10 21v-6h4v6"/>',food:'<path d="M4 12h16a8 8 0 0 1-16 0ZM3 12h18M8 7c-2-2 2-3 0-5m5 5c-2-2 2-3 0-5m5 5c-2-2 2-3 0-5"/>',offers:'<path d="M20 13 11 4H4v7l9 9a2 2 0 0 0 3 0l4-4a2 2 0 0 0 0-3z"/><circle cx="8.5" cy="8.5" r="1"/>',services:'<path d="M14 6a5 5 0 0 0-6 6l-5 5 4 4 5-5a5 5 0 0 0 6-6l-3 3-4-4z"/>',homebiz:'<path d="M12 3v18M5 7c4-1 6 1 7 5-4 1-7-1-7-5Zm14 0c-4-1-6 1-7 5 4 1 7-1 7-5ZM5 16c4-1 6 1 7 5-4 1-7-1-7-5Zm14 0c-4-1-6 1-7 5 4 1 7-1 7-5Z"/>',requests:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M8 10h5m-2.5-2.5v5"/>',delivery:'<path d="M3 7h11v10H3zM14 10h4l3 4v3h-7z"/><circle cx="7" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>',used:'<path d="M5 7h14l2 5H3zM5 12v8h14v-8M9 20v-5h6v5"/><path d="M8 4a4 4 0 0 1 7 0"/>',news:'<path d="M4 3h16v18H4zM8 7h8m-8 4h8m-8 4h5"/>',lost:'<path d="M5 7h14v14H5zM9 7V5a3 3 0 0 1 6 0v2"/><path d="M12 11v6m0 2h.01"/>',jobs:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18m-11 0v2h4v-2"/>',property:'<path d="m3 11 9-8 9 8v10H3zM9 21v-6h6v6"/>',health:'<path d="M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11Z"/><path d="M8 12h8m-4-4v8"/>',education:'<path d="m2 9 10-5 10 5-10 5zM6 11v6c4 3 8 3 12 0v-6M22 9v7"/>',community:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm8-7a4 4 0 0 1 0 8m2 4a4 4 0 0 1 3 4v1"/>'};
const tileIcon=id=>`<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${categoryGlyphs[id]||categoryGlyphs.shops}</svg>`;
const tiles=list=>`<div class="cards">${list.map(([id,name])=>`<a class="tile" href="#category/${id}"><span class="symbol" aria-hidden="true">${tileIcon(id)}</span><b>${name}</b></a>`).join('')}</div>`;
const searchBox=(q='')=>`<form class="search" id="search-form" role="search"><input name="q" type="search" aria-label="ابحث عن قسم" placeholder="بتدور على إيه النهارده؟" value="${esc(q)}"><button class="btn" type="submit">بحث</button></form>`;
const empty=(title,body,icon='⌕')=>`<div class="panel empty"><span class="big" aria-hidden="true">${icon}</span><strong>${title}</strong><p>${body}</p></div>`;
const heading=(t)=>`<a class="back" href="#explore">‹ استكشف الأقسام</a><h1>${t}</h1>`;
function route(){const raw=location.hash.slice(1)||'home';const [page,param='']=raw.split('/');let nav=page==='category'||page==='search'?'explore':page;document.querySelectorAll('#nav a').forEach(a=>{if(a.hash==='#'+nav)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
if(page==='home'){main.innerHTML=`<section class="hero"><div><div class="eyebrow">أهلًا بجيران النرجس</div><h1>كل اللي محتاجه<br>حواليك.</h1><p>اكتشف المحلات والخدمات والمشروعات من البيت.</p><a class="btn yellow" href="#explore">استكشف منطقتك</a></div><img class="hero-art" src="icon.svg" alt="" aria-hidden="true"></section>${searchBox()}<div class="section-head"><h2>بتدور على إيه؟</h2><a href="#explore">كل الأقسام ‹</a></div>${tiles(categories.slice(0,9))}<div class="section-head"><h2>حاجات تهمك كل يوم</h2></div><div class="feature-grid"><a class="feature" href="#category/food"><span class="tag">أكل من البيت</span><strong>هناكل إيه النهارده؟</strong><p>اكتشف الأكل البيتي ووجبات اليوم.</p></a><a class="feature" href="#category/requests"><span class="tag">اسأل جيرانك</span><strong>مين عنده؟</strong><p>اطلب المنتج أو الخدمة اللي بتدور عليها.</p></a><a class="feature" href="#category/offers"><span class="tag">وفر أكتر</span><strong>عروض النرجس</strong><p>العروض المحلية في مكان واحد.</p></a><a class="feature" href="#publish"><span class="tag">لأصحاب الأنشطة</span><strong>عندك مشروع؟</strong><p>اعرض نشاطك لجيرانك.</p></a></div>`}
else if(page==='explore'){main.innerHTML=`<h1>استكشف النرجس</h1>${searchBox()}<p class="muted">${esc(regionName())} · اختر القسم المناسب</p>${tiles(categories)}`}
else if(page==='search'){let q='';try{q=decodeURIComponent(param)}catch{};const n=normalize(q);const list=categories.filter(c=>normalize(c[1]+' '+c[3]).includes(n));main.innerHTML=`<h1>نتائج البحث</h1>${searchBox(q)}<p class="muted">الأقسام المطابقة للبحث.</p><div class="section-head"><h2>${list.length} أقسام مطابقة</h2></div>${list.length?tiles(list):empty('مفيش قسم مطابق','جرّب كلمة مختلفة أو استكشف كل الأقسام.')}`}
else if(page==='category'){const c=categories.find(x=>x[0]===param);main.innerHTML=c?`${heading(esc(c[1]))}<p class="muted">${esc(regionName())}</p>${empty('جاري تحميل القسم','إذا استمر التحميل، حدّث الصفحة.',c[2])}<a class="btn secondary" href="#publish/${c[0]}">أضف إعلانك</a>`:empty('القسم غير موجود','ارجع إلى استكشف.')}
else if(page==='publish'){main.innerHTML='<h1>انشر في النرجس</h1>'+empty('تعذر فتح نموذج النشر','حدّث الصفحة وحاول مرة أخرى.');}
else if(page==='favorites'){main.innerHTML='<h1>المفضلة</h1>'+empty('جاري تحميل المفضلة','إذا استمر التحميل، حدّث الصفحة.','♡');}
else if(page==='account'){main.innerHTML='<h1>حسابي</h1>'+empty('جاري تحميل الحساب','إذا استمر التحميل، حدّث الصفحة.');}
else{main.innerHTML=empty('الصفحة غير موجودة','ارجع إلى الرئيسية.')+'<a class="btn" href="#home">الرئيسية</a>'}
const form=document.querySelector('#search-form');if(form)form.addEventListener('submit',e=>{e.preventDefault();const q=new FormData(form).get('q').trim();location.hash=q?'search/'+encodeURIComponent(q):'explore'});}
region.addEventListener('change',()=>{storage.set('nargis-region',region.value);route()});window.addEventListener('hashchange',()=>{route();window.scrollTo(0,0);main.focus()});
if(!window.nargisDevRuntime&&'serviceWorker' in navigator && location.protocol!=='file:'){
 const workers=navigator.serviceWorker,hadController=!!workers.controller;
 let prompted=false;
 workers.addEventListener('controllerchange',()=>{
  if(!hadController||prompted)return;prompted=true;
  const banner=document.createElement('aside');banner.className='app-update-banner';banner.setAttribute('role','status');
  const text=document.createElement('span');text.textContent='نسخة أحدث جاهزة. احفظ أي بيانات قبل التحديث.';
  const button=document.createElement('button');button.type='button';button.textContent='تحديث الآن';button.onclick=()=>location.reload();
  banner.append(text,button);document.body.append(banner);
 });
 workers.register('sw.js',{updateViaCache:'none'}).then(reg=>{
  const observeInstall=worker=>{
   if(!worker)return;
   worker.addEventListener('statechange',()=>{
    if(worker.state==='redundant')window.nargisRecordStartupDiagnostic?.('service-worker-install-failed');
   });
  };
  observeInstall(reg.installing);
  reg.addEventListener('updatefound',()=>observeInstall(reg.installing));
  reg.update().catch(error=>window.nargisRecordStartupDiagnostic?.('service-worker-update-failed',{message:String(error?.message||error).slice(0,180)}));
 }).catch(error=>window.nargisRecordStartupDiagnostic?.('service-worker-registration-failed',{message:String(error?.message||error).slice(0,180)}));
}
