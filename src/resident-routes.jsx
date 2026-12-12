import React from 'react';

export function createResidentRoutes(shared) {
  const {Icon,ApprovedBusinessPhoto,ContentSkeleton,ReferenceCategoryArt,catName,areaName,LazyRoute}=shared;
  const ResidentHome=React.lazy(()=>import('./resident-home-workspace.jsx').then(m=>({default:m.createResidentHome({Icon,ApprovedBusinessPhoto})})));
  const ResidentDirectory=React.lazy(()=>import('./resident-directory-workspace.jsx').then(m=>({default:m.createResidentDirectory({Icon,ApprovedBusinessPhoto,ContentSkeleton})})));
  const ResidentMaintenance=React.lazy(()=>import('./resident-maintenance.jsx').then(m=>({default:m.ResidentMaintenance})));
  const ListingDetail=React.lazy(()=>import('./smart-navigation.jsx').then(m=>({default:m.ListingDetail})));
  let offersPromise,storePromise;
  const loadOffers=()=>offersPromise ||= import('./resident-offers.jsx').then(m=>m.createResidentOffers({Icon,ContentSkeleton,ReferenceCategoryArt}));
  const loadStore=()=>storePromise ||= import('./resident-store-workspace.jsx').then(m=>m.createResidentStore({Icon,ReferenceCategoryArt,catName,areaName}));
  const ResidentOffers=React.lazy(()=>loadOffers().then(Component=>({default:Component})));
  const ResidentStore=React.lazy(()=>loadStore().then(Component=>({default:Component})));
  return function ResidentRoutes({routeHash,legacyReady,residentDiscoveryStylesReady,setInstallSlot}) {
    return <>
      <LazyRoute key="resident-home"><ResidentHome active={(routeHash||'#home')==='#home'} ready={legacyReady} installSlotRef={setInstallSlot}/></LazyRoute>
      {routeHash==='#directory-ui'&&!residentDiscoveryStylesReady&&<main className="smart-page" aria-busy="true"><section className="resident-empty" role="status">جاري تجهيز الاستكشاف…</section></main>}
      {routeHash==='#directory-ui'&&residentDiscoveryStylesReady&&<LazyRoute key={routeHash}><ResidentDirectory active ready={legacyReady}/></LazyRoute>}
      {routeHash==='#maintenance-ui'&&<LazyRoute key={routeHash}><ResidentMaintenance ready={legacyReady}/></LazyRoute>}
      {(routeHash==='#offers-ui'||routeHash==='#category/offers')&&<LazyRoute key={routeHash}><ResidentOffers active ready={legacyReady}/></LazyRoute>}
      {routeHash.startsWith('#listing/')&&<LazyRoute key={'listing:'+routeHash}><ListingDetail key={'listing:'+routeHash} ready={legacyReady} hash={routeHash}/></LazyRoute>}
      {routeHash.startsWith('#store/')&&<LazyRoute key={routeHash}><ResidentStore active ready={legacyReady} routeHash={routeHash}/></LazyRoute>}
    </>;
  };
}
