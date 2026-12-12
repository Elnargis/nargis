DROP POLICY IF EXISTS business_directory_sections_admin_read ON public.business_directory_sections;
DROP POLICY IF EXISTS business_directory_sections_public_read ON public.business_directory_sections;
CREATE POLICY business_directory_sections_read_v2 ON public.business_directory_sections FOR SELECT TO anon, authenticated USING (
 (EXISTS (SELECT 1 FROM public.app_sections s WHERE s.id=business_directory_sections.section_id AND s.is_enabled))
 OR ((SELECT auth.uid()) IS NOT NULL AND EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id=(SELECT auth.uid())))
);
DROP POLICY IF EXISTS businesses_public_read ON public.businesses;
DROP POLICY IF EXISTS nargis_deep_select_auth ON public.businesses;
CREATE POLICY businesses_read_v2 ON public.businesses FOR SELECT TO anon, authenticated USING (
 ((status='approved') AND admin_deleted_at IS NULL AND NOT paused AND (NOT admin_paused OR (admin_paused_until IS NOT NULL AND admin_paused_until<=now())) AND EXISTS (SELECT 1 FROM public.business_directory_sections m JOIN public.app_sections s ON s.id=m.section_id WHERE m.business_id=businesses.id AND s.is_enabled))
 OR ((SELECT auth.uid()) IS NOT NULL AND (owner_id=(SELECT auth.uid()) OR EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id=(SELECT auth.uid()))))
);
DROP POLICY IF EXISTS catalog_public ON public.catalog_items;
DROP POLICY IF EXISTS nargis_deep_select_auth ON public.catalog_items;
CREATE POLICY catalog_items_read_v2 ON public.catalog_items FOR SELECT TO anon, authenticated USING (
 ((status='approved') AND available AND EXISTS (SELECT 1 FROM public.businesses b JOIN public.business_directory_sections m ON m.business_id=b.id JOIN public.app_sections s ON s.id=m.section_id AND s.is_enabled WHERE b.id=catalog_items.business_id AND b.status='approved' AND b.admin_deleted_at IS NULL AND NOT b.paused AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until<=now()))))
 OR ((SELECT auth.uid()) IS NOT NULL AND (EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id=(SELECT auth.uid())) OR EXISTS (SELECT 1 FROM public.businesses b WHERE b.id=catalog_items.business_id AND b.owner_id=(SELECT auth.uid()))))
);
DROP POLICY IF EXISTS community_public ON public.community_posts;
DROP POLICY IF EXISTS nargis_deep_select_auth ON public.community_posts;
CREATE POLICY community_posts_read_v2 ON public.community_posts FOR SELECT TO anon, authenticated USING (
 ((status='approved') AND NOT closed AND expires_at>now() AND (contact_phone IS NULL OR contact_consent) AND EXISTS (SELECT 1 FROM public.app_sections s WHERE s.id=CASE community_posts.kind WHEN 'request' THEN 'requests' WHEN 'urgent_service' THEN 'requests' WHEN 'news' THEN 'news' WHEN 'lost' THEN 'lost' WHEN 'found' THEN 'lost' WHEN 'used' THEN 'used' WHEN 'job' THEN 'jobs' WHEN 'initiative' THEN 'community' ELSE NULL END AND s.is_enabled))
 OR ((SELECT auth.uid()) IS NOT NULL AND (author_id=(SELECT auth.uid()) OR EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id=(SELECT auth.uid()))))
);
DROP POLICY IF EXISTS nargis_deep_select_auth ON public.offers;
DROP POLICY IF EXISTS offers_public ON public.offers;
CREATE POLICY offers_read_v2 ON public.offers FOR SELECT TO anon, authenticated USING (
 ((status='approved') AND starts_at<=now() AND ends_at>now() AND EXISTS (SELECT 1 FROM public.app_sections s WHERE s.id='offers' AND s.is_enabled) AND EXISTS (SELECT 1 FROM public.businesses b JOIN public.business_directory_sections m ON m.business_id=b.id JOIN public.app_sections s ON s.id=m.section_id AND s.is_enabled WHERE b.id=offers.business_id AND b.status='approved' AND b.admin_deleted_at IS NULL AND NOT b.paused AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until<=now()))))
 OR ((SELECT auth.uid()) IS NOT NULL AND (EXISTS (SELECT 1 FROM public.admin_members a WHERE a.user_id=(SELECT auth.uid())) OR EXISTS (SELECT 1 FROM public.businesses b WHERE b.id=offers.business_id AND b.owner_id=(SELECT auth.uid()))))
);