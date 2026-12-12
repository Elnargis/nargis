do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
create table auth.users(id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
create table public.profiles(id uuid primary key references auth.users(id) on delete cascade,area_id text);
create table public.businesses(
 id uuid primary key,owner_id uuid not null references auth.users(id),area_id text not null,
 category_id text not null,name text not null,status text not null,paused boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.catalog_items(
 id uuid primary key,business_id uuid not null references public.businesses(id),name text not null,
 status text not null,available boolean not null default true,created_at timestamptz not null default now()
);
create table public.offers(
 id uuid primary key,business_id uuid not null references public.businesses(id),title text not null,
 status text not null,starts_at timestamptz not null,ends_at timestamptz not null,
 created_at timestamptz not null default now()
);
