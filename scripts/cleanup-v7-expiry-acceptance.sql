do $$declare n integer;begin
 n:=nargis_growth_private.ad_expiry_notices_v1();
 if n<>3 then raise exception 'expected 3 actual eligible insertions, got %',n;end if;
 if (select count(*) from public.smart_notice_inbox_v1 where recipient_id='20000000-0000-4000-8000-000000000002')<>3 then raise exception 'eligible account starved';end if;
 if (select count(*) from public.smart_notice_inbox_v1 where recipient_id='20000000-0000-4000-8000-000000000001')<>3 then raise exception 'capped account changed';end if;
 if nargis_growth_private.ad_expiry_notices_v1()<>0 then raise exception 'duplicate sweep reported new notices';end if;
end$$;
select 'PASS V7 expiry sweep counts real rows, skips daily-capped account, keeps cap and idempotency' as result;
