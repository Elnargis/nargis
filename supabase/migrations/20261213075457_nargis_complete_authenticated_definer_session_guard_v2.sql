-- NARGIS complete authenticated SECURITY DEFINER session guard V2.
-- Extends the focused 21-RPC matrix remediation to the remaining authenticated
-- SECURITY DEFINER implementations, including private callees behind public wrappers.
-- Anonymous telemetry and intentionally public read functions remain explicitly exempt.

BEGIN;

-- These SQL SECURITY DEFINER functions were not covered by the PL/pgSQL-only
-- injection in V1. Recreate them as PL/pgSQL and guard before evaluating data.
CREATE OR REPLACE FUNCTION nargis_growth_private.notice_can_send_v2()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM nargis_private.require_active_session();
  RETURN auth.uid() IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM nargis_growth_private.notification_permissions_v2
       WHERE user_id = auth.uid()
         AND can_send
     );
END
$function$;

CREATE OR REPLACE FUNCTION nargis_private.my_account_control()
RETURNS TABLE(suspended boolean, reason text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM nargis_private.require_active_session();
  RETURN QUERY
  SELECT c.suspended, c.reason
  FROM nargis_private.account_controls c
  WHERE c.user_id = auth.uid();
END
$function$;

CREATE OR REPLACE FUNCTION nargis_growth_private.merchant_campaigns_v1()
RETURNS TABLE(
  campaign_id uuid,
  title text,
  placements text[],
  starts_at timestamptz,
  ends_at timestamptz,
  enabled boolean,
  approval_status text,
  payment_status text,
  impressions bigint,
  clicks bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM nargis_private.require_active_session();
  RETURN QUERY
  SELECT
    c.id,
    c.title,
    c.placements,
    c.starts_at,
    c.ends_at,
    c.enabled,
    c.approval_status,
    c.payment_status,
    COALESCE(s.impressions, 0)::bigint,
    COALESCE(s.clicks, 0)::bigint
  FROM public.ad_campaigns_v1 c
  JOIN public.businesses b ON b.id = c.business_id
  LEFT JOIN LATERAL (
    SELECT sum(d.impressions) AS impressions, sum(d.clicks) AS clicks
    FROM public.ad_daily_stats_v1 d
    WHERE d.campaign_id = c.id
  ) s ON true
  WHERE auth.uid() IS NOT NULL
    AND b.owner_id = auth.uid()
  ORDER BY c.created_at DESC
  LIMIT 100;
END
$function$;

-- Preserve the existing set-based batch projection and exact pagination/order.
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
BEGIN
  PERFORM nargis_private.require_active_session();
  RETURN QUERY
  WITH campaign_page AS MATERIALIZED (
    SELECT c.*
    FROM public.ad_campaigns_v1 c
    ORDER BY c.created_at DESC, c.id ASC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 2001), 1), 2001)
    OFFSET GREATEST(COALESCE(p_offset, 0), 0)
  ),
  creative_rows AS (
    SELECT cr.campaign_id,
           jsonb_agg(jsonb_build_object(
             'campaign_id', cr.campaign_id,
             'media_type', cr.media_type
           )) AS items
    FROM public.ad_creatives_v1 cr
    JOIN campaign_page cp ON cp.id = cr.campaign_id
    GROUP BY cr.campaign_id
  ),
  booking_rows AS (
    SELECT b.campaign_id,
           jsonb_agg(jsonb_build_object(
             'campaign_id', b.campaign_id,
             'agreed_amount', b.agreed_amount,
             'received_amount', b.received_amount,
             'status', b.status,
             'confirmed_at', b.confirmed_at,
             'currency', b.currency
           )) AS items
    FROM public.ad_bookings_v1 b
    JOIN campaign_page cp ON cp.id = b.campaign_id
    GROUP BY b.campaign_id
  )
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
    'ad_creatives_v1', COALESCE(cr.items, '[]'::jsonb),
    'ad_bookings_v1', COALESCE(br.items, '[]'::jsonb)
  )
  FROM campaign_page c
  LEFT JOIN creative_rows cr ON cr.campaign_id = c.id
  LEFT JOIN booking_rows br ON br.campaign_id = c.id
  ORDER BY c.created_at DESC, c.id ASC;
