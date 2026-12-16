-- Close the database-side paths that remain after merchant soft deletion.
-- The first migration adds deleted_at and the owner-only RPCs. This migration
-- applies the deletion state to public reads, related business records and ads.
BEGIN;

-- The resident and merchant clients share a projection that includes these
-- fields. Social links are public; deleted_at is needed by the shared client
-- projection and its is-null filter. Merchants may edit social links only.
GRANT SELECT (social_links, deleted_at) ON public.businesses TO anon, authenticated;
GRANT INSERT (social_links) ON public.businesses TO authenticated;
GRANT UPDATE (social_links) ON public.businesses TO authenticated;

-- Keep a deleted business visible only to its owner and administrators so the
-- owner can find it in the dashboard and restore it.
DROP POLICY IF EXISTS nargis_merchant_deleted_read_anon_v1 ON public.businesses;
CREATE POLICY nargis_merchant_deleted_read_anon_v1
  ON public.businesses AS RESTRICTIVE FOR SELECT TO anon
  USING (deleted_at IS NULL);

DROP POLICY IF EXISTS nargis_merchant_deleted_read_authenticated_v1 ON public.businesses;
CREATE POLICY nargis_merchant_deleted_read_authenticated_v1
  ON public.businesses AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    OR owner_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.admin_members a
      WHERE a.user_id = (SELECT auth.uid())
    )
  );

-- A deleted business is an archived record, not an editable one. Restoration
-- is performed only through the owner-checked SECURITY DEFINER RPC.
DROP POLICY IF EXISTS nargis_merchant_deleted_update_guard_v1 ON public.businesses;
CREATE POLICY nargis_merchant_deleted_update_guard_v1
  ON public.businesses AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    deleted_at IS NULL
    OR EXISTS (
      SELECT 1 FROM public.admin_members a
      WHERE a.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    deleted_at IS NULL
    OR EXISTS (
      SELECT 1 FROM public.admin_members a
      WHERE a.user_id = (SELECT auth.uid())
    )
  );

-- Every RLS-protected public table with a real FK to businesses receives the
-- same restrictive guard. This prevents stale permissive policies from
-- exposing or mutating catalog, offers, availability, photos, replies,
-- verification, loyalty, group, favorites, campaign and directory rows.
-- Reports are deliberately excluded so a resident can still inspect their
-- own submitted report after the reported business is removed.
DO $guard$
DECLARE
  target record;
  qualified_table text;
  anon_policy text := 'nargis_business_not_deleted_anon_v1';
  auth_policy text := 'nargis_business_not_deleted_auth_v1';
BEGIN
  FOR target IN
    SELECT DISTINCT ns.nspname, cls.relname
    FROM pg_catalog.pg_constraint fk
    JOIN pg_catalog.pg_class cls ON cls.oid = fk.conrelid
    JOIN pg_catalog.pg_namespace ns ON ns.oid = cls.relnamespace
    JOIN pg_catalog.pg_attribute att
      ON att.attrelid = cls.oid
     AND att.attnum = ANY (fk.conkey)
    WHERE fk.contype = 'f'
      AND fk.confrelid = 'public.businesses'::regclass
      AND ns.nspname = 'public'
      AND cls.relrowsecurity
      AND att.attname = 'business_id'
      AND cls.relname <> 'reports'
  LOOP
    qualified_table := pg_catalog.format('%I.%I', target.nspname, target.relname);

    EXECUTE pg_catalog.format(
      'DROP POLICY IF EXISTS %I ON %s',
      anon_policy,
      qualified_table
    );
    EXECUTE pg_catalog.format(
      'CREATE POLICY %I ON %s AS RESTRICTIVE FOR ALL TO anon
       USING (
         business_id IS NULL
         OR EXISTS (
           SELECT 1 FROM public.businesses b
           WHERE b.id = business_id AND b.deleted_at IS NULL
         )
       )
       WITH CHECK (
         business_id IS NULL
         OR EXISTS (
           SELECT 1 FROM public.businesses b
           WHERE b.id = business_id AND b.deleted_at IS NULL
         )
       )',
      anon_policy,
      qualified_table
    );

    EXECUTE pg_catalog.format(
      'DROP POLICY IF EXISTS %I ON %s',
      auth_policy,
      qualified_table
    );
    EXECUTE pg_catalog.format(
      'CREATE POLICY %I ON %s AS RESTRICTIVE FOR ALL TO authenticated
       USING (
         business_id IS NULL
         OR EXISTS (
           SELECT 1 FROM public.businesses b
           WHERE b.id = business_id AND b.deleted_at IS NULL
         )
         OR EXISTS (
           SELECT 1 FROM public.admin_members a
           WHERE a.user_id = (SELECT auth.uid())
         )
       )
       WITH CHECK (
         business_id IS NULL
         OR EXISTS (
           SELECT 1 FROM public.businesses b
           WHERE b.id = business_id AND b.deleted_at IS NULL
         )
         OR EXISTS (
           SELECT 1 FROM public.admin_members a
           WHERE a.user_id = (SELECT auth.uid())
         )
       )',
      auth_policy,
      qualified_table
    );
  END LOOP;
