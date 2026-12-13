#!/usr/bin/env python3
"""Full-query NARGIS feed benchmark on an ephemeral PostgreSQL 17 database.

Creates synthetic public-schema fixtures inside one transaction, applies the
current SELECT RLS policy shape, runs as anon/authenticated owner/public roles,
compares current indexes with candidate-only alternatives, then ROLLBACKs.
No Supabase URL/key is accepted or used.
"""
from __future__ import annotations
import hashlib, json, os, statistics, time, uuid
from datetime import datetime, timezone
from pathlib import Path
import psycopg

DSN = os.environ.get("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/nargis_benchmark")
OUT = Path(os.environ.get("BENCHMARK_OUTPUT", "artifacts/nargis-full-query-rls-benchmark.json"))
REPEATS = int(os.environ.get("BENCHMARK_REPEATS", "5"))
LIMIT = 25
OWNER = str(uuid.UUID(hashlib.md5(b"owner-1").hexdigest()))
OTHER_OWNER = str(uuid.UUID(hashlib.md5(b"owner-2").hexdigest()))
TARGET_BIZ = str(uuid.UUID(hashlib.md5(b"biz-10").hexdigest()))
NOW = "2026-12-13 12:00:00+00"

SETUP = r"""
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE TABLE public.app_sections(id text PRIMARY KEY, is_enabled boolean NOT NULL);
CREATE TABLE public.business_directory_sections(
 business_id uuid NOT NULL, section_id text NOT NULL,
 PRIMARY KEY(business_id, section_id));
CREATE TABLE public.admin_members(user_id uuid PRIMARY KEY);
CREATE TABLE public.businesses(
 id uuid PRIMARY KEY, owner_id uuid NOT NULL, name text NOT NULL,
 description text NOT NULL, status text NOT NULL, category_id integer NOT NULL,
 area_id integer NOT NULL, paused boolean NOT NULL DEFAULT false,
 admin_deleted_at timestamptz, admin_paused boolean NOT NULL DEFAULT false,
 admin_paused_until timestamptz, public_phone text, created_at timestamptz NOT NULL);
CREATE TABLE public.catalog_items(
 id uuid PRIMARY KEY, business_id uuid NOT NULL, kind text NOT NULL,
 name text NOT NULL, description text NOT NULL, price numeric(12,2),
 available boolean NOT NULL, status text NOT NULL, created_at timestamptz NOT NULL);
CREATE TABLE public.offers(
 id uuid PRIMARY KEY, business_id uuid NOT NULL, title text NOT NULL,
 description text NOT NULL, price numeric(12,2) NOT NULL, old_price numeric(12,2),
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 status text NOT NULL, created_at timestamptz NOT NULL);

INSERT INTO app_sections VALUES ('directory',true),('offers',true);
INSERT INTO businesses
SELECT md5('biz-'||g)::uuid,
       md5('owner-'||CASE WHEN g<=4000 THEN 1 ELSE 2+(g%98) END)::uuid,
       'Business '||g, repeat('business description ', 5),
       CASE WHEN g%10<8 THEN 'approved' WHEN g%10=8 THEN 'pending' ELSE 'suspended' END,
       1+(g%12), 1+(g%20),
       (g%37=0),
       CASE WHEN g%101=0 THEN now() END,
       (g%53=0),
       CASE WHEN g%53=0 THEN now()-interval '1 day' ELSE NULL END,
       '+201000000000',
       timestamptz '2025-01-01 00:00:00+00' + (g%100000)*interval '1 minute'
FROM generate_series(1,12000) g;
INSERT INTO business_directory_sections
SELECT id,'directory' FROM businesses WHERE id IN
 (SELECT md5('biz-'||g)::uuid FROM generate_series(1,12000) g WHERE g%7<>0);
INSERT INTO catalog_items
SELECT md5('item-'||g)::uuid,
       md5('biz-'||CASE WHEN g<=200000 THEN 1+((g-1)/1000)
                        WHEN g<=400000 THEN 201+((g-200001)/100)
                        ELSE 2201+((g-400001)%9800) END)::uuid,
       (ARRAY['product','menu','service'])[1+(g%3)],
       'Catalog item '||g, repeat('catalog description ',4),
       (g%5000)::numeric/10, (g%9<>0),
       CASE WHEN g%10<8 THEN 'approved' WHEN g%10=8 THEN 'pending' ELSE 'suspended' END,
       timestamptz '2025-01-01 00:00:00+00' + (g%80000)*interval '1 minute'
FROM generate_series(1,500000) g;
INSERT INTO offers
SELECT md5('offer-'||g)::uuid,
       md5('biz-'||CASE WHEN g<=100000 THEN 1+((g-1)/500)
                        WHEN g<=200000 THEN 201+((g-100001)/50)
                        ELSE 2201+((g-200001)%9800) END)::uuid,
       'Offer title '||g, repeat('offer description ',4),
       (g%5000)::numeric/10, (g%5000+100)::numeric/10,
       timestamptz '2026-12-01 00:00:00+00' + (g%2000)*interval '1 minute',
       timestamptz '2026-12-20 00:00:00+00' + (g%2000)*interval '1 minute',
       CASE WHEN g%10<8 THEN 'approved' WHEN g%10=8 THEN 'pending' ELSE 'suspended' END,
       timestamptz '2025-01-01 00:00:00+00' + (g%80000)*interval '1 minute'
FROM generate_series(1,250000) g;

CREATE INDEX businesses_owner_idx ON businesses(owner_id);
CREATE INDEX catalog_business_idx ON catalog_items(business_id);
CREATE INDEX catalog_discovery_idx ON catalog_items(status,available,created_at DESC);
CREATE INDEX offers_business_idx ON offers(business_id);
CREATE INDEX offers_discovery_idx ON offers(status,ends_at,starts_at);
CREATE INDEX businesses_directory_owner_idx ON business_directory_sections(business_id,section_id);
CREATE INDEX business_directory_section_idx ON business_directory_sections(section_id,business_id);

ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;

CREATE POLICY businesses_anon_read ON businesses FOR SELECT TO anon
 USING (status='approved' AND admin_deleted_at IS NULL AND NOT paused
 AND (NOT admin_paused OR (admin_paused_until IS NOT NULL AND admin_paused_until<=now()))
 AND EXISTS (SELECT 1 FROM business_directory_sections m JOIN app_sections s ON s.id=m.section_id
             WHERE m.business_id=businesses.id AND s.is_enabled));
CREATE POLICY businesses_authenticated_read ON businesses FOR SELECT TO authenticated
 USING ((status='approved' AND admin_deleted_at IS NULL AND NOT paused
 AND (NOT admin_paused OR (admin_paused_until IS NOT NULL AND admin_paused_until<=now()))
 AND EXISTS (SELECT 1 FROM business_directory_sections m JOIN app_sections s ON s.id=m.section_id
             WHERE m.business_id=businesses.id AND s.is_enabled))
 OR owner_id=(SELECT auth.uid())
 OR EXISTS (SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid())));

CREATE VIEW nargis_visible_business_ids WITH (security_barrier=true) AS
 SELECT b.id AS business_id FROM businesses b
 WHERE b.status='approved' AND b.admin_deleted_at IS NULL AND NOT b.paused
 AND (NOT b.admin_paused OR (b.admin_paused_until IS NOT NULL AND b.admin_paused_until<=now()))
 AND EXISTS (SELECT 1 FROM business_directory_sections m JOIN app_sections s ON s.id=m.section_id
             WHERE m.business_id=b.id AND s.is_enabled);
CREATE POLICY catalog_items_anon_read ON catalog_items FOR SELECT TO anon
 USING (status='approved' AND available AND EXISTS
        (SELECT 1 FROM nargis_visible_business_ids v WHERE v.business_id=catalog_items.business_id));
CREATE POLICY catalog_items_authenticated_read ON catalog_items FOR SELECT TO authenticated
 USING ((status='approved' AND available AND EXISTS
        (SELECT 1 FROM nargis_visible_business_ids v WHERE v.business_id=catalog_items.business_id))
 OR EXISTS (SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid()))
 OR EXISTS (SELECT 1 FROM businesses b WHERE b.id=catalog_items.business_id AND b.owner_id=(SELECT auth.uid())));

CREATE POLICY offers_anon_read ON offers FOR SELECT TO anon
 USING (status='approved' AND starts_at<=now() AND ends_at>now()
 AND EXISTS(SELECT 1 FROM app_sections s WHERE s.id='offers' AND s.is_enabled)
 AND EXISTS(SELECT 1 FROM nargis_visible_business_ids v WHERE v.business_id=offers.business_id));
CREATE POLICY offers_authenticated_read ON offers FOR SELECT TO authenticated
 USING ((status='approved' AND starts_at<=now() AND ends_at>now()
 AND EXISTS(SELECT 1 FROM app_sections s WHERE s.id='offers' AND s.is_enabled)
 AND EXISTS(SELECT 1 FROM nargis_visible_business_ids v WHERE v.business_id=offers.business_id))
 OR EXISTS (SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid()))
 OR EXISTS (SELECT 1 FROM businesses b WHERE b.id=offers.business_id AND b.owner_id=(SELECT auth.uid())));

GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
GRANT SELECT ON app_sections,business_directory_sections,admin_members,businesses,catalog_items,offers TO anon,authenticated;
GRANT SELECT ON nargis_visible_business_ids TO anon,authenticated;
INSERT INTO admin_members VALUES (md5('admin-user')::uuid);
ANALYZE app_sections; ANALYZE business_directory_sections; ANALYZE businesses;
ANALYZE catalog_items; ANALYZE offers; ANALYZE admin_members;
"""

