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
