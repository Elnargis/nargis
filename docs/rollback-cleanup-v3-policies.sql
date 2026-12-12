-- Restore original policies and remove consolidated policies. Execute as one transaction.
begin;
set local search_path=public,pg_catalog;
drop policy ad_campaigns_v1_read_authenticated_v3 on public.ad_campaigns_v1;
drop policy ad_campaigns_v1_admin_insert_v3 on public.ad_campaigns_v1;
drop policy ad_campaigns_v1_admin_update_v3 on public.ad_campaigns_v1;
drop policy ad_campaigns_v1_admin_delete_v3 on public.ad_campaigns_v1;
alter policy ad_campaign_public_v1 on public.ad_campaigns_v1 to anon,authenticated;
create policy ad_campaign_admin_v1 on public.ad_campaigns_v1 for ALL to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))) with check ((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid)))));
drop policy ad_creatives_v1_read_authenticated_v3 on public.ad_creatives_v1;
drop policy ad_creatives_v1_admin_insert_v3 on public.ad_creatives_v1;
drop policy ad_creatives_v1_admin_update_v3 on public.ad_creatives_v1;
drop policy ad_creatives_v1_admin_delete_v3 on public.ad_creatives_v1;
alter policy ad_creative_public_v1 on public.ad_creatives_v1 to anon,authenticated;
create policy ad_creative_admin_v1 on public.ad_creatives_v1 for ALL to authenticated using ((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid))))) with check ((EXISTS ( SELECT 1
   FROM admin_members a
  WHERE (a.user_id = ( SELECT auth.uid() AS uid)))));
drop policy listing_photos_v5_read_authenticated_v3 on public.listing_photos_v5;
alter policy listing_photo_public_v5 on public.listing_photos_v5 to anon,authenticated;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM admin_members
  WHERE (admin_members.user_id = ( SELECT auth.uid() AS uid)))) OR (EXISTS ( SELECT 1
   FROM (catalog_items c
     JOIN businesses b ON ((b.id = c.business_id)))
  WHERE ((c.id = listing_photos_v5.catalog_id) AND (b.owner_id = ( SELECT auth.uid() AS uid))))) OR (EXISTS ( SELECT 1
   FROM (offers o
     JOIN businesses b ON ((b.id = o.business_id)))
  WHERE ((o.id = listing_photos_v5.offer_id) AND (b.owner_id = ( SELECT auth.uid() AS uid)))))));
commit;
