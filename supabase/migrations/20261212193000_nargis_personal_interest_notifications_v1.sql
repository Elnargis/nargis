begin;
create schema if not exists nargis_growth_private;

-- Store only explicit, authenticated result interactions. Never store query text or anonymous session IDs.
create table nargis_growth_private.personal_search_signals_v1(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 area_id text not null check(area_id in ('n1','n2')),
 topic text not null check(topic in ('pizza','restaurant','dessert','market','produce','ac','appliance','electrician','plumbing','sanitary','fitness','sportswear','nursery','kidswear','stationery','furniture','moving','curtain','salonWomen','salonMen','cosmetics','pharmacy','services')),
 source_kind text not null check(source_kind in ('business','catalog_item','offer')),
 source_id uuid not null,
 last_interacted_at timestamptz not null default now(),
 interactions integer not null default 1 check(interactions between 1 and 100000),
 unique(user_id,topic,source_kind,source_id)
);
create index personal_search_signals_match_v1 on nargis_growth_private.personal_search_signals_v1(area_id,topic,last_interacted_at desc);
create index personal_search_signals_user_v1 on nargis_growth_private.personal_search_signals_v1(user_id,last_interacted_at desc);
alter table nargis_growth_private.personal_search_signals_v1 enable row level security;
revoke all on nargis_growth_private.personal_search_signals_v1 from public,anon,authenticated;

-- A per-user daily receipt prevents repeated clicks from inflating signals or bypassing limits.
create table nargis_growth_private.personal_search_receipts_v1(
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 topic text not null,
 source_kind text not null,
 source_id uuid not null,
 primary key(user_id,day,topic,source_kind,source_id)
);
alter table nargis_growth_private.personal_search_receipts_v1 enable row level security;
revoke all on nargis_growth_private.personal_search_receipts_v1 from public,anon,authenticated;

create function nargis_growth_private.personal_interest_category_v1(p_topic text)
returns text language sql immutable set search_path='' as $$
 select case
  when p_topic in ('pizza','restaurant','dessert') then 'food'
  when p_topic in ('market','produce','appliance','sportswear','kidswear','stationery','furniture','cosmetics') then 'shops'
  when p_topic in ('pharmacy','fitness') then 'health'
  when p_topic in ('ac','electrician','plumbing','sanitary','moving','salonWomen','salonMen','services') then 'services'
  when p_topic='nursery' then 'education'
  when p_topic='curtain' then 'homebiz'
  else null end
$$;
revoke all on function nargis_growth_private.personal_interest_category_v1(text) from public,anon,authenticated;

