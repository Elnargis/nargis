'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = file => fs.readFileSync(file, 'utf8');

test('all control queue and shortcut actions resolve to semantic, defined icons', () => {
  const main = read('src/main.jsx');
  const routes = read('src/control-routes.jsx');
  const home = read('src/control-home-workspace.jsx');
  const iconBlock = main.match(/const iconPaths = \{([\s\S]*?)\n\};/);
  assert.ok(iconBlock, 'shared icon path map exists');
  const defined = new Set([...iconBlock[1].matchAll(/^\s*['"]?([a-z0-9-]+)['"]?\s*:/gm)].map(match => match[1]));
  const queueBlock = routes.match(/const controlLinks=\[([\s\S]*?)\];/);
  const shortcutsBlock = home.match(/const shortcutGroups=\[([\s\S]*?)\];/);
  assert.ok(queueBlock, 'control moderation queue map exists');
  assert.ok(shortcutsBlock, 'control shortcut map exists');
  const queueIcons = [...queueBlock[1].matchAll(/,'([^']+)',\[/g)].map(match => match[1]);
  const shortcutIcons = [...shortcutsBlock[1].matchAll(/,\s*'([^']+)'\s*\]/g)].map(match => match[1]);
  for (const icon of [...queueIcons, ...shortcutIcons]) {
    assert.ok(defined.has(icon), 'missing semantic icon mapping: ' + icon);
  }
  assert.ok(home.includes('control-shortcut-icon'), 'shortcut icons use one aligned visual wrapper');
});

test('control shortcut icons share a restrained, consistent visual system', () => {
  const css = read('src/control-experiences-v2.css');
  for (const token of ['.control-shortcuts{', '.control-shortcut-icon{', '.control-shortcut.tone-2', '.control-shortcut.tone-6']) {
    assert.ok(css.includes(token), 'missing admin icon style: ' + token);
  }
});

test('every NARGIS app uses the branded splash on each app launch', () => {
  const bootMode = read('boot-mode.js');
  assert.ok(bootMode.includes("document.documentElement.dataset.launch='intro'"));
  assert.equal(bootMode.includes('sessionStorage'), false, 'launch splash must not be suppressed after the first visit');
  for (const file of ['index.html', 'business.html', 'control.html']) {
    const html = read(file);
    assert.ok(html.includes('id="boot-splash"'), file + ' contains its branded splash');
    assert.ok(html.includes('html[data-launch=intro] body[data-booting] #boot-splash{display:grid}'), file + ' displays the splash during startup');
    assert.equal(html.includes('#boot-splash:not([data-failed]){display:none!important}'), false, file + ' must not hide the splash at React-shell readiness');
  }
});

test('the splash keeps its animation window while app data loads behind it', () => {
  const startup = read('startup.js');
  assert.ok(startup.includes('1300-(performance.now()-started)'), 'the intro animation has a minimum display duration');
  assert.ok(startup.includes("window.addEventListener('nargis-boot-ready'"), 'the overlay still waits for the app readiness signal');
});
