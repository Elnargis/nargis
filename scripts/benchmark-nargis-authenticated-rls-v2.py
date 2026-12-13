#!/usr/bin/env python3
"""Corrected authenticated-RLS benchmark; ephemeral PostgreSQL 17 and synthetic data only."""
import os, json, statistics, hashlib, uuid
from pathlib import Path
from datetime import datetime, timezone
import psycopg

DSN=os.environ["DATABASE_URL"]
OUT=Path(os.environ.get("BENCHMARK_OUTPUT","artifacts/nargis-authenticated-rls-v2.json"))
REPEATS=int(os.environ.get("BENCHMARK_REPEATS","5"))
UID1=str(uuid.UUID(hashlib.md5(b"owner-1").hexdigest()))
UID2=str(uuid.UUID(hashlib.md5(b"owner-2").hexdigest()))
ADMIN=str(uuid.UUID(hashlib.md5(b"admin-user").hexdigest()))
PUBLIC_UID=str(uuid.UUID(hashlib.md5(b"public-user").hexdigest()))
TARGET=str(uuid.UUID(hashlib.md5(b"biz-10").hexdigest()))
OTHER_PRIVATE=str(uuid.UUID(hashlib.md5(b"biz-9").hexdigest()))
OTHER_OWNER_BIZ=str(uuid.UUID(hashlib.md5(b"biz-4018").hexdigest()))
NOW="2026-12-13 12:00:00+00"

