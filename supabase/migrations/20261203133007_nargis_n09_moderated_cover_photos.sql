create table public.entity_photos (
 id uuid primary key default gen_random_uuid(),
 business_id uuid unique references public.businesses(id) on delete cascade,
 post_id uuid unique references public.community_posts(id) on delete cascade,
 image_b64 text not null check(length(image_b64) between 16 and 128000 and length(image_b64)%4=0 and image_b64 ~ '^/9j/[A-Za-z0-9+/]*={0,2}$'),
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),
 created_at timestamptz not null default now(),
 check(num_nonnulls(business_id,post_id)=1)
);
alter table public.entity_photos enable row level security;
revoke all on public.entity_photos from public,anon,authenticated;
grant select on public.entity_photos to anon,authenticated;
grant insert(business_id,post_id,image_b64),update(image_b64,status) on public.entity_photos to authenticated;
create policy photos_public on public.entity_photos for select to anon,authenticated using(status='approved' and (exists(select 1 from public.businesses b where b.id=business_id and b.status='approved') or exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed)));
create policy photos_owner_read on public.entity_photos for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())) or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid())));
create policy photos_admin_read on public.entity_photos for select to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy photos_owner_insert on public.entity_photos for insert to authenticated with check(status='pending' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed)));
create policy photos_owner_update on public.entity_photos for update to authenticated using(status<>'suspended' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed))) with check(status='pending' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed)));
create policy photos_admin_update on public.entity_photos for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create index photos_review_idx on public.entity_photos(status,created_at desc);
create trigger nargis_audit_status after update of status on public.entity_photos for each row execute function nargis_private.record_moderation();
create trigger nargis_daily_insert_limit before insert on public.entity_photos for each row execute function nargis_private.limit_daily_write('10');
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.entity_photos for each row execute function nargis_private.limit_daily_write('10');
