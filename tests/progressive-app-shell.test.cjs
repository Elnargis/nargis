'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('resident, business and admin HTML reveal the React root independently of legacy boot', () => {
  for (const file of ['index.html', 'business.html', 'control.html']) {
    const html = read(file);
    assert.ok(html.includes('body[data-react-shell-ready] #root{visibility:visible!important}'), file);
    assert.ok(html.includes('html[data-launch=intro] body[data-booting] #boot-splash{display:grid}'), file);
    assert.equal(html.includes('#boot-splash:not([data-failed]){display:none!important}'), false, file+' must not hide the branded splash when React mounts');
    assert.ok(html.includes('body[data-booting] #root,body[data-booting] #main{visibility:hidden!important}'), file);
  }
});

test('React announces shell mount before the legacy runtime loader effect', () => {
  const source = read('src/main.jsx');
  const mount = source.indexOf("new Event('nargis-react-shell-ready')");
  const loader = source.indexOf('const load = async () =>');
  assert.notEqual(mount, -1);
  assert.notEqual(loader, -1);
  assert.ok(mount < loader, 'React shell signal must be registered before legacy loading starts');
  assert.ok(source.indexOf('setLegacyReady(true)') < source.indexOf("new Event('nargis-boot-ready')"));
});

test('startup reveals only the React root and preserves the legacy failure/retry path', () => {
  const startup = read('startup.js');
  assert.ok(startup.includes("nargis-react-shell-ready"));
  assert.ok(startup.includes("data-react-shell-ready"));
  assert.ok(startup.includes("window.addEventListener('nargis-boot-failed',()=>fail('boot-failed'))"));
  assert.ok(startup.includes('retry.hidden=false'));
  assert.ok(startup.includes("nargis-boot-ready"));
  assert.equal(startup.includes('const remaining=intro'), false, 'boot-ready must not wait for an artificial intro hold');
  assert.match(startup, /window\.addEventListener\('nargis-boot-ready',[\s\S]*?reveal\(\)/, 'the boot overlay should reveal as soon as the app reports ready');
});

test('role-specific resident styles are deferred until the resident entry is selected', () => {
  const source = read('src/main.jsx');
  for (const file of ['resident-home.css', 'resident-discovery-v2.css', 'startup-community.css']) {
    assert.ok(source.includes("import('./" + file + "')"), file + ' must be dynamically imported');
    assert.ok(!source.includes("import './" + file + "';"), file + ' must not be in the initial CSS graph');
  }
  assert.match(source, /residentStylesReady/);
  assert.match(source, /nargis-resident-styles-ready/);
  assert.match(source, /nargis-resident-react-shell-to-styles/);
});

test('per-role startup timings and initial/deferred asset budgets are emitted', () => {
  const startup = read('startup.js');
  assert.ok(startup.includes("performance.measure('nargis-'+role+'-start-to-react-shell'"));
  assert.ok(startup.includes("performance.measure('nargis-'+role+'-start-to-legacy-ready'"));
  const build = read('vite.config.js');
  for (const role of ['resident', 'business', 'control']) assert.ok(build.includes("['" + role + "'"));
  assert.match(build, /initial_js_bytes=/);
  assert.match(build, /initial_css_bytes=/);
  assert.match(build, /deferred_js_bytes=/);
  assert.match(build, /deferred_css_bytes=/);
  assert.match(build, /deferred_css=/);
  assert.match(build, /largest_initial=/);
});


test('resident directory factory receives all extracted filter dependencies',()=>{
  const source=read('src/resident-routes.jsx');
  assert.match(source,/createResidentDirectory\(\{Icon,ApprovedBusinessPhoto,ContentSkeleton/);
  assert.match(read('src/resident-directory-workspace.jsx'),/ResidentCommerceFilters/);
});


test('shared React shell excludes resident-only ads, ratings and media modules',()=>{
  const source=read('src/main.jsx');
  for(const path of ["from './smart-ads-ui.jsx'","from './ratings.jsx'","from './listing-photo-v5.jsx'","from './smart-navigation.jsx'"]) assert.equal(source.includes(path),false,path+' must stay out of the common entry');
  assert.match(source,/import \{installNavigation\} from '\.\/navigation-core\.jsx'/);
  assert.match(read('src/resident-routes.jsx'),/React\.lazy\(\(\)=>import\('\.\/smart-navigation\.jsx'\)/);
  for(const role of ['resident','business','control']) assert.ok(source.includes(`import('./${role}-routes.jsx')`),role+' route module must be a separate dynamic chunk');
});


test('business specialty picker is excluded from the common React entry',()=>{
  const main=read('src/main.jsx'),workspace=read('src/business-workspace.jsx'),picker=read('src/business-specialty-picker.jsx');
  assert.equal(main.includes('function SpecialtyPicker'),false);
  assert.equal(main.includes('SpecialtyPicker'),false);
  assert.match(workspace,/import SpecialtyPicker from '\.\/business-specialty-picker\.jsx'/);
  assert.match(picker,/export default function SpecialtyPicker\(\{Icon,/);
});


test('business and control feed helpers are isolated from the shared shell',()=>{
  const main=read('src/main.jsx'),business=read('src/business-routes.jsx'),control=read('src/control-routes.jsx'),feed=read('src/role-home-feed.jsx');
  assert.doesNotMatch(main,/function useRoleHomeFeed|const controlLinks=|const businessState=/);
  assert.match(business,/import \{useRoleHomeFeed\} from '\.\/role-home-feed\.jsx'/);
  assert.match(control,/import \{useRoleHomeFeed\} from '\.\/role-home-feed\.jsx'/);
  assert.match(control,/const controlLinks=/);
  assert.match(business,/const businessState=/);
  assert.match(feed,/export \{useRoleHomeFeed\}/);
});
