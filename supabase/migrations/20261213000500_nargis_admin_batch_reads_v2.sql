-- Replace per-row correlated reads with set-based aggregation for admin campaign
-- and notification statistics. Existing PK/FK indexes cover campaign_id and
-- broadcast_id joins; no additional indexes are required.
CREATE OR REPLACE FUNCTION nargis_growth_private.ad_admin_campaigns_read_v1(
  p_limit integer DEFAULT 2001,
  p_offset integer DEFAULT 0
)
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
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
$function$;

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
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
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
$function$;
