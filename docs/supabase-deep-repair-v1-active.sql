CREATE OR REPLACE FUNCTION nargis_private.guard_reply_window()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin
 if tg_op='UPDATE' then
  if new.message is not distinct from old.message and new.price is not distinct from old.price and new.status not in ('pending','approved') then return new; end if;
 end if;
 perform 1 from public.community_posts p where p.id=new.post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') for share;
 if not found then raise exception 'request no longer active' using errcode='23514'; end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION nargis_private.notice_on_moderation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare recipient uuid; entity uuid; payload jsonb:=to_jsonb(new); biz uuid; post uuid; resident uuid;
begin
 if old.status is not distinct from new.status or new.status not in ('approved','rejected','suspended','resolved','dismissed') then return new; end if;
 entity:=coalesce(payload->>'id',payload->>'business_id')::uuid;
 biz:=(payload->>'business_id')::uuid; post:=(payload->>'post_id')::uuid;
 if tg_table_name='businesses' then recipient:=(payload->>'owner_id')::uuid;
 elsif tg_table_name='community_posts' then recipient:=(payload->>'author_id')::uuid;
 elsif tg_table_name='reports' then recipient:=(payload->>'reporter_id')::uuid;
 elsif biz is not null then select b.owner_id into recipient from public.businesses b where b.id=biz;
 elsif tg_table_name='entity_photos' and post is not null then select p.author_id into recipient from public.community_posts p where p.id=post;
 end if;
 if recipient is not null then insert into public.account_notices(recipient_id,entity_type,entity_id,new_status) values(recipient,tg_table_name,entity,new.status); end if;
 if tg_table_name='request_replies' and new.status='approved' then
  select p.author_id into resident from public.community_posts p join public.businesses b on b.id=biz where p.id=post and p.status='approved' and not p.closed and p.expires_at>now() and b.status='approved' and not b.paused;
  if resident is not null and resident is distinct from recipient then insert into public.account_notices(recipient_id,entity_type,entity_id,new_status) values(resident,'reply_received',post,'approved'); end if;
 end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION nargis_private.submit_business_rating(p_business_id uuid, p_stars integer, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); letters text;
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then raise exception 'verified account required' using errcode='42501'; end if;
 if exists(select 1 from nargis_private.account_controls c where c.user_id=uid and c.suspended) then raise exception 'account actions suspended' using errcode='42501'; end if;
 if p_stars is null or p_stars not between 1 and 5 or p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then raise exception 'invalid rating' using errcode='22023'; end if;
 letters:=regexp_replace(lower(normalize(btrim(p_reason),NFKC)),'[^[:alpha:]]','','g');
 if letters='' or (char_length(letters)>=5 and letters=repeat(left(letters,1),char_length(letters))) then raise exception 'invalid rating reason' using errcode='22023'; end if;
 if not exists(select 1 from public.businesses b where b.id=p_business_id and b.status='approved' and not b.paused and b.owner_id<>uid) then raise exception 'rating not allowed' using errcode='42501'; end if;
 insert into nargis_private.business_ratings(business_id,reviewer_id,stars,reason) values(p_business_id,uid,p_stars,btrim(p_reason))
 on conflict(business_id,reviewer_id) do update set stars=excluded.stars,reason=excluded.reason,updated_at=now();
 return true;
end $function$
;

create index if not exists account_control_audit_actor_idx on nargis_private.account_control_audit(actor_id);
create index if not exists account_control_audit_user_created_idx on nargis_private.account_control_audit(user_id,created_at desc);
create index if not exists business_ratings_reviewer_idx on nargis_private.business_ratings(reviewer_id);
create index if not exists owner_invitation_claimed_by_idx on nargis_private.owner_invitation(claimed_by);
create index if not exists phone_recovery_issued_by_idx on nargis_private.phone_recovery_v1(issued_by);
create index if not exists businesses_category_subcategory_fk_idx on public.businesses(category_id,subcategory_id);