SETUP=r"""
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth; CREATE SCHEMA nargis_public_lookup AUTHORIZATION postgres;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE TABLE app_sections(id text PRIMARY KEY,is_enabled boolean NOT NULL);
CREATE TABLE admin_members(user_id uuid PRIMARY KEY);
CREATE TABLE businesses(id uuid PRIMARY KEY,owner_id uuid NOT NULL,name text NOT NULL,
 description text NOT NULL,status text NOT NULL,category_id int NOT NULL,area_id int NOT NULL,
 paused boolean NOT NULL DEFAULT false,admin_deleted_at timestamptz,
 admin_paused boolean NOT NULL DEFAULT false,admin_paused_until timestamptz,
 public_phone text,created_at timestamptz NOT NULL);
CREATE TABLE business_directory_sections(business_id uuid NOT NULL,section_id text NOT NULL,
 PRIMARY KEY(business_id,section_id));
CREATE TABLE catalog_items(id uuid PRIMARY KEY,business_id uuid NOT NULL,kind text NOT NULL,
 name text NOT NULL,description text NOT NULL,price numeric(12,2),available boolean NOT NULL,
 status text NOT NULL,created_at timestamptz NOT NULL);
CREATE TABLE offers(id uuid PRIMARY KEY,business_id uuid NOT NULL,title text NOT NULL,
 description text NOT NULL,price numeric(12,2),old_price numeric(12,2),
 starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL,status text NOT NULL,
 created_at timestamptz NOT NULL);

INSERT INTO app_sections VALUES ('directory',true),('offers',true);
INSERT INTO businesses
SELECT md5('biz-'||g)::uuid,md5('owner-'||CASE WHEN g<=4000 THEN 1 ELSE 2+(g%98) END)::uuid,
 'Business '||g,repeat('business description ',5),
 CASE WHEN g%10<8 THEN 'approved' WHEN g%10=8 THEN 'pending' ELSE 'suspended' END,
 1+(g%12),1+(g%20),(g%37=0),CASE WHEN g%101=0 THEN now() END,
 (g%53=0),CASE WHEN g%53=0 THEN now()-interval '1 day' END,
 '+201000000000',timestamptz '2025-01-01'+(g%100000)*interval '1 minute'
FROM generate_series(1,12000) g;
INSERT INTO business_directory_sections
SELECT id,'directory' FROM businesses WHERE (substring(id::text,1,8) IS NOT NULL)
AND id IN (SELECT md5('biz-'||g)::uuid FROM generate_series(1,12000) g WHERE g%7<>0);
INSERT INTO catalog_items
SELECT md5('item-'||g)::uuid,
 md5('biz-'||CASE WHEN g<=200000 THEN 1+((g-1)/1000)
 WHEN g<=400000 THEN 201+((g-200001)/100) ELSE 2201+((g-400001)%9800) END)::uuid,
 (ARRAY['product','menu','service'])[1+(g%3)],'Catalog item '||g,
 repeat('catalog description ',4),(g%5000)::numeric/10,(g%9<>0),
 CASE WHEN g%10<8 THEN 'approved' WHEN g%10=8 THEN 'pending' ELSE 'suspended' END,
 timestamptz '2025-01-01'+(g%80000)*interval '1 minute'
FROM generate_series(1,500000) g;
INSERT INTO offers
SELECT md5('offer-'||g)::uuid,
 md5('biz-'||CASE WHEN g<=100000 THEN 1+((g-1)/500)
 WHEN g<=200000 THEN 201+((g-100001)/50) ELSE 2201+((g-200001)%9800) END)::uuid,
 'Offer title '||g,repeat('offer description ',4),(g%5000)::numeric/10,(g%5000+100)::numeric/10,
 timestamptz '2026-12-01'+(g%2000)*interval '1 minute',
 timestamptz '2026-12-20'+(g%2000)*interval '1 minute',
 CASE WHEN g%10<8 THEN 'approved' WHEN g%10=8 THEN 'pending' ELSE 'suspended' END,
 timestamptz '2025-01-01'+(g%80000)*interval '1 minute'
FROM generate_series(1,250000) g;

CREATE INDEX businesses_owner_idx ON businesses(owner_id);
CREATE INDEX catalog_business_idx ON catalog_items(business_id);
CREATE INDEX catalog_discovery_idx ON catalog_items(status,available,created_at DESC);
CREATE INDEX offers_business_idx ON offers(business_id);
CREATE INDEX offers_discovery_idx ON offers(status,ends_at,starts_at);
CREATE INDEX businesses_directory_owner_idx ON business_directory_sections(business_id,section_id);
CREATE INDEX business_directory_section_idx ON business_directory_sections(section_id,business_id);

ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_directory_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;

CREATE POLICY app_sections_anon_read ON app_sections FOR SELECT TO anon USING(is_enabled);
CREATE POLICY app_sections_authenticated_read ON app_sections FOR SELECT TO authenticated
 USING(is_enabled OR EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid())));

CREATE POLICY bds_anon ON business_directory_sections FOR SELECT TO anon
 USING (EXISTS(SELECT 1 FROM app_sections s WHERE s.id=business_directory_sections.section_id AND s.is_enabled));
CREATE POLICY bds_authenticated ON business_directory_sections FOR SELECT TO authenticated
 USING (EXISTS(SELECT 1 FROM app_sections s WHERE s.id=business_directory_sections.section_id AND s.is_enabled)
 OR EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid())));

CREATE POLICY businesses_anon_read ON businesses FOR SELECT TO anon
 USING (status='approved' AND admin_deleted_at IS NULL AND NOT paused
 AND (NOT admin_paused OR (admin_paused_until IS NOT NULL AND admin_paused_until<=now()))
 AND EXISTS(SELECT 1 FROM business_directory_sections m JOIN app_sections s ON s.id=m.section_id
 WHERE m.business_id=businesses.id AND s.is_enabled));
CREATE POLICY businesses_authenticated_read ON businesses FOR SELECT TO authenticated
 USING ((status='approved' AND admin_deleted_at IS NULL AND NOT paused
 AND (NOT admin_paused OR (admin_paused_until IS NOT NULL AND admin_paused_until<=now()))
 AND EXISTS(SELECT 1 FROM business_directory_sections m JOIN app_sections s ON s.id=m.section_id
 WHERE m.business_id=businesses.id AND s.is_enabled))
 OR owner_id=(SELECT auth.uid())
 OR EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid())));

CREATE VIEW nargis_public_lookup.visible_business_ids WITH (security_barrier=true) AS
 SELECT b.id AS business_id FROM businesses b
 WHERE b.status='approved' AND b.admin_deleted_at IS NULL AND NOT b.paused
 AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until<=now()))
 AND EXISTS(SELECT 1 FROM business_directory_sections m JOIN app_sections s ON s.id=m.section_id
 WHERE m.business_id=b.id AND s.is_enabled);
REVOKE ALL ON SCHEMA nargis_public_lookup FROM PUBLIC;
GRANT USAGE ON SCHEMA nargis_public_lookup TO anon;
REVOKE ALL ON nargis_public_lookup.visible_business_ids FROM PUBLIC;
GRANT SELECT ON nargis_public_lookup.visible_business_ids TO anon;

CREATE POLICY catalog_items_anon_read ON catalog_items FOR SELECT TO anon
 USING(status='approved' AND available AND EXISTS(SELECT 1 FROM nargis_public_lookup.visible_business_ids v
 WHERE v.business_id=catalog_items.business_id));
CREATE POLICY catalog_items_authenticated_read ON catalog_items FOR SELECT TO authenticated
 USING((status='approved' AND available AND EXISTS(SELECT 1 FROM businesses b
 JOIN business_directory_sections m ON m.business_id=b.id JOIN app_sections s ON s.id=m.section_id AND s.is_enabled
 WHERE b.id=catalog_items.business_id AND b.status='approved' AND b.admin_deleted_at IS NULL
 AND NOT b.paused AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until<=now()))))
 OR EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid()))
 OR EXISTS(SELECT 1 FROM businesses b WHERE b.id=catalog_items.business_id AND b.owner_id=(SELECT auth.uid())));

CREATE POLICY offers_anon_read ON offers FOR SELECT TO anon
 USING(status='approved' AND starts_at<=now() AND ends_at>now()
 AND EXISTS(SELECT 1 FROM app_sections s WHERE s.id='offers' AND s.is_enabled)
 AND EXISTS(SELECT 1 FROM nargis_public_lookup.visible_business_ids v WHERE v.business_id=offers.business_id));
CREATE POLICY offers_authenticated_read ON offers FOR SELECT TO authenticated
 USING((status='approved' AND starts_at<=now() AND ends_at>now()
 AND EXISTS(SELECT 1 FROM app_sections s WHERE s.id='offers' AND s.is_enabled)
 AND EXISTS(SELECT 1 FROM businesses b JOIN business_directory_sections m ON m.business_id=b.id
 JOIN app_sections s ON s.id=m.section_id AND s.is_enabled WHERE b.id=offers.business_id
 AND b.status='approved' AND b.admin_deleted_at IS NULL AND NOT b.paused
 AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until<=now()))))
 OR EXISTS(SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid()))
 OR EXISTS(SELECT 1 FROM businesses b WHERE b.id=offers.business_id AND b.owner_id=(SELECT auth.uid())));

GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
GRANT SELECT ON app_sections,business_directory_sections,admin_members,businesses,catalog_items,offers TO anon,authenticated;
INSERT INTO admin_members VALUES (md5('admin-user')::uuid);
ANALYZE app_sections; ANALYZE admin_members; ANALYZE business_directory_sections;
ANALYZE businesses; ANALYZE catalog_items; ANALYZE offers;
"""

