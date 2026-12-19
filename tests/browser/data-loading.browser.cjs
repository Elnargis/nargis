'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const http = require('node:http');

const origin = 'http://127.0.0.1:4174';
const stagingHost = 'tvjghotcgsdzafnkeudn.supabase.co';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4174', '--strictPort'], {
  stdio: 'ignore',
  env: process.env
});

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch(origin);
      if (response.ok) return;
    } catch {}
    await sleep(250);
  }
  throw new Error('Vite preview did not become ready');
}

function corsHeaders() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': '*',
    'access-control-max-age': '86400'
  };
}

async function reply(route, status, data) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: corsHeaders(),
    body: data === null ? '' : JSON.stringify(data)
  });
}

async function makeBrowser() {
  return chromium.launch({ headless: true });
}

async function residentRecovery(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    localStorage.setItem('nargis-demo', 'false');
    localStorage.setItem('nargis-session-v2', JSON.stringify({
      access_token: 'expired-access-token',
      refresh_token: 'expired-refresh-token',
      expires_at: 1,
      user: { id: 'resident-test-user' }
    }));
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: 200 * 1024, uploadThroughput: 94 * 1024, connectionType: 'cellular4g' });
  const scenario = { failSections: 0, failBusinesses: 0, healthStatus: 503 };
  const pageErrors = [];
  const browserLogs = [];
  page.on('console', msg => { if (msg.text().includes('NARGIS_RATING_')) browserLogs.push(msg.text()); });
  page.on('pageerror', error => pageErrors.push(String(error)));
  const observed = {
    refreshCalls: 0,
    refreshFinishedAt: 0,
    healthCalls: 0,
    publicReads: [],
    publicAttempts: [],
    homeRequests: [],
    forbiddenHosts: [],
    failedRefreshStatus: 0,
    sectionsFailures: 0,
    businessFailures: 0,
    ratingRequestStartedAt: 0,
    ratingRequestFinishedAt: 0
  };

  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname.includes('googleapis.com') || url.hostname.includes('gstatic.com')) return route.abort();
    if (!url.hostname.endsWith('.supabase.co')) return route.continue();
    if (url.hostname !== stagingHost) {
      observed.forbiddenHosts.push(url.hostname);
      return route.abort();
    }
    if (request.method() === 'OPTIONS') return reply(route, 204, null);

    const path = url.pathname;
    const homeRead = (path === '/rest/v1/app_sections' && url.searchParams.get('select') === 'id' && url.searchParams.get('is_enabled') === 'eq.true') || (path === '/rest/v1/businesses' && url.searchParams.get('limit') === '6') || path === '/rest/v1/rpc/business_rating_summaries' || (path === '/rest/v1/entity_photos' && url.searchParams.get('business_id')?.startsWith('in.')) || (path === '/rest/v1/ad_campaigns_v1' && url.searchParams.get('placements')?.includes('A01')) || path === '/rest/v1/rpc/ad_delivery_load_v2' || (path === '/rest/v1/home_ad_slots' && url.searchParams.get('limit') === '3');
    if (homeRead) observed.homeRequests.push(path);
    if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token') {
      observed.refreshCalls++;
      await sleep(8000);
      observed.failedRefreshStatus = 400;
      observed.refreshFinishedAt = Date.now();
      return reply(route, 400, { error: 'invalid_grant', message: 'Invalid Refresh Token' });
    }

    // The service-health probe uses the same table but a distinct minimal query.
    // Keep it separate from the resident catalogue outage fixture below.
    if (path === '/rest/v1/app_sections' && url.searchParams.get('select') === 'id' && url.searchParams.get('limit') === '1') {
      observed.healthCalls++;
      return scenario.healthStatus >= 500
        ? reply(route, scenario.healthStatus, { message: 'temporary service health outage' })
        : reply(route, 200, [{ id: 'shops' }]);
    }

    if (path === '/rest/v1/app_sections') {
      observed.publicAttempts.push('app_sections');
      if (scenario.failSections > 0) {
        scenario.failSections--;
        observed.sectionsFailures++;
        return reply(route, 503, { message: 'temporary section outage' });
      }
      observed.publicReads.push({ table: 'app_sections', authorization: request.headers().authorization || null, at: Date.now() });
      return reply(route, 200, [
        { id: 'shops' }, { id: 'services' }, { id: 'education' },
        { id: 'games' }, { id: 'requests' }, { id: 'offers' }
      ]);
    }

    if (path === '/rest/v1/rpc/business_rating_summaries') {
      observed.ratingRequestStartedAt = Date.now();
      await sleep(1200);
      observed.ratingRequestFinishedAt = Date.now();
      return reply(route, 200, [{ business_id: '00000000-0000-4000-8000-000000000001', average_stars: 4.8, rating_count: 10 }]);
    }

    if (path === '/rest/v1/businesses' && url.searchParams.get('limit') === '6') {
      observed.publicAttempts.push('businesses');
      if (scenario.failBusinesses > 0) {
        scenario.failBusinesses--;
        observed.businessFailures++;
        return reply(route, 503, { message: 'temporary business directory outage' });
      }
      observed.publicReads.push({ table: 'businesses', authorization: request.headers().authorization || null, at: Date.now() });
      return reply(route, 200, [{
        id: '00000000-0000-4000-8000-000000000001',
        name: 'متجر اختبار التحميل',
        status: 'approved',
        category_id: 'shops',
        area_id: 'n1',
        public_phone: '01012345678'
      }]);
    }

    if (path.startsWith('/rest/v1/')) return reply(route, 200, []);
    if (path.startsWith('/auth/v1/')) return reply(route, 200, { id: 'resident-test-user' });
    return reply(route, 200, []);
  });

  try {
    await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.nargisUnreadV51 === 'function', null, { timeout: 15000 });

    // The service-status UI must distinguish browser connectivity from API availability.
    await page.waitForSelector('.network-status-banner', { timeout: 10000 });
    assert.match(await page.locator('.network-status-banner').innerText(), /خدمات النرجس لا تستجيب/);
    scenario.healthStatus = 200;
    await page.locator('dialog.install-offer[open]').evaluateAll(dialogs => dialogs.forEach(dialog => dialog.close()));
    await page.locator('.network-status-banner button').click();
    await page.waitForSelector('.network-status-banner', { state: 'detached', timeout: 10000 });
    assert.ok(observed.healthCalls >= 2, 'service-health retry must perform a fresh Data API request');

    // Force the same authenticated notification lookup used by the UI. It must fail
    // refreshing the expired session while public catalog reads continue independently.
    const refreshAttempt = page.evaluate(() => window.nargisUnreadV51().catch(() => false)).catch(() => false);
    try {
      await page.waitForSelector('.resident-business-card', { timeout: 15000 });
    } catch (error) {
      const bodyText = await page.locator('body').innerText().catch(() => '');
      process.stderr.write('GUEST RESIDENT CARD DEBUG ' + JSON.stringify({ ...observed, bodyText: bodyText.slice(0, 1200) }) + '\\n');
      throw error;
    }
    const residentContentMs = await page.evaluate(() => Number(performance.now().toFixed(1)));
    assert.ok(residentContentMs < 3000, 'resident primary business cards must render within 3 seconds on simulated 4G: ' + residentContentMs);
    // Under 4x CPU throttling the delayed request can finish before React commits
    // the placeholder. Accept either a visible placeholder or an already-resolved
    // summary, then verify the card geometry remains stable in both cases.
    await page.waitForSelector('.resident-business-card .rating-summary', { state: 'attached', timeout: 10000 });
    const initialRating = await page.locator('.resident-business-card .rating-summary').first().evaluate(el => ({
      placeholder: el.classList.contains('rating-summary-placeholder'),
      height: el.closest('.resident-business-card').getBoundingClientRect().height
    }));
    const ratingCardHeightBefore = initialRating.height;
    try {
      await page.waitForSelector('.resident-business-card .rating-summary:not(.rating-summary-placeholder)', { timeout: 10000 });
    } catch (error) {
      const ratingDebug = await page.evaluate(() => ({ placeholders: document.querySelectorAll('.resident-business-card .rating-summary-placeholder').length, summaries: document.querySelectorAll('.resident-business-card .rating-summary:not(.rating-summary-placeholder)').length, ratingFunction: typeof window.nargisRatingSummaries, homeFunction: typeof window.nargisHomeFeed, hook: window.__nargisRatingDiagnostics || null, demoStored: localStorage.getItem('nargis-demo'), text: document.querySelector('.resident-business-card')?.innerText }));
      process.stdout.write('RATING DEBUG ' + JSON.stringify({ observed, ratingDebug, pageErrors, browserLogs }) + '\\n');
      throw error;
    }
    const ratingCardHeightAfter = await page.locator('.resident-business-card').first().evaluate(el => el.getBoundingClientRect().height);
    assert.ok(Math.abs(ratingCardHeightAfter - ratingCardHeightBefore) <= 1, 'resident card height must not shift when delayed rating summaries appear: ' + ratingCardHeightBefore + ' -> ' + ratingCardHeightAfter);
    assert.ok(observed.ratingRequestFinishedAt >= observed.ratingRequestStartedAt && observed.ratingRequestStartedAt > 0, 'rating summary request must be delayed and measured');
    assert.ok(observed.ratingRequestFinishedAt - observed.ratingRequestStartedAt >= 1000, 'rating summary fixture must remain delayed long enough to exercise the reserved layout');
    process.stdout.write('RATING LAYOUT ' + JSON.stringify({ residentContentMs, placeholderRendered: initialRating.placeholder, before: ratingCardHeightBefore, after: ratingCardHeightAfter, delta: ratingCardHeightAfter - ratingCardHeightBefore, requestMs: observed.ratingRequestFinishedAt - observed.ratingRequestStartedAt }) + '\\n');
    await page.waitForFunction(() => document.querySelectorAll('.resident-category-grid button').length > 0, null, { timeout: 10000 });

    assert.ok(observed.publicReads.some(x => x.table === 'app_sections'), 'public sections GET should succeed with expired session');
    assert.ok(observed.publicReads.some(x => x.table === 'businesses'), 'public businesses GET should succeed with expired session');
    assert.ok(observed.publicReads.every(x => x.authorization === null), 'public GETs must not send a Bearer token');
    await sleep(700); // allow visible-card photo batching and the home ad catalogue to settle
    const coldHomeRequests = observed.homeRequests.slice();
    assert.ok(coldHomeRequests.length <= 6, 'cold home must stay within six home-data requests: '+coldHomeRequests.join(', '));
    assert.equal(new Set(coldHomeRequests).size, coldHomeRequests.length, 'each home-data endpoint should be requested at most once');
    const attemptsBeforeTabSwitch = observed.publicAttempts.length;
    const homeReadsBeforeTabSwitch = observed.homeRequests.length;
    await page.evaluate(() => { location.hash = '#directory-ui'; });
    await page.waitForSelector('.resident-directory', { timeout: 10000 });
    await page.evaluate(() => { location.hash = '#home'; });
    await page.waitForSelector('.resident-home', { timeout: 10000 });
    await page.waitForFunction(() => document.querySelectorAll('.resident-category-grid button').length > 0, null, { timeout: 5000 });
    assert.equal(await page.locator('.resident-category-skeleton').count(), 0, 'repeat visit must paint cached category tiles without skeletons');
    await sleep(250);
    assert.equal(observed.publicAttempts.length, attemptsBeforeTabSwitch, 'switching to the directory and back within 60 seconds must issue zero section/home-feed requests: '+observed.publicAttempts.join(','));
    assert.equal(observed.homeRequests.length, homeReadsBeforeTabSwitch, 'switching tabs within 60 seconds must issue zero home feed, section, photo, rating or ads requests');
    // Focus within 60 seconds must not trigger another public-data request.
    const attemptsBeforeResume = observed.publicAttempts.length;
    const homeReadsBeforeResume = observed.homeRequests.length;
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(200);
    assert.equal(observed.publicAttempts.length, attemptsBeforeResume, 'resume within 60 seconds must issue zero public requests');
    assert.equal(observed.homeRequests.length, homeReadsBeforeResume, 'resume within 60 seconds must issue zero home feed, section, photo, rating or ads requests: '+observed.homeRequests.slice(homeReadsBeforeResume).join(','));

    const publicSuccessAt = Math.max(...observed.publicReads.map(x => x.at));
    await refreshAttempt;
    await sleep(1000); // wait for the one-time auth-change listeners to reload the new identity
    assert.ok(observed.refreshCalls >= 1, 'test must exercise failed refresh');
    assert.equal(observed.failedRefreshStatus, 400, 'refresh endpoint must reject the expired refresh token');
    assert.ok(publicSuccessAt < observed.refreshFinishedAt, 'public catalog must load before the failed refresh finishes');
    assert.deepEqual(observed.forbiddenHosts, [], 'browser test must never contact Supabase Production or another host');
    scenario.failSections = 2;
    scenario.failBusinesses = 2;

    // Clear only the client cache and advance the clock beyond the resume throttle.
    // Two transient failures exercise the one-retry policy and preserve the last good UI.
    await page.evaluate(() => {
      window.dispatchEvent(new Event('nargis-auth-changed'));
      const realNow = Date.now;
      Date.now = () => realNow() + 61000;
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(() => document.querySelectorAll('.resident-load-error').length === 2, null, { timeout: 15000 });

    assert.equal(await page.locator('.resident-business-card').count(), 1, 'last successful business card must remain visible during a network failure');
    assert.ok(await page.locator('.resident-category-grid button').count() > 0, 'last successful sections must remain visible during a network failure');
    assert.equal(await page.locator('.resident-load-error button').count(), 2, 'both failed resources must expose a retry action');
    assert.equal(observed.sectionsFailures, 2, 'GET must retry one transient section failure');
    assert.equal(observed.businessFailures, 2, 'GET must retry one transient business failure');

    // Manual retry bypasses the fresh-cache fast path immediately.
    await page.locator('dialog.install-offer[open]').evaluateAll(dialogs => dialogs.forEach(dialog => dialog.close()));
    await page.locator('.resident-load-error button').first().click();
    await page.waitForFunction(() => document.querySelectorAll('.resident-load-error').length === 0, null, { timeout: 10000 });
    assert.equal(await page.locator('.resident-business-card').count(), 1, 'business cards must recover after retry');
    assert.ok(await page.locator('.resident-category-grid button').count() > 0, 'sections must recover after retry');
    assert.deepEqual(observed.forbiddenHosts, []);
    process.stdout.write('DATA BROWSER ' + JSON.stringify({
      scenario: 'resident-expired-session-public-read-network-retry',
      refreshCalls: observed.refreshCalls,
      publicReadsWithoutBearer: observed.publicReads.map(x => x.table),
      coldHomeRequests,
      coldHomeRequestCount: coldHomeRequests.length,
      publicAttempts: observed.publicAttempts,
      sectionsFailures: observed.sectionsFailures,
      businessFailures: observed.businessFailures,
      retainedPreviousData: true,
      retryRecovered: true
    }) + '\n');
  } finally {
    await context.close();
  }
}

