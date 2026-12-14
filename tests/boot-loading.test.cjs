'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('src/main.jsx', 'utf8');

test('lazy route chunks render content skeleton cards while loading', () => {
  assert.match(source, /function RouteChunkSkeleton\(\)[\\s\\S]*?ContentSkeleton key=\{i\}/);
  assert.match(source, /React\\.Suspense fallback=\{<RouteChunkSkeleton\\/>\}/);
  assert.match(source, /route-chunk-skeleton-grid/);
});

test('resident style preparation uses the same visible skeleton state', () => {
  assert.match(source, /role==='resident'&&!residentStylesReady&&<RouteChunkSkeleton\\/>/);
});

test('legacy runtime boot failures are visible and recoverable', () => {
  assert.match(source, /const \\[bootError,setBootError\\]=useState\\(false\\)/);
  assert.match(source, /load\\(\\)\\.catch\\(\\(\\) => \\{[\\s\\S]*?setBootError\\(true\\)/);
  assert.match(source, /bootError\\?<main className="smart-page"[\\s\\S]*?تعذر تشغيل التطبيق[\\s\\S]*?location\\.reload\\(\\)/);
});
