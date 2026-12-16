\set ON_ERROR_STOP on

DO $assert$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='businesses' AND column_name='social_links'
  ) THEN RAISE EXCEPTION 'social_links column missing'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='businesses' AND column_name='deleted_at'
  ) THEN RAISE EXCEPTION 'deleted_at column missing'; END IF;
  IF (SELECT social_links FROM public.businesses WHERE id='11111111-1111-4111-8111-111111111111') <> '{}'::jsonb THEN
    RAISE EXCEPTION 'social_links default is not an empty object';
  END IF;
  IF NOT pg_catalog.has_column_privilege('anon','public.businesses','social_links','SELECT')
     OR NOT pg_catalog.has_column_privilege('anon','public.businesses','deleted_at','SELECT') THEN
    RAISE EXCEPTION 'anon cannot read the public business projection columns';
  END IF;
  IF NOT pg_catalog.has_column_privilege('authenticated','public.businesses','social_links','INSERT')
     OR NOT pg_catalog.has_column_privilege('authenticated','public.businesses','social_links','UPDATE') THEN
    RAISE EXCEPTION 'merchant cannot insert/update social_links';
  END IF;
  IF pg_catalog.has_column_privilege('authenticated','public.businesses','deleted_at','UPDATE') THEN
    RAISE EXCEPTION 'merchant must not directly update deleted_at';
  END IF;
  IF pg_catalog.has_function_privilege('anon','public.merchant_soft_delete_business(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute merchant soft-delete';
  END IF;
  IF NOT pg_catalog.has_function_privilege('authenticated','public.merchant_soft_delete_business(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must execute merchant soft-delete';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname='public' AND tablename='catalog_items'
      AND policyname='nargis_business_not_deleted_anon_v1' AND permissive='RESTRICTIVE'
  ) THEN
    RAISE EXCEPTION 'catalog_items restrictive soft-delete guard missing';
  END IF;
END
$assert$;

UPDATE public.businesses
SET social_links='{"instagram":"https://instagram.com/nargis-test","website":"https://example.test"}'::jsonb
WHERE id='11111111-1111-4111-8111-111111111111';

DO $invalid_social$
BEGIN
  BEGIN
    UPDATE public.businesses
    SET social_links='[]'::jsonb
    WHERE id='11111111-1111-4111-8111-111111111111';
    RAISE EXCEPTION 'array social_links unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$invalid_social$;

SELECT pg_catalog.set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
SELECT public.merchant_soft_delete_business('11111111-1111-4111-8111-111111111111');

DO $deleted$
BEGIN
  IF (SELECT deleted_at IS NULL FROM public.businesses WHERE id='11111111-1111-4111-8111-111111111111') THEN
    RAISE EXCEPTION 'owner soft-delete did not set deleted_at';
  END IF;
  IF (SELECT count(*) FROM public.businesses) <> 2 THEN
    RAISE EXCEPTION 'soft-delete physically removed a business row';
  END IF;
  IF (SELECT enabled FROM public.ad_campaigns_v1 WHERE id='55555555-5555-4555-8555-555555555555') IS TRUE THEN
    RAISE EXCEPTION 'soft-delete did not disable the linked ad campaign';
  END IF;
  IF (SELECT enabled FROM public.ad_campaigns_v1 WHERE id='66666666-6666-4666-8666-666666666666') IS NOT TRUE THEN
    RAISE EXCEPTION 'soft-delete changed an unrelated ad campaign';
  END IF;
  IF (SELECT enabled FROM public.ad_campaigns_v1 WHERE id='77777777-7777-4777-8777-777777777777') IS NOT TRUE THEN
    RAISE EXCEPTION 'soft-delete changed an unlinked campaign';
  END IF;
END
$deleted$;

-- A later admin save must not reactivate an ad linked by business_id or
-- by its target reference after the business has been deleted.
UPDATE public.ad_campaigns_v1
SET enabled=true
WHERE id='55555555-5555-4555-8555-555555555555';

INSERT INTO public.ad_campaigns_v1(id,business_id,target_kind,target_value,enabled)
VALUES (
  '88888888-8888-4888-8888-888888888888',
  NULL,
  'business',
  '11111111-1111-4111-8111-111111111111',
  true
);

DO $campaign_guard$
BEGIN
  IF (SELECT enabled FROM public.ad_campaigns_v1 WHERE id='55555555-5555-4555-8555-555555555555') IS TRUE THEN
    RAISE EXCEPTION 'campaign update reactivated an ad for a deleted advertiser';
  END IF;
  IF (SELECT enabled FROM public.ad_campaigns_v1 WHERE id='88888888-8888-4888-8888-888888888888') IS TRUE THEN
    RAISE EXCEPTION 'campaign insert activated an ad targeting a deleted business';
  END IF;
END
$campaign_guard$;

-- Anonymous reads must hide the deleted business and every RLS-protected
-- child row, while keeping active and unlinked campaigns visible.
SELECT pg_catalog.set_config('request.jwt.claim.sub','',false);
SET ROLE anon;
DO $anon_visibility$
BEGIN
  IF (SELECT count(*) FROM public.businesses WHERE id='11111111-1111-4111-8111-111111111111') <> 0 THEN
    RAISE EXCEPTION 'anon can still read a deleted business';
  END IF;
  IF (SELECT count(*) FROM public.businesses WHERE id='22222222-2222-4222-8222-222222222222') <> 1 THEN
    RAISE EXCEPTION 'anon cannot read an active business';
  END IF;
  IF (SELECT count(*) FROM public.catalog_items WHERE business_id='11111111-1111-4111-8111-111111111111') <> 0 THEN
    RAISE EXCEPTION 'anon can still read catalog rows for a deleted business';
  END IF;
  IF (SELECT count(*) FROM public.listing_photos_v5
      WHERE catalog_id='33333333-3333-4333-8333-333333333333'
         OR offer_id='88888888-8888-4888-8888-888888888888') <> 0 THEN
    RAISE EXCEPTION 'anon can still read listing photos linked indirectly to a deleted business';
  END IF;
  IF (SELECT count(*) FROM public.listing_photos_v5
      WHERE catalog_id='44444444-4444-4444-8444-444444444444'
         OR offer_id='99999999-9999-4999-8999-999999999999') <> 2 THEN
    RAISE EXCEPTION 'anon cannot read listing photos for an active business';
  END IF;
  IF (SELECT count(*) FROM public.ad_campaigns_v1 WHERE id='55555555-5555-4555-8555-555555555555') <> 0 THEN
    RAISE EXCEPTION 'anon can still read a disabled deleted-business campaign';
  END IF;
  IF (SELECT count(*) FROM public.ad_campaigns_v1 WHERE id='77777777-7777-4777-8777-777777777777') <> 1 THEN
    RAISE EXCEPTION 'unlinked external campaign was hidden';
  END IF;
  IF (SELECT social_links FROM public.businesses WHERE id='22222222-2222-4222-8222-222222222222') <> '{}'::jsonb THEN
    RAISE EXCEPTION 'anon cannot read social_links on an active business';
  END IF;
  IF (SELECT count(*) FROM public.business_directory_sections WHERE business_id='11111111-1111-4111-8111-111111111111') <> 0 THEN
    RAISE EXCEPTION 'anon can still read directory-section links for a deleted business';
  END IF;
END
$anon_visibility$;
RESET ROLE;

-- The owner retains access to the archived business row for restoration, but
-- cannot edit it or read/write linked operational records.
SELECT pg_catalog.set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
SET ROLE authenticated;
DO $owner_guard$
DECLARE affected integer;
BEGIN
  IF (SELECT count(*) FROM public.businesses WHERE id='11111111-1111-4111-8111-111111111111') <> 1 THEN
    RAISE EXCEPTION 'owner cannot see their archived business';
  END IF;
  IF (SELECT count(*) FROM public.catalog_items WHERE business_id='11111111-1111-4111-8111-111111111111') <> 0 THEN
    RAISE EXCEPTION 'owner can still read linked catalog after deletion';
  END IF;
  IF (SELECT count(*) FROM public.listing_photos_v5
      WHERE catalog_id='33333333-3333-4333-8333-333333333333'
         OR offer_id='88888888-8888-4888-8888-888888888888') <> 0 THEN
    RAISE EXCEPTION 'owner can still read listing photos linked to an archived business';
  END IF;
  UPDATE public.listing_photos_v5
  SET image_b64='owner-edit-must-be-blocked'
  WHERE catalog_id='33333333-3333-4333-8333-333333333333';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'owner unexpectedly edited a photo for an archived business';
  END IF;
  UPDATE public.businesses
  SET name='تعديل ممنوع'
  WHERE id='11111111-1111-4111-8111-111111111111';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'owner unexpectedly edited an archived business';
  END IF;
  BEGIN
    INSERT INTO public.catalog_items(id,business_id,status,available)
    VALUES ('99999999-9999-4999-8999-999999999999','11111111-1111-4111-8111-111111111111','pending',true);
    RAISE EXCEPTION 'owner unexpectedly created catalog for an archived business';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$owner_guard$;
RESET ROLE;

SELECT pg_catalog.set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
DO $wrong_owner$
BEGIN
  BEGIN
    PERFORM public.merchant_restore_business('11111111-1111-4111-8111-111111111111');
    RAISE EXCEPTION 'non-owner unexpectedly restored another business';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$wrong_owner$;

SELECT pg_catalog.set_config('request.jwt.claim.sub','',false);
DO $anonymous$
BEGIN
  BEGIN
    PERFORM public.merchant_soft_delete_business('22222222-2222-4222-8222-222222222222');
    RAISE EXCEPTION 'unauthenticated user unexpectedly deleted a business';
  EXCEPTION WHEN SQLSTATE '28000' THEN
    NULL;
  END;
END
$anonymous$;

SELECT pg_catalog.set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
SELECT public.merchant_restore_business('11111111-1111-4111-8111-111111111111');

DO $restored$
BEGIN
  IF (SELECT deleted_at IS NOT NULL FROM public.businesses WHERE id='11111111-1111-4111-8111-111111111111') THEN
    RAISE EXCEPTION 'owner restore did not clear deleted_at';
  END IF;
  IF (SELECT count(*) FROM public.businesses) <> 2 THEN
    RAISE EXCEPTION 'business rows changed unexpectedly';
  END IF;
  IF (SELECT count(*) FROM public.catalog_items WHERE business_id='11111111-1111-4111-8111-111111111111') <> 1 THEN
    RAISE EXCEPTION 'restoring business did not restore linked catalog visibility';
  END IF;
  IF (SELECT enabled FROM public.ad_campaigns_v1 WHERE id='55555555-5555-4555-8555-555555555555') IS TRUE THEN
    RAISE EXCEPTION 'restore silently reactivated a previously disabled campaign';
  END IF;
END
$restored$;

SELECT pg_catalog.set_config('request.jwt.claim.sub','',false);
SET ROLE anon;
DO $restored_photo_visibility$
BEGIN
  IF (SELECT count(*) FROM public.listing_photos_v5
      WHERE catalog_id='33333333-3333-4333-8333-333333333333'
         OR offer_id='88888888-8888-4888-8888-888888888888') <> 2 THEN
    RAISE EXCEPTION 'restored business listing photos did not become publicly visible again';
  END IF;
END
$restored_photo_visibility$;
RESET ROLE;
