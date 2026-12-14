const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const read=path=>fs.readFileSync(path,'utf8');
const migration=read('supabase/migrations/20261211140249_nargis_central_sections_v1.sql');
const taxonomyMigration=read('supabase/migrations/20261214120000_nargis_taxonomy_v2.sql');
const bridge=read('reference-ui.js');
const app=read('src/main.jsx')+read('src/business-workspace.jsx')+read('src/control-routes.jsx');
const admin=read('src/admin-sections.jsx');
const business=read('n02.js');
const roles=read('scripts/n29-roles.js');
const communityMigration=read('supabase/migrations/20261211141120_nargis_section_visibility_community_v1.sql');
const inlineMigration=read('supabase/migrations/20261211141136_nargis_section_visibility_policy_inline_v1.sql');
const authReadMigration=read('supabase/migrations/20261211141213_nargis_section_visibility_authenticated_read_v1.sql');
const publicPolicyMigration=read('supabase/migrations/20261211141301_nargis_section_public_policy_split_v1.sql');
const sessionGuardMigration=read('supabase/migrations/20261211141831_nargis_central_sections_session_guard_v1.sql');
const rpcSessionGuardMigration=read('supabase/migrations/20261211141952_nargis_central_sections_rpc_session_guard_v1.sql');

test('central section settings preserve content and record every visibility change',()=>{
  assert.match(migration,/create table if not exists public\.app_sections/);
  assert.match(migration,/create table if not exists public\.app_section_audit/);
  assert.match(migration,/admin_set_app_section_visibility/);
  assert.match(migration,/previous_enabled/);
  assert.match(migration,/new_enabled/);
  assert.match(migration,/revision=s\.revision\+1/);
  assert.doesNotMatch(migration,/delete\s+from\s+public\.businesses/i);
});

test('section changes require an authenticated admin and stale revisions are rejected',()=>{
  assert.match(migration,/exists\(select 1 from public\.admin_members a where a\.user_id=\(select auth\.uid\(\)\)\)/);
  assert.match(migration,/section changed; refresh and retry/);
  assert.match(migration,/revoke all on function public\.admin_set_app_section_visibility/);
  assert.match(migration,/grant execute on function public\.admin_set_app_section_visibility\(text,boolean,bigint\) to authenticated/);
});

test('business profiles can belong to multiple directories without duplication',()=>{
  assert.match(migration,/create table if not exists public\.business_directory_sections/);
  assert.match(migration,/primary key \(business_id, section_id\)/);
  assert.match(migration,/save_business_directory_sections/);
  assert.match(bridge,/save_business_directory_sections/);
  assert.match(bridge,/business_directory_sections/);
  assert.match(app,/الأدلة التي يظهر فيها نشاطك/);
  assert.match(app,/دليلين إضافيين/);
  assert.match(app,/business-directory-tags/);
});

test('games and car services are real business categories with specializations',()=>{
  assert.match(read('public/taxonomy-v2.js'),/id:'games'/);
  assert.match(read('public/taxonomy-v2.js'),/id:'car_services'/);
  assert.match(taxonomyMigration,/\('games','رياضة وترفيه',true/);
  assert.match(taxonomyMigration,/\('car_services','سيارات',true/);
  for(const label of ['محلات ألعاب الأطفال','متاجر ألعاب الفيديو','مراكز صيانة السيارات','قطع غيار السيارات'])assert.ok(migration.includes(label));
});

test('resident directory reads only enabled section memberships',()=>{
  assert.match(bridge,/window\.nargisDirectoryFilters=async/);
  assert.match(bridge,/window\.nargisVisibleSectionIds/);
  assert.match(bridge,/api\.rest\('business_directory_sections'/);
  assert.match(bridge,/businesses!inner/);
  assert.match(migration,/businesses_public_read/);
  assert.match(migration,/exists\(select 1 from public\.business_directory_sections m\s+join public\.app_sections s/);
});

test('admin app exposes the section management screen and audit trail',()=>{
  assert.match(app,/#admin-sections/);
  assert.match(app,/AdminSections/);
  assert.match(roles,/'admin-sections'/);
  assert.match(admin,/إدارة أقسام التطبيق/);
  assert.match(admin,/إخفاء القسم/);
  assert.match(admin,/إظهار القسم/);
  assert.match(admin,/سجل ظهور الأقسام/);
});


test('central visibility covers community feeds, offers, and authenticated policy paths',()=>{
  assert.match(communityMigration,/community_posts/);
  assert.match(communityMigration,/s\.id='offers' and s\.is_enabled/);
  assert.match(inlineMigration,/when 'urgent_service' then 'requests'/);
  assert.match(inlineMigration,/drop function if exists nargis_private\.community_section_is_enabled/);
  assert.match(authReadMigration,/drop policy if exists nargis_deep_select_auth on public\.catalog_items/);
  assert.match(authReadMigration,/drop policy if exists nargis_deep_select_auth on public\.offers/);
  assert.match(publicPolicyMigration,/for select to anon using \(is_enabled\)/);
  assert.match(publicPolicyMigration,/categories_read_enabled_or_admin_auth/);
  assert.match(publicPolicyMigration,/subcategories_read_enabled_or_admin_auth/);
  assert.match(sessionGuardMigration,/as restrictive for all to authenticated/);
  assert.match(sessionGuardMigration,/is_account_access_allowed/);
  assert.match(rpcSessionGuardMigration,/active session required/);
  assert.match(rpcSessionGuardMigration,/admin_set_app_section_visibility/);
  assert.match(rpcSessionGuardMigration,/save_business_directory_sections/);
  assert.match(rpcSessionGuardMigration,/get_business_directory_sections/);
});

test('directory visibility does not point the staging branch at production backend',()=>{
  assert.doesNotMatch(migration,/bgvexegmjzzwjnovikqx/);
});
