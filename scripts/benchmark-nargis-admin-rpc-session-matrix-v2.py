#!/usr/bin/env python3
"""Isolated PostgreSQL 17 session matrix for authenticated NARGIS admin/business RPCs.
All identities and rows are synthetic. No Supabase connection is used.
"""
import os, json
from pathlib import Path
from datetime import datetime, timezone
import psycopg

DSN=os.environ["DATABASE_URL"]
OUT=Path(os.environ.get("BENCHMARK_OUTPUT","artifacts/nargis-admin-rpc-session-matrix-v2.json"))
ADMIN="51000000-0000-0000-0000-000000000001"
TARGET="51000000-0000-0000-0000-000000000009"
OWNER="51000000-0000-0000-0000-000000000010"
CLAIMANT="51000000-0000-0000-0000-000000000011"
CLAIM_SESSION="52000000-0000-0000-0000-000000000011"
OWNER_SESSION="52000000-0000-0000-0000-000000000010"
SESSION="52000000-0000-0000-0000-000000000001"
OTHER_SESSION="52000000-0000-0000-0000-000000000009"
BIZ="53000000-0000-0000-0000-000000000001"
OWN_BIZ="53000000-0000-0000-0000-000000000002"
TRIAL_REQUEST="54000000-0000-0000-0000-000000000001"
TRIAL_CAMPAIGN="55000000-0000-0000-0000-000000000001"

