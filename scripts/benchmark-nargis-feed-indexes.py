#!/usr/bin/env python3
"""Ephemeral PostgreSQL 17 benchmark for NARGIS merchant-feed indexes.

All tables are TEMP, all generated data is synthetic, and the session ends with
ROLLBACK. This script has no Supabase credentials or network dependency.
"""
from __future__ import annotations

import json
import os
import statistics
import time
from datetime import datetime, timezone
from pathlib import Path

import psycopg

OUT = Path(os.environ.get("BENCHMARK_OUTPUT", "nargis-feed-index-benchmark.json"))
DSN = os.environ.get("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/nargis_benchmark")
REPEATS = 5
LIMIT = 24

DDL = """
CREATE TEMP TABLE businesses (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  created_at timestamptz NOT NULL
) ON COMMIT DROP;
CREATE INDEX businesses_owner_idx ON businesses(owner_id);

CREATE TEMP TABLE catalog_items (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL,
  created_at timestamptz NOT NULL
) ON COMMIT DROP;
CREATE INDEX catalog_business_idx ON catalog_items(business_id);

CREATE TEMP TABLE offers (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL,
  created_at timestamptz NOT NULL
) ON COMMIT DROP;
CREATE INDEX offers_business_idx ON offers(business_id);
"""

SEED = """
INSERT INTO businesses (id, owner_id, created_at)
SELECT md5('nargis-business-' || g)::uuid,
       md5('nargis-owner-' ||
           CASE WHEN g <= 4000 THEN 1 ELSE 2 + ((g - 4001) % 49) END)::uuid,
       timestamptz '2025-01-01 00:00:00+00' + ((g % 1200) * interval '1 minute')
FROM generate_series(1, 5000) AS g;

INSERT INTO catalog_items (id, business_id, created_at)
SELECT md5('nargis-catalog-' || g)::uuid,
       md5('nargis-business-' ||
           CASE
             WHEN g <= 25000 THEN 1 + ((g - 1) / 1250)
             WHEN g <= 40000 THEN 21 + ((g - 25001) / 50)
             ELSE 321 + ((g - 40001) % 4680)
           END)::uuid,
       timestamptz '2025-01-01 00:00:00+00' + ((g % 2400) * interval '1 minute')
FROM generate_series(1, 50000) AS g;

INSERT INTO offers (id, business_id, created_at)
SELECT md5('nargis-offer-' || g)::uuid,
       md5('nargis-business-' ||
           CASE
             WHEN g <= 8000 THEN 1 + ((g - 1) / 400)
             WHEN g <= 16000 THEN 21 + ((g - 8001) % 300)
             ELSE 321 + ((g - 16001) % 4680)
           END)::uuid,
       timestamptz '2025-01-01 00:00:00+00' + ((g % 900) * interval '1 minute')
FROM generate_series(1, 20000) AS g;
"""

WORKLOADS = [
    {
        "table": "businesses",
        "index": "businesses_owner_feed_idx",
        "filter_column": "owner_id",
        "filter_values": {
            "high": "nargis-owner-1",
            "median": "nargis-owner-25",
            "small": "nargis-owner-50",
        },
        "expected_cardinality": {"high": 4000, "median": 20, "small": 20},
    },
    {
        "table": "catalog_items",
        "index": "catalog_items_business_feed_idx",
        "filter_column": "business_id",
        "filter_values": {
            "high": "nargis-business-10",
            "median": "nargis-business-100",
            "small": "nargis-business-4000",
        },
        "expected_cardinality": {"high": 1250, "median": 50, "small": 3},
    },
    {
        "table": "offers",
        "index": "offers_business_feed_idx",
        "filter_column": "business_id",
        "filter_values": {
            "high": "nargis-business-10",
            "median": "nargis-business-100",
            "small": "nargis-business-4000",
        },
        "expected_cardinality": {"high": 400, "median": 26, "small": 1},
    },
]


def walk(plan: dict):
    yield plan
    for child in plan.get("Plans", []):
        yield from walk(child)


def summarize(explain_doc: list) -> dict:
    root = explain_doc[0]
    plan = root["Plan"]
    nodes = list(walk(plan))
    scan_nodes = [n for n in nodes if n.get("Node Type") in {
        "Seq Scan", "Index Scan", "Index Only Scan", "Bitmap Heap Scan"
    }]
    return {
        "planning_time_ms": root.get("Planning Time"),
        "execution_time_ms": root.get("Execution Time"),
        "root_node": plan.get("Node Type"),
        "node_types": [n.get("Node Type") for n in nodes],
        "index_names": [n.get("Index Name") for n in nodes if n.get("Index Name")],
        "sort_methods": [n.get("Sort Method") for n in nodes if n.get("Sort Method")],
        "sort_space_types": [n.get("Sort Space Type") for n in nodes if n.get("Sort Space Type")],
        "returned_rows": plan.get("Actual Rows"),
        "scan_rows": sum(n.get("Actual Rows", 0) * n.get("Actual Loops", 1) for n in scan_nodes),
        "shared_hit_blocks": plan.get("Shared Hit Blocks", 0),
        "shared_read_blocks": plan.get("Shared Read Blocks", 0),
        "local_hit_blocks": plan.get("Local Hit Blocks", 0),
        "local_read_blocks": plan.get("Local Read Blocks", 0),
    }