END
$guard$;

-- listing_photos_v5 links to catalog_items/offers rather than directly to
-- businesses, so it is not covered by the FK-based business_id policy loop.
-- Keep archived photos visible only to their owner/admin for recovery, while
-- denying writes by the owner until the parent business is restored.
DO $photo_guard$
BEGIN
  IF pg_catalog.to_regclass('public.listing_photos_v5') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS nargis_listing_photo_deleted_business_guard_v1 ON public.listing_photos_v5';
    EXECUTE $policy$
      CREATE POLICY nargis_listing_photo_deleted_business_guard_v1
      ON public.listing_photos_v5 AS RESTRICTIVE FOR ALL TO anon, authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.catalog_items c
          JOIN public.businesses b ON b.id = c.business_id
          WHERE c.id = listing_photos_v5.catalog_id
            AND (
              b.deleted_at IS NULL
              OR b.owner_id = (SELECT auth.uid())
              OR EXISTS (
                SELECT 1 FROM public.admin_members a
                WHERE a.user_id = (SELECT auth.uid())
              )
            )
        )
        OR EXISTS (
          SELECT 1
          FROM public.offers o
          JOIN public.businesses b ON b.id = o.business_id
          WHERE o.id = listing_photos_v5.offer_id
            AND (
              b.deleted_at IS NULL
              OR b.owner_id = (SELECT auth.uid())
              OR EXISTS (
                SELECT 1 FROM public.admin_members a
                WHERE a.user_id = (SELECT auth.uid())
              )
            )
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1
          FROM public.catalog_items c
          JOIN public.businesses b ON b.id = c.business_id
          WHERE c.id = listing_photos_v5.catalog_id
            AND (
              b.deleted_at IS NULL
              OR EXISTS (
                SELECT 1 FROM public.admin_members a
                WHERE a.user_id = (SELECT auth.uid())
              )
            )
        )
        OR EXISTS (
          SELECT 1
          FROM public.offers o
          JOIN public.businesses b ON b.id = o.business_id
          WHERE o.id = listing_photos_v5.offer_id
            AND (
              b.deleted_at IS NULL
              OR EXISTS (
                SELECT 1 FROM public.admin_members a
                WHERE a.user_id = (SELECT auth.uid())
              )
            )
        )
      )
    $policy$;
  END IF;
END
$photo_guard$;

-- Keep the narrow anonymous lookup view aligned with the new lifecycle state.
CREATE OR REPLACE VIEW nargis_public_lookup.visible_business_ids
WITH (security_barrier = true)
AS
SELECT b.id AS business_id
FROM public.businesses AS b
WHERE b.status = 'approved'
  AND b.admin_deleted_at IS NULL
  AND b.deleted_at IS NULL
  AND NOT b.paused
  AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until <= now()))
  AND EXISTS (
    SELECT 1
    FROM public.business_directory_sections AS m
    JOIN public.app_sections AS s ON s.id = m.section_id
    WHERE m.business_id = b.id AND s.is_enabled
  );

-- Stop previously approved campaigns immediately when their owning business
-- is removed. Restore does not silently reactivate paid/approved advertising.
CREATE OR REPLACE FUNCTION nargis_private.disable_deleted_business_campaigns_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    UPDATE public.ad_campaigns_v1
    SET enabled = false
    WHERE business_id = NEW.id
      AND enabled IS TRUE;
  END IF;

  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION nargis_private.disable_deleted_business_campaigns_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION nargis_private.disable_deleted_business_campaigns_v1() FROM anon;