DDL=r"""
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA nargis_private;
CREATE SCHEMA nargis_growth_private;
CREATE SCHEMA nargis_ads_private;
CREATE SCHEMA nargis_rating_internal;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('request.jwt.claim.role',true),'') $$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text NOT NULL,email_confirmed_at timestamptz,banned_until timestamptz,created_at timestamptz DEFAULT now());
CREATE TABLE auth.identities(user_id uuid NOT NULL,provider text NOT NULL);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL,not_after timestamptz);
CREATE TABLE public.admin_members(user_id uuid PRIMARY KEY);
ALTER TABLE public.admin_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_self_read ON public.admin_members FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
CREATE TABLE nargis_private.account_controls(
 user_id uuid PRIMARY KEY,suspended boolean NOT NULL DEFAULT false,suspended_until timestamptz,
 deleted_at timestamptz,deleted_reason text,reason text,revision bigint NOT NULL DEFAULT 0,
 changed_at timestamptz DEFAULT now(),auth_sync_pending boolean NOT NULL DEFAULT false,
 auth_ban_managed boolean NOT NULL DEFAULT false,auth_ban_previous_until timestamptz
);
CREATE TABLE nargis_private.owner_invitation(singleton boolean PRIMARY KEY,claimed_by uuid,claimed_at timestamptz,email text NOT NULL);
CREATE TABLE nargis_private.admin_access_requests_v5(
 user_id uuid PRIMARY KEY,state text NOT NULL,requested_at timestamptz DEFAULT now(),decided_at timestamptz,
 decided_by uuid,reason text,revision bigint NOT NULL DEFAULT 1
);
CREATE TABLE nargis_private.admin_access_audit_v5(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,user_id uuid,actor_id uuid,action text,reason text);
CREATE TABLE nargis_growth_private.notification_permissions_v2(
 user_id uuid PRIMARY KEY,can_manage boolean NOT NULL DEFAULT false,can_send boolean NOT NULL DEFAULT false
);
INSERT INTO nargis_growth_private.notification_permissions_v2(user_id,can_manage,can_send)
VALUES ('51000000-0000-0000-0000-000000000001',true,true),
 ('51000000-0000-0000-0000-000000000009',false,false);
CREATE TABLE nargis_private.admin_control_audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id uuid,target_type text,target_id uuid,
 action text,reason text,before_state jsonb,after_state jsonb,created_at timestamptz DEFAULT now()
);
CREATE TABLE nargis_private.account_control_audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,user_id uuid,actor_id uuid,suspended boolean,reason text,created_at timestamptz DEFAULT now()
);
INSERT INTO nargis_private.admin_control_audit(actor_id,target_type,target_id,action,reason) VALUES
 ('51000000-0000-0000-0000-000000000001','account','51000000-0000-0000-0000-000000000009','fixture','synthetic audit row');
CREATE TABLE public.businesses(
 id uuid PRIMARY KEY,owner_id uuid NOT NULL,status text NOT NULL,review_revision bigint NOT NULL DEFAULT 1,
 admin_paused boolean NOT NULL DEFAULT false,admin_paused_until timestamptz,admin_pause_reason text,
 admin_deleted_at timestamptz,admin_deleted_by uuid,admin_deleted_reason text,
 admin_deleted_previous_status text,admin_deleted_previous_paused boolean,
 admin_deleted_previous_admin_paused boolean,admin_deleted_previous_admin_paused_until timestamptz,
 paused boolean NOT NULL DEFAULT false,review_reason text,name text NOT NULL,created_at timestamptz DEFAULT now()
);
CREATE TABLE public.business_verifications(business_id uuid PRIMARY KEY,status text,review_revision bigint NOT NULL DEFAULT 0);
CREATE TABLE public.verification_details(business_id uuid PRIMARY KEY,method text NOT NULL,note text NOT NULL,updated_at timestamptz DEFAULT now());
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
 ('51000000-0000-0000-0000-000000000001','abdelrahmanalaaegy@gmail.com',now()),
 ('51000000-0000-0000-0000-000000000009','target-admin@example.test',now()),
 ('51000000-0000-0000-0000-000000000010','business-owner@example.test',now()),
 ('51000000-0000-0000-0000-000000000011','first-owner@example.test',now());
INSERT INTO auth.identities VALUES
 ('51000000-0000-0000-0000-000000000001','google'),
 ('51000000-0000-0000-0000-000000000009','google'),
 ('51000000-0000-0000-0000-000000000011','google');
INSERT INTO auth.sessions VALUES
 ('52000000-0000-0000-0000-000000000001','51000000-0000-0000-0000-000000000001',NULL),
 ('52000000-0000-0000-0000-000000000009','51000000-0000-0000-0000-000000000009',NULL);
INSERT INTO public.admin_members VALUES ('51000000-0000-0000-0000-000000000001');
INSERT INTO nargis_private.owner_invitation VALUES (true,'51000000-0000-0000-0000-000000000001',now(),'abdelrahmanalaaegy@gmail.com');
INSERT INTO public.businesses(id,owner_id,status,name) VALUES
 ('53000000-0000-0000-0000-000000000001','51000000-0000-0000-0000-000000000010','approved','admin-control fixture'),
 ('53000000-0000-0000-0000-000000000002','51000000-0000-0000-0000-000000000001','approved','owner-pause fixture');

CREATE FUNCTION nargis_private.is_account_access_allowed(p_user uuid,p_session uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT p_user IS NOT NULL AND p_session IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM nargis_private.account_controls c WHERE c.user_id=p_user AND
  (c.auth_sync_pending OR c.deleted_at IS NOT NULL OR (c.suspended AND (c.suspended_until IS NULL OR c.suspended_until>now()))))
 AND EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_user AND (u.banned_until IS NULL OR u.banned_until<=now()))
 AND EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_user AND (s.not_after IS NULL OR s.not_after>now()))
$$;
CREATE FUNCTION nargis_private.v5_verified_google(p_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_uid AND u.email_confirmed_at IS NOT NULL
 AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google')
 AND NOT EXISTS(SELECT 1 FROM nargis_private.account_controls c WHERE c.user_id=u.id
  AND (c.deleted_at IS NOT NULL OR (c.suspended AND (c.suspended_until IS NULL OR c.suspended_until>now()))))
) $$;
CREATE FUNCTION nargis_private.v5_is_super_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM nargis_private.owner_invitation i
 JOIN auth.users u ON u.id=i.claimed_by JOIN public.admin_members a ON a.user_id=u.id
 WHERE i.singleton AND i.claimed_at IS NOT NULL AND u.id=auth.uid()
 AND lower(u.email)=i.email AND i.email='abdelrahmanalaaegy@gmail.com'
 AND nargis_private.v5_verified_google(u.id))
$$;
CREATE FUNCTION nargis_private.require_active_actor() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM nargis_private.account_controls c
  WHERE c.user_id=auth.uid() AND (c.auth_sync_pending OR c.deleted_at IS NOT NULL
   OR (c.suspended AND (c.suspended_until IS NULL OR c.suspended_until>now())))) THEN
  RAISE EXCEPTION 'account actions suspended' USING ERRCODE='42501';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER business_active_actor_guard BEFORE INSERT OR UPDATE OR DELETE ON public.businesses
FOR EACH ROW EXECUTE FUNCTION nargis_private.require_active_actor();
CREATE TRIGGER verification_active_actor_guard BEFORE INSERT OR UPDATE OR DELETE ON public.verification_details
FOR EACH ROW EXECUTE FUNCTION nargis_private.require_active_actor();
CREATE FUNCTION nargis_private.guard_business_admin_control_fields() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE is_super boolean;
BEGIN
 IF auth.uid() IS NULL THEN RETURN NEW; END IF;
 is_super:=nargis_private.v5_is_super_admin();
 IF is_super THEN RETURN NEW; END IF;
 IF NEW.admin_paused IS DISTINCT FROM OLD.admin_paused OR NEW.admin_paused_until IS DISTINCT FROM OLD.admin_paused_until
  OR NEW.admin_pause_reason IS DISTINCT FROM OLD.admin_pause_reason OR NEW.admin_deleted_at IS DISTINCT FROM OLD.admin_deleted_at
  OR NEW.admin_deleted_by IS DISTINCT FROM OLD.admin_deleted_by OR NEW.admin_deleted_reason IS DISTINCT FROM OLD.admin_deleted_reason THEN
  RAISE EXCEPTION 'administrative business controls are read-only' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER business_admin_control_fields_guard BEFORE UPDATE ON public.businesses
FOR EACH ROW EXECUTE FUNCTION nargis_private.guard_business_admin_control_fields();

-- SECURITY DEFINER implementations copied in substance from the active migrations.
CREATE FUNCTION nargis_private.set_business_control_v1(p_business uuid,p_action text,p_reason text,p_until timestamptz,p_revision bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.businesses%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT nargis_private.v5_is_super_admin() THEN RAISE EXCEPTION 'super admin required' USING ERRCODE='42501'; END IF;
 IF p_business IS NULL OR p_action IS NULL OR p_action NOT IN ('pause','resume','delete','restore')
  OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 5 AND 500 OR p_revision IS NULL OR p_revision<1 THEN
  RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023'; END IF;
 SELECT * INTO b FROM public.businesses WHERE id=p_business FOR UPDATE;
 IF NOT FOUND OR b.review_revision<>p_revision THEN RETURN false; END IF;
 IF p_action='pause' THEN UPDATE public.businesses SET admin_paused=true,admin_paused_until=p_until,admin_pause_reason=btrim(p_reason) WHERE id=p_business;
 ELSIF p_action='resume' THEN UPDATE public.businesses SET admin_paused=false,admin_paused_until=NULL,admin_pause_reason=NULL WHERE id=p_business;
 ELSIF p_action='delete' THEN UPDATE public.businesses SET admin_deleted_at=now(),admin_deleted_by=auth.uid(),admin_deleted_reason=btrim(p_reason),status='suspended',paused=true WHERE id=p_business;
 ELSE UPDATE public.businesses SET admin_deleted_at=NULL,admin_deleted_by=NULL,admin_deleted_reason=NULL,status='approved',paused=false WHERE id=p_business;
 END IF;
 RETURN true;
END $$;
CREATE FUNCTION public.set_business_control_v1(p_business uuid,p_action text,p_reason text,p_until timestamptz,p_revision bigint)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT nargis_private.set_business_control_v1(p_business,p_action,p_reason,p_until,p_revision) $$;

CREATE FUNCTION nargis_private.set_admin_role_v1(p_user uuid,p_granted boolean,p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target_email text; owner_uid uuid; had_admin boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT nargis_private.v5_is_super_admin() THEN RAISE EXCEPTION 'super admin required' USING ERRCODE='42501'; END IF;
 IF p_user IS NULL OR p_user=auth.uid() OR p_granted IS NULL OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023'; END IF;
 SELECT claimed_by INTO owner_uid FROM nargis_private.owner_invitation WHERE singleton FOR UPDATE;
 SELECT lower(email) INTO target_email FROM auth.users WHERE id=p_user FOR UPDATE;
 IF NOT FOUND OR p_user=owner_uid OR EXISTS(SELECT 1 FROM nargis_private.owner_invitation WHERE email=target_email) THEN RAISE EXCEPTION 'protected account' USING ERRCODE='42501'; END IF;
 IF p_granted AND NOT nargis_private.v5_verified_google(p_user) THEN RAISE EXCEPTION 'target not eligible' USING ERRCODE='42501'; END IF;
 SELECT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=p_user) INTO had_admin;
 IF had_admin=p_granted THEN RETURN false; END IF;
 IF p_granted THEN INSERT INTO public.admin_members(user_id) VALUES(p_user) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM public.admin_members WHERE user_id=p_user; END IF;
 RETURN true;
END $$;
CREATE FUNCTION public.set_admin_role_v1(p_user uuid,p_granted boolean,p_reason text)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT nargis_private.set_admin_role_v1(p_user,p_granted,p_reason) $$;

CREATE FUNCTION nargis_private.set_account_control_v2(p_user uuid,p_suspended boolean,p_reason text,p_revision bigint,p_suspended_until timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target_email text; old_revision bigint; old_state boolean; old_until timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT nargis_private.v5_is_super_admin() THEN RAISE EXCEPTION 'super admin required' USING ERRCODE='42501'; END IF;
 IF p_user IS NULL OR p_user=auth.uid() OR p_suspended IS NULL OR p_revision IS NULL OR p_revision<0 OR p_reason IS NULL
  OR char_length(btrim(p_reason)) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023'; END IF;
 SELECT lower(u.email) INTO target_email FROM auth.users u WHERE u.id=p_user FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM public.admin_members a WHERE a.user_id=p_user)
  OR EXISTS(SELECT 1 FROM nargis_private.owner_invitation i WHERE i.email=target_email OR i.claimed_by=p_user) THEN RAISE EXCEPTION 'protected account' USING ERRCODE='42501'; END IF;
 SELECT c.revision,c.suspended,c.suspended_until INTO old_revision,old_state,old_until FROM nargis_private.account_controls c WHERE c.user_id=p_user FOR UPDATE;
 IF coalesce(old_revision,0)<>p_revision OR (coalesce(old_state,false)=p_suspended AND old_until IS NOT DISTINCT FROM p_suspended_until) THEN RETURN false; END IF;
 INSERT INTO nargis_private.account_controls(user_id,suspended,suspended_until,reason,revision)
 VALUES(p_user,p_suspended,p_suspended_until,btrim(p_reason),1)
 ON CONFLICT(user_id) DO UPDATE SET suspended=excluded.suspended,suspended_until=excluded.suspended_until,reason=excluded.reason,revision=nargis_private.account_controls.revision+1,changed_at=now();
 RETURN true;
END $$;
CREATE FUNCTION public.set_account_control_v2(p_user uuid,p_suspended boolean,p_reason text,p_revision bigint,p_suspended_until timestamptz)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT nargis_private.set_account_control_v2(p_user,p_suspended,p_reason,p_revision,p_suspended_until) $$;

CREATE FUNCTION nargis_private.set_account_deleted_v1(p_user uuid,p_deleted boolean,p_reason text,p_revision bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target_email text; old_revision bigint; old_deleted timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT nargis_private.v5_is_super_admin() THEN RAISE EXCEPTION 'super admin required' USING ERRCODE='42501'; END IF;
 IF p_user IS NULL OR p_user=auth.uid() OR p_deleted IS NULL OR p_revision IS NULL OR p_revision<0 OR p_reason IS NULL
  OR char_length(btrim(p_reason)) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023'; END IF;
 SELECT lower(u.email) INTO target_email FROM auth.users u WHERE u.id=p_user FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM public.admin_members a WHERE a.user_id=p_user)
  OR EXISTS(SELECT 1 FROM nargis_private.owner_invitation i WHERE i.email=target_email OR i.claimed_by=p_user) THEN RAISE EXCEPTION 'protected account' USING ERRCODE='42501'; END IF;
 SELECT c.revision,c.deleted_at INTO old_revision,old_deleted FROM nargis_private.account_controls c WHERE c.user_id=p_user FOR UPDATE;
 IF coalesce(old_revision,0)<>p_revision OR (old_deleted IS NOT NULL)=p_deleted THEN RETURN false; END IF;
 INSERT INTO nargis_private.account_controls(user_id,suspended,reason,revision,deleted_at,deleted_reason)
 VALUES(p_user,false,btrim(p_reason),1,case when p_deleted then now() else null end,case when p_deleted then btrim(p_reason) else null end)
 ON CONFLICT(user_id) DO UPDATE SET deleted_at=case when p_deleted then now() else null end,deleted_reason=case when p_deleted then btrim(p_reason) else null end,
 reason=btrim(p_reason),revision=nargis_private.account_controls.revision+1,changed_at=now();
 RETURN true;
END $$;
CREATE FUNCTION public.set_account_deleted_v1(p_user uuid,p_deleted boolean,p_reason text,p_revision bigint)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT nargis_private.set_account_deleted_v1(p_user,p_deleted,p_reason,p_revision) $$;


CREATE FUNCTION nargis_private.set_account_control(p_user uuid,p_suspended boolean,p_reason text,p_revision bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target_email text; old_revision bigint; old_state boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.admin_members a WHERE a.user_id=auth.uid()) THEN
  RAISE EXCEPTION 'not authorized' USING ERRCODE='42501';
 END IF;
 IF p_user IS NULL OR p_user=auth.uid() OR p_suspended IS NULL OR p_revision IS NULL OR p_revision<0
  OR p_reason IS NULL OR char_length(trim(p_reason)) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'invalid decision'; END IF;
 SELECT lower(u.email) INTO target_email FROM auth.users u WHERE u.id=p_user FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM public.admin_members a WHERE a.user_id=p_user)
  OR EXISTS(SELECT 1 FROM nargis_private.owner_invitation i WHERE i.email=target_email) THEN
  RAISE EXCEPTION 'protected account' USING ERRCODE='42501';
 END IF;
 SELECT c.revision,c.suspended INTO old_revision,old_state FROM nargis_private.account_controls c WHERE c.user_id=p_user;
 IF coalesce(old_revision,0)<>p_revision OR coalesce(old_state,false)=p_suspended THEN RETURN false; END IF;
 INSERT INTO nargis_private.account_controls(user_id,suspended,reason,revision)
 VALUES(p_user,p_suspended,trim(p_reason),1)
 ON CONFLICT(user_id) DO UPDATE SET suspended=excluded.suspended,reason=excluded.reason,
 revision=nargis_private.account_controls.revision+1,changed_at=now();
 INSERT INTO nargis_private.account_control_audit(user_id,actor_id,suspended,reason)
 VALUES(p_user,auth.uid(),p_suspended,trim(p_reason));
 RETURN true;
END $$;
CREATE FUNCTION public.set_account_control(p_user uuid,p_suspended boolean,p_reason text,p_revision bigint)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT nargis_private.set_account_control(p_user,p_suspended,p_reason,p_revision) $$;

CREATE FUNCTION nargis_private.account_control_history(p_user uuid,p_offset integer)
RETURNS TABLE(suspended boolean,reason text,created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.admin_members a WHERE a.user_id=auth.uid()) THEN
  RAISE EXCEPTION 'not authorized' USING ERRCODE='42501';
 END IF;
 IF p_user IS NULL OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 240000 THEN RAISE EXCEPTION 'invalid query'; END IF;
 RETURN QUERY SELECT a.suspended,a.reason,a.created_at FROM nargis_private.account_control_audit a
 WHERE a.user_id=p_user ORDER BY a.created_at DESC,a.id DESC LIMIT 25 OFFSET p_offset;
END $$;
CREATE FUNCTION public.account_control_history(p_user uuid,p_offset integer)
RETURNS TABLE(suspended boolean,reason text,created_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT * FROM nargis_private.account_control_history(p_user,p_offset) $$;

CREATE FUNCTION nargis_private.begin_account_auth_control_v1(
 p_action text,p_user uuid,p_reason text,p_revision bigint,p_suspended_until timestamptz,p_current_banned_until timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE changed boolean; c nargis_private.account_controls%ROWTYPE; is_restricted boolean; restriction_until timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT nargis_private.v5_is_super_admin() THEN RAISE EXCEPTION 'super admin required' USING ERRCODE='42501'; END IF;
 IF p_action NOT IN ('suspend','unsuspend','archive','restore','sync') OR p_user IS NULL OR p_user=auth.uid()
  OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 5 AND 500
  OR (p_action='suspend' AND p_suspended_until IS NOT NULL AND p_suspended_until<=now())
  OR (p_action<>'suspend' AND p_suspended_until IS NOT NULL)
  OR (p_current_banned_until IS NOT NULL AND p_current_banned_until<=now()) THEN
  RAISE EXCEPTION 'invalid account auth control request' USING ERRCODE='22023';
 END IF;
 IF p_action='sync' THEN
  SELECT * INTO c FROM nargis_private.account_controls WHERE user_id=p_user FOR UPDATE;
  IF NOT FOUND OR NOT c.auth_sync_pending OR c.revision<>p_revision THEN RETURN jsonb_build_object('ok',false,'code','no_pending_sync'); END IF;
 ELSE
  IF p_action IN ('suspend','unsuspend') THEN
   changed:=nargis_private.set_account_control_v2(p_user,p_action='suspend',p_reason,p_revision,
    CASE WHEN p_action='suspend' THEN p_suspended_until ELSE NULL END);
  ELSE
   changed:=nargis_private.set_account_deleted_v1(p_user,p_action='archive',p_reason,p_revision);
  END IF;
  IF NOT changed THEN RETURN jsonb_build_object('ok',false,'code','stale_or_unchanged'); END IF;
  SELECT * INTO c FROM nargis_private.account_controls WHERE user_id=p_user FOR UPDATE;
  IF NOT c.auth_ban_managed THEN
   UPDATE nargis_private.account_controls SET auth_ban_managed=true,auth_ban_previous_until=p_current_banned_until
   WHERE user_id=p_user RETURNING * INTO c;
  END IF;
 END IF;
 UPDATE nargis_private.account_controls SET auth_sync_pending=true WHERE user_id=p_user RETURNING * INTO c;
 is_restricted:=c.deleted_at IS NOT NULL OR (c.suspended AND (c.suspended_until IS NULL OR c.suspended_until>now()));
 restriction_until:=CASE WHEN c.deleted_at IS NOT NULL OR (c.suspended AND c.suspended_until IS NULL) THEN NULL
  WHEN c.suspended AND c.suspended_until>now() THEN c.suspended_until ELSE NULL END;
 RETURN jsonb_build_object('ok',true,'user_id',p_user,'action',p_action,'revision',c.revision,
  'is_restricted',is_restricted,'restriction_until',restriction_until,
  'previous_banned_until',c.auth_ban_previous_until,'auth_sync_pending',true);
END $$;

CREATE FUNCTION public.begin_account_auth_control_v1(
 p_action text,p_user uuid,p_reason text,p_revision bigint,p_suspended_until timestamptz,p_current_banned_until timestamptz)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT nargis_private.begin_account_auth_control_v1(p_action,p_user,p_reason,p_revision,p_suspended_until,p_current_banned_until) $$;

CREATE FUNCTION nargis_private.admin_accounts_control_v2(p_query text,p_offset integer)
RETURNS TABLE(user_id uuid,email text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT nargis_private.v5_is_super_admin() THEN RAISE EXCEPTION 'super admin required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT u.id,u.email FROM auth.users u ORDER BY u.created_at DESC,u.id LIMIT 25 OFFSET greatest(0,p_offset);
END $$;
CREATE FUNCTION public.admin_accounts_control_v2(p_query text,p_offset integer)
RETURNS TABLE(user_id uuid,email text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM nargis_private.admin_accounts_control_v2(p_query,p_offset) $$;
CREATE FUNCTION public.admin_accounts_control_v1(p_query text,p_offset integer)
RETURNS TABLE(user_id uuid,email text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM nargis_private.admin_accounts_control_v2(p_query,p_offset) $$;

CREATE FUNCTION nargis_private.admin_accounts(p_query text,p_offset integer)
RETURNS TABLE(user_id uuid,email text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.admin_members a WHERE a.user_id=auth.uid()) THEN RAISE EXCEPTION 'not authorized' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT u.id,u.email FROM auth.users u ORDER BY u.created_at DESC,u.id LIMIT 25 OFFSET greatest(0,p_offset);
END $$;
CREATE FUNCTION public.admin_accounts(p_query text,p_offset integer)
RETURNS TABLE(user_id uuid,email text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM nargis_private.admin_accounts(p_query,p_offset) $$;

CREATE FUNCTION nargis_private.admin_businesses_control_v1(p_query text,p_offset integer)
RETURNS TABLE(business_id uuid,name text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT nargis_private.v5_is_super_admin() THEN RAISE EXCEPTION 'super admin required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT b.id,b.name FROM public.businesses b ORDER BY b.created_at DESC,b.id LIMIT 25 OFFSET greatest(0,p_offset);
END $$;
CREATE FUNCTION public.admin_businesses_control_v1(p_query text,p_offset integer)
RETURNS TABLE(business_id uuid,name text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM nargis_private.admin_businesses_control_v1(p_query,p_offset) $$;

CREATE FUNCTION nargis_private.admin_control_audit_v1(p_offset integer,p_target_type text DEFAULT NULL,p_target_id uuid DEFAULT NULL)
RETURNS TABLE(id bigint,action text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT nargis_private.v5_is_super_admin() THEN RAISE EXCEPTION 'super admin required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT a.id,a.action FROM nargis_private.admin_control_audit a ORDER BY a.created_at DESC,a.id DESC LIMIT 50 OFFSET greatest(0,p_offset);
END $$;
CREATE FUNCTION public.admin_control_audit_v1(p_offset integer,p_target_type text DEFAULT NULL,p_target_id uuid DEFAULT NULL)
RETURNS TABLE(id bigint,action text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM nargis_private.admin_control_audit_v1(p_offset,p_target_type,p_target_id) $$;

CREATE FUNCTION nargis_private.v5_admin_access_list(p_offset integer DEFAULT 0)
RETURNS TABLE(user_id uuid,state text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT nargis_private.v5_is_super_admin() THEN RAISE EXCEPTION 'super admin required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT r.user_id,r.state FROM nargis_private.admin_access_requests_v5 r ORDER BY r.requested_at DESC LIMIT 100 OFFSET greatest(0,p_offset);
END $$;
CREATE FUNCTION public.v5_admin_access_list(p_offset integer DEFAULT 0)
RETURNS TABLE(user_id uuid,state text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM nargis_private.v5_admin_access_list(p_offset) $$;


CREATE FUNCTION nargis_growth_private.notice_permissions_read_v2()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE send_allowed boolean; manage_allowed boolean; members jsonb:='[]';
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=auth.uid()) THEN
  RAISE EXCEPTION 'admin required' USING ERRCODE='42501';
 END IF;
 SELECT can_send,can_manage INTO send_allowed,manage_allowed FROM nargis_growth_private.notification_permissions_v2 WHERE user_id=auth.uid();
 IF coalesce(manage_allowed,false) THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.user_id,'can_send',coalesce(n.can_send,false),'can_manage',coalesce(n.can_manage,false)) ORDER BY a.user_id),'[]')
  INTO members FROM public.admin_members a LEFT JOIN nargis_growth_private.notification_permissions_v2 n ON n.user_id=a.user_id;
 END IF;
 RETURN jsonb_build_object('can_send',coalesce(send_allowed,false),'can_manage',coalesce(manage_allowed,false),'members',members);
END $$;
CREATE FUNCTION public.notice_permissions_read_v2()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT nargis_growth_private.notice_permissions_read_v2() $$;

CREATE FUNCTION nargis_growth_private.notice_permission_set_v2(p_user uuid,p_send boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM nargis_growth_private.notification_permissions_v2 WHERE user_id=auth.uid() AND can_manage) THEN
  RAISE EXCEPTION 'permission manager required' USING ERRCODE='42501';
 END IF;
 IF p_send IS NULL OR NOT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=p_user) THEN
  RAISE EXCEPTION 'invalid admin';
 END IF;
 IF NOT p_send AND EXISTS(SELECT 1 FROM nargis_growth_private.notification_permissions_v2 WHERE user_id=p_user AND can_manage) THEN
  RAISE EXCEPTION 'manager must retain sending access';
 END IF;
 INSERT INTO nargis_growth_private.notification_permissions_v2(user_id,can_send)
 VALUES(p_user,p_send) ON CONFLICT(user_id) DO UPDATE SET can_send=excluded.can_send;
 RETURN true;
END $$;
CREATE FUNCTION public.notice_permission_set_v2(p_user uuid,p_send boolean)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT nargis_growth_private.notice_permission_set_v2(p_user,p_send) $$;


CREATE TABLE public.ad_trial_policy_v2(singleton boolean PRIMARY KEY,enabled boolean NOT NULL,duration_days integer NOT NULL,max_awards integer NOT NULL);
CREATE TABLE public.ad_requests_v1(
 id uuid PRIMARY KEY,trial_requested boolean NOT NULL,status text NOT NULL,quoted_price numeric,
 preferred_days integer NOT NULL,business_id uuid NOT NULL,requester_id uuid NOT NULL
);
CREATE TABLE public.ad_campaigns_v1(
 id uuid PRIMARY KEY,business_id uuid NOT NULL,enabled boolean NOT NULL,approval_status text NOT NULL,
 starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL
);
INSERT INTO public.ad_trial_policy_v2 VALUES(true,true,7,5);
INSERT INTO public.ad_requests_v1 VALUES
 ('54000000-0000-0000-0000-000000000001',true,'accepted',0,5,'53000000-0000-0000-0000-000000000001','51000000-0000-0000-0000-000000000009');
INSERT INTO public.ad_campaigns_v1 VALUES
 ('55000000-0000-0000-0000-000000000001','53000000-0000-0000-0000-000000000001',false,'draft',now(),now()+interval '4 days');
CREATE TABLE nargis_growth_private.trial_awards_v2(
 request_id uuid PRIMARY KEY,campaign_id uuid NOT NULL UNIQUE,business_id uuid NOT NULL,requester_id uuid NOT NULL,
 duration_days integer NOT NULL,activated boolean NOT NULL DEFAULT false
);
CREATE FUNCTION nargis_growth_private.claim_trial_v2(p_request uuid,p_campaign uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.ad_requests_v1%ROWTYPE;p public.ad_trial_policy_v2%ROWTYPE;c public.ad_campaigns_v1%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=auth.uid()) THEN
  RAISE EXCEPTION 'admin required' USING ERRCODE='42501';
 END IF;
 PERFORM pg_advisory_xact_lock(2026121002);
 SELECT * INTO p FROM public.ad_trial_policy_v2 WHERE singleton;
 SELECT * INTO r FROM public.ad_requests_v1 WHERE id=p_request FOR UPDATE;
 SELECT * INTO c FROM public.ad_campaigns_v1 WHERE id=p_campaign;
 IF NOT p.enabled OR r.id IS NULL OR NOT r.trial_requested OR r.status<>'accepted'
  OR r.quoted_price IS DISTINCT FROM 0 OR r.preferred_days>p.duration_days OR c.id IS NULL
  OR c.business_id<>r.business_id OR c.enabled OR c.approval_status<>'draft'
  OR c.ends_at-c.starts_at>make_interval(days=>r.preferred_days) THEN
  RAISE EXCEPTION 'trial not eligible';
 END IF;
 IF (SELECT count(*) FROM nargis_growth_private.trial_awards_v2)>=p.max_awards THEN
  RAISE EXCEPTION 'trial allocation exhausted';
 END IF;
 INSERT INTO nargis_growth_private.trial_awards_v2(request_id,campaign_id,business_id,requester_id,duration_days)
 VALUES(r.id,c.id,r.business_id,r.requester_id,r.preferred_days);
END $$;

CREATE TABLE nargis_growth_private.push_subscriptions_v1(user_id uuid,app_role text);
INSERT INTO nargis_growth_private.push_subscriptions_v1 VALUES('51000000-0000-0000-0000-000000000009','resident');
CREATE FUNCTION nargis_growth_private.notice_can_send_v2()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM nargis_growth_private.notification_permissions_v2 WHERE user_id=auth.uid() AND can_send)
$$;
CREATE FUNCTION nargis_growth_private.audience_v2(p_audience text,p_area text,p_category text,p_purpose text)
RETURNS TABLE(recipient_id uuid,app_role text) LANGUAGE sql STABLE AS $$
 SELECT '51000000-0000-0000-0000-000000000009'::uuid,'resident'::text
$$;
CREATE FUNCTION nargis_growth_private.broadcast_v2(
 p_audience text,p_area text,p_category text,p_title text,p_body text,p_sound boolean,p_destination text,
 p_send_at timestamptz,p_preview boolean,p_purpose text,p_image_path text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer; people integer; devices integer;
BEGIN
 IF NOT nargis_growth_private.notice_can_send_v2() THEN RAISE EXCEPTION 'broadcast permission required' USING ERRCODE='42501'; END IF;
 IF p_audience NOT IN ('all','resident','business') OR p_area NOT IN ('all','n1','n2')
  OR p_purpose NOT IN ('general','marketing') THEN RAISE EXCEPTION 'invalid audience'; END IF;
 SELECT count(*),count(DISTINCT recipient_id) INTO n,people FROM nargis_growth_private.audience_v2(p_audience,p_area,p_category,p_purpose);
 SELECT count(*) INTO devices FROM nargis_growth_private.push_subscriptions_v1 s
 JOIN nargis_growth_private.audience_v2(p_audience,p_area,p_category,p_purpose) a
 ON a.recipient_id=s.user_id AND a.app_role=s.app_role;
 IF p_preview THEN RETURN jsonb_build_object('recipients',n,'people',people,'devices',devices); END IF;
 RAISE EXCEPTION 'fixture permits preview only';
END $$;
CREATE FUNCTION public.smart_broadcast_v2(
 p_audience text,p_area text,p_category text DEFAULT NULL,p_title text DEFAULT '',p_body text DEFAULT '',
 p_sound boolean DEFAULT true,p_destination text DEFAULT '#notices',p_send_at timestamptz DEFAULT now(),
 p_preview boolean DEFAULT true,p_purpose text DEFAULT 'general',p_image_path text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT nargis_growth_private.broadcast_v2(p_audience,p_area,p_category,p_title,p_body,p_sound,p_destination,p_send_at,p_preview,p_purpose,p_image_path)
$$;

CREATE FUNCTION nargis_private.submit_verification(p_business uuid,p_method text,p_note text,p_revision bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old_status text; old_revision bigint;
BEGIN
 IF auth.uid() IS NULL OR EXISTS(SELECT 1 FROM nargis_private.account_controls c WHERE c.user_id=auth.uid() AND c.suspended) THEN
  RAISE EXCEPTION 'not authorized' USING ERRCODE='42501';
 END IF;
 IF p_method IS NULL OR p_method NOT IN ('public_contact','public_store','professional_reference')
  OR p_note IS NULL OR char_length(trim(p_note)) NOT BETWEEN 10 AND 500 OR p_revision IS NULL THEN
  RAISE EXCEPTION 'invalid evidence';
 END IF;
 PERFORM 1 FROM public.businesses b WHERE b.id=p_business AND b.owner_id=auth.uid()
  AND b.status='approved' AND NOT b.paused FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not authorized' USING ERRCODE='42501'; END IF;
 SELECT v.status,v.review_revision INTO old_status,old_revision FROM public.business_verifications v
 WHERE v.business_id=p_business FOR UPDATE;
 IF coalesce(old_revision,0)<>p_revision OR (old_status IS NOT NULL AND old_status NOT IN ('pending','rejected')) THEN RETURN false; END IF;
 INSERT INTO public.verification_details(business_id,method,note) VALUES(p_business,p_method,trim(p_note))
 ON CONFLICT(business_id) DO UPDATE SET method=excluded.method,note=excluded.note,updated_at=now();
 IF old_status IS NULL THEN INSERT INTO public.business_verifications(business_id) VALUES(p_business);
 ELSE UPDATE public.business_verifications SET status='pending' WHERE business_id=p_business; END IF;
 RETURN true;
END $$;
CREATE FUNCTION nargis_private.v5_decide_admin(p_user uuid,p_action text,p_reason text,p_revision bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); owner_uid uuid; r nargis_private.admin_access_requests_v5%ROWTYPE; target_state text;
BEGIN
 IF NOT nargis_private.v5_is_super_admin() THEN RAISE EXCEPTION 'super admin required' USING ERRCODE='42501'; END IF;
 SELECT claimed_by INTO owner_uid FROM nargis_private.owner_invitation WHERE singleton FOR UPDATE;
 IF NOT nargis_private.v5_is_super_admin() OR p_user IS NULL OR p_user=owner_uid OR p_user=uid THEN RAISE EXCEPTION 'protected owner' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('approve','reject','revoke') OR p_revision IS NULL OR p_revision<1 THEN RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023'; END IF;
 IF p_action IN ('reject','revoke') AND char_length(btrim(coalesce(p_reason,''))) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'reason required' USING ERRCODE='22023'; END IF;
 SELECT * INTO r FROM nargis_private.admin_access_requests_v5 WHERE user_id=p_user FOR UPDATE;
 IF NOT FOUND OR r.revision<>p_revision THEN RETURN false; END IF;
 IF p_action IN ('approve','reject') AND r.state<>'pending' THEN RETURN false; END IF;
 IF p_action='approve' THEN
  IF NOT nargis_private.v5_verified_google(p_user) THEN RAISE EXCEPTION 'target not eligible' USING ERRCODE='42501'; END IF;
  INSERT INTO public.admin_members(user_id) VALUES(p_user) ON CONFLICT DO NOTHING; target_state:='approved';
 ELSIF p_action='reject' THEN
  IF EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=p_user) THEN RETURN false; END IF; target_state:='rejected';
 ELSE
  IF r.state<>'approved' THEN RETURN false; END IF; DELETE FROM public.admin_members WHERE user_id=p_user; target_state:='revoked';
 END IF;
 UPDATE nargis_private.admin_access_requests_v5 SET state=target_state,decided_at=now(),decided_by=uid,
  reason=case when p_action='approve' then null else btrim(p_reason) end,revision=revision+1 WHERE user_id=p_user;
 INSERT INTO nargis_private.admin_access_audit_v5(user_id,actor_id,action,reason) VALUES(p_user,uid,p_action,case when p_action='approve' then null else btrim(p_reason) end);
 RETURN true;
END $$;
CREATE FUNCTION public.v5_decide_admin(p_user uuid,p_action text,p_reason text,p_revision bigint)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT nargis_private.v5_decide_admin(p_user,p_action,p_reason,p_revision) $$;

CREATE FUNCTION nargis_private.set_business_pause(p_business uuid,p_paused boolean,p_revision bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR p_paused IS NULL THEN RAISE EXCEPTION 'not authorized' USING ERRCODE='42501'; END IF;
 UPDATE public.businesses SET paused=p_paused WHERE id=p_business AND owner_id=auth.uid() AND status='approved'
  AND review_revision=p_revision AND paused IS DISTINCT FROM p_paused;
 RETURN FOUND;
END $$;
CREATE FUNCTION public.set_business_pause(p_business uuid,p_paused boolean,p_revision bigint)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT nargis_private.set_business_pause(p_business,p_paused,p_revision) $$;

CREATE FUNCTION nargis_private.claim_first_admin() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid();
BEGIN
 IF uid IS NULL THEN RETURN false; END IF;
 UPDATE nargis_private.owner_invitation i SET claimed_by=uid,claimed_at=now()
 WHERE i.singleton AND i.claimed_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.admin_members)
 AND EXISTS(SELECT 1 FROM auth.users u WHERE u.id=uid AND lower(u.email)=i.email AND u.email_confirmed_at IS NOT NULL);
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.admin_members(user_id) VALUES(uid) ON CONFLICT DO NOTHING; RETURN true;
END $$;
CREATE FUNCTION public.claim_first_admin() RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT nargis_private.claim_first_admin() $$;

-- API-equivalent grants from the migrations.
GRANT USAGE ON SCHEMA auth,nargis_private,nargis_growth_private TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid(),auth.jwt(),auth.role(),nargis_private.is_account_access_allowed(uuid,uuid),
 nargis_private.v5_verified_google(uuid),nargis_private.v5_is_super_admin(),
 nargis_private.set_business_control_v1(uuid,text,text,timestamptz,bigint),
 nargis_private.set_admin_role_v1(uuid,boolean,text),
 nargis_private.set_account_control_v2(uuid,boolean,text,bigint,timestamptz),
 nargis_private.set_account_deleted_v1(uuid,boolean,text,bigint),
 nargis_private.set_account_control(uuid,boolean,text,bigint),nargis_private.account_control_history(uuid,integer),
 nargis_private.begin_account_auth_control_v1(text,uuid,text,bigint,timestamptz,timestamptz),
 nargis_private.v5_decide_admin(uuid,text,text,bigint),nargis_private.submit_verification(uuid,text,text,bigint),
 nargis_growth_private.notice_permission_set_v2(uuid,boolean),nargis_growth_private.notice_permissions_read_v2(),
 nargis_growth_private.claim_trial_v2(uuid,uuid),nargis_growth_private.broadcast_v2(text,text,text,text,text,boolean,text,timestamptz,boolean,text,text),
 nargis_private.admin_accounts_control_v2(text,integer),nargis_private.admin_accounts(text,integer),
 nargis_private.admin_businesses_control_v1(text,integer),nargis_private.admin_control_audit_v1(integer,text,uuid),nargis_private.v5_admin_access_list(integer),
 nargis_private.set_business_pause(uuid,boolean,bigint),nargis_private.claim_first_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_business_control_v1(uuid,text,text,timestamptz,bigint),
 public.set_admin_role_v1(uuid,boolean,text),
 public.set_account_control_v2(uuid,boolean,text,bigint,timestamptz),
 public.set_account_deleted_v1(uuid,boolean,text,bigint),public.set_account_control(uuid,boolean,text,bigint),public.account_control_history(uuid,integer),
 public.begin_account_auth_control_v1(text,uuid,text,bigint,timestamptz,timestamptz),
 public.admin_accounts_control_v1(text,integer),public.admin_accounts_control_v2(text,integer),public.admin_accounts(text,integer),
 public.admin_businesses_control_v1(text,integer),public.admin_control_audit_v1(integer,text,uuid),public.v5_admin_access_list(integer),
 public.v5_decide_admin(uuid,text,text,bigint),public.notice_permission_set_v2(uuid,boolean),public.notice_permissions_read_v2(),
 public.smart_broadcast_v2(text,text,text,text,text,boolean,text,timestamptz,boolean,text,text),
 public.set_business_pause(uuid,boolean,bigint),public.claim_first_admin() TO authenticated;
GRANT SELECT(user_id) ON public.admin_members TO authenticated;
GRANT SELECT,INSERT,DELETE ON public.admin_members TO authenticated;
GRANT SELECT,UPDATE ON public.businesses TO authenticated;

CREATE TABLE nargis_private.definer_probe_effects(
 rpc text NOT NULL, actor_id uuid, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION nargis_private._record_definer_probe(p_rpc text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 INSERT INTO nargis_private.definer_probe_effects(rpc,actor_id) VALUES(p_rpc,auth.uid());
 RETURN true;
END $probe$;
REVOKE ALL ON FUNCTION nargis_private._record_definer_probe(text) FROM PUBLIC,anon,authenticated;

ALTER TABLE public.ad_campaigns_v1
 ADD COLUMN title text NOT NULL DEFAULT 'fixture campaign',
 ADD COLUMN placements text[] NOT NULL DEFAULT ARRAY['home'],
 ADD COLUMN target_kind text NOT NULL DEFAULT 'business',
 ADD COLUMN target_value text NOT NULL DEFAULT 'fixture',
 ADD COLUMN topics text[] NOT NULL DEFAULT '{}',
 ADD COLUMN keywords text[] NOT NULL DEFAULT '{}',
 ADD COLUMN areas text[] NOT NULL DEFAULT '{}',
 ADD COLUMN payment_status text NOT NULL DEFAULT 'paid',
 ADD COLUMN priority integer NOT NULL DEFAULT 0,
 ADD COLUMN quality numeric NOT NULL DEFAULT 1,
 ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE public.ad_creatives_v1(id uuid PRIMARY KEY,campaign_id uuid NOT NULL,media_type text NOT NULL);
CREATE TABLE public.ad_bookings_v1(id uuid PRIMARY KEY,campaign_id uuid NOT NULL,agreed_amount numeric,received_amount numeric,status text,confirmed_at timestamptz,currency text);
CREATE TABLE public.ad_daily_stats_v1(campaign_id uuid PRIMARY KEY,impressions bigint NOT NULL DEFAULT 0,clicks bigint NOT NULL DEFAULT 0);
CREATE TABLE public.smart_broadcasts_v1(id uuid PRIMARY KEY);
CREATE TABLE public.smart_notice_inbox_v1(id uuid PRIMARY KEY,broadcast_id uuid,is_read boolean NOT NULL DEFAULT false,opened_at timestamptz);
CREATE TABLE nargis_growth_private.push_delivery_audit_v2(id uuid PRIMARY KEY,broadcast_id uuid,state text NOT NULL);
CREATE TABLE nargis_growth_private.notice_images_v2(path text PRIMARY KEY,owner_id uuid NOT NULL);
CREATE TABLE nargis_private.business_ratings(
 business_id uuid,reviewer_id uuid,stars smallint,reason text,public_status text,owner_reply text,owner_reply_at timestamptz,updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.moderation_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id uuid,entity_type text,entity_id text,previous_status text,new_status text);
CREATE TABLE public.community_posts(id uuid PRIMARY KEY,owner_id uuid,status text,revision bigint DEFAULT 1);

CREATE FUNCTION nargis_growth_private.accept_quote_v1(p_id uuid,p_price numeric)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('accept_quote_v1');
END $probe$;
CREATE FUNCTION nargis_growth_private.merchant_demand_v2(p_business uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 PERFORM nargis_private._record_definer_probe('merchant_demand_v2'); RETURN jsonb_build_object('ok',true);
END $probe$;
CREATE FUNCTION nargis_growth_private.merchant_search_interest_v2(p_business uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 PERFORM nargis_private._record_definer_probe('merchant_search_interest_v2'); RETURN jsonb_build_object('ok',true);
END $probe$;
CREATE FUNCTION nargis_growth_private.push_register_v1(p_role text,p_endpoint text,p_p256dh text,p_auth text,p_enable boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('push_register_v1');
END $probe$;
CREATE FUNCTION nargis_growth_private.open_smart_notice_v2(p_id uuid,p_role text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('open_smart_notice_v2');
END $probe$;
CREATE FUNCTION nargis_growth_private.reserve_notice_image_v2(p_mime text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 PERFORM nargis_private._record_definer_probe('reserve_notice_image_v2'); RETURN 'fixture-image';
END $probe$;

CREATE FUNCTION nargis_private.merchant_metrics(p_business uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 PERFORM nargis_private._record_definer_probe('merchant_metrics'); RETURN jsonb_build_object('ok',true);
END $probe$;
CREATE FUNCTION nargis_private.change_post_lifecycle(p_post uuid,p_action text,p_revision bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('change_post_lifecycle');
END $probe$;
CREATE FUNCTION nargis_private.can_appeal(t text,k uuid,r bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('can_appeal');
END $probe$;
CREATE FUNCTION nargis_private.submit_business_rating(p_business_id uuid,p_stars integer,p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('submit_business_rating');
END $probe$;
CREATE FUNCTION nargis_private.business_rating_feedback(p_business_id uuid,p_offset integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 PERFORM nargis_private._record_definer_probe('business_rating_feedback'); RETURN jsonb_build_object('ok',true);
END $probe$;
CREATE FUNCTION nargis_private.business_rating_quality_metrics(p_business_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 PERFORM nargis_private._record_definer_probe('business_rating_quality_metrics'); RETURN jsonb_build_object('ok',true);
END $probe$;
CREATE FUNCTION nargis_private.v5_request_admin()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 PERFORM nargis_private._record_definer_probe('v5_request_admin'); RETURN 'pending';
END $probe$;
CREATE FUNCTION nargis_private.v5_admin_access_status()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 PERFORM nargis_private._record_definer_probe('v5_admin_access_status'); RETURN 'pending';
END $probe$;

CREATE FUNCTION nargis_private.reply_business_rating(p_business_id uuid,p_reviewer_id uuid,p_reply text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('reply_business_rating');
END $probe$;
CREATE FUNCTION nargis_private.moderate_business_rating(p_business_id uuid,p_reviewer_id uuid,p_status text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('moderate_business_rating');
END $probe$;
CREATE FUNCTION nargis_growth_private.record_search_interest_v2(p_topics text[],p_area text,p_session uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('record_search_interest_v2');
END $probe$;
CREATE FUNCTION nargis_ads_private.record_ad_event_v1(p_campaign_id uuid,p_placement text,p_event text,p_session uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('record_ad_event_v1');
END $probe$;
REVOKE ALL ON FUNCTION nargis_growth_private.record_search_interest_v2(text[],text,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_ads_private.record_ad_event_v1(uuid,text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA nargis_growth_private,nargis_ads_private,nargis_rating_internal TO anon,authenticated;
GRANT EXECUTE ON FUNCTION nargis_growth_private.record_search_interest_v2(text[],text,uuid),
 nargis_ads_private.record_ad_event_v1(uuid,text,text,uuid) TO anon,authenticated;
CREATE FUNCTION public.record_search_interest_v2(p_topics text[],p_area text,p_session uuid)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $probe$
 SELECT nargis_growth_private.record_search_interest_v2(p_topics,p_area,p_session)
$probe$;
REVOKE ALL ON FUNCTION public.record_search_interest_v2(text[],text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_search_interest_v2(text[],text,uuid) TO anon,authenticated;

CREATE FUNCTION nargis_growth_private.record_personal_search_interest_v1(p_topics text[],p_source_kind text,p_source_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN nargis_private._record_definer_probe('record_personal_search_interest_v1');
END $probe$;

REVOKE ALL ON FUNCTION nargis_growth_private.accept_quote_v1(uuid,numeric) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.merchant_demand_v2(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.merchant_search_interest_v2(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.push_register_v1(text,text,text,text,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.open_smart_notice_v2(uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.reserve_notice_image_v2(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_private.merchant_metrics(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_private.change_post_lifecycle(uuid,text,bigint) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_private.can_appeal(text,uuid,bigint) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_private.submit_business_rating(uuid,integer,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_private.business_rating_feedback(uuid,integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_private.business_rating_quality_metrics(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_private.v5_request_admin() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_private.v5_admin_access_status() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_private.reply_business_rating(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_private.moderate_business_rating(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.record_personal_search_interest_v1(text[],text,uuid) FROM PUBLIC,anon,authenticated;

GRANT EXECUTE ON FUNCTION nargis_growth_private.accept_quote_v1(uuid,numeric),
 nargis_growth_private.merchant_demand_v2(uuid),nargis_growth_private.merchant_search_interest_v2(uuid),
 nargis_growth_private.push_register_v1(text,text,text,text,boolean),nargis_growth_private.open_smart_notice_v2(uuid,text),
 nargis_growth_private.reserve_notice_image_v2(text),nargis_private.merchant_metrics(uuid),
 nargis_private.change_post_lifecycle(uuid,text,bigint),nargis_private.can_appeal(text,uuid,bigint),
 nargis_private.submit_business_rating(uuid,integer,text),nargis_private.business_rating_feedback(uuid,integer),
 nargis_private.business_rating_quality_metrics(uuid),nargis_private.v5_request_admin(),

 nargis_private.v5_admin_access_status() TO authenticated;

CREATE FUNCTION nargis_private.admin_queue_counts_fast_v1()
RETURNS TABLE(entity_type text,total bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN QUERY SELECT 'businesses'::text,0::bigint;
END $probe$;
CREATE FUNCTION public.admin_set_app_section_visibility(p_section_id text,p_enabled boolean,p_expected_revision bigint)
RETURNS TABLE(id text,name text,is_enabled boolean,revision bigint,updated_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 PERFORM nargis_private._record_definer_probe('admin_set_app_section_visibility');
 RETURN QUERY SELECT p_section_id,'Home'::text,p_enabled,p_expected_revision+1,now();
END $probe$;
CREATE FUNCTION public.get_business_directory_sections(p_business_id uuid)
RETURNS TABLE(section_id text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 RETURN QUERY SELECT 'home'::text;
END $probe$;
CREATE FUNCTION public.save_business_directory_sections(p_business_id uuid,p_section_ids text[])
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $probe$
BEGIN
 PERFORM nargis_private._record_definer_probe('save_business_directory_sections');
 RETURN cardinality(p_section_ids);
END $probe$;

CREATE FUNCTION nargis_growth_private.broadcast_v1(p_audience text,p_area text,p_category text,p_title text,p_body text,p_sound boolean,p_destination text,p_send_at timestamptz,p_preview boolean)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $probe$
 SELECT nargis_growth_private.broadcast_v2(p_audience,p_area,p_category,p_title,p_body,p_sound,p_destination,p_send_at,p_preview,'general',null)
$probe$;
CREATE FUNCTION nargis_growth_private.can_upload_notice_image_v2(p_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $probe$
 SELECT nargis_growth_private.notice_can_send_v2()
    AND EXISTS(SELECT 1 FROM nargis_growth_private.notice_images_v2 WHERE path=p_path AND owner_id=auth.uid())
$probe$;
CREATE FUNCTION nargis_growth_private.push_public_key_v1()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $probe$
 SELECT 'fixture-public-key'::text WHERE auth.uid() IS NOT NULL
$probe$;
CREATE FUNCTION nargis_rating_internal.business_rating_summaries(p_business_ids uuid[])
RETURNS TABLE(business_id uuid,average_stars numeric,rating_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $probe$
 SELECT NULL::uuid,NULL::numeric,NULL::bigint WHERE false
$probe$;
CREATE FUNCTION nargis_rating_internal.business_rating_summary(p_business_id uuid)
RETURNS TABLE(average_stars numeric,rating_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $probe$
 SELECT NULL::numeric,NULL::bigint WHERE false
$probe$;
CREATE FUNCTION public.business_rating_public_comments(p_business_id uuid,p_limit integer DEFAULT 20)
RETURNS TABLE(business_id uuid,business_name text,stars smallint,comment text,owner_reply text,updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $probe$
 SELECT NULL::uuid,NULL::text,NULL::smallint,NULL::text,NULL::text,NULL::timestamptz WHERE false
$probe$;
CREATE FUNCTION nargis_ads_private.delivery_load_v2(p_ids uuid[])
RETURNS TABLE(campaign_id uuid,placement_id text,load_bucket bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $probe$
 SELECT NULL::uuid,NULL::text,NULL::bigint WHERE false
$probe$;

REVOKE ALL ON FUNCTION nargis_private.admin_queue_counts_fast_v1() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.admin_set_app_section_visibility(text,boolean,bigint) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.get_business_directory_sections(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.save_business_directory_sections(uuid,text[]) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.broadcast_v1(text,text,text,text,text,boolean,text,timestamptz,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.can_upload_notice_image_v2(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_growth_private.push_public_key_v1() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_rating_internal.business_rating_summaries(uuid[]) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_rating_internal.business_rating_summary(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.business_rating_public_comments(uuid,integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION nargis_ads_private.delivery_load_v2(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION nargis_private.admin_queue_counts_fast_v1(),
 public.admin_set_app_section_visibility(text,boolean,bigint),
 public.get_business_directory_sections(uuid),
 public.save_business_directory_sections(uuid,text[]),
 nargis_growth_private.broadcast_v1(text,text,text,text,text,boolean,text,timestamptz,boolean),
 nargis_growth_private.can_upload_notice_image_v2(text),
 nargis_growth_private.push_public_key_v1() TO authenticated;
GRANT EXECUTE ON FUNCTION nargis_rating_internal.business_rating_summaries(uuid[]),
 nargis_rating_internal.business_rating_summary(uuid),
 public.business_rating_public_comments(uuid,integer),
 nargis_ads_private.delivery_load_v2(uuid[]) TO anon,authenticated;

"""

