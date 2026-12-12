begin;
-- Convert the merchant's accepted request into a disabled draft and reserved booking atomically.
-- The price is read from the locked request, never from the caller.
create function public.convert_ad_request_v2(p_request uuid,p_topics text[] default '{}',p_keywords text[] default '{}')
 returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.ad_requests_v1%rowtype; p public.ad_packages_v1%rowtype; b public.businesses%rowtype; cid uuid; start_at timestamptz:=now(); slots text[];
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members where user_id=auth.uid()) then raise exception 'admin required' using errcode='42501';end if;
 select * into r from public.ad_requests_v1 where id=p_request for update;
 if not found then raise exception 'request unavailable';end if;
 if r.status='linked' and r.campaign_id is not null then return r.campaign_id;end if;
 if r.status<>'accepted' or r.quoted_price is null then raise exception 'merchant acceptance required';end if;
 select * into p from public.ad_packages_v1 where id=r.package_id;
 select * into b from public.businesses where id=r.business_id and status='approved' and not paused;
 if b.id is null or b.owner_id<>r.requester_id then raise exception 'business unavailable';end if;
 slots:=p.placements;
 if 'A06'=any(slots) then raise exception 'offer destination requires manual campaign review';end if;
 if slots && array['A04','A05','A07','A08','A09','A10']::text[] and cardinality(coalesce(p_topics,'{}'))=0 then raise exception 'review targeting topics first';end if;
 cid:=public.save_smart_ad_v1(
 jsonb_build_object('title',r.title,'business_id',r.business_id,'target_kind','business','target_value',r.business_id::text,'placements',slots,'topics',coalesce(p_topics,'{}'),'keywords',coalesce(p_keywords,'{}'),'areas',array[b.area_id],'starts_at',start_at,'ends_at',start_at+make_interval(days=>r.preferred_days),'enabled',false,'approval_status','draft','priority',50,'quality',50),
 case when r.creative_b64 is not null then jsonb_build_object('media_type',r.creative_type,'media_b64',r.creative_b64) else null end,
 jsonb_build_object('agreed_amount',r.quoted_price,'received_amount',0,'status','reserved'),null);
 update public.ad_requests_v1 set status='linked',campaign_id=cid where id=r.id;
 return cid;
end $$;
revoke all on function public.convert_ad_request_v2(uuid,text[],text[]) from public,anon,authenticated;
grant execute on function public.convert_ad_request_v2(uuid,text[],text[]) to authenticated;
-- Aggregate real published requests, not search history. No resident identifiers or query text leave the function.
create function nargis_growth_private.merchant_demand_v2(p_business uuid)
 returns jsonb language plpgsql stable security definer set search_path='' as $$
declare b public.businesses%rowtype; n bigint; matched bigint; catalog_count bigint;
begin
 select * into b from public.businesses where id=p_business and owner_id=auth.uid() and status='approved' and not paused;
 if b.id is null or auth.uid() is null then raise exception 'owner required' using errcode='42501';end if;
 select count(*) into catalog_count from public.catalog_items i where i.business_id=b.id and i.status='approved' and i.available;
 select count(*),count(*) filter(where exists(
  select 1 from public.catalog_items i
  where i.business_id=b.id and i.status='approved' and i.available
  and cardinality(nargis_growth_private.notice_tokens_v1(i.name))>0
  and nargis_growth_private.notice_tokens_v1(i.name)<@nargis_growth_private.notice_tokens_v1(c.title||' '||c.description)
 )) into n,matched
 from public.community_posts c where c.kind in ('request','urgent_service') and c.status='approved' and c.area_id=b.area_id and c.created_at>=now()-interval '30 days' and c.author_id<>b.owner_id;
 return jsonb_build_object('days',30,'area_requests',n,'matching_requests',matched,'catalog_items',catalog_count,'source','published_requests');
end $$;
revoke all on function nargis_growth_private.merchant_demand_v2(uuid) from public,anon,authenticated;
grant execute on function nargis_growth_private.merchant_demand_v2(uuid) to authenticated;
create function public.merchant_demand_v2(p_business uuid) returns jsonb language sql stable security invoker set search_path='' as $$select nargis_growth_private.merchant_demand_v2(p_business)$$;
revoke all on function public.merchant_demand_v2(uuid) from public,anon,authenticated;
grant execute on function public.merchant_demand_v2(uuid) to authenticated;
commit;
