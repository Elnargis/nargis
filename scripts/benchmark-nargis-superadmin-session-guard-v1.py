#!/usr/bin/env python3
"""Isolated PostgreSQL 17 regression detector for super-admin RPC session revocation.

Reproduces the relevant SECURITY DEFINER function, super-admin predicate,
business-control trigger, and restrictive table session policy. Synthetic only.
The detector succeeds when it records whether the revoked-session RPC is accepted.
"""
import os, json
from pathlib import Path
from datetime import datetime, timezone
import psycopg

DSN=os.environ["DATABASE_URL"]
OUT=Path(os.environ.get("BENCHMARK_OUTPUT","artifacts/nargis-superadmin-session-guard-v1.json"))
UID="51000000-0000-0000-0000-000000000001"
SESSION="52000000-0000-0000-0000-000000000001"
BIZ="53000000-0000-0000-0000-000000000001"

DDL=r"""
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA nargis_private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
$$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text NOT NULL,email_confirmed_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.identities(user_id uuid NOT NULL,provider text NOT NULL);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL,not_after timestamptz);
CREATE TABLE public.admin_members(user_id uuid PRIMARY KEY);
ALTER TABLE public.admin_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_self_read ON public.admin_members FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
CREATE TABLE nargis_private.account_controls(
 user_id uuid PRIMARY KEY,suspended boolean NOT NULL DEFAULT false,
 suspended_until timestamptz,deleted_at timestamptz
);
CREATE TABLE nargis_private.owner_invitation(
 singleton boolean PRIMARY KEY,claimed_by uuid,claimed_at timestamptz,email text NOT NULL
);
CREATE TABLE nargis_private.admin_access_requests_v5(
 user_id uuid PRIMARY KEY,state text NOT NULL,requested_at timestamptz,decided_at timestamptz,
 decided_by uuid,reason text,revision bigint NOT NULL DEFAULT 1
);
CREATE TABLE nargis_private.admin_control_audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id uuid,target_type text,target_id uuid,
 action text,reason text,before_state jsonb,after_state jsonb,created_at timestamptz DEFAULT now()
);
CREATE TABLE public.businesses(
 id uuid PRIMARY KEY,owner_id uuid NOT NULL,status text NOT NULL,review_revision bigint NOT NULL DEFAULT 1,
 admin_paused boolean NOT NULL DEFAULT false,admin_paused_until timestamptz,admin_pause_reason text,
 admin_deleted_at timestamptz,admin_deleted_by uuid,admin_deleted_reason text,
 admin_deleted_previous_status text,admin_deleted_previous_paused boolean,
 admin_deleted_previous_admin_paused boolean,admin_deleted_previous_admin_paused_until timestamptz,
 paused boolean NOT NULL DEFAULT false,review_reason text,name text NOT NULL
);
INSERT INTO auth.users VALUES
 ('51000000-0000-0000-0000-000000000001','abdelrahmanalaaegy@gmail.com',now(),NULL),
 ('51000000-0000-0000-0000-000000000009','target-admin@example.test',now(),NULL);
INSERT INTO auth.identities VALUES
 ('51000000-0000-0000-0000-000000000001','google'),
 ('51000000-0000-0000-0000-000000000009','google');
INSERT INTO auth.sessions VALUES ('52000000-0000-0000-0000-000000000001','51000000-0000-0000-0000-000000000001',NULL);
INSERT INTO public.admin_members VALUES ('51000000-0000-0000-0000-000000000001');
INSERT INTO nargis_private.owner_invitation VALUES (true,'51000000-0000-0000-0000-000000000001',now(),'abdelrahmanalaaegy@gmail.com');
INSERT INTO public.businesses(id,owner_id,status,name)
VALUES ('53000000-0000-0000-0000-000000000001','51000000-0000-0000-0000-000000000002','approved','fixture business');

CREATE FUNCTION nargis_private.is_account_access_allowed(p_user uuid,p_session uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT p_user IS NOT NULL AND p_session IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM nargis_private.account_controls c WHERE c.user_id=p_user AND
  (c.deleted_at IS NOT NULL OR (c.suspended AND (c.suspended_until IS NULL OR c.suspended_until>now()))))
 AND EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_user AND (u.banned_until IS NULL OR u.banned_until<=now()))
 AND EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_user AND (s.not_after IS NULL OR s.not_after>now()))
$$;
CREATE FUNCTION nargis_private.v5_verified_google(p_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_uid AND u.email_confirmed_at IS NOT NULL
 AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google')
 AND NOT EXISTS(SELECT 1 FROM nargis_private.account_controls c WHERE c.user_id=u.id
  AND (c.deleted_at IS NOT NULL OR (c.suspended AND (c.suspended_until IS NULL OR c.suspended_until>now()))))
)
$$;
REVOKE ALL ON FUNCTION nargis_private.is_account_access_allowed(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION nargis_private.is_account_access_allowed(uuid,uuid) TO authenticated;
CREATE FUNCTION nargis_private.v5_is_super_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM nargis_private.owner_invitation i
 JOIN auth.users u ON u.id=i.claimed_by JOIN public.admin_members a ON a.user_id=u.id
 WHERE i.singleton AND i.claimed_at IS NOT NULL AND u.id=auth.uid()
 AND lower(u.email)=i.email AND i.email='abdelrahmanalaaegy@gmail.com'
 AND nargis_private.v5_verified_google(u.id))
$$;

REVOKE ALL ON FUNCTION nargis_private.v5_verified_google(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION nargis_private.v5_verified_google(uuid) TO authenticated;
REVOKE ALL ON FUNCTION nargis_private.v5_is_super_admin() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION nargis_private.set_admin_role_v1(p_user uuid,p_granted boolean,p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target_email text; owner_uid uuid; had_admin boolean; target_state text;
BEGIN
 IF auth.uid() IS NULL OR NOT nargis_private.v5_is_super_admin() THEN
  RAISE EXCEPTION 'super admin required' USING ERRCODE='42501';
 END IF;
 IF p_user IS NULL OR p_user=auth.uid() OR p_granted IS NULL OR p_reason IS NULL
  OR char_length(btrim(p_reason)) NOT BETWEEN 5 AND 500 THEN
  RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023';
 END IF;
 SELECT claimed_by INTO owner_uid FROM nargis_private.owner_invitation WHERE singleton FOR UPDATE;
 SELECT lower(email) INTO target_email FROM auth.users WHERE id=p_user FOR UPDATE;
 IF NOT FOUND OR p_user=owner_uid OR EXISTS(SELECT 1 FROM nargis_private.owner_invitation WHERE email=target_email) THEN
  RAISE EXCEPTION 'protected account' USING ERRCODE='42501';
 END IF;
 IF p_granted AND NOT nargis_private.v5_verified_google(p_user) THEN
  RAISE EXCEPTION 'target not eligible' USING ERRCODE='42501';
 END IF;
 SELECT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=p_user) INTO had_admin;
 IF had_admin=p_granted THEN RETURN false; END IF;
 IF p_granted THEN
  INSERT INTO public.admin_members(user_id) VALUES(p_user) ON CONFLICT DO NOTHING;
  target_state:='approved';
 ELSE
  DELETE FROM public.admin_members WHERE user_id=p_user;
  target_state:='revoked';
 END IF;
 INSERT INTO nargis_private.admin_access_requests_v5(user_id,state,requested_at,decided_at,decided_by,reason,revision)
 VALUES(p_user,target_state,now(),now(),auth.uid(),CASE WHEN p_granted THEN NULL ELSE btrim(p_reason) END,1)
 ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,decided_at=now(),decided_by=auth.uid(),
 reason=CASE WHEN p_granted THEN NULL ELSE btrim(p_reason) END,
 revision=nargis_private.admin_access_requests_v5.revision+1;
 INSERT INTO nargis_private.admin_control_audit(actor_id,target_type,target_id,action,reason,before_state,after_state)
 VALUES(auth.uid(),'admin_role',p_user,CASE WHEN p_granted THEN 'admin_grant' ELSE 'admin_revoke' END,
 btrim(p_reason),jsonb_build_object('is_admin',had_admin),jsonb_build_object('is_admin',p_granted));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION nargis_private.set_admin_role_v1(uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION nargis_private.set_admin_role_v1(uuid,boolean,text) TO authenticated;
CREATE FUNCTION public.set_admin_role_v1(p_user uuid,p_granted boolean,p_reason text)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT nargis_private.set_admin_role_v1(p_user,p_granted,p_reason)
$$;
REVOKE ALL ON FUNCTION public.set_admin_role_v1(uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_admin_role_v1(uuid,boolean,text) TO authenticated;

CREATE FUNCTION nargis_private.guard_business_admin_control_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE is_super boolean;
BEGIN
 IF auth.uid() IS NULL THEN RETURN NEW; END IF;
 is_super:=nargis_private.v5_is_super_admin();
 IF is_super THEN RETURN NEW; END IF;
 IF TG_OP='INSERT' THEN
  IF coalesce(NEW.admin_paused,false) OR NEW.admin_paused_until IS NOT NULL OR NEW.admin_pause_reason IS NOT NULL
   OR NEW.admin_deleted_at IS NOT NULL OR NEW.admin_deleted_by IS NOT NULL OR NEW.admin_deleted_reason IS NOT NULL
   OR NEW.admin_deleted_previous_status IS NOT NULL OR NEW.admin_deleted_previous_paused IS NOT NULL
   OR NEW.admin_deleted_previous_admin_paused IS NOT NULL OR NEW.admin_deleted_previous_admin_paused_until IS NOT NULL THEN
   RAISE EXCEPTION 'administrative business controls are read-only' USING ERRCODE='42501';
  END IF;
 ELSE
  IF NEW.admin_paused IS DISTINCT FROM OLD.admin_paused OR NEW.admin_paused_until IS DISTINCT FROM OLD.admin_paused_until
   OR NEW.admin_pause_reason IS DISTINCT FROM OLD.admin_pause_reason OR NEW.admin_deleted_at IS DISTINCT FROM OLD.admin_deleted_at
   OR NEW.admin_deleted_by IS DISTINCT FROM OLD.admin_deleted_by OR NEW.admin_deleted_reason IS DISTINCT FROM OLD.admin_deleted_reason
   OR NEW.admin_deleted_previous_status IS DISTINCT FROM OLD.admin_deleted_previous_status
   OR NEW.admin_deleted_previous_paused IS DISTINCT FROM OLD.admin_deleted_previous_paused
   OR NEW.admin_deleted_previous_admin_paused IS DISTINCT FROM OLD.admin_deleted_previous_admin_paused
   OR NEW.admin_deleted_previous_admin_paused_until IS DISTINCT FROM OLD.admin_deleted_previous_admin_paused_until THEN
   RAISE EXCEPTION 'administrative business controls are read-only' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION nargis_private.guard_business_admin_control_fields() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER business_admin_control_fields_guard BEFORE INSERT OR UPDATE ON public.businesses
FOR EACH ROW EXECUTE FUNCTION nargis_private.guard_business_admin_control_fields();

CREATE FUNCTION nargis_private.set_business_control_v1(
 p_business uuid,p_action text,p_reason text,p_until timestamptz,p_revision bigint
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.businesses%ROWTYPE; owner_uid uuid; next_status text;
BEGIN
 IF auth.uid() IS NULL OR NOT nargis_private.v5_is_super_admin() THEN
  RAISE EXCEPTION 'super admin required' USING ERRCODE='42501';
 END IF;
 IF p_business IS NULL OR p_action IS NULL OR p_action NOT IN ('pause','resume','delete','restore')
  OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 5 AND 500 OR p_revision IS NULL OR p_revision<1
  OR (p_action='pause' AND p_until IS NOT NULL AND p_until<=now()) THEN
  RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023';
 END IF;
 SELECT * INTO b FROM public.businesses WHERE id=p_business FOR UPDATE;
 IF NOT FOUND OR b.review_revision<>p_revision THEN RETURN false; END IF;
 SELECT owner_id INTO owner_uid FROM public.businesses WHERE id=p_business;
 IF EXISTS(SELECT 1 FROM nargis_private.owner_invitation i WHERE i.claimed_by=owner_uid) THEN
  RAISE EXCEPTION 'protected owner activity' USING ERRCODE='42501';
 END IF;
 IF b.admin_deleted_at IS NOT NULL AND p_action IN ('pause','resume') THEN
  RAISE EXCEPTION 'business deleted' USING ERRCODE='42501';
 END IF;
 IF p_action='pause' THEN
  IF b.admin_paused AND b.admin_paused_until IS NOT DISTINCT FROM p_until THEN RETURN false; END IF;
  UPDATE public.businesses SET admin_paused=true,admin_paused_until=p_until,admin_pause_reason=btrim(p_reason) WHERE id=p_business;
 ELSIF p_action='resume' THEN
  IF NOT b.admin_paused THEN RETURN false; END IF;
  UPDATE public.businesses SET admin_paused=false,admin_paused_until=NULL,admin_pause_reason=NULL WHERE id=p_business;
 ELSIF p_action='delete' THEN
  IF b.admin_deleted_at IS NOT NULL THEN RETURN false; END IF;
  UPDATE public.businesses SET admin_deleted_at=now(),admin_deleted_by=auth.uid(),admin_deleted_reason=btrim(p_reason),
   admin_deleted_previous_status=b.status,admin_deleted_previous_paused=b.paused,
   admin_deleted_previous_admin_paused=b.admin_paused,admin_deleted_previous_admin_paused_until=b.admin_paused_until,
   status='suspended',paused=true,review_reason=btrim(p_reason) WHERE id=p_business;
 ELSIF p_action='restore' THEN
  IF b.admin_deleted_at IS NULL THEN RETURN false; END IF;
  next_status:=coalesce(b.admin_deleted_previous_status,'pending');
  UPDATE public.businesses SET status=next_status,paused=coalesce(b.admin_deleted_previous_paused,false),
   admin_paused=coalesce(b.admin_deleted_previous_admin_paused,false),admin_paused_until=b.admin_deleted_previous_admin_paused_until,
   admin_pause_reason=NULL,admin_deleted_at=NULL,admin_deleted_by=NULL,admin_deleted_reason=NULL,
   admin_deleted_previous_status=NULL,admin_deleted_previous_paused=NULL,admin_deleted_previous_admin_paused=NULL,
   admin_deleted_previous_admin_paused_until=NULL,review_reason=NULL WHERE id=p_business;
 END IF;
 INSERT INTO nargis_private.admin_control_audit(actor_id,target_type,target_id,action,reason,before_state,after_state)
 VALUES(auth.uid(),'business',p_business,
  CASE p_action WHEN 'pause' THEN 'business_pause' WHEN 'resume' THEN 'business_resume'
   WHEN 'delete' THEN 'business_soft_delete' ELSE 'business_restore' END,
  btrim(p_reason),jsonb_build_object('status',b.status,'paused',b.paused,'admin_paused',b.admin_paused,
   'admin_paused_until',b.admin_paused_until,'deleted_at',b.admin_deleted_at),
  jsonb_build_object('status',CASE WHEN p_action='delete' THEN 'suspended' WHEN p_action='restore' THEN next_status ELSE b.status END,
   'admin_paused',CASE WHEN p_action='pause' THEN true WHEN p_action='resume' THEN false WHEN p_action='delete' THEN b.admin_paused ELSE coalesce(b.admin_deleted_previous_admin_paused,false) END,
   'admin_paused_until',CASE WHEN p_action='pause' THEN p_until WHEN p_action='resume' THEN NULL ELSE b.admin_paused_until END,
   'deleted_at',CASE WHEN p_action='delete' THEN now() WHEN p_action='restore' THEN NULL ELSE b.admin_deleted_at END));
 RETURN true;
END $$;
CREATE FUNCTION public.set_business_control_v1(
 p_business uuid,p_action text,p_reason text,p_until timestamptz,p_revision bigint
) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT nargis_private.set_business_control_v1(p_business,p_action,p_reason,p_until,p_revision)
$$;

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
CREATE POLICY businesses_authenticated_read ON public.businesses FOR SELECT TO authenticated
 USING(owner_id=(SELECT auth.uid()) OR EXISTS(SELECT 1 FROM public.admin_members a WHERE a.user_id=(SELECT auth.uid())));
CREATE POLICY businesses_authenticated_update ON public.businesses FOR UPDATE TO authenticated
 USING(owner_id=(SELECT auth.uid()) OR EXISTS(SELECT 1 FROM public.admin_members a WHERE a.user_id=(SELECT auth.uid())))
 WITH CHECK(owner_id=(SELECT auth.uid()) OR EXISTS(SELECT 1 FROM public.admin_members a WHERE a.user_id=(SELECT auth.uid())));
CREATE POLICY nargis_active_session_guard ON public.businesses AS RESTRICTIVE FOR ALL TO authenticated
 USING(nargis_private.is_account_access_allowed((SELECT auth.uid()),nullif(auth.jwt()->>'session_id','')::uuid))
 WITH CHECK(nargis_private.is_account_access_allowed((SELECT auth.uid()),nullif(auth.jwt()->>'session_id','')::uuid));
GRANT USAGE ON SCHEMA auth,nargis_private TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid(),auth.jwt(),nargis_private.is_account_access_allowed(uuid,uuid),
 nargis_private.set_business_control_v1(uuid,text,text,timestamptz,bigint),
 public.set_business_control_v1(uuid,text,text,timestamptz,bigint),
 public.set_admin_role_v1(uuid,boolean,text) TO authenticated;
GRANT SELECT(user_id) ON public.admin_members TO authenticated;
GRANT SELECT,UPDATE(name) ON public.businesses TO authenticated;
"""

