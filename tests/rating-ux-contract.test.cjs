'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const backend=fs.readFileSync('backend.js','utf8');
const ratings=fs.readFileSync('src/ratings.jsx','utf8');
const feedback=fs.readFileSync('src/rating-feedback.jsx','utf8');

test('feedback and quality-metric reads are explicitly read-only and abortable',()=>{
 assert.match(backend,/nargisIsReadOnlyRpc\(name\).*'business_rating_feedback'.*'business_rating_quality_metrics'/);
 assert.match(backend,/nargisRatingFeedback=async \(id,offset=0,\{signal\}=\{\}\)/);
 assert.match(backend,/api\.rpc\('business_rating_feedback',[\s\S]*?signal\?\{signal\}/);
 assert.match(backend,/nargisRatingQualityMetrics=async \(businessId,\{signal\}=\{\}\)/);
 assert.match(backend,/api\.rpc\('business_rating_quality_metrics',[\s\S]*?signal\?\{signal\}/);
});

test('rating reads use the shared ten-second data timeout instead of shorter per-screen overrides',()=>{
 const feedbackStart=backend.indexOf('window.nargisRatingFeedback=');
 const feedbackEnd=backend.indexOf('window.nargisReplyRating=',feedbackStart);
 const qualityStart=backend.indexOf('window.nargisRatingQualityMetrics=');
 const qualityEnd=backend.indexOf('window.nargisPublicRatingComments=',qualityStart);
 assert.ok(feedbackStart>=0&&feedbackEnd>feedbackStart);
 assert.ok(qualityStart>=0&&qualityEnd>qualityStart);
 assert.doesNotMatch(backend.slice(feedbackStart,feedbackEnd),/timeoutMs/);
 assert.doesNotMatch(backend.slice(qualityStart,qualityEnd),/timeoutMs/);
});
test('rating submissions keep comments optional and refresh shared summaries',()=>{
 assert.match(backend,/reason\.trim\(\)\.length>500/);
 assert.match(backend,/nargis-rating-summaries-invalidated/);
 assert.match(backend,/for\(const entry of ratingSummaryInflight\.values\(\)\)entry\.controller\.abort\(\)/);
 assert.match(ratings,/nargis-rating-summaries-invalidated/);
 assert.match(backend,/reason\.trim\(\)\.length>0&&reason\.trim\(\)\.length<3/);
 assert.match(backend,/reason\.trim\(\)\.length>500/);
 assert.match(ratings,/commentLength>0&&commentLength<3/);
 assert.match(ratings,/التعليق اختياري/);
 assert.doesNotMatch(ratings,/minLength=\{3\} required/);
 assert.match(ratings,/يمكنك إرسال تقييم واحد لكل نشاط/);
 assert.doesNotMatch(ratings,/يمكنك تحديثه بإرسال تقييم جديد/);
 assert.match(backend,/سبق لك تقييم هذا النشاط/);
});

test('rating replies and moderation invalidate only the affected public comments',()=>{
 assert.match(backend,/nargis-public-rating-comments-invalidated/);
 assert.match(ratings,/publicRatingCommentsBusinessEpoch/);
 assert.match(ratings,/event\?\.detail\?\.businessId&&event\.detail\.businessId!==businessId/);
 assert.match(ratings,/globalEpoch!==publicRatingCommentsCacheEpoch/);
});

test('rating feedback and quality metrics load in parallel with independent errors and route cancellation',()=>{
 assert.match(feedback,/new AbortController\(\)/);
 assert.match(feedback,/quality-loading-skeleton/);
 assert.match(feedback,/rating-loading-skeleton/);
 assert.doesNotMatch(feedback,/•/);
 assert.match(feedback,/Promise\.all\(\[/);
 assert.match(feedback,/settle\(window\.nargisRatingFeedback\(id,page\*25,\{signal:controller\.signal\}\)\)/);
 assert.match(feedback,/settle\(window\.nargisRatingQualityMetrics\(id,\{signal:controller\.signal\}\)\)/);
 assert.match(feedback,/setResult\(feedback\.error\?\{state:'error',rows:\[\]\}:feedback\.value\)/);
 assert.match(feedback,/setMetrics\(quality\.error\?\{state:'error',rows:\[\]\}:quality\.value\)/);
 assert.match(feedback,/return\(\)=>controller\.abort\(\)/);
 assert.match(feedback,/response!=='saved'/);
 assert.match(feedback,/response==='signed-out'/);
 assert.match(feedback,/reviewDate\(row\.updated_at\)/);
});
test('resident cards distinguish rating loading and failure from a new unrated business',()=>{
 const shared=fs.readFileSync('src/resident-catalog-shared.jsx','utf8');
 const directory=fs.readFileSync('src/resident-directory-workspace.jsx','utf8');
 const home=fs.readFileSync('src/resident-home-workspace.jsx','utf8');
 assert.match(ratings,/rating-summary-placeholder-'\+state/);
 assert.match(shared,/ratingState='ready'/);
 assert.match(shared,/<RatingStars rating=\{rating\} reserve state=\{ratingState\}\/>/);
 assert.match(directory,/ratingState=\{ratingFeed\.loading\?'loading':ratingFeed\.error\?'error':'ready'\}/);
 assert.match(home,/ratingState=\{ratingFeed\.loading\?'loading':ratingFeed\.error\?'error':'ready'\}/);
});
test('rating writes use targeted invalidation rather than broad request-cache clearing',()=>{
 assert.match(backend,/nargisShouldInvalidateRequestCaches\(path\).*submit_business_rating.*reply_business_rating.*moderate_business_rating/);
});
