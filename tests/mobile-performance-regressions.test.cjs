'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');

test('active role home chunks preload in parallel with the legacy runtime',()=>{
 const main=read('src/main.jsx');
 assert.match(main,/function preloadRoleHomeChunks\(role\)/);
 assert.match(main,/preloadRoleHomeChunks\(role\)/);
 assert.match(main,/const roleHomeChunks=preloadRoleHomeChunks\(role\)\.then/);
 assert.match(main,/Promise\.all\(\[import\('\.\/resident-discovery-v2\.css'\),import\('\.\/resident-directory-workspace\.jsx'\)\]\)/);
 assert.match(main,/import\('\.\/control-home-workspace\.jsx'\)/);
 const homePreload=main.slice(main.indexOf('function preloadRoleHomeChunks'),main.indexOf('window.nargisReactShell'));
 assert.doesNotMatch(homePreload,/resident-directory-workspace/);
});

test('directory search debounces input and prevents stale requests from fanning out',()=>{
 const directory=read('src/resident-directory-workspace.jsx');
 const reference=read('reference-ui.js');
 assert.match(directory,/\}\),400\);/);
 assert.match(directory,/nargisCancelDirectoryPage/);
 assert.match(directory,/refreshing:true/);
 assert.match(directory,/directory-refresh-status/);
 assert.match(reference,/directoryPageRequestEpoch/);
 assert.match(reference,/window\.nargisCancelDirectoryPage/);
 assert.match(reference,/if\(!stillCurrent\(\)\)return null/);
});

test('approved shop photos are loaded in small batches and cached',()=>{
 const reference=read('reference-ui.js');
 const backend=read('backend.js');
 const main=read('src/main.jsx');
 assert.match(reference,/approvedBusinessPhotoQueue\.keys\(\)\]\.slice\(0,8\)/);
 assert.match(backend,/resource==='entity_photos'.*return 300000/);
 assert.match(main,/rootMargin:'64px'/);
 assert.match(main,/fetchPriority=\{index<3\?'high':'low'\}/);
});

test('public rating comments are deferred and rating reads can retry',()=>{
 const ratings=read('src/ratings.jsx');
 const backend=read('backend.js');
 assert.match(ratings,/IntersectionObserver/);
 assert.match(ratings,/loading:true/);
 assert.match(ratings,/values:enabled\?result\.values:\{\}/);
 assert.match(backend,/timeoutMs:4500/);
 assert.match(backend,/business_rating_public_comments/);
 assert.match(backend,/business_rating_public_comments','admin_queue_counts/);
});

test('smart ad reads avoid the nested campaign-to-creative RLS join',()=>{
 const reference=read('reference-ui.js');
 assert.doesNotMatch(reference,/ad_creatives_v1!inner\(campaign_id\)/);
 assert.match(reference,/api\.rest\('ad_creatives_v1',\{select:'campaign_id'/);
 assert.match(reference,/if\(!batch\.length\)return \[\]/);
});

test('business management action has explicit vertical and grid alignment',()=>{
 const css=read('src/role-experiences-v2.css');
 assert.match(css,/\.owned-business-action\{[^}]*line-height:1\.2[^}]*grid-column:3[^}]*grid-row:1/);
 assert.match(css,/\.owned-business-quality\{grid-column:2\/-1/);
});

test('business and admin home feeds retain cached content and have bounded read deadlines',()=>{
 const home=read('src/role-home-feed.jsx');
 assert.match(home,/ROLE_HOME_TIMEOUT_MS = 7000/);
 assert.match(home,/ADMIN_REVIEW_TIMEOUT_MS = 10000/);
 assert.match(home,/if\(cached\)setFeed\(cached\.value\)/);
 assert.match(home,/role==='control'\|\|role==='business'/);
});
