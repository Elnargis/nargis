begin;
-- A quote is accepted only by its requester; a linked campaign must use the agreed price.
create or replace function nargis_growth_private.guard_ad_request_v1() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='accepted' and old.status<>'accepted' and (old.status<>'quoted' or auth.uid() is distinct from old.requester_id or new.quoted_price is distinct from old.quoted_price) then raise exception 'merchant acceptance required' using errcode='42501';end if;
 if new.campaign_id is not null and not exists(select 1 from public.ad_campaigns_v1 c where c.id=new.campaign_id and c.business_id=new.business_id) then raise exception 'campaign business mismatch';end if;
 if old.status='linked' and (new.status<>old.status or new.campaign_id is distinct from old.campaign_id or new.quoted_price is distinct from old.quoted_price) then raise exception 'linked request is final';end if;
 if old.status='accepted' and new.quoted_price is distinct from old.quoted_price then raise exception 'accepted quote is immutable';end if;
 if new.status='linked' and old.status<>'linked' then
  if old.status<>'accepted' then raise exception 'merchant acceptance required';end if;
  if not exists(select 1 from public.ad_bookings_v1 b where b.campaign_id=new.campaign_id and b.agreed_amount=new.quoted_price and b.status<>'cancelled') then raise exception 'campaign booking must match accepted quote';end if;
 end if;
 return new;
end $$;
alter table public.smart_notice_inbox_v1 add column event_key text;
create unique index smart_notice_event_v1 on public.smart_notice_inbox_v1(recipient_id,app_role,event_key) where event_key is not null;
create index smart_notice_auto_cap_v1 on public.smart_notice_inbox_v1(recipient_id,app_role,available_at) where event_key is not null;
create function nargis_growth_private.notice_tokens_v1(p_text text) returns text[] language sql immutable set search_path='' as $$
 select coalesce(array_agg(distinct word),'{}'::text[]) from (
 select case when left(t,2)='ال' and char_length(t)>4 then substr(t,3) else t end word
 from regexp_split_to_table(regexp_replace(translate(regexp_replace(lower(coalesce(p_text,'')),'[ـًٌٍَُِّْ]','','g'),'أإآىة','ااايه'),'[^[:alnum:]]+',' ','g'),' +') t
 ) q where char_length(word)>=3 and word not in ('عايز','عاوز','محتاج','مطلوب','منتج','خدمه','جديد','ممكن','عنده','اسعار','سعر','نوع','جميع','طلب') and word !~ '^[0-9٠-٩]+$'
 $$;
revoke all on function nargis_growth_private.notice_tokens_v1(text) from public,anon,authenticated;
create function nargis_growth_private.auto_notice_v1(p_user uuid,p_role text,p_key text,p_title text,p_body text,p_dest text,p_at timestamptz default now())
 returns void language plpgsql security definer set search_path='' as $$
begin
 -- At most three automatic suggestions per app and user per Cairo day; no history of searches.
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_role,1));
 if (select count(*) from public.smart_notice_inbox_v1 n where n.recipient_id=p_user and n.app_role=p_role and n.event_key is not null and timezone('Africa/Cairo',n.available_at)::date=timezone('Africa/Cairo',p_at)::date)>=3 then return;end if;
 insert into public.smart_notice_inbox_v1(recipient_id,app_role,event_key,title,body,destination,available_at)
 values(p_user,p_role,p_key,p_title,p_body,p_dest,p_at)
 on conflict(recipient_id,app_role,event_key) where event_key is not null do nothing;
end $$;
revoke all on function nargis_growth_private.auto_notice_v1(uuid,text,text,text,text,text,timestamptz) from public,anon,authenticated;
create function nargis_growth_private.new_relevant_post_v1() returns trigger language plpgsql security definer set search_path='' as $$
declare tokens text[]; r record;
begin
 if new.status<>'approved' or new.closed or new.expires_at<=now() or new.kind not in ('request','urgent_service') then return new;end if;
 if tg_op='UPDATE' and old.status='approved' then return new;end if;
 tokens:=nargis_growth_private.notice_tokens_v1(new.title||' '||new.description);
 if cardinality(tokens)=0 then return new;end if;
 for r in select distinct b.owner_id from public.businesses b join public.catalog_items i on i.business_id=b.id
 cross join lateral (select nargis_growth_private.notice_tokens_v1(i.name) words) t
 where b.status='approved' and not b.paused and b.area_id=new.area_id and b.owner_id<>new.author_id and i.status='approved' and i.available and cardinality(t.words)>0 and t.words <@ tokens
 order by b.owner_id limit 300
 loop perform nargis_growth_private.auto_notice_v1(r.owner_id,'business','request:'||new.id,'طلب مناسب لنشاطك','فيه طلب جديد مرتبط بمنتجاتك أو خدماتك في منطقتك. افتح الإشعارات للتفاصيل.','#notices');end loop;
 return new;
end $$;
revoke all on function nargis_growth_private.new_relevant_post_v1() from public,anon,authenticated;
create trigger growth_relevant_post_v1 after insert or update of status on public.community_posts for each row execute function nargis_growth_private.new_relevant_post_v1();
create function nargis_growth_private.favorite_offer_v1() returns trigger language plpgsql security definer set search_path='' as $$
declare r record;
begin
 if new.status<>'approved' or new.ends_at<=now() then return new;end if;
 if tg_op='UPDATE' and old.status='approved' then return new;end if;
 for r in select distinct f.user_id from public.favorites f join public.businesses b on b.id=f.business_id
 where f.business_id=new.business_id and f.created_at<=new.created_at and b.status='approved' and not b.paused and f.user_id<>b.owner_id
 order by f.user_id limit 300
 loop perform nargis_growth_private.auto_notice_v1(r.user_id,'resident','offer:'||new.id,'عرض جديد من محلاتك المفضلة','فيه عرض جديد من نشاط أضفته للمفضلة. افتح التطبيق وشوف التفاصيل.','#offers-ui',greatest(now(),new.starts_at));end loop;
 return new;
end $$;
revoke all on function nargis_growth_private.favorite_offer_v1() from public,anon,authenticated;
create trigger growth_favorite_offer_v1 after insert or update of status on public.offers for each row execute function nargis_growth_private.favorite_offer_v1();
create function nargis_growth_private.ad_expiry_notices_v1() returns integer language plpgsql security definer set search_path='' as $$
declare r record;n integer:=0;
begin
 for r in select c.id,b.owner_id from public.ad_campaigns_v1 c join public.businesses b on b.id=c.business_id
 where c.enabled and c.approval_status='approved' and c.payment_status='confirmed' and c.starts_at<=now() and c.ends_at>now() and c.ends_at<=now()+interval '24 hours'
 and not exists(select 1 from public.smart_notice_inbox_v1 n where n.recipient_id=b.owner_id and n.app_role='business' and n.event_key='expiry:'||c.id)
 limit 300
 loop perform nargis_growth_private.auto_notice_v1(r.owner_id,'business','expiry:'||r.id,'إعلانك قرب ينتهي','باقي أقل من يوم على نهاية الحملة. راجع نتائجها وحدد التجديد.','#growth');n:=n+1;end loop;
 return n;
end $$;
revoke all on function nargis_growth_private.ad_expiry_notices_v1() from public,anon,authenticated;
-- Run only after worker initialization is verified. The minute tick invokes no Edge Function when idle.
select cron.schedule('nargis-smart-push-v1','* * * * *',$$select nargis_growth_private.kick_push_worker_v1();$$);
select cron.schedule('nargis-ad-expiry-v1','*/30 * * * *',$$select nargis_growth_private.ad_expiry_notices_v1();$$);
commit;
