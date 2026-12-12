-- The only anonymous privileged operation is a public aggregate, isolated from the private feedback schema.
create schema nargis_rating_internal;
revoke all on schema nargis_rating_internal from public,anon,authenticated;
grant usage on schema nargis_rating_internal to anon,authenticated;
alter function public.business_rating_summary(uuid) set schema nargis_rating_internal;
revoke all on function nargis_rating_internal.business_rating_summary(uuid) from public,anon,authenticated;
grant execute on function nargis_rating_internal.business_rating_summary(uuid) to anon,authenticated;
create function public.business_rating_summary(p_business_id uuid)
returns table(average_stars numeric,rating_count bigint)
language sql stable security invoker set search_path='' as $$
 select * from nargis_rating_internal.business_rating_summary(p_business_id)
$$;
revoke all on function public.business_rating_summary(uuid) from public,anon,authenticated;
grant execute on function public.business_rating_summary(uuid) to anon,authenticated;