QUERIES = [
 {"name":"business_owner_home","role":"authenticated","uid":OWNER,
  "sql":"""SELECT id,name,status,category_id,area_id,paused FROM businesses
  WHERE owner_id=%s::uuid ORDER BY created_at DESC,id DESC LIMIT 25""","params":(OWNER,)},
 {"name":"merchant_catalog_owner","role":"authenticated","uid":OWNER,
  "sql":"""SELECT id,business_id,kind,name,description,price,available,status,created_at
  FROM catalog_items WHERE business_id=%s::uuid ORDER BY created_at DESC,id DESC LIMIT 25""","params":(TARGET_BIZ,)},
 {"name":"merchant_offers_owner","role":"authenticated","uid":OWNER,
  "sql":"""SELECT id,business_id,title,description,price,old_price,starts_at,ends_at,status,created_at
  FROM offers WHERE business_id=%s::uuid ORDER BY created_at DESC,id DESC LIMIT 25""","params":(TARGET_BIZ,)},
 {"name":"resident_store_catalog_anon","role":"anon","uid":None,
  "sql":"""SELECT ci.id,ci.business_id,ci.kind,ci.name,ci.description,ci.price,ci.available,ci.status,ci.created_at,
  b.id AS joined_business_id,b.name AS business_name,b.area_id,b.category_id,b.public_phone,b.status AS business_status
  FROM catalog_items ci JOIN businesses b ON b.id=ci.business_id
  WHERE ci.business_id=%s::uuid AND ci.status='approved' AND b.status='approved' AND NOT b.paused
  AND b.area_id=11 AND b.category_id=11 AND ci.available=true
  ORDER BY ci.created_at DESC,ci.id ASC LIMIT 25""","params":(TARGET_BIZ,)},
 {"name":"resident_store_catalog_authenticated_public","role":"authenticated","uid":OTHER_OWNER,
  "sql":"""SELECT ci.id,ci.business_id,ci.kind,ci.name,ci.description,ci.price,ci.available,ci.status,ci.created_at,
  b.id AS joined_business_id,b.name AS business_name,b.area_id,b.category_id,b.public_phone,b.status AS business_status
  FROM catalog_items ci JOIN businesses b ON b.id=ci.business_id
  WHERE ci.business_id=%s::uuid AND ci.status='approved' AND b.status='approved' AND NOT b.paused
  AND b.area_id=11 AND b.category_id=11 AND ci.available=true
  ORDER BY ci.created_at DESC,ci.id ASC LIMIT 25""","params":(TARGET_BIZ,)},
 {"name":"resident_store_offers_anon","role":"anon","uid":None,
  "sql":"""SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,o.starts_at,o.ends_at,o.status,o.created_at,
  b.id AS joined_business_id,b.name AS business_name,b.area_id,b.category_id,b.public_phone,b.status AS business_status
  FROM offers o JOIN businesses b ON b.id=o.business_id
  WHERE o.business_id=%s::uuid AND o.status='approved' AND o.starts_at<='2026-12-13 12:00:00+00'::timestamptz
  AND o.ends_at>'2026-12-13 12:00:00+00'::timestamptz AND b.status='approved' AND NOT b.paused
  AND b.area_id=11 AND b.category_id=11
  ORDER BY o.created_at DESC,o.id ASC LIMIT 25""","params":(TARGET_BIZ,)},
 {"name":"resident_store_offers_authenticated_public","role":"authenticated","uid":OTHER_OWNER,
  "sql":"""SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,o.starts_at,o.ends_at,o.status,o.created_at,
  b.id AS joined_business_id,b.name AS business_name,b.area_id,b.category_id,b.public_phone,b.status AS business_status
  FROM offers o JOIN businesses b ON b.id=o.business_id
  WHERE o.business_id=%s::uuid AND o.status='approved' AND o.starts_at<='2026-12-13 12:00:00+00'::timestamptz
  AND o.ends_at>'2026-12-13 12:00:00+00'::timestamptz AND b.status='approved' AND NOT b.paused
  AND b.area_id=11 AND b.category_id=11
  ORDER BY o.created_at DESC,o.id ASC LIMIT 25""","params":(TARGET_BIZ,)},
 {"name":"global_offers_anon","role":"anon","uid":None,
  "sql":"""SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,o.starts_at,o.ends_at,o.status,o.created_at,
  b.id AS joined_business_id,b.name AS business_name,b.area_id,b.category_id,b.public_phone,b.status AS business_status
  FROM offers o JOIN businesses b ON b.id=o.business_id
  WHERE o.status='approved' AND o.starts_at<='2026-12-13 12:00:00+00'::timestamptz
  AND o.ends_at>'2026-12-13 12:00:00+00'::timestamptz AND b.status='approved' AND NOT b.paused
  AND b.area_id=11 AND b.category_id=11 AND (o.title ILIKE '%%title 1%%' OR o.description ILIKE '%%title 1%%')
  ORDER BY o.created_at DESC,o.id ASC LIMIT 24""","params":()},
 {"name":"global_offers_authenticated_public","role":"authenticated","uid":OTHER_OWNER,
  "sql":"""SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,o.starts_at,o.ends_at,o.status,o.created_at,
  b.id AS joined_business_id,b.name AS business_name,b.area_id,b.category_id,b.public_phone,b.status AS business_status
  FROM offers o JOIN businesses b ON b.id=o.business_id
  WHERE o.status='approved' AND o.starts_at<='2026-12-13 12:00:00+00'::timestamptz
  AND o.ends_at>'2026-12-13 12:00:00+00'::timestamptz AND b.status='approved' AND NOT b.paused
  AND b.area_id=11 AND b.category_id=11 AND o.title ILIKE '%%title 1%%'
  ORDER BY o.created_at DESC,o.id ASC LIMIT 25""","params":()},
 {"name":"merchant_catalog_owner_full_rls","role":"authenticated","uid":OWNER,
  "sql":"""SELECT id,business_id,kind,name,description,price,available,status,created_at
  FROM catalog_items WHERE business_id=%s::uuid ORDER BY created_at DESC,id DESC LIMIT 25""","params":(TARGET_BIZ,)},
 {"name":"merchant_offers_owner_full_rls","role":"authenticated","uid":OWNER,
  "sql":"""SELECT id,business_id,title,description,price,old_price,starts_at,ends_at,status,created_at
  FROM offers WHERE business_id=%s::uuid ORDER BY created_at DESC,id DESC LIMIT 25""","params":(TARGET_BIZ,)},
]

