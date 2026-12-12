-- STAGED ONLY: after N15. No scheduler, no remote changes. Expiry hides content, never deletes it.

create function nargis_private.post_lifetime(p_kind text) returns interval language sql immutable set search_path='' as $$
 select case p_kind when 'urgent_service' then interval '1 day' when 'request' then interval '7 days' when 'news' then interval '14 days' when 'lost' then interval '30 days' when 'found' then interval '30 days' when 'used' then interval '30 days' when 'job' then interval '30 days' when 'initiative' then interval '30 days' else interval '7 days' end
$$;
revoke all on function nargis_private.post_lifetime(text) from public,anon,authenticated;
alter table public.community_posts add column expires_at timestamptz;
update public.community_posts set expires_at=created_at+nargis_private.post_lifetime(kind);
alter table public.community_posts alter column expires_at set not null;
grant select(expires_at) on public.community_posts to anon,authenticated;
revoke update(closed,expires_at,kind),insert(expires_at) on public.community_posts from authenticated;
-- Post type is fixed after creation; expiry cannot be extended by changing the type.
create function nargis_private.set_post_expiry() returns trigger language plpgsql security definer set search_path='' as $$ begin
 new.expires_at:=now()+nargis_private.post_lifetime(new.kind); return new;
end $$;
revoke all on function nargis_private.set_post_expiry() from public,anon,authenticated;
create trigger nargis_post_initial_expiry before insert on public.community_posts for each row execute function nargis_private.set_post_expiry();
create index community_expiry_feed_idx on public.community_posts(area_id,kind,expires_at,created_at desc) where status='approved' and not closed;
alter policy community_public on public.community_posts using(status='approved' and not closed and expires_at>now());
alter policy community_owner_update on public.community_posts using(author_id=(select auth.uid()) and status<>'suspended' and not closed and expires_at>now()) with check(author_id=(select auth.uid()) and status='pending' and not closed and expires_at>now());
alter policy reply_merchant_insert on public.request_replies with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved' and not b.paused) and exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') and p.author_id<>(select auth.uid())));
alter policy reply_merchant_update on public.request_replies using(status<>'suspended' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved' and not b.paused)) with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved' and not b.paused) and exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') and p.author_id<>(select auth.uid())));
alter policy photos_public on public.entity_photos using(status='approved' and (exists(select 1 from public.businesses b where b.id=business_id and b.status='approved' and not b.paused) or exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed and p.expires_at>now())));
alter policy photos_owner_insert on public.entity_photos with check(status='pending' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed and p.expires_at>now())));
alter policy photos_owner_update on public.entity_photos using(status<>'suspended' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed and p.expires_at>now()))) with check(status='pending' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed and p.expires_at>now())));
create index loyalty_members_merchant_page_idx on public.loyalty_members(program_id,created_at desc,id desc);
create index group_campaigns_merchant_page_idx on public.group_campaigns(business_id,created_at desc,id desc);
create index post_replies_page_idx on public.request_replies(post_id,created_at desc,id desc);
-- Row lock serializes lifecycle changes and merchant reply writes. Admin moderation of existing replies remains possible.
create function nargis_private.guard_reply_window() returns trigger language plpgsql security definer set search_path='' as $$ begin
 if tg_op='UPDATE' then
  if new.message is not distinct from old.message and new.price is not distinct from old.price and new.status<>'pending' then return new; end if;
 end if;
 perform 1 from public.community_posts p where p.id=new.post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') for share;
 if not found then raise exception 'request no longer active' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function nargis_private.guard_reply_window() from public,anon,authenticated;
create trigger nargis_reply_window before insert or update on public.request_replies for each row execute function nargis_private.guard_reply_window();
-- Explicit close preserves moderation state and approved reply history. Renew always returns to pending.
create function nargis_private.change_post_lifecycle(p_post uuid,p_action text,p_revision bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); r public.community_posts%rowtype;
begin
 if uid is null or p_action is null or p_action not in ('close','renew') or p_revision is null or exists(select 1 from nargis_private.account_controls c where c.user_id=uid and c.suspended) then raise exception 'not authorized' using errcode='42501'; end if;
 select * into r from public.community_posts p where p.id=p_post and p.author_id=uid for update;
 if not found or r.status='suspended' or r.review_revision<>p_revision then return false; end if;
 if p_action='close' and not r.closed then
  update public.community_posts set closed=true where id=p_post; return true;
 elsif p_action='renew' and (r.closed or r.expires_at<=now()) then
  -- Count renewal under the existing community post daily quota, atomically.
  update public.community_posts set closed=false,status='pending',expires_at=now()+nargis_private.post_lifetime(r.kind) where id=p_post; return true;
 end if;
 return false;
end $$;
revoke all on function nargis_private.change_post_lifecycle(uuid,text,bigint) from public,anon,authenticated;
grant execute on function nargis_private.change_post_lifecycle(uuid,text,bigint) to authenticated;
create function public.change_post_lifecycle(p_post uuid,p_action text,p_revision bigint) returns boolean language sql security invoker set search_path='' as $$ select nargis_private.change_post_lifecycle(p_post,p_action,p_revision) $$;
revoke all on function public.change_post_lifecycle(uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.change_post_lifecycle(uuid,text,bigint) to authenticated;
create trigger nargis_post_renewal_limit before update of expires_at on public.community_posts for each row when(old.expires_at is distinct from new.expires_at) execute function nargis_private.limit_daily_write('12');
-- Moderators cannot approve content that is already hidden by expiry/closure.
create function nargis_private.guard_post_approval_window() returns trigger language plpgsql set search_path='' as $$ begin
 if new.status='approved' and old.status is distinct from new.status and (new.closed or new.expires_at<=now()) then raise exception 'post must be renewed before approval' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function nargis_private.guard_post_approval_window() from public,anon,authenticated;
create trigger nargis_post_approval_window before update of status on public.community_posts for each row execute function nargis_private.guard_post_approval_window();
create or replace function public.admin_queue_counts() returns table(entity_type text,total bigint) language sql stable security invoker set search_path='' as $$
 select q.* from (
 select 'businesses'::text,count(*) from public.businesses where status='pending' union all
 select 'catalog_items'::text,count(*) from public.catalog_items where status='pending' union all
 select 'offers'::text,count(*) from public.offers where status='pending' union all
 select 'community_posts'::text,count(*) from public.community_posts where status='pending' and not closed and expires_at>now() union all
 select 'request_replies'::text,count(*) from public.request_replies where status='pending' union all
 select 'business_verifications'::text,count(*) from public.business_verifications where status='pending' union all
 select 'reports'::text,count(*) from public.reports where status='pending' union all
 select 'loyalty_programs'::text,count(*) from public.loyalty_programs where status='pending' union all
 select 'group_campaigns'::text,count(*) from public.group_campaigns where status='pending' union all
 select 'entity_photos'::text,count(*) from public.entity_photos where status='pending' union all
 select 'moderation_appeals'::text,count(*) from public.moderation_appeals where status='pending' union all
 select 'account_requests'::text,count(*) from public.account_requests where status='pending'
 ) q where exists(select 1 from public.admin_members where user_id=(select auth.uid())) $$;
