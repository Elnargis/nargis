'use strict';

const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { stripTypeScriptTypes } = require('node:module');

const source = fs.readFileSync('supabase/functions/nargis-smart-push-v1/index.ts', 'utf8')
  .replace(/^import webpush[^;]+;/, '');
const workerToken = 'a'.repeat(64);
const entityId = '10000000-0000-4000-8000-000000000001';
const destinations = [
  '#listing/offer/' + entityId,
  '#listing/product/' + entityId,
  '#store/' + entityId,
  '#post/' + entityId,
  '#notices',
  '#home',
  '#growth',
  'https://example.invalid',
  '#store/bad',
  '#listing/offer/' + entityId + '/extra',
];
const expectedDestinations = destinations.map((value, index) => index < 7 ? value : '#notices');

function createWorker(serviceKey, jobs) {
  let handler;
  const delivered = [];
  const finished = [];
  const rpcHeaders = [];
  const rpcCalls = [];
  const webpush = {
    sendNotification: async (subscription, payload) => {
      delivered.push([Number(subscription.endpoint.split('-').pop()), JSON.parse(payload)]);
      return { statusCode: 201 };
    },
  };
  const fetch = async (url, options) => {
    const rpc = url.split('/').pop();
    const body = JSON.parse(options.body);
    rpcCalls.push(rpc);
    rpcHeaders.push({ ...options.headers });
    if (rpc === 'push_worker_config_v1') {
      return Response.json({ publicKey: 'fixture', privateKey: 'fixture' });
    }
    if (rpc === 'push_worker_claim_v1') return Response.json(jobs);
    if (rpc === 'push_worker_finish_v1') {
      finished.push(body);
      return Response.json(true);
    }
    throw Error('unexpected rpc');
  };
  vm.runInNewContext(stripTypeScriptTypes(source), {
    webpush,
    fetch,
    URL,
    Response,
    AbortSignal,
    console,
    Deno: {
      env: { get: (name) => name === 'SUPABASE_URL' ? 'https://fixture.invalid' : serviceKey },
      serve: (fn) => { handler = fn; },
    },
  });
  return { handler, delivered, finished, rpcCalls, rpcHeaders };
}

const jobs = destinations.map((destination, index) => ({
  job_id: 'job-' + index,
  lease_token: 'lease-' + index,
  endpoint: 'https://fcm.googleapis.com/fcm/send/fixture-' + index,
  p256dh: 'A'.repeat(87),
  auth_key: 'A'.repeat(22),
  payload: { id: 'notice-' + index, title: 'اختبار', body: 'اختبار', destination, sound: true },
}));

(async () => {
  const secretKey = 'sb_secret_test_fixture';
  const secretWorker = createWorker(secretKey, jobs);
  let response = await secretWorker.handler(new Request('https://fixture.invalid', { method: 'POST' }));
  assert.equal(response.status, 401);
  assert.equal(secretWorker.rpcCalls.length, 0);

  response = await secretWorker.handler(new Request('https://fixture.invalid', {
    method: 'POST',
    headers: { 'X-Nargis-Worker': workerToken },
  }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).accepted, jobs.length);
  assert.equal(secretWorker.finished.length, jobs.length);
  assert.deepEqual(
    secretWorker.delivered.sort((a, b) => a[0] - b[0]).map((entry) => entry[1].destination),
    expectedDestinations,
  );
  assert.ok(secretWorker.finished.every((entry) => entry.p_code === 201));
  assert.ok(secretWorker.rpcHeaders.length > 0);
  assert.ok(secretWorker.rpcHeaders.every((headers) => headers.apikey === secretKey));
  assert.ok(secretWorker.rpcHeaders.every((headers) => !Object.hasOwn(headers, 'Authorization')));

  const legacyKey = 'eyJ.legacy-service-role-jwt.fixture';
  const legacyWorker = createWorker(legacyKey, []);
  response = await legacyWorker.handler(new Request('https://fixture.invalid', {
    method: 'POST',
    headers: { 'X-Nargis-Worker': workerToken },
  }));
  assert.equal(response.status, 200);
  assert.ok(legacyWorker.rpcHeaders.every((headers) => headers.apikey === legacyKey));
  assert.ok(legacyWorker.rpcHeaders.every((headers) => headers.Authorization === 'Bearer ' + legacyKey));

  console.log('PASS push worker: sb_secret keys use apikey without a Bearer JWT; legacy service_role JWTs retain Bearer auth; destination validation and delivery remain intact.');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
