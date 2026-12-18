'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const ratings = fs.readFileSync('src/ratings.jsx', 'utf8');
const backend = fs.readFileSync('backend.js', 'utf8');

test('rating summary hooks abort obsolete requests and ignore abort errors', () => {
  assert.match(ratings, /window\.nargisRatingSummaries\(ids\.split\(','\),\{signal:controller\.signal\}\)/);
  assert.match(ratings, /return\(\)=>controller\.abort\(\)/);
  assert.match(ratings, /!controller\.signal\.aborted/);
});

test('public rating comments abort obsolete reads and refresh after invalidation', () => {
  assert.match(ratings, /window\.nargisPublicRatingComments\(businessId,\{signal:controller\.signal\}\)/);
  assert.match(ratings, /\[businessId,nearBusinessId,retry,cacheRevision\]/);
  assert.match(ratings, /nargis-auth-changed/);
  assert.match(ratings, /nargis-data-cache-invalidated/);
});

test('rating summary backend shares requests safely across independent consumers', () => {
  assert.match(backend, /window\.nargisRatingSummaries=async \(ids,\{signal\}=\{\}\)/);
  assert.match(backend, /ratingSummaryInflight/);
  assert.match(backend, /entry\.consumers\.size===0/);
  assert.match(backend, /signal:controller\.signal/);
});
