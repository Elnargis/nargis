\set ON_ERROR_STOP on
begin;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema nargis_private;
grant usage on schema auth,nargis_private to authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.admin_members(user_id uuid primary key);
create table public.categories(id text primary key,business_enabled boolean not null);
create table public.businesses(id uuid primary key,owner_id uuid not null,name text not null,description text not null,category_id text not null,subcategory_id text,area_id text not null,status text not null default 'pending',paused boolean not null default false);
create table public.catalog_items(id uuid primary key,business_id uuid not null references public.businesses,name text not null,status text not null default 'pending',price numeric check(price>=0),available boolean not null default true);
create table public.offers(id uuid primary key,business_id uuid not null references public.businesses,title text not null,status text not null default 'pending',price numeric not null check(price>=0),old_price numeric check(old_price>price),starts_at timestamptz not null,ends_at timestamptz not null check(ends_at>starts_at));
create table public.community_posts(id uuid primary key,author_id uuid not null,title text not null,status text not null default 'pending',closed boolean not null default false,expires_at timestamptz not null default now()+interval '1 day',kind text not null default 'request');
create table public.entity_photos(id uuid primary key,business_id uuid references public.businesses,post_id uuid references public.community_posts,status text not null default 'pending',image_b64 text not null,check(num_nonnulls(business_id,post_id)=1));
grant select on public.categories,public.admin_members to authenticated;
alter table public.admin_members enable row level security;
create policy self_read on public.admin_members for select to authenticated using(user_id=auth.uid());
insert into public.admin_members values('10000000-0000-4000-8000-000000000001');
insert into public.categories values('shops',true);
-- Representative existing policy conditions, copied from the inspected deployed policy predicates.
alter table public.businesses enable row level security;
alter table public.catalog_items enable row level security;
alter table public.offers enable row level security;
alter table public.community_posts enable row level security;
alter table public.entity_photos enable row level security;
grant select,insert,update on public.businesses,public.catalog_items,public.offers,public.community_posts,public.entity_photos to authenticated;
grant select on public.businesses,public.catalog_items,public.offers,public.community_posts,public.entity_photos to anon;
create policy business_read on public.businesses for select to authenticated,anon using(status='approved' and not paused or owner_id=auth.uid() or exists(select 1 from public.admin_members where user_id=auth.uid()));
grant usage on schema auth to anon;
grant select on public.admin_members to anon;
create policy businesses_owner_insert on public.businesses for insert to authenticated with check(owner_id=auth.uid() and status='pending' and exists(select 1 from public.categories c where c.id=businesses.category_id and c.business_enabled));
create policy nargis_deep_update_auth on public.businesses for update to authenticated using(exists(select 1 from public.admin_members where user_id=auth.uid()) or (owner_id=auth.uid() and status in ('pending','approved','rejected'))) with check(owner_id=auth.uid() and status='pending');
create policy catalog_items_owner_insert on public.catalog_items for insert to authenticated with check(status='pending' and exists(select 1 from public.businesses b where b.id=catalog_items.business_id and b.owner_id=auth.uid() and b.status='approved'));
create policy nargis_deep_update_auth on public.catalog_items for update to authenticated using(exists(select 1 from public.admin_members where user_id=auth.uid()) or (status<>'suspended' and exists(select 1 from public.businesses b where b.id=catalog_items.business_id and b.owner_id=auth.uid() and b.status='approved'))) with check(status='pending');
create policy catalog_read on public.catalog_items for select to authenticated,anon using(exists(select 1 from public.admin_members where user_id=auth.uid()) or exists(select 1 from public.businesses b where b.id=catalog_items.business_id and (b.owner_id=auth.uid() or (b.status='approved' and not b.paused and catalog_items.status='approved'))));
create policy offers_owner_insert on public.offers for insert to authenticated with check(status='pending' and exists(select 1 from public.businesses b where b.id=offers.business_id and b.owner_id=auth.uid() and b.status='approved'));
create policy nargis_deep_update_auth on public.offers for update to authenticated using(exists(select 1 from public.admin_members where user_id=auth.uid()) or (status<>'suspended' and exists(select 1 from public.businesses b where b.id=offers.business_id and b.owner_id=auth.uid() and b.status='approved'))) with check(status='pending');
create policy offer_read on public.offers for select to authenticated,anon using(exists(select 1 from public.admin_members where user_id=auth.uid()) or exists(select 1 from public.businesses b where b.id=offers.business_id and (b.owner_id=auth.uid() or (b.status='approved' and not b.paused and offers.status='approved' and starts_at<=now() and ends_at>now()))));
create policy community_owner_insert on public.community_posts for insert to authenticated with check(author_id=auth.uid() and status='pending' and not closed);
create policy nargis_deep_update_auth on public.community_posts for update to authenticated using(exists(select 1 from public.admin_members where user_id=auth.uid()) or (author_id=auth.uid() and status<>'suspended' and not closed and expires_at>now())) with check(author_id=auth.uid() and status='pending');
create policy post_read on public.community_posts for select to authenticated,anon using(exists(select 1 from public.admin_members where user_id=auth.uid()) or author_id=auth.uid() or (status='approved' and not closed and expires_at>now()));
create policy photos_owner_insert on public.entity_photos for insert to authenticated with check(status='pending' and (exists(select 1 from public.businesses b where b.id=entity_photos.business_id and b.owner_id=auth.uid() and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=entity_photos.post_id and p.author_id=auth.uid() and p.status<>'suspended' and not p.closed and p.expires_at>now())));
create policy nargis_deep_update_auth on public.entity_photos for update to authenticated using(exists(select 1 from public.admin_members where user_id=auth.uid()) or (status<>'suspended' and (exists(select 1 from public.businesses b where b.id=entity_photos.business_id and b.owner_id=auth.uid() and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=entity_photos.post_id and p.author_id=auth.uid() and p.status<>'suspended' and not p.closed and p.expires_at>now())))) with check(status='pending');
create policy photos_read on public.entity_photos for select to authenticated,anon using(exists(select 1 from public.admin_members where user_id=auth.uid()) or exists(select 1 from public.businesses b where b.id=entity_photos.business_id and (b.owner_id=auth.uid() or (b.status='approved' and not b.paused and entity_photos.status='approved'))) or exists(select 1 from public.community_posts p where p.id=entity_photos.post_id and (p.author_id=auth.uid() or (p.status='approved' and not p.closed and p.expires_at>now() and entity_photos.status='approved'))));
create table public.request_replies(id uuid primary key,post_id uuid not null references public.community_posts,business_id uuid not null references public.businesses,message text not null,status text not null default 'pending',price numeric);
create table public.account_notices(recipient_id uuid not null,entity_type text not null,entity_id uuid not null,new_status text not null);
alter table public.request_replies enable row level security;
grant select,insert,update on public.request_replies to authenticated;
create policy reply_merchant_insert on public.request_replies for insert to authenticated with check(status='pending');
create policy nargis_deep_update_auth on public.request_replies for update to authenticated using(exists(select 1 from public.admin_members where user_id=auth.uid()) or (status<>'suspended' and exists(select 1 from public.businesses b where b.id=request_replies.business_id and b.owner_id=auth.uid() and b.status='approved' and not b.paused))) with check(status='pending');
create policy reply_participants on public.request_replies for select to authenticated using(exists(select 1 from public.admin_members where user_id=auth.uid()) or exists(select 1 from public.businesses b where b.id=request_replies.business_id and b.owner_id=auth.uid()) or (status='approved' and exists(select 1 from public.community_posts p where p.id=request_replies.post_id and p.author_id=auth.uid() and p.status='approved') and exists(select 1 from public.businesses b where b.id=request_replies.business_id and b.status='approved')));
\ir 003_publication_candidate.sql