def walk(n):
 yield n
 for c in n.get("Plans",[]): yield from walk(c)
def summarize(doc):
 root=doc[0]; p=root["Plan"]; nodes=list(walk(p))
 scans=[n for n in nodes if n.get("Node Type") in ("Seq Scan","Index Scan","Index Only Scan","Bitmap Heap Scan","Bitmap Index Scan")]
 return {"planning_ms":root.get("Planning Time"),"execution_ms":root.get("Execution Time"),
 "root":p.get("Node Type"),"nodes":[n.get("Node Type") for n in nodes],
 "indexes":sorted({n["Index Name"] for n in nodes if n.get("Index Name")}),
 "sorts":[{"node_type":n.get("Node Type"),"method":n.get("Sort Method"),"sort_key":n.get("Sort Key"),"presorted_key":n.get("Presorted Key"),"space":n.get("Sort Space Used"),"space_type":n.get("Sort Space Type")} for n in nodes if n.get("Node Type") in ("Sort","Incremental Sort")],
 "shared_hit":sum(n.get("Shared Hit Blocks",0) for n in nodes),"shared_read":sum(n.get("Shared Read Blocks",0) for n in nodes),
 "temp_read":sum(n.get("Temp Read Blocks",0) for n in nodes),"temp_written":sum(n.get("Temp Written Blocks",0) for n in nodes),
 "rows_removed_by_filter":sum(n.get("Rows Removed by Filter",0) for n in scans),
 "heap_fetches":sum(n.get("Heap Fetches",0) for n in nodes)}
