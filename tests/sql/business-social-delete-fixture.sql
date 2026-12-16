\set ON_ERROR_STOP on
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END
$roles$;

DO $auth$
BEGIN
  IF pg_catalog.to_regprocedure('auth.uid()') IS NULL THEN
    RAISE EXCEPTION 'Supabase auth.uid() is required in the isolated Supabase Postgres image';
  END IF;
END
$auth$;

CREATE SCHEMA IF NOT EXISTS nargis_private;
CREATE SCHEMA IF NOT EXISTS nargis_public_lookup;

CREATE TABLE public.admin_members (
  user_id uuid PRIMARY KEY
);
ALTER TABLE public.admin_members ENABLE ROW LEVEL SECURITY;
GRANT SELECT (user_id) ON public.admin_members TO authenticated;
CREATE POLICY admin_self_read ON public.admin_members
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.businesses (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  paused boolean NOT NULL DEFAULT false,
  area_id text NOT NULL DEFAULT 'n1',
  category_id text NOT NULL DEFAULT 'shops',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  admin_deleted_at timestamptz,
  admin_paused boolean NOT NULL DEFAULT false,
  admin_paused_until timestamptz
);

INSERT INTO public.businesses (id, owner_id, name, status)
VALUES
  ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','متجر اختبار','approved'),
  ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','متجر آخر','approved');

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.businesses FROM PUBLIC, anon, authenticated;
GRANT SELECT (id,name,status,paused,area_id,category_id,created_at,admin_deleted_at,admin_paused,admin_paused_until) ON public.businesses TO anon;
GRANT SELECT ON public.businesses TO authenticated;
GRANT UPDATE(name) ON public.businesses TO authenticated;
CREATE POLICY businesses_anon_read ON public.businesses
  FOR SELECT TO anon
  USING (status='approved' AND admin_deleted_at IS NULL AND NOT paused
    AND (NOT admin_paused OR (admin_paused_until IS NOT NULL AND admin_paused_until<=now())));
CREATE POLICY businesses_authenticated_read ON public.businesses
  FOR SELECT TO authenticated
  USING (
    (status='approved' AND admin_deleted_at IS NULL AND NOT paused
      AND (NOT admin_paused OR (admin_paused_until IS NOT NULL AND admin_paused_until<=now())))
    OR owner_id=(SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id=(SELECT auth.uid()))
  );
CREATE POLICY businesses_owner_update ON public.businesses
  FOR UPDATE TO authenticated
  USING (owner_id=(SELECT auth.uid()))
  WITH CHECK (owner_id=(SELECT auth.uid()));

CREATE TABLE public.app_sections (
  id text PRIMARY KEY,
  is_enabled boolean NOT NULL DEFAULT true
);
INSERT INTO public.app_sections(id,is_enabled) VALUES ('shops',true);
CREATE TABLE public.business_directory_sections (
  business_id uuid NOT NULL REFERENCES public.businesses(id),
  section_id text NOT NULL REFERENCES public.app_sections(id),
  PRIMARY KEY(business_id,section_id)
);
INSERT INTO public.business_directory_sections(business_id,section_id)
VALUES
  ('11111111-1111-4111-8111-111111111111','shops'),
  ('22222222-2222-4222-8222-222222222222','shops');
ALTER TABLE public.business_directory_sections ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.business_directory_sections TO anon, authenticated;
CREATE POLICY business_directory_sections_anon_read ON public.business_directory_sections
  FOR SELECT TO anon USING (EXISTS (SELECT 1 FROM public.app_sections s WHERE s.id=section_id AND s.is_enabled));
CREATE POLICY business_directory_sections_authenticated_read ON public.business_directory_sections
  FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.app_sections s WHERE s.id=section_id AND s.is_enabled));

CREATE VIEW nargis_public_lookup.visible_business_ids
WITH (security_barrier = true)
AS
SELECT b.id AS business_id
FROM public.businesses b
WHERE b.status='approved'
  AND b.admin_deleted_at IS NULL
  AND NOT b.paused
  AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until<=now()))
  AND EXISTS (
    SELECT 1 FROM public.business_directory_sections m
    JOIN public.app_sections s ON s.id=m.section_id
    WHERE m.business_id=b.id AND s.is_enabled
  );
GRANT SELECT ON nargis_public_lookup.visible_business_ids TO anon;

CREATE TABLE public.catalog_items (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES public.businesses(id),
  status text NOT NULL DEFAULT 'approved',
  available boolean NOT NULL DEFAULT true
);
INSERT INTO public.catalog_items(id,business_id)
VALUES
  ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111'),
  ('44444444-4444-4444-8444-444444444444','22222222-2222-4222-8222-222222222222');
ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.catalog_items TO anon, authenticated;
GRANT INSERT(id,business_id,status,available) ON public.catalog_items TO authenticated;
CREATE POLICY catalog_items_anon_read ON public.catalog_items
  FOR SELECT TO anon
  USING (status='approved' AND available AND EXISTS (
    SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.status='approved'
  ));
CREATE POLICY catalog_items_authenticated_read ON public.catalog_items
  FOR SELECT TO authenticated
  USING (
    (status='approved' AND available AND EXISTS (
      SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.status='approved'
    ))
    OR EXISTS (SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.owner_id=(SELECT auth.uid()))
  );
CREATE POLICY catalog_items_owner_insert ON public.catalog_items
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id=business_id AND b.owner_id=(SELECT auth.uid()) AND b.status='approved'
  ));

CREATE TABLE public.offers (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES public.businesses(id),
  status text NOT NULL DEFAULT 'pending'
);
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.offers TO anon, authenticated;
CREATE POLICY offers_anon_read ON public.offers
  FOR SELECT TO anon
  USING (status='approved' AND EXISTS (
    SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.status='approved'
  ));
CREATE POLICY offers_authenticated_read ON public.offers
  FOR SELECT TO authenticated
  USING (
    (status='approved' AND EXISTS (
      SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.status='approved'
    ))
    OR EXISTS (SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.owner_id=(SELECT auth.uid()))
  );

CREATE TABLE public.ad_campaigns_v1 (
  id uuid PRIMARY KEY,
  business_id uuid REFERENCES public.businesses(id),
  target_kind text NOT NULL DEFAULT 'external',
  target_value text NOT NULL DEFAULT 'https://example.test',
  enabled boolean NOT NULL DEFAULT true
);
INSERT INTO public.ad_campaigns_v1(id,business_id,target_kind,target_value,enabled)
VALUES
  ('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111','business','11111111-1111-4111-8111-111111111111',true),
  ('66666666-6666-4666-8666-666666666666','22222222-2222-4222-8222-222222222222','business','22222222-2222-4222-8222-222222222222',true),
  ('77777777-7777-4777-8777-777777777777',NULL,'external','https://example.test',true);
ALTER TABLE public.ad_campaigns_v1 ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.ad_campaigns_v1 TO anon, authenticated;
CREATE POLICY ad_campaign_public_v1 ON public.ad_campaigns_v1
  FOR SELECT TO anon, authenticated
  USING (enabled AND (business_id IS NULL OR EXISTS (
    SELECT 1 FROM public.businesses b WHERE b.id=business_id AND b.status='approved'
  )));
