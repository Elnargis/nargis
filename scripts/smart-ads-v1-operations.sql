-- Smart Ads V1: atomic admin save and privacy-preserving aggregate reporting.
begin;
alter policy ad_campaign_public_v1 on public.ad_campaigns_v1 using(
 enabled and approval_status='approved' and payment_status='confirmed' and starts_at<=now() and ends_at>now()
 and (business_id is null or exists(select 1 from public.businesses b where b.id=ad_campaigns_v1.business_id and b.status='approved' and not b.paused))
 and case target_kind
 when 'business' then exists(select 1 from public.businesses b where b.id=target_value::uuid and b.status='approved' and not b.paused)
 when 'product' then exists(select 1 from public.catalog_items i join public.businesses b on b.id=i.business_id where i.id=target_value::uuid and i.status='approved' and b.status='approved' and not b.paused)
 when 'offer' then exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=target_value::uuid and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused)
 when 'post' then exists(select 1 from public.community_posts p where p.id=target_value::uuid and p.status='approved' and not p.closed and p.expires_at>now() and p.kind<>'urgent_service')
 when 'external' then true else false end
);
create function public.save_smart_ad_v1(p_campaign jsonb,p_creative jsonb,p_booking jsonb,p_id uuid default null)
 returns uuid language plpgsql security invoker set search_path='' as $$
declare v record; b record; m record; owner_id uuid; result_id uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members a where a.user_id=auth.uid()) then raise exception 'admin required' using errcode='42501'; end if;
 select * into v from jsonb_to_record(p_campaign) as x(title text,business_id uuid,target_kind text,target_value text,placements text[],topics text[],keywords text[],areas text[],starts_at timestamptz,ends_at timestamptz,enabled boolean,approval_status text,priority smallint,quality smallint);
 if v.title is null or v.target_kind is null or v.target_value is null or v.starts_at is null or v.ends_at is null or v.enabled is null or v.approval_status is null then raise exception 'incomplete campaign';end if;
 if v.topics is null or not(v.topics <@ array['pizza','restaurant','dessert','market','produce','ac','appliance','electrician','plumbing','sanitary','fitness','sportswear','nursery','kidswear','stationery','furniture','moving','curtain','salonWomen','salonMen','cosmetics','pharmacy','services']::text[]) then raise exception 'unknown targeting topic';end if;
 if 'A06'=any(v.placements) and v.target_kind<>'offer' then raise exception 'offer destination required';end if;
 if v.placements && array['A04','A05','A07','A08','A09','A10']::text[] and cardinality(v.topics)=0 and cardinality(coalesce(v.keywords,'{}'))=0 then raise exception 'targeting required';end if;
 if 'A08'=any(v.placements) and cardinality(v.topics)=0 then raise exception 'detail topics required';end if;
 owner_id:=v.business_id;
 if v.target_kind='business' then
  select id into owner_id from public.businesses where id=v.target_value::uuid and status='approved' and not paused;
  if owner_id is null then raise exception 'destination unavailable';end if;
 elsif v.target_kind='product' then
  select i.business_id into owner_id from public.catalog_items i join public.businesses b on b.id=i.business_id where i.id=v.target_value::uuid and i.status='approved' and b.status='approved' and not b.paused;
  if owner_id is null then raise exception 'destination unavailable';end if;
 elsif v.target_kind='offer' then
  select o.business_id into owner_id from public.offers o join public.businesses b on b.id=o.business_id where o.id=v.target_value::uuid and o.status='approved' and o.starts_at<=v.starts_at and o.ends_at>=v.ends_at and b.status='approved' and not b.paused;
  if owner_id is null then raise exception 'offer must be valid for entire campaign';end if;
 elsif v.target_kind='post' then
  if not exists(select 1 from public.community_posts p where p.id=v.target_value::uuid and p.status='approved' and not p.closed and p.expires_at>=v.ends_at and p.kind<>'urgent_service') then raise exception 'destination unavailable';end if;
 elsif v.target_kind<>'external' then raise exception 'invalid destination';end if;
 if v.business_id is not null and owner_id is distinct from v.business_id then raise exception 'advertiser mismatch';end if;
 if owner_id is not null and not exists(select 1 from public.businesses where id=owner_id and status='approved' and not paused) then raise exception 'advertiser unavailable';end if;
 if 'A08'=any(v.placements) and owner_id is null then raise exception 'detail advertiser required';end if;
 if p_id is null then
  insert into public.ad_campaigns_v1(title,business_id,target_kind,target_value,placements,topics,keywords,areas,starts_at,ends_at,enabled,approval_status,priority,quality)
  values(btrim(v.title),owner_id,v.target_kind,btrim(v.target_value),v.placements,v.topics,coalesce(v.keywords,'{}'),v.areas,v.starts_at,v.ends_at,v.enabled,v.approval_status,coalesce(v.priority,50),coalesce(v.quality,50)) returning id into result_id;
 else
  update public.ad_campaigns_v1 set title=btrim(v.title),business_id=owner_id,target_kind=v.target_kind,target_value=btrim(v.target_value),placements=v.placements,topics=v.topics,keywords=coalesce(v.keywords,'{}'),areas=v.areas,starts_at=v.starts_at,ends_at=v.ends_at,enabled=v.enabled,approval_status=v.approval_status,priority=coalesce(v.priority,50),quality=coalesce(v.quality,50)
  where id=p_id returning id into result_id;
  if result_id is null then raise exception 'campaign unavailable';end if;
 end if;
 if p_creative is not null and p_creative<>'null'::jsonb then
  select * into m from jsonb_to_record(p_creative) as x(media_type text,media_b64 text);
  insert into public.ad_creatives_v1(campaign_id,media_type,media_b64) values(result_id,m.media_type,m.media_b64)
  on conflict(campaign_id) do update set media_type=excluded.media_type,media_b64=excluded.media_b64;
 end if;
 if v.enabled and v.approval_status='approved' and not exists(select 1 from public.ad_creatives_v1 where campaign_id=result_id) then raise exception 'creative required';end if;
 if p_booking is not null and p_booking<>'null'::jsonb then
  select * into b from jsonb_to_record(p_booking) as x(agreed_amount numeric,received_amount numeric,status text);
  insert into public.ad_bookings_v1(campaign_id,agreed_amount,received_amount,status,confirmed_at)
  values(result_id,b.agreed_amount,coalesce(b.received_amount,0),b.status,case when b.status='confirmed' then now() end)
  on conflict(campaign_id) do update set agreed_amount=excluded.agreed_amount,received_amount=excluded.received_amount,status=excluded.status,confirmed_at=case when excluded.status='confirmed' then coalesce(ad_bookings_v1.confirmed_at,now()) end;
 end if;
 return result_id;
