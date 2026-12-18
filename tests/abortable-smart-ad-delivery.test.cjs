'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('reference-ui.js', 'utf8');
const start = source.indexOf('window.nargisSmartAdList=async function');
const end = source.indexOf('window.nargisSmartAdCreative=', start);
const smartAdList = source.slice(start, end);

test('smart ad delivery-load reads receive the active AbortSignal', () => {
  assert.notEqual(start, -1, 'nargisSmartAdList must exist');
  assert.notEqual(end, -1, 'nargisSmartAdList must have a bounded extraction end');
  assert.match(
    smartAdList,
    /api\.rest\('rpc\/ad_delivery_load_v2',[\s\S]*?\},\s*\{signal\}\)/
  );
});

test('smart ad campaign and creative reads share the active AbortSignal', () => {
  assert.match(smartAdList, /api\.rest\('ad_campaigns_v1',[\s\S]*?\},\s*\{signal\}\)/);
  assert.match(smartAdList, /api\.rest\('ad_creatives_v1',[\s\S]*?\},\s*\{signal\}\)/);
});
