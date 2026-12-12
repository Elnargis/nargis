\set ON_ERROR_STOP on
-- CI-only compatibility shims for Supabase-managed services; no remote services are contacted.
create extension if not exists pgcrypto with schema extensions;
create schema if not exists vault;
create table vault.secrets(name text primary key,secret text not null,description text);
create or replace view vault.decrypted_secrets as select name,secret as decrypted_secret from vault.secrets;
create or replace function vault.create_secret(p_secret text,p_name text default null,p_description text default null)
returns uuid language plpgsql as $$
declare v_id uuid:=gen_random_uuid();
begin
 insert into vault.secrets(name,secret,description) values(coalesce(p_name,v_id::text),p_secret,p_description)
 on conflict(name) do update set secret=excluded.secret,description=excluded.description;
 return v_id;
end $$;
create schema if not exists storage;
create table storage.buckets(
 id text primary key,name text not null,public boolean not null default false,
 file_size_limit bigint,allowed_mime_types text[]
);
create table storage.objects(
 id uuid primary key default gen_random_uuid(),bucket_id text not null references storage.buckets(id),
 name text not null,owner_id uuid,unique(bucket_id,name)
);
alter table storage.objects enable row level security;
create schema if not exists cron;
create or replace function cron.schedule(p_name text,p_schedule text,p_command text)
returns bigint language sql as $$ select 1::bigint $$;
create schema if not exists net;
create or replace function net.http_post(url text,headers jsonb default '{}'::jsonb,body jsonb default '{}'::jsonb,timeout_milliseconds integer default 5000)
returns bigint language sql as $$ select 1::bigint $$;
