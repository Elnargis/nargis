begin;
create function nargis_growth_private.accept_quote_v1(p_id uuid,p_price numeric)
 returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.uid() is null then raise exception 'authentication required' using errcode='42501';end if;
 update public.ad_requests_v1 set status='accepted' where id=p_id and requester_id=auth.uid() and status='quoted' and quoted_price=p_price;
 get diagnostics n=row_count;return n=1;
end $$;
revoke all on function nargis_growth_private.accept_quote_v1(uuid,numeric) from public,anon,authenticated;
grant execute on function nargis_growth_private.accept_quote_v1(uuid,numeric) to authenticated;
create function public.accept_ad_quote_v1(p_id uuid,p_price numeric) returns boolean language sql security invoker set search_path='' as $$select nargis_growth_private.accept_quote_v1(p_id,p_price)$$;
revoke all on function public.accept_ad_quote_v1(uuid,numeric) from public,anon,authenticated;
grant execute on function public.accept_ad_quote_v1(uuid,numeric) to authenticated;
create function nargis_growth_private.merchant_campaigns_v1()
 returns table(campaign_id uuid,title text,placements text[],starts_at timestamptz,ends_at timestamptz,enabled boolean,approval_status text,payment_status text,impressions bigint,clicks bigint)
 language sql stable security definer set search_path='' as $$
 select c.id,c.title,c.placements,c.starts_at,c.ends_at,c.enabled,c.approval_status,c.payment_status,coalesce(s.impressions,0)::bigint,coalesce(s.clicks,0)::bigint
 from public.ad_campaigns_v1 c join public.businesses b on b.id=c.business_id
 left join lateral(select sum(d.impressions) impressions,sum(d.clicks) clicks from public.ad_daily_stats_v1 d where d.campaign_id=c.id) s on true
 where auth.uid() is not null and b.owner_id=auth.uid() order by c.created_at desc limit 100
 $$;
revoke all on function nargis_growth_private.merchant_campaigns_v1() from public,anon,authenticated;
grant execute on function nargis_growth_private.merchant_campaigns_v1() to authenticated;
create function public.merchant_ad_campaigns_v1()
 returns table(campaign_id uuid,title text,placements text[],starts_at timestamptz,ends_at timestamptz,enabled boolean,approval_status text,payment_status text,impressions bigint,clicks bigint)
 language sql stable security invoker set search_path='' as $$select * from nargis_growth_private.merchant_campaigns_v1()$$;
revoke all on function public.merchant_ad_campaigns_v1() from public,anon,authenticated;
grant execute on function public.merchant_ad_campaigns_v1() to authenticated;
-- An accepted quote cannot be silently repriced; linking requires the merchant's acceptance.
create or replace function nargis_growth_private.guard_ad_request_v1() returns trigger language plpgsql set search_path='' as $$
begin
 if new.campaign_id is not null and not exists(select 1 from public.ad_campaigns_v1 c where c.id=new.campaign_id and c.business_id=new.business_id) then raise exception 'campaign business mismatch';end if;
 if old.status='linked' and (new.status<>old.status or new.campaign_id is distinct from old.campaign_id or new.quoted_price is distinct from old.quoted_price) then raise exception 'linked request is final';end if;
 if old.status='accepted' and new.quoted_price is distinct from old.quoted_price then raise exception 'accepted quote is immutable';end if;
 if new.status='linked' and old.status<>'accepted' then raise exception 'merchant acceptance required';end if;
 return new;
end $$;
commit;