def actor(cur, uid, sid):
    cur.execute("RESET ROLE")
    claims={"sub":uid}
    if sid is not None: claims["session_id"]=sid
    cur.execute("SELECT set_config('request.jwt.claim.sub',%s,true)",(uid,))
    cur.execute("SELECT set_config('request.jwt.claims',%s,true)",(json.dumps(claims),))
    cur.execute("SELECT set_config('request.jwt.claim.role','authenticated',true)")
    cur.execute("SET LOCAL ROLE authenticated")

def attempt(cur, label, sql, args, probe_sql, probe_args=()):
    cur.execute("RESET ROLE")
    cur.execute("SAVEPOINT rpc_attempt")
    error=None
    accepted=False
    try:
        cur.execute(sql,args)
        row=cur.fetchone()
        accepted=bool(row[0]) if row else True
        cur.execute("RELEASE SAVEPOINT rpc_attempt")
    except Exception as exc:
        cur.execute("ROLLBACK TO SAVEPOINT rpc_attempt")
        cur.execute("RELEASE SAVEPOINT rpc_attempt")
        error={"type":type(exc).__name__,"sqlstate":getattr(exc,"sqlstate",None)}
    cur.execute(probe_sql,probe_args)
    probe_row=cur.fetchone()
    side_effect=bool(probe_row[0]) if probe_row is not None else False
    return {"rpc":label,"accepted":accepted,"side_effect":side_effect,"error":error}

