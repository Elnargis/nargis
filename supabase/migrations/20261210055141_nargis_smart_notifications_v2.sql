begin;
-- Independent broadcast permission. Existing sole administrator is the initial permission manager.
create table nargis_growth_private.notification_permissions_v2(
 user_id uuid primary key references public.admin_members(user_id) on delete cascade,
 can_send boolean not null default false, can_manage boolean not null default false
);
insert into nargis_growth_private.notification_permissions_v2(user_id,can_send,can_manage)
 select user_id,true,true from public.admin_members where (select count(*) from public.admin_members)=1;
alter table nargis_growth_private.notification_permissions_v2 enable row level security;
revoke all on nargis_growth_private.notification_permissions_v2 from public,anon,authenticated;
create function nargis_growth_private.notice_can_send_v2() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from nargis_growth_private.notification_permissions_v2 where user_id=auth.uid() and can_send)
 $$;
revoke all on function nargis_growth_private.notice_can_send_v2() from public,anon,authenticated;
grant execute on function nargis_growth_private.notice_can_send_v2() to authenticated;
create function nargis_growth_private.notice_permissions_read_v2() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare send_allowed boolean;manage_allowed boolean;members jsonb:='[]';
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members where user_id=auth.uid()) then raise exception 'admin required' using errcode='42501';end if;
 select can_send,can_manage into send_allowed,manage_allowed from nargis_growth_private.notification_permissions_v2 where user_id=auth.uid();
 if coalesce(manage_allowed,false) then
 select coalesce(jsonb_agg(jsonb_build_object('id',a.user_id,'name',coalesce(nullif(btrim(p.display_name),''),'مسؤول'),'can_send',coalesce(n.can_send,false),'can_manage',coalesce(n.can_manage,false)) order by a.created_at,a.user_id),'[]') into members
 from public.admin_members a left join public.profiles p on p.id=a.user_id left join nargis_growth_private.notification_permissions_v2 n on n.user_id=a.user_id;
 end if;
 return jsonb_build_object('can_send',coalesce(send_allowed,false),'can_manage',coalesce(manage_allowed,false),'members',members);
end $$;
revoke all on function nargis_growth_private.notice_permissions_read_v2() from public,anon,authenticated;
grant execute on function nargis_growth_private.notice_permissions_read_v2() to authenticated;
create function public.notice_permissions_read_v2() returns jsonb language sql stable security invoker set search_path='' as $$select nargis_growth_private.notice_permissions_read_v2()$$;
revoke all on function public.notice_permissions_read_v2() from public,anon,authenticated;
grant execute on function public.notice_permissions_read_v2() to authenticated;
create function nargis_growth_private.notice_permission_set_v2(p_user uuid,p_send boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from nargis_growth_private.notification_permissions_v2 where user_id=auth.uid() and can_manage) then raise exception 'permission manager required' using errcode='42501';end if;
 if p_send is null or not exists(select 1 from public.admin_members where user_id=p_user) then raise exception 'invalid admin';end if;
 if not p_send and exists(select 1 from nargis_growth_private.notification_permissions_v2 where user_id=p_user and can_manage) then raise exception 'manager must retain sending access';end if;
 insert into nargis_growth_private.notification_permissions_v2(user_id,can_send) values(p_user,p_send) on conflict(user_id) do update set can_send=excluded.can_send;
 return true;
end $$;
revoke all on function nargis_growth_private.notice_permission_set_v2(uuid,boolean) from public,anon,authenticated;
grant execute on function nargis_growth_private.notice_permission_set_v2(uuid,boolean) to authenticated;
create function public.notice_permission_set_v2(p_user uuid,p_send boolean) returns boolean language sql security invoker set search_path='' as $$select nargis_growth_private.notice_permission_set_v2(p_user,p_send)$$;
revoke all on function public.notice_permission_set_v2(uuid,boolean) from public,anon,authenticated;
grant execute on function public.notice_permission_set_v2(uuid,boolean) to authenticated;
alter policy smart_broadcast_admin_v1 on public.smart_broadcasts_v1 using(nargis_growth_private.notice_can_send_v2());

