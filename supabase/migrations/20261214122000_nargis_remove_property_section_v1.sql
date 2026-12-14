-- Remove the property section after its data was archived in nargis_archive.
begin;
do $$
begin
 if exists(select 1 from public.businesses where category_id='property')
 or exists(select 1 from public.smart_broadcasts_v1 where category_id='property')
 or exists(select 1 from public.smart_notice_inbox_v1 where category_id='property')
 or exists(select 1 from public.business_directory_sections where section_id='property')
 or exists(select 1 from public.business_subcategory_directory_sections where section_id='property')
 or exists(select 1 from public.app_section_audit where section_id='property') then
   raise exception 'property section still has live references; refusing deletion';
 end if;
end $$;
delete from public.business_subcategory_directory_sections
 where subcategory_id in (select id from public.business_subcategories where category_id='property');
delete from public.business_subcategory_directory_sections where section_id='property';
delete from public.business_subcategories where category_id='property';
delete from public.app_sections where id='property';
delete from public.categories where id='property';
commit;
