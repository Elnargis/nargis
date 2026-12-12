-- Applied to isolated Nargis staging and verified by transactional authorization tests.
create table nargis_private.business_ratings (
 business_id uuid not null references public.businesses(id) on delete cascade,
 reviewer_id uuid not null references auth.users(id) on delete cascade,
 stars smallint not null check (stars between 1 and 5),
 reason text not null check (char_length(btrim(reason)) between 3 and 500),
 updated_at timestamptz not null default now(),
 primary key(business_id,reviewer_id)
);
alter table nargis_private.business_ratings enable row level security;
revoke all on nargis_private.business_ratings from public,anon,authenticated;
create function public.business_rating_summary(p_business_id uuid)
returns table(average_stars numeric,rating_count bigint)
language sql stable security definer set search_path='' as $$
 select round(avg(r.stars),1),count(r.stars)
 from public.businesses b left join nargis_private.business_ratings r on r.business_id=b.id
 where b.id=p_business_id and b.status='approved' and not b.paused
 having count(b.id)>0
$$;
revoke all on function public.business_rating_summary(uuid) from public,anon,authenticated;
grant execute on function public.business_rating_summary(uuid) to anon,authenticated;
create function nargis_private.submit_business_rating(p_business_id uuid,p_stars integer,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then raise exception 'verified account required' using errcode='42501'; end if;
 if p_stars is null or p_stars not between 1 and 5 or p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then raise exception 'invalid rating' using errcode='22023'; end if;
 if not exists(select 1 from public.businesses b where b.id=p_business_id and b.status='approved' and not b.paused and b.owner_id<>uid) then raise exception 'rating not allowed' using errcode='42501'; end if;
 insert into nargis_private.business_ratings(business_id,reviewer_id,stars,reason) values(p_business_id,uid,p_stars,btrim(p_reason))
 on conflict(business_id,reviewer_id) do update set stars=excluded.stars,reason=excluded.reason,updated_at=now();
 return true;
end $$;
revoke all on function nargis_private.submit_business_rating(uuid,integer,text) from public,anon,authenticated;
grant execute on function nargis_private.submit_business_rating(uuid,integer,text) to authenticated;
create function public.submit_business_rating(p_business_id uuid,p_stars integer,p_reason text)
returns boolean language sql security invoker set search_path='' as $$ select nargis_private.submit_business_rating(p_business_id,p_stars,p_reason) $$;
revoke all on function public.submit_business_rating(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.submit_business_rating(uuid,integer,text) to authenticated;
create function nargis_private.business_rating_feedback(p_business_id uuid,p_offset integer)
returns table(business_id uuid,business_name text,stars smallint,reason text,updated_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); is_admin boolean;
begin
 if uid is null then raise exception 'authentication required' using errcode='42501'; end if;
 select exists(select 1 from public.admin_members a where a.user_id=uid) into is_admin;
 if not is_admin and (p_business_id is null or not exists(select 1 from public.businesses b where b.id=p_business_id and b.owner_id=uid)) then raise exception 'feedback not allowed' using errcode='42501'; end if;
 return query select r.business_id,b.name,r.stars,r.reason,r.updated_at from nargis_private.business_ratings r join public.businesses b on b.id=r.business_id
 where (p_business_id is null or r.business_id=p_business_id) and (is_admin or b.owner_id=uid)
 order by r.updated_at desc,r.business_id,r.reviewer_id limit 25 offset greatest(0,least(coalesce(p_offset,0),10000));
end $$;
revoke all on function nargis_private.business_rating_feedback(uuid,integer) from public,anon,authenticated;
grant execute on function nargis_private.business_rating_feedback(uuid,integer) to authenticated;
create function public.business_rating_feedback(p_business_id uuid default null,p_offset integer default 0)
returns table(business_id uuid,business_name text,stars smallint,reason text,updated_at timestamptz)
language sql stable security invoker set search_path='' as $$ select * from nargis_private.business_rating_feedback(p_business_id,p_offset) $$;
revoke all on function public.business_rating_feedback(uuid,integer) from public,anon,authenticated;
grant execute on function public.business_rating_feedback(uuid,integer) to authenticated;
