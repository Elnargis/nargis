'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=file=>fs.readFileSync(file,'utf8');

test('admin moderation categories render as independent RTL grid cards with real queue counts',()=>{
 const home=read('src/control-home-workspace.jsx'),routes=read('src/control-routes.jsx'),css=read('src/role-experiences-v2.css'),controlCss=read('src/control-experiences-v2.css');
 assert.match(home,/className="control-queue-grid"/);
 assert.match(home,/className="control-queue-icon"/);
 assert.doesNotMatch(routes,/\['#[^']+',[^\]]+,\[\]\]/);
 assert.match(home,/new Intl\.NumberFormat\('ar-EG'\)\.format\(count\)/);
 assert.match(home,/لا توجد عناصر معلّقة/);
 assert.match(home,/فتح القائمة/);
 assert.match(home,/control-queue-state/);
 assert.match(controlCss,/grid-template-rows:auto auto auto auto/);
 assert.match(home,/فتح القائمة/);
 assert.match(home,/new Intl\.NumberFormat\('ar-EG'\)\.format\(count\)/);
 assert.doesNotMatch(home,/\?'—'/);
 assert.match(controlCss,/\.control-queue-grid\{display:grid/);
 assert.match(controlCss,/\.control-queue\{position:relative;display:grid/);
 assert.match(controlCss,/\.control-queue\{[^}]*direction:rtl/);
 assert.match(controlCss,/\.control-queue>\.control-queue-open\{[^}]*white-space:nowrap/);
});

test('business activity card and actions use real grid layout at narrow widths',()=>{
 const home=read('src/business-home-workspace.jsx'),css=read('src/role-experiences-v2.css');
 assert.match(css,/\.owned-businesses\{display:grid/);
 assert.match(css,/\.owned-business\{display:grid;direction:rtl/);
 assert.match(css,/\.owned-business-copy\{display:grid;min-width:0/);
 assert.match(css,/\.role-home-shortcuts\{display:grid/);
 assert.match(css,/\.role-home-section-title\{display:flex;align-items:center/);
 assert.match(css,/\.role-home-section-title>a\{display:inline-flex/);
 assert.match(home,/<a href="#business\/new">إضافة نشاط<\/a>/);
 assert.doesNotMatch(home,/role-home-hero[\s\S]{0,500}إضافة نشاط/);
});

test('resident rating summary slot is reserved before the asynchronous response',()=>{
 const ratings=read('src/ratings.jsx'),cards=read('src/resident-catalog-shared.jsx'),css=read('src/resident-home.css'),commerceCss=read('src/commerce-v4.css');
 assert.match(ratings,/RatingStars\(\{rating,reserve=false,state='ready'\}\)/);
 assert.match(ratings,/rating-summary-placeholder/);
 assert.match(ratings,/error:enabled&&result.key===ids&&result.error/);
 assert.match(ratings,/onClick=\{ratingFeed.retry\}/);
 assert.match(cards,/<RatingStars rating=\{rating\} reserve state=\{ratingState\}\/>/);
 assert.match(read('src/resident-home-workspace.jsx'),/className="resident-rating-error"/);
 assert.match(css,/\.resident-rating-error\{margin:10px 0/);
 assert.match(read('backend.js'),/rpc\/business_rating_summaries/);
 assert.match(read('backend.js'),/ratingSummaryCache=new Map\(\),ratingSummaryInflight=new Map\(\),ratingSummaryTtlMs=60000/);
 assert.match(read('backend.js'),/ratingSummaryInflight\.get\(key\)/);
 assert.match(read('backend.js'),/entry\.consumers\.size===0/);
 assert.match(read('backend.js'),/ratingSummaryEpoch\+\+;ratingSummaryCache\.clear\(\);[\s\S]*?entry\.controller\.abort\(\)[\s\S]*?ratingSummaryInflight\.clear\(\)/);
 assert.match(read('backend.js'),/business_rating_summaries[\s\S]{0,180}public:true,timeoutMs:4500/);
 assert.doesNotMatch(read('backend.js'),/business_rating_summaries[\s\S]{0,180}noRetry:true/);
 assert.match(css,/\.rating-summary,\.rating-summary-placeholder\{display:inline-flex;align-items:center;gap:5px;min-height:18px;min-width:128px;flex-shrink:0;line-height:18px/);
 assert.match(css,/\.rating-summary-placeholder\{visibility:visible;\}/);
 assert.match(commerceCss,/\.resident-business-copy \.rating-summary,\.resident-business-copy \.rating-summary-placeholder\{height:18px;min-height:18px;max-height:18px;padding:0;line-height:18px/);
});

test('critical business and admin feeds avoid auth and membership waterfalls and fail within a bounded retry budget',()=>{
 const feed=read('reference-ui.js'),hook=read('src/role-home-feed.jsx'),backend=read('backend.js');
 assert.match(feed,/api\.sessionUser\(\{timeoutMs:10000,diagnosticScope:role==='control'\?'admin-review':'role-home'\}\)/);
 assert.match(feed,/timeoutMs:10000/);
 assert.match(feed,/api\.rest\('profiles',[\s\S]*?timeoutMs:10000/);
 assert.match(feed,/api\.rest\('businesses',[\s\S]*?timeoutMs:10000/);
 assert.match(hook,/ROLE_HOME_TIMEOUT_MS = 22000/);
 assert.doesNotMatch(feed,/timeoutMs:5000,noRetry:true/);
 const start=feed.indexOf('window.nargisRoleHomeFeed=async function(role,{signal}={})');
 const end=feed.indexOf('window.nargisAdminSectionsFeed=',start);
 const roleFeed=feed.slice(start,end);
 assert.doesNotMatch(roleFeed,/api\.rest\('admin_members'/);
 assert.match(roleFeed,/Promise\.all\(\[api\.rest\('profiles'/);
 assert.match(hook,/ADMIN_REVIEW_TIMEOUT_MS = 10000/);
 assert.match(hook,/setFeed\(\{state:'error'\}\)/);
 assert.match(backend,/\[NARGIS_REQUEST\]/);
 assert.match(backend,/async function sessionUser\(\{timeoutMs=2600,diagnosticScope\}=\{\}\)/);
 assert.match(backend,/timeoutMs,noRetry/);
});

test('business and admin role styles are imported and included in Vite CSS build graph',()=>{
 const business=read('src/business-routes.jsx'),control=read('src/control-routes.jsx'),vite=read('vite.config.js');
 assert.match(business,/import '\.\/role-experiences-v2\.css'/);
 assert.match(business,/import '\.\/business-experiences-v2\.css'/);
 assert.match(control,/import '\.\/role-experiences-v2\.css'/);
 assert.match(control,/import '\.\/control-experiences-v2\.css'/);
 assert.match(vite,/initial_css_bytes=/);
 assert.match(vite,/deferred_css_bytes=/);
});

test('rating summary SQL uses one grouped scan instead of per-business LATERAL calls',()=>{
 const migration=read('supabase/migrations/20261212215648_nargis_batch_rating_summaries_v2.sql');
 assert.match(migration,/LEFT JOIN nargis_private\.business_ratings/);
 assert.match(migration,/GROUP BY b\.id/);
 const sqlBody=migration.split('AS $function$')[1]||'';
 assert.doesNotMatch(sqlBody,/LATERAL/);
 assert.match(migration,/b\.status = 'approved'/);
 assert.match(migration,/NOT b\.paused/);
});
