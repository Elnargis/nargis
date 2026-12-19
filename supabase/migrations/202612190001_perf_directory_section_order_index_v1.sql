create index if not exists business_directory_sections_section_created_business_idx
  on public.business_directory_sections (section_id, created_at desc, business_id asc);
