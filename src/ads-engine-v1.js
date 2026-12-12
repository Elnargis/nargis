// Contextual advertising policy. No personal profile, location tracking or search history.
export const PLACEMENTS=Object.freeze([
 ['A01','home','general'],['A02','home','general'],['A03','home','general'],
 ['A04','search','direct'],['A05','search','related'],['A06','offers','offers'],
 ['A07','category','related'],['A08','detail','complement'],['A09','community','related'],['A10','requests','related']
].map(([id,page,mode])=>Object.freeze({id,page,mode})));
export function normalizeArabic(value){
 return String(value??'').normalize('NFKC').toLowerCase().replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
}
// Stable semantic topic IDs, intentionally narrow. Admin targeting uses these IDs.
const aliases={
 pizza:['بيتزا','بيتسه','pizza'],restaurant:['مطعم','مطاعم','اكل','وجبات','restaurants','مطاعم وكافيهات','كافيه','كافيهات','dining','cafes'],dessert:['حلويات','تورت','عصير','عصائر'],market:['سوبر ماركت','ماركت','بقاله','market'],produce:['خضار','فاكهه'],
 ac:['تكييف','تكيف','تكييفات','مكيف','مكيفات','صيانة تكييف','تصليح تكييف','اصلاح تكييف','فني تكييف','شحن فريون','تكييف سبليت'],appliance:['اجهزه كهربائيه','اجهزه منزليه','ثلاجه','ثلاجات','غساله','غسالات','ديب فريزر'],electrician:['كهربائي','كهرباء'],plumbing:['سباك','سباكه','تصليح سباكه','تسريب مياه'],sanitary:['ادوات صحيه','مواسير'],
 fitness:['جيم','رياضه','gym','fitness','جيم ورياضه','جيم ولياقه بدنيه'],sportswear:['ملابس رياضيه','لبس رياضي'],nursery:['حضانه','حضانات','حضانات اطفال','nursery'],kidswear:['ملابس اطفال','لبس اطفال'],stationery:['مكتبه','ادوات مدرسيه'],
 furniture:['اثاث','عفش','موبيليا'],moving:['نقل عفش','نقل اثاث','شركه نقل عفش'],curtain:['ستاير','ستائر','تفصيل ستائر'],salonWomen:['كوافير حريمي','صالون تجميل','women salon'],salonMen:['كوافير رجالي','حلاق','men salon'],cosmetics:['مستحضرات تجميل','ميكب'],pharmacy:['صيدليه','صيدليات','pharmacy'],services:['خدمات منزليه','صنايعيه','services','خدمات ومهن']
};
export const TOPICS=Object.freeze(Object.keys(aliases));
const graph=Object.freeze({pizza:['dessert'],restaurant:['dessert','produce'],market:['produce'],ac:['appliance','electrician'],plumbing:['sanitary'],fitness:['sportswear'],nursery:['kidswear','stationery'],furniture:['moving','curtain'],salonWomen:['cosmetics'],salonMen:['cosmetics']});
const parents=Object.freeze({pizza:'restaurant',ac:'services',electrician:'services',plumbing:'services'});
const matchText=value=>normalizeArabic(value).split(' ').map(t=>t.startsWith('ال')&&t.length>=5?t.slice(2):t).join(' ');
const phrase=(text,term)=>(' '+text+' ').includes(' '+term+' ');
const validTopics=xs=>Array.isArray(xs)?[...new Set(xs.filter(x=>TOPICS.includes(x)))]:[];
const normalizedAliases=Object.entries(aliases).flatMap(([id,terms])=>terms.map(term=>[id,matchText(term)])).sort((a,b)=>b[1].length-a[1].length).map(([id,term])=>[id,term,new RegExp(' '+term+'(?= )','g')]);
export function inferTopics(query,category){
 const q=matchText(query);
 const found=new Set();
 // Consume longer phrases first, so 'نقل عفش' is not also interpreted as buying furniture.
 let remaining=q||matchText(category);
 for(const [topic,term,pattern] of normalizedAliases){
  if(phrase(remaining,term)){found.add(topic);remaining=(' '+remaining+' ').replace(pattern,' \u0000').trim().replace(/\s+/g,' ');}
 }
 if(found.size)return [...found];
 // Do not classify unknown nonempty queries as direct solely from a broad category.
 if(q)return [];
 const cat=matchText(category);
 return [...new Set(normalizedAliases.filter(([,term])=>term===cat).map(([topic])=>topic))];
}
export function contextRelation(campaign,context){
 const topics=validTopics(campaign.topics);
 const query=matchText(context.query);
 const inferred=validTopics(context.topics).length?validTopics(context.topics):inferTopics(query,context.category);
 const keywords=Array.isArray(campaign.keywords)?campaign.keywords.map(matchText).filter(x=>x.length>=3):[];
 if(inferred.some(t=>topics.includes(t))||(!inferred.length&&query&&keywords.some(k=>phrase(query,k))))return {kind:'direct',score:100};
 if(inferred.some(t=>(graph[t]||[]).some(n=>topics.includes(n))))return {kind:'complement',score:78};
 if(inferred.some(t=>topics.includes(parents[t])||topics.some(n=>parents[n]===t)))return {kind:'category',score:55};
 return {kind:'none',score:0};
}
function eligible(c,p,context,now){
 if(!c||typeof c.id!=='string'||!c.id||!Array.isArray(c.placements)||!c.placements.includes(p.id))return false;
 if(c.enabled!==true||c.approval_status!=='approved'||c.payment_status!=='confirmed')return false;
 const start=Date.parse(c.starts_at),end=Date.parse(c.ends_at);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>now||end<=now)return false;
 if(!Array.isArray(c.areas)||!c.areas.length||(!c.areas.includes('all')&&(!context.area||(context.area!=='all'&&!c.areas.includes(context.area)))))return false;
 if((context.excludeCampaignIds||[]).includes(c.id))return false;
 if(context.businessId&&c.business_id===context.businessId)return false;
 if(p.mode==='offers'&&c.target_kind!=='offer')return false;
 return true;
}
const clamp=x=>Number.isFinite(Number(x))?Math.max(0,Math.min(100,Number(x))):0;
export function rankAds(campaigns,placementId,context={},now=Date.now()){
 const p=PLACEMENTS.find(x=>x.id===placementId);
 if(!p||!Array.isArray(campaigns)||context.page!==p.page||context.emergency===true)return [];
 return campaigns.flatMap(c=>{
  if(!eligible(c,p,context,now))return [];
  let relation=contextRelation(c,context);
  if(p.mode==='general'||p.mode==='offers'&&!context.query?.trim()&&!inferTopics('',context.category).length)relation={kind:'general',score:100};
  if(p.mode==='offers'&&relation.kind==='none')return [];
  if(p.mode==='direct'&&relation.kind!=='direct')return [];
  if(p.mode==='related'&&relation.kind==='none')return [];
  if(p.mode==='complement'){
   // A detail-page advertisement must be complementary; no competitor/direct/category fallback.
   if(!context.businessId||!c.business_id||relation.kind!=='complement')return [];
  }
  const impressions=Math.max(0,Number(c.delivery_load?.[placementId]??c.impressions)||0)+Math.max(0,Number(c.session_impressions)||0)*10;
  const fairness=100/(1+impressions/100);
  const score=.6*relation.score+.15*clamp(c.priority)+.15*fairness+.1*clamp(c.quality);
  return [{campaign:c,relation:relation.kind,score}];
 }).sort((a,b)=>{
  // A04 requires direct matches; A05 prefers complementary inventory after A04.
  if(placementId==='A05'){const pref=x=>x.relation==='complement'?2:x.relation==='direct'?1:0;const d=pref(b)-pref(a);if(d)return d;}
  else {const d=({direct:3,complement:2,category:1,general:0}[b.relation]??0)-({direct:3,complement:2,category:1,general:0}[a.relation]??0);if(d)return d;}
  const diff=b.score-a.score;if(diff)return diff;
  if(context.rotationSeed){const hash=id=>{let h=2166136261;for(const char of String(context.rotationSeed)+id)h=Math.imul(h^char.charCodeAt(0),16777619);return h>>>0;};const d=hash(a.campaign.id)-hash(b.campaign.id);if(d)return d;}
  return a.campaign.id.localeCompare(b.campaign.id);
 });
}
export function selectAds(campaigns,placementIds,context={},now=Date.now()){
 const excluded=new Set(context.excludeCampaignIds||[]),out={};
 for(const id of [...new Set(placementIds)]){
  const match=rankAds(campaigns,id,{...context,excludeCampaignIds:[...excluded]},now)[0];
  if(match){out[id]=match;excluded.add(match.campaign.id);}
 }
 return out;
}

export function campaignHref(campaign){
 const value=String(campaign?.target_value??'');
 if(campaign?.target_kind==='external'){
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}
 }
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))return null;
 const prefix={business:'#store/',product:'#listing/product/',offer:'#listing/offer/',post:'#post/'}[campaign?.target_kind];
 return typeof prefix==='string'?prefix+value:null;
}
