-- 20261209053336 nargis_deep_repair_v1_active_functions_indexes
CREATE OR REPLACE FUNCTION nargis_private.guard_reply_window()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin
 if tg_op='UPDATE' then
  if new.message is not distinct from old.message and new.price is not distinct from old.price and new.status not in ('pending','approved') then return new; end if;
 end if;
 perform 1 from public.community_posts p where p.id=new.post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') for share;
 if not found then raise exception 'request no longer active' using errcode='23514'; end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION nargis_private.notice_on_moderation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  select p.author_id into resident from public.community_posts p join public.businesses b on b.id=biz where p.id=post and p.status='approved' and not p.closed and p.expires_at>now() and b.status='approved' and not b.paused;
  if resident is not null and resident is distinct from recipient then insert into public.account_notices(recipient_id,entity_type,entity_id,new_status) values(resident,'reply_received',post,'approved'); end if;
 end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION nargis_private.submit_business_rating(p_business_id uuid, p_stars integer, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); letters text;
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then raise exception 'verified account required' using errcode='42501'; end if;
 if exists(select 1 from nargis_private.account_controls c where c.user_id=uid and c.suspended) then raise exception 'account actions suspended' using errcode='42501'; end if;
 if p_stars is null or p_stars not between 1 and 5 or p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then raise exception 'invalid rating' using errcode='22023'; end if;
 letters:=regexp_replace(lower(normalize(btrim(p_reason),NFKC)),'[^[:alpha:]]','','g');
 if letters='' or (char_length(letters)>=5 and letters=repeat(left(letters,1),char_length(letters))) then raise exception 'invalid rating reason' using errcode='22023'; end if;
 if not exists(select 1 from public.businesses b where b.id=p_business_id and b.status='approved' and not b.paused and b.owner_id<>uid) then raise exception 'rating not allowed' using errcode='42501'; end if;
 insert into nargis_private.business_ratings(business_id,reviewer_id,stars,reason) values(p_business_id,uid,p_stars,btrim(p_reason))
 on conflict(business_id,reviewer_id) do update set stars=excluded.stars,reason=excluded.reason,updated_at=now();
 return true;
end $function$
;

create index if not exists account_control_audit_actor_idx on nargis_private.account_control_audit(actor_id);
create index if not exists account_control_audit_user_created_idx on nargis_private.account_control_audit(user_id,created_at desc);
create index if not exists business_ratings_reviewer_idx on nargis_private.business_ratings(reviewer_id);
create index if not exists owner_invitation_claimed_by_idx on nargis_private.owner_invitation(claimed_by);
create index if not exists phone_recovery_issued_by_idx on nargis_private.phone_recovery_v1(issued_by);
create index if not exists businesses_category_subcategory_fk_idx on public.businesses(category_id,subcategory_id);

-- 20261209053415 nargis_deep_repair_pgtap_support
-- pgTAP extension omitted only in disposable plain PostgreSQL replay.

-- 20261209053507 nargis_deep_repair_retire_unused_phone_functions
-- Remove only retired, inaccessible functions; retain the historical table and the HTTP 410 edge compatibility endpoint.
drop function public.claim_phone_recovery_v1(text) restrict;
drop function public.finish_phone_recovery_v1(text,uuid) restrict;
drop function public.issue_phone_recovery_v1(text,boolean) restrict;
drop function nargis_private.claim_phone_recovery_v1(text) restrict;
drop function nargis_private.finish_phone_recovery_v1(text,uuid) restrict;
drop function nargis_private.issue_phone_recovery_v1(text,boolean) restrict;
drop function nargis_private.guard_phone_auth_v1() restrict;

