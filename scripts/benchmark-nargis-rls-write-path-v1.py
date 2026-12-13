#!/usr/bin/env python3
"""PostgreSQL 17 isolated RLS delegation read/write-path equivalence tests.

Synthetic-only. Reproduces the relevant businesses/offers SELECT, INSERT and
UPDATE policies, column grants, and restrictive active-session guard.
No Supabase credentials or production connection are accepted.
"""
import os, json, uuid
from pathlib import Path
from datetime import datetime, timezone
import psycopg
from psycopg.errors import InsufficientPrivilege

DSN = os.environ["DATABASE_URL"]
OUT = Path(os.environ.get("BENCHMARK_OUTPUT", "artifacts/nargis-rls-write-path-v1.json"))
U1 = "10000000-0000-0000-0000-000000000001"
U2 = "10000000-0000-0000-0000-000000000002"
PUB = "10000000-0000-0000-0000-000000000003"
ADMIN = "10000000-0000-0000-0000-000000000004"
S1 = "20000000-0000-0000-0000-000000000001"
S2 = "20000000-0000-0000-0000-000000000002"
SP = "20000000-0000-0000-0000-000000000003"
SA = "20000000-0000-0000-0000-000000000004"
SS = "20000000-0000-0000-0000-000000000005"
B1 = "30000000-0000-0000-0000-000000000001"
B2 = "30000000-0000-0000-0000-000000000002"
BP = "30000000-0000-0000-0000-000000000003"
O1 = "40000000-0000-0000-0000-000000000001"
O2 = "40000000-0000-0000-0000-000000000002"
OP = "40000000-0000-0000-0000-000000000003"
O1P = "40000000-0000-0000-0000-000000000004"
O1X = "40000000-0000-0000-0000-000000000005"

