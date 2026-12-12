-- Isolated fixture only: minimal actual push table contract; no external calls.
create schema auth;
create schema nargis_growth_private;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.profiles(id uuid primary key references auth.users(id));
create table public.businesses(owner_id uuid,status text,paused boolean);
create table nargis_growth_private.push_config_v1(singleton boolean primary key,public_key text not null check(char_length(public_key)=87));
create table nargis_growth_private.push_subscriptions_v1(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,app_role text not null check(app_role in ('resident','business')),endpoint text not null unique,p256dh text not null check(p256dh ~ '^[A-Za-z0-9_-]{87}$'),auth_key text not null check(auth_key ~ '^[A-Za-z0-9_-]{22}$'),created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create index push_subscriptions_user_v1 on nargis_growth_private.push_subscriptions_v1(user_id,app_role);
insert into auth.users values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.profiles select id from auth.users;
insert into nargis_growth_private.push_config_v1 values(true,repeat('a',87));
insert into nargis_growth_private.push_subscriptions_v1(user_id,app_role,endpoint,p256dh,auth_key)
select '00000000-0000-4000-8000-000000000001','resident','https://fcm.googleapis.com/isolated-'||n,repeat('a',87),repeat('b',22) from generate_series(1,4)n;

create table public.smart_notice_inbox_v1(id uuid primary key,is_read boolean not null default false);
create table nargis_growth_private.push_jobs_v1(id uuid primary key default gen_random_uuid(),subscription_id uuid not null references nargis_growth_private.push_subscriptions_v1(id) on delete cascade,source_key text not null,notice_id uuid,payload jsonb not null default '{}',available_at timestamptz not null default now(),state text not null default 'pending',attempts integer not null default 0,next_attempt timestamptz not null default now(),lease_token uuid,lease_until timestamptz,finished_at timestamptz,unique(subscription_id,source_key));
CREATE OR REPLACE FUNCTION public.push_worker_claim_v1(p_limit integer DEFAULT 30)
 RETURNS TABLE(job_id uuid, lease_token uuid, endpoint text, p256dh text, auth_key text, payload jsonb)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
end $function$
;
