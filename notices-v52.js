'use strict';
// Relevant in-app alerts; no new database privileges or background services.
function noticeWordsV52(value){
 const ignored=new Set(['عايز','عاوز','محتاج','محتاجه','مطلوب','طلب','عند','عنده','حد','مين','فين','ممكن','من','في','علي','عن','الي','هل','مع','نوع','منتج','خدمه','جديد','جديده']);
 return [...new Set(String(value||'').normalize('NFKC').replace(/[\u0640\u064b-\u065f\u0670]/g,'').toLowerCase().replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).map(w=>w.startsWith('ال')&&w.length>4?w.slice(2):w).filter(w=>w.length>=3&&!ignored.has(w)&&!/^\p{N}+$/u.test(w)))];
}
function noticeMatchesV52(post,products){
 const tokens=new Set(noticeWordsV52(post.title+' '+post.description));
 return products.find(p=>{const words=noticeWordsV52(p.name);return words.length>0&&words.every(w=>tokens.has(w))});
}
function relevantSeenV52(uid,role){
 try{const value=JSON.parse(localStorage.getItem('nargis-relevant-seen-v52:'+role+':'+uid)||'[]');return new Set(Array.isArray(value)?value.filter(x=>typeof x==='string').slice(-200):[])}catch{return new Set()}
}
window.nargisMarkRelevantV52=function(uid,role,key){
 if(!validId(uid)||!['resident','business'].includes(role)||! /^(?:(?:request|offer|urgent|personal-interest):[0-9a-f-]{36}|rating:[0-9a-f-]{36}:\d{13})$/i.test(key))return false;
 try{const seen=relevantSeenV52(uid,role);seen.add(key);localStorage.setItem('nargis-relevant-seen-v52:'+role+':'+uid,JSON.stringify([...seen].slice(-200)));window.dispatchEvent(new Event('nargis-notices-changed'));return true}catch{return false}
};
let relevantCacheV52=null, relevantEpochV52=0;
const relevantInFlightV53=new Map();
window.addEventListener('nargis-auth-changed',()=>{relevantCacheV52=null;relevantEpochV52++});
window.addEventListener('nargis-action-success',()=>{relevantCacheV52=null;relevantEpochV52++});
async function relevantFeedV53(user,force=false,entry=null){
 if(!api.hasSession()||!validId(user?.id))return [];
 const role=document.body.dataset.appRole,uid=user.id,epoch=relevantEpochV52;
 if(!['resident','business'].includes(role))return [];
 const key=role+':'+uid,now=new Date(),since=new Date(+now-48*3600000).toISOString();
 const decorate=rows=>{const read=relevantSeenV52(uid,role);return rows.map(x=>({...x,seen:read.has(x.key)}))};
 if(!force&&relevantCacheV52?.key===key&&+now-relevantCacheV52.at<120000)return decorate(relevantCacheV52.rows);
 let cards=[];
 const postQuery={select:'id,kind,area_id,title,description,created_at,expires_at',status:'eq.approved',closed:'eq.false',expires_at:'gt.'+now.toISOString(),created_at:'gte.'+since,order:'created_at.desc,id.asc',limit:'40'};
 if(role==='resident'){
  const [favorites,profiles]=await Promise.all([
   api.rest('favorites',{select:'business_id,created_at',user_id:'eq.'+uid,order:'created_at.desc',limit:'30'}),
   api.rest('profiles',{select:'area_id',id:'eq.'+uid,limit:'1'})
  ]);
  const ids=favorites.map(x=>x.business_id).filter(validId),area=profiles[0]?.area_id;
  const personalSince=new Date(+now-30*86400000).toISOString();
  const [offers,urgent,personalNotices]=await Promise.all([
   ids.length?api.rest('offers',{...queryParams('offers'),business_id:'in.('+ids.join(',')+')',created_at:'gte.'+since,limit:'12'}):[],
   ['n1','n2'].includes(area)?api.rest('community_posts',{...postQuery,area_id:'eq.'+area,kind:'eq.urgent_service',author_id:'neq.'+uid,limit:'12'}):[],
   api.rest('personal_interest_notifications_v1',{select:'id,title,body,destination,created_at',recipient_id:'eq.'+uid,app_role:'eq.resident',created_at:'gte.'+personalSince,order:'created_at.desc,id.asc',limit:'12'})
  ]);
  const personalCards=personalNotices.filter(x=>validId(x.id)&&/^#(?:store\/[0-9a-f-]{36}|listing\/offer\/[0-9a-f-]{36})$/i.test(x.destination||'')).map(x=>({key:'personal-interest:'+x.id,label:x.title,detail:x.body,href:x.destination,at:x.created_at}));
  cards=[...personalCards,
   ...offers.filter(x=>validId(x.id)&&ids.includes(x.business_id)&&Date.parse(x.created_at)>=Date.parse(favorites.find(f=>f.business_id===x.business_id)?.created_at)).map(x=>({key:'offer:'+x.id,label:'عرض جديد من محلاتك المفضلة: '+x.title,detail:x.businesses?.name||'',href:'#listing/offer/'+x.id,at:x.created_at})),
   ...urgent.filter(x=>validId(x.id)&&x.area_id===area&&x.kind==='urgent_service').map(x=>({key:'urgent:'+x.id,label:'طلب خدمة عاجلة في منطقتك: '+x.title,detail:'منشور حديث من الجيران',href:'#post/'+x.id,at:x.created_at}))];
 }else{
  const shops=await api.rest('businesses',{select:'id,name,area_id',owner_id:'eq.'+uid,status:'eq.approved',paused:'eq.false',order:'created_at.desc,id.asc',limit:'12'});
  const ids=shops.map(x=>x.id).filter(validId),areas=[...new Set(shops.map(x=>x.area_id).filter(x=>['n1','n2'].includes(x)))];
  const ratingPromise=Promise.all(ids.slice(0,3).map(async id=>{try{const rows=await api.rpc('business_rating_feedback',{p_business_id:id,p_offset:0});return (Array.isArray(rows)?rows:[]).filter(x=>x.business_id===id&&Date.parse(x.updated_at)>=+now-48*3600000&&Date.parse(x.updated_at)<=+now).sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at))[0]||null}catch{return null}}));
  if(ids.length&&areas.length){
   const [products,posts]=await Promise.all([
    api.rest('catalog_items',{select:'id,business_id,name',business_id:'in.('+ids.join(',')+')',status:'eq.approved',available:'eq.true',order:'created_at.desc,id.asc',limit:'120'}),
    api.rest('community_posts',{...postQuery,area_id:'in.('+areas.join(',')+')',kind:'in.(request,urgent_service)',author_id:'neq.'+uid})
   ]);
   const postIds=posts.map(x=>x.id).filter(validId);
   const replies=postIds.length?await api.rest('request_replies',{select:'post_id,business_id',post_id:'in.('+postIds.join(',')+')',business_id:'in.('+ids.join(',')+')',limit:'480'}):[];
   // Index once per refresh rather than repeatedly scanning shops and replies for every product.
   const areaByShop=new Map(shops.map(b=>[b.id,b.area_id]));
   const answered=new Set(replies.map(r=>r.post_id+':'+r.business_id));
   const productsByArea=new Map();
   for(const p of products){const area=areaByShop.get(p.business_id);if(!area)continue;const words=noticeWordsV52(p.name);if(!words.length)continue;const list=productsByArea.get(area)||[];list.push({p,words});productsByArea.set(area,list);}
   for(const post of posts){
    if(!validId(post.id)||!areas.includes(post.area_id)||!['request','urgent_service'].includes(post.kind))continue;
    const tokens=new Set(noticeWordsV52(post.title+' '+post.description));
    const match=(productsByArea.get(post.area_id)||[]).find(({p,words})=>!answered.has(post.id+':'+p.business_id)&&words.every(w=>tokens.has(w)))?.p;
    if(match)cards.push({key:'request:'+post.id,label:'طلب مناسب لنشاطك: '+post.title,detail:'قد تستطيع توفير: '+match.name,href:'#post/'+post.id,at:post.created_at});
   }
  }
  for(const row of (await ratingPromise).filter(Boolean)){const shop=shops.find(x=>x.id===row.business_id);if(shop)cards.push({key:'rating:'+shop.id+':'+Date.parse(row.updated_at),label:'تحديث تقييمات نشاطك: '+shop.name,detail:'راجع أحدث تقييمات العملاء لتحسين الخدمة.',href:'#rating-feedback/'+shop.id,at:row.updated_at});}
 }
 if(epoch!==relevantEpochV52||!api.hasSession())return [];
 cards=cards.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,12);
 if(!entry||relevantInFlightV53.get(entry.key)===entry)relevantCacheV52={key,at:+now,rows:cards};
 return decorate(cards);
}

window.nargisRelevantV52=async function(user,force=false){
 if(!api.hasSession()||!validId(user?.id))return [];
 const role=document.body.dataset.appRole;
 if(!['resident','business'].includes(role))return [];
 const epoch=relevantEpochV52,key=role+':'+user.id+':'+epoch;
 const pending=relevantInFlightV53.get(key);
 if(pending&&(!force||pending.force)){
  const rows=await pending.promise;
  const seen=relevantSeenV52(user.id,role);
  return epoch===relevantEpochV52&&api.hasSession()?rows.map(x=>({...x,seen:seen.has(x.key)})):[];
 }
 const entry={key,force,promise:null};
 relevantInFlightV53.set(key,entry);
 if(pending)pending.supersededBy=entry;
 entry.promise=(async()=>{
  try{const rows=await relevantFeedV53(user,force,entry);return entry.supersededBy?await entry.supersededBy.promise:rows}
  catch(error){if(entry.supersededBy)return await entry.supersededBy.promise;throw error}
 })();
 try{return await entry.promise}
 finally{if(relevantInFlightV53.get(key)===entry)relevantInFlightV53.delete(key)}
};
