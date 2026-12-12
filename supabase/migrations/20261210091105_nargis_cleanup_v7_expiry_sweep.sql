CREATE OR REPLACE FUNCTION nargis_growth_private.ad_expiry_notices_v1()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record;n integer:=0;
begin
 if not pg_try_advisory_xact_lock(20261210,7) then return 0;end if;
 for r in select c.id,b.owner_id from public.ad_campaigns_v1 c join public.businesses b on b.id=c.business_id
 where c.enabled and c.approval_status='approved' and c.payment_status='confirmed' and c.starts_at<=now() and c.ends_at>now() and c.ends_at<=now()+interval '24 hours'
 and not exists(select 1 from public.smart_notice_inbox_v1 n where n.recipient_id=b.owner_id and n.app_role='business' and n.event_key='expiry:'||c.id)
 and (select count(*) from public.smart_notice_inbox_v1 n where n.recipient_id=b.owner_id and n.app_role='business' and n.event_key is not null and timezone('Africa/Cairo',n.available_at)::date=timezone('Africa/Cairo',now())::date)<3
 order by c.ends_at,c.id
 limit 300
 loop
  perform pg_advisory_xact_lock(hashtextextended(r.owner_id::text||':business',1));
  if exists(select 1 from public.smart_notice_inbox_v1 x where x.recipient_id=r.owner_id and x.app_role='business' and x.event_key='expiry:'||r.id) then continue;end if;
  perform nargis_growth_private.auto_notice_v1(r.owner_id,'business','expiry:'||r.id,'إعلانك قرب ينتهي','باقي أقل من يوم على نهاية الحملة. راجع نتائجها وحدد التجديد.','#growth');if exists(select 1 from public.smart_notice_inbox_v1 x where x.recipient_id=r.owner_id and x.app_role='business' and x.event_key='expiry:'||r.id) then n:=n+1;end if;
 end loop;
 return n;
end $function$
;