-- Marketing is opt-in, separate from operational and general notices.
create table public.notice_preferences_v2(
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 app_role text not null check(app_role in ('resident','business')),
 marketing_enabled boolean not null default false,
 categories text[] not null default '{}' check(cardinality(categories)<=30 and array_position(categories,null) is null),
 primary key(user_id,app_role)
);
alter table public.notice_preferences_v2 enable row level security;
revoke all on public.notice_preferences_v2 from public,anon,authenticated;
grant select on public.notice_preferences_v2 to authenticated;
grant insert(app_role,marketing_enabled,categories),update(marketing_enabled,categories) on public.notice_preferences_v2 to authenticated;
create policy notice_prefs_read_v2 on public.notice_preferences_v2 for select to authenticated using(user_id=(select auth.uid()));
create policy notice_prefs_insert_v2 on public.notice_preferences_v2 for insert to authenticated with check(user_id=(select auth.uid()));
create policy notice_prefs_update_v2 on public.notice_preferences_v2 for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create function public.save_notice_preferences_v2(p_role text,p_enabled boolean,p_categories text[] default '{}') returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or p_role is null or p_role not in ('resident','business') or p_enabled is null or p_categories is null or cardinality(p_categories)>30 or array_position(p_categories,null) is not null or exists(select 1 from unnest(p_categories) x where not exists(select 1 from public.categories c where c.id=x and c.business_enabled)) then raise exception 'invalid preferences';end if;
 insert into public.notice_preferences_v2(app_role,marketing_enabled,categories) values(p_role,p_enabled,p_categories)
 on conflict(user_id,app_role) do update set marketing_enabled=excluded.marketing_enabled,categories=excluded.categories;
 return true;
end $$;
revoke all on function public.save_notice_preferences_v2(text,boolean,text[]) from public,anon,authenticated;
grant execute on function public.save_notice_preferences_v2(text,boolean,text[]) to authenticated;
alter table public.smart_broadcasts_v1 add column purpose text not null default 'general' check(purpose in ('general','marketing'));
alter table public.smart_broadcasts_v1 add column image_path text;
alter table public.smart_broadcasts_v1 drop constraint smart_broadcasts_v1_check;
alter table public.smart_broadcasts_v1 add constraint smart_broadcast_category_v2 check(category_id is null or audience='business' or (audience='resident' and purpose='marketing'));
alter table public.smart_notice_inbox_v1 add column purpose text not null default 'general' check(purpose in ('general','marketing'));
alter table public.smart_notice_inbox_v1 add column category_id text references public.categories(id);
alter table public.smart_notice_inbox_v1 add column image_path text;
alter table public.smart_notice_inbox_v1 add column opened_at timestamptz;
create function public.open_smart_notice_v2(p_id uuid,p_role text) returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if auth.uid() is null or p_role not in ('resident','business') then return false;end if;
 update public.smart_notice_inbox_v1 set opened_at=coalesce(opened_at,now()),is_read=true where id=p_id and recipient_id=auth.uid() and app_role=p_role and available_at<=now();
 get diagnostics n=row_count;return n=1;
end $$;
-- Opening is recorded server-side, not through a freely writable timestamp.
revoke all on function public.open_smart_notice_v2(uuid,text) from public,anon,authenticated;
drop function public.open_smart_notice_v2(uuid,text);
create function nargis_growth_private.open_smart_notice_v2(p_id uuid,p_role text) returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.uid() is null or p_role is null or p_role not in ('resident','business') then return false;end if;
 update public.smart_notice_inbox_v1 set opened_at=coalesce(opened_at,now()),is_read=true where id=p_id and recipient_id=auth.uid() and app_role=p_role and available_at<=now();
 get diagnostics n=row_count;return n=1;
end $$;
revoke all on function nargis_growth_private.open_smart_notice_v2(uuid,text) from public,anon,authenticated;
grant execute on function nargis_growth_private.open_smart_notice_v2(uuid,text) to authenticated;
create function public.open_smart_notice_v2(p_id uuid,p_role text) returns boolean language sql security invoker set search_path='' as $$select nargis_growth_private.open_smart_notice_v2(p_id,p_role)$$;
revoke all on function public.open_smart_notice_v2(uuid,text) from public,anon,authenticated;
grant execute on function public.open_smart_notice_v2(uuid,text) to authenticated;

