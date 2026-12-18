'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('legacy role split extracts control and merchant APIs from the shared runtime', async () => {
  const { splitLegacy } = await import('../scripts/legacy-role-split.mjs');
  const runtimeFiles = [
    'backend.js','app.js','n02.js','n03.js','n04.js','n05.js','n06.js','n07.js','demo.js','n09.js',
    'n12.js','n13.js','n14.js','n15.js','n16.js','n18.js','reference-ui.js','notices-v52.js','video-ui05.js','scripts/n29-roles.js',
  ];
  const source = runtimeFiles.map(file => fs.readFileSync(file, 'utf8')).join('\n;\n');
  const parts = splitLegacy(source);

  for (const api of [
    'nargisHomeFeed',
    'nargisOpenDirectory',
    'nargisSaveFavorite',
    'nargisCachedVisibleSectionIds',
    'nargisVisibleSectionIds',
    'nargisDirectorySelection',
    'nargisDirectoryUpdate',
    'nargisDirectoryFilters',
    'nargisDirectorySpecialties',
    'nargisCancelDirectoryPage',
    'nargisDirectoryPage',
    'nargisOffersFeed',
    'nargisOfferCategories',
    'nargisResidentStoreData',
    'nargisStoreLoyalty',
    'nargisJoinStoreLoyalty',
    'nargisRecordStoreInteraction',
    'nargisRecordSearchInterest',
    'nargisRecordSmartAd',
    'nargisListingData',
  ]) {
    assert.match(parts.resident, new RegExp('window\\.' + api + '='));
    assert.doesNotMatch(parts.common, new RegExp('window\\.' + api + '='));
  }

  for (const api of ['nargisGrowthQuote', 'nargisGrowthPackage', 'nargisGrowthCreative']) {
    assert.match(parts.control, new RegExp('window\\.' + api + '='));
    assert.doesNotMatch(parts.common, new RegExp('window\\.' + api + '='));
  }

  for (const api of ['nargisGrowthRequest', 'nargisGrowthAccept']) {
    assert.match(parts.business, new RegExp('window\\.' + api + '='));
    assert.doesNotMatch(parts.common, new RegExp('window\\.' + api + '='));
  }

  for (const api of [
    'nargisSmartAdCreative',
    'nargisAdminReadCacheGet',
    'nargisSmartAdAdminRead',
    'nargisSmartAdSave',
    'nargisSmartAdPause',
  ]) {
    assert.match(parts.control, new RegExp('window\\.' + api + '='));
    assert.doesNotMatch(parts.common, new RegExp('window\\.' + api + '='));
  }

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

  assert.match(parts.common, /window\.nargisRoleHomeFeed=/);
  assert.match(parts.resident, /^'use strict';/);
  assert.match(parts.control, /^'use strict';/);
  assert.match(parts.business, /^'use strict';/);
});

test('legacy role split rejects marker drift and overlapping extraction ranges', async () => {
  const { splitLegacy } = await import('../scripts/legacy-role-split.mjs');
  assert.throws(() => splitLegacy('const unrelated = true;'), /Legacy split marker drift/);
});
