-- Merchant Growth and Smart Notifications V1. Additive; no legacy data changes.
begin;
create schema if not exists nargis_growth_private;
revoke all on schema nargis_growth_private from public,anon,authenticated;
grant usage on schema nargis_growth_private to authenticated;
create table public.ad_packages_v1(
 id text primary key check(id in ('reach','target','plus')), title text not null,
 placements text[] not null, duration_days integer not null default 7 check(duration_days between 1 and 90),
 price numeric(12,2) check(price>0), enabled boolean not null default true
);
insert into public.ad_packages_v1(id,title,placements) values
 ('reach','انتشار',array['A01','A02','A03']),('target','استهداف',array['A04','A05','A07','A08','A10']),('plus','انتشار بلس',array['A01','A02','A03','A04','A05','A07','A08','A09','A10']);
create table public.ad_requests_v1(
 id uuid primary key default gen_random_uuid(), requester_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 business_id uuid not null references public.businesses(id) on delete cascade,
 package_id text not null references public.ad_packages_v1(id), goal text not null check(goal in ('awareness','product','offer','contacts')),
 title text not null check(char_length(btrim(title)) between 2 and 80), notes text not null default '' check(char_length(notes)<=1000),
 preferred_days integer not null check(preferred_days between 1 and 90), budget numeric(12,2) check(budget>0),
 creative_type text check(creative_type in ('image/jpeg','image/png','image/webp','image/gif','video/mp4')),
 creative_b64 text check(char_length(creative_b64) between 4 and 2000000 and creative_b64 ~ '^[A-Za-z0-9+/]+={0,2}$'),
 needs_design boolean not null default false,
 status text not null default 'pending' check(status in ('pending','quoted','accepted','rejected','linked','cancelled')),
 quoted_price numeric(12,2) check(quoted_price>0), admin_message text check(char_length(admin_message)<=1000),
 campaign_id uuid unique references public.ad_campaigns_v1(id), created_at timestamptz not null default now(),
 check((creative_type is null)=(creative_b64 is null)), check(needs_design or creative_b64 is not null),
 check(status<>'quoted' or quoted_price is not null),check(status<>'linked' or campaign_id is not null)
);
create index ad_requests_owner_v1 on public.ad_requests_v1(requester_id,created_at desc);
create index ad_requests_status_v1 on public.ad_requests_v1(status,created_at desc);
alter table public.ad_packages_v1 enable row level security;
alter table public.ad_requests_v1 enable row level security;
revoke all on public.ad_packages_v1,public.ad_requests_v1 from public,anon,authenticated;
grant select on public.ad_packages_v1,public.ad_requests_v1 to authenticated;
grant update(price,duration_days,enabled) on public.ad_packages_v1 to authenticated;
grant insert(business_id,package_id,goal,title,notes,preferred_days,budget,creative_type,creative_b64,needs_design) on public.ad_requests_v1 to authenticated;
grant update(status,quoted_price,admin_message,campaign_id) on public.ad_requests_v1 to authenticated;
create policy ad_packages_read_v1 on public.ad_packages_v1 for select to authenticated using(enabled or exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy ad_packages_admin_v1 on public.ad_packages_v1 for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy ad_requests_read_v1 on public.ad_requests_v1 for select to authenticated using(requester_id=(select auth.uid()) or exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy ad_requests_insert_v1 on public.ad_requests_v1 for insert to authenticated with check(requester_id=(select auth.uid()) and status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved' and not b.paused) and exists(select 1 from public.ad_packages_v1 p where p.id=package_id and p.enabled));
create policy ad_requests_admin_v1 on public.ad_requests_v1 for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create function nargis_growth_private.guard_ad_request_v1() returns trigger language plpgsql set search_path='' as $$
begin
 if new.campaign_id is not null and not exists(select 1 from public.ad_campaigns_v1 c where c.id=new.campaign_id and c.business_id=new.business_id) then raise exception 'campaign business mismatch';end if;
 if old.status='linked' and (new.status<>old.status or new.campaign_id is distinct from old.campaign_id) then raise exception 'linked request is final';end if;
 if new.status='linked' and old.status not in ('accepted','quoted') then raise exception 'approve request before linking';end if;
 return new;
end $$;
revoke all on function nargis_growth_private.guard_ad_request_v1() from public,anon,authenticated;
create trigger ad_request_guard_v1 before update on public.ad_requests_v1 for each row execute function nargis_growth_private.guard_ad_request_v1();
create table public.smart_broadcasts_v1(
 id uuid primary key default gen_random_uuid(), created_by uuid not null references auth.users(id) on delete restrict,
 title text not null check(char_length(btrim(title)) between 2 and 80), body text not null check(char_length(btrim(body)) between 2 and 240),
 audience text not null check(audience in ('all','resident','business')), area text not null check(area in ('all','n1','n2')),
 category_id text references public.categories(id), sound boolean not null default true,
 destination text not null default '#notices' check(destination in ('#notices','#home','#offers-ui','#mine','#growth')),
 send_at timestamptz not null default now(), created_at timestamptz not null default now(),
 recipient_count integer not null default 0 check(recipient_count>=0), check(category_id is null or audience='business')
);
create table public.smart_notice_inbox_v1(
 id uuid primary key default gen_random_uuid(), recipient_id uuid not null references auth.users(id) on delete cascade,
 app_role text not null check(app_role in ('resident','business')), broadcast_id uuid references public.smart_broadcasts_v1(id) on delete cascade,
 title text not null, body text not null, destination text not null, sound boolean not null default true,
 available_at timestamptz not null default now(), is_read boolean not null default false,
 unique(broadcast_id,recipient_id,app_role)
);
create index smart_notice_inbox_owner_v1 on public.smart_notice_inbox_v1(recipient_id,app_role,available_at desc);
alter table public.smart_broadcasts_v1 enable row level security;
alter table public.smart_notice_inbox_v1 enable row level security;
revoke all on public.smart_broadcasts_v1,public.smart_notice_inbox_v1 from public,anon,authenticated;
grant select on public.smart_broadcasts_v1,public.smart_notice_inbox_v1 to authenticated;
grant update(is_read) on public.smart_notice_inbox_v1 to authenticated;
create policy smart_broadcast_admin_v1 on public.smart_broadcasts_v1 for select to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy smart_notice_read_v1 on public.smart_notice_inbox_v1 for select to authenticated using(recipient_id=(select auth.uid()) and available_at<=now());
create policy smart_notice_mark_v1 on public.smart_notice_inbox_v1 for update to authenticated using(recipient_id=(select auth.uid()) and available_at<=now()) with check(recipient_id=(select auth.uid()) and available_at<=now());
-- Residents: registered profiles. Business audience: owners of approved, unpaused activities.
-- A person who uses both apps may receive one notice per app, never one per business.
create function nargis_growth_private.audience_v1(p_audience text,p_area text,p_category text)
 returns table(recipient_id uuid,app_role text) language sql stable security definer set search_path='' as $$
 select p.id,'resident'::text from public.profiles p where p_audience in ('all','resident') and (p_area='all' or p.area_id=p_area) and p_category is null
 union
 select b.owner_id,'business'::text from public.businesses b where p_audience in ('all','business') and b.status='approved' and not b.paused and (p_area='all' or b.area_id=p_area) and (p_category is null or b.category_id=p_category)
 $$;
revoke all on function nargis_growth_private.audience_v1(text,text,text) from public,anon,authenticated;
create function nargis_growth_private.broadcast_v1(p_audience text,p_area text,p_category text,p_title text,p_body text,p_sound boolean,p_destination text,p_send_at timestamptz,p_preview boolean)
 returns jsonb language plpgsql security definer set search_path='' as $$
 declare uid uuid:=auth.uid(); cid uuid; n integer; people integer;
 begin
 if uid is null or not exists(select 1 from public.admin_members where user_id=uid) then raise exception 'admin required' using errcode='42501';end if;
 if p_audience is null or p_audience not in ('all','resident','business') or p_area is null or p_area not in ('all','n1','n2') or (p_category is not null and (p_audience<>'business' or not exists(select 1 from public.categories where id=p_category and business_enabled))) then raise exception 'invalid audience';end if;
 select count(*),count(distinct recipient_id) into n,people from nargis_growth_private.audience_v1(p_audience,p_area,p_category);
 if p_preview then return jsonb_build_object('recipients',n,'people',people);end if;
 if n=0 then raise exception 'empty audience';end if;
 if n>10000 then raise exception 'audience limit';end if;
 if p_send_at is null or p_send_at<now()-interval '1 minute' or p_send_at>now()+interval '30 days' then raise exception 'invalid schedule';end if;
 perform pg_advisory_xact_lock(20261210);
 if (select count(*) from public.smart_broadcasts_v1 where created_at>now()-interval '1 hour')>=3 then raise exception 'broadcast rate limit';end if;
 if exists(select 1 from public.smart_broadcasts_v1 where title=btrim(p_title) and body=btrim(p_body) and audience=p_audience and area=p_area and category_id is not distinct from p_category and created_at>now()-interval '1 hour') then raise exception 'duplicate broadcast';end if;
 insert into public.smart_broadcasts_v1(created_by,title,body,audience,area,category_id,sound,destination,send_at,recipient_count) values(uid,btrim(p_title),btrim(p_body),p_audience,p_area,p_category,p_sound,p_destination,greatest(p_send_at,now()),n) returning id into cid;
 insert into public.smart_notice_inbox_v1(recipient_id,app_role,broadcast_id,title,body,destination,sound,available_at)
 select recipient_id,app_role,cid,btrim(p_title),btrim(p_body),case when app_role='business' and p_destination in ('#home','#offers-ui') then '#mine' when app_role='resident' and p_destination in ('#mine','#growth') then '#home' else p_destination end,p_sound,greatest(p_send_at,now()) from nargis_growth_private.audience_v1(p_audience,p_area,p_category);
 get diagnostics n=row_count;
 update public.smart_broadcasts_v1 set recipient_count=n where id=cid;
 return jsonb_build_object('id',cid,'recipients',n,'people',people);
 end $$;
revoke all on function nargis_growth_private.broadcast_v1(text,text,text,text,text,boolean,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function nargis_growth_private.broadcast_v1(text,text,text,text,text,boolean,text,timestamptz,boolean) to authenticated;
create function public.smart_broadcast_v1(p_audience text,p_area text,p_category text default null,p_title text default '',p_body text default '',p_sound boolean default true,p_destination text default '#notices',p_send_at timestamptz default now(),p_preview boolean default true)
 returns jsonb language sql security invoker set search_path='' as $$ select nargis_growth_private.broadcast_v1(p_audience,p_area,p_category,p_title,p_body,p_sound,p_destination,p_send_at,p_preview) $$;
revoke all on function public.smart_broadcast_v1(text,text,text,text,text,boolean,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.smart_broadcast_v1(text,text,text,text,text,boolean,text,timestamptz,boolean) to authenticated;
create function nargis_growth_private.request_notice_v1() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status is distinct from old.status or new.quoted_price is distinct from old.quoted_price then
 insert into public.smart_notice_inbox_v1(recipient_id,app_role,title,body,destination)
 values(new.requester_id,'business','تحديث طلب إعلانك',case new.status when 'quoted' then 'تم تجهيز سعر الحملة. افتح طلبك للتفاصيل.' when 'accepted' then 'تم قبول طلب الإعلان.' when 'linked' then 'تم ربط الطلب بحملتك. تابع حالة الإعلان.' when 'rejected' then 'تمت مراجعة طلب الإعلان. راجع تفاصيل القرار.' else 'تم تحديث حالة طلبك.' end,'#growth');
 end if;return new;
end $$;
revoke all on function nargis_growth_private.request_notice_v1() from public,anon,authenticated;
create trigger request_notice_v1 after update on public.ad_requests_v1 for each row execute function nargis_growth_private.request_notice_v1();
commit;