end;
$$;
revoke all on function public.save_smart_ad_v1(jsonb,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.save_smart_ad_v1(jsonb,jsonb,jsonb,uuid) to authenticated;
-- Short-lived anonymous session receipts are not a search history or a user profile.
create table nargis_ads_private.event_receipts_v1(
 day date not null, campaign_id uuid not null references public.ad_campaigns_v1(id) on delete cascade,
 placement_id text not null references public.ad_placements_v1(id),
 session_nonce uuid not null,event text not null check(event in ('impression','click')),
 primary key(day,campaign_id,placement_id,session_nonce,event)
);
alter table nargis_ads_private.event_receipts_v1 enable row level security;
revoke all on nargis_ads_private.event_receipts_v1 from public,anon,authenticated;
create index event_receipts_session_v1_idx on nargis_ads_private.event_receipts_v1(day,session_nonce);
create function nargis_ads_private.record_ad_event_v1(p_campaign_id uuid,p_placement text,p_event text,p_session uuid)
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
revoke all on function nargis_ads_private.record_ad_event_v1(uuid,text,text,uuid) from public,anon,authenticated;
grant usage on schema nargis_ads_private to anon,authenticated;
grant execute on function nargis_ads_private.record_ad_event_v1(uuid,text,text,uuid) to anon,authenticated;
create function public.record_smart_ad_v1(p_campaign_id uuid,p_placement text,p_event text,p_session uuid)
 returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if current_user not in ('anon','authenticated') or (current_user='authenticated' and auth.uid() is null) then return false;end if;
 return nargis_ads_private.record_ad_event_v1(p_campaign_id,p_placement,p_event,p_session);
end;
$$;
revoke all on function public.record_smart_ad_v1(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.record_smart_ad_v1(uuid,text,text,uuid) to anon,authenticated;
create function public.ad_admin_summary_v1(p_days integer default 30)
 returns table(campaign_id uuid,impressions bigint,clicks bigint)
 language sql security invoker stable set search_path='' as $$
 select s.campaign_id,sum(s.impressions)::bigint,sum(s.clicks)::bigint
 from public.ad_daily_stats_v1 s
 where auth.uid() is not null and exists(select 1 from public.admin_members a where a.user_id=auth.uid())
 and s.day>=timezone('Africa/Cairo',now())::date-greatest(1,least(coalesce(p_days,30),90))+1
 group by s.campaign_id;
$$;
revoke all on function public.ad_admin_summary_v1(integer) from public,anon,authenticated;
grant execute on function public.ad_admin_summary_v1(integer) to authenticated;
commit;