def main() -> None:
    result = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "postgresql_server_version": None,
        "environment": "ephemeral GitHub Actions PostgreSQL 17 service; synthetic TEMP tables only",
        "repeats_per_workload": REPEATS,
        "limit": LIMIT,
        "datasets": {"businesses": 5000, "catalog_items": 50000, "offers": 20000},
        "workloads": [],
        "index_sizes_bytes": {},
        "safety": {
            "supabase_access": False,
            "production_access": False,
            "persistent_objects": False,
            "persistent_data_writes": False,
            "transaction_end": "ROLLBACK",
        },
    }
    conn = psycopg.connect(DSN, autocommit=False)
    try:
        with conn.cursor() as cur:
            cur.execute("SET LOCAL statement_timeout = '60s'")
            cur.execute("SET LOCAL lock_timeout = '5s'")
            cur.execute("SET LOCAL work_mem = '32MB'")
            cur.execute("SELECT current_setting('server_version')")
            result["postgresql_server_version"] = cur.fetchone()[0]
            if not result["postgresql_server_version"].startswith("17."):
                raise RuntimeError("Benchmark must run on PostgreSQL 17")

            for statement in DDL.split(';'):
                if statement.strip():
                    cur.execute(statement)
            for statement in SEED.split(';'):
                if statement.strip():
                    cur.execute(statement)
            cur.execute("ANALYZE businesses")
            cur.execute("ANALYZE catalog_items")
            cur.execute("ANALYZE offers")

            def run_stage(stage: str) -> None:
                for workload in WORKLOADS:
                    table = workload["table"]
                    column = workload["filter_column"]
                    for cohort, key in workload["filter_values"].items():
                        value = key.replace("nargis-owner-", "").replace("nargis-business-", "")
                        prefix = "nargis-owner-" if table == "businesses" else "nargis-business-"
                        synthetic_uuid = f"md5('{prefix}{value}')::uuid"
                        cur.execute(f"SELECT count(*) FROM {table} WHERE {column} = {synthetic_uuid}")
                        matching_rows = cur.fetchone()[0]
                        sql = (
                            f"EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS, SUMMARY, TIMING, FORMAT JSON) "
                            f"SELECT id, {column}, created_at FROM {table} "
                            f"WHERE {column} = {synthetic_uuid} "
                            f"ORDER BY created_at DESC, id DESC LIMIT {LIMIT}"
                        )
                        samples = []
                        for repetition in range(1, REPEATS + 1):
                            started = time.perf_counter()
                            cur.execute(sql)
                            doc = cur.fetchone()[0]
                            elapsed_ms = (time.perf_counter() - started) * 1000
                            samples.append({
                                "repetition": repetition,
                                "client_elapsed_ms": round(elapsed_ms, 3),
                                "plan": doc,
                                "summary": summarize(doc),
                            })
                        warm_times = [s["summary"]["execution_time_ms"] for s in samples[1:]]
                        result["workloads"].append({
                            "stage": stage,
                            "table": table,
                            "cohort": cohort,
                            "expected_matching_rows": matching_rows,
                            "filter_column": column,
                            "index_under_test": workload["index"],
                            "samples": samples,
                            "warm_median_execution_time_ms": round(statistics.median(warm_times), 3),
                            "warm_median_total_buffers": round(statistics.median(
                                s["summary"]["shared_hit_blocks"] + s["summary"]["shared_read_blocks"] +
                                s["summary"]["local_hit_blocks"] + s["summary"]["local_read_blocks"]
                                for s in samples[1:]
                            ), 3),
                        })

            def capture_index_sizes() -> dict:
                cur.execute("""
                  SELECT c.relname, pg_relation_size(c.oid)
                  FROM pg_class c
                  WHERE c.relnamespace = pg_my_temp_schema()
                    AND c.relkind = 'i'
                  ORDER BY c.relname
                """)
                return dict(cur.fetchall())

            result["index_sizes_bytes"]["single_column_baseline"] = capture_index_sizes()
            cur.execute("""
              SELECT c.relname, pg_relation_size(c.oid)
              FROM pg_class c
              WHERE c.relnamespace = pg_my_temp_schema()
                AND c.relkind = 'r'
              ORDER BY c.relname
            """)
            result["table_sizes_bytes"] = dict(cur.fetchall())
            run_stage("single_column_baseline")

            cur.execute("CREATE INDEX businesses_owner_feed_idx ON businesses(owner_id, created_at DESC, id DESC)")
            cur.execute("CREATE INDEX catalog_items_business_feed_idx ON catalog_items(business_id, created_at DESC, id DESC)")
            cur.execute("CREATE INDEX offers_business_feed_idx ON offers(business_id, created_at DESC, id DESC)")
            cur.execute("ANALYZE businesses")
            cur.execute("ANALYZE catalog_items")
            cur.execute("ANALYZE offers")

            result["index_sizes_bytes"]["with_composite_indexes"] = capture_index_sizes()
            run_stage("composite_index")

        conn.rollback()
        result["transaction_rolled_back"] = True
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(f"Wrote {OUT}")
    print(f"PostgreSQL {result['postgresql_server_version']}; {len(result['workloads'])} workload groups; rollback confirmed")


if __name__ == "__main__":
    main()
