-- Admin queue counts were executing twelve RLS-filtered table scans per dashboard refresh.
-- Move the aggregate into a private, non-exposed helper with explicit account-session
-- and admin checks before bypassing row policies. The public RPC remains invoker-only.
CREATE OR REPLACE FUNCTION nargis_private.admin_queue_counts_fast_v1()
RETURNS TABLE(entity_type text, total bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_session uuid := NULLIF(((SELECT auth.jwt()) ->> 'session_id'), '')::uuid;
BEGIN
  IF v_user IS NULL
     OR NOT nargis_private.is_account_access_allowed(v_user, v_session)
     OR NOT EXISTS (
       SELECT 1 FROM public.admin_members a WHERE a.user_id = v_user
     )
  THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT 'businesses'::text, count(*)::bigint
    FROM public.businesses WHERE status = 'pending'
  UNION ALL
  SELECT 'catalog_items'::text, count(*)::bigint
    FROM public.catalog_items WHERE status = 'pending'
  UNION ALL
  SELECT 'offers'::text, count(*)::bigint
    FROM public.offers WHERE status = 'pending'
  UNION ALL
  SELECT 'community_posts'::text, count(*)::bigint
    FROM public.community_posts
   WHERE status = 'pending' AND NOT closed AND expires_at > now()
  UNION ALL
  SELECT 'request_replies'::text, count(*)::bigint
    FROM public.request_replies WHERE status = 'pending'
  UNION ALL
  SELECT 'business_verifications'::text, count(*)::bigint
    FROM public.business_verifications WHERE status = 'pending'
  UNION ALL
  SELECT 'reports'::text, count(*)::bigint
    FROM public.reports WHERE status = 'pending'
  UNION ALL
  SELECT 'loyalty_programs'::text, count(*)::bigint
    FROM public.loyalty_programs WHERE status = 'pending'
  UNION ALL
  SELECT 'group_campaigns'::text, count(*)::bigint
    FROM public.group_campaigns WHERE status = 'pending'
  UNION ALL
  SELECT 'entity_photos'::text, count(*)::bigint
    FROM public.entity_photos WHERE status = 'pending'
  UNION ALL
  SELECT 'moderation_appeals'::text, count(*)::bigint
    FROM public.moderation_appeals WHERE status = 'pending'
  UNION ALL
  SELECT 'account_requests'::text, count(*)::bigint
    FROM public.account_requests WHERE status = 'pending';
END
$function$;

REVOKE ALL ON FUNCTION nargis_private.admin_queue_counts_fast_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION nargis_private.admin_queue_counts_fast_v1() FROM anon;
GRANT EXECUTE ON FUNCTION nargis_private.admin_queue_counts_fast_v1() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_queue_counts()
RETURNS TABLE(entity_type text, total bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT * FROM nargis_private.admin_queue_counts_fast_v1()
$function$;
