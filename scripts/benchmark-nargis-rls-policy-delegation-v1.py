#!/usr/bin/env python3
"""Adversarial PostgreSQL 17 comparison of current offers RLS and businesses-RLS delegation.

All mutations are synthetic and transactional in an ephemeral PostgreSQL service.
No application policy, migration, Supabase project, or production resource is touched.
"""
import os, json, statistics, importlib.util, hashlib, uuid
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
OUT = Path(os.environ.get("BENCHMARK_OUTPUT", "artifacts/nargis-rls-policy-delegation-v2.json"))
REPEATS = int(os.environ.get("BENCHMARK_REPEATS", "5"))
NOW = "2026-12-13 12:00:00+00"

def uid_for(value):
    return str(uuid.UUID(hashlib.md5(value.encode()).hexdigest()))

TARGETS = [
    {"key": "owner1_private_a", "id": uid_for("rls-owner1-private-a"), "owner": fixture.UID1, "directory": False, "public": False},
    {"key": "owner1_private_b", "id": uid_for("rls-owner1-private-b"), "owner": fixture.UID1, "directory": False, "public": False},
    {"key": "owner2_private", "id": uid_for("rls-owner2-private"), "owner": fixture.UID2, "directory": False, "public": False},
    {"key": "public_business", "id": uid_for("rls-public-business"), "owner": uid_for("public-business-distinct-owner"), "directory": True, "public": True},
    {"key": "paused_business", "id": uid_for("rls-paused-business"), "owner": fixture.PUBLIC_UID, "directory": True, "public": True},
    {"key": "admin_paused_active", "id": uid_for("rls-admin-paused-active"), "owner": fixture.PUBLIC_UID, "directory": True, "public": True},
    {"key": "admin_paused_expired", "id": uid_for("rls-admin-paused-expired"), "owner": fixture.PUBLIC_UID, "directory": True, "public": True},
    {"key": "admin_deleted", "id": uid_for("rls-admin-deleted"), "owner": fixture.PUBLIC_UID, "directory": True, "public": True},
]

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

