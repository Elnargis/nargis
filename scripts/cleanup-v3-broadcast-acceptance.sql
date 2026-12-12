begin read only;
do $check$ declare sender uuid; preview jsonb; begin
 select user_id into sender from nargis_growth_private.notification_permissions_v2 where can_send order by user_id limit 1;
 if sender is null then raise exception 'authorized sender unavailable';end if;
 perform set_config('request.jwt.claim.sub',sender::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',sender,'role','authenticated')::text,true);
 set local role authenticated;
 begin perform public.smart_broadcast_v2('resident','n1',null,'','',true,'#notices',now(),null,'general',null);raise exception 'NULL preview unexpectedly accepted';exception when invalid_parameter_value then if sqlerrm<>'explicit preview or send decision required' then raise;end if;end;
 preview:=public.smart_broadcast_v2('resident','n1',null,'','',true,'#notices',now(),true,'general',null);
 if not(preview ?& array['recipients','people','devices']) or preview ? 'id' then raise exception 'preview changed';end if;
 reset role;
end $check$;
rollback;