-- Representative implementations of the existing deployed guard functions.
create table nargis_private.account_controls(user_id uuid primary key,suspended boolean);
create table nargis_private.daily_write_limits(user_id uuid,scope text,day date,used integer,primary key(user_id,scope,day));
create table public.moderation_audit(actor_id uuid,entity_type text,entity_id text,previous_status text,new_status text);
create function nargis_private.require_active_actor() returns trigger language plpgsql security definer set search_path to '' as $$begin
 if auth.uid() is not null and exists(select 1 from nargis_private.account_controls c where c.user_id=auth.uid() and c.suspended) then raise exception 'account actions suspended' using errcode='42501';end if;return new;end$$;
create function nargis_private.limit_daily_write() returns trigger language plpgsql security definer set search_path to '' as $$declare caller uuid:=auth.uid();n integer;begin
 if caller is null then return new;end if;
 insert into nargis_private.daily_write_limits as q values(caller,tg_table_name,(now() at time zone 'Africa/Cairo')::date,1)
 on conflict(user_id,scope,day) do update set used=q.used+1 returning used into n;
 if n>tg_argv[0]::integer then raise exception 'daily write limit exceeded' using errcode='23514';end if;return new;end$$;
create function nargis_private.guard_review_reason() returns trigger language plpgsql security definer set search_path to '' as $$begin
 if new.status is distinct from old.status then
 if new.status='suspended' then
 if not exists(select 1 from public.admin_members where user_id=auth.uid()) or new.review_reason is null or char_length(trim(new.review_reason)) not between 5 and 500 then raise exception 'moderation reason required' using errcode='23514';end if;
 else new.review_reason:=null;end if;
 elsif new.review_reason is distinct from old.review_reason then raise exception 'reason requires status transition' using errcode='23514';end if;return new;end$$;
create function nargis_private.bump_review_revision() returns trigger language plpgsql set search_path to '' as $$begin new.review_revision:=old.review_revision+1;return new;end$$;
create function nargis_private.record_moderation() returns trigger language plpgsql security definer set search_path to '' as $$begin
 if old.status is distinct from new.status then insert into public.moderation_audit values(auth.uid(),tg_table_name,new.id::text,old.status,new.status);end if;return new;end$$;
\ir 005_listing_photos_candidate.sql