create function nargis_growth_private.record_personal_search_interest_v1(p_topics text[],p_source_kind text,p_source_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 v_user uuid:=auth.uid();
 v_area text;
 v_business public.businesses%rowtype;
 v_day date:=timezone('Africa/Cairo',now())::date;
 v_topic text;
 v_added integer;
 v_count integer;
 v_recorded boolean:=false;
begin
 if v_user is null or p_source_id is null or p_source_kind is null or p_source_kind not in ('business','catalog_item','offer')
  or p_topics is null or cardinality(p_topics) not between 1 and 3
  or array_position(p_topics,null) is not null
  or not(p_topics<@array['pizza','restaurant','dessert','market','produce','ac','appliance','electrician','plumbing','sanitary','fitness','sportswear','nursery','kidswear','stationery','furniture','moving','curtain','salonWomen','salonMen','cosmetics','pharmacy','services']::text[])
 then return false; end if;

 select p.area_id into v_area from public.profiles p where p.id=v_user;
 if v_area is null or v_area not in ('n1','n2') then return false; end if;

 select b.* into v_business
 from public.businesses b
 where p_source_kind='business' and b.id=p_source_id and b.status='approved' and not b.paused
 union all
 select b.* from public.catalog_items i join public.businesses b on b.id=i.business_id
 where p_source_kind='catalog_item' and i.id=p_source_id and i.status='approved' and i.available and b.status='approved' and not b.paused
 union all
 select b.* from public.offers o join public.businesses b on b.id=o.business_id
 where p_source_kind='offer' and o.id=p_source_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now()
  and b.status='approved' and not b.paused
 limit 1;
 if v_business.id is null or v_business.area_id is distinct from v_area then return false; end if;

 -- Topic must be semantically compatible with the approved result's broad category.
 foreach v_topic in array p_topics loop
  if nargis_growth_private.personal_interest_category_v1(v_topic) is distinct from v_business.category_id then return false; end if;
 end loop;

 perform pg_advisory_xact_lock(hashtextextended(v_user::text||':personal-search:'||v_day::text,1));
 select count(*) into v_count from nargis_growth_private.personal_search_receipts_v1 r where r.user_id=v_user and r.day=v_day;
 if v_count>=30 then return false; end if;

 foreach v_topic in array p_topics loop
  insert into nargis_growth_private.personal_search_receipts_v1(user_id,day,topic,source_kind,source_id)
  values(v_user,v_day,v_topic,p_source_kind,p_source_id) on conflict do nothing;
  get diagnostics v_added=row_count;
  if v_added=1 then
   v_recorded:=true;
   insert into nargis_growth_private.personal_search_signals_v1(user_id,area_id,topic,source_kind,source_id,last_interacted_at,interactions)
   values(v_user,v_area,v_topic,p_source_kind,p_source_id,now(),1)
   on conflict(user_id,topic,source_kind,source_id) do update
    set area_id=excluded.area_id,last_interacted_at=excluded.last_interacted_at,
        interactions=least(nargis_growth_private.personal_search_signals_v1.interactions+1,100000);
  end if;
 end loop;

 delete from nargis_growth_private.personal_search_receipts_v1 where day<v_day-2;
 delete from nargis_growth_private.personal_search_signals_v1 where user_id=v_user and last_interacted_at<now()-interval '30 days';
 delete from nargis_growth_private.personal_search_signals_v1 s
 where s.user_id=v_user and s.id in (
  select id from nargis_growth_private.personal_search_signals_v1
  where user_id=v_user order by last_interacted_at desc,id desc offset 60
 );
 return v_recorded;
end $;
revoke all on function nargis_growth_private.record_personal_search_interest_v1(text[],text,uuid) from public,anon,authenticated;

create function public.record_personal_search_interest_v1(p_topics text[],p_source_kind text,p_source_id uuid)
returns boolean language sql security definer set search_path='' as $$
 select nargis_growth_private.record_personal_search_interest_v1(p_topics,p_source_kind,p_source_id)
$$;
revoke all on function public.record_personal_search_interest_v1(text[],text,uuid) from public,anon,authenticated;
grant execute on function public.record_personal_search_interest_v1(text[],text,uuid) to authenticated;

-- This private in-app feed is deliberately separate from marketing broadcasts and Push jobs.
create table public.personal_interest_notifications_v1(
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references auth.users(id) on delete cascade,
 app_role text not null default 'resident' check(app_role='resident'),
 event_key text not null,
 source_kind text not null check(source_kind in ('business','offer')),
 source_id uuid not null,
 title text not null check(char_length(title) between 2 and 120),
 body text not null check(char_length(body) between 2 and 240),
 destination text not null check(destination ~ '^#(store|listing/offer)/[0-9a-f-]{36}$'),
 created_at timestamptz not null default now(),
 unique(recipient_id,event_key)
);
create index personal_interest_notifications_feed_v1 on public.personal_interest_notifications_v1(recipient_id,created_at desc);
alter table public.personal_interest_notifications_v1 enable row level security;
revoke all on public.personal_interest_notifications_v1 from public,anon,authenticated;
grant select on public.personal_interest_notifications_v1 to authenticated;
create policy personal_interest_notifications_read_v1 on public.personal_interest_notifications_v1
 for select to authenticated using(recipient_id=(select auth.uid()) and app_role='resident');

create function nargis_growth_private.queue_personal_interest_notice_v1(
 p_user uuid,p_event_key text,p_source_kind text,p_source_id uuid,p_title text,p_body text,p_destination text
) returns void language plpgsql security definer set search_path='' as $$
declare d date:=timezone('Africa/Cairo',now())::date; v_count integer; v_exists boolean;
begin
 if p_user is null or p_event_key is null or p_source_id is null or p_source_kind is null or p_destination is null
  or p_source_kind not in ('business','offer')
  or p_destination !~ '^#(store|listing/offer)/[0-9a-f-]{36}$' then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':personal-interest-notices:'||d::text,1));
 select exists(select 1 from public.personal_interest_notifications_v1 n where n.recipient_id=p_user and n.event_key=p_event_key) into v_exists;
 if v_exists then return; end if;
 select count(*) into v_count from public.personal_interest_notifications_v1 n
 where n.recipient_id=p_user and timezone('Africa/Cairo',n.created_at)::date=d;
 if v_count>=3 then return; end if;
 insert into public.personal_interest_notifications_v1(recipient_id,event_key,source_kind,source_id,title,body,destination)
 values(p_user,p_event_key,p_source_kind,p_source_id,p_title,p_body,p_destination)
 on conflict(recipient_id,event_key) do nothing;
 delete from public.personal_interest_notifications_v1
 where recipient_id=p_user and created_at<now()-interval '30 days';
