'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const backend=fs.readFileSync('backend.js','utf8');
const ratings=fs.readFileSync('src/ratings.jsx','utf8');
const feedback=fs.readFileSync('src/rating-feedback.jsx','utf8');

test('rating feedback and quality metrics RPCs are explicitly read-only and abortable',()=>{
 assert.match(backend,/nargisIsReadOnlyRpc\(name\).*'business_rating_feedback'.*'business_rating_quality_metrics'/);
 assert.match(backend,/nargisRatingFeedback=async \(id,offset=0,\{signal\}=\{\}\)/);
 assert.match(backend,/api\.rpc\('business_rating_feedback',[\s\S]*?signal\?\{signal\}/);
 assert.match(backend,/nargisRatingQualityMetrics=async \(businessId,\{signal\}=\{\}\)/);
 assert.match(backend,/api\.rpc\('business_rating_quality_metrics',[\s\S]*?signal\?\{signal\}/);
});

test('rating submissions enforce the database comment minimum and refresh shared summaries',()=>{
 assert.match(backend,/reason\.trim\(\)\.length<3/);
 assert.match(backend,/nargis-rating-summaries-invalidated/);
 assert.match(backend,/for\(const entry of ratingSummaryInflight\.values\(\)\)entry\.controller\.abort\(\)/);
 assert.match(ratings,/nargis-rating-summaries-invalidated/);
 assert.match(ratings,/reason\.trim\(\)\.length<3/);
 assert.match(ratings,/minLength=\{3\} required/);
 assert.match(ratings,/يمكنك تحديثه بإرسال تقييم جديد/);
});

test('rating replies and moderation invalidate only the affected public comments',()=>{
 assert.match(backend,/nargis-public-rating-comments-invalidated/);
 assert.match(ratings,/publicRatingCommentsBusinessEpoch/);
 assert.match(ratings,/event\?\.detail\?\.businessId&&event\.detail\.businessId!==businessId/);
 assert.match(ratings,/globalEpoch!==publicRatingCommentsCacheEpoch/);
});

test('rating moderation reads abort when their screen or route changes',()=>{
 assert.match(feedback,/new AbortController\(\)/);
 assert.match(feedback,/nargisRatingFeedback\(id,page\*25,\{signal:controller\.signal\}\)/);
 assert.match(feedback,/nargisRatingQualityMetrics\(id,\{signal:controller\.signal\}\)/);
 assert.match(feedback,/return\(\)=>controller\.abort\(\)/);
 assert.match(feedback,/response!=='saved'/);
 assert.match(feedback,/response==='signed-out'/);
 assert.match(feedback,/reviewDate\(row\.updated_at\)/);
});
