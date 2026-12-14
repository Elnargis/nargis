-- Staging backup for the approved removal of the property section.
-- This preserves every property-specific row before the destructive migration.
begin;
create schema if not exists nargis_archive;
revoke all on schema nargis_archive from public, anon, authenticated;

create table nargis_archive.property_categories_20261214 as select * from public.categories where id='property';
create table nargis_archive.property_app_sections_20261214 as select * from public.app_sections where id='property';
create table nargis_archive.property_subcategories_20261214 as select * from public.business_subcategories where category_id='property';
create table nargis_archive.property_business_directory_20261214 as select * from public.business_directory_sections where section_id='property';
create table nargis_archive.property_specialty_directory_20261214 as select * from public.business_subcategory_directory_sections where section_id='property';
create table nargis_archive.property_section_audit_20261214 as select * from public.app_section_audit where section_id='property';
create table nargis_archive.property_businesses_20261214 as select * from public.businesses where category_id='property';
create table nargis_archive.property_offers_20261214 as select o.* from public.offers o join public.businesses b on b.id=o.business_id where b.category_id='property';
create table nargis_archive.property_catalog_items_20261214 as select i.* from public.catalog_items i join public.businesses b on b.id=i.business_id where b.category_id='property';
create table nargis_archive.property_ad_campaigns_20261214 as select a.* from public.ad_campaigns_v1 a join public.businesses b on b.id=a.business_id where b.category_id='property';
create table nargis_archive.property_ad_requests_20261214 as select a.* from public.ad_requests_v1 a join public.businesses b on b.id=a.business_id where b.category_id='property';
create table nargis_archive.property_smart_broadcasts_20261214 as select * from public.smart_broadcasts_v1 where category_id='property';
create table nargis_archive.property_smart_notices_20261214 as select * from public.smart_notice_inbox_v1 where category_id='property';

create table nargis_archive.property_snapshot_meta_20261214 as
select now() as captured_at,
 (select count(*) from nargis_archive.property_categories_20261214) as categories,
 (select count(*) from nargis_archive.property_app_sections_20261214) as app_sections,
 (select count(*) from nargis_archive.property_subcategories_20261214) as specialties,
 (select count(*) from nargis_archive.property_businesses_20261214) as businesses,
 (select count(*) from nargis_archive.property_offers_20261214) as offers,
 (select count(*) from nargis_archive.property_catalog_items_20261214) as catalog_items,
 (select count(*) from nargis_archive.property_ad_campaigns_20261214) as ad_campaigns,
 (select count(*) from nargis_archive.property_ad_requests_20261214) as ad_requests,
 (select count(*) from nargis_archive.property_smart_broadcasts_20261214) as smart_broadcasts,
 (select count(*) from nargis_archive.property_smart_notices_20261214) as smart_notices,
 (select count(*) from nargis_archive.property_business_directory_20261214) as directory_memberships,
 (select count(*) from nargis_archive.property_specialty_directory_20261214) as specialty_directory_links,
 (select count(*) from nargis_archive.property_section_audit_20261214) as audit_rows;

update public.areas set name='النرجس 1 · 645 عمارة' where id='n1';
update public.areas set name='النرجس 2 · 309 عمارة' where id='n2';
commit;
