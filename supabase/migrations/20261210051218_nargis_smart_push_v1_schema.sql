-- Web Push transport: explicit device opt-in; no public subscription or private key reads.
begin;
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;
create table nargis_growth_private.push_config_v1(singleton boolean primary key default true check(singleton),public_key text not null check(char_length(public_key)=87));
create table nargis_growth_private.push_subscriptions_v1(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 app_role text not null check(app_role in ('resident','business')),endpoint text not null unique check(char_length(endpoint)<=2048 and endpoint ~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9-]+[.]push[.]apple[.]com|[a-z0-9-]+[.]notify[.]windows[.]com)/[^[:space:]]+$'),
 p256dh text not null check(p256dh ~ '^[A-Za-z0-9_-]{87}$'),auth_key text not null check(auth_key ~ '^[A-Za-z0-9_-]{22}$'),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index push_subscriptions_user_v1 on nargis_growth_private.push_subscriptions_v1(user_id,app_role);
create table nargis_growth_private.push_jobs_v1(
 id uuid primary key default gen_random_uuid(),subscription_id uuid not null references nargis_growth_private.push_subscriptions_v1(id) on delete cascade,
 source_key text not null,notice_id uuid references public.smart_notice_inbox_v1(id) on delete cascade,
 payload jsonb not null,available_at timestamptz not null,created_at timestamptz not null default now(),
 state text not null default 'pending' check(state in ('pending','leased','sent','dead')),attempts integer not null default 0 check(attempts between 0 and 4),
 next_attempt timestamptz not null default now(),lease_token uuid,lease_until timestamptz,finished_at timestamptz,
 unique(subscription_id,source_key)
);
create index push_jobs_due_v1 on nargis_growth_private.push_jobs_v1(next_attempt,available_at) where state in ('pending','leased');
alter table nargis_growth_private.push_config_v1 enable row level security;
alter table nargis_growth_private.push_subscriptions_v1 enable row level security;
alter table nargis_growth_private.push_jobs_v1 enable row level security;
revoke all on nargis_growth_private.push_config_v1,nargis_growth_private.push_subscriptions_v1,nargis_growth_private.push_jobs_v1 from public,anon,authenticated;
grant usage on schema nargis_growth_private to service_role;
grant select,insert,update,delete on nargis_growth_private.push_config_v1,nargis_growth_private.push_subscriptions_v1,nargis_growth_private.push_jobs_v1 to service_role;
do $$begin
 if not exists(select 1 from vault.secrets where name='nargis-smart-push-worker-v1') then
 perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'nargis-smart-push-worker-v1','Internal scheduled push authentication');end if;
end $$;
create function nargis_growth_private.push_public_key_v1() returns text language sql stable security definer set search_path='' as $$
 select public_key from nargis_growth_private.push_config_v1 where auth.uid() is not null
 $$;
create function public.push_public_key_v1() returns text language sql stable security invoker set search_path='' as $$select nargis_growth_private.push_public_key_v1()$$;
revoke all on function nargis_growth_private.push_public_key_v1(),public.push_public_key_v1() from public,anon,authenticated;
grant execute on function nargis_growth_private.push_public_key_v1(),public.push_public_key_v1() to authenticated;
create function nargis_growth_private.push_register_v1(p_role text,p_endpoint text,p_p256dh text,p_auth text,p_enable boolean)
 returns boolean language plpgsql security definer set search_path='' as $$
 declare uid uuid:=auth.uid(); n integer;
 begin
 if uid is null then raise exception 'authentication required' using errcode='42501';end if;
 if p_role is null or p_role not in ('resident','business') or p_endpoint is null or char_length(p_endpoint)>2048 or p_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9-]+[.]push[.]apple[.]com|[a-z0-9-]+[.]notify[.]windows[.]com)/[^[:space:]]+$' then raise exception 'invalid subscription';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_endpoint,0));
 if not p_enable then
 delete from nargis_growth_private.push_subscriptions_v1 where endpoint=p_endpoint and user_id=uid and app_role=p_role;return true;end if;
 if p_role='resident' and not exists(select 1 from public.profiles where id=uid) then raise exception 'profile required';end if;
 if p_role='business' and not exists(select 1 from public.businesses where owner_id=uid and status='approved' and not paused) then raise exception 'approved business required';end if;
 if not exists(select 1 from nargis_growth_private.push_config_v1) then raise exception 'push not initialized';end if;
 if p_p256dh is null or p_auth is null or p_p256dh !~ '^[A-Za-z0-9_-]{87}$' or p_auth !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'invalid keys';end if;
 -- Reassigning an endpoint on a shared device must invalidate all old-account jobs.
 delete from nargis_growth_private.push_subscriptions_v1 where endpoint=p_endpoint and (user_id<>uid or app_role<>p_role);
 if not exists(select 1 from nargis_growth_private.push_subscriptions_v1 where endpoint=p_endpoint) then
  select count(*) into n from nargis_growth_private.push_subscriptions_v1 where user_id=uid and app_role=p_role;
  if n>=5 then raise exception 'device limit';end if;
 end if;
 insert into nargis_growth_private.push_subscriptions_v1(user_id,app_role,endpoint,p256dh,auth_key)
 values(uid,p_role,p_endpoint,p_p256dh,p_auth)
 on conflict(endpoint) do update set p256dh=excluded.p256dh,auth_key=excluded.auth_key,updated_at=now();
 return true;
 end $$;