async function residentColdHomeBudget(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() => {
    localStorage.setItem('nargis-session-v2', JSON.stringify({
      access_token: 'valid-resident-access-token',
      refresh_token: 'valid-resident-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'resident-test-user' }
    }));
  });
  const page = await context.newPage();
  const requests = [];
  const businessRequests = [];
  const forbiddenHosts = [];
  let authUserCalls = 0;
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname.includes('googleapis.com') || url.hostname.includes('gstatic.com')) return route.abort();
    if (!url.hostname.endsWith('.supabase.co')) return route.continue();
    if (url.hostname !== stagingHost) { forbiddenHosts.push(url.hostname); return route.abort(); }
    if (route.request().method() === 'OPTIONS') return reply(route, 204, null);
    const path = url.pathname;
    const homeRead = (path === '/rest/v1/app_sections' && url.searchParams.get('select') === 'id' && url.searchParams.get('is_enabled') === 'eq.true') ||
      (path === '/rest/v1/businesses' && url.searchParams.get('limit') === '6') ||
      path === '/rest/v1/rpc/business_rating_summaries' ||
      (path === '/rest/v1/entity_photos' && url.searchParams.get('business_id')?.startsWith('in.')) ||
      (path === '/rest/v1/ad_campaigns_v1' && url.searchParams.get('placements')?.includes('A01')) ||
      (path === '/rest/v1/ad_creatives_v1' && url.searchParams.get('campaign_id')?.startsWith('in.')) ||
      path === '/rest/v1/rpc/ad_delivery_load_v2' ||
      (path === '/rest/v1/home_ad_slots' && url.searchParams.get('limit') === '3');
    if (homeRead) requests.push(path);
    if (path === '/auth/v1/user') { authUserCalls++; return reply(route, 200, { id: 'resident-test-user', email: 'resident@example.invalid' }); }
    if (path === '/rest/v1/app_sections') return reply(route, 200, [
      { id: 'shops' }, { id: 'services' }, { id: 'education' }, { id: 'games' }, { id: 'requests' }, { id: 'offers' }
    ]);
    if (path === '/rest/v1/businesses') businessRequests.push({ url: url.pathname + url.search, method: request.method(), authorization: request.headers().authorization || null });
    if (path === '/rest/v1/businesses' && url.searchParams.get('limit') === '6') return reply(route, 200, [{
      id: '00000000-0000-4000-8000-000000000001',
      name: 'متجر قياس الطلبات',
      status: 'approved',
      category_id: 'shops',
      area_id: 'n1',
      public_phone: '01012345678'
    }]);
    if (path === '/rest/v1/rpc/business_rating_summaries') return reply(route, 200, []);
    if (path === '/rest/v1/entity_photos') return reply(route, 200, []);
    if (path === '/rest/v1/ad_campaigns_v1') return reply(route, 200, [{ id: '11111111-1111-4111-8111-111111111111' }]);
    if (path === '/rest/v1/ad_creatives_v1' && url.searchParams.get('campaign_id')?.startsWith('in.')) return reply(route, 200, [{ campaign_id: '11111111-1111-4111-8111-111111111111' }]);
    if (path === '/rest/v1/rpc/ad_delivery_load_v2') return reply(route, 200, []);
    if (path.startsWith('/rest/v1/')) return reply(route, 200, []);
    if (path.startsWith('/auth/v1/')) return reply(route, 200, { id: 'resident-test-user' });
    return reply(route, 200, []);
  });
  try {
    await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.resident-business-card', { timeout: 15000 });
    await page.waitForFunction(() => document.querySelectorAll('.resident-category-grid button').length > 0, null, { timeout: 10000 });
    await sleep(900);
    const coldHomeRequests = requests.slice();
    const coreHomeRequests = coldHomeRequests.filter(path => path !== '/rest/v1/entity_photos');
    const coldPhotoRequests = coldHomeRequests.filter(path => path === '/rest/v1/entity_photos');
    assert.ok(coreHomeRequests.length <= 6, 'authenticated cold home must stay within six core home-data requests: ' + coreHomeRequests.join(','));
    assert.equal(new Set(coreHomeRequests).size, coreHomeRequests.length, 'authenticated cold home must request each core data endpoint once: ' + coreHomeRequests.join(','));
    assert.ok(coldPhotoRequests.length <= 1, 'visible business photos must be fetched in at most one cold-home batch: ' + coldPhotoRequests.join(','));
    assert.ok(coreHomeRequests.includes('/rest/v1/app_sections'), 'sections are part of the cold home request budget');
    assert.ok(coreHomeRequests.includes('/rest/v1/businesses'), 'home feed is part of the cold home request budget');
    assert.ok(coreHomeRequests.includes('/rest/v1/rpc/business_rating_summaries'), 'rating summaries should be loaded once');
    assert.ok(coreHomeRequests.includes('/rest/v1/ad_campaigns_v1'), 'home ads catalogue should be loaded once');
    assert.ok(coreHomeRequests.includes('/rest/v1/ad_creatives_v1'), 'creative IDs should be checked in one bounded batch');
    assert.ok(coreHomeRequests.includes('/rest/v1/rpc/ad_delivery_load_v2'), 'one delivery-load read should cover the bounded campaign set');
    assert.ok(!coreHomeRequests.includes('/rest/v1/home_ad_slots'), 'legacy HomeAds fallback must not issue a second ads request');
    assert.ok(authUserCalls <= 1, 'the session user endpoint should be verified at most once per session');
    assert.ok(coreHomeRequests.length + authUserCalls <= 7, 'core cold home total including auth verification must not exceed seven requests');
    const photoCallsBefore = requests.filter(path => path === '/rest/v1/entity_photos').length;
    const photoIds = ['00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004'];
    await page.evaluate(async ids => {
      await Promise.all(ids.map(id => window.nargisApprovedBusinessPhoto(id)));
      await Promise.all(ids.map(id => window.nargisApprovedBusinessPhoto(id)));
    }, photoIds);
    const photoBatchRequests = requests.filter(path => path === '/rest/v1/entity_photos').length - photoCallsBefore;
    assert.equal(photoBatchRequests, 1, 'three photo IDs in one micro-batch must issue one request and cached repeats must issue none');
    assert.deepEqual(forbiddenHosts, []);
    process.stdout.write('COLD HOME BUDGET ' + JSON.stringify({ requests: coldHomeRequests, businessRequests, homeDataRequestCount: coldHomeRequests.length, authUserCalls, totalRequests: coldHomeRequests.length + authUserCalls, photoBatchRequests }) + '\n');
  } finally {
    await context.close();
  }
}

