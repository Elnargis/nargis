'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const main = fs.readFileSync('src/main.jsx', 'utf8');
const directory = fs.readFileSync('src/resident-directory-workspace.jsx', 'utf8');
const routes = ['src/resident-routes.jsx', 'src/business-routes.jsx', 'src/control-routes.jsx']
  .map(file => fs.readFileSync(file, 'utf8'));

test('offscreen category artwork uses native lazy loading and async decoding', () => {
  assert.match(main, /function ReferenceCategoryArt\([\s\S]*?loading="lazy" decoding="async"/);
  assert.match(main, /loading="lazy" decoding="async"\/>/);
});

test('directory search remains debounced and results remain paginated', () => {
  assert.match(directory, /setTimeout\(\(\)=>window\.nargisDirectoryPage/);
  assert.match(directory, /const delay=q\.trim\(\)&&q!==previousQuery\.current\?400:0/);
  assert.match(directory, /result\.hasMore/);
});

test('all three role route trees retain route-level lazy loading', () => {
  for (const source of routes) assert.match(source, /React\.lazy|import\(/);
});
