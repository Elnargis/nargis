-- Cover foreign keys without dropping any index or changing rows.
create index if not exists ad_event_rate_v2_campaign_id_fk_v2_idx on nargis_ads_private.ad_event_rate_v2 (campaign_id);
create index if not exists ad_event_rate_v2_placement_id_fk_v2_idx on nargis_ads_private.ad_event_rate_v2 (placement_id);
create index if not exists event_receipts_v1_campaign_id_fk_v2_idx on nargis_ads_private.event_receipts_v1 (campaign_id);
create index if not exists event_receipts_v1_placement_id_fk_v2_idx on nargis_ads_private.event_receipts_v1 (placement_id);
create index if not exists notice_images_v2_owner_id_fk_v2_idx on nargis_growth_private.notice_images_v2 (owner_id);
create index if not exists push_jobs_v1_notice_id_fk_v2_idx on nargis_growth_private.push_jobs_v1 (notice_id);
create index if not exists admin_access_requests_v5_decided_by_fk_v2_idx on nargis_private.admin_access_requests_v5 (decided_by);
create index if not exists ad_daily_stats_v1_placement_id_fk_v2_idx on public.ad_daily_stats_v1 (placement_id);
create index if not exists ad_requests_v1_business_id_fk_v2_idx on public.ad_requests_v1 (business_id);
create index if not exists ad_requests_v1_package_id_fk_v2_idx on public.ad_requests_v1 (package_id);
create index if not exists smart_broadcasts_v1_category_id_fk_v2_idx on public.smart_broadcasts_v1 (category_id);
create index if not exists smart_broadcasts_v1_created_by_fk_v2_idx on public.smart_broadcasts_v1 (created_by);
create index if not exists smart_notice_inbox_v1_category_id_fk_v2_idx on public.smart_notice_inbox_v1 (category_id);
