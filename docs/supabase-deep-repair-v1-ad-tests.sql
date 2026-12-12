begin;
insert into auth.users(id,email,email_confirmed_at) values
('e1000000-0000-4000-8000-000000000002','deep-test-resident@example.invalid',now()),
('e1000000-0000-4000-8000-000000000003','deep-test-admin@example.invalid',now());
insert into public.admin_members(user_id) values('e1000000-0000-4000-8000-000000000003');
insert into public.home_ad_slots(slot,title,media_type,media_b64,target_kind,target_value,enabled,starts_at,ends_at) values(3,'isolated ad test','image/png','iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2cAAAAASUVORK5CYII=','external','https://example.invalid/',false,now()-interval '1 minute',now()+interval '1 minute') on conflict(slot) do update set title=excluded.title,media_type=excluded.media_type,media_b64=excluded.media_b64,target_kind=excluded.target_kind,target_value=excluded.target_value,enabled=excluded.enabled,starts_at=excluded.starts_at,ends_at=excluded.ends_at;
set local role anon;
do $$begin if exists(select 1 from public.home_ad_slots where slot=3) then raise exception 'anon sees disabled ad';end if;end$$;
reset role;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $$declare n integer;begin if exists(select 1 from public.home_ad_slots where slot=3) then raise exception 'resident sees disabled ad';end if;update public.home_ad_slots set enabled=true where slot=3;get diagnostics n=row_count;if n<>0 then raise exception 'resident edits ad';end if;end$$;
reset role;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000003',true);
set local role authenticated;
do $$declare n integer;begin if not exists(select 1 from public.home_ad_slots where slot=3) then raise exception 'admin cannot see disabled ad';end if;update public.home_ad_slots set enabled=true where slot=3;get diagnostics n=row_count;if n<>1 then raise exception 'admin update failed';end if;end$$;
reset role;
set local role anon;
do $$begin if not exists(select 1 from public.home_ad_slots where slot=3) then raise exception 'anon cannot see published ad';end if;end$$;
reset role;
rollback;
select '6 ad policy assertions passed; rolled back' as result;