-- 20261209053529 nargis_deep_repair_v1_merge_permissive_policies
drop policy "account_requests_admin_decide" on public."account_requests";
drop policy "account_requests_cancel" on public."account_requests";
create policy "nargis_deep_update_auth" on public."account_requests" for UPDATE to authenticated using ((((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))))) OR (((requester_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text)))) with check ((((status = ANY (ARRAY['accepted'::text, 'declined'::text])) AND (response IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))))) OR (((requester_id = ( SELECT auth.uid() AS uid)) AND (status = 'cancelled'::text) AND (response IS NULL))));
drop policy "availability_owner_read" on public."business_availability";
drop policy "availability_public" on public."business_availability";
create policy "nargis_deep_select_auth" on public."business_availability" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_availability.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))) OR (((expires_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_availability.business_id) AND (b.status = 'approved'::text)))))));
create policy "availability_public" on public."business_availability" for SELECT to anon using (((expires_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_availability.business_id) AND (b.status = 'approved'::text))))));
drop policy "business_verifications_admin_read" on public."business_verifications";
drop policy "business_verifications_owner" on public."business_verifications";
drop policy "business_verifications_public" on public."business_verifications";
create policy "nargis_deep_select_auth" on public."business_verifications" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_verifications.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))) OR (((status = 'approved'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_verifications.business_id) AND (b.status = 'approved'::text)))))));
create policy "business_verifications_public" on public."business_verifications" for SELECT to anon using (((status = 'approved'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_verifications.business_id) AND (b.status = 'approved'::text))))));
drop policy "businesses_admin_read" on public."businesses";
drop policy "businesses_owner_read" on public."businesses";
drop policy "businesses_public_read" on public."businesses";
create policy "nargis_deep_select_auth" on public."businesses" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR ((owner_id = ( SELECT auth.uid() AS uid))) OR (((status = 'approved'::text) AND (NOT paused))));
create policy "businesses_public_read" on public."businesses" for SELECT to anon using (((status = 'approved'::text) AND (NOT paused)));
drop policy "businesses_admin_update" on public."businesses";
drop policy "businesses_owner_update" on public."businesses";
create policy "nargis_deep_update_auth" on public."businesses" for UPDATE to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((owner_id = ( SELECT auth.uid() AS uid)) AND (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text]))))) with check ((((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))) AND (EXISTS ( SELECT 1
   FROM categories c
  WHERE ((c.id = businesses.category_id) AND c.business_enabled))))) OR (((owner_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM categories c
  WHERE ((c.id = businesses.category_id) AND c.business_enabled))))));