end $$;
revoke all on function nargis_growth_private.queue_personal_interest_notice_v1(uuid,text,text,uuid,text,text,text) from public,anon,authenticated;

create function nargis_growth_private.personal_interest_new_business_v1()
returns trigger language plpgsql security definer set search_path='' as $$
declare r record;
begin
 if new.status<>'approved' or new.paused then return new; end if;
 if tg_op='UPDATE' and old.status='approved' and not old.paused then return new; end if;
 for r in
  select distinct s.user_id
  from nargis_growth_private.personal_search_signals_v1 s
  join public.profiles p on p.id=s.user_id and p.area_id=s.area_id
  where s.area_id=new.area_id and s.last_interacted_at>=now()-interval '30 days'
   and nargis_growth_private.personal_interest_category_v1(s.topic)=new.category_id
   and s.user_id is distinct from new.owner_id
  order by s.user_id limit 300
 loop
  perform nargis_growth_private.queue_personal_interest_notice_v1(
   r.user_id,'personal-business:'||new.id,'business',new.id,
   'محل جديد يناسب اهتمامك','تم اعتماد نشاط جديد في منطقتك ضمن مجال بحثت عنه وتفاعلت مع نتائجه.','#store/'||new.id
  );
 end loop;
 return new;
end $$;
revoke all on function nargis_growth_private.personal_interest_new_business_v1() from public,anon,authenticated;
create trigger personal_interest_new_business_v1
 after insert or update of status,paused on public.businesses
 for each row execute function nargis_growth_private.personal_interest_new_business_v1();

create function nargis_growth_private.personal_interest_new_offer_v1()
returns trigger language plpgsql security definer set search_path='' as $$
declare r record; v_business public.businesses%rowtype;
begin
 if new.status<>'approved' or new.starts_at>now() or new.ends_at<=now() then return new; end if;
 if tg_op='UPDATE' and old.status='approved' and old.starts_at<=now() and old.ends_at>now() then return new; end if;
 select b.* into v_business from public.businesses b
 where b.id=new.business_id and b.status='approved' and not b.paused;
 if v_business.id is null then return new; end if;
 for r in
  select distinct s.user_id
  from nargis_growth_private.personal_search_signals_v1 s
  join public.profiles p on p.id=s.user_id and p.area_id=s.area_id
  where s.area_id=v_business.area_id and s.last_interacted_at>=now()-interval '30 days'
   and nargis_growth_private.personal_interest_category_v1(s.topic)=v_business.category_id
   and s.user_id is distinct from v_business.owner_id
  order by s.user_id limit 300
 loop
  perform nargis_growth_private.queue_personal_interest_notice_v1(
   r.user_id,'personal-offer:'||new.id,'offer',new.id,
   'عرض جديد يناسب اهتمامك','ظهر عرض جديد في منطقتك ضمن مجال بحثت عنه وتفاعلت مع نتائجه.','#listing/offer/'||new.id
  );
 end loop;
 return new;
end $$;
revoke all on function nargis_growth_private.personal_interest_new_offer_v1() from public,anon,authenticated;
create trigger personal_interest_new_offer_v1
 after insert or update of status,starts_at,ends_at on public.offers
 for each row execute function nargis_growth_private.personal_interest_new_offer_v1();

commit;