def walk(n):
 yield n
 for c in n.get("Plans",[]): yield from walk(c)
def summary(doc):
 root=doc[0]; p=root["Plan"]; nodes=list(walk(p))
 return {"planning_ms":root.get("Planning Time"),"execution_ms":root.get("Execution Time"),
 "shared_hit":p.get("Shared Hit Blocks",0),
 "shared_read":p.get("Shared Read Blocks",0),
 "rows_removed_by_filter":sum(n.get("Rows Removed by Filter",0) for n in nodes),
 "nodes":[{"type":n.get("Node Type"),"relation":n.get("Relation Name"),"index":n.get("Index Name"),
 "actual_rows":n.get("Actual Rows"),"loops":n.get("Actual Loops"),
 "rows_removed_filter":n.get("Rows Removed by Filter"),"rows_removed_index":n.get("Rows Removed by Index Recheck"),
 "hit":n.get("Shared Hit Blocks"),"read":n.get("Shared Read Blocks"),
 "subplan":n.get("Subplan Name"),"sort_method":n.get("Sort Method")} for n in nodes]}
def main():
 report={"generated_at":datetime.now(timezone.utc).isoformat(),"fixture":{"businesses":12000,"catalog_items":500000,"offers":250000},
 "postgresql":None,"repeats":REPEATS,"workloads":[],"access_checks":[],"safety":{"supabase_used":False,"production_used":False,"ephemeral_only":True,"rollback":False}}
 conn=psycopg.connect(DSN)
 try:
  with conn.cursor() as c:
   c.execute("SET LOCAL statement_timeout='90s'; SET LOCAL lock_timeout='5s'; SET LOCAL work_mem='32MB'")
   c.execute("SELECT current_setting('server_version')"); report["postgresql"]=c.fetchone()[0]
   if not report["postgresql"].startswith("17."): raise RuntimeError("PostgreSQL 17 required")
   c.execute(SETUP)
   cases=[("anon","anon",None),("authenticated_public_non_owner","authenticated",PUBLIC_UID),
          ("authenticated_requested_owner","authenticated",UID1),("authenticated_other_owner","authenticated",UID2),
          ("admin","authenticated",ADMIN)]
   # Identical SQL text and LIMIT for anon/auth; each resident call signature is distinct.
   queries=[
    ("resident_catalog_business_only","SELECT ci.id,ci.business_id,ci.kind,ci.name,ci.description,ci.price,ci.available,ci.status,ci.created_at,b.id joined_business_id,b.name business_name,b.area_id,b.category_id,b.public_phone,b.status business_status FROM catalog_items ci JOIN businesses b ON b.id=ci.business_id WHERE ci.business_id=%s::uuid AND ci.status='approved' AND b.status='approved' AND NOT b.paused AND ci.available=true ORDER BY ci.created_at DESC,ci.id ASC LIMIT 25",(TARGET,)),
    ("resident_catalog_business_and_region","SELECT ci.id,ci.business_id,ci.kind,ci.name,ci.description,ci.price,ci.available,ci.status,ci.created_at,b.id joined_business_id,b.name business_name,b.area_id,b.category_id,b.public_phone,b.status business_status FROM catalog_items ci JOIN businesses b ON b.id=ci.business_id WHERE ci.business_id=%s::uuid AND ci.status='approved' AND b.status='approved' AND NOT b.paused AND ci.available=true AND b.area_id=%s ORDER BY ci.created_at DESC,ci.id ASC LIMIT 25",(TARGET,11)),
    ("resident_offers_business_only","SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,o.starts_at,o.ends_at,o.status,o.created_at,b.id joined_business_id,b.name business_name,b.area_id,b.category_id,b.public_phone,b.status business_status FROM offers o JOIN businesses b ON b.id=o.business_id WHERE o.business_id=%s::uuid AND o.status='approved' AND o.starts_at<='2026-12-13 12:00:00+00'::timestamptz AND o.ends_at>'2026-12-13 12:00:00+00'::timestamptz AND b.status='approved' AND NOT b.paused ORDER BY o.created_at DESC,o.id ASC LIMIT 25",(TARGET,)),
    ("resident_offers_business_and_region","SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,o.starts_at,o.ends_at,o.status,o.created_at,b.id joined_business_id,b.name business_name,b.area_id,b.category_id,b.public_phone,b.status business_status FROM offers o JOIN businesses b ON b.id=o.business_id WHERE o.business_id=%s::uuid AND o.status='approved' AND o.starts_at<='2026-12-13 12:00:00+00'::timestamptz AND o.ends_at>'2026-12-13 12:00:00+00'::timestamptz AND b.status='approved' AND NOT b.paused AND b.area_id=%s ORDER BY o.created_at DESC,o.id ASC LIMIT 25",(TARGET,11)),
    ("global_offers_title_description","SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,o.starts_at,o.ends_at,o.status,o.created_at,b.id joined_business_id,b.name business_name,b.area_id,b.category_id,b.public_phone,b.status business_status FROM offers o JOIN businesses b ON b.id=o.business_id WHERE o.status='approved' AND o.starts_at<='2026-12-13 12:00:00+00'::timestamptz AND o.ends_at>'2026-12-13 12:00:00+00'::timestamptz AND b.status='approved' AND NOT b.paused AND b.area_id=11 AND b.category_id=11 AND (o.title ILIKE %s OR o.description ILIKE %s) ORDER BY o.created_at DESC,o.id ASC LIMIT 25",("%title 1%","%title 1%"))]
   for case,role,uid in cases:
    for check_name,biz in [("requested_business",TARGET),("other_private_business",OTHER_PRIVATE),("other_owner_own_business",OTHER_OWNER_BIZ)]:
     c.execute("RESET ROLE"); c.execute("SELECT set_config('request.jwt.claim.sub',%s,true)",(uid or "",))
     c.execute("SET LOCAL ROLE "+role)
     c.execute("SELECT count(*) FROM businesses WHERE id=%s::uuid",(biz,))
     visible=c.fetchone()[0]
     c.execute("SELECT count(*) FROM catalog_items WHERE business_id=%s::uuid",(biz,))
     items=c.fetchone()[0]
     report["access_checks"].append({"case":case,"resource":check_name,"business_visible":visible,"catalog_rows_visible":items})
    for qname,sql,params in queries:
     c.execute("RESET ROLE"); c.execute("SELECT set_config('request.jwt.claim.sub',%s,true)",(uid or "",))
     c.execute("SET LOCAL ROLE "+role)
     samples=[]
     for rep in range(REPEATS):
      c.execute("EXPLAIN (ANALYZE,BUFFERS,VERBOSE,SETTINGS,SUMMARY,FORMAT JSON) "+sql,params)
      plan=c.fetchone()[0]; samples.append({"repeat":rep+1,"summary":summary(plan),"plan":plan})
     warm=samples[1:] if len(samples)>1 else samples
     report["workloads"].append({"case":case,"role":role,"query":qname,"sql":sql,"params":list(params),
      "warm_median_ms":round(statistics.median(s["summary"]["execution_ms"] for s in warm),4),
      "warm_median_buffers":round(statistics.median(s["summary"]["shared_hit"]+s["summary"]["shared_read"] for s in warm),1),
      "samples":samples})
   c.execute("RESET ROLE")
  conn.rollback(); report["safety"]["rollback"]=True
 except Exception:
  conn.rollback(); raise
 finally: conn.close()
 OUT.parent.mkdir(parents=True,exist_ok=True); OUT.write_text(json.dumps(report,indent=2),encoding="utf-8")
 print("PG",report["postgresql"],"workloads",len(report["workloads"]),"checks",len(report["access_checks"]),"rollback",report["safety"]["rollback"])
 for w in report["workloads"]: print("RESULT",w["case"],w["query"],w["warm_median_ms"],"ms",w["warm_median_buffers"],"buffers")
 for x in report["access_checks"]: print("ACCESS",x)
if __name__=="__main__": main()