drop policy "catalog_items_admin_read" on public."catalog_items";
drop policy "catalog_items_owner_read" on public."catalog_items";
drop policy "catalog_public" on public."catalog_items";
create policy "nargis_deep_select_auth" on public."catalog_items" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))) OR ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))) OR (((status = 'approved'::text) AND available AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.status = 'approved'::text)))))));
create policy "catalog_public" on public."catalog_items" for SELECT to anon using (((status = 'approved'::text) AND available AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.status = 'approved'::text))))));
drop policy "catalog_items_admin_update" on public."catalog_items";
drop policy "catalog_items_owner_update" on public."catalog_items";
create policy "nargis_deep_update_auth" on public."catalog_items" for UPDATE to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))) OR (((status <> 'suspended'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text))))))) with check (((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))) OR (((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text)))))));
drop policy "community_admin_read" on public."community_posts";
drop policy "community_owner_read" on public."community_posts";
drop policy "community_public" on public."community_posts";
create policy "nargis_deep_select_auth" on public."community_posts" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR ((author_id = ( SELECT auth.uid() AS uid))) OR (((status = 'approved'::text) AND (NOT closed) AND (expires_at > now()) AND ((contact_phone IS NULL) OR contact_consent))));
create policy "community_public" on public."community_posts" for SELECT to anon using (((status = 'approved'::text) AND (NOT closed) AND (expires_at > now()) AND ((contact_phone IS NULL) OR contact_consent)));
drop policy "community_admin_update" on public."community_posts";
drop policy "community_owner_update" on public."community_posts";
create policy "nargis_deep_update_auth" on public."community_posts" for UPDATE to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((author_id = ( SELECT auth.uid() AS uid)) AND (status <> 'suspended'::text) AND (NOT closed) AND (expires_at > now())))) with check (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((author_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text) AND (NOT closed) AND (expires_at > now()))));
drop policy "photos_admin_read" on public."entity_photos";
drop policy "photos_owner_read" on public."entity_photos";
drop policy "photos_public" on public."entity_photos";
create policy "nargis_deep_select_auth" on public."entity_photos" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = entity_photos.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))) OR (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = entity_photos.post_id) AND (p.author_id = ( SELECT auth.uid() AS uid))))))) OR (((status = 'approved'::text) AND ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = entity_photos.business_id) AND (b.status = 'approved'::text) AND (NOT b.paused)))) OR (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = entity_photos.post_id) AND (p.status = 'approved'::text) AND (NOT p.closed) AND (p.expires_at > now()) AND ((p.contact_phone IS NULL) OR p.contact_consent))))))));
create policy "photos_public" on public."entity_photos" for SELECT to anon using (((status = 'approved'::text) AND ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = entity_photos.business_id) AND (b.status = 'approved'::text) AND (NOT b.paused)))) OR (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = entity_photos.post_id) AND (p.status = 'approved'::text) AND (NOT p.closed) AND (p.expires_at > now()) AND ((p.contact_phone IS NULL) OR p.contact_consent)))))));
drop policy "photos_admin_update" on public."entity_photos";
drop policy "photos_owner_update" on public."entity_photos";
create policy "nargis_deep_update_auth" on public."entity_photos" for UPDATE to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((status <> 'suspended'::text) AND ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = entity_photos.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status <> 'suspended'::text)))) OR (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = entity_photos.post_id) AND (p.author_id = ( SELECT auth.uid() AS uid)) AND (p.status <> 'suspended'::text) AND (NOT p.closed) AND (p.expires_at > now())))))))) with check (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((status = 'pending'::text) AND ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = entity_photos.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status <> 'suspended'::text)))) OR (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = entity_photos.post_id) AND (p.author_id = ( SELECT auth.uid() AS uid)) AND (p.status <> 'suspended'::text) AND (NOT p.closed) AND (p.expires_at > now()))))))));
drop policy "group_campaigns_admin_read" on public."group_campaigns";
drop policy "group_campaigns_owner" on public."group_campaigns";
drop policy "group_campaigns_public" on public."group_campaigns";
create policy "nargis_deep_select_auth" on public."group_campaigns" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = group_campaigns.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))) OR (((status = 'approved'::text) AND (ends_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = group_campaigns.business_id) AND (b.status = 'approved'::text)))))));
create policy "group_campaigns_public" on public."group_campaigns" for SELECT to anon using (((status = 'approved'::text) AND (ends_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = group_campaigns.business_id) AND (b.status = 'approved'::text))))));
drop policy "group_campaigns_admin_update" on public."group_campaigns";
drop policy "group_resubmit_owner" on public."group_campaigns";
create policy "nargis_deep_update_auth" on public."group_campaigns" for UPDATE to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((status = ANY (ARRAY['pending'::text, 'rejected'::text])) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = group_campaigns.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text))))))) with check (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((status = 'pending'::text) AND (ends_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = group_campaigns.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text)))))));
drop policy "loyalty_programs_admin_read" on public."loyalty_programs";
drop policy "loyalty_programs_owner" on public."loyalty_programs";
drop policy "loyalty_programs_public" on public."loyalty_programs";
create policy "nargis_deep_select_auth" on public."loyalty_programs" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_programs.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))) OR (((status = 'approved'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_programs.business_id) AND (b.status = 'approved'::text)))))));
create policy "loyalty_programs_public" on public."loyalty_programs" for SELECT to anon using (((status = 'approved'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_programs.business_id) AND (b.status = 'approved'::text))))));
drop policy "loyalty_programs_admin_update" on public."loyalty_programs";
drop policy "loyalty_resubmit_owner" on public."loyalty_programs";
create policy "nargis_deep_update_auth" on public."loyalty_programs" for UPDATE to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((status = ANY (ARRAY['pending'::text, 'rejected'::text])) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_programs.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text))))))) with check (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_programs.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text)))))));
drop policy "moderation_appeals_admin_decide" on public."moderation_appeals";
drop policy "moderation_appeals_cancel" on public."moderation_appeals";
create policy "nargis_deep_update_auth" on public."moderation_appeals" for UPDATE to authenticated using ((((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))))) OR (((requester_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text)))) with check ((((status = ANY (ARRAY['accepted'::text, 'declined'::text])) AND (response IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))))) OR (((requester_id = ( SELECT auth.uid() AS uid)) AND (status = 'cancelled'::text) AND (response IS NULL))));
drop policy "offers_admin_read" on public."offers";
drop policy "offers_owner_read" on public."offers";
drop policy "offers_public" on public."offers";
create policy "nargis_deep_select_auth" on public."offers" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))) OR ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))) OR (((status = 'approved'::text) AND (starts_at <= now()) AND (ends_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.status = 'approved'::text)))))));
create policy "offers_public" on public."offers" for SELECT to anon using (((status = 'approved'::text) AND (starts_at <= now()) AND (ends_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.status = 'approved'::text))))));
drop policy "offers_admin_update" on public."offers";
drop policy "offers_owner_update" on public."offers";
create policy "nargis_deep_update_auth" on public."offers" for UPDATE to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))) OR (((status <> 'suspended'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text))))))) with check (((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))) OR (((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text)))))));
drop policy "reply_admin_read" on public."request_replies";
drop policy "reply_merchant_read" on public."request_replies";
drop policy "reply_resident_read" on public."request_replies";
create policy "nargis_deep_select_auth" on public."request_replies" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = request_replies.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))) OR (((status = 'approved'::text) AND (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = request_replies.post_id) AND (p.author_id = ( SELECT auth.uid() AS uid)) AND (p.status = 'approved'::text)))) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = request_replies.business_id) AND (b.status = 'approved'::text)))))));
drop policy "reply_admin_update" on public."request_replies";
drop policy "reply_merchant_update" on public."request_replies";
create policy "nargis_deep_update_auth" on public."request_replies" for UPDATE to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((status <> 'suspended'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = request_replies.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text) AND (NOT b.paused))))))) with check (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) OR (((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = request_replies.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text) AND (NOT b.paused)))) AND (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = request_replies.post_id) AND (p.status = 'approved'::text) AND (NOT p.closed) AND (p.expires_at > now()) AND (p.kind = ANY (ARRAY['request'::text, 'urgent_service'::text])) AND (p.author_id <> ( SELECT auth.uid() AS uid))))))));

