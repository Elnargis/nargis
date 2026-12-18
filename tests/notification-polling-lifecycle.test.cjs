'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('src/main.jsx', 'utf8');
const bell = source.slice(source.indexOf('function NotificationBell'), source.indexOf('function AppShell'));

test('unread polling is paused while the notification center is open', () => {
  assert.match(bell, /const open=isNotice\(routeHash\)/);
  assert.match(bell, /if\(!live\|\|open\|\|document\.visibilityState==='hidden'\)return/);
  assert.match(bell, /if\(!open\)\{refresh\(\);timer=setInterval\(refresh,60000\)/);
  assert.match(bell, /\},\[ready,open\]\)/);
});

test('authentication changes remain observed while polling is paused', () => {
  assert.match(bell, /window\.addEventListener\('nargis-auth-changed',authChanged\)/);
  assert.match(bell, /if\(!open\)refresh\(\)/);
  assert.match(bell, /if\(timer\)clearInterval\(timer\)/);
  assert.match(bell, /removeEventListener\('nargis-auth-changed',authChanged\)/);
});
