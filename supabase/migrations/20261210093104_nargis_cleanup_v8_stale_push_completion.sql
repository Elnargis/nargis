CREATE OR REPLACE FUNCTION nargis_growth_private.push_register_v1(p_role text, p_endpoint text, p_p256dh text, p_auth text, p_enable boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 declare uid uuid:=auth.uid(); n integer;
 begin
 if uid is null then raise exception 'authentication required' using errcode='42501';end if;
 if p_role is null or p_role not in ('resident','business') or p_endpoint is null or char_length(p_endpoint)>2048 or p_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9-]+[.]push[.]apple[.]com|[a-z0-9-]+[.]notify[.]windows[.]com)/[^[:space:]]+$' then raise exception 'invalid subscription';end if;
 if p_enable is null then raise exception 'explicit subscription mode required' using errcode='22023';end if;
 -- Serialize registration per account and role as well as endpoint.
 perform pg_advisory_xact_lock(hashtextextended(uid::text||':'||p_role,20261210));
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
 on conflict(endpoint) do update set p256dh=excluded.p256dh,auth_key=excluded.auth_key,updated_at=clock_timestamp();
 return true;
 end $function$
;
CREATE OR REPLACE FUNCTION public.push_worker_finish_v1(p_id uuid, p_lease uuid, p_code integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare job record;
begin
 select * into job from nargis_growth_private.push_jobs_v1 where id=p_id and lease_token=p_lease and state='leased' for update;
 if not found then return false;end if;
 if p_code in (404,410) then
 update nargis_growth_private.push_jobs_v1 set state='dead',finished_at=now(),lease_token=null,lease_until=null where id=p_id;
 -- A provider result from the previous lease must not delete a refreshed subscription.
 delete from nargis_growth_private.push_subscriptions_v1 where id=job.subscription_id and updated_at<=job.lease_until-interval '3 minutes';
 elsif p_code between 200 and 299 then update nargis_growth_private.push_jobs_v1 set state='sent',finished_at=now(),lease_token=null,lease_until=null where id=p_id;
 elsif job.attempts>=4 or p_code in (400,401,403,413) then update nargis_growth_private.push_jobs_v1 set state='dead',finished_at=now(),lease_token=null,lease_until=null where id=p_id;
 else update nargis_growth_private.push_jobs_v1 set state='pending',next_attempt=now()+make_interval(mins=>2*job.attempts),lease_token=null,lease_until=null where id=p_id;
 end if;return true;
end $function$
;
