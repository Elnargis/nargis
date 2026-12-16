'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');

const shell=read('src/main.jsx');
const routes=read('src/business-routes.jsx');
const business=read('src/business-workspace.jsx');
const growth=read('src/growth-v1.jsx');
const ratings=read('src/rating-feedback.jsx');
const home=read('src/business-home-workspace.jsx');
const styles=read('src/merchant-redesign.css');
const businessHtml=read('business.html');
const reference=read('reference-ui.js');
const residentStyles=read('style.css');
const photoPipeline=read('n09.js');
const listingPhoto=read('src/listing-photo-v5.jsx');
const adminHome=read('src/control-home-workspace.jsx');
const smartAds=read('src/smart-ads-studio.jsx');
const growthAdmin=read('src/growth-admin.jsx');
const businessManifest=JSON.parse(read('business.webmanifest'));
const backend=read('backend.js');
const merchantListings=read('n02.js');
const merchantCommunity=read('n04.js');
const directoryQueries=read('n03.js');
const residentStore=read('src/resident-store-workspace.jsx');
const businessHome=read('src/business-home-workspace.jsx');
const businessMigration=read('supabase/migrations/20261216091100_nargis_business_social_links_soft_delete.sql');
const businessMigrationHardening=read('supabase/migrations/20261216103000_nargis_merchant_soft_delete_rls_hardening.sql');
const migrationFixture=read('tests/sql/business-social-delete-fixture.sql');
const migrationAssertions=read('tests/sql/business-social-delete-assertions.sql');
const migrationFullChainAssertions=read('tests/sql/business-social-delete-full-chain-assertions.sql');
const migrationWorkflow=read('.github/workflows/nargis-business-migration.yml');

test('merchant redesign keeps the existing business route contract',()=>{
  for(const route of ["routeHash==='#mine'","routeHash==='#growth'","routeHash.startsWith('#rating-feedback/')","routeHash==='#business/new'","routeHash.startsWith('#edit/')","routeHash.startsWith('#manage/')","routeHash.startsWith('#item/')"])assert.ok(routes.includes(route),route);
  for(const path of ['#mine','#growth','#business/new','#account'])assert.ok(shell.includes(path),path);
  assert.match(shell,/NotificationBell ready=\{legacyReady\} routeHash=\{routeHash\}/);
});

test('existing merchant write and data integrations remain wired',()=>{
  for(const api of ['nargisBusinessFormData','nargisSaveBusiness','nargisBusinessManageFeed','nargisBusinessItemFormData','nargisSaveBusinessItem'])assert.ok(business.includes(api),api);
  for(const api of ['nargisGrowthRead','nargisGrowthRequest','nargisGrowthAccept','nargisMerchantDemand','nargisMerchantSearchInterest'])assert.ok(growth.includes(api),api);
  for(const api of ['nargisRatingFeedback','nargisRatingQualityMetrics','nargisReplyRating'])assert.ok(ratings.includes(api),api);
  assert.match(business,/ListingPhotoEditor/);
});

test('dashboard indicators are derived from the authenticated live feed only',()=>{
  assert.match(home,/useRoleHomeFeed\('business',active,ready\)/);
  assert.match(home,/businesses\.filter\(b=>b\.status==='approved'&&!b\.deletedAt\)/);
  assert.match(home,/businesses\.filter\(b=>b\.status==='pending'&&!b\.deletedAt\)/);
  assert.doesNotMatch(home,/\b(?:1200|5000|99|150)\b/);
});

test('merchant visual system uses the approved orange palette and responsive layouts',()=>{
  for(const token of ['#F97316','#C45A13','#F8FAFC','#FFFFFF','#171717','#737373','#E5E7EB','#16A34A','#D97706','#DC2626'])assert.ok(styles.includes(token),token);
  for(const width of ['1100px','760px','390px'])assert.ok(styles.includes(width),width);
  assert.match(styles,/prefers-reduced-motion/);
  assert.match(styles,/merchant-sidebar/);
  assert.match(styles,/merchant-main/);
});