create function public.push_register_v1(p_role text,p_endpoint text,p_p256dh text default null,p_auth text default null,p_enable boolean default true) returns boolean language sql security invoker set search_path='' as $$select nargis_growth_private.push_register_v1(p_role,p_endpoint,p_p256dh,p_auth,p_enable)$$;
revoke all on function nargis_growth_private.push_register_v1(text,text,text,text,boolean),public.push_register_v1(text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function nargis_growth_private.push_register_v1(text,text,text,text,boolean),public.push_register_v1(text,text,text,text,boolean) to authenticated;
create function nargis_growth_private.push_enqueue_v1() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into nargis_growth_private.push_jobs_v1(subscription_id,source_key,notice_id,payload,available_at)
 select s.id,'smart:'||new.id,new.id,jsonb_build_object('id',new.id,'title',new.title,'body',new.body,'destination',new.destination,'sound',new.sound),new.available_at
 from nargis_growth_private.push_subscriptions_v1 s where s.user_id=new.recipient_id and s.app_role=new.app_role
 on conflict(subscription_id,source_key) do nothing;
 return new;
end $$;
revoke all on function nargis_growth_private.push_enqueue_v1() from public,anon,authenticated;
create trigger smart_notice_push_v1 after insert on public.smart_notice_inbox_v1 for each row execute function nargis_growth_private.push_enqueue_v1();
-- Preserve existing inbox rendering: operational events are queued for device delivery only.
create function nargis_growth_private.legacy_notice_push_v1() returns trigger language plpgsql security definer set search_path='' as $$
declare target_role text;
begin
 target_role:=case when new.entity_type in ('businesses','catalog_items','offers','business_verifications','loyalty_programs','group_campaigns','request_replies','entity_photos') then 'business' when new.entity_type in ('reply_received','community_posts') then 'resident' else null end;
 if target_role is null then return new;end if;
 insert into nargis_growth_private.push_jobs_v1(subscription_id,source_key,payload,available_at)
 select s.id,'legacy:'||new.id,jsonb_build_object('id','legacy:'||new.id,'title',case when new.entity_type='reply_received' then 'رد جديد على طلبك' else 'تحديث من النرجس' end,'body','افتح الإشعارات لمراجعة التفاصيل.','destination','#notices','sound',true),now()
 from nargis_growth_private.push_subscriptions_v1 s where s.user_id=new.recipient_id and s.app_role=target_role
 on conflict(subscription_id,source_key) do nothing;
 return new;
end $$;
revoke all on function nargis_growth_private.legacy_notice_push_v1() from public,anon,authenticated;
create trigger legacy_notice_push_v1 after insert on public.account_notices for each row execute function nargis_growth_private.legacy_notice_push_v1();
-- The caller never receives secret material unless it holds both service-role access and the internal worker token.
create function nargis_growth_private.push_worker_config_v1(p_token text,p_public text default null,p_private text default null)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare expected text;pub text;priv text;
begin
 select decrypted_secret into expected from vault.decrypted_secrets where name='nargis-smart-push-worker-v1';
 if expected is null or p_token is distinct from expected then raise exception 'worker authentication required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(20261211);
 select public_key into pub from nargis_growth_private.push_config_v1;
 if pub is null and p_public is not null and p_private is not null then
  if p_public !~ '^[A-Za-z0-9_-]{87}$' or p_private !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'invalid VAPID keys';end if;
  perform vault.create_secret(p_private,'nargis-smart-push-vapid-v1','Web Push signing key');
  insert into nargis_growth_private.push_config_v1(singleton,public_key) values(true,p_public);
  pub:=p_public;
 end if;
 if pub is not null then select decrypted_secret into priv from vault.decrypted_secrets where name='nargis-smart-push-vapid-v1';end if;
 return jsonb_build_object('publicKey',pub,'privateKey',priv);
end $$;
create function public.push_worker_config_v1(p_token text,p_public text default null,p_private text default null) returns jsonb language sql security invoker set search_path='' as $$select nargis_growth_private.push_worker_config_v1(p_token,p_public,p_private)$$;
revoke all on function nargis_growth_private.push_worker_config_v1(text,text,text),public.push_worker_config_v1(text,text,text) from public,anon,authenticated;
grant execute on function nargis_growth_private.push_worker_config_v1(text,text,text),public.push_worker_config_v1(text,text,text) to service_role;
create function public.push_worker_claim_v1(p_limit integer default 30)
 returns table(job_id uuid,lease_token uuid,endpoint text,p256dh text,auth_key text,payload jsonb)
 language plpgsql security invoker set search_path='' as $$
begin
 update nargis_growth_private.push_jobs_v1 j set state='dead',finished_at=now()
 where j.state in ('pending','leased') and (j.available_at<now()-interval '1 day' or (j.attempts>=4 and coalesce(j.lease_until,now())<=now()) or exists(select 1 from public.smart_notice_inbox_v1 n where n.id=j.notice_id and n.is_read));
 return query
 with due as (
 select j.id from nargis_growth_private.push_jobs_v1 j join nargis_growth_private.push_subscriptions_v1 s on s.id=j.subscription_id
 where j.available_at<=now() and j.next_attempt<=now() and j.attempts<4 and (j.state='pending' or (j.state='leased' and j.lease_until<=now()))
 order by j.available_at,j.id for update of j skip locked limit greatest(1,least(coalesce(p_limit,30),30))
 ), claimed as (
 update nargis_growth_private.push_jobs_v1 j set state='leased',attempts=j.attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes' from due where j.id=due.id returning j.*
 )
 select c.id,c.lease_token,s.endpoint,s.p256dh,s.auth_key,c.payload from claimed c join nargis_growth_private.push_subscriptions_v1 s on s.id=c.subscription_id;
end $$;
revoke all on function public.push_worker_claim_v1(integer) from public,anon,authenticated;
grant execute on function public.push_worker_claim_v1(integer) to service_role;
create function public.push_worker_finish_v1(p_id uuid,p_lease uuid,p_code integer)
 returns boolean language plpgsql security invoker set search_path='' as $$
declare job record;
begin
 select * into job from nargis_growth_private.push_jobs_v1 where id=p_id and lease_token=p_lease and state='leased' for update;
 if not found then return false;end if;
 if p_code in (404,410) then delete from nargis_growth_private.push_subscriptions_v1 where id=job.subscription_id;
 elsif p_code between 200 and 299 then update nargis_growth_private.push_jobs_v1 set state='sent',finished_at=now(),lease_token=null,lease_until=null where id=p_id;
 elsif job.attempts>=4 or p_code in (400,401,403,413) then update nargis_growth_private.push_jobs_v1 set state='dead',finished_at=now(),lease_token=null,lease_until=null where id=p_id;
 else update nargis_growth_private.push_jobs_v1 set state='pending',next_attempt=now()+make_interval(mins=>2*job.attempts),lease_token=null,lease_until=null where id=p_id;
 end if;return true;
end $$;
revoke all on function public.push_worker_finish_v1(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.push_worker_finish_v1(uuid,uuid,integer) to service_role;
-- Cron calls the worker only for initialization or due jobs; no idle Edge invocations.
create function nargis_growth_private.kick_push_worker_v1() returns bigint language plpgsql security definer set search_path='' as $$
declare worker_token text; request_id bigint;
begin
 if exists(select 1 from nargis_growth_private.push_config_v1) and not exists(select 1 from nargis_growth_private.push_jobs_v1 where available_at<=now() and next_attempt<=now() and attempts<4 and (state='pending' or (state='leased' and lease_until<=now()))) then return null;end if;
 select decrypted_secret into worker_token from vault.decrypted_secrets where name='nargis-smart-push-worker-v1';
 if worker_token is null then raise exception 'worker token missing';end if;
 select net.http_post(url:='https://tvjghotcgsdzafnkeudn.supabase.co/functions/v1/nargis-smart-push-v1',headers:=jsonb_build_object('Content-Type','application/json','X-Nargis-Worker',worker_token),body:='{}'::jsonb,timeout_milliseconds:=90000) into request_id;
 return request_id;
end $$;
revoke all on function nargis_growth_private.kick_push_worker_v1() from public,anon,authenticated;
-- Schedule activation occurs only after the worker is deployed and verified.
commit;
