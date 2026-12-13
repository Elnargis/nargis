# NARGIS merchant-feed index benchmark plan

**Status: plan only — no synthetic rows or database objects have been created by this step.**

Target: the isolated Supabase project `nargis-phone-staging` (PostgreSQL 17.12, region `eu-west-1`). This plan is attached to PR #14 and does not authorize production access, deployment, schema changes, or persistent staging writes.

## 1. Read-only findings (2026-12-13)

### Current data volume

Exact read-only counts:

| Table | Rows |
|---|---:|
| `public.businesses` | 3 |
| `public.catalog_items` | 3 |
| `public.offers` | 1 |

The catalog statistics are not suitable for performance conclusions yet: `pg_stat_user_tables.n_live_tup` reports 0 for all three, with `last_analyze` and `last_autoanalyze` both NULL. The planner's estimates are therefore tiny and stale.

### Foreign keys and integrity constraints

- `businesses.owner_id -> auth.users.id ON DELETE CASCADE`.
- `catalog_items.business_id -> businesses.id ON DELETE CASCADE`.
- `offers.business_id -> businesses.id ON DELETE CASCADE`.
- All three tables have primary keys on `id`, check constraints for domain validation, and RLS enabled.
- No foreign-key or check constraint needs to be changed for this benchmark.

### Existing index baseline

The three proposed indexes are already present in staging and are recorded in migration history as `20261213003021 / nargis_merchant_feed_composite_indexes_v1`.

| Table | Existing baseline index | Composite index under test |
|---|---|---|
| businesses | `businesses_owner_idx(owner_id)` | `businesses_owner_feed_idx(owner_id, created_at DESC, id DESC)` |
| catalog_items | `catalog_business_idx(business_id)` | `catalog_items_business_feed_idx(business_id, created_at DESC, id DESC)` |
| offers | `offers_business_idx(business_id)` | `offers_business_feed_idx(business_id, created_at DESC, id DESC)` |

The composite indexes are each currently 16 kB. The single-column indexes are also 16 kB. All three composite-index `idx_scan` counters are zero in the current stats snapshot. This is expected with the current tiny dataset and is not evidence that the indexes are ineffective.

### RLS considerations

RLS is enabled on all three tables. The owner feed is scoped by `owner_id = auth.uid()`. Catalog and offer read policies also check parent-business visibility/ownership and additional publication conditions. A plain EXPLAIN issued by the database owner bypasses normal application RLS behavior, so it must not be presented as an end-to-end authenticated request benchmark.

## 2. Read-only planner probe already completed

The following query shapes were probed using `EXPLAIN (COSTS, VERBOSE, SETTINGS)`, with a non-existent UUID placeholder. No rows were inserted or updated.

- `businesses WHERE owner_id = $owner ORDER BY created_at DESC, id DESC LIMIT 24`
- `catalog_items WHERE business_id = $business ORDER BY created_at DESC, id DESC LIMIT 24`
- `offers WHERE business_id = $business ORDER BY created_at DESC, id DESC LIMIT 24`

All three currently choose a sequential scan followed by a sort. With 1–3 rows, that is the correct low-cost choice; forcing an index scan on this data would create a misleading benchmark. These non-ANALYZE plans contain planner estimates only, not measured execution time or buffer reads.

Before running the benchmark, cross-check these signatures against the exact current Supabase query builders and selected columns in the branch. The migration comment describes this owner/merchant feed ordering, but the benchmark must match the live app query, not merely the index definition.

## 3. Proposed isolated test data

After explicit approval only, create **temporary tables in a single database transaction** (not public tables and not persistent schemas), populated with deterministic synthetic rows:

- 5,000 synthetic businesses distributed across 50 synthetic owner UUIDs.
- 50,000 catalog items distributed across those businesses.
- 20,000 offers distributed across those businesses.
- Timestamps distributed across a fixed range; include tied timestamps to verify the `id DESC` tie-breaker.
- Include skewed and median owner/business distributions so the result is not based on one perfectly uniform tenant.
- Use only synthetic UUIDs and non-personal text. No `auth.users` rows, real business names, phone numbers, images, or production exports.

The temporary tables will reproduce the relevant column types, primary keys, and existing single-column baseline indexes. No persistent table, migration, function, trigger, policy, or index will be created.

## 4. Measurement protocol

Within the same transaction and same synthetic dataset:

1. Load the temporary tables and run `ANALYZE` on those temporary tables only.
2. Capture the baseline plans and measurements while only the current single-column indexes exist.
3. Add the three composite indexes to the temporary tables, run `ANALYZE` again, and capture the same measurements.
4. Run each workload at small, median, and high owner/business cardinality, with the same filter, selected columns, ordering, and limit as the live application.
5. Use `EXPLAIN (ANALYZE, BUFFERS, WAL, SETTINGS, SUMMARY, TIMING)` and repeat each query at least 5 times; report the median and retain all raw plans.
6. Record planning/execution time, shared/local hit/read buffers, rows scanned/returned, sort method/spill, chosen index, and index/table sizes.
7. Keep cache state consistent: separate first/cold execution from subsequent warm executions. Do not compare a cold baseline to a warm indexed run.
8. End with `ROLLBACK` so all temporary objects and synthetic data are discarded.

The test runner must enforce a statement timeout and stop if the temporary dataset exceeds the agreed row/size budget. Do not run `VACUUM`, `ANALYZE`, `CREATE INDEX`, or data writes against the persistent staging tables as part of this benchmark.

## 5. RLS and end-to-end caveat

The temporary-table experiment measures the index and sort contribution, not the complete production RLS cost. A separate authenticated-path check should be designed against the exact RLS policies and a dedicated synthetic identity. It must not insert into `auth.users` or weaken/replace current policies. If a safe authenticated simulation cannot be reproduced without changing persistent auth or policy state, report that limitation rather than bypassing RLS and claiming equivalence.

## 6. Decision criteria

Do not remove the existing single-column indexes based only on this test. Retain them unless real workload evidence and FK/constraint analysis prove they are redundant.

A composite index is justified only if it consistently:
- removes or materially reduces the sort for the matching ordered feed,
- reduces buffers and/or execution time at representative cardinalities,
- does not cause unacceptable write/storage overhead,
- and produces the expected plan with realistic tenant skew.

If the planner still chooses sequential scans at small cardinalities, that is not a failure. Record the crossover point at which the composite index becomes beneficial.

## 7. Approval gate

**No synthetic data has been created, and no database object or setting has been modified in this step.**

The next step requires approval to run the temporary-table benchmark inside one transaction on `nargis-phone-staging`, ending with `ROLLBACK`. If preferred, the same harness can run against an ephemeral PostgreSQL 17 instance in GitHub Actions instead, with no Supabase database writes at all.
