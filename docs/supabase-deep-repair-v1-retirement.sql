-- Remove only retired, inaccessible functions; retain the historical table and the HTTP 410 edge compatibility endpoint.
drop function public.claim_phone_recovery_v1(text) restrict;
drop function public.finish_phone_recovery_v1(text,uuid) restrict;
drop function public.issue_phone_recovery_v1(text,boolean) restrict;
drop function nargis_private.claim_phone_recovery_v1(text) restrict;
drop function nargis_private.finish_phone_recovery_v1(text,uuid) restrict;
drop function nargis_private.issue_phone_recovery_v1(text,boolean) restrict;
drop function nargis_private.guard_phone_auth_v1() restrict;