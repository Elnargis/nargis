-- Original definitions only; drop replacements before restoring.
create policy "account_requests_admin_decide" on public."account_requests" for UPDATE to authenticated using (((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))))) with check (((status = ANY (ARRAY['accepted'::text, 'declined'::text])) AND (response IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))));
create policy "account_requests_cancel" on public."account_requests" for UPDATE to authenticated using (((requester_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text))) with check (((requester_id = ( SELECT auth.uid() AS uid)) AND (status = 'cancelled'::text) AND (response IS NULL)));
create policy "availability_owner_read" on public."business_availability" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_availability.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "availability_public" on public."business_availability" for SELECT to anon,authenticated using (((expires_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_availability.business_id) AND (b.status = 'approved'::text))))));
create policy "business_verifications_admin_read" on public."business_verifications" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "business_verifications_owner" on public."business_verifications" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_verifications.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "business_verifications_public" on public."business_verifications" for SELECT to anon,authenticated using (((status = 'approved'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = business_verifications.business_id) AND (b.status = 'approved'::text))))));
create policy "businesses_admin_read" on public."businesses" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "businesses_owner_read" on public."businesses" for SELECT to authenticated using ((owner_id = ( SELECT auth.uid() AS uid)));
create policy "businesses_public_read" on public."businesses" for SELECT to anon,authenticated using (((status = 'approved'::text) AND (NOT paused)));
create policy "businesses_admin_update" on public."businesses" for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) with check (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))) AND (EXISTS ( SELECT 1
   FROM categories c
  WHERE ((c.id = businesses.category_id) AND c.business_enabled)))));
create policy "businesses_owner_update" on public."businesses" for UPDATE to authenticated using (((owner_id = ( SELECT auth.uid() AS uid)) AND (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))) with check (((owner_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM categories c
  WHERE ((c.id = businesses.category_id) AND c.business_enabled)))));
