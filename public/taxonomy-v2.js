'use strict';
(function(root){
  const sections=[
    {id:'food',name:'مطاعم وأكل',icon:'coffee',emoji:'🍽️',keywords:'مطاعم كافيهات عصائر حلويات مخبوزات وجبات منزلية'},
    {id:'grocery',name:'سوبر ماركت وأغذية',icon:'basket',emoji:'🥬',keywords:'سوبر ماركت أسماك دواجن ألبان عطارة جزارة خضار وفاكهة'},
    {id:'health',name:'صحة',icon:'store',emoji:'🩺',keywords:'عيادات صيدليات تحاليل علاج طبيعي بيطري'},
    {id:'beauty',name:'تجميل',icon:'store',emoji:'💄',keywords:'كوافير مراكز تجميل مستحضرات عناية'},
    {id:'services',name:'صنايعية',icon:'tools',emoji:'🛠️',keywords:'كهرباء نجارة ألوميتال تكييف أقفال تشطيبات صيانة أجهزة سباكة دهانات'},
    {id:'home_services',name:'خدمات منزلية وعامة',icon:'tools',emoji:'🧹',keywords:'تنظيف مغسلة مكافحة حشرات نقل عفش تصوير فوتوغرافي'},
    {id:'car_services',name:'سيارات',icon:'tools',emoji:'🚗',keywords:'صيانة ميكانيكا قطع غيار سيارات'},
    {id:'education',name:'تعليم',icon:'request',emoji:'📚',keywords:'حضانة مدرس لغات تحفيظ تخاطب تدريب'},
    {id:'games',name:'رياضة وترفيه',icon:'store',emoji:'🎮',keywords:'جيم أكاديميات أماكن ترفيه'},
    {id:'shops',name:'محلات',icon:'store',emoji:'🛍️',keywords:'أدوات منزلية أحذية شنط ألعاب زهور حيوانات ملابس'},
    {id:'delivery',name:'توصيل ونقل',icon:'basket',emoji:'🛵',keywords:'طلبات مشاوير نقل أغراض'},
    {id:'homebiz',name:'مشروعات منزلية وشغل يدوي',icon:'store',emoji:'🧵',keywords:'خياطة تطريز طباعة هدايا منتجات منزلية'}
  ].map(item=>Object.freeze(item));
  root.NARGIS_TAXONOMY=Object.freeze({sections:Object.freeze(sections)});
})(window);