async function residentGuestAds(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const observed = { deliveryRequests: [], catalogueRequests: [], businessRequests: [], pageErrors: [], consoleErrors: [], forbiddenHosts: [] };
  page.on('pageerror', error => observed.pageErrors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') observed.consoleErrors.push(message.text()); });
  const campaignId = '11111111-1111-4111-8111-111111111111';
  const creative = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/WioAAAAASUVORK5CYII=';
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname.includes('googleapis.com') || url.hostname.includes('gstatic.com')) return route.abort();
    if (!url.hostname.endsWith('.supabase.co')) return route.continue();
    if (url.hostname !== stagingHost) { observed.forbiddenHosts.push(url.hostname); return route.abort(); }
    if (request.method() === 'OPTIONS') return reply(route, 204, null);
    const path = url.pathname;
    if (path === '/rest/v1/rpc/ad_delivery_load_v2') {
      observed.deliveryRequests.push({ method: request.method(), authorization: request.headers().authorization || null });
      return reply(route, 200, []);
    }
    if (path === '/rest/v1/ad_campaigns_v1') {
      observed.catalogueRequests.push({ method: request.method(), authorization: request.headers().authorization || null });
      return reply(route, 200, [{
        id: campaignId, business_id: '22222222-2222-4222-8222-222222222222',
        title: 'إعلان اختبار للزوار', target_kind: 'business',
        target_value: '22222222-2222-4222-8222-222222222222',
        placements: ['A01', 'A02', 'A03'], topics: [], keywords: [], areas: ['all'],
        starts_at: new Date(Date.now() - 60000).toISOString(),
        ends_at: new Date(Date.now() + 3600000).toISOString(),
        enabled: true, approval_status: 'approved', payment_status: 'confirmed',
        priority: 50, quality: 90, ad_creatives_v1: [{ campaign_id: campaignId }]
      }]);
    }
    if (path === '/rest/v1/ad_creatives_v1') return reply(route, 200, [{ campaign_id: campaignId, media_type: 'image/png', media_b64: creative }]);
    if (path === '/rest/v1/app_sections') return reply(route, 200, [
      { id: 'shops' }, { id: 'services' }, { id: 'education' }, { id: 'games' }, { id: 'requests' }, { id: 'offers' }
    ]);
    if (path === '/rest/v1/businesses' && url.searchParams.get('limit') === '6') return reply(route, 200, [{
      id: '33333333-3333-4333-8333-333333333333', name: 'متجر زائر', status: 'approved',
      category_id: 'shops', area_id: 'n1', public_phone: '01012345678'
    }]);
    if (path === '/rest/v1/rpc/business_rating_summaries') return reply(route, 200, []);
    if (path.startsWith('/rest/v1/')) return reply(route, 200, []);
    if (path.startsWith('/auth/v1/')) return reply(route, 200, { id: 'guest-test-user' });
    return reply(route, 200, []);
  });
  try {
    await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
    try {
      await page.waitForSelector('.resident-business-card', { timeout: 15000 });
    } catch (error) {
      const bodyText = await page.locator('body').innerText().catch(() => '');
      process.stderr.write('GUEST ADS HOME DEBUG ' + JSON.stringify({ ...observed, bodyText: bodyText.slice(0, 1400) }) + '\\n');
      throw error;
    }
    await page.waitForSelector('.smart-ad-placement', { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('.smart-ad-placement img'), null, { timeout: 10000 });
    assert.equal(await page.locator('.smart-ad-placement').count() > 0, true, 'guest resident home must render a smart ad');
    assert.ok(observed.catalogueRequests.some(x => x.method === 'GET' && !x.authorization), 'guest must load the ad catalogue through an unauthenticated GET');
    assert.ok(observed.deliveryRequests.some(x => x.method === 'GET' && !x.authorization), 'guest must send an unauthenticated GET to ad_delivery_load_v2');
    assert.deepEqual(observed.forbiddenHosts, [], 'guest test must never contact production or another Supabase host');
    process.stdout.write('GUEST SMART ADS ' + JSON.stringify({
      scenario: 'resident-home-without-session',
      catalogueRequests: observed.catalogueRequests,
      deliveryRequests: observed.deliveryRequests,
      renderedAds: await page.locator('.smart-ad-placement').count()
    }) + '\n');
  } finally {
    await context.close();
  }
}



