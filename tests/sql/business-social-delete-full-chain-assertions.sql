\set ON_ERROR_STOP on

DO $full_chain$
DECLARE
  view_definition text;
  policy_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='businesses' AND column_name='social_links'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='businesses' AND column_name='deleted_at'
  ) THEN
    RAISE EXCEPTION 'merchant profile columns are missing after the tracked migration chain';
  END IF;

  IF NOT pg_catalog.has_column_privilege('anon','public.businesses','social_links','SELECT')
     OR NOT pg_catalog.has_column_privilege('anon','public.businesses','deleted_at','SELECT') THEN
    RAISE EXCEPTION 'anon is missing public business projection grants';
  END IF;
  IF NOT pg_catalog.has_column_privilege('authenticated','public.businesses','social_links','INSERT')
     OR NOT pg_catalog.has_column_privilege('authenticated','public.businesses','social_links','UPDATE') THEN
    RAISE EXCEPTION 'authenticated is missing social_links write grants';
  END IF;
  IF pg_catalog.has_column_privilege('authenticated','public.businesses','deleted_at','UPDATE') THEN
    RAISE EXCEPTION 'authenticated unexpectedly has direct deleted_at update privilege';
  END IF;

  IF NOT pg_catalog.has_function_privilege('authenticated','public.merchant_soft_delete_business(uuid)','EXECUTE')
     OR pg_catalog.has_function_privilege('anon','public.merchant_soft_delete_business(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'merchant soft-delete RPC grants are incorrect';
  END IF;
  IF NOT pg_catalog.has_function_privilege('authenticated','public.merchant_restore_business(uuid)','EXECUTE')
     OR pg_catalog.has_function_privilege('anon','public.merchant_restore_business(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'merchant restore RPC grants are incorrect';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname='public' AND tablename='businesses'
      AND policyname='nargis_merchant_deleted_read_anon_v1' AND permissive='RESTRICTIVE'
  ) THEN
    RAISE EXCEPTION 'business anon deleted-row guard is missing';
  END IF;

  FOREACH view_definition IN ARRAY ARRAY[
    'catalog_items','offers','business_directory_sections','ad_campaigns_v1'
  ] LOOP
    IF pg_catalog.to_regclass('public.' || view_definition) IS NULL THEN
      RAISE EXCEPTION 'expected business-linked table public.% is missing', view_definition;
    END IF;
    SELECT count(*) INTO policy_count
    FROM pg_catalog.pg_policies
    WHERE schemaname='public' AND tablename=view_definition
      AND policyname='nargis_business_not_deleted_anon_v1'
      AND permissive='RESTRICTIVE';
    IF policy_count <> 1 THEN
      RAISE EXCEPTION 'restrictive anon soft-delete guard missing on public.%', view_definition;
    END IF;
  END LOOP;

  IF pg_catalog.to_regclass('public.listing_photos_v5') IS NULL THEN
    RAISE EXCEPTION 'listing_photos_v5 is missing after the tracked migration chain';
  END IF;
  SELECT count(*) INTO policy_count
  FROM pg_catalog.pg_policies
  WHERE schemaname='public' AND tablename='listing_photos_v5'
    AND policyname IN (
      'nargis_listing_photo_deleted_business_guard_anon_v1',
      'nargis_listing_photo_deleted_business_guard_auth_v1'
    )
    AND permissive='RESTRICTIVE' AND cmd='ALL'
    AND qual LIKE '%business_not_deleted%';
  IF policy_count <> 2 THEN
    RAISE EXCEPTION 'separate anon/auth deleted-business guards missing from listing_photos_v5';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname='public' AND tablename='listing_photos_v5'
      AND policyname='nargis_listing_photo_deleted_business_guard_anon_v1'
      AND roles @> ARRAY['anon']::name[]
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname='public' AND tablename='listing_photos_v5'
      AND policyname='nargis_listing_photo_deleted_business_guard_auth_v1'
      AND roles @> ARRAY['authenticated']::name[]
  ) THEN
    RAISE EXCEPTION 'listing photo deleted-business policies have incorrect role scopes';
  END IF;

  IF pg_catalog.pg_get_functiondef('public.merchant_soft_delete_business(uuid)'::regprocedure)
       NOT ILIKE '%require_active_session%'
     OR pg_catalog.pg_get_functiondef('public.merchant_restore_business(uuid)'::regprocedure)
       NOT ILIKE '%require_active_session%' THEN
    RAISE EXCEPTION 'merchant archive/restore RPCs do not enforce active account sessions';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.listing_photos_v5'::regclass
      AND conname='listing_photos_v5_image_b64_check'
      AND pg_catalog.pg_get_constraintdef(oid) LIKE '%/9j/%'
      AND pg_catalog.pg_get_constraintdef(oid) LIKE '%UklGR%'
  ) THEN
    RAISE EXCEPTION 'listing_photos_v5 must accept legacy JPEG and WebP payloads';
  END IF;

  SELECT pg_catalog.pg_get_viewdef('nargis_public_lookup.visible_business_ids'::regclass, true)
  INTO view_definition;
  IF position('deleted_at' IN view_definition) = 0 THEN
    RAISE EXCEPTION 'public business lookup view does not exclude deleted_at';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid='public.businesses'::regclass
      AND tgname='nargis_disable_deleted_business_campaigns_v1'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'business delete campaign shutdown trigger is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid='public.ad_campaigns_v1'::regclass
      AND tgname='nargis_guard_deleted_business_campaign_v1'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'campaign deleted-destination guard trigger is missing';
  END IF;
END
$full_chain$;
