-- V5 candidate: preserve first business approval and existing moderation/audit/quotas.
-- No UPDATE of historical pending, rejected or suspended content is performed.
-- Apply only together with full acceptance of the new frontend and current schema.
create function nargis_private.v5_publication_guard() returns trigger
language plpgsql set search_path to '' as $$
declare uid uuid:=auth.uid();
begin
 -- Trusted maintenance and moderation continue to use existing controls.
 if uid is null then return new; end if;
 if tg_op='UPDATE' and exists(select 1 from public.admin_members where user_id=uid) then return new; end if;
 if new.status not in ('pending','approved') then
   raise exception 'owner cannot set moderation state' using errcode='42501';
 end if;
 if tg_op='INSERT' then
   if tg_table_name='businesses' then new.status:='pending';
   else new.status:='approved'; end if;
   return new;
 end if;
 if old.status='suspended' then raise exception 'moderation suspension' using errcode='42501'; end if;
 if tg_table_name='businesses' then
   if new.owner_id is distinct from old.owner_id then raise exception 'owner cannot change' using errcode='42501'; end if;
   -- Routine edits retain approval; significant identity changes require review.
   if old.status='approved' and new.name is not distinct from old.name
     and new.category_id is not distinct from old.category_id
     and new.subcategory_id is not distinct from old.subcategory_id
     and new.area_id is not distinct from old.area_id then new.status:='approved';
   else new.status:='pending'; end if;
 elsif tg_table_name in ('catalog_items','offers') then
   if new.business_id is distinct from old.business_id then raise exception 'parent cannot change' using errcode='42501'; end if;
   new.status:=case when old.status='approved' then 'approved' else 'pending' end;
 elsif tg_table_name='request_replies' then
   if new.business_id is distinct from old.business_id or new.post_id is distinct from old.post_id then
     raise exception 'reply parent cannot change' using errcode='42501';
   end if;
   new.status:=case when old.status='approved' then 'approved' else 'pending' end;
 elsif tg_table_name='community_posts' then
   if new.author_id is distinct from old.author_id then raise exception 'author cannot change' using errcode='42501'; end if;
   new.status:=case when old.status='approved' then 'approved' else 'pending' end;
 elsif tg_table_name='entity_photos' then
   if new.business_id is distinct from old.business_id or new.post_id is distinct from old.post_id then
     raise exception 'photo parent cannot change' using errcode='42501';
   end if;
   new.status:=case when old.status='approved' then 'approved' else 'pending' end;
 else raise exception 'unexpected publication table'; end if;
 return new;
end $$;
revoke all on function nargis_private.v5_publication_guard() from public,anon,authenticated;
-- Trigger name sorts after existing review-reason and revision guards.
-- The existing daily quotas, suspension checks, expiry triggers and contact checks remain.
do $$declare tbl text;
begin
 foreach tbl in array array['businesses','catalog_items','offers','community_posts','entity_photos','request_replies'] loop
  execute format('create trigger nargis_v5_publication_guard before insert or update on public.%I for each row execute function nargis_private.v5_publication_guard()',tbl);
 end loop;
end $$;

-- Keep existing USING predicates: only the WITH CHECK status is expanded.
alter policy nargis_deep_update_auth on public.businesses with check (
 (exists(select 1 from public.admin_members where user_id=(select auth.uid()))
  or (owner_id=(select auth.uid()) and status in ('pending','approved')))
 and exists(select 1 from public.categories c where c.id=businesses.category_id and c.business_enabled)
);
alter policy catalog_items_owner_insert on public.catalog_items with check (
 status='approved' and exists(select 1 from public.businesses b where b.id=catalog_items.business_id and b.owner_id=(select auth.uid()) and b.status='approved')
);
alter policy nargis_deep_update_auth on public.catalog_items with check (
 exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
 or (status in ('pending','approved') and exists(select 1 from public.businesses b where b.id=catalog_items.business_id and b.owner_id=(select auth.uid()) and b.status='approved'))
);
alter policy offers_owner_insert on public.offers with check (
 status='approved' and exists(select 1 from public.businesses b where b.id=offers.business_id and b.owner_id=(select auth.uid()) and b.status='approved')
);
alter policy nargis_deep_update_auth on public.offers with check (
 exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
 or (status in ('pending','approved') and exists(select 1 from public.businesses b where b.id=offers.business_id and b.owner_id=(select auth.uid()) and b.status='approved'))
);
alter policy community_owner_insert on public.community_posts with check (
 author_id=(select auth.uid()) and status='approved' and not closed and expires_at>now()
);
alter policy nargis_deep_update_auth on public.community_posts with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (author_id=(select auth.uid()) and status in ('pending','approved') and not closed and expires_at>now())
);
-- Photos of a first-time business remain invisible publicly until their parent is approved;
-- existing photo SELECT policies already enforce approved, active parents.
alter policy photos_owner_insert on public.entity_photos with check (
 status='approved' and (
 exists(select 1 from public.businesses b where b.id=entity_photos.business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended')
 or exists(select 1 from public.community_posts p where p.id=entity_photos.post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed and p.expires_at>now())
 )
);
alter policy nargis_deep_update_auth on public.entity_photos with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status in ('pending','approved') and (
 exists(select 1 from public.businesses b where b.id=entity_photos.business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended')
 or exists(select 1 from public.community_posts p where p.id=entity_photos.post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed and p.expires_at>now())
 ))
);

-- Direct replies keep the existing participant-only SELECT policy, daily quota,
-- parent locks, ownership checks, and closed/expired request restrictions.
alter policy reply_merchant_insert on public.request_replies with check (
 status='approved'
 and exists(select 1 from public.businesses b where b.id=request_replies.business_id and b.owner_id=(select auth.uid()) and b.status='approved' and not b.paused)
 and exists(select 1 from public.community_posts p where p.id=request_replies.post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') and p.author_id<>(select auth.uid()))
);
alter policy nargis_deep_update_auth on public.request_replies with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status in ('approved','pending')
 and exists(select 1 from public.businesses b where b.id=request_replies.business_id and b.owner_id=(select auth.uid()) and b.status='approved' and not b.paused)
 and exists(select 1 from public.community_posts p where p.id=request_replies.post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') and p.author_id<>(select auth.uid())))
);
-- Old notification trigger only fires on status UPDATE. Notify the recipient on
-- a newly published reply, without sending duplicate self-notifications.
create function nargis_private.v5_notice_new_reply() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
 if new.status='approved' then
  insert into public.account_notices(recipient_id,entity_type,entity_id,new_status)
  select p.author_id,'reply_received',p.id,'approved'
  from public.community_posts p join public.businesses b on b.id=new.business_id
  where p.id=new.post_id and p.author_id<>b.owner_id and p.status='approved'
    and not p.closed and p.expires_at>now() and b.status='approved' and not b.paused;
 end if;
 return new;
end $$;
revoke all on function nargis_private.v5_notice_new_reply() from public,anon,authenticated;
create trigger nargis_v5_notice_new_reply after insert on public.request_replies
for each row execute function nargis_private.v5_notice_new_reply();
