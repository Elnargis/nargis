-- STAGED ONLY: after N16. Do not apply until integration is authorized.

-- N21 integration finding: PostgreSQL CHECK treats NULL AND FALSE as FALSE.
-- Optional fields must be absent or valid for the permitted kind. Existing restrictions remain.
alter table public.community_posts
 drop constraint community_posts_check,
 add constraint community_posts_check check(price is null or (price>=0 and kind='used')),
 drop constraint community_posts_check1,
 add constraint community_posts_check1 check(contact_phone is null or (contact_phone ~ '^01[0125][0-9]{8}$' and kind in ('lost','found','used','job','initiative')));
-- Explicit consent is mandatory for a community post's public phone. Never infer it for historical rows.
alter table public.community_posts add column contact_consent boolean not null default false;
grant select(contact_consent) on public.community_posts to anon,authenticated;
grant insert(contact_consent),update(contact_consent) on public.community_posts to authenticated;
-- Keep legacy rows editable/closable without fabricating consent. Require consent on new contact or approval.
create function nargis_private.guard_community_contact() returns trigger language plpgsql set search_path='' as $$
begin
 if new.contact_phone is not null and not new.contact_consent then
  if tg_op='INSERT' then raise exception 'public phone consent required' using errcode='23514'; end if;
  if new.contact_phone is distinct from old.contact_phone or new.contact_consent is distinct from old.contact_consent or (new.status='approved' and old.status is distinct from new.status) then
   raise exception 'public phone consent required' using errcode='23514';
  end if;
 end if;
 return new;
end $$;
revoke all on function nargis_private.guard_community_contact() from public,anon,authenticated;
create trigger nargis_community_contact_guard before insert or update on public.community_posts for each row execute function nargis_private.guard_community_contact();
-- Historical phone-bearing posts without recorded consent are hidden until their author explicitly consents and resubmits.
-- Preserve the old record, rather than deleting or asserting consent on behalf of its author.
alter policy community_public on public.community_posts using(status='approved' and not closed and expires_at>now() and (contact_phone is null or contact_consent));
alter policy photos_public on public.entity_photos using(status='approved' and (exists(select 1 from public.businesses b where b.id=entity_photos.business_id and b.status='approved' and not b.paused) or exists(select 1 from public.community_posts p where p.id=entity_photos.post_id and p.status='approved' and not p.closed and p.expires_at>now() and (p.contact_phone is null or p.contact_consent))));
-- Explicit correlations and public-eligibility checks; signed-in owners/admins have wider read access under other RLS policies.
alter policy reports_create on public.reports with check(reporter_id=(select auth.uid()) and status='pending' and (
 exists(select 1 from public.businesses b where b.id=reports.business_id and b.status='approved' and not b.paused)
 or exists(select 1 from public.community_posts p where p.id=reports.post_id and p.status='approved' and not p.closed and p.expires_at>now() and (p.contact_phone is null or p.contact_consent))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=reports.offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused)
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=reports.catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
));