-- 20261209053638 nargis_deep_repair_v1_home_ads_policies
drop policy home_ads_admin on public.home_ad_slots;
drop policy home_ads_published on public.home_ad_slots;
create policy home_ads_published on public.home_ad_slots for select to anon using (enabled and starts_at<=now() and ends_at>now());
create policy home_ads_authenticated_read on public.home_ad_slots for select to authenticated using ((enabled and starts_at<=now() and ends_at>now()) or (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))));
create policy home_ads_admin_insert on public.home_ad_slots for insert to authenticated with check (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create policy home_ads_admin_update on public.home_ad_slots for update to authenticated using (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create policy home_ads_admin_delete on public.home_ad_slots for delete to authenticated using (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));

-- 20261209054231 nargis_deep_repair_v2_reply_and_rating_locking
CREATE OR REPLACE FUNCTION nargis_private.guard_reply_window()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin
 if tg_op='UPDATE' then
  if new.message is not distinct from old.message and new.price is not distinct from old.price and new.status not in ('pending','approved') then return new; end if;
 end if;
 perform 1 from public.community_posts p where p.id=new.post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') for share;
 if not found then raise exception 'request no longer active' using errcode='23514'; end if;
 perform 1 from public.businesses b where b.id=new.business_id and b.status='approved' and not b.paused for share;
 if not found then raise exception 'business no longer active' using errcode='23514'; end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION nargis_private.submit_business_rating(p_business_id uuid, p_stars integer, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); letters text;
begin
 perform 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null for share;
 if not found then raise exception 'verified account required' using errcode='42501'; end if;
 if exists(select 1 from nargis_private.account_controls c where c.user_id=uid and c.suspended) then raise exception 'account actions suspended' using errcode='42501'; end if;
 if p_stars is null or p_stars not between 1 and 5 or p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then raise exception 'invalid rating' using errcode='22023'; end if;
 letters:=regexp_replace(lower(normalize(btrim(p_reason),NFKC)),'[^[:alpha:]]','','g');
 if letters='' or (char_length(letters)>=5 and letters=repeat(left(letters,1),char_length(letters))) then raise exception 'invalid rating reason' using errcode='22023'; end if;
 perform 1 from public.businesses b where b.id=p_business_id and b.status='approved' and not b.paused and b.owner_id<>uid for share;
 if not found then raise exception 'rating not allowed' using errcode='42501'; end if;
 insert into nargis_private.business_ratings(business_id,reviewer_id,stars,reason) values(p_business_id,uid,p_stars,btrim(p_reason))
 on conflict(business_id,reviewer_id) do update set stars=excluded.stars,reason=excluded.reason,updated_at=now();
 return true;
end $function$
;

-- 20261209064510 nargis_profile_name_quality_v2
create or replace function nargis_private.valid_profile_name_v2(p_name text)
returns boolean language plpgsql immutable set search_path to ''
as $fn$
declare s text:=lower(normalize(btrim(coalesce(p_name,'')),NFKC)); w text; n integer; dominant integer;
begin
 s:=regexp_replace(s,'[ً-ٰٟ]','','g');
 if char_length(s) not between 2 and 60 or s !~ $re$^[[:alpha:]][[:alpha:] .'-]*$$re$ then return false; end if;
 for w in select x from regexp_split_to_table(s,$re$[ .'-]+$re$) x where x<>'' loop
   n:=char_length(w);
   if n not between 2 and 24 or w ~ $re$([[:alpha:]])\1{2,}$re$ or w ~ $re$([[:alpha:]]{2,4})\1{2,}$re$ then return false; end if;
   if n>=8 then
     select max(c) into dominant from (select count(*) c from regexp_split_to_table(w,'') ch group by ch) q;
     if dominant*2>n then return false; end if;
   end if;
 end loop;
 return true;
end
$fn$;
revoke all on function nargis_private.valid_profile_name_v2(text) from public,anon;
grant execute on function nargis_private.valid_profile_name_v2(text) to authenticated,service_role;
alter table public.profiles add constraint profiles_name_quality_v2 check (nargis_private.valid_profile_name_v2(display_name)) not valid;