create policy "catalog_items_admin_read" on public."catalog_items" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid)))));
create policy "catalog_items_owner_read" on public."catalog_items" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "catalog_public" on public."catalog_items" for SELECT to anon,authenticated using (((status = 'approved'::text) AND available AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.status = 'approved'::text))))));
create policy "catalog_items_admin_update" on public."catalog_items" for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))) with check ((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid)))));
create policy "catalog_items_owner_update" on public."catalog_items" for UPDATE to authenticated using (((status <> 'suspended'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text)))))) with check (((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = catalog_items.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text))))));
create policy "community_admin_read" on public."community_posts" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "community_owner_read" on public."community_posts" for SELECT to authenticated using ((author_id = ( SELECT auth.uid() AS uid)));
create policy "community_public" on public."community_posts" for SELECT to anon,authenticated using (((status = 'approved'::text) AND (NOT closed) AND (expires_at > now()) AND ((contact_phone IS NULL) OR contact_consent)));
create policy "community_admin_update" on public."community_posts" for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) with check ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "community_owner_update" on public."community_posts" for UPDATE to authenticated using (((author_id = ( SELECT auth.uid() AS uid)) AND (status <> 'suspended'::text) AND (NOT closed) AND (expires_at > now()))) with check (((author_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text) AND (NOT closed) AND (expires_at > now())));
create policy "photos_admin_read" on public."entity_photos" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "photos_owner_read" on public."entity_photos" for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = entity_photos.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))) OR (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = entity_photos.post_id) AND (p.author_id = ( SELECT auth.uid() AS uid)))))));
create policy "photos_public" on public."entity_photos" for SELECT to anon,authenticated using (((status = 'approved'::text) AND ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = entity_photos.business_id) AND (b.status = 'approved'::text) AND (NOT b.paused)))) OR (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = entity_photos.post_id) AND (p.status = 'approved'::text) AND (NOT p.closed) AND (p.expires_at > now()) AND ((p.contact_phone IS NULL) OR p.contact_consent)))))));
create policy "photos_admin_update" on public."entity_photos" for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) with check ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "photos_owner_update" on public."entity_photos" for UPDATE to authenticated using (((status <> 'suspended'::text) AND ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = entity_photos.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status <> 'suspended'::text)))) OR (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = entity_photos.post_id) AND (p.author_id = ( SELECT auth.uid() AS uid)) AND (p.status <> 'suspended'::text) AND (NOT p.closed) AND (p.expires_at > now()))))))) with check (((status = 'pending'::text) AND ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = entity_photos.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status <> 'suspended'::text)))) OR (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = entity_photos.post_id) AND (p.author_id = ( SELECT auth.uid() AS uid)) AND (p.status <> 'suspended'::text) AND (NOT p.closed) AND (p.expires_at > now())))))));
create policy "group_campaigns_admin_read" on public."group_campaigns" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "group_campaigns_owner" on public."group_campaigns" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = group_campaigns.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "group_campaigns_public" on public."group_campaigns" for SELECT to anon,authenticated using (((status = 'approved'::text) AND (ends_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = group_campaigns.business_id) AND (b.status = 'approved'::text))))));
create policy "group_campaigns_admin_update" on public."group_campaigns" for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) with check ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "group_resubmit_owner" on public."group_campaigns" for UPDATE to authenticated using (((status = ANY (ARRAY['pending'::text, 'rejected'::text])) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = group_campaigns.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text)))))) with check (((status = 'pending'::text) AND (ends_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = group_campaigns.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text))))));
create policy "loyalty_programs_admin_read" on public."loyalty_programs" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "loyalty_programs_owner" on public."loyalty_programs" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_programs.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "loyalty_programs_public" on public."loyalty_programs" for SELECT to anon,authenticated using (((status = 'approved'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_programs.business_id) AND (b.status = 'approved'::text))))));
create policy "loyalty_programs_admin_update" on public."loyalty_programs" for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) with check ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "loyalty_resubmit_owner" on public."loyalty_programs" for UPDATE to authenticated using (((status = ANY (ARRAY['pending'::text, 'rejected'::text])) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_programs.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text)))))) with check (((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = loyalty_programs.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text))))));
create policy "moderation_appeals_admin_decide" on public."moderation_appeals" for UPDATE to authenticated using (((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))))) with check (((status = ANY (ARRAY['accepted'::text, 'declined'::text])) AND (response IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))));
create policy "moderation_appeals_cancel" on public."moderation_appeals" for UPDATE to authenticated using (((requester_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text))) with check (((requester_id = ( SELECT auth.uid() AS uid)) AND (status = 'cancelled'::text) AND (response IS NULL)));
create policy "offers_admin_read" on public."offers" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid)))));
create policy "offers_owner_read" on public."offers" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "offers_public" on public."offers" for SELECT to anon,authenticated using (((status = 'approved'::text) AND (starts_at <= now()) AND (ends_at > now()) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.status = 'approved'::text))))));
create policy "offers_admin_update" on public."offers" for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))) with check ((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid)))));
create policy "offers_owner_update" on public."offers" for UPDATE to authenticated using (((status <> 'suspended'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text)))))) with check (((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = offers.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text))))));
create policy "reply_admin_read" on public."request_replies" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "reply_merchant_read" on public."request_replies" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = request_replies.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))));
create policy "reply_resident_read" on public."request_replies" for SELECT to authenticated using (((status = 'approved'::text) AND (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = request_replies.post_id) AND (p.author_id = ( SELECT auth.uid() AS uid)) AND (p.status = 'approved'::text)))) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = request_replies.business_id) AND (b.status = 'approved'::text))))));
create policy "reply_admin_update" on public."request_replies" for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid))))) with check ((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))));
create policy "reply_merchant_update" on public."request_replies" for UPDATE to authenticated using (((status <> 'suspended'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = request_replies.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text) AND (NOT b.paused)))))) with check (((status = 'pending'::text) AND (EXISTS ( SELECT 1
   FROM businesses b
  WHERE ((b.id = request_replies.business_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)) AND (b.status = 'approved'::text) AND (NOT b.paused)))) AND (EXISTS ( SELECT 1
   FROM community_posts p
  WHERE ((p.id = request_replies.post_id) AND (p.status = 'approved'::text) AND (NOT p.closed) AND (p.expires_at > now()) AND (p.kind = ANY (ARRAY['request'::text, 'urgent_service'::text])) AND (p.author_id <> ( SELECT auth.uid() AS uid)))))));