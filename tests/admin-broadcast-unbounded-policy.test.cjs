'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const candidate=fs.readFileSync('supabase/migrations/20261217190000_nargis_admin_broadcast_unbounded_v1.sql','utf8');
const baseline=fs.readFileSync('supabase/migrations/20261210055141_nargis_smart_notifications_v2.sql','utf8');

test('candidate migration targets only the reviewed broadcast function',()=>{
  assert.match(candidate,/nargis_growth_private\.broadcast_v2\(text,text,text,text,text,boolean,text,timestamp with time zone,boolean,text,text\)/);
  assert.match(candidate,/pg_get_functiondef\(v_signature\)/);
  assert.match(candidate,/EXECUTE v_definition/);
});

test('candidate removes both fixed quotas and fails closed on drift',()=>{
  assert.match(candidate,/audience limit/);
  assert.match(candidate,/broadcast rate limit/);
  assert.match(candidate,/Broadcast definition differs from the reviewed baseline/);
  assert.match(candidate,/Quota removal verification failed/);
  assert.match(candidate,/position\(v_recipient_quota IN v_original\)=0/);
  assert.match(candidate,/position\(v_campaign_quota IN v_original\)=0/);
});

test('baseline keeps the server-side admin send permission gate and marketing audience filter',()=>{
  assert.match(baseline,/notice_can_send_v2\(\)/);
  assert.match(baseline,/marketing_allowed_v2/);
  assert.match(baseline,/audience_v2/);
});
