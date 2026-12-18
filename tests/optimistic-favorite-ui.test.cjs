'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('src/resident-catalog-shared.jsx', 'utf8');
const saveStart = source.indexOf('const save=async()=>');
const saveEnd = source.indexOf(';', source.indexOf('finally{setBusy(false);}', saveStart)) + 1;
const save = source.slice(saveStart, saveEnd);

test('favorite UI applies the saved state before waiting for the network', () => {
  assert.match(save, /if\(busy\|\|saved\|\|favoriteState==='loading'\)return;setOptimisticSaved\(true\);setBusy\(true\)/);
  assert.ok(save.indexOf('setOptimisticSaved(true)') < save.indexOf('await window.nargisSaveFavorite'));
});

test('favorite UI rolls back on signed-out, invalid, or failed mutations', () => {
  assert.match(save, /else\{setOptimisticSaved\(false\);if\(status!=='signed-out'\)setNotice/);
  assert.match(save, /catch\{setOptimisticSaved\(false\);setNotice/);
});

test('favorite action remains protected against duplicate clicks while pending', () => {
  assert.match(save, /if\(busy\|\|saved\|\|favoriteState==='loading'\)return/);
  assert.match(source, /disabled=\{busy\|\|saved\|\|favoriteState==='loading'\}/);
  assert.match(source, /useResidentFavoriteState/);
  assert.match(source, /nargisFavoriteBusinessIds/);
});

test('favorite state is cleared and reloaded when the authenticated account changes', () => {
  assert.match(source, /nargis-auth-changed/);
  assert.match(source, /setSnapshot\(\{key:'',ids:new Set\(\),status:'idle'\}\)/);
});

test('mounted favorite readers refresh after a successful or duplicate favorite save', () => {
  const reference = fs.readFileSync('reference-ui.js', 'utf8');
  assert.match(source, /nargis-favorites-invalidated/);
  assert.match(reference, /nargis-favorites-invalidated/);
  assert.ok(reference.includes(");notify();return 'saved';"));
  assert.ok(reference.includes("if(e.status===409){notify();return 'saved';}"));
});


test('resident activity names wrap fully instead of being ellipsized on home and directory cards', () => {
  const styles = require('fs').readFileSync(require('path').join(__dirname, '../src/resident-home.css'), 'utf8');
  assert.match(styles, /resident-featured \.lock-business-card \.resident-business-copy b/);
  assert.match(styles, /resident-directory \.directory-result-grid>\.lock-business-card \.resident-business-copy b/);
  assert.match(styles, /white-space:normal;text-overflow:clip;overflow-wrap:anywhere/);
});
