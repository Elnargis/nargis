-- Merchant-managed social links and reversible business soft deletion.
-- Safe by design: no business rows or related records are physically deleted.

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.businesses'::regclass
      AND conname = 'businesses_social_links_object_check'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT businesses_social_links_object_check
      CHECK (pg_catalog.jsonb_typeof(social_links) = 'object')
      NOT VALID;
  END IF;
END
$migration$;

ALTER TABLE public.businesses
  VALIDATE CONSTRAINT businesses_social_links_object_check;

CREATE INDEX IF NOT EXISTS businesses_active_directory_lookup_idx
  ON public.businesses (area_id, category_id, created_at DESC)
  WHERE status = 'approved'
    AND paused IS FALSE
    AND deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.merchant_soft_delete_business(p_business_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '28000';
  END IF;

  UPDATE public.businesses
  SET deleted_at = pg_catalog.clock_timestamp()
  WHERE id = p_business_id
    AND owner_id = auth.uid()
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found, already deleted, or not owned by current user'
      USING ERRCODE = '42501';
  END IF;

  RETURN true;
END
$function$;

CREATE OR REPLACE FUNCTION public.merchant_restore_business(p_business_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '28000';
  END IF;

  UPDATE public.businesses
  SET deleted_at = NULL
  WHERE id = p_business_id
    AND owner_id = auth.uid()
    AND deleted_at IS NOT NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found, not deleted, or not owned by current user'
      USING ERRCODE = '42501';
  END IF;

  RETURN true;
END
$function$;

REVOKE ALL ON FUNCTION public.merchant_soft_delete_business(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.merchant_restore_business(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.merchant_soft_delete_business(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.merchant_restore_business(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.merchant_soft_delete_business(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.merchant_restore_business(uuid) TO authenticated;

COMMENT ON COLUMN public.businesses.social_links IS
  'Validated public HTTPS links supplied by the business owner; optional keys: facebook, instagram, tiktok, youtube, website.';
COMMENT ON COLUMN public.businesses.deleted_at IS
  'Soft-delete timestamp. Non-null businesses are hidden from public directory and can be restored by their owner.';
