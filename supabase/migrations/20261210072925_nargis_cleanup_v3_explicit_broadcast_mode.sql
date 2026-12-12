CREATE OR REPLACE FUNCTION nargis_growth_private.broadcast_v2(p_audience text, p_area text, p_category text, p_title text, p_body text, p_sound boolean, p_destination text, p_send_at timestamp with time zone, p_preview boolean, p_purpose text, p_image_path text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 declare uid uuid:=auth.uid(); cid uuid; n integer; people integer;devices integer;
 begin
 if not nargis_growth_private.notice_can_send_v2() then raise exception 'broadcast permission required' using errcode='42501';end if;
 if p_preview is null then raise exception 'explicit preview or send decision required' using errcode='22023';end if;
 if p_audience is null or p_audience not in ('all','resident','business') or p_area is null or p_area not in ('all','n1','n2') or p_purpose is null or p_purpose not in ('general','marketing') or (p_category is not null and ((p_audience<>'business' and not(p_audience='resident' and p_purpose='marketing')) or not exists(select 1 from public.categories where id=p_category and business_enabled))) then raise exception 'invalid audience';end if;
 select count(*),count(distinct recipient_id) into n,people from nargis_growth_private.audience_v2(p_audience,p_area,p_category,p_purpose);
 select count(*) into devices from nargis_growth_private.push_subscriptions_v1 s join nargis_growth_private.audience_v2(p_audience,p_area,p_category,p_purpose) a on a.recipient_id=s.user_id and a.app_role=s.app_role;
 if p_preview then return jsonb_build_object('recipients',n,'people',people,'devices',devices);end if;
 if n=0 then raise exception 'empty audience';end if;
 if n>10000 then raise exception 'audience limit';end if;
 if p_send_at is null or p_send_at<now()-interval '1 minute' or p_send_at>now()+interval '30 days' then raise exception 'invalid schedule';end if;
 if p_image_path is not null and not exists(select 1 from nargis_growth_private.notice_images_v2 i join storage.objects o on o.bucket_id='nargis-notice-images-v2' and o.name=i.path where i.path=p_image_path and i.owner_id=uid) then raise exception 'image unavailable';end if;
 perform pg_advisory_xact_lock(20261210);
 if (select count(*) from public.smart_broadcasts_v1 where created_at>now()-interval '1 hour')>=3 then raise exception 'broadcast rate limit';end if;
 if exists(select 1 from public.smart_broadcasts_v1 where title=btrim(p_title) and body=btrim(p_body) and audience=p_audience and area=p_area and category_id is not distinct from p_category and purpose=p_purpose and created_at>now()-interval '1 hour') then raise exception 'duplicate broadcast';end if;
 insert into public.smart_broadcasts_v1(created_by,title,body,audience,area,category_id,sound,destination,send_at,recipient_count,purpose,image_path) values(uid,btrim(p_title),btrim(p_body),p_audience,p_area,p_category,p_sound,p_destination,greatest(p_send_at,now()),n,p_purpose,p_image_path) returning id into cid;
 insert into public.smart_notice_inbox_v1(recipient_id,app_role,broadcast_id,title,body,destination,sound,available_at,purpose,category_id,image_path)
 select recipient_id,app_role,cid,btrim(p_title),btrim(p_body),case when app_role='business' and p_destination in ('#home','#offers-ui') then '#mine' when app_role='resident' and p_destination in ('#mine','#growth') then '#home' else p_destination end,p_sound,greatest(p_send_at,now()),p_purpose,p_category,p_image_path from nargis_growth_private.audience_v2(p_audience,p_area,p_category,p_purpose);
 get diagnostics n=row_count;
 update public.smart_broadcasts_v1 set recipient_count=n where id=cid;
 return jsonb_build_object('id',cid,'recipients',n,'people',people,'devices',devices);
 end $function$
;