def median(xs): return round(statistics.median(xs),4)
def main():
 report={"generated_at":datetime.now(timezone.utc).isoformat(),"postgresql":None,
 "fixture":{"businesses":12000,"catalog_items":500000,"offers":250000},
 "repeats":REPEATS,"limit":LIMIT,"query_count":len(QUERIES),
 "stages":[],"workloads":[],"safety":{"supabase_used":False,"production_used":False,
 "only_ephemeral_postgres":True,"all_fixture_objects_transactional":True,"rollback":False}}
 conn=psycopg.connect(DSN)
 try:
  with conn.cursor() as cur:
   cur.execute("SET LOCAL statement_timeout='90s'; SET LOCAL lock_timeout='5s'; SET LOCAL work_mem='32MB'")
   cur.execute("SELECT current_setting('server_version')"); report["postgresql"]=cur.fetchone()[0]
   if not report["postgresql"].startswith("17."): raise RuntimeError("Requires PostgreSQL 17")
   cur.execute(SETUP)
   stages=[
    ("single_column_baseline",[]),
    ("current_composite_indexes",[
      "CREATE INDEX businesses_owner_feed_idx ON businesses(owner_id,created_at DESC,id DESC)",
      "CREATE INDEX catalog_items_business_feed_idx ON catalog_items(business_id,created_at DESC,id DESC)",
      "CREATE INDEX offers_business_feed_idx ON offers(business_id,created_at DESC,id DESC)"]),
    ("candidate_public_order_indexes",[
      "CREATE INDEX catalog_items_public_order_candidate_idx ON catalog_items(business_id,created_at DESC,id ASC)",
      "CREATE INDEX offers_public_order_candidate_idx ON offers(business_id,created_at DESC,id ASC)",
      "CREATE INDEX offers_global_order_candidate_idx ON offers(status,created_at DESC,id ASC)"])]
   for stage,ddl in stages:
    cur.execute("RESET ROLE")
    for stmt in ddl: cur.execute(stmt)
    if ddl:
     cur.execute("ANALYZE businesses; ANALYZE catalog_items; ANALYZE offers")
    cur.execute("SELECT c.relname,pg_relation_size(c.oid) FROM pg_class c WHERE c.relnamespace=pg_my_temp_schema() AND c.relkind='i'")
    # Main schema indexes are measured explicitly below.
    cur.execute("""SELECT c.relname,pg_relation_size(c.oid) FROM pg_class c
                   JOIN pg_namespace n ON n.oid=c.relnamespace
                   WHERE n.nspname='public' AND c.relkind='i' ORDER BY c.relname""")
    report["stages"].append({"name":stage,"index_sizes_bytes":dict(cur.fetchall())})
    for q in QUERIES:
     cur.execute("RESET ROLE")
     cur.execute("SELECT set_config('request.jwt.claim.sub',%s,true)",(q["uid"] or "",))
     cur.execute("SET LOCAL ROLE "+q["role"])
     sql="EXPLAIN (ANALYZE,BUFFERS,WAL,SETTINGS,SUMMARY,TIMING,FORMAT JSON) "+q["sql"]
     samples=[]
     for rep in range(1,REPEATS+1):
      started=time.perf_counter()
      cur.execute(sql,q["params"])
      doc=cur.fetchone()[0]
      samples.append({"repeat":rep,"client_ms":round((time.perf_counter()-started)*1000,3),"summary":summarize(doc),"plan":doc})
     warm=samples[1:] if len(samples)>1 else samples
     report["workloads"].append({"stage":stage,"query":q["name"],"role":q["role"],
       "context":"owner" if q["uid"]==OWNER else ("public_authenticated" if q["role"]=="authenticated" else "anonymous"),
       "samples":samples,"warm_median_execution_ms":median([s["summary"]["execution_ms"] for s in warm]),
       "warm_median_buffers":median([s["summary"]["shared_hit"]+s["summary"]["shared_read"] for s in warm]),
       "indexes_used":sorted({i for s in samples for i in s["summary"]["indexes"]}),
       "sort_methods":sorted({srt["method"] or srt["node_type"] or "unknown" for s in samples for srt in s["summary"]["sorts"]})})
   cur.execute("RESET ROLE")
  conn.rollback(); report["safety"]["rollback"]=True
 except Exception:
  conn.rollback(); raise
 finally: conn.close()
 OUT.parent.mkdir(parents=True,exist_ok=True); OUT.write_text(json.dumps(report,indent=2),encoding="utf-8")
 print(f"PostgreSQL {report['postgresql']}; {len(report['workloads'])} query-stage groups; rollback={report['safety']['rollback']}")
 for stage in report["stages"]:
  print("STAGE",stage["name"],"indexes",len(stage["index_sizes_bytes"]))
 for w in report["workloads"]:
  print("RESULT",w["stage"],w["query"],w["role"],w["warm_median_execution_ms"],"ms",w["warm_median_buffers"],"buffers",w["indexes_used"],w["sort_methods"])
if __name__=="__main__": main()
