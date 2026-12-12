-- Rollback of the private legacy audience only; never expose to client roles.
create function nargis_growth_private.audience_v1(p_audience text,p_area text,p_category text)
returns table(recipient_id uuid,app_role text) language sql stable security definer set search_path='' as $$
 select p.id,'resident'::text from public.profiles p where p_audience in ('all','resident') and (p_area='all' or p.area_id=p_area) and p_category is null
 union
 select b.owner_id,'business'::text from public.businesses b where p_audience in ('all','business') and b.status='approved' and not b.paused and (p_area='all' or b.area_id=p_area) and (p_category is null or b.category_id=p_category)
$$;
revoke all on function nargis_growth_private.audience_v1(text,text,text) from public,anon,authenticated,service_role;
