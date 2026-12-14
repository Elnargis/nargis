import React from 'react';
import './role-experiences-v2.css';
import {useRoleHomeFeed} from './role-home-feed.jsx';

export function createControlRoutes(shared) {
  const {applications,referenceArt,Icon,ContentSkeleton,LazyRoute}=shared;
const controlLinks=[
  ['#moderate/businesses/pending/0','الأنشطة','shop',['businesses']],
  ['#moderate/catalog_items/all/0','المنتجات والمنيو','package',['catalog_items']],
  ['#moderate/offers/all/0','العروض','tag',['offers']],
  ['#moderate/community_posts/all/0','المنشورات','message-square',['community_posts']],
  ['#moderate/request_replies/all/0','ردود مين عنده؟','messages-square',['request_replies']],
  ['#moderate/business_verifications/pending/0','طلبات التوثيق','shield-check',['business_verifications']],
  ['#moderate/reports/pending/0','البلاغات','flag',['reports']],
  ['#request-admin/moderation_appeals/pending/0','الاعتراضات','rotate-ccw',['moderation_appeals']],
  ['#request-admin/account_requests/pending/0','طلبات الحسابات','user-plus',['account_requests']],
  ['#photo-review/0/pending','صور الأنشطة والمنشورات','image',['entity_photos']],
];
  let homePromise;
  const loadHome=()=>homePromise ||= import('./control-home-workspace.jsx').then(m=>m.createControlHome({useRoleHomeFeed,applications,referenceArt,Icon,ContentSkeleton,controlLinks}));
  const ControlHome=React.lazy(()=>loadHome().then(Component=>({default:Component})));
  const AdminSections=React.lazy(()=>import('./admin-sections.jsx'));
  const AdminUnclassified=React.lazy(()=>import('./admin-unclassified-businesses.jsx'));
  const AdminAds=React.lazy(()=>import('./ads-admin.jsx').then(m=>({default:m.AdminAds})));
  const GrowthAdmin=React.lazy(()=>import('./growth-admin.jsx').then(m=>({default:m.GrowthAdmin})));
  const BroadcastAdmin=React.lazy(()=>import('./broadcast-admin.jsx').then(m=>({default:m.BroadcastAdmin})));
  const RatingFeedback=React.lazy(()=>import('./rating-feedback.jsx').then(m=>({default:m.RatingFeedback})));
  return function ControlRoutes({routeHash,legacyReady}) {
    return <>
      {routeHash==='#admin-sections'&&<LazyRoute key={routeHash}><AdminSections ready={legacyReady}/></LazyRoute>}
       {routeHash==='#admin-unclassified'&&<LazyRoute key={routeHash}><AdminUnclassified ready={legacyReady}/></LazyRoute>}
      {routeHash==='#ads-admin'&&<LazyRoute key={routeHash}><AdminAds ready={legacyReady}/></LazyRoute>}
      {routeHash==='#growth-admin'&&<LazyRoute key={routeHash}><GrowthAdmin ready={legacyReady}/></LazyRoute>}
      {routeHash==='#broadcast-admin'&&<LazyRoute key={routeHash}><BroadcastAdmin ready={legacyReady}/></LazyRoute>}
      {routeHash.startsWith('#ratings-admin')&&<LazyRoute key={routeHash}><RatingFeedback key={routeHash} role="control" ready={legacyReady} routeHash={routeHash}/></LazyRoute>}
      {routeHash==='#admin-center'&&<LazyRoute key={routeHash}><ControlHome active ready={legacyReady}/></LazyRoute>}
    </>;
  };
}