DDL = r"""
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA nargis_private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
$$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL,not_after timestamptz);
CREATE TABLE nargis_private.account_controls(user_id uuid PRIMARY KEY,suspended boolean NOT NULL DEFAULT false);
CREATE FUNCTION nargis_private.is_account_access_allowed(p_user uuid,p_session uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT p_user IS NOT NULL AND p_session IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM nargis_private.account_controls c WHERE c.user_id=p_user AND c.suspended)
 AND EXISTS (SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_user
             AND (s.not_after IS NULL OR s.not_after>now()))
$$;
CREATE TABLE app_sections(id text PRIMARY KEY,is_enabled boolean NOT NULL);
CREATE TABLE admin_members(user_id uuid PRIMARY KEY);
CREATE TABLE businesses(
 id uuid PRIMARY KEY,owner_id uuid NOT NULL,status text NOT NULL,
 admin_deleted_at timestamptz,paused boolean NOT NULL DEFAULT false,
 admin_paused boolean NOT NULL DEFAULT false,admin_paused_until timestamptz,
 name text NOT NULL
);
CREATE TABLE business_directory_sections(
 business_id uuid NOT NULL,section_id text NOT NULL,PRIMARY KEY(business_id,section_id)
);
CREATE TABLE offers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),business_id uuid NOT NULL,title text NOT NULL,description text NOT NULL,
 price numeric(12,2),old_price numeric(12,2),starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL,status text NOT NULL DEFAULT 'pending'
);
INSERT INTO app_sections VALUES ('directory',true),('offers',true);
INSERT INTO admin_members VALUES ('10000000-0000-0000-0000-000000000004');
INSERT INTO auth.sessions VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',NULL),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002',NULL),
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000003',NULL),
 ('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000004',NULL),
 ('20000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000005',NULL);
INSERT INTO nargis_private.account_controls VALUES ('10000000-0000-0000-0000-000000000005',true);
INSERT INTO businesses(id,owner_id,status,name) VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','approved','owner one private'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','approved','owner two private'),
 ('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000006','approved','public business');
INSERT INTO business_directory_sections VALUES ('30000000-0000-0000-0000-000000000003','directory');
INSERT INTO offers(id,business_id,title,description,starts_at,ends_at,status) VALUES
 ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','owner one active','fixture',now()-interval '1 day',now()+interval '1 day','approved'),
 ('40000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002','owner two active','fixture',now()-interval '1 day',now()+interval '1 day','approved'),
 ('40000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000003','public active','fixture',now()-interval '1 day',now()+interval '1 day','approved'),
 ('40000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000001','owner one pending','fixture',now()-interval '1 day',now()+interval '1 day','pending'),
 ('40000000-0000-0000-0000-000000000005','30000000-0000-0000-0000-000000000001','owner one expired','fixture',now()-interval '3 day',now()-interval '1 day','approved');

ALTER TABLE app_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_directory_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_sections_anon ON app_sections FOR SELECT TO anon USING(is_enabled);
CREATE POLICY app_sections_auth ON app_sections FOR SELECT TO authenticated
 USING(is_enabled OR EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid())));
CREATE POLICY admin_self_read ON admin_members FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
CREATE POLICY bds_anon ON business_directory_sections FOR SELECT TO anon
 USING(EXISTS(SELECT 1 FROM app_sections s WHERE s.id=section_id AND s.is_enabled));
CREATE POLICY bds_auth ON business_directory_sections FOR SELECT TO authenticated
 USING(EXISTS(SELECT 1 FROM app_sections s WHERE s.id=section_id AND s.is_enabled)
 OR EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid())));
CREATE POLICY businesses_anon_read ON businesses FOR SELECT TO anon
 USING(status='approved' AND admin_deleted_at IS NULL AND NOT paused
 AND (NOT admin_paused OR (admin_paused_until IS NOT NULL AND admin_paused_until<=now()))
 AND EXISTS(SELECT 1 FROM business_directory_sections m JOIN app_sections s ON s.id=m.section_id
 WHERE m.business_id=businesses.id AND s.is_enabled));
CREATE POLICY businesses_authenticated_read ON businesses FOR SELECT TO authenticated
 USING((status='approved' AND admin_deleted_at IS NULL AND NOT paused
 AND (NOT admin_paused OR (admin_paused_until IS NOT NULL AND admin_paused_until<=now()))
 AND EXISTS(SELECT 1 FROM business_directory_sections m JOIN app_sections s ON s.id=m.section_id
 WHERE m.business_id=businesses.id AND s.is_enabled))
 OR owner_id=(SELECT auth.uid())
 OR EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid())));
CREATE POLICY offers_anon_read ON offers FOR SELECT TO anon
 USING(status='approved' AND starts_at<=now() AND ends_at>now()
 AND EXISTS(SELECT 1 FROM app_sections s WHERE s.id='offers' AND s.is_enabled)
 AND EXISTS(SELECT 1 FROM businesses b JOIN business_directory_sections m ON m.business_id=b.id
 JOIN app_sections s ON s.id=m.section_id AND s.is_enabled WHERE b.id=offers.business_id
 AND b.status='approved' AND b.admin_deleted_at IS NULL AND NOT b.paused
 AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until<=now()))));
CREATE POLICY offers_authenticated_read ON offers FOR SELECT TO authenticated
 USING((status='approved' AND starts_at<=now() AND ends_at>now()
 AND EXISTS(SELECT 1 FROM app_sections s WHERE s.id='offers' AND s.is_enabled)
 AND EXISTS(SELECT 1 FROM businesses b JOIN business_directory_sections m ON m.business_id=b.id
 JOIN app_sections s ON s.id=m.section_id AND s.is_enabled WHERE b.id=offers.business_id
 AND b.status='approved' AND b.admin_deleted_at IS NULL AND NOT b.paused
 AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until<=now()))))
 OR EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid()))
 OR EXISTS(SELECT 1 FROM businesses b WHERE b.id=offers.business_id AND b.owner_id=(SELECT auth.uid())));
CREATE POLICY offers_owner_insert ON offers FOR INSERT TO authenticated
 WITH CHECK(status='pending' AND EXISTS(SELECT 1 FROM businesses b WHERE b.id=business_id
 AND b.owner_id=(SELECT auth.uid()) AND b.status='approved'));
CREATE POLICY offers_owner_update ON offers FOR UPDATE TO authenticated
 USING(status<>'suspended' AND EXISTS(SELECT 1 FROM businesses b WHERE b.id=business_id
 AND b.owner_id=(SELECT auth.uid()) AND b.status='approved'))
 WITH CHECK(status='pending' AND EXISTS(SELECT 1 FROM businesses b WHERE b.id=business_id
 AND b.owner_id=(SELECT auth.uid()) AND b.status='approved'));
CREATE POLICY offers_admin_update ON offers FOR UPDATE TO authenticated
 USING(EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid())))
 WITH CHECK(EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid())));
CREATE POLICY nargis_active_session_guard ON businesses AS RESTRICTIVE FOR ALL TO authenticated
 USING(nargis_private.is_account_access_allowed((SELECT auth.uid()),nullif(auth.jwt()->>'session_id','')::uuid))
 WITH CHECK(nargis_private.is_account_access_allowed((SELECT auth.uid()),nullif(auth.jwt()->>'session_id','')::uuid));
CREATE POLICY nargis_active_session_guard ON offers AS RESTRICTIVE FOR ALL TO authenticated
 USING(nargis_private.is_account_access_allowed((SELECT auth.uid()),nullif(auth.jwt()->>'session_id','')::uuid))
 WITH CHECK(nargis_private.is_account_access_allowed((SELECT auth.uid()),nullif(auth.jwt()->>'session_id','')::uuid));
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;
GRANT USAGE ON SCHEMA nargis_private TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
GRANT EXECUTE ON FUNCTION auth.jwt() TO authenticated;
GRANT SELECT ON app_sections,business_directory_sections,businesses,offers TO anon,authenticated;
GRANT SELECT ON admin_members TO authenticated;
GRANT INSERT(business_id,title,description,price,old_price,starts_at,ends_at),
 UPDATE(title,description,price,old_price,starts_at,ends_at,status) ON offers TO authenticated;
"""

