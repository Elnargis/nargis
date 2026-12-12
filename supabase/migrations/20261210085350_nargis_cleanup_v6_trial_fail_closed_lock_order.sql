CREATE OR REPLACE FUNCTION nargis_growth_private.claim_trial_v2(p_request uuid, p_campaign uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.ad_requests_v1%rowtype;p public.ad_trial_policy_v2%rowtype;c public.ad_campaigns_v1%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members where user_id=auth.uid()) then raise exception 'admin required' using errcode='42501';end if;
 -- Same lock order as convert_ad_request_v2: request row before global trial cap.
 select * into r from public.ad_requests_v1 where id=p_request for update;
 perform pg_advisory_xact_lock(2026121002);
 select * into p from public.ad_trial_policy_v2 where singleton for share;
 if p.enabled is distinct from true or p.duration_days is null or p.max_awards is null then raise exception 'trial not eligible';end if;
 select * into c from public.ad_campaigns_v1 where id=p_campaign for update;
 if r.id is null or not r.trial_requested or r.status<>'accepted' or r.quoted_price is distinct from 0 or r.preferred_days>p.duration_days or c.id is null or c.business_id<>r.business_id or c.enabled or c.approval_status<>'draft' or c.ends_at-c.starts_at>make_interval(days=>r.preferred_days) then raise exception 'trial not eligible';end if;
 if (select count(*) from nargis_growth_private.trial_awards_v2)>=p.max_awards then raise exception 'trial allocation exhausted';end if;
 insert into nargis_growth_private.trial_awards_v2(request_id,campaign_id,business_id,requester_id,duration_days) values(r.id,c.id,r.business_id,r.requester_id,r.preferred_days);
end $function$
;
