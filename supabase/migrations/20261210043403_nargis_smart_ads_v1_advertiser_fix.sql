begin;
create or replace function public.save_smart_ad_v1(p_campaign jsonb,p_creative jsonb,p_booking jsonb,p_id uuid default null)
 returns uuid language plpgsql security invoker set search_path='' as $$
declare v record; b record; m record; advertiser_id uuid; result_id uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members a where a.user_id=auth.uid()) then raise exception 'admin required' using errcode='42501'; end if;
 select * into v from jsonb_to_record(p_campaign) as x(title text,business_id uuid,target_kind text,target_value text,placements text[],topics text[],keywords text[],areas text[],starts_at timestamptz,ends_at timestamptz,enabled boolean,approval_status text,priority smallint,quality smallint);
 if v.title is null or v.target_kind is null or v.target_value is null or v.starts_at is null or v.ends_at is null or v.enabled is null or v.approval_status is null then raise exception 'incomplete campaign';end if;
 if v.topics is null or not(v.topics <@ array['pizza','restaurant','dessert','market','produce','ac','appliance','electrician','plumbing','sanitary','fitness','sportswear','nursery','kidswear','stationery','furniture','moving','curtain','salonWomen','salonMen','cosmetics','pharmacy','services']::text[]) then raise exception 'unknown targeting topic';end if;
 if 'A06'=any(v.placements) and v.target_kind<>'offer' then raise exception 'offer destination required';end if;
 if v.placements && array['A04','A05','A07','A08','A09','A10']::text[] and cardinality(v.topics)=0 and cardinality(coalesce(v.keywords,'{}'))=0 then raise exception 'targeting required';end if;
 if 'A08'=any(v.placements) and cardinality(v.topics)=0 then raise exception 'detail topics required';end if;
 advertiser_id:=v.business_id;
 if v.target_kind='business' then
  select id into advertiser_id from public.businesses where id=v.target_value::uuid and status='approved' and not paused;
  if advertiser_id is null then raise exception 'destination unavailable';end if;
 elsif v.target_kind='product' then
  select i.business_id into advertiser_id from public.catalog_items i join public.businesses b on b.id=i.business_id where i.id=v.target_value::uuid and i.status='approved' and b.status='approved' and not b.paused;
  if advertiser_id is null then raise exception 'destination unavailable';end if;
 elsif v.target_kind='offer' then
  select o.business_id into advertiser_id from public.offers o join public.businesses b on b.id=o.business_id where o.id=v.target_value::uuid and o.status='approved' and o.starts_at<=v.starts_at and o.ends_at>=v.ends_at and b.status='approved' and not b.paused;
  if advertiser_id is null then raise exception 'offer must be valid for entire campaign';end if;
 elsif v.target_kind='post' then
  if not exists(select 1 from public.community_posts p where p.id=v.target_value::uuid and p.status='approved' and not p.closed and p.expires_at>=v.ends_at and p.kind<>'urgent_service') then raise exception 'destination unavailable';end if;
 elsif v.target_kind<>'external' then raise exception 'invalid destination';end if;
 if v.business_id is not null and advertiser_id is distinct from v.business_id then raise exception 'advertiser mismatch';end if;
 if advertiser_id is not null and not exists(select 1 from public.businesses where id=advertiser_id and status='approved' and not paused) then raise exception 'advertiser unavailable';end if;
 if 'A08'=any(v.placements) and advertiser_id is null then raise exception 'detail advertiser required';end if;
 if p_id is null then
  insert into public.ad_campaigns_v1(title,business_id,target_kind,target_value,placements,topics,keywords,areas,starts_at,ends_at,enabled,approval_status,priority,quality)
  values(btrim(v.title),advertiser_id,v.target_kind,btrim(v.target_value),v.placements,v.topics,coalesce(v.keywords,'{}'),v.areas,v.starts_at,v.ends_at,v.enabled,v.approval_status,coalesce(v.priority,50),coalesce(v.quality,50)) returning id into result_id;
 else
  update public.ad_campaigns_v1 set title=btrim(v.title),business_id=advertiser_id,target_kind=v.target_kind,target_value=btrim(v.target_value),placements=v.placements,topics=v.topics,keywords=coalesce(v.keywords,'{}'),areas=v.areas,starts_at=v.starts_at,ends_at=v.ends_at,enabled=v.enabled,approval_status=v.approval_status,priority=coalesce(v.priority,50),quality=coalesce(v.quality,50)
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
commit;
