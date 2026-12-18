\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout='8s';
SET LOCAL ROLE authenticated;
DO $broadcast_assertions$
DECLARE v_result jsonb; v_i integer;
BEGIN
 -- A privileged admin with a missing/invalid session must fail closed.
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"00000000-0000-4000-8000-000000000099"}',true);
 BEGIN
  PERFORM public.smart_broadcast_v2('resident','n1',NULL,'Invalid session probe','Synthetic session test',true,'#notices',now(),true,'general',NULL);
  RAISE EXCEPTION 'FAIL: authenticated admin without an active session was allowed';
 EXCEPTION WHEN SQLSTATE '42501' THEN
  RAISE NOTICE 'PASS invalid/missing active session is rejected with SQLSTATE 42501';
 END;

 -- An admin with a valid active session but can_send=false must be rejected.
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","session_id":"00000000-0000-4000-8000-000000000012"}',true);
 BEGIN
  PERFORM public.smart_broadcast_v2('resident','n1',NULL,'Denied permission probe','Synthetic permission test',true,'#notices',now(),true,'general',NULL);
  RAISE EXCEPTION 'FAIL: admin without can_send was allowed to call broadcast';
 EXCEPTION WHEN SQLSTATE '42501' THEN
  RAISE NOTICE 'PASS can_send=false is rejected with SQLSTATE 42501';
 END;

 -- Switch to the synthetic sender with can_send=true and a valid local session.
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"00000000-0000-4000-8000-000000000011"}',true);

 v_result:=public.smart_broadcast_v2('resident','n1',NULL,'Marketing consent preview','Synthetic consent test',true,'#notices',now(),true,'marketing',NULL);
 IF coalesce((v_result->>'recipients')::integer,-1)<>1 THEN
  RAISE EXCEPTION 'FAIL marketing consent expected 1 opted-in recipient; got %',v_result;
 END IF;
 RAISE NOTICE 'PASS marketing consent preview: opted-in included; opted-out excluded';

 -- Actual marketing delivery is verified separately as the database owner below.
 PERFORM public.smart_broadcast_v2('resident','n1',NULL,'Duplicate protection probe','Synthetic duplicate test',true,'#notices',now(),false,'marketing',NULL);
 BEGIN
  PERFORM public.smart_broadcast_v2('resident','n1',NULL,'Duplicate protection probe','Synthetic duplicate test',true,'#notices',now(),false,'marketing',NULL);
  RAISE EXCEPTION 'FAIL duplicate protection: identical campaign accepted twice';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE 'duplicate broadcast%' THEN RAISE; END IF;
  RAISE NOTICE 'PASS duplicate protection: duplicate campaign rejected';
 END;

 -- One successful campaign above plus three distinct campaigns proves >3/hour.
 FOR v_i IN 1..3 LOOP
  PERFORM public.smart_broadcast_v2('resident','n1',NULL,'Rate quota probe '||v_i,'Synthetic hourly quota test '||v_i,true,'#notices',now(),false,'marketing',NULL);
 END LOOP;
 RAISE NOTICE 'PASS hourly quota: four distinct campaigns accepted within one hour';
END
$broadcast_assertions$;
COMMIT;

-- Verify persisted inbox delivery as the local database owner (the admin sender
-- is not itself a recipient and therefore cannot read these rows through RLS).
DO $marketing_delivery_assertion$
DECLARE v_campaign uuid; v_opted_out uuid:=md5('nargis-broadcast-recipient-2')::uuid;
BEGIN
 SELECT id INTO STRICT v_campaign FROM public.smart_broadcasts_v1
 WHERE title='Duplicate protection probe' AND purpose='marketing';
 IF (SELECT count(*) FROM public.smart_notice_inbox_v1 WHERE broadcast_id=v_campaign)<>1 THEN
  RAISE EXCEPTION 'FAIL marketing delivery: expected exactly one persisted inbox row';
 END IF;
 IF EXISTS(SELECT 1 FROM public.smart_notice_inbox_v1 WHERE broadcast_id=v_campaign AND recipient_id=v_opted_out) THEN
  RAISE EXCEPTION 'FAIL marketing delivery: opted-out recipient received an inbox row';
 END IF;
 RAISE NOTICE 'PASS marketing delivery: only opted-in recipient persisted to inbox';
END
$marketing_delivery_assertion$;
