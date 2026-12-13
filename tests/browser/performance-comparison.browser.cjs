'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const roles = [
  ['resident', '/index.html'],
  ['business', '/business.html'],
  ['control', '/control.html']
];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function mime(file) {
  const ext = path.extname(file).toLowerCase();
  return ({
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json'
  })[ext] || 'application/octet-stream';
}

async function serve(root, port) {
  const base = path.resolve(root);
  assert.ok(fs.existsSync(path.join(base, 'index.html')), 'build directory must contain index.html: ' + base);
  const server = http.createServer((req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
    catch { res.writeHead(400).end(); return; }
    const file = path.resolve(base, '.' + pathname);
    if (file !== base && !file.startsWith(base + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, {
      'content-type': mime(file),
      'cache-control': 'no-store',
      'access-control-allow-origin': '*'
    });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return { server, origin: 'http://127.0.0.1:' + port };
}

async function measure(browser, origin, role, pagePath) {
  const context = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 80,
    downloadThroughput: 200 * 1024,
    uploadThroughput: 94 * 1024,
    connectionType: 'cellular4g'
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.route(/https:\/\/[^/]+\.supabase\.co\/.*/, route => route.abort());

  const startedAt = Date.now();
  await page.goto(origin + pagePath, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => document.body.hasAttribute('data-react-shell-ready'), null, { timeout: 20000 });
  await page.waitForFunction(() => !document.body.hasAttribute('data-booting'), null, { timeout: 25000 });
  await sleep(300);

  const result = await page.evaluate(roleName => {
    const nav = performance.getEntriesByType('navigation')[0];
    const paints = performance.getEntriesByType('paint');
    const resources = performance.getEntriesByType('resource');
    const shell = performance.getEntriesByName('nargis-' + roleName + '-start-to-react-shell').at(-1);
    const legacy = performance.getEntriesByName('nargis-' + roleName + '-start-to-legacy-ready').at(-1);
    const lcp = performance.getEntriesByType('largest-contentful-paint').at(-1);
    const total = key => resources.reduce((sum, item) => sum + (Number(item[key]) || 0), 0);
    return {
      shellMs: shell ? shell.duration : null,
      legacyReadyMs: legacy ? legacy.duration : null,
      domContentLoadedMs: nav ? nav.domContentLoadedEventEnd : null,
      loadMs: nav ? nav.loadEventEnd : null,
      fcpMs: paints.find(item => item.name === 'first-contentful-paint')?.startTime ?? null,
      lcpMs: lcp?.startTime ?? null,
      transferBytes: total('transferSize'),
      encodedBytes: total('encodedBodySize'),
      jsBytes: resources.filter(item => /\.js(?:\?|$)/.test(item.name)).reduce((sum, item) => sum + (Number(item.encodedBodySize) || 0), 0),
      cssBytes: resources.filter(item => /\.css(?:\?|$)/.test(item.name)).reduce((sum, item) => sum + (Number(item.encodedBodySize) || 0), 0),
      resourceCount: resources.length
    };
  }, role);
  result.wallMs = Date.now() - startedAt;
  assert.equal(typeof result.shellMs, 'number', role + ' shell timing missing');
  assert.equal(typeof result.legacyReadyMs, 'number', role + ' legacy readiness timing missing');
  await context.close();
  return result;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

(async () => {
  const baselineDir = process.argv[2];
  const candidateDir = process.argv[3];
  assert.ok(baselineDir && candidateDir, 'usage: node performance-comparison.browser.cjs <baseline-dist> <candidate-dist>');
  const baselineServer = await serve(baselineDir, 4180);
  const candidateServer = await serve(candidateDir, 4181);
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const rows = [];
    for (const [role, pagePath] of roles) {
      for (const [variant, origin] of [['main-baseline', baselineServer.origin], ['performance-branch', candidateServer.origin]]) {
        const samples = [];
        for (let iteration = 0; iteration < 3; iteration++) {
          samples.push(await measure(browser, origin, role, pagePath));
        }
        const keys = ['shellMs', 'legacyReadyMs', 'domContentLoadedMs', 'loadMs', 'fcpMs', 'lcpMs', 'transferBytes', 'encodedBytes', 'jsBytes', 'cssBytes', 'resourceCount'];
        const summary = { role, variant, iterations: samples.length };
        for (const key of keys) {
          const valid = samples.map(sample => sample[key]).filter(value => typeof value === 'number' && Number.isFinite(value));
          summary[key] = valid.length ? Number(median(valid).toFixed(2)) : null;
        }
        rows.push(summary);
      }
    }

    const comparisons = roles.map(([role]) => {
      const before = rows.find(row => row.role === role && row.variant === 'main-baseline');
      const after = rows.find(row => row.role === role && row.variant === 'performance-branch');
      const delta = key => {
        if (typeof before[key] !== 'number' || typeof after[key] !== 'number' || before[key] === 0) return null;
        return Number((((after[key] - before[key]) / before[key]) * 100).toFixed(1));
      };
      return {
        role,
        baseline: before,
        candidate: after,
        changePercent: {
          shellMs: delta('shellMs'),
          legacyReadyMs: delta('legacyReadyMs'),
          fcpMs: delta('fcpMs'),
          lcpMs: delta('lcpMs'),
          transferBytes: delta('transferBytes'),
          jsBytes: delta('jsBytes'),
          cssBytes: delta('cssBytes')
        }
      };
    });

    const report = {
      generatedAt: new Date().toISOString(),
      environment: {
        viewport: '360x800',
        network: 'simulated 4G: 80ms RTT, 200 KiB/s down, 94 KiB/s up',
        cpu: '4x slowdown',
        iterationsPerRoleAndVariant: 3,
        backend: 'Supabase and external font requests blocked; frontend startup only'
      },
      rows,
      comparisons
    };
    const output = path.join(process.env.GITHUB_WORKSPACE || process.cwd(), 'nargis-performance-comparison.json');
    fs.writeFileSync(output, JSON.stringify(report, null, 2));
    for (const item of comparisons) {
      process.stdout.write('PERF BEFORE AFTER ' + JSON.stringify({
        role: item.role,
        beforeShellMs: item.baseline.shellMs,
        afterShellMs: item.candidate.shellMs,
        shellChangePercent: item.changePercent.shellMs,
        beforeLegacyMs: item.baseline.legacyReadyMs,
        afterLegacyMs: item.candidate.legacyReadyMs,
        legacyChangePercent: item.changePercent.legacyReadyMs,
        beforeTransferBytes: item.baseline.transferBytes,
        afterTransferBytes: item.candidate.transferBytes,
        transferChangePercent: item.changePercent.transferBytes
      }) + '\n');
    }
    process.stdout.write('PERF COMPARISON REPORT ' + output + '\n');
  } finally {
    if (browser) await browser.close();
    await Promise.all([baselineServer, candidateServer].map(({ server }) => new Promise(resolve => server.close(resolve))));
  }
})().catch(error => {
  process.stderr.write((error && error.stack) || String(error));
  process.exitCode = 1;
});
