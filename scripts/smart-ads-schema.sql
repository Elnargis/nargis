begin;
create table public.home_ad_slots (
 slot smallint primary key check(slot between 1 and 3),
 title text not null check(char_length(btrim(title)) between 1 and 80),
 media_type text not null check(media_type in ('image/jpeg','image/png','image/webp','image/gif','video/mp4')),
 media_b64 text not null check(char_length(media_b64) between 4 and 2000000 and media_b64 ~ '^[A-Za-z0-9+/]+={0,2}$'),
 target_kind text not null check(target_kind in ('business','product','offer','post','external')),
 target_value text not null check(char_length(target_value) between 1 and 1000),
 enabled boolean not null default false,
 starts_at timestamptz not null default now(), ends_at timestamptz not null,
 check(ends_at > starts_at),
 check((target_kind='external' and target_value ~ '^https://[^[:space:]/@]+(/[^[:space:]]*)?$' and target_value !~ '@') or (target_kind<>'external' and target_value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
);
alter table public.home_ad_slots enable row level security;
revoke all on public.home_ad_slots from anon,authenticated,public;
grant select on public.home_ad_slots to anon,authenticated;
grant insert,update,delete on public.home_ad_slots to authenticated;
create policy home_ads_published on public.home_ad_slots for select to anon,authenticated using(enabled and starts_at<=now() and ends_at>now());
create policy home_ads_admin on public.home_ad_slots for all to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
commit;