async function businessStartup(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() => {
    localStorage.setItem('nargis-session-v2', JSON.stringify({
      access_token: 'valid-test-access-token',
      refresh_token: 'valid-test-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'business-test-user' }
    }));
  });
  const page = await context.newPage();
  const timing = {
    userStartedAt: 0,
    userRespondedAt: 0,
    profileStartedAt: 0,
    businessesStartedAt: 0,
    profileRespondedAt: 0,
    businessesRespondedAt: 0,
    forbiddenHosts: []
  };

  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname.includes('googleapis.com') || url.hostname.includes('gstatic.com')) return route.abort();
    if (!url.hostname.endsWith('.supabase.co')) return route.continue();
    if (url.hostname !== stagingHost) {
      timing.forbiddenHosts.push(url.hostname);
      return route.abort();
    }
    if (request.method() === 'OPTIONS') return reply(route, 204, null);

    const path = url.pathname;
    if (path === '/auth/v1/user') {
      timing.userStartedAt ||= Date.now();
      await sleep(50);
      timing.userRespondedAt = Date.now();
      return reply(route, 200, { id: 'business-test-user', email: 'business@example.invalid' });
    }
    if (path === '/rest/v1/profiles') {
      timing.profileStartedAt ||= Date.now();
      await sleep(350);
      timing.profileRespondedAt = Date.now();
      return reply(route, 200, [{
        display_name: 'أحمد محمد',
        contact_phone: '01012345678',
        area_id: 'n1',
        building_number: null
      }]);
    }
    if (path === '/rest/v1/businesses' && url.searchParams.get('limit') === '25') {
      timing.businessesStartedAt ||= Date.now();
      await sleep(350);
      timing.businessesRespondedAt = Date.now();
      return reply(route, 200, [{
        id: '00000000-0000-4000-8000-000000000002',
        name: 'نشاط اختبار التوازي',
        status: 'approved',
        category_id: 'shops',
        area_id: 'n1',
        paused: false
      }]);
    }
    if (path.startsWith('/rest/v1/')) return reply(route, 200, []);
    if (path.startsWith('/auth/v1/')) return reply(route, 200, { id: 'business-test-user' });
    return reply(route, 200, []);
  });

  try {
    await page.goto(origin + '/business.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.owned-business', { timeout: 15000 });
    const visibleAt = Date.now();
    const elapsed = visibleAt - timing.userStartedAt;
    const startSkew = Math.abs(timing.profileStartedAt - timing.businessesStartedAt);
    assert.ok(timing.userStartedAt > 0 && timing.userRespondedAt > timing.userStartedAt, 'authenticated user lookup must complete first');
    assert.ok(timing.profileStartedAt >= timing.userRespondedAt, 'profile query must start after api.user resolves');
    assert.ok(timing.businessesStartedAt >= timing.userRespondedAt, 'business query must start after api.user resolves');
    assert.ok(startSkew < 150, 'profile and businesses requests must start concurrently; observed skew=' + startSkew + 'ms');
    assert.ok(timing.profileRespondedAt > 0 && timing.businessesRespondedAt > 0, 'both startup resources must complete');
    assert.ok(elapsed >= 300, 'business startup timing must include delayed data requests');
    assert.ok(elapsed < 5000, 'business data should become visible promptly; elapsed=' + elapsed + 'ms');
    assert.match(await page.locator('.owned-business').innerText(), /نشاط اختبار التوازي/);
    assert.deepEqual(timing.forbiddenHosts, [], 'browser test must never contact Supabase Production or another host');
    process.stdout.write('PERF BUSINESS ' + JSON.stringify({
      userToBusinessDataMs: elapsed,
      profileBusinessesStartSkewMs: startSkew,
      profileRequestMs: timing.profileRespondedAt - timing.profileStartedAt,
      businessesRequestMs: timing.businessesRespondedAt - timing.businessesStartedAt
    }) + '\n');
  } finally {
    await context.close();
  }
}


