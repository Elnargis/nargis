#!/usr/bin/env python3
"""Compare current authenticated offers RLS with a businesses-RLS delegation candidate.

Ephemeral PostgreSQL 17 only. Imports the corrected synthetic RLS fixture; no app
policy, migration, Supabase, or production resource is touched.
"""
import os, json, statistics, importlib.util
from pathlib import Path
from datetime import datetime, timezone
import psycopg

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location(
    "nargis_rls_fixture", HERE / "benchmark-nargis-authenticated-rls-v2.py"
)
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)

DSN = os.environ["DATABASE_URL"]
OUT = Path(os.environ.get("BENCHMARK_OUTPUT", "artifacts/nargis-rls-policy-delegation-v1.json"))
REPEATS = int(os.environ.get("BENCHMARK_REPEATS", "5"))

GLOBAL_OFFERS_SQL = """SELECT o.id,o.business_id,o.title,o.description,o.price,o.old_price,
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

# This candidate delegates public business eligibility to businesses' existing
# SELECT RLS policy instead of repeating direct businesses + directory sections
# + app_sections joins in the offers policy. Owner/admin exceptions remain
# explicit, preserving visibility of their own/all offers respectively.
CANDIDATE_POLICY = """
CREATE POLICY offers_authenticated_read ON offers FOR SELECT TO authenticated
USING (
  (
    status='approved'
    AND starts_at<='2026-12-13 12:00:00+00'::timestamptz
    AND ends_at>'2026-12-13 12:00:00+00'::timestamptz
    AND EXISTS (SELECT 1 FROM app_sections s WHERE s.id='offers' AND s.is_enabled)
    AND EXISTS (SELECT 1 FROM businesses b WHERE b.id=offers.business_id)
  )
  OR EXISTS (
    SELECT 1 FROM businesses owner_business
    WHERE owner_business.id=offers.business_id
      AND owner_business.owner_id=(SELECT auth.uid())
  )
  OR EXISTS (SELECT 1 FROM admin_members a WHERE a.user_id=(SELECT auth.uid()))
)
"""

CASES = [
    ("anon", "anon", None),
    ("authenticated_public_non_owner", "authenticated", fixture.PUBLIC_UID),
    ("authenticated_requested_owner", "authenticated", fixture.UID1),
    ("authenticated_other_owner", "authenticated", fixture.UID2),
    ("admin", "authenticated", fixture.ADMIN),
]
# The two business IDs are deterministic fixture rows: biz-10 belongs to owner-1;
# biz-4018 belongs to owner-2. Their offers include non-public states.
TENANT_TARGETS = [
    ("owner_1_business", fixture.OTHER_PRIVATE),
    ("owner_2_business", fixture.OTHER_OWNER_BIZ),
]

def walk(node):
    yield node
    for child in node.get("Plans", []):
        yield from walk(child)

def summarize(doc):
    root = doc[0]
    plan = root["Plan"]
    nodes = list(walk(plan))
    return {
        "planning_ms": root.get("Planning Time"),
        "execution_ms": root.get("Execution Time"),
        "shared_hit": plan.get("Shared Hit Blocks", 0),
        "shared_read": plan.get("Shared Read Blocks", 0),
        "temp_read": plan.get("Temp Read Blocks", 0),
        "temp_written": plan.get("Temp Written Blocks", 0),
        "nodes": [{
            "type": n.get("Node Type"), "relation": n.get("Relation Name"),
            "index": n.get("Index Name"), "actual_rows": n.get("Actual Rows"),
            "loops": n.get("Actual Loops"),
            "rows_removed_filter": n.get("Rows Removed by Filter"),
            "rows_removed_index_recheck": n.get("Rows Removed by Index Recheck"),
            "hit": n.get("Shared Hit Blocks"), "read": n.get("Shared Read Blocks"),
            "subplan": n.get("Subplan Name"), "sort_method": n.get("Sort Method")
        } for n in nodes]
    }

def set_principal(cur, role, uid):
    cur.execute("RESET ROLE")
    cur.execute("SELECT set_config('request.jwt.claim.sub', %s, true)", (uid or "",))
    cur.execute("SET LOCAL ROLE " + role)

def visible_counts(cur, business_id):
    cur.execute("SELECT count(*) FROM businesses WHERE id=%s::uuid", (business_id,))
    business_count = cur.fetchone()[0]
    cur.execute("SELECT count(*) FROM offers WHERE business_id=%s::uuid", (business_id,))
    offer_count = cur.fetchone()[0]
    return business_count, offer_count

def main():
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "postgresql": None, "repeats": REPEATS,
        "fixture": {"businesses": 12000, "catalog_items": 500000, "offers": 250000},
        "strategies": [], "result_equivalence": [], "tenant_isolation": [],
        "safety": {"ephemeral_only": True, "synthetic_only": True,
                   "supabase_used": False, "production_used": False,
                   "application_policy_changed": False, "rollback": False}
    }
    conn = psycopg.connect(DSN)
    try:
        with conn.cursor() as cur:
            cur.execute("SET LOCAL statement_timeout='120s'; SET LOCAL lock_timeout='5s'; SET LOCAL work_mem='32MB'")
            cur.execute("SELECT current_setting('server_version')")
            report["postgresql"] = cur.fetchone()[0]
            if not report["postgresql"].startswith("17."):
                raise RuntimeError("PostgreSQL 17 required")
            cur.execute(fixture.SETUP)

            # Measure current policy first, then swap only the ephemeral offers
            # policy inside this transaction and measure the candidate.
            for policy_name in ("current_direct_correlated_joins", "candidate_delegate_to_businesses_rls"):
                if policy_name == "candidate_delegate_to_businesses_rls":
                    cur.execute("RESET ROLE")
                    cur.execute("DROP POLICY offers_authenticated_read ON offers")
                    cur.execute(CANDIDATE_POLICY)

                for case, role, uid in CASES:
                    set_principal(cur, role, uid)

                    # Tenant-isolation checks run against both businesses and offers.
                    for target_name, business_id in TENANT_TARGETS:
                        business_count, offer_count = visible_counts(cur, business_id)
                        report["tenant_isolation"].append({
                            "policy": policy_name, "principal": case,
                            "target": target_name, "business_rows": business_count,
                            "offer_rows": offer_count
                        })

                    # Capture ordered IDs before EXPLAIN so exact semantics are checked.
                    cur.execute(GLOBAL_OFFERS_SQL)
                    ids = [str(row[0]) for row in cur.fetchall()]
                    report["result_equivalence"].append({
                        "policy": policy_name, "principal": case,
                        "rows": len(ids), "ordered_ids": ids
                    })

                    samples = []
                    for repeat in range(REPEATS):
                        cur.execute("EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS, SUMMARY, FORMAT JSON) " + GLOBAL_OFFERS_SQL)
                        plan = cur.fetchone()[0]
                        samples.append({"repeat": repeat + 1, "summary": summarize(plan), "plan": plan})
                    warm = samples[1:] if len(samples) > 1 else samples
                    report["strategies"].append({
                        "policy": policy_name, "principal": case, "role": role,
                        "rows_returned": len(ids),
                        "warm_median_ms": round(statistics.median(x["summary"]["execution_ms"] for x in warm), 4),
                        "warm_median_shared_buffers": round(statistics.median(
                            x["summary"]["shared_hit"] + x["summary"]["shared_read"] for x in warm), 1),
                        "warm_median_temp_blocks": round(statistics.median(
                            x["summary"]["temp_read"] + x["summary"]["temp_written"] for x in warm), 1),
                        "samples": samples
                    })

            # Ordered result IDs must be identical under both policy shapes per principal.
            for case, _, _ in CASES:
                baseline = next(x for x in report["result_equivalence"]
                                if x["policy"] == "current_direct_correlated_joins" and x["principal"] == case)
                candidate = next(x for x in report["result_equivalence"]
                                 if x["policy"] == "candidate_delegate_to_businesses_rls" and x["principal"] == case)
                if baseline["ordered_ids"] != candidate["ordered_ids"]:
                    raise RuntimeError("Global offers result mismatch for " + case)

            # Expected visibility matrix for the two private tenant-owned businesses.
            expected = {
                "anon": {"owner_1_business": 0, "owner_2_business": 0},
                "authenticated_public_non_owner": {"owner_1_business": 0, "owner_2_business": 0},
                "authenticated_requested_owner": {"owner_1_business": 1, "owner_2_business": 0},
                "authenticated_other_owner": {"owner_1_business": 0, "owner_2_business": 1},
                "admin": {"owner_1_business": 1, "owner_2_business": 1},
            }
            for row in report["tenant_isolation"]:
                if row["business_rows"] != expected[row["principal"]][row["target"]]:
                    raise RuntimeError("Business tenant isolation failure: " + str(row))
                if bool(row["offer_rows"]) != bool(expected[row["principal"]][row["target"]]):
                    raise RuntimeError("Offer tenant isolation failure: " + str(row))

            cur.execute("RESET ROLE")
        conn.rollback()
        report["safety"]["rollback"] = True
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    # Avoid duplicating full ordered IDs in the concise report output; raw JSON retains them.
    report["result_equivalence_summary"] = [{
        "principal": case,
        "rows": next(x["rows"] for x in report["result_equivalence"]
                     if x["policy"] == "current_direct_correlated_joins" and x["principal"] == case),
        "ordered_ids_identical": True
    } for case, _, _ in CASES]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("PG", report["postgresql"], "strategies", len(report["strategies"]),
          "equivalence", len(report["result_equivalence_summary"]),
          "tenant_checks", len(report["tenant_isolation"]),
          "rollback", report["safety"]["rollback"])
    for x in report["strategies"]:
        print("RESULT", x["policy"], x["principal"], x["warm_median_ms"], "ms",
              x["warm_median_shared_buffers"], "shared_buffers",
              x["warm_median_temp_blocks"], "temp_blocks")
    for x in report["tenant_isolation"]:
        print("TENANT", x["policy"], x["principal"], x["target"],
              "business_rows", x["business_rows"], "offer_rows", x["offer_rows"])

if __name__ == "__main__":
    main()