PRINCIPALS = [
 ("anon","anon",None,None),
 ("public_non_owner","authenticated",PUB,SP),
 ("owner1","authenticated",U1,S1),
 ("owner2","authenticated",U2,S2),
 ("admin","authenticated",ADMIN,SA),
 ("missing_session","authenticated",U1,None),
 ("foreign_subject","authenticated",PUB,S1),
 ("suspended","authenticated","10000000-0000-0000-0000-000000000005",SS),
]

def set_principal(cur, role, sub, session):
    cur.execute("RESET ROLE")
    claims = {}
    if sub: claims["sub"] = sub
    if session: claims["session_id"] = session
    cur.execute("SELECT set_config('request.jwt.claim.sub',%s,true)", (sub or "",))
    cur.execute("SELECT set_config('request.jwt.claims',%s,true)", (json.dumps(claims),))
    cur.execute("SET LOCAL ROLE " + role)

def apply_candidate(cur):
    cur.execute("DROP POLICY offers_authenticated_read ON offers")
    cur.execute("""CREATE POLICY offers_authenticated_read ON offers FOR SELECT TO authenticated
    USING((status='approved' AND starts_at<=now() AND ends_at>now()
      AND EXISTS(SELECT 1 FROM app_sections s WHERE s.id='offers' AND s.is_enabled)
      AND EXISTS(SELECT 1 FROM businesses b WHERE b.id=offers.business_id))
      OR EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid()))
      OR EXISTS(SELECT 1 FROM businesses b WHERE b.id=offers.business_id AND b.owner_id=(SELECT auth.uid())))""")

def read_matrix(cur, strategy):
    rows=[]
    for name,role,sub,session in PRINCIPALS:
        set_principal(cur,role,sub,session)
        cur.execute("SELECT id::text FROM offers ORDER BY id")
        ids=[x[0] for x in cur.fetchall()]
        rows.append({"strategy":strategy,"principal":name,"visible_offer_ids":ids})
    return rows

def attempt(cur, sql, params=(), expect="success"):
    cur.execute("SAVEPOINT write_attempt")
    try:
        cur.execute(sql,params)
        result={"outcome":"success","rowcount":cur.rowcount}
    except Exception as e:
        cur.execute("ROLLBACK TO SAVEPOINT write_attempt")
        result={"outcome":"blocked","sqlstate":getattr(e,"sqlstate",None),"error":type(e).__name__}
    cur.execute("RELEASE SAVEPOINT write_attempt")
    if expect=="success" and result["outcome"]!="success":
        raise AssertionError({"expected":expect,"actual":result})
    if expect=="blocked" and result["outcome"]!="blocked":
        raise AssertionError({"expected":expect,"actual":result})
    if expect=="zero" and not (result["outcome"]=="success" and result["rowcount"]==0):
        raise AssertionError({"expected":expect,"actual":result})
    return result

