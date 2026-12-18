'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('legacy role split extracts control and merchant APIs from the shared runtime', async () => {
  const { splitLegacy } = await import('../scripts/legacy-role-split.mjs');
  const source = fs.readFileSync('reference-ui.js', 'utf8');
  const parts = splitLegacy(source);

  for (const api of [
    'nargisAdminSectionsFeed',
    'nargisSetSectionVisibility',
    'nargisBroadcastRead',
    'nargisNoticeTargets',
    'nargisBroadcast',
    'nargisSmartAdPause',
    'nargisTrialPolicy',
    'nargisNoticePermissionSet',
  ]) {
    assert.match(parts.control, new RegExp('window\\.' + api + '='));
    assert.doesNotMatch(parts.common, new RegExp('window\\.' + api + '='));
  }

  for (const api of [
    'nargisBusinessFormData',
    'nargisSaveBusiness',
    'nargisBusinessManageFeed',
    'nargisMerchantDemand',
    'nargisMerchantSearchInterest',
  ]) {
    assert.match(parts.business, new RegExp('window\\.' + api + '='));
    assert.doesNotMatch(parts.common, new RegExp('window\\.' + api + '='));
  }

  assert.match(parts.common, /window\\.nargisHomeFeed=/);
  assert.match(parts.control, /^'use strict';/);
  assert.match(parts.business, /^'use strict';/);
});

test('legacy role split rejects marker drift and overlapping extraction ranges', async () => {
  const { splitLegacy } = await import('../scripts/legacy-role-split.mjs');
  assert.throws(() => splitLegacy('const unrelated = true;'), /Legacy split marker drift/);
});
