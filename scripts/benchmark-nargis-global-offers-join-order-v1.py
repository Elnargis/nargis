#!/usr/bin/env python3
"""Compare current global-offers join plan with an offers-first candidate on ephemeral PostgreSQL 17."""
import os, json, statistics, hashlib, uuid, importlib.util
from pathlib import Path
from datetime import datetime, timezone
import psycopg

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("nargis_rls_fixture",HERE/"benchmark-nargis-authenticated-rls-v2.py")
fixture=importlib.util.module_from_spec(spec); spec.loader.exec_module(fixture)
DSN=os.environ["DATABASE_URL"]
OUT=Path(os.environ.get("BENCHMARK_OUTPUT","artifacts/nargis-global-offers-join-order-v1.json"))
REPEATS=int(os.environ.get("BENCHMARK_REPEATS","5"))
NOW="2026-12-13 12:00:00+00"
SEARCH="title 1"

# This is the current N03 global-offers projection and predicate set:
# offer status/window, joined business status/pause/area/category,
# title OR description search, created_at DESC/id ASC, LIMIT 25.
BASELINE_SQL="""SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,
 o.starts_at,o.ends_at,o.status,o.created_at,
 b.id joined_business_id,b.name business_name,b.area_id,b.category_id,b.public_phone,b.status business_status
 FROM offers o JOIN businesses b ON b.id=o.business_id
 WHERE o.status='approved'
 AND o.starts_at<='2026-12-13 12:00:00+00'::timestamptz
 AND o.ends_at>'2026-12-13 12:00:00+00'::timestamptz
 AND b.status='approved' AND NOT b.paused AND b.area_id=11 AND b.category_id=11
 AND (o.title ILIKE '%title%' OR o.description ILIKE '%title%')
 AND (o.title ILIKE '%1%' OR o.description ILIKE '%1%')
 ORDER BY o.created_at DESC,o.id ASC LIMIT 25"""

# Same result columns, predicates, search, ordering and limit.
# MATERIALIZED CTE establishes a controlled offers-first access path without
# moving LIMIT ahead of visibility filtering (which would change result semantics).
OFFERS_FIRST_SQL="""WITH filtered_offers AS MATERIALIZED (
 SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,
        o.starts_at,o.ends_at,o.status,o.created_at
 FROM offers o
 WHERE o.status='approved'
 AND o.starts_at<='2026-12-13 12:00:00+00'::timestamptz
 AND o.ends_at>'2026-12-13 12:00:00+00'::timestamptz
 AND (o.title ILIKE '%title%' OR o.description ILIKE '%title%')
 AND (o.title ILIKE '%1%' OR o.description ILIKE '%1%')
)
 SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,
 o.starts_at,o.ends_at,o.status,o.created_at,
 b.id joined_business_id,b.name business_name,b.area_id,b.category_id,b.public_phone,b.status business_status
 FROM filtered_offers o JOIN businesses b ON b.id=o.business_id
 WHERE b.status='approved' AND NOT b.paused AND b.area_id=11 AND b.category_id=11
 ORDER BY o.created_at DESC,o.id ASC LIMIT 25"""

def walk(node):
 yield node
 for child in node.get("Plans",[]): yield from walk(child)

def summarize(doc):
 root=doc[0]; plan=root["Plan"]
 nodes=list(walk(plan))
 return {
  "planning_ms":root.get("Planning Time"),"execution_ms":root.get("Execution Time"),
  "shared_hit":plan.get("Shared Hit Blocks",0),"shared_read":plan.get("Shared Read Blocks",0),
  "temp_read":plan.get("Temp Read Blocks",0),"temp_written":plan.get("Temp Written Blocks",0),
  "nodes":[{
   "type":n.get("Node Type"),"relation":n.get("Relation Name"),"index":n.get("Index Name"),
   "actual_rows":n.get("Actual Rows"),"loops":n.get("Actual Loops"),
   "rows_removed_filter":n.get("Rows Removed by Filter"),
   "rows_removed_index_recheck":n.get("Rows Removed by Index Recheck"),
   "hit":n.get("Shared Hit Blocks"),"read":n.get("Shared Read Blocks"),
   "temp_read":n.get("Temp Read Blocks"),"temp_written":n.get("Temp Written Blocks"),
   "sort_method":n.get("Sort Method"),"subplan":n.get("Subplan Name")
  } for n in nodes]
 }

