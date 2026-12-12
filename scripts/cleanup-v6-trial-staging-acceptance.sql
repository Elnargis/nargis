begin;
do $check$ declare u uuid; dummy uuid:='de000000-0000-4000-8000-000000000006'; begin
 select user_id into u from public.admin_members order by user_id limit 1;
 if u is null or exists(select 1 from public.ad_requests_v1 where id=dummy) or exists(select 1 from public.ad_campaigns_v1 where id=dummy) then raise exception 'negative test unavailable';end if;
 if (select enabled from public.ad_trial_policy_v2 where singleton) is distinct from false then raise exception 'approved disabled policy changed';end if;
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 set local role authenticated;
 begin perform nargis_growth_private.claim_trial_v2(dummy,dummy);raise exception 'disabled policy unexpectedly allowed';exception when raise_exception then if sqlerrm<>'trial not eligible' then raise;end if;end;
 reset role;
end $check$;
rollback;
