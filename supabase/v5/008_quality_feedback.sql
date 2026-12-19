-- NARGIS QUALITY & FEEDBACK V1 — canonical migration mirrored for v5 acceptance.
-- Keep all reviewer identity and private feedback in the unexposed schema.
alter table nargis_private.business_ratings
  add column if not exists public_status text not null default 'private'
    check (public_status in ('private','pending','approved','rejected')),
  add column if not exists owner_reply text,
  add column if not exists owner_reply_at timestamptz;

alter table nargis_private.business_ratings drop constraint if exists business_ratings_reason_check;
alter table nargis_private.business_ratings add constraint business_ratings_reason_check check (reason = '' or char_length(btrim(reason)) between 3 and 500);

comment on column nargis_private.business_ratings.reason is
  'Private feedback visible only to the business owner and Nargis administrators.';
comment on column nargis_private.business_ratings.public_status is
  'Public comment moderation state; only approved feedback is eligible for public display.';
comment on column nargis_private.business_ratings.owner_reply is
  'Single immutable owner response; never replaces or edits the customer review.';

create or replace function nargis_private.submit_business_rating(p_business_id uuid,p_stars integer,p_reason text)
returns boolean language plpgsql security definer set search_path=''
as $function$
declare uid uuid:=auth.uid(); letters text; affected integer;
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then
   raise exception 'verified account required' using errcode='42501';
 end if;
 if exists(select 1 from nargis_private.account_controls c where c.user_id=uid and c.suspended) then
   raise exception 'account actions suspended' using errcode='42501';
 end if;
 if p_stars is null or p_stars not between 1 and 5 or char_length(coalesce(btrim(p_reason),''))>500 then
   raise exception 'invalid rating' using errcode='22023';
 end if;
 if nullif(btrim(coalesce(p_reason,'')),'') is not null then
   letters:=regexp_replace(lower(normalize(btrim(p_reason),NFKC)),'[^[:alpha:]]','','g');
   if letters='' or (char_length(letters)>=5 and letters=repeat(left(letters,1),char_length(letters))) then
     raise exception 'invalid rating reason' using errcode='22023';
   end if;
 end if;
 perform 1 from public.businesses b where b.id=p_business_id and b.status='approved' and not b.paused and b.owner_id<>uid for share;
 if not found then raise exception 'rating not allowed' using errcode='42501'; end if;
 insert into nargis_private.business_ratings(business_id,reviewer_id,stars,reason,public_status)
 values(p_business_id,uid,p_stars,coalesce(nullif(btrim(p_reason),''),''),'private')
 on conflict(business_id,reviewer_id) do nothing;
 get diagnostics affected=row_count;
 if affected=0 then raise exception 'rating already submitted' using errcode='23505'; end if;
 return true;
end $function$;

create or replace function nargis_private.reply_business_rating(p_business_id uuid,p_reviewer_id uuid,p_reply text)
returns boolean language plpgsql security definer set search_path=''
as $function$
declare uid uuid:=auth.uid(); affected integer;
begin
 if uid is null or char_length(btrim(coalesce(p_reply,''))) not between 2 and 500 then
   raise exception 'invalid reply' using errcode='22023';
 end if;
 update nargis_private.business_ratings r set owner_reply=btrim(p_reply),owner_reply_at=now()
 from public.businesses b
 where r.business_id=p_business_id and r.reviewer_id=p_reviewer_id
   and b.id=r.business_id and b.owner_id=uid and r.owner_reply is null;
 get diagnostics affected=row_count;
 if affected=0 then raise exception 'reply not allowed or already submitted' using errcode='42501'; end if;
 insert into public.moderation_audit(actor_id,entity_type,entity_id,previous_status,new_status)
 values(uid,'business_rating_reply',p_business_id::text||':'||p_reviewer_id::text,'unanswered','replied');
 return true;
end $function$;

