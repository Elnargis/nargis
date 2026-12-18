'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const backend = fs.readFileSync('backend.js', 'utf8');
const reference = fs.readFileSync('reference-ui.js', 'utf8');
const allowlist = backend.match(/function nargisIsReadOnlyRpc\(name\)\{return \[([^\]]+)\]/)?.[1] || '';

test('verified read-only RPCs are eligible for cancellation and idempotent handling', () => {
  for (const rpc of [
    'merchant_ad_campaigns_v1',
    'get_business_directory_sections',
    'v5_admin_access_list',
    'push_public_key_v1',
  ]) {
    assert.match(allowlist, new RegExp(`'${rpc}'`), `${rpc} must be explicitly classified as read-only`);
  }
});

test('business directory membership lookup forwards its AbortSignal', () => {
  assert.match(
    reference,
    /api\.rpc\('get_business_directory_sections',\{p_business_id:id\},\{signal\}\)/
  );
});
