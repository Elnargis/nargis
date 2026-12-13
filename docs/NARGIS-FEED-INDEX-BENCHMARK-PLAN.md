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


## 8. Completed isolated PostgreSQL 17 benchmark (2026-12-13)

**Execution:** GitHub Actions run [#49050582194](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49050582194)  
**Artifact:** `nargis-feed-index-benchmark-postgres17` (raw JSON with all 90 EXPLAIN plans; retained by Actions for 30 days)  
**PostgreSQL:** 17.12  
**Result:** successful; transaction rollback confirmed.

The run created only temporary tables in the ephemeral Actions PostgreSQL service. It inserted 5,000 synthetic businesses, 50,000 synthetic catalog items, and 20,000 synthetic offers. Each of the 9 table/cohort combinations was executed five times before and after adding the composite indexes. The reported warm median is the median of repetitions 2–5; all individual JSON plans are in the artifact. Buffer counts use the root plan totals and include local buffers because PostgreSQL temporary relations are local-buffer backed.

### Warm median execution comparison

| Feed | Cohort | Matching rows | Single-column baseline (ms) | Composite index (ms) | Baseline buffers | Composite buffers | Planner behavior with composite |
|---|---|---:|---:|---:|---:|---:|---|
| businesses | High | 4,000 | 0.731 | 0.023 | 42 | 23 | Composite index scan; sort eliminated |
| businesses | Median | 20 | 0.026 | 0.028 | 11 | 11 | Composite index selected; small sort remains |
| businesses | Small | 20 | 0.026 | 0.027 | 11 | 12 | Composite index selected; small sort remains |
| catalog_items | High | 1,250 | 0.245 | 0.021 | 14 | 4 | Composite index scan; sort eliminated |
| catalog_items | Median | 50 | 0.029 | 0.029 | 3 | 3 | Planner retained the single-column index and top-N sort |
| catalog_items | Small | 2 | 0.017 | 0.017 | 4 | 4 | Planner retained the single-column index and sort |
| offers | High | 400 | 0.110 | 0.019 | 6 | 3 | Composite index scan; sort eliminated |
| offers | Median | 27 | 0.035 | 0.036 | 29 | 29 | Composite index bitmap scan plus sort; no measured gain |
| offers | Small | 1 | 0.015 | 0.015 | 3 | 3 | No measurable latency or buffer gain |

**Interpretation:** the composite indexes show a strong directional benefit for the high-cardinality feeds: execution time fell by approximately 97% for businesses, 91% for catalog items, and 83% for offers in this synthetic local run, with the ordered-feed sort removed. At median/small cardinalities, execution times are effectively unchanged and the planner often retains the old single-column index or uses a bitmap scan plus sort. Those sub-millisecond differences are within noise and should not be treated as application-level latency promises.

### Temporary relation and index footprint

| Relation | Temp table size | Existing single-column index | Composite index |
|---|---:|---:|---:|
| businesses | 336 KiB | 56 KiB | 304 KiB |
| catalog_items | 3.26 MiB | 776 KiB | 2.84 MiB |
| offers | 1.30 MiB | 344 KiB | 1.13 MiB |

The composite indexes add storage and write-maintenance overhead. This benchmark does not justify dropping the existing single-column FK indexes; they remain in place.

### Scope and limitations

- Queries use the exact indexed equality filter and `ORDER BY created_at DESC, id DESC LIMIT 24` shape, but select only the indexed key columns (`id`, owner/business key, `created_at`). This is an index-shape microbenchmark, not a full application endpoint benchmark; wider production projections may add heap reads.
- The temporary tables reproduce the indexed column types, primary keys, and single-column baseline indexes, but not every table column, FK, trigger, or RLS policy.
- No authenticated RLS execution, Supabase network latency, concurrent workload, Cloudflare path, or production traffic was measured.
- The test ran on a local ephemeral PostgreSQL service with warm repetitions; absolute times are not transferable to Supabase staging or production.
- No Supabase connection was configured, no Supabase or production object/data was changed, and the benchmark transaction ended with `ROLLBACK`.

**Decision:** keep all three composite indexes and all existing single-column indexes for now. The synthetic evidence supports the composite indexes for large ordered feeds, but a final redundancy decision requires exact full-column app query verification and representative authenticated workload evidence. Do not remove the baseline indexes from this result alone.


## 9. Source-to-benchmark alignment audit (2026-12-13)

A follow-up source review compared the exact adapters in `reference-ui.js`, the PostgREST query builder in `n03.js`, and the prior benchmark SQL. The detailed mapping and current SELECT RLS conditions are recorded in [docs/NARGIS-FEED-QUERY-ALIGNMENT.md](NARGIS-FEED-QUERY-ALIGNMENT.md).

Key corrections to interpretation:

- The business owner home feed and merchant catalog/offer management feeds use `created_at DESC, id DESC` and equality filters on `owner_id` or `business_id`; the corresponding composites match those key/order signatures.
- Those actual queries select many non-index columns. The benchmark selected only `id`, the equality key, and `created_at`, so it did not measure the heap access cost of the real projections.
- Public store catalog/offer requests use `created_at DESC, id ASC`, publication/availability or active-window filters, and an embedded `businesses!inner` join. The current composites use `id DESC`; they do not exactly match the requested mixed-direction order.
- The global offers feed has no `business_id` equality filter, so `offers_business_feed_idx` is not a leading-key match for that workload.
- The prior temporary-table harness did not reproduce parent-business joins, directory-section visibility, app-section state, admin membership, or RLS policies. Its 90 plans remain valid for the narrow synthetic key-only query it ran, not for the complete UI requests.

**Decision remains unchanged:** retain the three composite indexes and the original single-column indexes; do not add, replace, or drop indexes based on the narrow benchmark. The next useful experiment is an isolated PostgreSQL 17 benchmark with full projections, exact public/owner query filters and parent joins, and separate anon/authenticated RLS contexts. No Supabase or production access is needed for that follow-up.


## 2026-12-13 final integration-branch rerun

- Run: [#49085985028](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085985028)
- PostgreSQL 17.12; 5 warm repetitions; synthetic temporary tables only.
- Dataset: 5,000 businesses, 50,000 catalog items, 20,000 offers.
- Transaction rollback confirmed; no Supabase or production credentials/network access.

| Table | Cohort | Single-column median | Composite median | Relative result | Buffers |
|---|---|---:|---:|---:|---:|
| businesses | high | 0.641 ms | 0.025 ms | 25.6× faster | 42 → 23 |
| businesses | median | 0.026 ms | 0.026 ms | neutral | 11 → 11 |
| businesses | small | 0.024 ms | 0.026 ms | 8% slower | 11 → 12 |
| catalog_items | high | 0.217 ms | 0.021 ms | 10.3× faster | 14 → 4 |
| catalog_items | median | 0.026 ms | 0.026 ms | neutral | 3 → 3 |
| catalog_items | small | 0.017 ms | 0.026 ms | 1.5× slower | 4 → 4 |
| offers | high | 0.090 ms | 0.027 ms | 3.3× faster | 6 → 3 |
| offers | median | 0.035 ms | 0.041 ms | 18% slower | 29 → 29 |
| offers | small | 0.014 ms | 0.018 ms | 28% slower | 3 → 3 |

Composite index sizes in this fixture were 311,296 bytes for businesses, 2,973,696 bytes for catalog_items, and 1,187,840 bytes for offers (about 3.12 MiB combined). The high-cardinality cohorts show clear benefits; median/small cohorts are neutral or slower, with very small absolute time differences.

**Interpretation remains constrained by the source-alignment audit in section 9:** this benchmark selects narrow key/order projections and does not reproduce every column, embedded parent join, or mixed-direction public ordering in the real UI requests. It supports the owner/merchant equality-plus-order feed shape for high-volume cohorts, but does not prove the composites optimize public store or global-offers queries. The existing 20261213003021 index migration is already present in staging; this rerun adds/removes no indexes. Keep the current set pending a full-projection, exact-query benchmark.
- Raw artifact: nargis-feed-index-benchmark-postgres17 (ID 16664301382).
