create function public.business_rating_summaries(p_business_ids uuid[])
returns table(business_id uuid,average_stars numeric,rating_count bigint)
language sql stable security invoker set search_path='' as $$
 select x.id,s.average_stars,s.rating_count
 from (select distinct id from unnest(p_business_ids) id limit 30) x
 cross join lateral public.business_rating_summary(x.id) s
$$;
revoke all on function public.business_rating_summaries(uuid[]) from public,anon,authenticated;
grant execute on function public.business_rating_summaries(uuid[]) to anon,authenticated;
