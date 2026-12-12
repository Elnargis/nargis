-- STAGED ONLY. Apply after both N12 scripts, after integration review.

create table public.business_subcategories (
 id uuid primary key default gen_random_uuid(), category_id text not null references public.categories(id),
 name text not null check(char_length(trim(name)) between 2 and 60), enabled boolean not null default true,
 unique(category_id,name), unique(category_id,id)
);
alter table public.business_subcategories enable row level security;
revoke all on public.business_subcategories from public,anon,authenticated;
grant select on public.business_subcategories to anon,authenticated;
grant insert(category_id,name),update(name,enabled) on public.business_subcategories to authenticated;
create policy subcategories_read on public.business_subcategories for select to anon,authenticated using(true);
create policy subcategories_admin_insert on public.business_subcategories for insert to authenticated with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())) and exists(select 1 from public.categories c where c.id=category_id and c.business_enabled));
create policy subcategories_admin_update on public.business_subcategories for update to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
insert into public.business_subcategories(category_id,name) values
('shops','سوبر ماركت'),('shops','مخبوزات'),('shops','صيدليات'),('shops','ملابس'),('shops','خضار وفاكهة'),('shops','مطاعم'),('shops','أدوات منزلية'),
('food','وجبات منزلية'),('food','حلويات'),('food','مخبوزات'),('food','وجبات مجمدة'),
('services','سباكة'),('services','كهرباء'),('services','نجارة'),('services','تكييف وتبريد'),('services','دهانات'),('services','صيانة أجهزة'),('services','تنظيف'),('services','ألوميتال'),
('homebiz','هدايا وأعمال يدوية'),('homebiz','خياطة'),('homebiz','منتجات منزلية'),
('delivery','توصيل طلبات'),('delivery','نقل أغراض'),('property','بيع'),('property','إيجار'),('property','تشطيبات'),
('health','عيادات'),('health','تحاليل'),('health','علاج طبيعي'),('education','حضانة'),('education','دروس'),('education','تدريب');
alter table public.businesses add column subcategory_id uuid;
alter table public.businesses add constraint businesses_subcategory_fk foreign key(category_id,subcategory_id) references public.business_subcategories(category_id,id);
grant select(subcategory_id) on public.businesses to anon,authenticated;
grant insert(subcategory_id),update(subcategory_id) on public.businesses to authenticated;
create index businesses_subcategory_idx on public.businesses(subcategory_id,status,area_id);
create function nargis_private.validate_business_subcategory() returns trigger language plpgsql set search_path='' as $$
begin
 if new.subcategory_id is null then return new; end if;
 if tg_op='UPDATE' then if new.subcategory_id is not distinct from old.subcategory_id and new.category_id is not distinct from old.category_id then return new; end if; end if;
 if not exists(select 1 from public.business_subcategories s where s.id=new.subcategory_id and s.category_id=new.category_id and s.enabled) then raise exception 'inactive specialty' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function nargis_private.validate_business_subcategory() from public,anon,authenticated;
create trigger business_subcategory_check before insert or update of category_id,subcategory_id on public.businesses for each row execute function nargis_private.validate_business_subcategory();
-- In-app status inbox: no external messages or private content copied into notices.
create table public.account_notices (
 id bigint generated always as identity primary key, recipient_id uuid not null references auth.users(id) on delete cascade,
 entity_type text not null check(entity_type in ('businesses','catalog_items','offers','community_posts','request_replies','business_verifications','reports','loyalty_programs','group_campaigns','entity_photos','reply_received')),
 entity_id uuid not null, new_status text not null check(new_status in ('approved','rejected','suspended','resolved','dismissed')),
 created_at timestamptz not null default now(), is_read boolean not null default false
);
alter table public.account_notices enable row level security;
revoke all on public.account_notices from public,anon,authenticated;
grant select,update(is_read) on public.account_notices to authenticated;
create policy notices_read on public.account_notices for select to authenticated using(recipient_id=(select auth.uid()));
create policy notices_mark_read on public.account_notices for update to authenticated using(recipient_id=(select auth.uid())) with check(recipient_id=(select auth.uid()));
create index notices_recipient_idx on public.account_notices(recipient_id,created_at desc,id desc);
create function nargis_private.notice_on_moderation() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid; entity uuid; payload jsonb:=to_jsonb(new); biz uuid; post uuid; resident uuid;
begin
 if old.status is not distinct from new.status or new.status not in ('approved','rejected','suspended','resolved','dismissed') then return new; end if;
 entity:=coalesce(payload->>'id',payload->>'business_id')::uuid;
 biz:=(payload->>'business_id')::uuid; post:=(payload->>'post_id')::uuid;
 if tg_table_name='businesses' then recipient:=(payload->>'owner_id')::uuid;
 elsif tg_table_name='community_posts' then recipient:=(payload->>'author_id')::uuid;
 elsif tg_table_name='reports' then recipient:=(payload->>'reporter_id')::uuid;
 elsif biz is not null then select b.owner_id into recipient from public.businesses b where b.id=biz;
 elsif tg_table_name='entity_photos' and post is not null then select p.author_id into recipient from public.community_posts p where p.id=post;
 end if;
 if recipient is not null then insert into public.account_notices(recipient_id,entity_type,entity_id,new_status) values(recipient,tg_table_name,entity,new.status); end if;
 if tg_table_name='request_replies' and new.status='approved' then
  select p.author_id into resident from public.community_posts p join public.businesses b on b.id=biz where p.id=post and p.status='approved' and not p.closed and b.status='approved';
  if resident is not null and resident is distinct from recipient then insert into public.account_notices(recipient_id,entity_type,entity_id,new_status) values(resident,'reply_received',post,'approved'); end if;
 end if;
 return new;
end $$;
revoke all on function nargis_private.notice_on_moderation() from public,anon,authenticated;
create trigger nargis_notice_status after update of status on public.businesses for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.catalog_items for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.offers for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.community_posts for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.request_replies for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.business_verifications for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.reports for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.loyalty_programs for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.group_campaigns for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.entity_photos for each row execute function nargis_private.notice_on_moderation();
-- Atomic catalog changes preserve moderation and optimistic revision control.
create function public.catalog_bulk_availability(p_business uuid,p_items jsonb,p_available boolean) returns integer language plpgsql security invoker set search_path='' as $$
declare total integer; affected integer;
begin
 if auth.uid() is null or p_available is null or p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'invalid selection' using errcode='22023'; end if;
 total:=jsonb_array_length(p_items);
 if total<1 or total>24 or not exists(select 1 from public.businesses b where b.id=p_business and b.owner_id=auth.uid() and b.status='approved') then raise exception 'not authorized or invalid selection' using errcode='42501'; end if;
 update public.catalog_items c set available=p_available,status='pending' from jsonb_to_recordset(p_items) as x(id uuid,revision bigint) where c.id=x.id and c.business_id=p_business and c.review_revision=x.revision and c.status<>'suspended';
 get diagnostics affected=row_count;
 if affected<>total then raise exception 'catalog selection changed' using errcode='40001'; end if;
 return affected;
end $$;
revoke all on function public.catalog_bulk_availability(uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.catalog_bulk_availability(uuid,jsonb,boolean) to authenticated;
