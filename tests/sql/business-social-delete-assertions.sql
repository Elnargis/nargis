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
  IF pg_catalog.has_function_privilege('anon','public.merchant_soft_delete_business(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon must not execute merchant soft-delete';
  END IF;
  IF NOT pg_catalog.has_function_privilege('authenticated','public.merchant_soft_delete_business(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must execute merchant soft-delete';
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
END
$deleted$;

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
END
$restored$;