def clear_actor(cur):
    cur.execute("RESET ROLE")
    cur.execute("SELECT set_config('request.jwt.claim.sub','',true)")
    cur.execute("SELECT set_config('request.jwt.claims','{}',true)")
    cur.execute("SELECT set_config('request.jwt.claim.role','',true)")

def reset_admin_state(cur):
    clear_actor(cur)
    cur.execute("UPDATE auth.users SET banned_until=NULL WHERE id=%s",(ADMIN,))
    cur.execute("DELETE FROM nargis_private.account_controls WHERE user_id=%s",(ADMIN,))
    cur.execute("DELETE FROM auth.sessions WHERE user_id=%s",(ADMIN,))
    cur.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL) ON CONFLICT(id) DO UPDATE SET user_id=excluded.user_id,not_after=NULL",(SESSION,ADMIN))
    cur.execute("DELETE FROM public.admin_members WHERE user_id=%s",(TARGET,))
    cur.execute("DELETE FROM nargis_private.account_controls WHERE user_id=%s",(TARGET,))
    cur.execute("DELETE FROM nargis_private.admin_access_requests_v5 WHERE user_id=%s",(TARGET,))
    cur.execute("INSERT INTO nargis_private.admin_access_requests_v5(user_id,state,revision) VALUES(%s,'pending',1)",(TARGET,))
    cur.execute("UPDATE public.businesses SET admin_paused=false,admin_paused_until=NULL,admin_pause_reason=NULL,admin_deleted_at=NULL,admin_deleted_by=NULL,admin_deleted_reason=NULL,paused=false,status='approved',review_revision=1 WHERE id IN (%s,%s)",(BIZ,OWN_BIZ))

