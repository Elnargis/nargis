import React from 'react';
import {createRoot} from 'react-dom/client';
import AdminSections from '../../src/admin-sections.jsx';
import '../../style.css';
import '../../src/styles.css';
import '../../src/role-experiences-v2.css';
import '../../src/visual-lock.css';
import '../../src/visual-lock-inner.css';

const names=[
 ['shops','المحلات والمتاجر','دليل المحلات والمطاعم والخدمات التجارية.'],
 ['real_estate','العقارات','دليل العقارات والوحدات المتاحة.'],
 ['games','الألعاب','متاجر الألعاب وأماكن الترفيه ومراكز الأنشطة.'],
 ['car_services','خدمات السيارات','الصيانة والميكانيكا وقطع الغيار وخدمات المركبات.'],
 ['services','الخدمات','مقدمو الخدمات المنزلية والشخصية.'],
 ['health','الصحة','الأطباء والعيادات والخدمات الصحية.'],
 ['education','التعليم','الحضانات ومراكز التعليم.'],
 ['offers','العروض','عروض الأنشطة والمتاجر.'],
 ['community','مجتمع النرجس','منشورات المجتمع والمجموعات.'],
 ['requests','الطلبات','طلبات السكان والخدمات العاجلة.'],
 ['lost_found','المفقودات','الأشياء المفقودة والمعثور عليها.'],
 ['events','الفعاليات','الفعاليات والأنشطة المحلية.'],
 ['jobs','الوظائف','فرص العمل المحلية.'],
 ['food','الأطعمة','المطاعم والمأكولات.'],
 ['beauty','الجمال والعناية','صالونات ومراكز العناية.'],
 ['sports','الرياضة','الأندية والأنشطة الرياضية.'],
 ['transport','النقل','خدمات النقل والتنقل.']
];
let sections=names.map(([id,name,description],index)=>({id,name,description,is_enabled:true,revision:1,sort_order:index}));
let audit=[];
const refresh=async()=>({state:'ready',sections:sections.map(x=>({...x})),audit:audit.map(x=>({...x}))});
window.nargisAdminSectionsFeed=refresh;
window.nargisSetSectionVisibility=async(id,enabled,revision)=>{
 const row=sections.find(x=>x.id===id);
 if(!row||row.revision!==revision)throw new Error('القسم اتغير. حدّث القائمة وحاول مرة أخرى.');
 const previous=row.is_enabled;
 row.is_enabled=enabled;row.revision+=1;
 audit.unshift({id:audit.length+1,section_id:id,actor_id:'admin-demo-12345678',previous_enabled:previous,new_enabled:enabled,created_at:new Date().toISOString()});
 return row;
};
createRoot(document.getElementById('root')).render(<div className="shell" style={{maxWidth:1000,paddingTop:24}}><AdminSections ready={true}/></div>);
