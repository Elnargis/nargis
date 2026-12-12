-- Additive, staging-first schema. Do not modify home_ad_slots.
begin;
create schema if not exists nargis_ads_private;
revoke all on schema nargis_ads_private from public,anon,authenticated;
create table public.ad_placements_v1(
 id text primary key check(id in ('A01','A02','A03','A04','A05','A06','A07','A08','A09','A10')),
 page text not null,
 mode text not null check(mode in ('general','direct','related','offers','complement'))
);
insert into public.ad_placements_v1 values
 ('A01','home','general'),('A02','home','general'),('A03','home','general'),
 ('A04','search','direct'),('A05','search','related'),('A06','offers','offers'),
 ('A07','category','related'),('A08','detail','complement'),('A09','community','related'),('A10','requests','related');
create table public.ad_campaigns_v1(
 id uuid primary key default gen_random_uuid(),
 business_id uuid references public.businesses(id) on delete restrict,
 title text not null check(char_length(btrim(title)) between 2 and 80),
 target_kind text not null check(target_kind in ('business','product','offer','post','external')),
 target_value text not null check(char_length(target_value) between 1 and 1000),
 placements text[] not null check(cardinality(placements) between 1 and 10 and array_position(placements,null) is null and placements <@ array['A01','A02','A03','A04','A05','A06','A07','A08','A09','A10']::text[]),
 topics text[] not null default '{}' check(cardinality(topics)<=30 and array_position(topics,null) is null),
 keywords text[] not null default '{}' check(cardinality(keywords)<=30 and array_position(keywords,null) is null and char_length(array_to_string(keywords,' '))<=2000),
 areas text[] not null default array['all'] check(cardinality(areas) between 1 and 3 and array_position(areas,null) is null and areas <@ array['all','n1','n2']::text[]),
 starts_at timestamptz not null, ends_at timestamptz not null check(ends_at>starts_at),
 enabled boolean not null default false,
 approval_status text not null default 'draft' check(approval_status in ('draft','approved','rejected')),
 payment_status text not null default 'pending' check(payment_status in ('pending','confirmed')),
 priority smallint not null default 50 check(priority between 0 and 100),
 quality smallint not null default 50 check(quality between 0 and 100),
 created_at timestamptz not null default now(),
 check((target_kind='external' and target_value ~ '^https://[^[:space:]/@]+(/[^[:space:]]*)?$' and target_value !~ '@') or (target_kind<>'external' and target_value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
);
create index ad_campaigns_v1_placements_idx on public.ad_campaigns_v1 using gin(placements);
create index ad_campaigns_v1_live_idx on public.ad_campaigns_v1(starts_at,ends_at) where enabled and approval_status='approved' and payment_status='confirmed';
create index ad_campaigns_v1_business_idx on public.ad_campaigns_v1(business_id);
create table public.ad_creatives_v1(
 campaign_id uuid primary key references public.ad_campaigns_v1(id) on delete cascade,
 media_type text not null check(media_type in ('image/jpeg','image/png','image/webp','image/gif','video/mp4')),
 media_b64 text not null check(char_length(media_b64) between 4 and 2000000 and media_b64 ~ '^[A-Za-z0-9+/]+={0,2}$')
);
-- One booking per campaign. A renewal creates a new campaign/booking to preserve the prior record.
create table public.ad_bookings_v1(
 campaign_id uuid primary key references public.ad_campaigns_v1(id) on delete restrict,
 agreed_amount numeric(12,2) not null check(agreed_amount>0),
 received_amount numeric(12,2) not null default 0 check(received_amount>=0 and received_amount<=agreed_amount),
 currency text not null default 'EGP' check(currency='EGP'),
 status text not null default 'reserved' check(status in ('reserved','confirmed','cancelled')),
 confirmed_at timestamptz,
 created_at timestamptz not null default now(),
 check(status<>'confirmed' or (received_amount=agreed_amount and confirmed_at is not null))
);
create table public.ad_daily_stats_v1(
 campaign_id uuid not null references public.ad_campaigns_v1(id) on delete restrict,
 placement_id text not null references public.ad_placements_v1(id) on delete restrict,
 day date not null,
 impressions bigint not null default 0 check(impressions>=0),
 clicks bigint not null default 0 check(clicks>=0),
 primary key(campaign_id,placement_id,day)
);
-- Payment status is server-controlled; no client role has INSERT/UPDATE privilege on it.
create function nargis_ads_private.sync_booking_payment_v1() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.campaign_id<>new.campaign_id then raise exception 'campaign_id is immutable'; end if;
 if tg_op='DELETE' then
  update public.ad_campaigns_v1 set payment_status='pending' where id=old.campaign_id;
  return old;
 end if;
 update public.ad_campaigns_v1 set payment_status=case when new.status='confirmed' and new.received_amount=new.agreed_amount and new.confirmed_at is not null then 'confirmed' else 'pending' end where id=new.campaign_id;
 return new;
end;
$$;
revoke all on function nargis_ads_private.sync_booking_payment_v1() from public,anon,authenticated;
create trigger ad_booking_payment_v1 after insert or update or delete on public.ad_bookings_v1 for each row execute function nargis_ads_private.sync_booking_payment_v1();
alter table public.ad_placements_v1 enable row level security;
alter table public.ad_campaigns_v1 enable row level security;
alter table public.ad_creatives_v1 enable row level security;
alter table public.ad_bookings_v1 enable row level security;
alter table public.ad_daily_stats_v1 enable row level security;
revoke all on public.ad_placements_v1,public.ad_campaigns_v1,public.ad_creatives_v1,public.ad_bookings_v1,public.ad_daily_stats_v1 from public,anon,authenticated;
grant select on public.ad_placements_v1,public.ad_campaigns_v1,public.ad_creatives_v1 to anon,authenticated;
grant insert(title,business_id,target_kind,target_value,placements,topics,keywords,areas,starts_at,ends_at,enabled,approval_status,priority,quality),update(title,business_id,target_kind,target_value,placements,topics,keywords,areas,starts_at,ends_at,enabled,approval_status,priority,quality) on public.ad_campaigns_v1 to authenticated;
grant insert,update,delete on public.ad_creatives_v1 to authenticated;
grant select,insert,update on public.ad_bookings_v1 to authenticated;
grant select on public.ad_daily_stats_v1 to authenticated;
create policy ad_placements_read_v1 on public.ad_placements_v1 for select to anon,authenticated using(true);
create policy ad_campaign_public_v1 on public.ad_campaigns_v1 for select to anon,authenticated using(enabled and approval_status='approved' and payment_status='confirmed' and starts_at<=now() and ends_at>now() and (business_id is null or exists(select 1 from public.businesses b where b.id=business_id and b.status='approved')));
create policy ad_campaign_admin_v1 on public.ad_campaigns_v1 for all to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create policy ad_creative_public_v1 on public.ad_creatives_v1 for select to anon,authenticated using(exists(select 1 from public.ad_campaigns_v1 c where c.id=campaign_id and c.enabled and c.approval_status='approved' and c.payment_status='confirmed' and c.starts_at<=now() and c.ends_at>now() and (c.business_id is null or exists(select 1 from public.businesses b where b.id=c.business_id and b.status='approved'))));
create policy ad_creative_admin_v1 on public.ad_creatives_v1 for all to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create policy ad_booking_admin_v1 on public.ad_bookings_v1 for all to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create policy ad_stats_admin_v1 on public.ad_daily_stats_v1 for select to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
commit;
