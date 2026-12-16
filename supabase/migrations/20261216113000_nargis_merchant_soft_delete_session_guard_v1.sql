-- Require a valid, non-suspended authenticated session for merchant archive/restore.
-- The shared guard checks account_controls, auth.users.banned_until and auth.sessions.
BEGIN;

CREATE OR REPLACE FUNCTION public.merchant_soft_delete_business(p_business_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM nargis_private.require_active_session();
  UPDATE public.businesses
  SET deleted_at = clock_timestamp()
  WHERE id = p_business_id
    AND owner_id = auth.uid()
    AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found, already deleted, or not owned by current user'
      USING errcode = '42501';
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
  PERFORM nargis_private.require_active_session();
  UPDATE public.businesses
  SET deleted_at = NULL
  WHERE id = p_business_id
    AND owner_id = auth.uid()
    AND deleted_at IS NOT NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found, not deleted, or not owned by current user'
      USING errcode = '42501';
  END IF;
  RETURN true;
END
$function$;

REVOKE ALL ON FUNCTION public.merchant_soft_delete_business(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.merchant_soft_delete_business(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.merchant_restore_business(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.merchant_restore_business(uuid) TO authenticated;

COMMIT;
