begin;
-- Only coarse recent delivery counts of currently active campaigns are exposed; no user data.
create function nargis_ads_private.delivery_load_v2(p_ids uuid[])
 returns table(campaign_id uuid,placement_id text,load_bucket bigint) language sql stable security definer set search_path='' as $$
 select c.id,s.placement_id,(sum(s.impressions)::bigint/10)*10
 from public.ad_campaigns_v1 c join public.ad_daily_stats_v1 s on s.campaign_id=c.id
 where cardinality(p_ids) between 1 and 100 and c.id=any(p_ids) and c.enabled and c.approval_status='approved' and c.payment_status='confirmed'
 and c.starts_at<=now() and c.ends_at>now() and s.placement_id=any(c.placements) and s.day>=timezone('Africa/Cairo',now())::date-6
 and (c.business_id is null or exists(select 1 from public.businesses b where b.id=c.business_id and b.status='approved' and not b.paused))
 group by c.id,s.placement_id
 $$;
revoke all on function nargis_ads_private.delivery_load_v2(uuid[]) from public,anon,authenticated;
grant execute on function nargis_ads_private.delivery_load_v2(uuid[]) to anon,authenticated;
create function public.ad_delivery_load_v2(p_ids uuid[]) returns table(campaign_id uuid,placement_id text,load_bucket bigint) language sql stable security invoker set search_path='' as $$
 select d.* from nargis_ads_private.delivery_load_v2(p_ids) d join public.ad_campaigns_v1 c on c.id=d.campaign_id
 $$;
revoke all on function public.ad_delivery_load_v2(uuid[]) from public,anon,authenticated;
grant execute on function public.ad_delivery_load_v2(uuid[]) to anon,authenticated;
create or replace function nargis_ads_private.record_ad_event_v1(p_campaign_id uuid,p_placement text,p_event text,p_session uuid)
 returns boolean language plpgsql security definer set search_path='' as $$
declare d date:=timezone('Africa/Cairo',now())::date; inserted integer;
begin
 if p_session is null or p_event is null or p_event not in ('impression','click') or p_placement is null or p_placement not in ('A01','A02','A03','A04','A05','A06','A07','A08','A09','A10') then return false;end if;
 -- Explicit eligibility checks because the collector owns the private aggregate tables.
 if not exists(select 1 from public.ad_campaigns_v1 c join public.ad_creatives_v1 m on m.campaign_id=c.id
 where c.id=p_campaign_id and p_placement=any(c.placements) and c.enabled and c.approval_status='approved' and c.payment_status='confirmed' and c.starts_at<=now() and c.ends_at>now()
 and (c.business_id is null or exists(select 1 from public.businesses b where b.id=c.business_id and b.status='approved' and not b.paused))
 and case c.target_kind
 when 'business' then exists(select 1 from public.businesses b where b.id=c.target_value::uuid and b.status='approved' and not b.paused)
 when 'product' then exists(select 1 from public.catalog_items i join public.businesses b on b.id=i.business_id where i.id=c.target_value::uuid and i.status='approved' and b.status='approved' and not b.paused)
 when 'offer' then exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=c.target_value::uuid and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused)
 when 'post' then exists(select 1 from public.community_posts p where p.id=c.target_value::uuid and p.status='approved' and not p.closed and p.expires_at>now() and p.kind<>'urgent_service')
 when 'external' then true else false end
 ) then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended(d::text||':'||p_session::text,2));
 if (select count(*) from nargis_ads_private.event_receipts_v1 where day=d and session_nonce=p_session)>=80 then return false;end if;
 insert into nargis_ads_private.event_receipts_v1 values(d,p_campaign_id,p_placement,p_session,p_event) on conflict do nothing;
 get diagnostics inserted=row_count;
 if inserted=0 then return false;end if;
 insert into public.ad_daily_stats_v1(campaign_id,placement_id,day,impressions,clicks)
 values(p_campaign_id,p_placement,d,case when p_event='impression' then 1 else 0 end,case when p_event='click' then 1 else 0 end)
 on conflict(campaign_id,placement_id,day) do update set impressions=ad_daily_stats_v1.impressions+excluded.impressions,clicks=ad_daily_stats_v1.clicks+excluded.clicks;
 -- Bounded cleanup on valid events; never retain more than two previous days of active receipts.
 delete from nargis_ads_private.event_receipts_v1 where ctid in(select ctid from nargis_ads_private.event_receipts_v1 where day<d-2 limit 100);
 return true;
end;
$$;