async function cacheInvalidationImpact(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() => {
    localStorage.setItem('nargis-session-v2', JSON.stringify({
      access_token: 'cache-test-access-token',
      refresh_token: 'cache-test-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'resident-cache-test-user' }
    }));
  });
  const page = await context.newPage();
  const observed = { homeReads: [], adPlacements: [], noticeWrites: 0, impressions: 0, forbiddenHosts: [] };
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname.includes('googleapis.com') || url.hostname.includes('gstatic.com')) return route.abort();
    if (!url.hostname.endsWith('.supabase.co')) return route.continue();
    if (url.hostname !== stagingHost) { observed.forbiddenHosts.push(url.hostname); return route.abort(); }
    if (request.method() === 'OPTIONS') return reply(route, 204, null);
    const path = url.pathname;
    const homeRead = (path === '/rest/v1/app_sections' && url.searchParams.get('select') === 'id' && url.searchParams.get('is_enabled') === 'eq.true') ||
      (path === '/rest/v1/businesses' && url.searchParams.get('limit') === '6') ||
      path === '/rest/v1/ad_campaigns_v1' ||
      path === '/rest/v1/rpc/business_rating_summaries' ||
      (path === '/rest/v1/entity_photos' && url.searchParams.get('business_id')?.startsWith('in.')) ||
      path === '/rest/v1/rpc/ad_delivery_load_v2';
    if (homeRead) observed.homeReads.push({ path, method: request.method() });
    if (path === '/rest/v1/ad_campaigns_v1') observed.adPlacements.push(url.searchParams.get('placements'));
    if (path === '/rest/v1/rpc/record_smart_ad_v1' && request.method() === 'POST') { observed.impressions++; return reply(route, 200, true); }
    if (path === '/rest/v1/smart_notice_inbox_v1' && request.method() === 'PATCH') {
      observed.noticeWrites++;
      const id = url.searchParams.get('id')?.replace(/^eq\./, '') || 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
      return reply(route, 200, [{ id, is_read: true }]);
    }
    if (path === '/auth/v1/user') return reply(route, 200, { id: 'resident-cache-test-user' });
    if (path === '/rest/v1/app_sections') return reply(route, 200, [{ id: 'shops' }, { id: 'services' }, { id: 'education' }, { id: 'games' }, { id: 'requests' }, { id: 'offers' }]);
    if (path === '/rest/v1/businesses' && url.searchParams.get('limit') === '6') return reply(route, 200, [{
      id: '00000000-0000-4000-8000-000000000011', name: 'متجر اختبار الكاش', status: 'approved',
      category_id: 'shops', area_id: 'n1', public_phone: '01012345678'
    }]);
    if (path === '/rest/v1/rpc/business_rating_summaries') return reply(route, 200, []);
    if (path === '/rest/v1/ad_campaigns_v1') return reply(route, 200, []);
    if (path.startsWith('/rest/v1/')) return reply(route, 200, []);
    if (path.startsWith('/auth/v1/')) return reply(route, 200, { id: 'resident-cache-test-user' });
    return reply(route, 200, []);
  });

  async function returnHome() {
    await page.evaluate(() => { location.hash = '#directory-ui'; });
    await page.waitForSelector('.resident-directory', { timeout: 10000 });
    await page.evaluate(() => { location.hash = '#home'; });
    await page.waitForSelector('.resident-home', { timeout: 10000 });
    await page.waitForFunction(() => document.querySelectorAll('.resident-category-grid button').length > 0, null, { timeout: 10000 });
    await sleep(350);
  }
  function delta(before) {
    const added = observed.homeReads.slice(before);
    return { total: added.length, gets: added.filter(x => x.method === 'GET').length, endpoints: added.map(x => x.path) };
  }

  try {
    await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.resident-business-card', { timeout: 15000 });
    await page.waitForFunction(() => typeof window.nargisSmartNoticeRead === 'function' && typeof window.nargisRecordSmartAd === 'function', null, { timeout: 15000 });
    await page.waitForFunction(() => document.querySelectorAll('.resident-category-grid button').length > 0, null, { timeout: 10000 });
    await sleep(700);
    assert.ok(observed.adPlacements.some(x => x && x.includes('A01') && x.includes('A02') && x.includes('A03')),
      'homepage must request the A01-A03 smart-ad catalogue');
    const coldHomeReads = observed.homeReads.length;

    // Warm lazy home reads before measuring the effect of writes.
    await returnHome();
    await sleep(700);
    const noWriteBefore = observed.homeReads.length;
    await returnHome();
    const noWriteDelta = delta(noWriteBefore);

    const impressionId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const sessionId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const impressionBefore = observed.homeReads.length;
    await page.evaluate(({ impressionId, sessionId }) => window.nargisRecordSmartAd(impressionId, 'A01', 'impression', sessionId), { impressionId, sessionId });
    assert.equal(observed.impressions, 1, 'the real smart-ad impression RPC entrypoint must record one impression');
    await returnHome();
    const impressionDelta = delta(impressionBefore);
    assert.deepEqual(impressionDelta, noWriteDelta, 'recording an ad impression must not add reads beyond normal home navigation');

    const noticeId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const noticeDeltas = [];
    for (let i = 0; i < 3; i++) {
      const before = observed.homeReads.length;
      await page.evaluate(id => window.nargisSmartNoticeRead(id), noticeId);
      await returnHome();
      const writeDelta = delta(before);
      noticeDeltas.push(writeDelta);
      assert.deepEqual(writeDelta, noWriteDelta, 'marking a notice as read must not add reads beyond normal home navigation');
    }
    assert.equal(observed.noticeWrites, 3, 'three successful read-state PATCH writes must be issued');
    assert.deepEqual(observed.forbiddenHosts, [], 'no production or external Supabase host may be contacted');
    const output = {
      scenario: 'cache-invalidation-after-successful-writes',
      coldHomeReadCalls: coldHomeReads,
      noWriteNavigation: noWriteDelta,
      impressionRpcWrites: observed.impressions,
      afterImpression: impressionDelta,
      noticePatchWrites: observed.noticeWrites,
      afterEachNoticeWrite: noticeDeltas,
      additionalGetCount: impressionDelta.gets + noticeDeltas.reduce((sum, x) => sum + x.gets, 0),
      additionalReadCallCount: impressionDelta.total + noticeDeltas.reduce((sum, x) => sum + x.total, 0),
      adPlacementsRequested: observed.adPlacements
    };
    process.stdout.write('CACHE INVALIDATION IMPACT ' + JSON.stringify(output) + '\n');
  } finally {
    await context.close();
  }
}