def main():
    report={"generated_at":datetime.now(timezone.utc).isoformat(),"postgresql":None,"matrix":[],"claim_first_admin":None,"anonymous_allowlist":[],
      "safety":{"ephemeral_only":True,"synthetic_only":True,"supabase_used":False,"production_used":False,
       "application_policy_changed":False,"migration_changed":False,"migration_applied_ephemerally":False,"expanded_migration_applied_ephemerally":False,"rollback":False}}
    conn=psycopg.connect(DSN)
    try:
      with conn.cursor() as c:
        c.execute("SET LOCAL statement_timeout='60s'; SET LOCAL lock_timeout='5s'")
        c.execute("SELECT current_setting('server_version')")
        report["postgresql"]=c.fetchone()[0]
        if not report["postgresql"].startswith("17."): raise RuntimeError("PostgreSQL 17 required")
        c.execute(DDL)
        migration_path=Path("supabase/migrations/20261213070000_nargis_authenticated_definer_session_guard_v1.sql")
        c.execute(migration_path.read_text(encoding="utf-8"))
        report["safety"]["migration_applied_ephemerally"]=True
        expanded_migration_path=Path("supabase/migrations/20261213080000_nargis_complete_authenticated_definer_session_guard_v2.sql")
        c.execute(expanded_migration_path.read_text(encoding="utf-8"))
        report["safety"]["expanded_migration_applied_ephemerally"]=True
        c.execute("INSERT INTO nargis_growth_private.notice_images_v2(path,owner_id) VALUES(%s,%s) ON CONFLICT(path) DO UPDATE SET owner_id=excluded.owner_id",("fixture-path",ADMIN))
        catalog_assertions=[]
        wrapper_checks=[
          ("public.reply_business_rating","public.reply_business_rating(uuid,uuid,text)",(False,True,False)),
          ("public.moderate_business_rating","public.moderate_business_rating(uuid,uuid,text)",(False,True,False)),
          ("public.record_personal_search_interest_v1","public.record_personal_search_interest_v1(text[],text,uuid)",(False,True,False)),
        ]
        for name,signature,expected in wrapper_checks:
          c.execute("SELECT p.prosecdef,has_function_privilege('authenticated',p.oid,'EXECUTE'),has_function_privilege('anon',p.oid,'EXECUTE') FROM pg_proc p WHERE p.oid=to_regprocedure(%s)",(signature,))
          observed=c.fetchone()
          catalog_assertions.append({"name":name,"ok":tuple(observed)==expected if observed else False,"observed":list(observed) if observed else None})
        guarded_private_checks=[
          ("nargis_private.reply_business_rating","nargis_private.reply_business_rating(uuid,uuid,text)"),
          ("nargis_private.moderate_business_rating","nargis_private.moderate_business_rating(uuid,uuid,text)"),
          ("nargis_growth_private.record_personal_search_interest_v1","nargis_growth_private.record_personal_search_interest_v1(text[],text,uuid)"),
        ]
        for name,signature in guarded_private_checks:
          c.execute("SELECT p.prosecdef,has_function_privilege('authenticated',p.oid,'EXECUTE'),has_function_privilege('anon',p.oid,'EXECUTE'),position('PERFORM nargis_private.require_active_session();' IN pg_get_functiondef(p.oid))>0 FROM pg_proc p WHERE p.oid=to_regprocedure(%s)",(signature,))
          observed=c.fetchone()
          expected=(True,True,False,True)
          catalog_assertions.append({"name":name,"ok":tuple(observed)==expected if observed else False,"observed":list(observed) if observed else None})
        c.execute("SELECT has_function_privilege('authenticated','nargis_private.v5_verified_google(uuid)','EXECUTE'),has_function_privilege('anon','nargis_private.v5_verified_google(uuid)','EXECUTE')")
        observed=c.fetchone()
        catalog_assertions.append({"name":"nargis_private.v5_verified_google_revoked","ok":tuple(observed)==(False,False),"observed":list(observed)})
        report["catalog_assertions"]=catalog_assertions
        report["catalog_assertion_failures"]=sum(1 for x in catalog_assertions if not x["ok"])
        if report["catalog_assertion_failures"]:
          raise RuntimeError("catalog privilege/SECURITY INVOKER assertions failed")
        scenarios=[
          ("valid",SESSION,"none"),
          ("revoked",SESSION,"delete"),
          ("expired",SESSION,"expire"),
          ("missing_session_claim",None,"none"),
          ("mismatched_session",OTHER_SESSION,"none"),
          ("auth_banned",SESSION,"ban"),
          ("account_suspended",SESSION,"suspend"),
          ("account_deleted",SESSION,"delete_account"),
          ("auth_sync_pending",SESSION,"sync_pending"),
        ]
        endpoints=[
          ("set_business_control", "SELECT public.set_business_control_v1(%s,'pause','matrix session test',now()+interval '1 day',1)",(BIZ,),
           "SELECT admin_paused FROM public.businesses WHERE id=%s",(BIZ,)),
          ("set_admin_role_grant", "SELECT public.set_admin_role_v1(%s,true,'matrix admin grant test')",(TARGET,),
           "SELECT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=%s)",(TARGET,)),
          ("set_account_control_suspend", "SELECT public.set_account_control_v2(%s,true,'matrix account suspend test',0,NULL)",(TARGET,),
           "SELECT suspended FROM nargis_private.account_controls WHERE user_id=%s",(TARGET,)),
          ("set_account_deleted", "SELECT public.set_account_deleted_v1(%s,true,'matrix account delete test',0)",(TARGET,),
           "SELECT deleted_at IS NOT NULL FROM nargis_private.account_controls WHERE user_id=%s",(TARGET,)),
          ("legacy_set_account_control", "SELECT public.set_account_control(%s,true,'legacy wrapper test',0)",(TARGET,),
           "SELECT suspended FROM nargis_private.account_controls WHERE user_id=%s",(TARGET,)),
          ("begin_account_auth_control", "SELECT public.begin_account_auth_control_v1('suspend',%s,'auth sync session test',0,NULL,NULL)",(TARGET,),
           "SELECT auth_sync_pending FROM nargis_private.account_controls WHERE user_id=%s",(TARGET,)),
          ("v5_decide_admin_approve", "SELECT public.v5_decide_admin(%s,'approve',NULL,1)",(TARGET,),
           "SELECT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=%s)",(TARGET,)),
          ("owner_set_business_pause", "SELECT public.set_business_pause(%s,true,1)",(OWN_BIZ,),
           "SELECT paused FROM public.businesses WHERE id=%s",(OWN_BIZ,)),
          ("account_control_history_read", "SELECT EXISTS(SELECT 1 FROM public.account_control_history(%s,0))",(TARGET,),
           "SELECT count(*)>0 FROM nargis_private.account_control_audit WHERE user_id=%s",(TARGET,)),
          ("admin_accounts_control_v1_read", "SELECT EXISTS(SELECT 1 FROM public.admin_accounts_control_v1('',0))",(),
           "SELECT count(*)>0 FROM auth.users",()),
          ("admin_accounts_control_v2_read", "SELECT EXISTS(SELECT 1 FROM public.admin_accounts_control_v2('',0))",(),
           "SELECT count(*)>0 FROM auth.users",()),
          ("legacy_admin_accounts_read", "SELECT EXISTS(SELECT 1 FROM public.admin_accounts('',0))",(),
           "SELECT count(*)>0 FROM auth.users",()),
          ("admin_businesses_control_read", "SELECT EXISTS(SELECT 1 FROM public.admin_businesses_control_v1('',0))",(),
           "SELECT count(*)>0 FROM public.businesses",()),
          ("admin_control_audit_read", "SELECT EXISTS(SELECT 1 FROM public.admin_control_audit_v1(0,NULL,NULL))",(),
           "SELECT count(*)>0 FROM nargis_private.admin_control_audit",()),
          ("v5_admin_access_list_read", "SELECT EXISTS(SELECT 1 FROM public.v5_admin_access_list(0))",(),
           "SELECT count(*)>0 FROM nargis_private.admin_access_requests_v5",()),
          ("notice_permissions_read", "SELECT public.notice_permissions_read_v2() IS NOT NULL",(),
           "SELECT count(*)>0 FROM nargis_growth_private.notification_permissions_v2",()),
          ("admin_broadcast_preview", "SELECT public.smart_broadcast_v2('all','all',NULL,'session matrix','preview',true,'#notices',now(),true,'general',NULL) IS NOT NULL",(),
           "SELECT can_send FROM nargis_growth_private.notification_permissions_v2 WHERE user_id=%s",(ADMIN,)),
          ("admin_claim_trial_award", "SELECT pg_typeof(nargis_growth_private.claim_trial_v2(%s,%s))='void'::regtype",(TRIAL_REQUEST,TRIAL_CAMPAIGN),
           "SELECT EXISTS(SELECT 1 FROM nargis_growth_private.trial_awards_v2 WHERE request_id=%s)",(TRIAL_REQUEST,)),
          ("owner_submit_verification", "SELECT nargis_private.submit_verification(%s,'public_store','owner verification evidence test',0)",(BIZ,),
           "SELECT EXISTS(SELECT 1 FROM public.business_verifications WHERE business_id=%s)",(BIZ,)),
          ("notice_permission_grant", "SELECT public.notice_permission_set_v2(%s,true)",(TARGET,),
           "SELECT can_send FROM nargis_growth_private.notification_permissions_v2 WHERE user_id=%s",(TARGET,)),
          ("notice_permission_revoke", "SELECT public.notice_permission_set_v2(%s,false)",(TARGET,),
           "SELECT NOT can_send FROM nargis_growth_private.notification_permissions_v2 WHERE user_id=%s",(TARGET,)),
        ]
        for scenario,sid,mutation in scenarios:
          reset_admin_state(c)
          if mutation=="delete": c.execute("DELETE FROM auth.sessions WHERE id=%s",(SESSION,))
          elif mutation=="expire": c.execute("UPDATE auth.sessions SET not_after=now()-interval '1 minute' WHERE id=%s",(SESSION,))
          elif mutation=="ban": c.execute("UPDATE auth.users SET banned_until=now()+interval '1 day' WHERE id=%s",(ADMIN,))
          elif mutation=="suspend": c.execute("INSERT INTO nargis_private.account_controls(user_id,suspended,revision) VALUES(%s,true,1)",(ADMIN,))
          elif mutation=="delete_account": c.execute("INSERT INTO nargis_private.account_controls(user_id,deleted_at,revision) VALUES(%s,now(),1)",(ADMIN,))
          elif mutation=="sync_pending": c.execute("INSERT INTO nargis_private.account_controls(user_id,auth_sync_pending,revision) VALUES(%s,true,1)",(ADMIN,))
          if mutation=="none" and sid==OTHER_SESSION:
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL) ON CONFLICT(id) DO UPDATE SET user_id=excluded.user_id,not_after=NULL",(OTHER_SESSION,TARGET))
          # Mirror the same seven session/account states for the business owner.
          clear_actor(c)
          c.execute("UPDATE auth.users SET banned_until=NULL WHERE id=%s",(OWNER,))
          c.execute("DELETE FROM nargis_private.account_controls WHERE user_id=%s",(OWNER,))
          c.execute("DELETE FROM auth.sessions WHERE user_id=%s",(OWNER,))
          owner_sid=OWNER_SESSION
          if mutation=="none" and sid==SESSION:
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL)",(OWNER_SESSION,OWNER))
          elif mutation=="expire":
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,now()-interval '1 minute')",(OWNER_SESSION,OWNER))
          elif mutation=="ban":
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL)",(OWNER_SESSION,OWNER))
            c.execute("UPDATE auth.users SET banned_until=now()+interval '1 day' WHERE id=%s",(OWNER,))
          elif mutation=="suspend":
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL)",(OWNER_SESSION,OWNER))
            c.execute("INSERT INTO nargis_private.account_controls(user_id,suspended,revision) VALUES(%s,true,1)",(OWNER,))
          elif mutation=="delete_account":
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL)",(OWNER_SESSION,OWNER))
            c.execute("INSERT INTO nargis_private.account_controls(user_id,deleted_at,revision) VALUES(%s,now(),1)",(OWNER,))
          elif mutation=="sync_pending":
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL)",(OWNER_SESSION,OWNER))
            c.execute("INSERT INTO nargis_private.account_controls(user_id,auth_sync_pending,revision) VALUES(%s,true,1)",(OWNER,))
          elif sid==OTHER_SESSION:
            owner_sid=OTHER_SESSION
          actor(c,ADMIN,sid)
          for name,sql,args,probe,probe_args in endpoints:
            # Reset all endpoint side effects before each independent attempt.
            clear_actor(c)
            c.execute("DELETE FROM public.admin_members WHERE user_id=%s",(TARGET,))
            c.execute("DELETE FROM nargis_private.account_controls WHERE user_id=%s",(TARGET,))
            c.execute("INSERT INTO nargis_private.admin_access_requests_v5(user_id,state,revision) VALUES(%s,'pending',1) ON CONFLICT(user_id) DO UPDATE SET state='pending',revision=1",(TARGET,))
            c.execute("INSERT INTO nargis_growth_private.notification_permissions_v2(user_id,can_manage,can_send) VALUES(%s,false,false) ON CONFLICT(user_id) DO UPDATE SET can_manage=false,can_send=false",(TARGET,))
            c.execute("DELETE FROM nargis_growth_private.trial_awards_v2 WHERE request_id=%s",(TRIAL_REQUEST,))
            c.execute("DELETE FROM public.business_verifications WHERE business_id=%s",(BIZ,))
            c.execute("DELETE FROM public.verification_details WHERE business_id=%s",(BIZ,))
            if name=="notice_permission_revoke":
              c.execute("UPDATE nargis_growth_private.notification_permissions_v2 SET can_send=true WHERE user_id=%s",(TARGET,))
            if name in ("notice_permission_grant","notice_permission_revoke"):
              c.execute("INSERT INTO public.admin_members(user_id) VALUES(%s) ON CONFLICT DO NOTHING",(TARGET,))
            c.execute("UPDATE public.businesses SET admin_paused=false,admin_paused_until=NULL,admin_pause_reason=NULL,admin_deleted_at=NULL,admin_deleted_by=NULL,admin_deleted_reason=NULL,paused=false,status='approved',review_revision=1 WHERE id IN (%s,%s)",(BIZ,OWN_BIZ))
            if name=="owner_submit_verification":
              actor(c,OWNER,None if scenario=="missing_session_claim" else owner_sid)
            else:
              actor(c,ADMIN,sid)
            row=attempt(c,name,sql,args,probe,probe_args)
            row.update({"session_case":scenario,"expected_accepted":scenario=="valid"})
            report["matrix"].append(row)
            actor(c,ADMIN,sid)
        # Expanded authenticated SECURITY DEFINER implementations and public wrappers.
        expanded_endpoints=[
          ("accept_quote_v1","SELECT nargis_growth_private.accept_quote_v1(%s,%s)",(TRIAL_REQUEST,0),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("accept_quote_v1",)),
          ("merchant_demand_v2","SELECT nargis_growth_private.merchant_demand_v2(%s)",(OWN_BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("merchant_demand_v2",)),
          ("merchant_search_interest_v2","SELECT nargis_growth_private.merchant_search_interest_v2(%s)",(OWN_BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("merchant_search_interest_v2",)),
          ("push_register_v1","SELECT nargis_growth_private.push_register_v1('resident','https://push.example.test','p256dh','auth',true)",(),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("push_register_v1",)),
          ("open_smart_notice_v2","SELECT nargis_growth_private.open_smart_notice_v2(%s,'resident')",(BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("open_smart_notice_v2",)),
          ("reserve_notice_image_v2","SELECT nargis_growth_private.reserve_notice_image_v2('image/png')",(),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("reserve_notice_image_v2",)),
          ("merchant_metrics","SELECT nargis_private.merchant_metrics(%s)",(OWN_BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("merchant_metrics",)),
          ("change_post_lifecycle","SELECT nargis_private.change_post_lifecycle(%s,'close',1)",(BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("change_post_lifecycle",)),
          ("can_appeal","SELECT nargis_private.can_appeal('business',%s,1)",(BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("can_appeal",)),
          ("submit_business_rating","SELECT nargis_private.submit_business_rating(%s,5,'fixture rating')",(BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("submit_business_rating",)),
          ("business_rating_feedback","SELECT nargis_private.business_rating_feedback(%s,0)",(BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("business_rating_feedback",)),
          ("business_rating_quality_metrics","SELECT nargis_private.business_rating_quality_metrics(%s)",(BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("business_rating_quality_metrics",)),
          ("v5_request_admin","SELECT nargis_private.v5_request_admin()",(),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("v5_request_admin",)),
          ("v5_admin_access_status","SELECT nargis_private.v5_admin_access_status()",(),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("v5_admin_access_status",)),
          ("reply_business_rating_public_wrapper","SELECT public.reply_business_rating(%s,%s,'fixture owner reply')",(BIZ,OWNER),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("reply_business_rating",)),
          ("moderate_business_rating_public_wrapper","SELECT public.moderate_business_rating(%s,%s,'approved')",(BIZ,OWNER),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("moderate_business_rating",)),
          ("record_personal_search_interest_public_wrapper","SELECT public.record_personal_search_interest_v1(ARRAY['food'],'business',%s)",(BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("record_personal_search_interest_v1",)),
          ("notice_can_send_v2","SELECT nargis_growth_private.notice_can_send_v2()",(),
           "SELECT false",()),
          ("my_account_control","SELECT count(*)>=0 FROM nargis_private.my_account_control()",(),
           "SELECT false",()),
          ("merchant_campaigns_v1","SELECT count(*)>=0 FROM nargis_growth_private.merchant_campaigns_v1()",(),
           "SELECT false",()),
          ("ad_admin_campaigns_read_v1","SELECT count(*)>=0 FROM nargis_growth_private.ad_admin_campaigns_read_v1(2001,0)",(),
           "SELECT false",()),
          ("broadcast_stats_v2","SELECT count(*)>=0 FROM nargis_growth_private.broadcast_stats_v2(ARRAY['56000000-0000-0000-0000-000000000001']::uuid[])",(),
           "SELECT false",()),
          ("admin_queue_counts_fast_v1","SELECT count(*)>=0 FROM nargis_private.admin_queue_counts_fast_v1()",(),
           "SELECT false",()),
          ("admin_set_app_section_visibility","SELECT EXISTS(SELECT 1 FROM public.admin_set_app_section_visibility(%s,true,1))",("home",),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("admin_set_app_section_visibility",)),
          ("get_business_directory_sections","SELECT count(*)>=0 FROM public.get_business_directory_sections(%s)",(BIZ,),
           "SELECT false",()),
          ("save_business_directory_sections","SELECT public.save_business_directory_sections(%s,ARRAY['home','offers'])",(BIZ,),
           "SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",("save_business_directory_sections",)),
          ("broadcast_v1_compatibility","SELECT nargis_growth_private.broadcast_v1('resident','all',NULL,'fixture','test',true,'#notices',now(),true)",(),
           "SELECT false",()),
          ("can_upload_notice_image_v2","SELECT nargis_growth_private.can_upload_notice_image_v2('fixture-path')",(),
           "SELECT false",()),
        ]
        for scenario,sid,mutation in scenarios:
          reset_admin_state(c)
          if mutation=="delete": c.execute("DELETE FROM auth.sessions WHERE id=%s",(SESSION,))
          elif mutation=="expire": c.execute("UPDATE auth.sessions SET not_after=now()-interval '1 minute' WHERE id=%s",(SESSION,))
          elif mutation=="ban": c.execute("UPDATE auth.users SET banned_until=now()+interval '1 day' WHERE id=%s",(ADMIN,))
          elif mutation=="suspend": c.execute("INSERT INTO nargis_private.account_controls(user_id,suspended,revision) VALUES(%s,true,1)",(ADMIN,))
          elif mutation=="delete_account": c.execute("INSERT INTO nargis_private.account_controls(user_id,deleted_at,revision) VALUES(%s,now(),1)",(ADMIN,))
          elif mutation=="sync_pending": c.execute("INSERT INTO nargis_private.account_controls(user_id,auth_sync_pending,revision) VALUES(%s,true,1)",(ADMIN,))
          if mutation=="none" and sid==OTHER_SESSION:
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL) ON CONFLICT(id) DO UPDATE SET user_id=excluded.user_id,not_after=NULL",(OTHER_SESSION,TARGET))
          for name,sql,args,probe,probe_args in expanded_endpoints:
            clear_actor(c)
            c.execute("DELETE FROM nargis_private.definer_probe_effects")
            actor(c,ADMIN,sid)
            row=attempt(c,name,sql,args,probe,probe_args)
            row.update({"session_case":scenario,"expected_accepted":scenario=="valid"})
            report["matrix"].append(row)

        # Guest telemetry exceptions must remain callable without JWT sessions.
        anonymous_endpoints=[
          ("record_search_interest_v2","SELECT public.record_search_interest_v2(ARRAY['food'],'all',%s)",(SESSION,),True),
          ("record_ad_event_v1","SELECT nargis_ads_private.record_ad_event_v1(%s,'A01','impression',%s)",(TRIAL_CAMPAIGN,SESSION),True),
          ("business_rating_summaries","SELECT count(*)>=0 FROM nargis_rating_internal.business_rating_summaries(ARRAY[]::uuid[])",(),False),
          ("business_rating_summary","SELECT count(*)>=0 FROM nargis_rating_internal.business_rating_summary(%s)",(BIZ,),False),
          ("business_rating_public_comments","SELECT count(*)>=0 FROM public.business_rating_public_comments(%s,20)",(BIZ,),False),
          ("delivery_load_v2","SELECT count(*)>=0 FROM nargis_ads_private.delivery_load_v2(ARRAY[]::uuid[])",(),False),
        ]
        for name,sql,args,expected_side_effect in anonymous_endpoints:
          clear_actor(c)
          c.execute("SELECT set_config('request.jwt.claim.sub','',true)")
          c.execute("SELECT set_config('request.jwt.claims','{}',true)")
          c.execute("SELECT set_config('request.jwt.claim.role','anon',true)")
          c.execute("DELETE FROM nargis_private.definer_probe_effects")
          c.execute("RESET ROLE")
          c.execute("SAVEPOINT anon_rpc_attempt")
          error=None
          accepted=False
          try:
            c.execute("SET LOCAL ROLE anon")
            c.execute(sql,args)
            result_row=c.fetchone()
            accepted=bool(result_row[0]) if result_row else True
            c.execute("RESET ROLE")
            c.execute("RELEASE SAVEPOINT anon_rpc_attempt")
          except Exception as exc:
            c.execute("RESET ROLE")
            c.execute("ROLLBACK TO SAVEPOINT anon_rpc_attempt")
            c.execute("RELEASE SAVEPOINT anon_rpc_attempt")
            error={"type":type(exc).__name__,"sqlstate":getattr(exc,"sqlstate",None)}
          c.execute("SELECT EXISTS(SELECT 1 FROM nargis_private.definer_probe_effects WHERE rpc=%s)",(name,))
          probe_row=c.fetchone()
          row={"rpc":name,"accepted":accepted,"side_effect":bool(probe_row[0]) if probe_row else False,"error":error,
            "session_case":"anonymous_without_jwt","expected_accepted":True,"expected_side_effect":expected_side_effect}
          report["anonymous_allowlist"].append(row)

        # Public-key retrieval is intentionally a safe authenticated read and does not
        # reveal user data or mutate state; it must not be mistaken for a privileged write.
        safe_read_allowlist=[]
        clear_actor(c)
        actor(c,ADMIN,None)
        safe_row=attempt(c,"push_public_key_v1","SELECT nargis_growth_private.push_public_key_v1()",(),
          "SELECT false",())
        safe_row.update({"session_case":"authenticated_without_session_id","expected_accepted":True})
        safe_read_allowlist.append(safe_row)
        report["safe_read_allowlist"]=safe_read_allowlist
        report["safe_read_allowlist_failures"]=sum(1 for x in safe_read_allowlist if not x["accepted"])

        # First-admin bootstrap is tested independently for every session/account state.
        claim_cases=[]
        for scenario,sid,mutation in scenarios:
          clear_actor(c)
          c.execute("DELETE FROM public.admin_members")
          c.execute("UPDATE nargis_private.owner_invitation SET claimed_by=NULL,claimed_at=NULL,email='first-owner@example.test' WHERE singleton")
          c.execute("DELETE FROM nargis_private.account_controls WHERE user_id=%s",(CLAIMANT,))
          c.execute("UPDATE auth.users SET banned_until=NULL WHERE id=%s",(CLAIMANT,))
          c.execute("DELETE FROM auth.sessions WHERE user_id=%s",(CLAIMANT,))
          claim_sid=CLAIM_SESSION
          if mutation=="none" and sid==SESSION:
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL)",(CLAIM_SESSION,CLAIMANT))
          elif mutation=="delete":
            pass
          elif mutation=="expire":
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,now()-interval '1 minute')",(CLAIM_SESSION,CLAIMANT))
          elif mutation=="ban":
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL)",(CLAIM_SESSION,CLAIMANT))
            c.execute("UPDATE auth.users SET banned_until=now()+interval '1 day' WHERE id=%s",(CLAIMANT,))
          elif mutation=="suspend":
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL)",(CLAIM_SESSION,CLAIMANT))
            c.execute("INSERT INTO nargis_private.account_controls(user_id,suspended,revision) VALUES(%s,true,1)",(CLAIMANT,))
          elif mutation=="delete_account":
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL)",(CLAIM_SESSION,CLAIMANT))
            c.execute("INSERT INTO nargis_private.account_controls(user_id,deleted_at,revision) VALUES(%s,now(),1)",(CLAIMANT,))
          elif mutation=="sync_pending":
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL)",(CLAIM_SESSION,CLAIMANT))
            c.execute("INSERT INTO nargis_private.account_controls(user_id,auth_sync_pending,revision) VALUES(%s,true,1)",(CLAIMANT,))
          elif sid==OTHER_SESSION:
            c.execute("INSERT INTO auth.sessions(id,user_id,not_after) VALUES(%s,%s,NULL) ON CONFLICT(id) DO UPDATE SET user_id=excluded.user_id,not_after=NULL",(OTHER_SESSION,TARGET))
            claim_sid=OTHER_SESSION
          actor(c,CLAIMANT,None if scenario=="missing_session_claim" else claim_sid)
          claim=attempt(c,"claim_first_admin","SELECT public.claim_first_admin()",(),
            "SELECT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=%s)",(CLAIMANT,))
          claim.update({"session_case":scenario,"expected_accepted":scenario=="valid"})
          claim_cases.append(claim)
        report["claim_first_admin"]=claim_cases
        report["anonymous_allowlist_failures"]=sum(1 for x in report["anonymous_allowlist"] if not x["accepted"] or x["side_effect"]!=x["expected_side_effect"])
        report["security_gaps"]=sum(1 for x in report["matrix"] if x["session_case"]!="valid" and x["accepted"] and x["side_effect"])+sum(1 for x in claim_cases if x["session_case"]!="valid" and x["accepted"] and x["side_effect"])
        report["unexpected_valid_rejections"]=sum(1 for x in report["matrix"] if x["session_case"]=="valid" and not x["accepted"])+sum(1 for x in claim_cases if x["session_case"]=="valid" and not x["accepted"])
        report["unexpected_invalid_acceptances"]=sum(1 for x in report["matrix"] if x["session_case"]!="valid" and x["accepted"])+sum(1 for x in claim_cases if x["session_case"]!="valid" and x["accepted"])
        report["confirmed_gap_cases"]=[x for x in report["matrix"] if x["session_case"]!="valid" and x["accepted"] and x["side_effect"]]+[x for x in claim_cases if x["session_case"]!="valid" and x["accepted"] and x["side_effect"]]
        report["safety"]["rollback"]=True
        conn.rollback()
      OUT.parent.mkdir(parents=True,exist_ok=True)
      OUT.write_text(json.dumps(report,indent=2),encoding="utf-8")
      print(json.dumps({"postgresql":report["postgresql"],"matrix_cases":len(report["matrix"]),
       "security_gaps":report["security_gaps"],"unexpected_valid_rejections":report["unexpected_valid_rejections"],
       "unexpected_invalid_acceptances":report["unexpected_invalid_acceptances"],
       "claim_first_admin":report["claim_first_admin"],"anonymous_allowlist":report["anonymous_allowlist"],"anonymous_allowlist_failures":report["anonymous_allowlist_failures"],"safe_read_allowlist":report["safe_read_allowlist"],"safe_read_allowlist_failures":report["safe_read_allowlist_failures"],"catalog_assertions":report["catalog_assertions"],"catalog_assertion_failures":report["catalog_assertion_failures"],"confirmed_gap_cases":report["confirmed_gap_cases"],
       "safety":report["safety"]},indent=2))
      if report["unexpected_valid_rejections"] or report["unexpected_invalid_acceptances"] or report["security_gaps"] or report["anonymous_allowlist_failures"] or report["safe_read_allowlist_failures"] or report["catalog_assertion_failures"] or not report["safety"]["rollback"] or not report["safety"]["migration_applied_ephemerally"] or not report["safety"]["expanded_migration_applied_ephemerally"]:
        raise RuntimeError("session-guard regression, migration application, or rollback failure")
    finally:
      conn.close()

if __name__=="__main__": main()
