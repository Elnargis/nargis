begin;
create table public.ad_trial_policy_v2(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 duration_days integer check(duration_days between 1 and 7),
 max_awards integer check(max_awards between 1 and 1000),
 check(not enabled or (duration_days is not null and max_awards is not null))
);
insert into public.ad_trial_policy_v2(singleton) values(true);
alter table public.ad_trial_policy_v2 enable row level security;
revoke all on public.ad_trial_policy_v2 from public,anon,authenticated;
grant select on public.ad_trial_policy_v2 to authenticated;
grant update(enabled,duration_days,max_awards) on public.ad_trial_policy_v2 to authenticated;
create policy trial_policy_read_v2 on public.ad_trial_policy_v2 for select to authenticated using(true);
create policy trial_policy_admin_v2 on public.ad_trial_policy_v2 for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
alter table public.ad_requests_v1 add column trial_requested boolean not null default false;
grant insert(trial_requested) on public.ad_requests_v1 to authenticated;
alter table public.ad_requests_v1 drop constraint ad_requests_v1_quoted_price_check;
alter table public.ad_requests_v1 add constraint ad_requests_v2_quote_check check(quoted_price>0 or (quoted_price=0 and trial_requested));
alter table public.ad_bookings_v1 drop constraint ad_bookings_v1_agreed_amount_check;
alter table public.ad_bookings_v1 add constraint ad_bookings_v2_amount_check check(agreed_amount>=0);
create table nargis_growth_private.trial_awards_v2(
 request_id uuid primary key references public.ad_requests_v1(id) on delete restrict,
 campaign_id uuid unique not null references public.ad_campaigns_v1(id) on delete restrict,
 business_id uuid unique not null references public.businesses(id) on delete restrict,
 requester_id uuid unique not null references auth.users(id) on delete restrict,
 duration_days integer not null check(duration_days between 1 and 7),
 activated boolean not null default false,created_at timestamptz not null default now()
);
alter table nargis_growth_private.trial_awards_v2 enable row level security;
revoke all on nargis_growth_private.trial_awards_v2 from public,anon,authenticated;
create function nargis_growth_private.claim_trial_v2(p_request uuid,p_campaign uuid)
 returns void language plpgsql security definer set search_path='' as $$
declare r public.ad_requests_v1%rowtype;p public.ad_trial_policy_v2%rowtype;c public.ad_campaigns_v1%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members where user_id=auth.uid()) then raise exception 'admin required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(2026121002);
 select * into p from public.ad_trial_policy_v2 where singleton;
 select * into r from public.ad_requests_v1 where id=p_request for update;
 select * into c from public.ad_campaigns_v1 where id=p_campaign;
 if not p.enabled or r.id is null or not r.trial_requested or r.status<>'accepted' or r.quoted_price is distinct from 0 or r.preferred_days>p.duration_days or c.id is null or c.business_id<>r.business_id or c.enabled or c.approval_status<>'draft' or c.ends_at-c.starts_at>make_interval(days=>r.preferred_days) then raise exception 'trial not eligible';end if;
 if (select count(*) from nargis_growth_private.trial_awards_v2)>=p.max_awards then raise exception 'trial allocation exhausted';end if;
 insert into nargis_growth_private.trial_awards_v2(request_id,campaign_id,business_id,requester_id,duration_days) values(r.id,c.id,r.business_id,r.requester_id,r.preferred_days);
end $$;
revoke all on function nargis_growth_private.claim_trial_v2(uuid,uuid) from public,anon,authenticated;
grant execute on function nargis_growth_private.claim_trial_v2(uuid,uuid) to authenticated;
create function nargis_growth_private.guard_trial_booking_v2() returns trigger language plpgsql security definer set search_path='' as $$
declare linked_price numeric; trial boolean;
begin
 if tg_op='UPDATE' and new.campaign_id<>old.campaign_id then raise exception 'immutable booking campaign';end if;
 select exists(select 1 from nargis_growth_private.trial_awards_v2 where campaign_id=new.campaign_id) into trial;
 if (new.agreed_amount=0) is distinct from trial then raise exception 'zero amount requires an approved trial award';end if;
 select quoted_price into linked_price from public.ad_requests_v1 where campaign_id=new.campaign_id and status='linked';
 if found and new.agreed_amount is distinct from linked_price then raise exception 'linked quote price is immutable';end if;
 return new;
end $$;
revoke all on function nargis_growth_private.guard_trial_booking_v2() from public,anon,authenticated;
create trigger guard_trial_booking_v2 before insert or update on public.ad_bookings_v1 for each row execute function nargis_growth_private.guard_trial_booking_v2();
create function nargis_growth_private.guard_trial_campaign_v2() returns trigger language plpgsql security definer set search_path='' as $$
declare t nargis_growth_private.trial_awards_v2%rowtype;
begin
 select * into t from nargis_growth_private.trial_awards_v2 where campaign_id=old.id for update;
 if not found then return new;end if;
 if new.business_id is distinct from t.business_id or new.target_kind<>'business' or new.target_value<>t.business_id::text or new.placements is distinct from old.placements or new.areas is distinct from old.areas or new.ends_at-new.starts_at>make_interval(days=>t.duration_days) then raise exception 'trial scope is immutable';end if;
 if t.activated and (new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at) then raise exception 'activated trial dates are immutable';end if;
 if new.enabled and new.approval_status='approved' and new.payment_status='confirmed' and not t.activated then
  update nargis_growth_private.trial_awards_v2 set activated=true where campaign_id=old.id;
 end if;
 return new;
end $$;
revoke all on function nargis_growth_private.guard_trial_campaign_v2() from public,anon,authenticated;
create trigger guard_trial_campaign_v2 before update on public.ad_campaigns_v1 for each row execute function nargis_growth_private.guard_trial_campaign_v2();
create function nargis_growth_private.guard_trial_quote_v2() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='quoted' and new.quoted_price=0 and not exists(select 1 from public.ad_trial_policy_v2 p where p.singleton and p.enabled and p.duration_days>=new.preferred_days) then raise exception 'trial disabled or duration exceeds policy';end if;
 return new;
end $$;
revoke all on function nargis_growth_private.guard_trial_quote_v2() from public,anon,authenticated;
create trigger guard_trial_quote_v2 before update on public.ad_requests_v1 for each row execute function nargis_growth_private.guard_trial_quote_v2();
create or replace function public.convert_ad_request_v2(p_request uuid,p_topics text[] default '{}',p_keywords text[] default '{}')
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
 case when r.quoted_price=0 then null else jsonb_build_object('agreed_amount',r.quoted_price,'received_amount',0,'status','reserved') end,null);
 if r.quoted_price=0 then
  perform nargis_growth_private.claim_trial_v2(r.id,cid);
  insert into public.ad_bookings_v1(campaign_id,agreed_amount,received_amount,status) values(cid,0,0,'reserved');
 end if;
 update public.ad_requests_v1 set status='linked',campaign_id=cid where id=r.id;
 return cid;
end $$;
commit;
