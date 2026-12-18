'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const photoSource = fs.readFileSync('n09.js', 'utf8');
const roleSource = fs.readFileSync('scripts/n29-roles.js', 'utf8');

test('photo DOM mutations are coalesced into one animation-frame observer pass', () => {
  assert.match(photoSource, /let photoObserveFrame=0;function scheduleObservePhotos\(\)\{if\(photoObserveFrame\)return;photoObserveFrame=requestAnimationFrame\(\(\)=>\{photoObserveFrame=0;observePhotos\(\)\}\)\}/);
  assert.match(photoSource, /const photoMutation=new MutationObserver\(scheduleObservePhotos\);photoMutation\.observe\(main,\{childList:true,subtree:true\}\)/);
  assert.doesNotMatch(photoSource, /new MutationObserver\(observePhotos\)/);
});

test('role decoration mutations are coalesced into one animation-frame pass', () => {
  assert.match(roleSource, /let decorateFrame=0;[\s\S]*?function scheduleDecorate\(\)\{if\(decorateFrame\)return;decorateFrame=requestAnimationFrame\(\(\)=>\{decorateFrame=0;decorate\(\)\}\)\}/);
  assert.match(roleSource, /new MutationObserver\(scheduleDecorate\)\.observe\(main,\{childList:true,subtree:true\}\)/);
  assert.doesNotMatch(roleSource, /new MutationObserver\(\(\)=>decorate\(\)\)/);
});
