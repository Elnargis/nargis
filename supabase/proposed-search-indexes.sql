-- PROPOSED, NOT APPLIED. Review on STAGING first, then move into supabase/migrations/ with a timestamp name.
-- Purpose: the app's search uses ILIKE '%word%' (n03.js smartSearchV51). Without trigram indexes every
-- search scans whole tables. These GIN indexes let Postgres use them for '%word%' on words of 3+ letters.
-- Verify with: EXPLAIN (ANALYZE, BUFFERS) select id from public.businesses where name ilike '%قهوة%';
-- Check first: select name, installed_version from pg_available_extensions where name='pg_trgm';
create extension if not exists pg_trgm with schema extensions;

create index if not exists businesses_name_trgm_idx        on public.businesses       using gin (name        extensions.gin_trgm_ops);
create index if not exists businesses_description_trgm_idx on public.businesses       using gin (description extensions.gin_trgm_ops);
create index if not exists catalog_items_name_trgm_idx     on public.catalog_items    using gin (name        extensions.gin_trgm_ops);
create index if not exists catalog_items_desc_trgm_idx     on public.catalog_items    using gin (description extensions.gin_trgm_ops);
create index if not exists offers_title_trgm_idx           on public.offers           using gin (title       extensions.gin_trgm_ops);
create index if not exists offers_description_trgm_idx     on public.offers           using gin (description extensions.gin_trgm_ops);
create index if not exists community_posts_title_trgm_idx  on public.community_posts  using gin (title       extensions.gin_trgm_ops);
create index if not exists community_posts_desc_trgm_idx   on public.community_posts  using gin (description extensions.gin_trgm_ops);
