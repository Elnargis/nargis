'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const headers = fs.readFileSync('_headers', 'utf8');
const html = ['index.html', 'business.html', 'control.html']
  .map(file => fs.readFileSync(file, 'utf8'));

test('hashed Vite chunks receive long-lived immutable browser caching', () => {
  assert.match(headers, /\/build\/\*[\s\S]*?Cache-Control: public, max-age=31536000, immutable/);
});

test('stable public images receive bounded caching with stale revalidation', () => {
  assert.match(headers, /\/assets\/\*[\s\S]*?Cache-Control: public, max-age=86400, stale-while-revalidate=604800/);
});

test('versioned legacy runtime assets can be cached independently by their version query', () => {
  for (const file of ['legacy-runtime.js', 'legacy-business.js', 'legacy-control.js']) {
    assert.match(headers, new RegExp(file.replace('.', '\\\.') + '[\\s\\S]*?max-age=31536000, immutable'));
  }
});

test('service worker and entry HTML always revalidate', () => {
  assert.match(headers, /\/sw\.js[\s\S]*?no-cache, no-store, must-revalidate/);
  assert.match(headers, /\/\*[\s\S]*?Cache-Control: no-cache/);
});

test('unused external Google Fonts preconnects are absent from all role entry points', () => {
  for (const source of html) {
    assert.doesNotMatch(source, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
  }
});