END
$function$;

-- Preserve the existing aggregate columns, state buckets, and selected-ID semantics.
CREATE OR REPLACE FUNCTION nargis_growth_private.broadcast_stats_v2(p_ids uuid[])
RETURNS TABLE(
  broadcast_id uuid,
  read_count bigint,
  opened_count bigint,
  push_pending bigint,
  push_accepted bigint,
  push_not_delivered bigint,
  push_cancelled bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM nargis_private.require_active_session();
  RETURN QUERY
  WITH selected_broadcasts AS MATERIALIZED (
    SELECT b.id
    FROM public.smart_broadcasts_v1 b
    WHERE nargis_growth_private.notice_can_send_v2()
      AND cardinality(p_ids) BETWEEN 1 AND 50
      AND b.id = ANY(p_ids)
  ),
  inbox_counts AS (
    SELECT n.broadcast_id,
           count(*) FILTER (WHERE n.is_read) AS read_count,
           count(*) FILTER (WHERE n.opened_at IS NOT NULL) AS opened_count
    FROM public.smart_notice_inbox_v1 n
    JOIN selected_broadcasts s ON s.id = n.broadcast_id
    GROUP BY n.broadcast_id
  ),
  push_counts AS (
    SELECT j.broadcast_id,
           count(*) FILTER (WHERE j.state IN ('pending','leased')) AS pending,
           count(*) FILTER (WHERE j.state = 'accepted') AS accepted,
           count(*) FILTER (WHERE j.state = 'not_delivered') AS not_delivered,
           count(*) FILTER (WHERE j.state = 'cancelled') AS cancelled
    FROM nargis_growth_private.push_delivery_audit_v2 j
    JOIN selected_broadcasts s ON s.id = j.broadcast_id
    GROUP BY j.broadcast_id
  )
  SELECT s.id,
         COALESCE(i.read_count, 0),
         COALESCE(i.opened_count, 0),
         COALESCE(p.pending, 0),
         COALESCE(p.accepted, 0),
         COALESCE(p.not_delivered, 0),
         COALESCE(p.cancelled, 0)
  FROM selected_broadcasts s
  LEFT JOIN inbox_counts i ON i.broadcast_id = s.id
  LEFT JOIN push_counts p ON p.broadcast_id = s.id;
END
$function$;

-- Preserve least-privilege grants after CREATE OR REPLACE.
REVOKE ALL ON FUNCTION nargis_growth_private.notice_can_send_v2() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION nargis_growth_private.notice_can_send_v2() TO authenticated;
REVOKE ALL ON FUNCTION nargis_private.my_account_control() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION nargis_private.my_account_control() TO authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.merchant_campaigns_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION nargis_growth_private.merchant_campaigns_v1() TO authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.ad_admin_campaigns_read_v1(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION nargis_growth_private.ad_admin_campaigns_read_v1(integer, integer) TO authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.broadcast_stats_v2(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION nargis_growth_private.broadcast_stats_v2(uuid[]) TO authenticated;

-- Public RPC wrappers do not need SECURITY DEFINER. Keep privilege elevation in
-- the private implementations, where the session guard is enforced, and expose
-- only SECURITY INVOKER wrappers to PostgREST.
GRANT USAGE ON SCHEMA nargis_private, nargis_growth_private TO authenticated;

-- Rating reply/moderation private implementations are optional in this schema line.
-- If present (for deployments that already carry them), wrap and grant them safely;
-- do not fabricate missing RPCs in a clean migration replay.
DO $optional_rating_wrappers$
BEGIN
  IF to_regprocedure('nargis_private.reply_business_rating(uuid,uuid,text)') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION nargis_private.reply_business_rating(uuid,uuid,text) TO authenticated';
    EXECUTE $sql$
      CREATE OR REPLACE FUNCTION public.reply_business_rating(
        p_business_id uuid, p_reviewer_id uuid, p_reply text
      ) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = ''
      AS $body$ SELECT nargis_private.reply_business_rating(p_business_id,p_reviewer_id,p_reply) $body$
    $sql$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.reply_business_rating(uuid,uuid,text) FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.reply_business_rating(uuid,uuid,text) TO authenticated';
  END IF;
  IF to_regprocedure('nargis_private.moderate_business_rating(uuid,uuid,text)') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION nargis_private.moderate_business_rating(uuid,uuid,text) TO authenticated';
    EXECUTE $sql$
      CREATE OR REPLACE FUNCTION public.moderate_business_rating(
        p_business_id uuid, p_reviewer_id uuid, p_status text
      ) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = ''
      AS $body$ SELECT nargis_private.moderate_business_rating(p_business_id,p_reviewer_id,p_status) $body$
    $sql$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.moderate_business_rating(uuid,uuid,text) FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.moderate_business_rating(uuid,uuid,text) TO authenticated';
  END IF;
END
$optional_rating_wrappers$;

GRANT EXECUTE ON FUNCTION nargis_growth_private.record_personal_search_interest_v1(text[], text, uuid) TO authenticated;



CREATE OR REPLACE FUNCTION public.record_personal_search_interest_v1(
  p_topics text[],
  p_source_kind text,
  p_source_id uuid
)
RETURNS boolean
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT nargis_growth_private.record_personal_search_interest_v1(
    p_topics, p_source_kind, p_source_id
  )
$function$;

REVOKE ALL ON FUNCTION public.record_personal_search_interest_v1(text[], text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_personal_search_interest_v1(text[], text, uuid) TO authenticated;

-- v5_verified_google is an internal authorization helper. Its callers execute
-- as the function owner; direct authenticated execution is unnecessary.
REVOKE ALL ON FUNCTION nargis_private.v5_verified_google(uuid)
  FROM PUBLIC, anon, authenticated;

-- Patch every authenticated-executable PL/pgSQL SECURITY DEFINER function in
-- the application schemas, not only a hand-maintained list of RPC names.
-- Guest telemetry is intentionally exempt: these endpoints validate their own
-- anonymous event/session nonce contracts and remain available without JWT sessions.
-- Also patch private implementations called by public SECURITY DEFINER wrappers.
DO $migration$
DECLARE
  r record;
  v_definition text;
  v_patched text;
  v_pattern constant text := '(?im)^([[:blank:]]*BEGIN[[:blank:]]*)$';
  v_guard constant text := E'BEGIN\n  PERFORM nargis_private.require_active_session();';
  v_inline_pattern constant text := '(?is)(AS[[:space:]]+\$[^$]*\$[[:space:]]*)BEGIN\M';
  v_inline_guard constant text := E'\\1BEGIN\n  PERFORM nargis_private.require_active_session();';
  v_internal_callees constant text[] := ARRAY[
    'reply_business_rating',
    'moderate_business_rating',
    'record_personal_search_interest_v1'
  ];
  v_sql_safe_allowlist constant text[] := ARRAY[
    'nargis_private.is_account_access_allowed',
    'nargis_growth_private.broadcast_v1',
    'nargis_growth_private.can_upload_notice_image_v2',
    'nargis_growth_private.push_public_key_v1',
    'nargis_rating_internal.business_rating_summaries',
    'nargis_rating_internal.business_rating_summary',
    'public.business_rating_public_comments',
    'nargis_ads_private.delivery_load_v2'
  ];
BEGIN
  FOR r IN
    SELECT p.oid, n.nspname, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_language l ON l.oid = p.prolang
    WHERE p.prokind = 'f'
      AND p.prosecdef
      AND l.lanname = 'plpgsql'
      AND p.prorettype <> 'trigger'::regtype
      AND n.nspname IN ('public', 'nargis_private', 'nargis_growth_private', 'nargis_ads_private', 'nargis_rating_internal')
      AND NOT (
        (n.nspname = 'nargis_growth_private' AND p.proname = 'record_search_interest_v2')
        OR (n.nspname = 'nargis_ads_private' AND p.proname = 'record_ad_event_v1')
      )
      AND (
        has_function_privilege('authenticated', p.oid, 'EXECUTE')
        OR p.proname = ANY (v_internal_callees)
      )
    ORDER BY n.nspname, p.proname, p.oid
  LOOP
    v_definition := pg_get_functiondef(r.oid);
    IF position('PERFORM nargis_private.require_active_session();' IN v_definition) = 0 THEN
      v_patched := regexp_replace(v_definition, v_pattern, v_guard, 'i');
      if v_patched = v_definition then
        v_patched := regexp_replace(v_definition, v_inline_pattern, v_inline_guard, 'i');
      end if;
      IF v_patched = v_definition THEN
        RAISE EXCEPTION 'Could not inject active-session guard into %.% (OID %)',
          r.nspname, r.proname, r.oid;
      END IF;
      EXECUTE v_patched;
    END IF;
  END LOOP;

  -- Fail closed for every authenticated-executable PL/pgSQL SECURITY DEFINER
  -- function in scope, including newly added functions. Anonymous telemetry is
  -- the only named exception and remains separately tested.
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_language l ON l.oid = p.prolang
    WHERE p.prokind = 'f'
      AND p.prosecdef
      AND l.lanname = 'plpgsql'
      AND p.prorettype <> 'trigger'::regtype
      AND n.nspname IN ('public', 'nargis_private', 'nargis_growth_private', 'nargis_ads_private', 'nargis_rating_internal')
      AND NOT (
        (n.nspname = 'nargis_growth_private' AND p.proname = 'record_search_interest_v2')
        OR (n.nspname = 'nargis_ads_private' AND p.proname = 'record_ad_event_v1')
      )
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND position(
        'PERFORM nargis_private.require_active_session();'
        IN pg_get_functiondef(p.oid)
      ) = 0
  ) THEN
    RAISE EXCEPTION 'An authenticated PL/pgSQL SECURITY DEFINER function remains without an active-session guard';
  END IF;

  -- The private callees behind these public SECURITY DEFINER wrappers must be
  -- guarded even though their EXECUTE grant is intentionally revoked.
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_language l ON l.oid = p.prolang
    WHERE p.prokind = 'f'
      AND p.prosecdef
      AND l.lanname = 'plpgsql'
      AND p.prorettype <> 'trigger'::regtype
      AND n.nspname IN ('nargis_private', 'nargis_growth_private')
      AND p.proname = ANY (v_internal_callees)
      AND position(
        'PERFORM nargis_private.require_active_session();'
        IN pg_get_functiondef(p.oid)
      ) = 0
  ) THEN
    RAISE EXCEPTION 'A private SECURITY DEFINER callee behind a public wrapper remains unguarded';
  END IF;
  -- SQL SECURITY DEFINER functions need either a direct guard or a narrowly
  -- documented safe/delegating allowlist. This catches future SQL RPC additions.
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_language l ON l.oid = p.prolang
    WHERE p.prokind = 'f'
      AND p.prosecdef
      AND l.lanname = 'sql'
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND n.nspname IN ('public', 'nargis_private', 'nargis_growth_private', 'nargis_ads_private', 'nargis_rating_internal')
      AND (n.nspname || '.' || p.proname) <> ALL (v_sql_safe_allowlist)
      AND position('require_active_session' IN pg_get_functiondef(p.oid)) = 0
      AND position('is_account_access_allowed' IN pg_get_functiondef(p.oid)) = 0
  ) THEN
    RAISE EXCEPTION 'An authenticated SQL SECURITY DEFINER function remains without a guard or explicit safe/delegating allowlist entry';
  END IF;

END
$migration$;

COMMENT ON FUNCTION nargis_private.require_active_session() IS
  'Fails closed unless the authenticated JWT session is present, active, owned by auth.uid(), and the account is allowed.';

COMMIT;
