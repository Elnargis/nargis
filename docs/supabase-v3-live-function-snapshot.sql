-- Exact live function definitions from approved staging for isolated concurrency tests only.
CREATE OR REPLACE FUNCTION nargis_private.apply_loyalty_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare goal integer; current_balance integer;
begin
 select m.balance,p.target into current_balance,goal from public.loyalty_members m join public.loyalty_programs p on p.id=m.program_id join public.businesses b on b.id=p.business_id where m.id=new.member_id and p.status='approved' and b.status='approved' and b.owner_id=auth.uid() for update of m;
 if not found then raise exception 'invalid loyalty membership'; end if;
 new.delta:=case when new.action='stamp' then 1 else -goal end;
 if current_balance+new.delta<0 then raise exception 'insufficient stamps'; end if;
 update public.loyalty_members set balance=balance+new.delta where id=new.member_id;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION nargis_private.change_post_lifecycle(p_post uuid, p_action text, p_revision bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;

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

CREATE OR REPLACE FUNCTION nargis_private.post_lifetime(p_kind text)
 RETURNS interval
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select case p_kind when 'urgent_service' then interval '1 day' when 'request' then interval '7 days' when 'news' then interval '14 days' when 'lost' then interval '30 days' when 'found' then interval '30 days' when 'used' then interval '30 days' when 'job' then interval '30 days' when 'initiative' then interval '30 days' else interval '7 days' end
$function$
;

CREATE OR REPLACE FUNCTION nargis_private.set_account_control(p_user uuid, p_suspended boolean, p_reason text, p_revision bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare target_email text; old_revision bigint; old_state boolean;
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members a where a.user_id=auth.uid()) then raise exception 'not authorized' using errcode='42501'; end if;
 if p_user is null or p_user=auth.uid() or p_suspended is null or p_revision is null or p_revision<0 or p_reason is null or char_length(trim(p_reason)) not between 5 and 500 then raise exception 'invalid decision'; end if;
 select lower(u.email) into target_email from auth.users u where u.id=p_user for update;
 if not found or exists(select 1 from public.admin_members a where a.user_id=p_user) or exists(select 1 from nargis_private.owner_invitation i where i.email=target_email) then raise exception 'protected account' using errcode='42501'; end if;
 select c.revision,c.suspended into old_revision,old_state from nargis_private.account_controls c where c.user_id=p_user;
 if coalesce(old_revision,0)<>p_revision or coalesce(old_state,false)=p_suspended then return false; end if;
 insert into nargis_private.account_controls(user_id,suspended,reason,revision) values(p_user,p_suspended,trim(p_reason),1)
 on conflict(user_id) do update set suspended=excluded.suspended,reason=excluded.reason,revision=account_controls.revision+1,changed_at=now();
 insert into nargis_private.account_control_audit(user_id,actor_id,suspended,reason) values(p_user,auth.uid(),p_suspended,trim(p_reason));
 return true;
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

CREATE OR REPLACE FUNCTION nargis_private.sync_group_count()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if tg_op='INSERT' then
 update public.group_campaigns g set joined_count=joined_count+1 where g.id=new.campaign_id and g.status='approved' and g.ends_at>now() and exists(select 1 from public.businesses b where b.id=g.business_id and b.status='approved');
 if not found then raise exception 'campaign unavailable'; end if; return new;
 else
 update public.group_campaigns set joined_count=joined_count-1 where id=old.campaign_id; return old;
 end if;
end $function$
;