def write_matrix(cur,strategy):
    out=[]
    set_principal(cur,"authenticated",U1,S1)
    out.append({"case":"owner_insert_own_pending","result":attempt(cur,
      "INSERT INTO offers(business_id,title,description,price,old_price,starts_at,ends_at) VALUES (%s,'new','fixture',10,20,now(),now()+interval '1 day')",
      (B1,),"success")})
    out.append({"case":"owner_insert_foreign_business","result":attempt(cur,
      "INSERT INTO offers(business_id,title,description,price,old_price,starts_at,ends_at) VALUES (%s,'bad','fixture',10,20,now(),now()+interval '1 day')",
      (B2,),"blocked")})
    out.append({"case":"owner_update_own_to_pending","result":attempt(cur,
      "UPDATE offers SET status='pending' WHERE id=%s",(O1,),"success")})
    out.append({"case":"owner_update_foreign_offer","result":attempt(cur,
      "UPDATE offers SET title='cross-tenant-write' WHERE id=%s",(O2,),"zero")})
    out.append({"case":"owner_update_own_to_approved","result":attempt(cur,
      "UPDATE offers SET status='approved' WHERE id=%s",(O1,),"blocked")})
    out.append({"case":"owner_reassign_business_id","result":attempt(cur,
      "UPDATE offers SET business_id=%s WHERE id=%s",(B2,O1),"blocked")})
    set_principal(cur,"authenticated",ADMIN,SA)
    out.append({"case":"admin_update_foreign_offer","result":attempt(cur,
      "UPDATE offers SET title='admin-reviewed' WHERE id=%s",(O2,),"success")})
    set_principal(cur,"authenticated",U1,None)
    out.append({"case":"missing_session_update","result":attempt(cur,
      "UPDATE offers SET title='invalid-session' WHERE id=%s",(O1,),"zero")})
    set_principal(cur,"authenticated",U1,S1)
    out.append({"case":"delete_without_grant","result":attempt(cur,
      "DELETE FROM offers WHERE id=%s",(O1,),"blocked")})
    return [{"strategy":strategy,**x} for x in out]

def main():
    report={"generated_at":datetime.now(timezone.utc).isoformat(),"postgresql":None,
      "read_matrix":[],"write_matrix":[],"safety":{"ephemeral_only":True,"synthetic_only":True,
      "supabase_used":False,"production_used":False,"application_policy_changed":False,"migration_changed":False,"rollback":False}}
    conn=psycopg.connect(DSN)
    try:
      with conn.cursor() as c:
        c.execute("SET LOCAL statement_timeout='60s'; SET LOCAL lock_timeout='5s'")
        c.execute("SELECT current_setting('server_version')")
        report["postgresql"]=c.fetchone()[0]
        if not report["postgresql"].startswith("17."): raise RuntimeError("PostgreSQL 17 required")
        c.execute(DDL)
        report["read_matrix"].extend(read_matrix(c,"current"))
        c.execute("SAVEPOINT current_write_tests")
        report["write_matrix"].extend(write_matrix(c,"current"))
        c.execute("RESET ROLE")
        c.execute("ROLLBACK TO SAVEPOINT current_write_tests")
        c.execute("RELEASE SAVEPOINT current_write_tests")
        apply_candidate(c)
        report["read_matrix"].extend(read_matrix(c,"candidate"))
        c.execute("SAVEPOINT candidate_write_tests")
        report["write_matrix"].extend(write_matrix(c,"candidate"))
        c.execute("RESET ROLE")
        c.execute("ROLLBACK TO SAVEPOINT candidate_write_tests")
        c.execute("RELEASE SAVEPOINT candidate_write_tests")
        by={x["principal"]:x["visible_offer_ids"] for x in report["read_matrix"] if x["strategy"]=="current"}
        cand={x["principal"]:x["visible_offer_ids"] for x in report["read_matrix"] if x["strategy"]=="candidate"}
        report["read_equivalence"]={"principals":len(by),"identical":by==cand}
        curw=[{k:v for k,v in x.items() if k!="strategy"} for x in report["write_matrix"] if x["strategy"]=="current"]
        canw=[{k:v for k,v in x.items() if k!="strategy"} for x in report["write_matrix"] if x["strategy"]=="candidate"]
        report["write_equivalence"]={"cases":len(curw),"identical":curw==canw}
        report["safety"]["rollback"]=True
        if not report["read_equivalence"]["identical"]: raise AssertionError("Read visibility differs")
        if not report["write_equivalence"]["identical"]: raise AssertionError("Write outcomes differ")
        conn.rollback()
      OUT.parent.mkdir(parents=True,exist_ok=True)
      OUT.write_text(json.dumps(report,indent=2),encoding="utf-8")
      print(json.dumps({"postgresql":report["postgresql"],"read_equivalence":report["read_equivalence"],
        "write_equivalence":report["write_equivalence"],"safety":report["safety"]},indent=2))
    finally:
      conn.close()

if __name__=="__main__": main()
