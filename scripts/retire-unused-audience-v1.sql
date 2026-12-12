-- Private audience V1 is superseded by V2. Verify no references; fail closed.
do $cleanup$
declare target oid:=to_regprocedure('nargis_growth_private.audience_v1(text,text,text)');
begin
 if target is null then return; end if;
 if exists(select 1 from pg_proc where oid<>target and position('audience_v1' in prosrc)>0)
 or exists(select 1 from cron.job where position('audience_v1' in command)>0)
 or exists(select 1 from pg_depend where refclassid='pg_proc'::regclass and refobjid=target)
 or exists(select 1 from pg_trigger where tgfoid=target)
 or has_function_privilege('anon',target,'execute')
 or has_function_privilege('authenticated',target,'execute')
 or has_function_privilege('service_role',target,'execute')
 then raise exception 'audience_v1 still has dependencies or grants';end if;
end $cleanup$;
drop function if exists nargis_growth_private.audience_v1(text,text,text) restrict;
