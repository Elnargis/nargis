'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const directory = fs.readFileSync('src/resident-directory-workspace.jsx', 'utf8');
const offers = fs.readFileSync('src/resident-offers.jsx', 'utf8');

function resumeHandler(source) {
  const start = source.indexOf('const refreshOnResume=()=>{');
  assert.notEqual(start, -1, 'resume refresh handler must exist');
  const end = source.indexOf('};', start);
  assert.notEqual(end, -1, 'resume refresh handler must terminate');
  return source.slice(start, end + 2);
}

test('directory and offers resume refreshes use successful-load and duplicate-event cooldowns', () => {
  for (const source of [directory, offers]) {
    assert.match(source, /cooldown=lastSuccessfulLoad\.current\?60000:15000/);
    assert.match(source, /now-lastResumeRefresh\.current<1000/);
    assert.match(source, /lastSuccessfulLoad\.current=Date\.now\(\)/);
    assert.match(source, /window\.addEventListener\('focus',refreshOnResume\)/);
    assert.match(source, /document\.addEventListener\('visibilitychange',visible\)/);
    assert.match(source, /window\.addEventListener\('nargis-demo-change',changed\)/);
  }
});

test('resuming the directory refreshes the current page instead of resetting the user to page one', () => {
  const handler = resumeHandler(directory);
  assert.match(handler, /setRefresh\(x=>x\+1\)/);
  assert.doesNotMatch(handler, /setPage\(0\)|nargisDirectoryUpdate/);
  assert.match(directory, /const changed=\(\)=>\{setPage\(0\);window\.nargisDirectoryUpdate\?\.\(\{page:0\}\);setRefresh\(x=>x\+1\);\}/);
});

test('offers resume refreshes the active offers view without changing pagination', () => {
  const handler = resumeHandler(offers);
  assert.match(handler, /setRefresh\(x=>x\+1\)/);
  assert.doesNotMatch(handler, /setPage\(0\)/);
});
