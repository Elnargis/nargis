begin;
create or replace function nargis_ads_private.record_ad_event_v1(p_campaign_id uuid,p_placement text,p_event text,p_session uuid)
 returns boolean language plpgsql security definer set search_path='' as $$
declare d date:=timezone('Africa/Cairo',now())::date; inserted integer; auth_receipt bytea; receipt_secret text; v_bucket timestamptz:=date_trunc('minute',now());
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
 if auth.uid() is not null then
  select decrypted_secret into receipt_secret from vault.decrypted_secrets where name='nargis-ad-dedup-v2';
  if receipt_secret is null then return false;end if;
  auth_receipt:=extensions.hmac(convert_to(auth.uid()::text||':'||d::text||':'||p_campaign_id::text||':'||p_placement||':'||p_event,'UTF8'),convert_to(receipt_secret,'UTF8'),'sha256');
  perform pg_advisory_xact_lock(hashtextextended(encode(auth_receipt,'hex'),3));
  if exists(select 1 from nargis_ads_private.ad_auth_receipts_v2 where day=d and receipt=auth_receipt) then return false;end if;
 end if;
 if (select count(*) from nargis_ads_private.event_receipts_v1 where day=d and session_nonce=p_session)>=80 then return false;end if;
 insert into nargis_ads_private.event_receipts_v1 values(d,p_campaign_id,p_placement,p_session,p_event) on conflict do nothing;
 get diagnostics inserted=row_count;
 if inserted=0 then return false;end if;
 insert into nargis_ads_private.ad_event_rate_v2(bucket,campaign_id,placement_id,accepted_count) values(v_bucket,p_campaign_id,p_placement,1)
 on conflict(bucket,campaign_id,placement_id) do update set accepted_count=ad_event_rate_v2.accepted_count+1 where ad_event_rate_v2.accepted_count<300;
 get diagnostics inserted=row_count;
 if inserted=0 then delete from nargis_ads_private.event_receipts_v1 where day=d and campaign_id=p_campaign_id and placement_id=p_placement and session_nonce=p_session and event=p_event;return false;end if;
 if auth_receipt is not null then insert into nargis_ads_private.ad_auth_receipts_v2(day,receipt) values(d,auth_receipt);end if;
 insert into public.ad_daily_stats_v1(campaign_id,placement_id,day,impressions,clicks)
 values(p_campaign_id,p_placement,d,case when p_event='impression' then 1 else 0 end,case when p_event='click' then 1 else 0 end)
 on conflict(campaign_id,placement_id,day) do update set impressions=ad_daily_stats_v1.impressions+excluded.impressions,clicks=ad_daily_stats_v1.clicks+excluded.clicks;
 -- Bounded cleanup on valid events; never retain more than two previous days of active receipts.
 delete from nargis_ads_private.event_receipts_v1 where ctid in(select ctid from nargis_ads_private.event_receipts_v1 where day<d-2 limit 100);
 return true;
end;
$$;
commit;