create or replace function nargis_private.moderate_business_rating(p_business_id uuid,p_reviewer_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path=''
as $function$
declare uid uuid:=auth.uid(); affected integer; old_status text;
begin
 if uid is null or not exists(select 1 from public.admin_members a where a.user_id=uid) then
   raise exception 'admin required' using errcode='42501';
 end if;
 if p_status not in ('approved','rejected','private') then
   raise exception 'invalid moderation state' using errcode='22023';
 end if;
 select r.public_status into old_status from nargis_private.business_ratings r
 where r.business_id=p_business_id and r.reviewer_id=p_reviewer_id and r.public_status in ('private','pending') for update;
 if old_status is null then raise exception 'review not pending' using errcode='40001'; end if;
 update nargis_private.business_ratings set public_status=p_status where business_id=p_business_id and reviewer_id=p_reviewer_id;
 get diagnostics affected=row_count;
 if affected=0 then raise exception 'review not pending' using errcode='40001'; end if;
 insert into public.moderation_audit(actor_id,entity_type,entity_id,previous_status,new_status)
 values(uid,'business_rating',p_business_id::text||':'||p_reviewer_id::text,old_status,p_status);
 return true;
end $function$;


-- Expand the authenticated private feedback view with opaque reviewer IDs and
-- moderation/reply state. These fields are never exposed by the public comment RPC.
drop function if exists public.business_rating_feedback(uuid,integer);
drop function if exists nargis_private.business_rating_feedback(uuid,integer);
create function nargis_private.business_rating_feedback(p_business_id uuid,p_offset integer)
returns table(business_id uuid,business_name text,reviewer_id uuid,stars smallint,reason text,public_status text,owner_reply text,owner_reply_at timestamptz,updated_at timestamptz)
language plpgsql stable security definer set search_path=''
as $function$
declare uid uuid:=auth.uid(); is_admin boolean;
begin
 if uid is null then raise exception 'authentication required' using errcode='42501'; end if;
 select exists(select 1 from public.admin_members a where a.user_id=uid) into is_admin;
 if not is_admin and (p_business_id is null or not exists(select 1 from public.businesses b where b.id=p_business_id and b.owner_id=uid)) then
  raise exception 'feedback not allowed' using errcode='42501';
 end if;
 return query
 select r.business_id,b.name,r.reviewer_id,r.stars,r.reason,r.public_status,r.owner_reply,r.owner_reply_at,r.updated_at
 from nargis_private.business_ratings r join public.businesses b on b.id=r.business_id
 where (p_business_id is null or r.business_id=p_business_id) and (is_admin or b.owner_id=uid)
 order by r.updated_at desc,r.business_id,r.reviewer_id
 limit 25 offset greatest(0,least(coalesce(p_offset,0),10000));
end $function$;
revoke all on function nargis_private.business_rating_feedback(uuid,integer) from public,anon,authenticated;
grant execute on function nargis_private.business_rating_feedback(uuid,integer) to authenticated;
create function public.business_rating_feedback(p_business_id uuid default null,p_offset integer default 0)
returns table(business_id uuid,business_name text,reviewer_id uuid,stars smallint,reason text,public_status text,owner_reply text,owner_reply_at timestamptz,updated_at timestamptz)
language sql stable security invoker set search_path=''
as $function$ select * from nargis_private.business_rating_feedback(p_business_id,p_offset) $function$;
revoke all on function public.business_rating_feedback(uuid,integer) from public,anon,authenticated;
grant execute on function public.business_rating_feedback(uuid,integer) to authenticated;

create or replace function nargis_private.business_rating_quality_metrics(p_business_id uuid default null)
returns table(business_id uuid,business_name text,total_reviews bigint,average_stars numeric,low_reviews bigint,pending_comments bigint,approved_comments bigint)
language plpgsql stable security definer set search_path=''
as $function$
declare uid uuid:=auth.uid(); is_admin boolean;
begin
 if uid is null then raise exception 'authentication required' using errcode='42501'; end if;
 select exists(select 1 from public.admin_members a where a.user_id=uid) into is_admin;
 if not is_admin and (p_business_id is null or not exists(select 1 from public.businesses b where b.id=p_business_id and b.owner_id=uid)) then
  raise exception 'metrics not allowed' using errcode='42501';
 end if;
 return query
 select b.id,b.name,count(r.reviewer_id),round(avg(r.stars),1),
  count(r.reviewer_id) filter(where r.stars<=2),
  count(r.reviewer_id) filter(where nullif(btrim(r.reason),'') is not null and r.public_status in ('private','pending')),
  count(r.reviewer_id) filter(where r.public_status='approved' and nullif(btrim(r.reason),'') is not null)
 from public.businesses b left join nargis_private.business_ratings r on r.business_id=b.id
 where (p_business_id is null or b.id=p_business_id) and (is_admin or b.owner_id=uid)
 group by b.id,b.name order by count(r.reviewer_id) filter(where r.stars<=2) desc,b.name;
end $function$;
revoke all on function nargis_private.business_rating_quality_metrics(uuid) from public,anon,authenticated;
grant execute on function nargis_private.business_rating_quality_metrics(uuid) to authenticated;
create function public.business_rating_quality_metrics(p_business_id uuid default null)
returns table(business_id uuid,business_name text,total_reviews bigint,average_stars numeric,low_reviews bigint,pending_comments bigint,approved_comments bigint)
language sql stable security invoker set search_path=''
as $function$ select * from nargis_private.business_rating_quality_metrics(p_business_id) $function$;
revoke all on function public.business_rating_quality_metrics(uuid) from public,anon,authenticated;
grant execute on function public.business_rating_quality_metrics(uuid) to authenticated;

create or replace function nargis_rating_internal.business_rating_public_comments(p_business_id uuid,p_limit integer default 20)
returns table(business_id uuid,business_name text,stars smallint,comment text,owner_reply text,updated_at timestamptz)
language sql stable security definer set search_path=''
as $function$
 select r.business_id,b.name,r.stars,r.reason,r.owner_reply,r.updated_at
 from nargis_private.business_ratings r join public.businesses b on b.id=r.business_id
 where r.business_id=p_business_id and r.public_status='approved'
   and b.status='approved' and not b.paused and nullif(btrim(r.reason),'') is not null
 order by r.updated_at desc limit greatest(0,least(coalesce(p_limit,20),50))
$function$;

create or replace function public.business_rating_public_comments(p_business_id uuid,p_limit integer default 20)
returns table(business_id uuid,business_name text,stars smallint,comment text,owner_reply text,updated_at timestamptz)
language sql stable security definer set search_path=''
as $function$ select * from nargis_rating_internal.business_rating_public_comments(p_business_id,p_limit) $function$;

create or replace function public.reply_business_rating(p_business_id uuid,p_reviewer_id uuid,p_reply text)
returns boolean language sql security invoker set search_path=''
as $function$ select nargis_private.reply_business_rating(p_business_id,p_reviewer_id,p_reply) $function$;

create or replace function public.moderate_business_rating(p_business_id uuid,p_reviewer_id uuid,p_status text)
returns boolean language sql security invoker set search_path=''
as $function$ select nargis_private.moderate_business_rating(p_business_id,p_reviewer_id,p_status) $function$;

revoke all on function public.business_rating_public_comments(uuid,integer) from public,anon,authenticated;
revoke all on function public.reply_business_rating(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.moderate_business_rating(uuid,uuid,text) from public,anon,authenticated;
revoke all on function nargis_private.reply_business_rating(uuid,uuid,text) from public,anon,authenticated;
revoke all on function nargis_private.moderate_business_rating(uuid,uuid,text) from public,anon,authenticated;
revoke all on function nargis_rating_internal.business_rating_public_comments(uuid,integer) from public,anon,authenticated;
grant execute on function public.business_rating_public_comments(uuid,integer) to anon,authenticated;
grant execute on function public.reply_business_rating(uuid,uuid,text) to authenticated;
grant execute on function public.moderate_business_rating(uuid,uuid,text) to authenticated;
grant usage on schema nargis_private to authenticated;
grant execute on function nargis_private.reply_business_rating(uuid,uuid,text) to authenticated;
grant execute on function nargis_private.moderate_business_rating(uuid,uuid,text) to authenticated;