-- Public notification artwork only, limited to 300 files of 200 KiB (about 60 MiB).
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('nargis-notice-images-v2','nargis-notice-images-v2',true,204800,array['image/jpeg','image/png','image/webp']);
create table nargis_growth_private.notice_images_v2(
 path text primary key,owner_id uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now()
);
alter table nargis_growth_private.notice_images_v2 enable row level security;
revoke all on nargis_growth_private.notice_images_v2 from public,anon,authenticated;
create function nargis_growth_private.reserve_notice_image_v2(p_mime text) returns text language plpgsql security definer set search_path='' as $$
declare path text;extension text;
begin
 if not nargis_growth_private.notice_can_send_v2() then raise exception 'broadcast permission required' using errcode='42501';end if;
 extension:=case p_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' end;
 if extension is null then raise exception 'unsupported image';end if;
 perform pg_advisory_xact_lock(2026121003);
 if (select count(*) from nargis_growth_private.notice_images_v2)>=300 then raise exception 'image allocation exhausted';end if;
 path:=gen_random_uuid()::text||'.'||extension;
 insert into nargis_growth_private.notice_images_v2 values(path,auth.uid(),now());return path;
end $$;
revoke all on function nargis_growth_private.reserve_notice_image_v2(text) from public,anon,authenticated;
grant execute on function nargis_growth_private.reserve_notice_image_v2(text) to authenticated;
create function public.reserve_notice_image_v2(p_mime text) returns text language sql security invoker set search_path='' as $$select nargis_growth_private.reserve_notice_image_v2(p_mime)$$;
revoke all on function public.reserve_notice_image_v2(text) from public,anon,authenticated;
grant execute on function public.reserve_notice_image_v2(text) to authenticated;
create function nargis_growth_private.can_upload_notice_image_v2(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select nargis_growth_private.notice_can_send_v2() and exists(select 1 from nargis_growth_private.notice_images_v2 where path=p_path and owner_id=auth.uid())
 $$;
revoke all on function nargis_growth_private.can_upload_notice_image_v2(text) from public,anon,authenticated;
grant execute on function nargis_growth_private.can_upload_notice_image_v2(text) to authenticated;
create policy notice_image_upload_v2 on storage.objects for insert to authenticated with check(bucket_id='nargis-notice-images-v2' and nargis_growth_private.can_upload_notice_image_v2(name));
-- Existing legacy storage policies are left untouched.

create function nargis_growth_private.marketing_allowed_v2(p_user uuid,p_role text,p_category text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.notice_preferences_v2 p where p.user_id=p_user and p.app_role=p_role and p.marketing_enabled and (p_category is null or cardinality(p.categories)=0 or p_category=any(p.categories)))
 $$;
revoke all on function nargis_growth_private.marketing_allowed_v2(uuid,text,text) from public,anon,authenticated;
create function nargis_growth_private.audience_v2(p_audience text,p_area text,p_category text,p_purpose text)
 returns table(recipient_id uuid,app_role text) language sql stable security definer set search_path='' as $$
 select p.id,'resident'::text from public.profiles p where p_audience in ('all','resident') and (p_area='all' or p.area_id=p_area)
 and (p_purpose='general' and p_category is null or p_purpose='marketing' and nargis_growth_private.marketing_allowed_v2(p.id,'resident',p_category))
 union
 select b.owner_id,'business'::text from public.businesses b where p_audience in ('all','business') and b.status='approved' and not b.paused and (p_area='all' or b.area_id=p_area) and (p_category is null or b.category_id=p_category)
 and (p_purpose='general' or p_purpose='marketing' and nargis_growth_private.marketing_allowed_v2(b.owner_id,'business',p_category))
 $$;
revoke all on function nargis_growth_private.audience_v2(text,text,text,text) from public,anon,authenticated;
create function nargis_growth_private.broadcast_v2(p_audience text,p_area text,p_category text,p_title text,p_body text,p_sound boolean,p_destination text,p_send_at timestamptz,p_preview boolean,p_purpose text,p_image_path text)
 returns jsonb language plpgsql security definer set search_path='' as $$
 declare uid uuid:=auth.uid(); cid uuid; n integer; people integer;devices integer;
 begin
 if not nargis_growth_private.notice_can_send_v2() then raise exception 'broadcast permission required' using errcode='42501';end if;
 if p_audience is null or p_audience not in ('all','resident','business') or p_area is null or p_area not in ('all','n1','n2') or p_purpose is null or p_purpose not in ('general','marketing') or (p_category is not null and ((p_audience<>'business' and not(p_audience='resident' and p_purpose='marketing')) or not exists(select 1 from public.categories where id=p_category and business_enabled))) then raise exception 'invalid audience';end if;
 select count(*),count(distinct recipient_id) into n,people from nargis_growth_private.audience_v2(p_audience,p_area,p_category,p_purpose);
 select count(*) into devices from nargis_growth_private.push_subscriptions_v1 s join nargis_growth_private.audience_v2(p_audience,p_area,p_category,p_purpose) a on a.recipient_id=s.user_id and a.app_role=s.app_role;
 if p_preview then return jsonb_build_object('recipients',n,'people',people,'devices',devices);end if;
 if n=0 then raise exception 'empty audience';end if;
 if n>10000 then raise exception 'audience limit';end if;
 if p_send_at is null or p_send_at<now()-interval '1 minute' or p_send_at>now()+interval '30 days' then raise exception 'invalid schedule';end if;
 if p_image_path is not null and not exists(select 1 from nargis_growth_private.notice_images_v2 i join storage.objects o on o.bucket_id='nargis-notice-images-v2' and o.name=i.path where i.path=p_image_path and i.owner_id=uid) then raise exception 'image unavailable';end if;
 perform pg_advisory_xact_lock(20261210);
 if (select count(*) from public.smart_broadcasts_v1 where created_at>now()-interval '1 hour')>=3 then raise exception 'broadcast rate limit';end if;
 if exists(select 1 from public.smart_broadcasts_v1 where title=btrim(p_title) and body=btrim(p_body) and audience=p_audience and area=p_area and category_id is not distinct from p_category and purpose=p_purpose and created_at>now()-interval '1 hour') then raise exception 'duplicate broadcast';end if;
 insert into public.smart_broadcasts_v1(created_by,title,body,audience,area,category_id,sound,destination,send_at,recipient_count,purpose,image_path) values(uid,btrim(p_title),btrim(p_body),p_audience,p_area,p_category,p_sound,p_destination,greatest(p_send_at,now()),n,p_purpose,p_image_path) returning id into cid;
 insert into public.smart_notice_inbox_v1(recipient_id,app_role,broadcast_id,title,body,destination,sound,available_at,purpose,category_id,image_path)
 select recipient_id,app_role,cid,btrim(p_title),btrim(p_body),case when app_role='business' and p_destination in ('#home','#offers-ui') then '#mine' when app_role='resident' and p_destination in ('#mine','#growth') then '#home' else p_destination end,p_sound,greatest(p_send_at,now()),p_purpose,p_category,p_image_path from nargis_growth_private.audience_v2(p_audience,p_area,p_category,p_purpose);
 get diagnostics n=row_count;
 update public.smart_broadcasts_v1 set recipient_count=n where id=cid;
 return jsonb_build_object('id',cid,'recipients',n,'people',people,'devices',devices);
 end $$;
revoke all on function nargis_growth_private.broadcast_v2(text,text,text,text,text,boolean,text,timestamptz,boolean,text,text) from public,anon,authenticated;
grant execute on function nargis_growth_private.broadcast_v2(text,text,text,text,text,boolean,text,timestamptz,boolean,text,text) to authenticated;
create function public.smart_broadcast_v2(p_audience text,p_area text,p_category text default null,p_title text default '',p_body text default '',p_sound boolean default true,p_destination text default '#notices',p_send_at timestamptz default now(),p_preview boolean default true,p_purpose text default 'general',p_image_path text default null)
 returns jsonb language sql security invoker set search_path='' as $$select nargis_growth_private.broadcast_v2(p_audience,p_area,p_category,p_title,p_body,p_sound,p_destination,p_send_at,p_preview,p_purpose,p_image_path)$$;
revoke all on function public.smart_broadcast_v2(text,text,text,text,text,boolean,text,timestamptz,boolean,text,text) from public,anon,authenticated;
grant execute on function public.smart_broadcast_v2(text,text,text,text,text,boolean,text,timestamptz,boolean,text,text) to authenticated;
-- Older clients cannot bypass the new permission or marketing policy.
create or replace function nargis_growth_private.broadcast_v1(p_audience text,p_area text,p_category text,p_title text,p_body text,p_sound boolean,p_destination text,p_send_at timestamptz,p_preview boolean)
 returns jsonb language sql security definer set search_path='' as $$select nargis_growth_private.broadcast_v2(p_audience,p_area,p_category,p_title,p_body,p_sound,p_destination,p_send_at,p_preview,'general',null)$$;

create function nargis_growth_private.notice_marketing_gate_v2() returns trigger language plpgsql security definer set search_path='' as $$
declare cat text;
begin
 if new.event_key like 'offer:%' then
 select b.category_id into cat from public.offers o join public.businesses b on b.id=o.business_id where o.id::text=substr(new.event_key,7);
 new.purpose:='marketing';new.category_id:=cat;
 end if;
 if new.purpose='marketing' and not nargis_growth_private.marketing_allowed_v2(new.recipient_id,new.app_role,new.category_id) then return null;end if;
 return new;
end $$;
revoke all on function nargis_growth_private.notice_marketing_gate_v2() from public,anon,authenticated;
create trigger notice_marketing_gate_v2 before insert on public.smart_notice_inbox_v1 for each row execute function nargis_growth_private.notice_marketing_gate_v2();
create function nargis_growth_private.notice_prefs_changed_v2() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update nargis_growth_private.push_jobs_v1 j set state='dead',finished_at=now() from public.smart_notice_inbox_v1 n
 where j.notice_id=n.id and j.state='pending' and n.recipient_id=new.user_id and n.app_role=new.app_role and n.purpose='marketing' and (not new.marketing_enabled or (n.category_id is not null and cardinality(new.categories)>0 and not(n.category_id=any(new.categories))));
 delete from public.smart_notice_inbox_v1 n where n.recipient_id=new.user_id and n.app_role=new.app_role and n.purpose='marketing' and n.available_at>now() and (not new.marketing_enabled or (n.category_id is not null and cardinality(new.categories)>0 and not(n.category_id=any(new.categories))));
 return new;
end $$;
revoke all on function nargis_growth_private.notice_prefs_changed_v2() from public,anon,authenticated;
create trigger notice_prefs_changed_v2 after insert or update on public.notice_preferences_v2 for each row execute function nargis_growth_private.notice_prefs_changed_v2();

-- Per-job status history contains no device endpoint or user identity.
create table nargis_growth_private.push_delivery_audit_v2(
 job_id uuid primary key,broadcast_id uuid not null references public.smart_broadcasts_v1(id) on delete cascade,
 state text not null check(state in ('pending','leased','accepted','not_delivered','cancelled')),
 changed_at timestamptz not null default now()
);
alter table nargis_growth_private.push_delivery_audit_v2 enable row level security;
revoke all on nargis_growth_private.push_delivery_audit_v2 from public,anon,authenticated;
create index push_delivery_broadcast_v2 on nargis_growth_private.push_delivery_audit_v2(broadcast_id,state);
create function nargis_growth_private.push_audit_v2() returns trigger language plpgsql security definer set search_path='' as $$
declare jid uuid;bid uuid;status text;nid uuid;
begin
 if tg_op='DELETE' then jid:=old.id;nid:=old.notice_id;status:=case old.state when 'sent' then 'accepted' when 'dead' then 'not_delivered' else 'cancelled' end;
 else jid:=new.id;nid:=new.notice_id;status:=case new.state when 'sent' then 'accepted' when 'dead' then 'not_delivered' else new.state end;end if;
 select broadcast_id into bid from nargis_growth_private.push_delivery_audit_v2 where job_id=jid;
 if bid is null and nid is not null then select broadcast_id into bid from public.smart_notice_inbox_v1 where id=nid;end if;
 if bid is not null and exists(select 1 from public.smart_broadcasts_v1 where id=bid) then
 insert into nargis_growth_private.push_delivery_audit_v2(job_id,broadcast_id,state) values(jid,bid,status) on conflict(job_id) do update set state=excluded.state,changed_at=now();end if;
 if tg_op='DELETE' then return old;else return new;end if;
end $$;
revoke all on function nargis_growth_private.push_audit_v2() from public,anon,authenticated;
create trigger push_audit_v2 after insert or update or delete on nargis_growth_private.push_jobs_v1 for each row execute function nargis_growth_private.push_audit_v2();
insert into nargis_growth_private.push_delivery_audit_v2(job_id,broadcast_id,state) select j.id,n.broadcast_id,case j.state when 'sent' then 'accepted' when 'dead' then 'not_delivered' else j.state end from nargis_growth_private.push_jobs_v1 j join public.smart_notice_inbox_v1 n on n.id=j.notice_id where n.broadcast_id is not null on conflict do nothing;
create or replace function nargis_growth_private.push_enqueue_v1() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into nargis_growth_private.push_jobs_v1(subscription_id,source_key,notice_id,payload,available_at)
 select s.id,'smart:'||new.id,new.id,jsonb_build_object('id',new.id,'title',new.title,'body',new.body,'destination',new.destination,'sound',new.sound,'image_path',new.image_path),new.available_at
 from nargis_growth_private.push_subscriptions_v1 s where s.user_id=new.recipient_id and s.app_role=new.app_role
 on conflict(subscription_id,source_key) do nothing;
 return new;
end $$;
create or replace function public.push_worker_finish_v1(p_id uuid,p_lease uuid,p_code integer)
 returns boolean language plpgsql security invoker set search_path='' as $$
declare job record;
begin
 select * into job from nargis_growth_private.push_jobs_v1 where id=p_id and lease_token=p_lease and state='leased' for update;
 if not found then return false;end if;
 if p_code in (404,410) then
 update nargis_growth_private.push_jobs_v1 set state='dead',finished_at=now(),lease_token=null,lease_until=null where id=p_id;
 delete from nargis_growth_private.push_subscriptions_v1 where id=job.subscription_id;
 elsif p_code between 200 and 299 then update nargis_growth_private.push_jobs_v1 set state='sent',finished_at=now(),lease_token=null,lease_until=null where id=p_id;
 elsif job.attempts>=4 or p_code in (400,401,403,413) then update nargis_growth_private.push_jobs_v1 set state='dead',finished_at=now(),lease_token=null,lease_until=null where id=p_id;
 else update nargis_growth_private.push_jobs_v1 set state='pending',next_attempt=now()+make_interval(mins=>2*job.attempts),lease_token=null,lease_until=null where id=p_id;
 end if;return true;
end $$;
create function nargis_growth_private.broadcast_stats_v2(p_ids uuid[]) returns table(broadcast_id uuid,read_count bigint,opened_count bigint,push_pending bigint,push_accepted bigint,push_not_delivered bigint,push_cancelled bigint) language sql stable security definer set search_path='' as $$
 select b.id,coalesce(n.read_count,0),coalesce(n.opened_count,0),coalesce(j.pending,0),coalesce(j.accepted,0),coalesce(j.not_delivered,0),coalesce(j.cancelled,0)
 from public.smart_broadcasts_v1 b
 left join lateral(select count(*) filter(where is_read) read_count,count(*) filter(where opened_at is not null) opened_count from public.smart_notice_inbox_v1 n where n.broadcast_id=b.id) n on true
 left join lateral(select count(*) filter(where state in ('pending','leased')) pending,count(*) filter(where state='accepted') accepted,count(*) filter(where state='not_delivered') not_delivered,count(*) filter(where state='cancelled') cancelled from nargis_growth_private.push_delivery_audit_v2 j where j.broadcast_id=b.id) j on true
 where nargis_growth_private.notice_can_send_v2() and cardinality(p_ids) between 1 and 50 and b.id=any(p_ids)
 $$;
revoke all on function nargis_growth_private.broadcast_stats_v2(uuid[]) from public,anon,authenticated;
grant execute on function nargis_growth_private.broadcast_stats_v2(uuid[]) to authenticated;
create function public.broadcast_stats_v2(p_ids uuid[]) returns table(broadcast_id uuid,read_count bigint,opened_count bigint,push_pending bigint,push_accepted bigint,push_not_delivered bigint,push_cancelled bigint) language sql stable security invoker set search_path='' as $$select * from nargis_growth_private.broadcast_stats_v2(p_ids)$$;
revoke all on function public.broadcast_stats_v2(uuid[]) from public,anon,authenticated;
grant execute on function public.broadcast_stats_v2(uuid[]) to authenticated;
commit;