set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
insert into public.businesses values('20000000-0000-4000-8000-000000000001',auth.uid(),'Market','description','shops',null,'n1','approved',false);
insert into public.entity_photos values('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',null,'pending','image');
do $$begin
 if (select status from public.businesses) <> 'pending' then raise exception 'first business bypass'; end if;
 begin insert into public.catalog_items values('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Product','pending',10,true); raise exception 'pending business item allowed'; exception when insufficient_privilege then null; end;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$begin if exists(select 1 from public.businesses) or exists(select 1 from public.entity_photos) then raise exception 'pending business leaked'; end if; end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
update public.businesses set status='approved';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
update public.businesses set description='new description',status='pending';
insert into public.catalog_items values('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Product','pending',10,true);
insert into public.offers values('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Offer','pending',5,10,now()-interval '1 hour',now()+interval '1 day');
insert into public.community_posts(id,author_id,title,status) values('60000000-0000-4000-8000-000000000001',auth.uid(),'Request','pending');
update public.catalog_items set price=12,status='pending';

insert into public.listing_photos_v5(catalog_id,image_b64) values('40000000-0000-4000-8000-000000000001','/9j/AAAAAAAAAAAA');
insert into public.listing_photos_v5(offer_id,image_b64) values('50000000-0000-4000-8000-000000000001','/9j/BBBBBBBBBBBB');
do $$begin
 if (select count(*) from public.listing_photos_v5)<>2 then raise exception 'owner photos missing';end if;
 begin insert into public.listing_photos_v5(offer_id,image_b64) values('50000000-0000-4000-8000-000000000001','/9j/CCCCCCCCCCCC');raise exception 'duplicate photo accepted';exception when unique_violation then null;end;
 begin update public.listing_photos_v5 set image_b64='invalid';raise exception 'invalid media accepted';exception when check_violation then null;end;
end$$;

update public.entity_photos set image_b64='new image',status='pending';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$begin
 if (select count(*) from public.businesses where status='approved')<>1 then raise exception 'routine edit requires approval'; end if;
 if (select count(*) from public.catalog_items where status='approved' and price=12)<>1 then raise exception 'item not instantly visible'; end if;
 if (select count(*) from public.offers where status='approved')<>1 then raise exception 'offer not instantly visible'; end if;
 if (select count(*) from public.community_posts where status='approved')<>1 then raise exception 'post not instantly visible'; end if;
 if (select count(*) from public.entity_photos where status='approved')<>1 then raise exception 'photo not instantly visible'; end if;
 if (select count(*) from public.listing_photos_v5 where status='approved')<>2 then raise exception 'listing photos not public';end if;
 update public.listing_photos_v5 set image_b64='/9j/CCCCCCCCCCCC';if found then raise exception 'nonowner photo update accepted';end if;
 update public.catalog_items set price=0;
 if found then raise exception 'cross owner edit accepted'; end if;
end$$;
-- A different resident requests a product. The approved merchant replies instantly.
insert into public.community_posts(id,author_id,title) values('60000000-0000-4000-8000-000000000002',auth.uid(),'Second request');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
insert into public.request_replies values('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','In stock','pending',12);
do $$begin
 if (select status from public.request_replies)<>'approved' then raise exception 'reply not instant'; end if;
 begin insert into public.request_replies values('70000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','self reply','pending',12);raise exception 'self reply accepted';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$begin if (select count(*) from public.request_replies)<>1 then raise exception 'recipient cannot see reply'; end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
do $$begin if exists(select 1 from public.request_replies) then raise exception 'private reply leaked'; end if;end$$;
reset role;
do $$begin if (select count(*) from public.account_notices where recipient_id='10000000-0000-4000-8000-000000000003' and entity_type='reply_received')<>1 then raise exception 'reply notification missing';end if;end$$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
update public.listing_photos_v5 set status='suspended',review_reason='Photo violates policy' where offer_id is not null;
update public.catalog_items set status='suspended';
update public.community_posts set status='suspended';
update public.request_replies set status='suspended';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$begin
 update public.catalog_items set status='approved'; if found then raise exception 'suspended item restored'; end if;
 update public.listing_photos_v5 set image_b64='/9j/CCCCCCCCCCCC' where offer_id is not null;if found then raise exception 'suspended photo edited';end if;
 update public.community_posts set status='approved'; if found then raise exception 'suspended post restored'; end if;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$begin if exists(select 1 from public.request_replies) then raise exception 'suspended reply visible to recipient';end if;if (select count(*) from public.community_posts where author_id=auth.uid() and status='suspended')<>1 then raise exception 'owner lost moderation visibility';end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
do $$begin if exists(select 1 from public.catalog_items) or exists(select 1 from public.community_posts) or exists(select 1 from public.request_replies) or exists(select 1 from public.listing_photos_v5) then raise exception 'suspended content leaked to unrelated resident'; end if; end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
update public.businesses set name='New identity';
do $$begin if (select status from public.businesses)<>'pending' then raise exception 'identity change not reviewed'; end if; end$$;
reset role;
rollback;
\echo 'PASS V5 first business review, immediate publication, routine edits, owner isolation, suspension, public visibility, private replies, notifications and listing photo RLS'
