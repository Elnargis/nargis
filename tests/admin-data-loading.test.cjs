'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = file => fs.readFileSync(file, 'utf8');

test('every network attempt records timing, status and the server error message', () => {
  const source = read('backend.js');
  assert.match(source, /nargisRecordRequestDiagnosticV1/);
  assert.match(source, /durationMs:Date\.now\(\)-requestStarted/);
  assert.match(source, /errorMessage:data\?\.message/);
  assert.match(source, /errorMessage:error\?\.message/);
  assert.match(source, /__NARGIS_REQUEST_DIAGNOSTICS__/);
  assert.match(source, /scope:diagnosticScope\|\|null/);
  assert.match(source, /skipCache:true,timeoutMs,diagnosticScope/);
  assert.match(read('reference-ui.js'), /diagnosticScope:'admin-review'/);
  assert.match(read('reference-ui.js'), /diagnosticScope:'notification-center'/);
  assert.match(read('reference-ui.js'), /diagnosticScope:'smart-ads-center'/);
});

test('read-only admin RPCs are retryable, bounded and memoized', () => {
  const source = read('backend.js');
  for (const name of ['notice_permissions_read_v2','broadcast_stats_v2','ad_admin_summary_v1','ad_admin_campaigns_read_v1']) {
    assert.ok(source.includes("'" + name + "'"), name + ' is classified as a read-only RPC');
  }
  assert.match(source, /access\(\{timeoutMs:options\.timeoutMs,diagnosticScope:options\.diagnosticScope\}\)/);
  assert.match(source, /nargisWaitWithTimeoutV1\(refreshing\.promise,options\.timeoutMs\)/);
});

test('successful admin writes invalidate read caches and sign-out still clears request caches', () => {
  const backend = read('backend.js');
  const reference = read('reference-ui.js');
  const home = read('src/role-home-feed.jsx');
  assert.match(backend, /nargisDispatchDataCacheInvalidatedV1\(path\)/);
  assert.match(backend, /nargis-data-cache-invalidated/);
  assert.match(reference, /nargis-data-cache-invalidated/);
  assert.match(home, /nargis-data-cache-invalidated/);
  assert.match(backend, /clearRequestCaches\(\)/);
});

test('notification and smart-ad reads use stale-while-revalidate cache and finite deadlines', () => {
  const reference = read('reference-ui.js');
  const common = read('src/growth-common.jsx');
  const broadcast = read('src/broadcast-admin.jsx');
  const ads = read('src/smart-ads-studio.jsx');
  assert.match(reference, /nargisAdminReadCachedV1\('broadcast-admin'/);
  assert.match(reference, /nargisAdminReadCachedV1\('smart-ads-admin'/);
  assert.match(reference, /api\.sessionUser\(\{timeoutMs:2400,diagnosticScope:/);
  assert.match(reference, /Promise\.allSettled\(\[/);
  assert.match(reference, /api\.rest\('admin_members'/);
  assert.match(reference, /membershipResult\.value\?\.length/);
  assert.match(reference, /nargisAdminReadCachePatchV1\('broadcast-admin'/);
  assert.match(common, /timeoutMs=0/);
  assert.match(common, /nargisAdminReadCacheGet/);
  assert.match(common, /nargis-auth-changed/);
  assert.match(broadcast, /'broadcast-admin',8000/);
  assert.match(ads, /nargis-admin-data-updated/);
  assert.match(ads, /nargis-auth-changed/);
  assert.match(ads, /8000/);
});

test('smart-ad campaign reads no longer embed RLS-protected child tables in PostgREST', () => {
  const reference = read('reference-ui.js');
  const migration = read('supabase/migrations/20261212232950_nargis_admin_data_read_fastpaths_v1.sql');
  assert.match(reference, /ad_admin_campaigns_read_v1/);
  assert.doesNotMatch(reference, /ad_creatives_v1\(campaign_id,media_type\),ad_bookings_v1/);
  assert.match(migration, /SECURITY DEFINER/);
  assert.match(migration, /is_account_access_allowed\(v_user, v_session\)/);
  assert.match(migration, /FROM public\.admin_members/);
  assert.match(migration, /RETURNS SETOF jsonb/);
});

test('admin queue home reuses cached data and does not show loading on a fresh return', () => {
  const home = read('src/role-home-feed.jsx');
  assert.match(home, /if\(cached\)setFeed\(cached\.value\);else setFeed\(\{state:'loading'\}\);/);
  assert.doesNotMatch(home, /Date\.now\(\)-cached\.at<ROLE_HOME_CACHE_TTL_MS\)return/);
  assert.match(home, /const isAdminReview = role === 'control'/);
  assert.match(home, /roleHomeCache\.get\(key\)/);
  assert.match(home, /ADMIN_REVIEW_TIMEOUT_MS = 10000/);
  assert.match(home, /ROLE_HOME_TIMEOUT_MS = 22000/);
  assert.match(home, /role==='control'\|\|role==='business'/);
});

test('admin campaign and notification aggregates are set-based, not per-row N+1', () => {
  const migration = read('supabase/migrations/20261213000500_nargis_admin_batch_reads_v2.sql');
  assert.doesNotMatch(migration, /LATERAL/i);
  assert.match(migration, /WITH campaign_page AS MATERIALIZED/);
  assert.match(migration, /GROUP BY cr\.campaign_id/);
  assert.match(migration, /GROUP BY b\.campaign_id/);
  assert.match(migration, /GROUP BY n\.broadcast_id/);
  assert.match(migration, /GROUP BY j\.broadcast_id/);
  assert.match(migration, /JOIN selected_broadcasts s ON s\.id = n\.broadcast_id/);
  assert.match(migration, /JOIN selected_broadcasts s ON s\.id = j\.broadcast_id/);
});

test('only data-layer files are referenced by the admin data migration', () => {
  const migration = read('supabase/migrations/20261212232950_nargis_admin_data_read_fastpaths_v1.sql');
  assert.doesNotMatch(migration, /ALTER TABLE .*ENABLE ROW LEVEL SECURITY/i);
  assert.match(migration, /ad_campaigns_v1_admin_created_idx/);
  for (const table of ['business_verifications','request_replies','reports','loyalty_programs','group_campaigns']) {
    assert.match(migration, new RegExp(table + '_pending_queue_idx'));
  }
});
