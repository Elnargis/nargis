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
  assert.match(save, /else\{setOptimisticSaved\(false\);setNotice/);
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

test('successful favorite saves invalidate mounted favorite readers', () => {
  const reference = fs.readFileSync('reference-ui.js', 'utf8');
  assert.ok(reference.includes("api.rest('favorites',{}, {method:'POST',body:{business_id:id},prefer:'return=minimal'});notify();return 'saved';"));
  assert.ok(reference.includes("if(e.status===409){notify();return 'saved';}"));
  assert.ok(source.includes("window.addEventListener('nargis-favorites-invalidated',invalidated)"));
});