def main():
 report={"generated_at":datetime.now(timezone.utc).isoformat(),
  "fixture":{"businesses":12000,"catalog_items":500000,"offers":250000},
  "postgresql":None,"repeats":REPEATS,"search":SEARCH,"area_id":11,"category_id":11,
  "strategies":[],"equivalence":[],"safety":{"ephemeral_only":True,"synthetic_only":True,
  "supabase_used":False,"production_used":False,"application_files_changed":False,"rollback":False}}
 conn=psycopg.connect(DSN)
 try:
  with conn.cursor() as c:
   c.execute("SET LOCAL statement_timeout='120s'; SET LOCAL lock_timeout='5s'; SET LOCAL work_mem='32MB'")
   c.execute("SELECT current_setting('server_version')"); report["postgresql"]=c.fetchone()[0]
   if not report["postgresql"].startswith("17."): raise RuntimeError("PostgreSQL 17 required")
   c.execute(fixture.SETUP)
   cases=[("anon","anon",None),( "authenticated_public_non_owner","authenticated",fixture.PUBLIC_UID),
    ("authenticated_requested_owner","authenticated",fixture.UID1),
    ("authenticated_other_owner","authenticated",fixture.UID2),("admin","authenticated",fixture.ADMIN)]
   strategies=[("current_businesses_first",BASELINE_SQL),("candidate_offers_first",OFFERS_FIRST_SQL)]
   for case,role,uid in cases:
    c.execute("RESET ROLE")
    c.execute("SELECT set_config('request.jwt.claim.sub',%s,true)",(uid or "",))
    c.execute("SET LOCAL ROLE "+role)
    result_ids={}
    for name,sql in strategies:
     # Separate result equivalence check, same transaction and role as the measured plan.
     c.execute(sql)
     result_ids[name]=[str(row[0]) for row in c.fetchall()]
    equal=result_ids["current_businesses_first"]==result_ids["candidate_offers_first"]
    report["equivalence"].append({"principal":case,"baseline_rows":len(result_ids["current_businesses_first"]),
      "candidate_rows":len(result_ids["candidate_offers_first"]),"ordered_ids_identical":equal})
    if not equal: raise RuntimeError("Result mismatch for "+case)
    for name,sql in strategies:
     samples=[]
     for rep in range(REPEATS):
      c.execute("EXPLAIN (ANALYZE,BUFFERS,VERBOSE,SETTINGS,SUMMARY,FORMAT JSON) "+sql)
      doc=c.fetchone()[0]; samples.append({"repeat":rep+1,"summary":summarize(doc),"plan":doc})
     warm=samples[1:] if len(samples)>1 else samples
     report["strategies"].append({"principal":case,"role":role,"strategy":name,"sql":sql,
      "rows_returned":len(result_ids[name]),
      "warm_median_ms":round(statistics.median(x["summary"]["execution_ms"] for x in warm),4),
      "warm_median_shared_buffers":round(statistics.median(x["summary"]["shared_hit"]+x["summary"]["shared_read"] for x in warm),1),
      "warm_median_temp_blocks":round(statistics.median(x["summary"]["temp_read"]+x["summary"]["temp_written"] for x in warm),1),
      "samples":samples})
   c.execute("RESET ROLE")
  conn.rollback(); report["safety"]["rollback"]=True
 except Exception:
  conn.rollback(); raise
 finally:
  conn.close()
 OUT.parent.mkdir(parents=True,exist_ok=True)
 OUT.write_text(json.dumps(report,indent=2),encoding="utf-8")
 print("PG",report["postgresql"],"strategies",len(report["strategies"]),"equivalence",len(report["equivalence"]),"rollback",report["safety"]["rollback"])
 for x in report["equivalence"]: print("EQUIVALENCE",x)
 for x in report["strategies"]: print("RESULT",x["principal"],x["strategy"],x["warm_median_ms"],"ms",x["warm_median_shared_buffers"],"shared_buffers",x["warm_median_temp_blocks"],"temp_blocks")
if __name__=="__main__": main()
