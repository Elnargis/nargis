begin read only;
do $check$ declare u uuid; before_count bigint; after_count bigint; begin
 select id into u from public.profiles order by id limit 1;
 if u is null then raise exception 'profile unavailable';end if;
 select count(*) into before_count from nargis_growth_private.push_subscriptions_v1;
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 set local role authenticated;
 begin perform public.push_register_v1('resident','https://fcm.googleapis.com/nargis-v4-null-mode-test',null,null,null);raise exception 'NULL mode accepted';exception when invalid_parameter_value then if sqlerrm<>'explicit subscription mode required' then raise;end if;end;
 reset role;
 select count(*) into after_count from nargis_growth_private.push_subscriptions_v1;
 if before_count<>after_count then raise exception 'subscription changed';end if;
end $check$;
rollback;