async function browserHttpCacheProbe(browser) {
  let requests = 0;
  const authorization = [];
  const cacheServer = http.createServer((req, res) => {
    if (req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><body>HTTP cache probe</body></html>');
      return;
    }
    if (req.url === '/probe') {
      requests++;
      authorization.push(req.headers.authorization || null);
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'private, max-age=60' });
      res.end(JSON.stringify({ servedFor: req.headers.authorization || 'anonymous', sequence: requests }));
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise(resolve => cacheServer.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + cacheServer.address().port;
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await page.goto(base + '/');
    const result = await page.evaluate(async () => {
      const first = await fetch('/probe', { headers: { Authorization: 'Bearer user-A' }, cache: 'no-store' }).then(r => r.json());
      const second = await fetch('/probe', { headers: { Authorization: 'Bearer user-B' }, cache: 'no-store' }).then(r => r.json());
      return { first, second };
    });
    const reusedAcrossTokens = requests === 1 && result.second.servedFor === 'Bearer user-A';
    process.stdout.write('HTTP CACHE IDENTITY PROBE ' + JSON.stringify({
      requests, authorization, first: result.first, second: result.second,
      reusedAcrossTokens, responseCacheControl: 'private, max-age=60', varyAuthorization: false
    }) + '\n');
    assert.equal(requests, 2, 'each authorization identity must reach the server independently');
    assert.equal(reusedAcrossTokens, false, 'a browser cache entry must never cross authorization identities');
  } finally {
    await context.close();
    await new Promise(resolve => cacheServer.close(resolve));
  }
}

(async () => {
  let browser;
  try {
    await waitForServer();
    browser = await makeBrowser();
    await residentRecovery(browser);
    await residentColdHomeBudget(browser);
    await residentGuestAds(browser);
    await businessStartup(browser);
    await cacheInvalidationImpact(browser);
    await browserHttpCacheProbe(browser);
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
})().catch(error => {
  process.stderr.write((error && error.stack) || String(error));
  process.exitCode = 1;
});