REVOKE ALL ON FUNCTION nargis_private.disable_deleted_business_campaigns_v1() FROM authenticated;

DROP TRIGGER IF EXISTS nargis_disable_deleted_business_campaigns_v1 ON public.businesses;
CREATE TRIGGER nargis_disable_deleted_business_campaigns_v1
  AFTER UPDATE OF deleted_at ON public.businesses
  FOR EACH ROW
  WHEN (OLD.deleted_at IS DISTINCT FROM NEW.deleted_at AND NEW.deleted_at IS NOT NULL)
  EXECUTE FUNCTION nargis_private.disable_deleted_business_campaigns_v1();

-- Prevent an admin save or any later campaign edit from reactivating an
-- ad whose destination or advertiser belongs to a merchant-deleted business.
CREATE OR REPLACE FUNCTION nargis_private.guard_deleted_business_campaign_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.business_id IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM public.businesses b
       WHERE b.id = NEW.business_id AND b.deleted_at IS NOT NULL
     ) THEN
    NEW.enabled := false;
  END IF;

  IF NEW.target_kind = 'business'
     AND EXISTS (
       SELECT 1 FROM public.businesses b
       WHERE b.id = NEW.target_value::uuid AND b.deleted_at IS NOT NULL
     ) THEN
    NEW.enabled := false;
  ELSIF NEW.target_kind = 'product'
     AND EXISTS (
       SELECT 1
       FROM public.catalog_items i
       JOIN public.businesses b ON b.id = i.business_id
       WHERE i.id = NEW.target_value::uuid AND b.deleted_at IS NOT NULL
     ) THEN
    NEW.enabled := false;
  ELSIF NEW.target_kind = 'offer'
     AND EXISTS (
       SELECT 1
       FROM public.offers o
       JOIN public.businesses b ON b.id = o.business_id
       WHERE o.id = NEW.target_value::uuid AND b.deleted_at IS NOT NULL
     ) THEN
    NEW.enabled := false;
  END IF;

  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION nargis_private.guard_deleted_business_campaign_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION nargis_private.guard_deleted_business_campaign_v1() FROM anon;
REVOKE ALL ON FUNCTION nargis_private.guard_deleted_business_campaign_v1() FROM authenticated;

DROP TRIGGER IF EXISTS nargis_guard_deleted_business_campaign_v1 ON public.ad_campaigns_v1;
CREATE TRIGGER nargis_guard_deleted_business_campaign_v1
  BEFORE INSERT OR UPDATE OF enabled, business_id, target_kind, target_value
  ON public.ad_campaigns_v1
  FOR EACH ROW
  EXECUTE FUNCTION nargis_private.guard_deleted_business_campaign_v1();

-- Backfill any already-existing campaigns that reference a deleted
-- advertiser or destination. The trigger above keeps future writes disabled.
UPDATE public.ad_campaigns_v1 c
SET enabled = false
WHERE c.enabled IS TRUE
  AND (
    (c.business_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = c.business_id AND b.deleted_at IS NOT NULL
    ))
    OR (c.target_kind = 'business' AND EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = c.target_value::uuid AND b.deleted_at IS NOT NULL
    ))
    OR (c.target_kind = 'product' AND EXISTS (
      SELECT 1 FROM public.catalog_items i
      JOIN public.businesses b ON b.id = i.business_id
      WHERE i.id = c.target_value::uuid AND b.deleted_at IS NOT NULL
    ))
    OR (c.target_kind = 'offer' AND EXISTS (
      SELECT 1 FROM public.offers o
      JOIN public.businesses b ON b.id = o.business_id
      WHERE o.id = c.target_value::uuid AND b.deleted_at IS NOT NULL
    ))
  );

COMMENT ON POLICY nargis_merchant_deleted_read_anon_v1 ON public.businesses IS
  'Anonymous readers cannot see merchant-soft-deleted businesses.';
COMMENT ON POLICY nargis_merchant_deleted_update_guard_v1 ON public.businesses IS
  'Merchants cannot edit archived businesses; restore only through the owner-checked RPC.';

COMMIT;
