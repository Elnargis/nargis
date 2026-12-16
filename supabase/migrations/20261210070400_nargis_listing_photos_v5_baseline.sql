-- Recovered V5 listing-photo baseline; promoted because later tracked migrations depend on its table and policy names.
-- Preserve the accepted one-photo-per-product-or-offer contract, including legacy JPEG and new WebP.
create table if not exists public.listing_photos_v5 (
 id uuid primary key default gen_random_uuid(),
 catalog_id uuid unique references public.catalog_items(id) on delete cascade,
 offer_id uuid unique references public.offers(id) on delete cascade,
 image_b64 text not null check(length(image_b64) between 16 and 128000 and length(image_b64)%4=0 and (image_b64 ~ '^/9j/[A-Za-z0-9+/]*={0,2}$' or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}$')),
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5
  drop constraint if exists listing_photos_v5_image_b64_check;
alter table public.listing_photos_v5
  add constraint listing_photos_v5_image_b64_check check (length(image_b64) between 16 and 128000 and length(image_b64)%4=0 and (image_b64 ~ '^/9j/[A-Za-z0-9+/]*={0,2}$' or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}$'));
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
)),
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
)),
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
));
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
)),
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2} from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
)),
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
)),
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
));
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
)),
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
));
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
)),
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
)),
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
));
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
 or image_b64 ~ '^UklGR[A-Za-z0-9+/]*={0,2}
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
)),
 check(num_nonnulls(catalog_id,offer_id)=1),
 status text not null default 'approved' check(status in ('approved','suspended')),
 review_reason text check(char_length(review_reason)<=500),
 review_revision bigint not null default 1
);
alter table public.listing_photos_v5 enable row level security;
revoke all on public.listing_photos_v5 from public,anon,authenticated;
grant select on public.listing_photos_v5 to anon,authenticated;
grant insert(catalog_id,offer_id,image_b64),update(image_b64,status,review_reason) on public.listing_photos_v5 to authenticated;
-- Public reads are also constrained by the parent tables' existing RLS.
drop policy if exists listing_photo_public_v5 on public.listing_photos_v5;
create policy listing_photo_public_v5 on public.listing_photos_v5 for select to anon,authenticated using (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused))
);
drop policy if exists listing_photo_owner_read_v5 on public.listing_photos_v5;
create policy listing_photo_owner_read_v5 on public.listing_photos_v5 for select to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and b.owner_id=(select auth.uid()))
);
drop policy if exists listing_photo_insert_v5 on public.listing_photos_v5;
create policy listing_photo_insert_v5 on public.listing_photos_v5 for insert to authenticated with check (
 status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())))
);
drop policy if exists listing_photo_update_v5 on public.listing_photos_v5;
create policy listing_photo_update_v5 on public.listing_photos_v5 for update to authenticated using (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
) with check (
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or (status='approved' and review_reason is null and (
 exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=catalog_id and c.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=offer_id and o.status='approved' and b.status='approved' and b.owner_id=(select auth.uid()))))
);
drop trigger if exists nargis_active_actor on public.listing_photos_v5;
create trigger nargis_active_actor before insert or update on public.listing_photos_v5 for each row execute function nargis_private.require_active_actor();
drop trigger if exists nargis_daily_insert_limit on public.listing_photos_v5;
create trigger nargis_daily_insert_limit before insert on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_daily_photo_update_limit on public.listing_photos_v5;
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.listing_photos_v5 for each row execute function nargis_private.limit_daily_write('30');
drop trigger if exists nargis_review_reason on public.listing_photos_v5;
create trigger nargis_review_reason before update on public.listing_photos_v5 for each row execute function nargis_private.guard_review_reason();
drop trigger if exists nargis_review_revision on public.listing_photos_v5;
create trigger nargis_review_revision before update on public.listing_photos_v5 for each row execute function nargis_private.bump_review_revision();
drop trigger if exists nargis_audit_status on public.listing_photos_v5;
create trigger nargis_audit_status after update of status on public.listing_photos_v5 for each row execute function nargis_private.record_moderation();


-- Validate the recovered storage contract before later policy migrations depend on it.
do $$
declare photos regclass := to_regclass('public.listing_photos_v5');
begin
  if photos is null then raise exception 'listing_photos_v5 baseline was not created'; end if;
  if not exists(select 1 from pg_attribute where attrelid=photos and attname='catalog_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='offer_id' and atttypid='uuid'::regtype and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='image_b64' and atttypid='text'::regtype and attnotnull and not attisdropped)
     or not exists(select 1 from pg_attribute where attrelid=photos and attname='status' and atttypid='text'::regtype and attnotnull and not attisdropped) then
    raise exception 'listing_photos_v5 column contract mismatch';
  end if;
  if not (select relrowsecurity from pg_class where oid=photos) then
    raise exception 'listing_photos_v5 must have RLS enabled';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_public_v5' and cmd='SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='listing_photos_v5' and policyname='listing_photo_owner_read_v5' and cmd='SELECT') then
    raise exception 'listing_photos_v5 public and owner read policies are required';
  end if;
end
$$;
