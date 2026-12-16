'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const origin = 'http://127.0.0.1:4173';
const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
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

(async () => {
  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch({ headless: true });
    const results = [];
    for (const [role, path, residentCss] of [
      ['resident', '/index.html', true],
      ['business', '/business.html', false],
      ['control', '/control.html', false]
    ]) {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const requested = [];
      page.on('request', request => requested.push(new URL(request.url()).pathname));
      await page.route('https://fonts.googleapis.com/**', route => route.abort());
      await page.route('https://fonts.gstatic.com/**', route => route.abort());
      await page.route('https://tvjghotcgsdzafnkeudn.supabase.co/**', route => route.abort());
      await page.route('**/legacy-runtime.js*', async route => {
        await sleep(450);
        await route.continue();
      });

      await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.body.hasAttribute('data-react-shell-ready'), null, { timeout: 10000 });
      const shell = await page.evaluate(role => {
        const root = document.getElementById('root');
        const main = document.getElementById('main');
        const measure = performance.getEntriesByName('nargis-' + role + '-start-to-react-shell').at(-1);
        return {
          role: document.body.dataset.appRole,
          rootVisible: !!root && getComputedStyle(root).visibility !== 'hidden',
          legacyStillGated: !!main && getComputedStyle(main).visibility === 'hidden',
          shellMs: measure?.duration ?? null
        };
      }, role);
      assert.equal(shell.role, role);
      assert.equal(shell.rootVisible, true, role + ' React root must appear before legacy readiness');
      assert.equal(shell.legacyStillGated, true, role + ' legacy area must remain gated before runtime readiness');
      assert.equal(typeof shell.shellMs, 'number', role + ' shell timing must be recorded');

      await page.waitForFunction(role => performance.getEntriesByName('nargis-' + role + '-start-to-legacy-ready').length > 0, role, { timeout: 15000 });
      await page.waitForFunction(() => !document.body.hasAttribute('data-booting'), null, { timeout: 5000 });
      const legacy = await page.evaluate(role => {
        const measure = performance.getEntriesByName('nargis-' + role + '-start-to-legacy-ready').at(-1);
        return {
          legacyMs: measure?.duration ?? null,
          booting: document.body.hasAttribute('data-booting'),
          mainBusy: document.getElementById('main')?.getAttribute('aria-busy')
        };
      }, role);
      assert.equal(typeof legacy.legacyMs, 'number', role + ' legacy timing must be recorded');
      assert.equal(legacy.booting, false, role + ' boot overlay should finish after legacy readiness');
      const residentRequests = requested.filter(url => /resident-(home|discovery-v2)|startup-community/.test(url));
      assert.equal(residentRequests.length > 0, residentCss, role + ' resident-only CSS request policy');
      results.push({ role, shellMs: Number(shell.shellMs.toFixed(1)), legacyMs: Number(legacy.legacyMs.toFixed(1)), residentCssRequests: residentRequests.length });
      await context.close();
    }
    for (const result of results) process.stdout.write('PERF BROWSER ' + JSON.stringify(result) + '\n');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
})().catch(error => {
  process.stderr.write((error && error.stack) || String(error));
  process.exitCode = 1;
});
