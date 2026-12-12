create schema auth;
create schema nargis_growth_private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.admin_members(user_id uuid primary key);
create table public.ad_trial_policy_v2(singleton boolean primary key,enabled boolean,duration_days integer,max_awards integer);
create table public.ad_requests_v1(id uuid primary key,trial_requested boolean,status text,quoted_price numeric,preferred_days integer,business_id uuid,requester_id uuid);
create table public.ad_campaigns_v1(id uuid primary key,business_id uuid,enabled boolean,approval_status text,starts_at timestamptz,ends_at timestamptz);
create table nargis_growth_private.trial_awards_v2(request_id uuid unique,campaign_id uuid unique,business_id uuid unique,requester_id uuid unique,duration_days integer);
insert into public.admin_members values('10000000-0000-4000-8000-000000000001');
insert into public.ad_requests_v1 values
('20000000-0000-4000-8000-000000000001',true,'accepted',0,1,'30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000002',true,'accepted',0,1,'30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002');
insert into public.ad_campaigns_v1 values
('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',false,'draft',now(),now()+interval '1 day'),
('50000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002',false,'draft',now(),now()+interval '1 day');
