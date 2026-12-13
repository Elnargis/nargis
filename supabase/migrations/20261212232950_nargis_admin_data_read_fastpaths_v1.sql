-- Admin-only read paths for the notification and smart-ad workspaces.
-- Keep the public entry point invoker-only; the private implementation performs
-- explicit account-session and admin membership checks before bypassing RLS.
CREATE INDEX IF NOT EXISTS ad_campaigns_v1_admin_created_idx
  ON public.ad_campaigns_v1 (created_at DESC, id ASC);

-- The queue-count RPC scans these pending subsets. Partial indexes keep the
-- index small and make count(*) independent of unrelated historical rows.
CREATE INDEX IF NOT EXISTS business_verifications_pending_queue_idx
  ON public.business_verifications (business_id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS request_replies_pending_queue_idx
  ON public.request_replies (id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS reports_pending_queue_idx
  ON public.reports (id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS loyalty_programs_pending_queue_idx
  ON public.loyalty_programs (business_id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS group_campaigns_pending_queue_idx
  ON public.group_campaigns (id)
  WHERE status = 'pending';

CREATE OR REPLACE FUNCTION nargis_growth_private.ad_admin_campaigns_read_v1(
  p_limit integer DEFAULT 2001,
  p_offset integer DEFAULT 0
)
RETURNS SETOF jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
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
    RAISE EXCEPTION 'admin access required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT jsonb_build_object(
    'id', c.id,
    'business_id', c.business_id,
    'title', c.title,
    'target_kind', c.target_kind,
    'target_value', c.target_value,
    'placements', c.placements,
    'topics', c.topics,
    'keywords', c.keywords,
    'areas', c.areas,
    'starts_at', c.starts_at,
    'ends_at', c.ends_at,
    'enabled', c.enabled,
    'approval_status', c.approval_status,
    'payment_status', c.payment_status,
    'priority', c.priority,
    'quality', c.quality,
    'created_at', c.created_at,
    'ad_creatives_v1', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'campaign_id', cr.campaign_id,
        'media_type', cr.media_type
      ))
      FROM public.ad_creatives_v1 cr
      WHERE cr.campaign_id = c.id
    ), '[]'::jsonb),
    'ad_bookings_v1', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'campaign_id', b.campaign_id,
        'agreed_amount', b.agreed_amount,
        'received_amount', b.received_amount,
        'status', b.status,
        'confirmed_at', b.confirmed_at,
        'currency', b.currency
      ))
      FROM public.ad_bookings_v1 b
      WHERE b.campaign_id = c.id
    ), '[]'::jsonb)
  )
  FROM public.ad_campaigns_v1 c
  ORDER BY c.created_at DESC, c.id ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 2001), 1), 2001)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$function$;

REVOKE ALL ON FUNCTION nargis_growth_private.ad_admin_campaigns_read_v1(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION nargis_growth_private.ad_admin_campaigns_read_v1(integer, integer) FROM anon;
GRANT USAGE ON SCHEMA nargis_growth_private TO authenticated;
GRANT EXECUTE ON FUNCTION nargis_growth_private.ad_admin_campaigns_read_v1(integer, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.ad_admin_campaigns_read_v1(
  p_limit integer DEFAULT 2001,
  p_offset integer DEFAULT 0
)
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SET search_path = ''
AS $function$
  SELECT * FROM nargis_growth_private.ad_admin_campaigns_read_v1(p_limit, p_offset)
$function$;

REVOKE ALL ON FUNCTION public.ad_admin_campaigns_read_v1(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ad_admin_campaigns_read_v1(integer, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.ad_admin_campaigns_read_v1(integer, integer) TO authenticated;