test('legacy merchant pages remain in normal document flow beside the persistent shell',()=>{
  assert.match(shell,/merchant-main-react/);
  assert.match(styles,/body\[data-app-role="business"\] #root\{min-height:0\}/);
  assert.match(styles,/body\[data-app-role="business"\] #main\{min-height:0\}/);
});

test('both navigation systems expose the same active destination and mobile has no desktop sidebar',()=>{
  assert.match(shell,/merchant-sidebar-nav/);
  assert.match(shell,/document\.querySelectorAll\('#nav a,\.merchant-sidebar-nav a'\)/);
  assert.match(styles,/@media\(max-width:760px\)\s*\{\s*\.merchant-sidebar\{display:none\}/);
  assert.match(styles,/\.merchant-shell #nav\{position:fixed/);
});

test('primary add-business shortcut preserves the original route and receives the new visual treatment',()=>{
  assert.match(home,/<a href="#business\/new">إضافة نشاط<\/a>/);
  assert.match(styles,/merchant-page-heading>a\[href="#business\/new"\]/);
});

test('merchant-only stylesheet is not added to resident or admin startup CSS',()=>{
  assert.match(shell,/if\(document\.body\.dataset\.appRole==='business'\)import\('\.\/merchant-redesign\.css'\)/);
});

test('product, offer, campaign and review pages receive page-specific responsive styling',()=>{
  for(const selector of ['.lock-form-section','.business-directory-sections','.business-directory-options','.v5-offer-period','.smart-campaign-editor','.growth-pitch','.quality-dashboard','.quality-owner-reply','.quality-reply-form','.quality-moderation-actions'])assert.ok(styles.includes(selector),selector);
});

test('merchant guest state is verified before merchant actions are exposed',()=>{
  assert.match(backend,/window\.nargisMerchantSessionCheck=async\(\)=>Boolean\(await api\.sessionUser\(/);
  assert.match(shell,/useState\(\(\)=>role==='business'\?'checking':'authenticated'\)/);
  assert.match(shell,/merchantAuth==='guest'&&!merchantAuthRoute/);
  assert.match(shell,/if\(role!=='business'\|\|!legacyReady\)return/);
  assert.match(shell,/role==='business'&&!merchantGuest&&<aside className="merchant-sidebar"/);
  assert.match(shell,/role==='business'&&!merchantGuest&&<a className="merchant-header-add"/);
  assert.match(shell,/role==='business'&&merchantGuest&&<a className="merchant-header-auth" href="#account"/);
  assert.match(styles,/\.merchant-shell \.merchant-header-auth\{display:inline-flex/);
  assert.match(shell,/\(!merchantGuest\|\|role!=='business'\)&&<ActionFeedback/);
  assert.match(shell,/!merchantGuest&&<nav aria-label="القائمة الرئيسية" id="nav"/);
  assert.doesNotMatch(shell,/merchant-guest-main/);
  assert.match(shell,/\(!merchantGuest\|\|role!=='business'\)&&<button type="button" id="skip16"/);
  assert.match(styles,/data-merchant-auth="guest"\] #main\{width:100%/);
  assert.match(businessHtml,/data-merchant-auth="checking"/);
});

test('guest deep links and app prompts are gated behind in-app authentication',()=>{
  assert.match(shell,/location\.replace\('#account'\)/);
  assert.match(shell,/\(!merchantGuest\|\|role!=='business'\)&&<InstallOffer/);
  assert.match(shell,/\(!merchantGuest\|\|role!=='business'\)&&<PushOffer/);
  assert.match(shell,/\(!merchantGuest\|\|role!=='business'\)&&<NotificationBell/);
  assert.match(shell,/role==='business'&&!merchantGuest&&<main className=\{\x60merchant-main/);
  assert.match(shell,/href="#account"/);
});

test('merchant workflows do not expose external call or WhatsApp actions',()=>{
  assert.match(merchantListings,/b\.status==='approved'&&!b\.paused&&!admin&&!mine&&document\.body\.dataset\.appRole==='resident'\?/);
  assert.match(merchantCommunity,/document\.body\.dataset\.appRole==='resident'&&postContactVisible\(p\)/);
  assert.ok(merchantListings.includes('href="tel:${contact.tel}"'));
  assert.ok(merchantListings.includes('href="https://wa.me/${contact.whatsapp}"'));
  assert.ok(merchantCommunity.includes('href="tel:${esc(publicContact.tel)}"'));
  assert.ok(merchantCommunity.includes('href="https://wa.me/${esc(publicContact.whatsapp)}"'));
});
test('merchant PWA browser chrome follows the refined orange brand',()=>{
  assert.match(businessHtml,/<meta name="theme-color" content="#F97316">/);
  assert.equal(businessManifest.theme_color,'#F97316');
  assert.equal(businessManifest.dir,'rtl');
});


test('merchant account never exposes outbound phone or WhatsApp actions from public business cards',()=>{
  assert.match(merchantListings,/b\.status==='approved'&&!b\.paused&&!admin&&!mine&&document\.body\.dataset\.appRole==='resident'\?/);
  assert.match(merchantCommunity,/document\.body\.dataset\.appRole==='resident'&&postContactVisible\(p\)/);
  assert.ok(merchantListings.includes('href="tel:${contact.tel}"'));
  assert.ok(merchantListings.includes('href="https://wa.me/${contact.whatsapp}"'));
  assert.ok(merchantCommunity.includes('href="tel:${esc(publicContact.tel)}"'));
  assert.ok(merchantCommunity.includes('href="https://wa.me/${esc(publicContact.whatsapp)}"'));
});

test('React merchant workflow destinations stay inside the application',()=>{
  for(const source of [routes,business,growth,ratings,home]){
    assert.doesNotMatch(source,/(?:href|action)=["'`][^"' `]*(?:https?:\/\/|tel:|mailto:)/i);
    assert.doesNotMatch(source,/target=["'`]_blank/i);
    assert.doesNotMatch(source,/window\.open\(/);
  }
  for(const destination of ['#mine','#growth','#business/new','#manage/','#item/','#rating-feedback/','#account'])assert.ok([routes,business,growth,ratings,home].some(source=>source.includes(destination)),destination);
});


test('merchant business names are capped at 40 characters and never clipped in resident cards',()=>{
  assert.match(business,/name="name" required minLength="2" maxLength="40"/);
  assert.match(reference,/draft\.name\.slice\(0,40\)/);
  assert.match(reference,/payload\.name\.length>40/);
  assert.match(residentStyles,/\.business h2\{display:block;max-width:100%;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere/);
});


test('merchant image uploads accept supported image formats and persist compact WebP while keeping old JPEG readable',()=>{
  assert.match(photoPipeline,/String\(file\.type\|\|''\)\.startsWith\('image\/'\)/);
  assert.match(photoPipeline,/file\.size>8\*1024\*1024/);
  assert.match(photoPipeline,/canvas\.toDataURL\('image\/webp',q\)/);
  assert.match(photoPipeline,/b64\.startsWith\('\/9j\/'\).*b64\.startsWith\('UklGR'\)/);
  assert.match(photoPipeline,/const PHOTO_MAX=128000/);
  assert.match(photoPipeline,/accept="image\/\*" required/);
  assert.ok(reference.includes(String.raw`data:image\/(?:jpeg|webp);base64,`));
  assert.match(listingPhoto,/accept="image\/\*"/);
});


test('merchant promotion requests use a guided three-step flow and WebP image preparation',()=>{
  assert.match(growth,/merchant-ad-wizard/);
  assert.match(growth,/step===1/);assert.match(growth,/step===2/);assert.match(growth,/step===3/);
  assert.match(growth,/window\.nargisPrepareListingPhotoV5\(file\)/);
  assert.match(growth,/creativeType='image\/webp'/);
  assert.match(growth,/d\.packages\.some\(p=>p\.enabled\)/);
});

test('admin can reach request moderation and campaign approval/rejection from the control home',()=>{
  assert.match(adminHome,/href="#growth-admin"/);
  assert.match(adminHome,/href="#ads-admin"/);
  assert.match(smartAds,/review\(r,'approved'\)/);
  assert.match(smartAds,/review\(r,'rejected'\)/);
  assert.match(smartAds,/approval_status:decision/);
  assert.match(smartAds,/بانتظار قرار الإدارة/);
  assert.match(smartAds,/value="pending"/);
  assert.match(reference,/window\.nargisSmartAdSave=async function/);
  assert.match(growthAdmin,/خدمة الترويج غير مفعّلة حاليًا/);
  assert.match(growthAdmin,/open=\{!d\.packages\.some\(p=>p\.enabled\)\}/);
  assert.match(growthAdmin,/اكتب سبب الرفض الذي سيظهر للتاجر/);
  assert.match(growthAdmin,/onClick=\{reject\}/);
});


test('merchant can save validated social links and residents see only safe HTTPS platform links',()=>{
  for(const platform of ['facebook','instagram','tiktok','youtube','website'])assert.match(business,new RegExp(platform));
  assert.match(reference,/normalizeBusinessSocialLinks/);
  assert.match(reference,/url\.protocol!=='https:'/);
  assert.match(reference,/businessSocialHosts/);
  assert.match(residentStore,/visibleBusinessSocialLinks/);
  assert.match(residentStore,/resident-store-socials/);
  assert.match(residentStore,/target="_blank" rel="noopener noreferrer"/);
  assert.match(reference,/const eligible=batch\.filter\(row=>creativeIds\.has\(row\.id\)\)/);
  assert.doesNotMatch(reference,/activeBusinessIds/);
  assert.match(reference,/deleted_at:'is\.null'/);
});

test('business soft deletion is owner-only, reversible, and hidden from public listings',()=>{
  assert.match(business,/window\.nargisSoftDeleteBusiness\(businessId\)/);
  assert.match(business,/window\.nargisRestoreBusiness\(businessId\)/);
  assert.match(business,/إخفاء النشاط من دليل السكان/);
  assert.match(business,/استعادة النشاط/);
  assert.match(reference,/merchant_soft_delete_business/);
  assert.match(reference,/merchant_restore_business/);
  assert.match(reference,/owner_id:'eq.'\+user\.id/);
  assert.match(reference,/deleted_at:'is\.null'/);
  assert.match(directoryQueries,/p\[prefix\+'deleted_at'\]='is\.null'/);
  assert.match(merchantListings,/deleted_at:'is\.null'/);
  assert.match(reference,/deleted_at:'is\.null'/);
  assert.match(businessHome,/b\.deletedAt\?'محذوف من دليل السكان'/);
});

test('business profile migration is idempotent and secures owner-only soft-delete RPCs',()=>{
  assert.match(businessMigration,/ADD COLUMN IF NOT EXISTS social_links jsonb/);
  assert.match(businessMigration,/ADD COLUMN IF NOT EXISTS deleted_at timestamptz/);
  assert.match(businessMigration,/CHECK \(pg_catalog\.jsonb_typeof\(social_links\) = 'object'\)/);
  assert.match(businessMigration,/SECURITY DEFINER/);
  assert.match(businessMigration,/SET search_path = ''/);
  assert.match(businessMigration,/AND owner_id = auth\.uid\(\)/);
  assert.match(businessMigration,/REVOKE ALL ON FUNCTION public\.merchant_soft_delete_business\(uuid\) FROM PUBLIC/);
  assert.match(businessMigration,/GRANT EXECUTE ON FUNCTION public\.merchant_soft_delete_business\(uuid\) TO authenticated/);
  assert.match(migrationFixture,/CREATE TABLE public\.businesses/);
  assert.match(migrationAssertions,/non-owner unexpectedly restored/);
  assert.match(migrationAssertions,/unauthenticated user unexpectedly deleted/);
  assert.match(migrationWorkflow,/supabase\/postgres:17\.6\.1\.136/);
  assert.match(migrationWorkflow,/supabase@3\.5\.0 migration new/);
  assert.match(businessMigrationHardening,/GRANT SELECT \(social_links, deleted_at\)/);
  assert.match(businessMigrationHardening,/GRANT INSERT \(social_links\)/);
  assert.match(businessMigrationHardening,/GRANT UPDATE \(social_links\)/);
  assert.match(businessMigrationHardening,/AS RESTRICTIVE FOR SELECT TO anon/);
  assert.match(businessMigrationHardening,/AS RESTRICTIVE FOR UPDATE TO authenticated/);
  assert.match(businessMigrationHardening,/nargis_business_not_deleted_anon_v1/);
  assert.match(businessMigrationHardening,/nargis_public_lookup\.visible_business_ids/);
  assert.match(businessMigrationHardening,/disable_deleted_business_campaigns_v1/);
  assert.match(businessMigrationHardening,/guard_deleted_business_campaign_v1/);
  assert.match(migrationAssertions,/anon can still read a deleted business/);
  assert.match(migrationAssertions,/owner unexpectedly edited an archived business/);
  assert.match(migrationAssertions,/campaign update reactivated an ad/);
  assert.match(migrationWorkflow,/20261216103000_nargis_merchant_soft_delete_rls_hardening\.sql/);
  assert.match(migrationWorkflow,/Apply both migrations twice/);
  assert.match(migrationWorkflow,/tracked-migration-chain/);
  assert.match(migrationWorkflow,/Apply every tracked NARGIS migration in timestamp order/);
  assert.match(migrationWorkflow,/Initialize the isolated Supabase Storage metadata schema/);
  assert.match(migrationWorkflow,/nargis_private\\.admin_access_requests_v5/);
  assert.match(migrationWorkflow,/no earlier tracked migration creates it/);
  assert.match(migrationFullChainAssertions,/merchant profile columns are missing after the tracked migration chain/);
  assert.doesNotMatch(businessMigration,/\bDROP\s+(?:TABLE|COLUMN)\b|\bDELETE\s+FROM\s+public\.businesses\b/i);
});
