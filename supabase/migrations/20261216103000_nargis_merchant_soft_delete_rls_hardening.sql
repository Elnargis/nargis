-- Fixed version (applied to staging 2026-12-16). Replaces the PR #30 file.
-- SECURITY DEFINER helper avoids RLS recursion (businesses -> business_directory_sections -> businesses).
BEGIN;

GRANT SELECT (social_links, deleted_at) ON public.businesses TO anon, authenticated;
GRANT INSERT (social_links), UPDATE (social_links) ON public.businesses TO authenticated;

CREATE OR REPLACE FUNCTION nargis_public_lookup.business_not_deleted(p uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS
$f$ SELECT EXISTS (SELECT 1 FROM public.businesses WHERE id = p AND deleted_at IS NULL) $f$;
REVOKE ALL ON FUNCTION nargis_public_lookup.business_not_deleted(uuid) FROM PUBLIC;
GRANT USAGE ON SCHEMA nargis_public_lookup TO anon, authenticated;
GRANT EXECUTE ON FUNCTION nargis_public_lookup.business_not_deleted(uuid) TO anon, authenticated;

DROP POLICY IF EXISTS nargis_merchant_deleted_read_anon_v1 ON public.businesses;
CREATE POLICY nargis_merchant_deleted_read_anon_v1 ON public.businesses
  AS RESTRICTIVE FOR SELECT TO anon USING (deleted_at IS NULL);

DROP POLICY IF EXISTS nargis_merchant_deleted_read_authenticated_v1 ON public.businesses;
CREATE POLICY nargis_merchant_deleted_read_authenticated_v1 ON public.businesses
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (deleted_at IS NULL OR owner_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS nargis_merchant_deleted_update_guard_v1 ON public.businesses;
CREATE POLICY nargis_merchant_deleted_update_guard_v1 ON public.businesses
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (deleted_at IS NULL
    OR EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id = (SELECT auth.uid())))
  WITH CHECK (deleted_at IS NULL
    OR EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id = (SELECT auth.uid())));

DO $guard$
DECLARE
  t text;
  anon_expr text := 'business_id IS NULL OR nargis_public_lookup.business_not_deleted(business_id)';
  auth_expr text;
BEGIN
  auth_expr := anon_expr || ' OR EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id = (SELECT auth.uid()))';
  FOR t IN
    SELECT DISTINCT cls.relname
    FROM pg_catalog.pg_constraint fk
    JOIN pg_catalog.pg_class cls ON cls.oid = fk.conrelid
    JOIN pg_catalog.pg_namespace ns ON ns.oid = cls.relnamespace
    JOIN pg_catalog.pg_attribute att ON att.attrelid = cls.oid AND att.attnum = ANY (fk.conkey)
    WHERE fk.contype = 'f' AND fk.confrelid = 'public.businesses'::regclass
      AND ns.nspname = 'public' AND cls.relrowsecurity
      AND att.attname = 'business_id' AND cls.relname <> 'reports'
  LOOP
    EXECUTE pg_catalog.format('DROP POLICY IF EXISTS nargis_business_not_deleted_anon_v1 ON public.%I', t);
    EXECUTE pg_catalog.format('CREATE POLICY nargis_business_not_deleted_anon_v1 ON public.%I AS RESTRICTIVE FOR ALL TO anon USING (%s) WITH CHECK (%s)', t, anon_expr, anon_expr);
    EXECUTE pg_catalog.format('DROP POLICY IF EXISTS nargis_business_not_deleted_auth_v1 ON public.%I', t);
    EXECUTE pg_catalog.format('CREATE POLICY nargis_business_not_deleted_auth_v1 ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (%s) WITH CHECK (%s)', t, auth_expr, auth_expr);
  END LOOP;
END
$guard$;

DROP POLICY IF EXISTS nargis_listing_photo_deleted_business_guard_anon_v1 ON public.listing_photos_v5;
CREATE POLICY nargis_listing_photo_deleted_business_guard_anon_v1 ON public.listing_photos_v5
  AS RESTRICTIVE FOR ALL TO anon
  USING (
    EXISTS (SELECT 1 FROM public.catalog_items c WHERE c.id = catalog_id AND nargis_public_lookup.business_not_deleted(c.business_id))
    OR EXISTS (SELECT 1 FROM public.offers o WHERE o.id = offer_id AND nargis_public_lookup.business_not_deleted(o.business_id))
  );

DROP POLICY IF EXISTS nargis_listing_photo_deleted_business_guard_auth_v1 ON public.listing_photos_v5;
CREATE POLICY nargis_listing_photo_deleted_business_guard_auth_v1 ON public.listing_photos_v5
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id = (SELECT auth.uid()))
    OR EXISTS (SELECT 1 FROM public.catalog_items c WHERE c.id = catalog_id AND nargis_public_lookup.business_not_deleted(c.business_id))
    OR EXISTS (SELECT 1 FROM public.offers o WHERE o.id = offer_id AND nargis_public_lookup.business_not_deleted(o.business_id))
  );

CREATE OR REPLACE VIEW nargis_public_lookup.visible_business_ids
WITH (security_barrier = true) AS
SELECT b.id AS business_id FROM public.businesses AS b
WHERE b.status = 'approved' AND b.admin_deleted_at IS NULL AND b.deleted_at IS NULL AND NOT b.paused
  AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until <= now()))
  AND EXISTS (SELECT 1 FROM public.business_directory_sections AS m
    JOIN public.app_sections AS s ON s.id = m.section_id
    WHERE m.business_id = b.id AND s.is_enabled);

CREATE OR REPLACE FUNCTION nargis_private.disable_deleted_business_campaigns_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  UPDATE public.ad_campaigns_v1 SET enabled = false WHERE business_id = NEW.id AND enabled;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS nargis_disable_deleted_business_campaigns_v1 ON public.businesses;
CREATE TRIGGER nargis_disable_deleted_business_campaigns_v1
  AFTER UPDATE OF deleted_at ON public.businesses FOR EACH ROW
  WHEN (OLD.deleted_at IS DISTINCT FROM NEW.deleted_at AND NEW.deleted_at IS NOT NULL)
  EXECUTE FUNCTION nargis_private.disable_deleted_business_campaigns_v1();

CREATE OR REPLACE FUNCTION nargis_private.guard_deleted_business_campaign_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $f$
BEGIN
  IF EXISTS (SELECT 1 FROM public.businesses b WHERE b.deleted_at IS NOT NULL AND (
       b.id = NEW.business_id
    OR (NEW.target_kind = 'business' AND b.id::text = NEW.target_value)
    OR (NEW.target_kind = 'product' AND b.id IN (SELECT i.business_id FROM public.catalog_items i WHERE i.id::text = NEW.target_value))
    OR (NEW.target_kind = 'offer' AND b.id IN (SELECT o.business_id FROM public.offers o WHERE o.id::text = NEW.target_value)))) THEN
    NEW.enabled := false;
  END IF;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS nargis_guard_deleted_business_campaign_v1 ON public.ad_campaigns_v1;
CREATE TRIGGER nargis_guard_deleted_business_campaign_v1
  BEFORE INSERT OR UPDATE OF enabled, business_id, target_kind, target_value ON public.ad_campaigns_v1
  FOR EACH ROW EXECUTE FUNCTION nargis_private.guard_deleted_business_campaign_v1();
REVOKE ALL ON FUNCTION nargis_private.disable_deleted_business_campaigns_v1(),
  nargis_private.guard_deleted_business_campaign_v1() FROM PUBLIC, anon, authenticated;

COMMIT;
