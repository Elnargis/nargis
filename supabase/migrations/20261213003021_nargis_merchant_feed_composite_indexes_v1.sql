-- Support the exact owner/merchant feed ordering used by the app.
-- Keep the existing single-column FK indexes until production query evidence
-- confirms they can be removed safely.
CREATE INDEX IF NOT EXISTS businesses_owner_feed_idx
  ON public.businesses (owner_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS catalog_items_business_feed_idx
  ON public.catalog_items (business_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS offers_business_feed_idx
  ON public.offers (business_id, created_at DESC, id DESC);
