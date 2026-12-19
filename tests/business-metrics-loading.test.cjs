const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const workspace=fs.readFileSync('src/business-workspace.jsx','utf8');
const reference=fs.readFileSync('reference-ui.js','utf8');
const backend=fs.readFileSync('backend.js','utf8');
const styles=fs.readFileSync('src/merchant-redesign.css','utf8');

test('business manage data no longer waits for merchant metrics RPC',()=>{
 const start=reference.indexOf('window.nargisBusinessManageFeed=');
 const end=reference.indexOf('window.nargisBusinessMetrics=',start);
 assert.ok(start>=0&&end>start,'manage feed and independent metrics loader exist');
 const feed=reference.slice(start,end);
 assert.doesNotMatch(feed,/merchant_metrics/,'slow analytics RPC must not block business/items/offers');
 assert.match(reference,/window\.nargisBusinessMetrics=async function/);
 assert.match(backend,/business_rating_quality_metrics','merchant_metrics','admin_queue_counts/);
});

test('business activity metrics show loading skeleton, zero for empty rows, and retryable errors',()=>{
 assert.match(workspace,/metricsState==='loading'\|\|metricsState==='idle'/);
 assert.match(workspace,/business-metrics-skeleton/);
 assert.match(workspace,/metricsState==='error'\?/);
 assert.match(workspace,/تعذر تحميل الإحصائيات/);
 assert.match(workspace,/setMetricsRetry\(value=>value\+1\)/);
 assert.match(workspace,/Number\(row\?\.total\)\|\|0/);
 assert.match(styles,/business-metrics-skeleton article i/);
});
