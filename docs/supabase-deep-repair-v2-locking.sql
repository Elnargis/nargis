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
 perform 1 from public.businesses b where b.id=new.business_id and b.status='approved' and not b.paused for share;
 if not found then raise exception 'business no longer active' using errcode='23514'; end if;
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
 perform 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null for share;
 if not found then raise exception 'verified account required' using errcode='42501'; end if;
 if exists(select 1 from nargis_private.account_controls c where c.user_id=uid and c.suspended) then raise exception 'account actions suspended' using errcode='42501'; end if;
 if p_stars is null or p_stars not between 1 and 5 or p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then raise exception 'invalid rating' using errcode='22023'; end if;
 letters:=regexp_replace(lower(normalize(btrim(p_reason),NFKC)),'[^[:alpha:]]','','g');
 if letters='' or (char_length(letters)>=5 and letters=repeat(left(letters,1),char_length(letters))) then raise exception 'invalid rating reason' using errcode='22023'; end if;
 perform 1 from public.businesses b where b.id=p_business_id and b.status='approved' and not b.paused and b.owner_id<>uid for share;
 if not found then raise exception 'rating not allowed' using errcode='42501'; end if;
 insert into nargis_private.business_ratings(business_id,reviewer_id,stars,reason) values(p_business_id,uid,p_stars,btrim(p_reason))
 on conflict(business_id,reviewer_id) do update set stars=excluded.stars,reason=excluded.reason,updated_at=now();
 return true;
end $function$
;