-- Search interest is anonymous aggregate taxonomy data, not raw queries or per-person history.
create table nargis_growth_private.search_interest_v2(
 day date not null,area text not null check(area in ('all','n1','n2')),
 topic text not null check(topic in ('pizza','restaurant','dessert','market','produce','ac','appliance','electrician','plumbing','sanitary','fitness','sportswear','nursery','kidswear','stationery','furniture','moving','curtain','salonWomen','salonMen','cosmetics','pharmacy','services')),
 searches bigint not null default 0 check(searches>=0),
 primary key(day,area,topic)
);
create table nargis_growth_private.search_receipt_v2(
 day date not null,receipt bytea not null,primary key(day,receipt)
);
alter table nargis_growth_private.search_interest_v2 enable row level security;
alter table nargis_growth_private.search_receipt_v2 enable row level security;
revoke all on nargis_growth_private.search_interest_v2,nargis_growth_private.search_receipt_v2 from public,anon,authenticated;
create function nargis_growth_private.record_search_interest_v2(p_topics text[],p_area text,p_session uuid)
 returns boolean language plpgsql security definer set search_path='' as $$
declare d date:=timezone('Africa/Cairo',now())::date;t text;added integer;
begin
 if p_session is null or p_area is null or p_area not in ('all','n1','n2') or cardinality(p_topics) not between 1 and 3 or array_position(p_topics,null) is not null or not(p_topics<@array['pizza','restaurant','dessert','market','produce','ac','appliance','electrician','plumbing','sanitary','fitness','sportswear','nursery','kidswear','stationery','furniture','moving','curtain','salonWomen','salonMen','cosmetics','pharmacy','services']::text[]) then return false;end if;
 foreach t in array p_topics loop
 insert into nargis_growth_private.search_receipt_v2(day,receipt)
 values(d,extensions.digest(p_session::text||':'||d::text||':'||p_area||':'||t,'sha256')) on conflict do nothing;
 get diagnostics added=row_count;
 if added=1 then insert into nargis_growth_private.search_interest_v2(day,area,topic,searches) values(d,p_area,t,1) on conflict(day,area,topic) do update set searches=search_interest_v2.searches+1;end if;
 end loop;
 delete from nargis_growth_private.search_receipt_v2 where ctid in(select ctid from nargis_growth_private.search_receipt_v2 where day<d-2 limit 100);
 delete from nargis_growth_private.search_interest_v2 where ctid in(select ctid from nargis_growth_private.search_interest_v2 where day<d-90 limit 100);
 return true;
end $$;
revoke all on function nargis_growth_private.record_search_interest_v2(text[],text,uuid) from public,anon,authenticated;
grant usage on schema nargis_growth_private to anon;
grant execute on function nargis_growth_private.record_search_interest_v2(text[],text,uuid) to anon,authenticated;
create function public.record_search_interest_v2(p_topics text[],p_area text,p_session uuid) returns boolean language sql security invoker set search_path='' as $$select nargis_growth_private.record_search_interest_v2(p_topics,p_area,p_session)$$;
revoke all on function public.record_search_interest_v2(text[],text,uuid) from public,anon,authenticated;
grant execute on function public.record_search_interest_v2(text[],text,uuid) to anon,authenticated;
create function nargis_growth_private.merchant_search_interest_v2(p_business uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare b public.businesses%rowtype;result jsonb;names jsonb;
begin
 select * into b from public.businesses where id=p_business and owner_id=auth.uid() and status='approved' and not paused;
 if b.id is null or auth.uid() is null then raise exception 'owner required' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('topic',topic,'searches',n) order by n desc),'[]'::jsonb) into result from
 (select topic,sum(searches)::bigint n from nargis_growth_private.search_interest_v2 where area in (b.area_id,'all') and day>=timezone('Africa/Cairo',now())::date-29 group by topic having sum(searches)>=5) s;
 select coalesce(jsonb_agg(name),'[]'::jsonb) into names from (select i.name from public.catalog_items i where i.business_id=b.id and i.status='approved' and i.available order by i.id limit 100) x;
 return jsonb_build_object('days',30,'topics',result,'catalog_names',names);
end $$;
revoke all on function nargis_growth_private.merchant_search_interest_v2(uuid) from public,anon,authenticated;
grant execute on function nargis_growth_private.merchant_search_interest_v2(uuid) to authenticated;
create function public.merchant_search_interest_v2(p_business uuid) returns jsonb language sql stable security invoker set search_path='' as $$select nargis_growth_private.merchant_search_interest_v2(p_business)$$;
revoke all on function public.merchant_search_interest_v2(uuid) from public,anon,authenticated;
grant execute on function public.merchant_search_interest_v2(uuid) to authenticated;
commit;