PRINCIPALS = [
    ("anon", "anon", None),
    ("authenticated_public_non_owner", "authenticated", fixture.PUBLIC_UID),
    ("authenticated_owner1", "authenticated", fixture.UID1),
    ("authenticated_owner2", "authenticated", fixture.UID2),
    ("authenticated_admin", "authenticated", fixture.ADMIN),
    ("authenticated_missing_jwt", "authenticated", None),
    ("authenticated_changed_foreign_jwt", "authenticated", uid_for("changed-foreign-claim")),
]
SCENARIOS = [
    "baseline",
    "directory_section_disabled",
    "offers_section_disabled",
    "paused_business",
    "admin_paused_active",
    "admin_paused_expired",
    "admin_deleted",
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

def seed_adversarial_fixture(cur):
    # Deliberately create private owner-owned businesses with NO directory mapping.
    # This corrects the older fixture's misleading use of pre-existing IDs as "private".
    for target in TARGETS:
        cur.execute(
            """INSERT INTO businesses
            (id,owner_id,name,description,status,category_id,area_id,paused,admin_deleted_at,
             admin_paused,admin_paused_until,public_phone,created_at)
            VALUES (%s::uuid,%s::uuid,%s,'adversarial RLS fixture','approved',11,11,false,
                    NULL,false,NULL,'+201000000000','2026-12-13 00:00:00+00')""",
            (target["id"], target["owner"], target["key"],)
        )
        if target["directory"]:
            cur.execute(
                "INSERT INTO business_directory_sections(business_id,section_id) VALUES (%s::uuid,'directory')",
                (target["id"],)
            )
        # Two approved, active, searchable offers per tenant to test private offer boundaries.
        for n in range(2):
            offer_id = uid_for("rls-offer-" + target["key"] + "-" + str(n))
            cur.execute(
                """INSERT INTO offers
                (id,business_id,title,description,price,old_price,starts_at,ends_at,status,created_at)
                VALUES (%s::uuid,%s::uuid,%s,'title 1 adversarial fixture offer',10,20,
                        '2026-12-01 00:00:00+00','2026-12-20 00:00:00+00','approved',
                        '2026-12-13 00:00:00+00'::timestamptz + (%s * interval '1 second'))""",
                (offer_id, target["id"], "title 1 " + target["key"] + " " + str(n), n)
            )

def reset_scenario(cur):
    cur.execute("UPDATE app_sections SET is_enabled=true")
    cur.execute("""UPDATE businesses SET paused=false,admin_deleted_at=NULL,
                   admin_paused=false,admin_paused_until=NULL
                   WHERE id = ANY(%s::uuid[])""", ([x["id"] for x in TARGETS],))

def apply_scenario(cur, scenario):
    reset_scenario(cur)
    if scenario == "directory_section_disabled":
        cur.execute("UPDATE app_sections SET is_enabled=false WHERE id='directory'")
    elif scenario == "offers_section_disabled":
        cur.execute("UPDATE app_sections SET is_enabled=false WHERE id='offers'")
    elif scenario == "paused_business":
        cur.execute("UPDATE businesses SET paused=true WHERE id=%s::uuid",
                    (next(x["id"] for x in TARGETS if x["key"] == "paused_business"),))
    elif scenario == "admin_paused_active":
        cur.execute("""UPDATE businesses SET admin_paused=true,
                       admin_paused_until='2099-01-01 00:00:00+00'
                       WHERE id=%s::uuid""",
                    (next(x["id"] for x in TARGETS if x["key"] == "admin_paused_active"),))
    elif scenario == "admin_paused_expired":
        cur.execute("""UPDATE businesses SET admin_paused=true,
                       admin_paused_until='2000-01-01 00:00:00+00'
                       WHERE id=%s::uuid""",
                    (next(x["id"] for x in TARGETS if x["key"] == "admin_paused_expired"),))
    elif scenario == "admin_deleted":
        cur.execute("UPDATE businesses SET admin_deleted_at='2026-12-12 00:00:00+00' WHERE id=%s::uuid",
                    (next(x["id"] for x in TARGETS if x["key"] == "admin_deleted"),))
    elif scenario != "baseline":
        raise ValueError("Unknown scenario: " + scenario)

def set_principal(cur, role, claim):
    cur.execute("RESET ROLE")
    cur.execute("SELECT set_config('request.jwt.claim.sub', %s, true)", (claim or "",))
    cur.execute("SET LOCAL ROLE " + role)

def visible(cur, table, business_id):
    if table == "businesses":
        cur.execute("SELECT count(*) FROM businesses WHERE id=%s::uuid", (business_id,))
    elif table == "offers":
        cur.execute("SELECT count(*) FROM offers WHERE business_id=%s::uuid", (business_id,))
    else:
        raise ValueError(table)
    return cur.fetchone()[0] > 0

def expected_access(principal, claim, target, scenario):
    owner = claim == target["owner"]
    admin = claim == fixture.ADMIN
    directory_enabled = scenario != "directory_section_disabled"
    offers_enabled = scenario != "offers_section_disabled"
    public_state = target["public"]
    if target["key"] == "paused_business" and scenario == "paused_business":
        public_state = False
    if target["key"] == "admin_paused_active" and scenario == "admin_paused_active":
        public_state = False
    if target["key"] == "admin_deleted" and scenario == "admin_deleted":
        public_state = False
    # admin_paused with an expiry in the past is public again, per the fixture policy.
    business_public = public_state and target["directory"] and directory_enabled
    business_visible = admin or owner or business_public
    offer_visible = admin or owner or (business_public and offers_enabled)
    return business_visible, offer_visible

def main():
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "postgresql": None, "repeats": REPEATS,
        "fixture": {"businesses": 12008, "catalog_items": 500000, "offers": 250016,
                    "adversarial_businesses": len(TARGETS), "owner1_private_businesses": 2,
                    "owner2_private_businesses": 1},
        "scenarios": SCENARIOS, "principals": [x[0] for x in PRINCIPALS],
        "strategies": [], "result_equivalence": [], "tenant_isolation": [],
        "safety": {"ephemeral_only": True, "synthetic_only": True,
                   "supabase_used": False, "production_used": False,
                   "application_policy_changed": False, "migration_changed": False,
                   "rollback": False}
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
            seed_adversarial_fixture(cur)

            for policy_name in ("current_direct_correlated_joins", "candidate_delegate_to_businesses_rls"):
                if policy_name == "candidate_delegate_to_businesses_rls":
                    cur.execute("RESET ROLE")
                    cur.execute("DROP POLICY offers_authenticated_read ON offers")
                    cur.execute(CANDIDATE_POLICY)

                for scenario in SCENARIOS:
                    cur.execute("RESET ROLE")
                    apply_scenario(cur, scenario)
                    for principal, role, claim in PRINCIPALS:
                        set_principal(cur, role, claim)

                        # Verify every target through both protected relations.
                        for target in TARGETS:
                            expected_business, expected_offer = expected_access(principal, claim, target, scenario)
                            business_visible = visible(cur, "businesses", target["id"])
                            offers_visible = visible(cur, "offers", target["id"])
                            row = {
                                "policy": policy_name, "scenario": scenario, "principal": principal,
                                "target": target["key"], "business_visible": business_visible,
                                "offers_visible": offers_visible,
                                "expected_business_visible": expected_business,
                                "expected_offers_visible": expected_offer,
                                "offer_rows_visible": int(offers_visible)
                            }
                            report["tenant_isolation"].append(row)
                            if business_visible != expected_business or offers_visible != expected_offer:
                                raise RuntimeError("RLS access-matrix mismatch: " + json.dumps(row))

                        # Preserve the actual global-offers result order under every
                        # section/status/JWT context, not just the baseline principals.
                        cur.execute(GLOBAL_OFFERS_SQL)
                        ids = [str(r[0]) for r in cur.fetchall()]
                        report["result_equivalence"].append({
                            "policy": policy_name, "scenario": scenario,
                            "principal": principal, "rows": len(ids), "ordered_ids": ids
                        })

                        # Keep EXPLAIN repetition focused on the baseline policy comparison.
                        if scenario == "baseline" and principal in {
                            "anon", "authenticated_public_non_owner", "authenticated_owner1",
                            "authenticated_owner2", "authenticated_admin"
                        }:
                            samples = []
                            for repeat in range(REPEATS):
                                cur.execute("EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS, SUMMARY, FORMAT JSON) " + GLOBAL_OFFERS_SQL)
                                samples.append({"repeat": repeat + 1, "summary": summarize(cur.fetchone()[0])})
                            warm = samples[1:] if len(samples) > 1 else samples
                            report["strategies"].append({
                                "policy": policy_name, "scenario": scenario, "principal": principal,
                                "warm_median_ms": round(statistics.median(x["summary"]["execution_ms"] for x in warm), 4),
                                "warm_median_shared_buffers": round(statistics.median(
                                    x["summary"]["shared_hit"] + x["summary"]["shared_read"] for x in warm), 1),
                                "warm_median_temp_blocks": round(statistics.median(
                                    x["summary"]["temp_read"] + x["summary"]["temp_written"] for x in warm), 1),
                                "samples": samples
                            })

            # Exact ordered IDs must match for all 7 principals × 7 scenarios.
            for scenario in SCENARIOS:
                for principal, _, _ in PRINCIPALS:
                    baseline = next(x for x in report["result_equivalence"]
                                    if x["policy"] == "current_direct_correlated_joins"
                                    and x["scenario"] == scenario and x["principal"] == principal)
                    candidate = next(x for x in report["result_equivalence"]
                                     if x["policy"] == "candidate_delegate_to_businesses_rls"
                                     and x["scenario"] == scenario and x["principal"] == principal)
                    if baseline["ordered_ids"] != candidate["ordered_ids"]:
                        raise RuntimeError("Ordered global-offers result mismatch: " + scenario + "/" + principal)

            # A dedicated invariant: owner 1 must see both private businesses, while
            # owner 2 and public users must not see either; owner 2 cannot see owner 1's.
            for policy_name in ("current_direct_correlated_joins", "candidate_delegate_to_businesses_rls"):
                for principal in ("authenticated_owner1", "authenticated_owner2",
                                  "authenticated_public_non_owner", "authenticated_missing_jwt",
                                  "authenticated_changed_foreign_jwt"):
                    rows = [x for x in report["tenant_isolation"]
                            if x["policy"] == policy_name and x["scenario"] == "baseline"
                            and x["principal"] == principal and x["target"].startswith("owner1_private_")]
                    expected = principal == "authenticated_owner1"
                    if len(rows) != 2 or any(x["business_visible"] != expected or x["offers_visible"] != expected for x in rows):
                        raise RuntimeError("Multi-business owner isolation failure: " + principal)

            cur.execute("RESET ROLE")
        conn.rollback()
        report["safety"]["rollback"] = True
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    report["result_equivalence_summary"] = {
        "contexts_compared": len(report["result_equivalence"]) // 2,
        "ordered_ids_identical": True,
        "tenant_checks": len(report["tenant_isolation"]),
        "tenant_checks_passed": len(report["tenant_isolation"])
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("PG", report["postgresql"], "strategies", len(report["strategies"]),
          "result_contexts", report["result_equivalence_summary"]["contexts_compared"],
          "tenant_checks", len(report["tenant_isolation"]),
          "rollback", report["safety"]["rollback"])
    for x in report["strategies"]:
        print("RESULT", x["policy"], x["principal"], x["warm_median_ms"], "ms",
              x["warm_median_shared_buffers"], "shared_buffers")
    print("PASS", "all result IDs identical and all adversarial tenant checks matched expectations")

if __name__ == "__main__":
    main()
