-- Public product/offer policies must not read the full businesses table as anon.
-- This private lookup exposes only IDs of businesses that are currently publicly visible.
CREATE SCHEMA IF NOT EXISTS nargis_public_lookup AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA nargis_public_lookup FROM PUBLIC;
GRANT USAGE ON SCHEMA nargis_public_lookup TO anon;

CREATE OR REPLACE VIEW nargis_public_lookup.visible_business_ids
WITH (security_barrier = true)
AS
SELECT b.id AS business_id
FROM public.businesses AS b
WHERE b.status = 'approved'
  AND b.admin_deleted_at IS NULL
  AND NOT b.paused
  AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until <= now()))
  AND EXISTS (
    SELECT 1
    FROM public.business_directory_sections AS m
    JOIN public.app_sections AS s ON s.id = m.section_id
    WHERE m.business_id = b.id AND s.is_enabled
  );

REVOKE ALL ON nargis_public_lookup.visible_business_ids FROM PUBLIC;
GRANT SELECT ON nargis_public_lookup.visible_business_ids TO anon;

DROP POLICY IF EXISTS catalog_items_anon_read ON public.catalog_items;
CREATE POLICY catalog_items_anon_read ON public.catalog_items
FOR SELECT TO anon
USING (
  status = 'approved'
  AND available
  AND EXISTS (
    SELECT 1
    FROM nargis_public_lookup.visible_business_ids AS v
    WHERE v.business_id = catalog_items.business_id
  )
);

DROP POLICY IF EXISTS offers_anon_read ON public.offers;
CREATE POLICY offers_anon_read ON public.offers
FOR SELECT TO anon
USING (
  status = 'approved'
  AND starts_at <= now()
  AND ends_at > now()
  AND EXISTS (SELECT 1 FROM public.app_sections AS s WHERE s.id = 'offers' AND s.is_enabled)
  AND EXISTS (
    SELECT 1
    FROM nargis_public_lookup.visible_business_ids AS v
    WHERE v.business_id = offers.business_id
  )
);
