'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('src/main.jsx', 'utf8');

test('lazy route chunks render content skeleton cards while loading', () => {
  assert.ok(source.includes('function RouteChunkSkeleton()'));
  assert.ok(source.includes('ContentSkeleton key={i}'));
  assert.ok(source.includes('React.Suspense fallback={<RouteChunkSkeleton/>}'));
  assert.ok(source.includes('route-chunk-skeleton-grid'));
});

test('resident style preparation uses the same visible skeleton state', () => {
  assert.ok(source.includes("role==='resident'&&!residentStylesReady&&<RouteChunkSkeleton/>"));
});

test('legacy runtime boot failures are visible and recoverable', () => {
  assert.ok(source.includes('const [bootError,setBootError]=useState(false)'));
  assert.ok(source.includes('setBootError(true)'));
  assert.ok(source.includes('تعذر تشغيل التطبيق'));
  assert.ok(source.includes('onClick={()=>location.reload()}'));
});
