-- Replace per-business LATERAL rating summary calls with one grouped aggregate.
-- The private SECURITY DEFINER function exposes only approved, unpaused aggregate values.
CREATE OR REPLACE FUNCTION nargis_rating_internal.business_rating_summaries(p_business_ids uuid[])
RETURNS TABLE(business_id uuid, average_stars numeric, rating_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT b.id,
         round(avg(r.stars)::numeric, 1) AS average_stars,
         count(r.stars)::bigint AS rating_count
    FROM public.businesses b
    LEFT JOIN nargis_private.business_ratings r
      ON r.business_id = b.id
   WHERE b.id = ANY(COALESCE(p_business_ids, ARRAY[]::uuid[]))
     AND b.status = 'approved'
     AND NOT b.paused
   GROUP BY b.id
$function$;

REVOKE ALL ON FUNCTION nargis_rating_internal.business_rating_summaries(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION nargis_rating_internal.business_rating_summaries(uuid[]) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.business_rating_summaries(p_business_ids uuid[])
RETURNS TABLE(business_id uuid, average_stars numeric, rating_count bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT * FROM nargis_rating_internal.business_rating_summaries(p_business_ids)
$function$;

REVOKE ALL ON FUNCTION public.business_rating_summaries(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.business_rating_summaries(uuid[]) TO anon, authenticated;
