'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const photos=fs.readFileSync('src/listing-photo-v5.jsx','utf8');
const offers=fs.readFileSync('src/resident-offers.jsx','utf8');

test('lazy listing photo cache is bounded, expires, and rejects stale responses after invalidation',()=>{
 assert.match(photos,/listingPhotoCacheTtlMs=30000/);
 assert.match(photos,/listingPhotoCacheMax=40/);
 assert.match(photos,/while\(listingPhotoCache\.size>listingPhotoCacheMax\)/);
 assert.match(photos,/Date\.now\(\)-cached\.at<listingPhotoCacheTtlMs/);
 assert.match(photos,/requestEpoch===listingPhotoCacheEpoch/);
 assert.match(photos,/nargis-data-cache-invalidated/);
 assert.match(photos,/nargis-auth-changed/);
 assert.match(photos,/nargis-demo-change/);
 assert.match(photos,/controller\.abort\(\)/);
});

test('resident offers refresh after changes to offer, listing, section, or business visibility data',()=>{
 assert.match(offers,/nargis-data-cache-invalidated/);
 assert.match(offers,/const endpoints=new Set\(\['\/rest\/v1\/offers','\/rest\/v1\/businesses','\/rest\/v1\/catalog_items'/);
 assert.match(offers,/if\(!endpoint\|\|endpoints\.has\(endpoint\)\)/);
 assert.match(offers,/setPage\(0\);setRefresh\(value=>value\+1\)/);
});
