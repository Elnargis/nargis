create table public.moderation_audit (
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 entity_type text not null, entity_id text not null,
 previous_status text not null, new_status text not null,
 created_at timestamptz not null default now()
);
alter table public.moderation_audit enable row level security;
revoke all on public.moderation_audit from public,anon,authenticated;
grant select on public.moderation_audit to authenticated;
create policy moderation_audit_admin_read on public.moderation_audit for select to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create index moderation_audit_created_idx on public.moderation_audit(created_at desc,id desc);
create index moderation_audit_actor_idx on public.moderation_audit(actor_id);
create function nargis_private.record_moderation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status is distinct from new.status then
 insert into public.moderation_audit(actor_id,entity_type,entity_id,previous_status,new_status)
 values(auth.uid(),tg_table_name,coalesce(to_jsonb(new)->>'id',to_jsonb(new)->>'business_id'),old.status,new.status);
 end if;
 return new;
end $$;
revoke all on function nargis_private.record_moderation() from public,anon,authenticated;
create trigger nargis_audit_status after update of status on public.businesses for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.catalog_items for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.offers for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.community_posts for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.request_replies for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.business_verifications for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.reports for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.loyalty_programs for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.group_campaigns for each row execute function nargis_private.record_moderation();
create table nargis_private.daily_write_limits (
 user_id uuid not null references auth.users(id) on delete cascade, scope text not null, day date not null, used integer not null check(used>0), primary key(user_id,scope,day)
);
alter table nargis_private.daily_write_limits enable row level security;
revoke all on nargis_private.daily_write_limits from public,anon,authenticated;
create function nargis_private.limit_daily_write() returns trigger language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); n integer;
begin
 if caller is null then return new; end if;
 insert into nargis_private.daily_write_limits as q(user_id,scope,day,used) values(caller,tg_table_name,(now() at time zone 'Africa/Cairo')::date,1)
 on conflict(user_id,scope,day) do update set used=q.used+1 returning used into n;
 if n>tg_argv[0]::integer then raise exception 'daily write limit exceeded' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function nargis_private.limit_daily_write() from public,anon,authenticated;
create trigger nargis_daily_insert_limit before insert on public.businesses for each row execute function nargis_private.limit_daily_write('5');
create trigger nargis_daily_insert_limit before insert on public.community_posts for each row execute function nargis_private.limit_daily_write('12');
create trigger nargis_daily_insert_limit before insert on public.request_replies for each row execute function nargis_private.limit_daily_write('30');
create trigger nargis_daily_insert_limit before insert on public.reports for each row execute function nargis_private.limit_daily_write('10');
create trigger nargis_daily_insert_limit before insert on public.catalog_items for each row execute function nargis_private.limit_daily_write('60');
create trigger nargis_daily_insert_limit before insert on public.offers for each row execute function nargis_private.limit_daily_write('20');
create trigger nargis_daily_insert_limit before insert on public.group_campaigns for each row execute function nargis_private.limit_daily_write('10');
create trigger nargis_daily_insert_limit before insert on public.loyalty_events for each row execute function nargis_private.limit_daily_write('200');
alter policy events_read on public.business_events using(visitor_id=(select auth.uid()));
grant usage on schema nargis_private to authenticated;
create function nargis_private.merchant_metrics(p_business uuid) returns table(event text,total bigint) language plpgsql security definer stable set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.businesses b where b.id=p_business and b.owner_id=auth.uid()) then raise exception 'not authorized' using errcode='42501'; end if;
 return query select e.event,count(*) from public.business_events e where e.business_id=p_business and e.day>=current_date-29 group by e.event;
end $$;
revoke all on function nargis_private.merchant_metrics(uuid) from public,anon,authenticated;
grant execute on function nargis_private.merchant_metrics(uuid) to authenticated;
create function public.merchant_metrics(p_business uuid) returns table(event text,total bigint) language sql stable security invoker set search_path='' as $$ select * from nargis_private.merchant_metrics(p_business) $$;
revoke all on function public.merchant_metrics(uuid) from public,anon,authenticated;
grant execute on function public.merchant_metrics(uuid) to authenticated;
create index business_events_metrics_idx on public.business_events(business_id,day,event);
alter policy group_campaigns_public on public.group_campaigns using(status='approved' and ends_at>now() and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved'));
