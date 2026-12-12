import React from 'react';
import {PLACEMENTS,rankAds} from './ads-engine-v1.js';
import {CampaignCreative} from './smart-ads-ui.jsx';
export const placements={
 A01:['أعلى الرئيسية','بعد البحث وقبل بانر النرجس'],A02:['بعد الأقسام','بين الأقسام والمحلات'],A03:['قبل مجتمع النرجس','بعد المحلات وقبل المجتمع'],
 A04:['أعلى نتائج البحث','بعد البحث والفلاتر'],A05:['وسط نتائج البحث','بعد 3 نتائج طبيعية'],A06:['صفحة العروض','قبل العروض المنشورة'],
 A07:['داخل الأقسام','أعلى نتائج القسم'],A08:['تفاصيل النشاط أو المنتج','بعد المحتوى الأساسي وقبل التقييمات أو نهاية التفاصيل'],
 A09:['مجتمع النرجس','بعد أول 3 منشورات مناسبة'],A10:['مين عنده؟','بعد أول طلب مناسب']
};
function previewContext(placement,query,row){
 const p=PLACEMENTS.find(x=>x.id===placement);
 const candidate={...row,id:row.id||'preview',business_id:row.business_id||(['business','product','offer'].includes(row.target_kind)?'preview-advertiser':null),enabled:true,approval_status:'approved',payment_status:'confirmed',starts_at:new Date(Date.now()-60000).toISOString(),ends_at:new Date(Date.now()+60000).toISOString()};
 return rankAds([candidate],placement,{page:p.page,query,category:query,area:'all',businessId:p.page==='detail'?'preview-other-business':undefined})[0];
}
export function PlacementPreview({placement,row,source,type,target,query,setQuery}){
 const related=previewContext(placement,query,row),contextual=['A04','A05','A07','A08','A09','A10'].includes(placement);
 const organic=(name,n=1)=><div className="studio-preview-organic" aria-hidden="true">{Array.from({length:n},(_,i)=><div key={i}><span/><b>{name}</b><i/></div>)}</div>;
 const categories=<div className="studio-preview-categories" aria-hidden="true">{['مطاعم','ماركت','صيدليات','خدمات'].map(x=><span key={x}>{x}</span>)}</div>;
 const banner=<div className="ad-preview-next"><img src="assets/hd/commerce-v4-market.svg" alt=""/><span>بانر النرجس الرئيسي</span></div>;
 const ad=<div className="studio-preview-ad"><small>إعلان ممول · {placement}</small><div className="home-ad-frame"><CampaignCreative title={row.title||'عنوان الإعلان'} source={source} type={type} preview/></div></div>;
 const search=<div className="ad-preview-search">{query||'بتدور على محل أو خدمة؟'} <span aria-hidden="true">⌕</span></div>;
 return <section className="ad-placement studio-placement-preview" aria-label="معاينة الحملة">
  <div className="ad-placement-heading"><div><h3>معاينة {placements[placement][0]}</h3><p>{placements[placement][1]}</p></div><span className="ad-preview-chip">معاينة فقط</span></div>
  {contextual&&<label className="field">جرّب كلمة البحث أو سياق الصفحة<input aria-label="جرّب كلمة البحث أو سياق الصفحة" value={query} maxLength={80} placeholder="مثلاً: تكييف" onChange={e=>setQuery(e.target.value)}/><small className="studio-relation">{!query.trim()?'اكتب كلمة لتجربة الاستهداف':related?'مؤهل للعرض: '+({direct:'ارتباط مباشر',complement:'احتياج مكمل',category:'نفس المجال'}[related.relation]||'مرتبط'):'لن يظهر الإعلان لهذا السياق'}</small></label>}
  <div className="ad-preview-mobile" dir="rtl">
   <div className="ad-preview-top"><img src="assets/visual-lock/resident-logo.webp" alt="النرجس"/><span>النرجس 1 و 2</span></div>
   {placement==='A01'?<>{search}{ad}{banner}</>:placement==='A02'?<>{search}{banner}{categories}{ad}{organic('محلات قريبة منك',2)}</>:placement==='A03'?<>{organic('محلات قريبة منك',2)}{ad}{organic('مجتمع النرجس')}</>:placement==='A04'?<>{search}{organic('الفلاتر')}{ad}{organic('نتائج البحث',2)}</>:placement==='A05'?<>{search}{organic('نتائج البحث',3)}{ad}{organic('باقي النتائج')}</>:placement==='A06'?<><b>العروض</b>{search}{ad}{organic('العروض المنشورة',2)}</>:placement==='A07'?<><b>نتائج القسم</b>{search}{categories}{ad}{organic('أنشطة القسم',2)}</>:placement==='A08'?<>{organic('تفاصيل النشاط أو المنتج',2)}{ad}{organic('نهاية التفاصيل والتقييمات')}</>:placement==='A09'?<><b>مجتمع النرجس</b>{organic('منشورات المجتمع',3)}{ad}{organic('باقي المنشورات')}</>:<><b>مين عنده؟</b>{organic('طلب من السكان')}{ad}{organic('طلبات أخرى')}</>}
  </div>
  <div className="ad-preview-target"><small>الوجهة عند الضغط</small><strong>{target||'لم يتم تحديد الوجهة'}</strong><span>محاكاة لموضع الإعلان بنفس إطار العرض، لا تفتح التطبيق الآخر ولا تنشر الحملة.</span></div>
 </section>
}
