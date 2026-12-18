'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const origin = 'http://127.0.0.1:4175';
const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4175', '--strictPort'], {
  stdio: 'ignore',
  env: process.env
});
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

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

async function inspectRole(browser, role, path) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: 200 * 1024, uploadThroughput: 94 * 1024, connectionType: 'cellular4g' });
  const requested = [];
  page.on('request', request => requested.push(new URL(request.url()).pathname));
  await page.addInitScript(() => {
    // Merchant route profiling is an authenticated-user scenario. Supply a local-only
    // synthetic session so the shell does not correctly redirect this test to #account.
    if (location.pathname === '/business.html') {
      localStorage.setItem('nargis-session-v2', JSON.stringify({
        access_token: 'synthetic-role-performance-access',
        refresh_token: 'synthetic-role-performance-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: '00000000-0000-4000-8000-000000000093' }
      }));
    }
    // Intercept the real role-feed function at assignment time. This keeps the
    // React rendering measurement deterministic without contacting any backend.
    let feed;
    Object.defineProperty(window, 'nargisRoleHomeFeed', {
      configurable: true,
      get() { return feed; },
      set(value) {
        feed = async roleName => {
          if (roleName === 'business') {
            window.__businessFeedStartedAt = performance.now();
            await new Promise(resolve => setTimeout(resolve, 350));
            const result = { state: 'ready', businesses: [{ id: '11111111-1111-4111-8111-111111111111', name: 'نشاط تجريبي للاختبار', status: 'approved', paused: false, area: 'الحي الأول', category: 'مطاعم' }] };
            window.__businessFeedResolvedAt = performance.now();
            return result;
          }
          if (roleName !== 'control') return value(roleName);
          window.__adminFeedCalls = (window.__adminFeedCalls || 0) + 1;
          window.__adminFeedStartedAt = performance.now();
          await new Promise(resolve => setTimeout(resolve, 350));
          const result = {
            state: 'ready',
            total: 4,
            queue: { businesses: 2, catalog_items: 0, offers: 1, community_posts: 0, request_replies: 0, business_verifications: 0, reports: 1, moderation_appeals: 0, account_requests: 0, entity_photos: 0 }
          };
          window.__adminFeedResolvedAt = performance.now();
          return result;
        };
      }
    });
    let broadcastRead,smartAdsRead;
    Object.defineProperty(window,'nargisBroadcastRead',{configurable:true,get(){return broadcastRead;},set(){broadcastRead=async()=>{
      window.__broadcastFeedCalls=(window.__broadcastFeedCalls||0)+1;window.__broadcastFeedStartedAt=performance.now();
      await new Promise(resolve=>setTimeout(resolve,350));window.__broadcastFeedResolvedAt=performance.now();
      return {state:'ready',categories:[],history:[],permissions:{can_manage:true,can_send:true,members:[]},stats:[]};
    }}});
    Object.defineProperty(window,'nargisSmartAdAdminRead',{configurable:true,get(){return smartAdsRead;},set(){smartAdsRead=async()=>{
      window.__smartAdsFeedCalls=(window.__smartAdsFeedCalls||0)+1;window.__smartAdsFeedStartedAt=performance.now();
      await new Promise(resolve=>setTimeout(resolve,350));window.__smartAdsFeedResolvedAt=performance.now();
      return {state:'ready',rows:[],stats:[]};
    }}});
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname.includes('googleapis.com') || url.hostname.includes('gstatic.com')) return route.abort();
    if (url.hostname.endsWith('.supabase.co')) return route.abort();
    return route.continue();
  });

  await page.coverage.startCSSCoverage({ resetOnNavigation: false });
  try {
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    const roleEntryLoaded = requested.some(url => url.includes('/build/'+role+'-') && url.endsWith('.js'));
    assert.equal(roleEntryLoaded, true, role+' HTML must load its dedicated React entry chunk');
    await page.waitForFunction(() => document.body.hasAttribute('data-react-shell-ready'), null, { timeout: 10000 });
    await page.waitForFunction(() => document.body.dataset.appRole && !document.body.hasAttribute('data-booting'), null, { timeout: 15000 });
    const activeRoleRoutesLoaded = requested.some(url => url.includes('/build/'+role+'-routes-') && url.endsWith('.js'));
    assert.equal(activeRoleRoutesLoaded, true, role+' route module must load for its own application');
    for (const otherRole of ['resident','business','control'].filter(value => value !== role)) {
      assert.equal(requested.some(url => url.includes('/build/'+otherRole+'-routes-') && url.endsWith('.js')), false, otherRole+' route module must not load in '+role);
    }

    let residentHomeChunkLoaded = null;
    let smartNavigationUiLoaded = null;
    let businessHomeChunkLoaded = null;
    let controlHomeChunkLoaded = null;
    let residentDirectoryLoadedBeforeRoute = null;
    let residentDirectoryLoadedOnRoute = null;
    let residentStoreLoadedBeforeRoute = null;
    let residentStoreLoadedOnRoute = null;
    if (role === 'resident') {
      await page.waitForSelector('.resident-home', { timeout: 10000 });
      const legacyHomeAdsChunkLoaded = requested.some(url => url.includes('smart-navigation') && url.endsWith('.js'));
      assert.equal(legacyHomeAdsChunkLoaded, false, 'legacy HomeAds code must not load on the resident home after SmartPlacement migration');
      const smartAdsUiLoaded = requested.some(url => url.includes('smart-ads-ui') && url.endsWith('.js'));
      assert.equal(smartAdsUiLoaded, true, 'resident SmartPlacement UI must load for the resident home');
      residentHomeChunkLoaded = requested.some(url => url.includes('resident-home-workspace') && url.endsWith('.js'));
      assert.equal(residentHomeChunkLoaded, true, 'resident home workspace must load for the resident application');
      residentStoreLoadedBeforeRoute = requested.some(url => url.includes('resident-store-workspace') && url.endsWith('.js'));
      assert.equal(residentStoreLoadedBeforeRoute, false, 'resident store workspace must wait until a store route opens');
      residentDirectoryLoadedBeforeRoute = requested.some(url => url.includes('resident-directory-workspace') && url.endsWith('.js'));
      assert.equal(residentDirectoryLoadedBeforeRoute, false, 'resident directory workspace must wait until its route opens');
    } else {
      await page.waitForSelector('.role-home', { timeout: 10000 });
      smartNavigationUiLoaded = requested.some(url => url.includes('smart-navigation') && url.endsWith('.js'));
      assert.equal(smartNavigationUiLoaded, false, 'resident navigation UI must not load in business or control');
      residentHomeChunkLoaded = requested.some(url => url.includes('resident-home-workspace') && url.endsWith('.js'));
      assert.equal(residentHomeChunkLoaded, false, 'resident home workspace must not load in business or control applications');
    }

    let adminData = null;
    let residentMaintenanceLoadedBeforeRoute = null;
    let residentMaintenanceLoadedOnRoute = null;
    let residentOffersLoadedBeforeRoute = null;
    let residentOffersLoadedOnRoute = null;
    let businessWorkspaceLoadedBeforeRoute = null;
    let businessWorkspaceLoadedOnRoute = null;
    if (role === 'resident') {
      residentMaintenanceLoadedBeforeRoute = requested.some(url => /resident-maintenance.*\.js$/.test(url));
      assert.equal(residentMaintenanceLoadedBeforeRoute, false, 'resident maintenance chunk must not load on the resident home route');
      await page.evaluate(() => {
        window.nargisVisibleSectionIds = async () => ['services'];
        location.hash = '#maintenance-ui';
      });
      await page.waitForSelector('[data-react-maintenance="true"]', { timeout: 10000 });
      residentMaintenanceLoadedOnRoute = requested.some(url => /resident-maintenance.*\.js$/.test(url));
      assert.equal(residentMaintenanceLoadedOnRoute, true, 'resident maintenance chunk must load only when the maintenance route opens');
      residentOffersLoadedBeforeRoute = requested.some(url => /resident-offers.*\.js$/.test(url));
      assert.equal(residentOffersLoadedBeforeRoute, false, 'resident offers chunk must not load before the offers route opens');
      await page.evaluate(() => { location.hash = '#offers-ui'; });
      await page.waitForSelector('.resident-offers', { timeout: 10000 });
      residentOffersLoadedOnRoute = requested.some(url => /resident-offers.*\.js$/.test(url));
      assert.equal(residentOffersLoadedOnRoute, true, 'resident offers chunk must load when the offers route opens');
    }

    if (role === 'business') {
      await page.waitForSelector('.owned-business', { timeout: 10000 });
      const businessData = await page.evaluate(() => ({ feedStartedAt: window.__businessFeedStartedAt, feedResolvedAt: window.__businessFeedResolvedAt, dataVisibleAt: performance.now(), cardDisplay: getComputedStyle(document.querySelector('.owned-business')).display, shortcutsDisplay: getComputedStyle(document.querySelector('.role-home-shortcuts')).display, addAction: document.querySelector('.merchant-page-heading>a')?.textContent?.trim(), scrollWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth }));
      businessData.feedToDataVisibleMs = Number((businessData.dataVisibleAt - businessData.feedStartedAt).toFixed(1));
      businessData.pageLoadToDataVisibleMs = Number(businessData.dataVisibleAt.toFixed(1));
      assert.equal(businessData.cardDisplay, 'grid', 'business activity must be a grid card at 360px');
      assert.equal(businessData.shortcutsDisplay, 'grid', 'business shortcuts must use a grid at 360px');
      assert.equal(businessData.addAction, 'إضافة نشاط', 'add activity action belongs in the section heading');
      assert.ok(businessData.scrollWidth <= businessData.viewportWidth + 2, 'business page must not overflow horizontally at 360px');
      assert.ok(businessData.pageLoadToDataVisibleMs < 3000, 'business primary data must render within 3 seconds on simulated 4G: ' + businessData.pageLoadToDataVisibleMs);
      process.stdout.write('PERF BUSINESS DATA ' + JSON.stringify(businessData) + '\\n');
      businessHomeChunkLoaded = requested.some(url => url.includes('business-home-workspace') && url.endsWith('.js'));
      controlHomeChunkLoaded = requested.some(url => url.includes('control-home-workspace') && url.endsWith('.js'));
      assert.equal(businessHomeChunkLoaded, true, 'business home workspace must load for the business application');
      assert.equal(controlHomeChunkLoaded, false, 'control home workspace must not load in the business application');
      businessWorkspaceLoadedBeforeRoute = requested.some(url => /business-workspace/.test(url));
      assert.equal(businessWorkspaceLoadedBeforeRoute, false, 'business workspace chunk must not load on the business home route');
      await page.evaluate(() => { location.hash = '#business/new'; });
      await page.waitForSelector('.business-form-page', { timeout: 10000 });
      businessWorkspaceLoadedOnRoute = requested.some(url => /business-workspace/.test(url));
      assert.equal(businessWorkspaceLoadedOnRoute, true, 'business workspace chunk must load when a business form route opens');
      await page.evaluate(() => { location.hash = '#manage/profile-check'; });
      await page.waitForSelector('.business-manage-page', { timeout: 10000 });
    }

    if (role === 'control') {
      controlHomeChunkLoaded = requested.some(url => url.includes('control-home-workspace') && url.endsWith('.js'));
      businessHomeChunkLoaded = requested.some(url => url.includes('business-home-workspace') && url.endsWith('.js'));
      assert.equal(controlHomeChunkLoaded, true, 'control home workspace must load for the control application');
      assert.equal(businessHomeChunkLoaded, false, 'business home workspace must not load in the control application');
      await page.waitForSelector('.control-live-total', { timeout: 10000 });
      const queueLayout = await page.evaluate(() => ({ display: getComputedStyle(document.querySelector('.control-queue-grid')).display, cardDisplay: getComputedStyle(document.querySelector('.control-queue')).display, scrollWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth }));
      assert.equal(queueLayout.display, 'grid', 'admin moderation queue must be a grid at 360px');
      assert.equal(queueLayout.cardDisplay, 'grid', 'admin moderation items must be separate cards at 360px');
      assert.ok(queueLayout.scrollWidth <= queueLayout.viewportWidth + 2, 'admin page must not overflow horizontally at 360px');
      adminData = await page.evaluate(() => ({
        feedStartedAt: window.__adminFeedStartedAt,
        feedResolvedAt: window.__adminFeedResolvedAt,
        dataVisibleAt: performance.now(),
        visibleTotal: document.querySelector('.control-live-total b')?.textContent || null,
        visibleQueueCards: document.querySelectorAll('.control-queue-grid .control-queue').length,
        openAction: document.querySelector('.control-queue-open')?.textContent?.trim(),
        openActionWhiteSpace: getComputedStyle(document.querySelector('.control-queue-open')).whiteSpace
      }));
      assert.equal(adminData.visibleTotal, '٤', 'admin summary should render the returned queue total');
      assert.equal(adminData.visibleQueueCards, 10, 'all counted admin moderation queues should render');
       assert.equal(adminData.openAction, 'فتح القائمة', 'each queue card must expose its open action');
       assert.equal(adminData.openActionWhiteSpace, 'nowrap', 'the open action must not wrap on mobile');
      assert.ok(adminData.feedStartedAt > 0 && adminData.feedResolvedAt >= adminData.feedStartedAt, 'admin feed timing should be captured');
      adminData.feedToDataVisibleMs = Number((adminData.dataVisibleAt - adminData.feedStartedAt).toFixed(1));
      adminData.pageLoadToDataVisibleMs = Number(adminData.dataVisibleAt.toFixed(1));
      adminData.feedExecutionMs = Number((adminData.feedResolvedAt - adminData.feedStartedAt).toFixed(1));
      assert.ok(adminData.feedToDataVisibleMs >= 300, 'admin data timing must include the controlled 350ms feed delay');
      assert.ok(adminData.feedToDataVisibleMs < 5000, 'admin data should render promptly');
      assert.ok(adminData.pageLoadToDataVisibleMs < 3000, 'admin primary data must render within 3 seconds on simulated 4G: ' + adminData.pageLoadToDataVisibleMs);
       const repeatedOpenTimes=[];
       for(let visit=0;visit<20;visit++){
         const started=Date.now();
         await page.evaluate(()=>{location.hash='#account'});
         await page.waitForSelector('.control-live-total',{state:'detached',timeout:1000});
         await sleep(60);
         await page.evaluate(()=>{location.hash='#admin-center'});
         await page.waitForSelector('.control-live-total',{timeout:1500});
         repeatedOpenTimes.push(Date.now()-started);
       }
       const repeatedOpen=await page.evaluate(()=>({feedCalls:window.__adminFeedCalls||0,total:document.querySelector('.control-live-total b')?.textContent||null,queueCards:document.querySelectorAll('.control-queue-grid .control-queue').length}));
       assert.equal(repeatedOpen.feedCalls,21,'initial admin load plus 20 returns must each trigger a background refresh');
       assert.equal(repeatedOpen.total,'٤','cached admin summary remains available after every return');
       assert.equal(repeatedOpen.queueCards,10,'cached moderation queue remains complete after every return');
       assert.ok(Math.max(...repeatedOpenTimes)<1500,'each cached return must avoid a second data wait: '+JSON.stringify(repeatedOpenTimes));
       adminData.repeatedOpenMaxMs=Math.max(...repeatedOpenTimes);
       adminData.repeatedOpenFeedCalls=repeatedOpen.feedCalls;
       await page.evaluate(()=>{window.__broadcastRouteStartedAt=performance.now();location.hash='#broadcast-admin'});
       await page.waitForSelector('.smart-campaign-editor',{timeout:10000});
       const broadcastTiming=await page.evaluate(()=>({routeStarted:window.__broadcastRouteStartedAt,started:window.__broadcastFeedStartedAt,resolved:window.__broadcastFeedResolvedAt,visible:performance.now(),calls:window.__broadcastFeedCalls||0}));
       broadcastTiming.pageLoadToDataVisibleMs=Number((broadcastTiming.visible-broadcastTiming.routeStarted).toFixed(1));
       broadcastTiming.feedToDataVisibleMs=Number((broadcastTiming.visible-broadcastTiming.started).toFixed(1));
       assert.equal(broadcastTiming.calls,1,'notification center performs one bounded read load');
       assert.ok(broadcastTiming.pageLoadToDataVisibleMs<3000,'notification center data must render within 3 seconds: '+broadcastTiming.pageLoadToDataVisibleMs);
       await page.evaluate(()=>{location.hash='#admin-center'});
       await page.waitForSelector('.control-live-total',{timeout:5000});
       await page.evaluate(()=>{window.__smartAdsRouteStartedAt=performance.now();location.hash='#ads-admin'});
       await page.waitForSelector('.studio-summary',{timeout:10000});
       const smartAdsTiming=await page.evaluate(()=>({routeStarted:window.__smartAdsRouteStartedAt,started:window.__smartAdsFeedStartedAt,resolved:window.__smartAdsFeedResolvedAt,visible:performance.now(),calls:window.__smartAdsFeedCalls||0}));
       smartAdsTiming.pageLoadToDataVisibleMs=Number((smartAdsTiming.visible-smartAdsTiming.routeStarted).toFixed(1));
       smartAdsTiming.feedToDataVisibleMs=Number((smartAdsTiming.visible-smartAdsTiming.started).toFixed(1));
       assert.equal(smartAdsTiming.calls,1,'smart ads center performs one bounded read load');
       assert.ok(smartAdsTiming.pageLoadToDataVisibleMs<3000,'smart ads data must render within 3 seconds: '+smartAdsTiming.pageLoadToDataVisibleMs);
       adminData.broadcastPageLoadMs=broadcastTiming.pageLoadToDataVisibleMs;
       adminData.smartAdsPageLoadMs=smartAdsTiming.pageLoadToDataVisibleMs;
    }

    await sleep(150);
    const coverage = await page.coverage.stopCSSCoverage();
    const css = coverage.map(entry => {
      const used = entry.ranges.reduce((sum, range) => sum + range.end - range.start, 0);
      return { url: entry.url, bytes: Buffer.byteLength(entry.text), usedBytes: Math.round(used), unusedBytes: Math.max(0, Buffer.byteLength(entry.text) - Math.round(used)) };
    }).filter(entry => entry.bytes > 0);
    const totalBytes = css.reduce((sum, entry) => sum + entry.bytes, 0);
    const usedBytes = css.reduce((sum, entry) => sum + entry.usedBytes, 0);
    let residentDiscoveryCssLoadedOnRoute = null;
    if (role === 'resident') {
      await page.evaluate(() => { location.hash = '#directory-ui'; });
      await page.waitForSelector('.resident-directory', { timeout: 10000 });
      await page.waitForSelector('.resident-directory', { timeout: 10000 });
      residentDirectoryLoadedOnRoute = requested.some(url => url.includes('resident-directory-workspace') && url.endsWith('.js'));
      assert.equal(residentDirectoryLoadedOnRoute, true, 'resident directory workspace must load when its route opens');
      const storeChunkRequest = page.waitForRequest(request => request.url().includes('resident-store-workspace') && request.url().endsWith('.js'));
      await page.evaluate(() => { location.hash = '#store/11111111-1111-4111-8111-111111111111'; });
      await storeChunkRequest;
      residentStoreLoadedOnRoute = requested.some(url => url.includes('resident-store-workspace') && url.endsWith('.js'));
      assert.equal(residentStoreLoadedOnRoute, true, 'resident store workspace must load when a store route opens');
      residentDiscoveryCssLoadedOnRoute = requested.some(url => /resident-discovery-v2/.test(url));
      assert.equal(residentDiscoveryCssLoadedOnRoute, true, 'directory CSS must load when the directory route opens');
    }
    const jsResources = await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(entry => entry.initiatorType === 'script' || /\.js(?:\?|$)/.test(entry.name))
      .map(entry => ({ name: new URL(entry.name).pathname, transferSize: entry.transferSize || 0, durationMs: Number(entry.duration.toFixed(1)) })));
    assert.equal(requested.some(url => /supabase\.co/.test(url)), false, 'browser profiling must not contact any Supabase host');
    const result = {
      role,
      cssFiles: css.length,
      cssBytes: totalBytes,
      cssUsedBytes: usedBytes,
      cssUnusedBytes: Math.max(0, totalBytes - usedBytes),
      cssByFile: css.map(({ url, bytes, usedBytes, unusedBytes }) => ({ file: new URL(url).pathname.split('/').pop(), bytes, usedBytes, unusedBytes })),
      jsResources,
      residentDiscoveryCssLoadedOnRoute,
      residentDirectoryLoadedBeforeRoute,
      residentDirectoryLoadedOnRoute,
      residentStoreLoadedBeforeRoute,
      residentStoreLoadedOnRoute,
      residentMaintenanceLoadedBeforeRoute,
      residentMaintenanceLoadedOnRoute,
      residentOffersLoadedBeforeRoute,
      residentOffersLoadedOnRoute,
      residentHomeChunkLoaded,
      roleEntryLoaded,
      smartNavigationUiLoaded,
      businessHomeChunkLoaded,
      controlHomeChunkLoaded,
      businessWorkspaceLoadedBeforeRoute,
      businessWorkspaceLoadedOnRoute,
      adminData
    };
    process.stdout.write('PERF ROLE ' + JSON.stringify(result) + '\n');
    return result;
  } finally {
    await context.close();
  }
}

(async () => {
  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch({ headless: true });
    const results = [];
    for (const [role, path] of [
      ['resident', '/index.html'],
      ['business', '/business.html'],
      ['control', '/control.html']
    ]) results.push(await inspectRole(browser, role, path));
    const control = results.find(result => result.role === 'control');
    assert.ok(control.adminData.feedToDataVisibleMs >= 300, 'admin startup measurement must reach visible data, not only the React shell');
    process.stdout.write('PERF ROLE SUMMARY ' + JSON.stringify(results.map(({ role, cssBytes, cssUsedBytes, cssUnusedBytes }) => ({ role, cssBytes, cssUsedBytes, cssUnusedBytes }))) + '\n');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
})().catch(error => {
  process.stderr.write((error && error.stack) || String(error));
  process.exitCode = 1;
});
