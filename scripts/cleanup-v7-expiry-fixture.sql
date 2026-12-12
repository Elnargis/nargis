create schema nargis_growth_private;
create table public.businesses(id uuid primary key,owner_id uuid not null);
create table public.ad_campaigns_v1(id uuid primary key,business_id uuid,enabled boolean,approval_status text,payment_status text,starts_at timestamptz,ends_at timestamptz);
create table public.smart_notice_inbox_v1(recipient_id uuid,app_role text,event_key text,title text,body text,destination text,available_at timestamptz);
create unique index on public.smart_notice_inbox_v1(recipient_id,app_role,event_key) where event_key is not null;
insert into public.businesses values ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
insert into public.ad_campaigns_v1 select gen_random_uuid(),'10000000-0000-4000-8000-000000000001',true,'approved','confirmed',now()-interval '1 day',now()+interval '1 hour' from generate_series(1,301);
insert into public.ad_campaigns_v1 select gen_random_uuid(),'10000000-0000-4000-8000-000000000002',true,'approved','confirmed',now()-interval '1 day',now()+interval '2 hours' from generate_series(1,4);
insert into public.smart_notice_inbox_v1 select '20000000-0000-4000-8000-000000000001','business','old:'||n,'','','#growth',now() from generate_series(1,3)n;
CREATE OR REPLACE FUNCTION nargis_growth_private.auto_notice_v1(p_user uuid, p_role text, p_key text, p_title text, p_body text, p_dest text, p_at timestamp with time zone DEFAULT now())
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 -- At most three automatic suggestions per app and user per Cairo day; no history of searches.
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_role,1));
 if (select count(*) from public.smart_notice_inbox_v1 n where n.recipient_id=p_user and n.app_role=p_role and n.event_key is not null and timezone('Africa/Cairo',n.available_at)::date=timezone('Africa/Cairo',p_at)::date)>=3 then return;end if;
 insert into public.smart_notice_inbox_v1(recipient_id,app_role,event_key,title,body,destination,available_at)
 values(p_user,p_role,p_key,p_title,p_body,p_dest,p_at)
 on conflict(recipient_id,app_role,event_key) where event_key is not null do nothing;
end $function$
;