def set_actor(cur, sub, session):
    cur.execute("RESET ROLE")
    claims={"sub":sub,"session_id":session}
    cur.execute("SELECT set_config('request.jwt.claim.sub',%s,true)",(sub,))
    cur.execute("SELECT set_config('request.jwt.claims',%s,true)",(json.dumps(claims),))
    cur.execute("SET LOCAL ROLE authenticated")

def main():
    report={"generated_at":datetime.now(timezone.utc).isoformat(),"postgresql":None,
      "checks":[],"safety":{"ephemeral_only":True,"synthetic_only":True,"supabase_used":False,
      "production_used":False,"application_policy_changed":False,"migration_changed":False,"rollback":False}}
    conn=psycopg.connect(DSN)
    try:
      with conn.cursor() as c:
        c.execute("SET LOCAL statement_timeout='60s'; SET LOCAL lock_timeout='5s'")
        c.execute("SELECT current_setting('server_version')")
        report["postgresql"]=c.fetchone()[0]
        if not report["postgresql"].startswith("17."): raise RuntimeError("PostgreSQL 17 required")
        c.execute(DDL)
        set_actor(c,UID,SESSION)
        c.execute("SELECT public.set_business_control_v1(%s,'pause','valid-session test',now()+interval '1 day',1)",(BIZ,))
        valid_rpc=bool(c.fetchone()[0])
        c.execute("RESET ROLE")
        c.execute("UPDATE public.businesses SET admin_paused=false,admin_paused_until=NULL,admin_pause_reason=NULL WHERE id=%s",(BIZ,))
        c.execute("DELETE FROM auth.sessions WHERE id=%s",(SESSION,))
        set_actor(c,UID,SESSION)
        c.execute("UPDATE public.businesses SET name='direct revoked-session update' WHERE id=%s",(BIZ,))
        direct_rows=c.rowcount
        rpc_error=None
        c.execute("SAVEPOINT revoked_rpc_attempt")
        try:
          c.execute("SELECT public.set_business_control_v1(%s,'pause','revoked-session test',now()+interval '1 day',1)",(BIZ,))
          revoked_rpc=bool(c.fetchone()[0])
          c.execute("RELEASE SAVEPOINT revoked_rpc_attempt")
        except Exception as e:
          c.execute("ROLLBACK TO SAVEPOINT revoked_rpc_attempt")
          c.execute("RELEASE SAVEPOINT revoked_rpc_attempt")
          revoked_rpc=False
          rpc_error={"type":type(e).__name__,"sqlstate":getattr(e,"sqlstate",None)}
        c.execute("SELECT public.set_admin_role_v1(%s,true,'revoked-session admin grant test')",("51000000-0000-0000-0000-000000000009",))
        revoked_admin_grant=bool(c.fetchone()[0])
        c.execute("RESET ROLE")
        c.execute("SELECT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=%s)",("51000000-0000-0000-0000-000000000009",))
        target_became_admin=bool(c.fetchone()[0])
        c.execute("SELECT admin_paused,nargis_private.is_account_access_allowed(%s,%s) FROM public.businesses WHERE id=%s",
                  (UID,SESSION,BIZ))
        paused,session_valid=c.fetchone()
        report["checks"]=[
          {"case":"valid_session_superadmin_rpc","accepted":valid_rpc,"expected":True},
          {"case":"revoked_session_direct_table_update","rows_affected":direct_rows,"expected_rows_affected":0},
          {"case":"revoked_session_superadmin_rpc","accepted":revoked_rpc,"expected":False,"error":rpc_error},
          {"case":"revoked_session_predicate","is_account_access_allowed":session_valid,"expected":False},
          {"case":"business_admin_pause_after_revoked_rpc","admin_paused":paused,"expected":False},
          {"case":"revoked_session_public_set_admin_role_rpc","accepted":revoked_admin_grant,"expected":False},
          {"case":"revoked_session_granted_admin_membership","target_is_admin":target_became_admin,"expected":False}
        ]
        report["security_gap_found"]=bool(revoked_rpc and paused and revoked_admin_grant and target_became_admin and not session_valid and direct_rows==0)
        report["safety"]["rollback"]=True
        conn.rollback()
      OUT.parent.mkdir(parents=True,exist_ok=True)
      OUT.write_text(json.dumps(report,indent=2),encoding="utf-8")
      print(json.dumps({"postgresql":report["postgresql"],"checks":report["checks"],
        "security_gap_found":report["security_gap_found"],"safety":report["safety"]},indent=2))
    finally:
      conn.close()

if __name__=="__main__": main()
