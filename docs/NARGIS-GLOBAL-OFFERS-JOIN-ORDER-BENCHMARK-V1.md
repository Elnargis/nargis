# NARGIS global offers join-order comparison — PostgreSQL 17

**Starting checkpoint:** `13866cdaab7de28e241b998dc04a37c8fbe03122`  
**Branch:** `work/nargis-performance-optimization-v1`  
**PR:** [#14](https://github.com/abdelrahmanalaaegy/nargis/pull/14) — open, draft, unmerged  
**Benchmark run:** [GitHub Actions #49063893393](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49063893393) — success  
**Raw EXPLAIN artifact:** `nargis-global-offers-join-order-postgres17`, artifact ID `16655291073`, 30-day retention  
**Engine:** PostgreSQL 17.12

## Scope and safety

This is a benchmark-only change. The workflow provisions an ephemeral PostgreSQL 17 service container, imports the exact synthetic RLS fixture from `benchmark-nargis-authenticated-rls-v2.py`, creates 12,000 synthetic businesses, 500,000 catalog items, and 250,000 synthetic offers, and rolls the transaction back.

No Supabase project, production database, Cloudflare resource, application query, application RLS policy, migration, or application index was used or changed. No deployment and no merge to `main`.

## Query equivalence

The baseline is the current N03 global-offers query shape in `n03.js`:

- `offers.status = approved`
- `starts_at <= now` and `ends_at > now`
- embedded business must be `approved` and `paused = false`
- area and category filters (synthetic values 11 and 11)
- search across both `title` and `description`
- every search token must match either title or description (the `smartSearchV51` AND-of-OR-groups behavior); test input: `title 1`
- `ORDER BY created_at DESC, id ASC`
- `LIMIT 25`

The candidate uses a `MATERIALIZED` CTE to materialize the offers satisfying the offer-side predicates and search first, then joins to businesses and applies the same business predicates. It deliberately does **not** apply `LIMIT 25` inside the CTE, because doing so before business visibility filtering would change the result set.

For each role, the harness fetched both ordered result ID lists before measuring and required exact equality. All five contexts returned 25 rows and identical ordered IDs:
- anon
- authenticated public/non-owner
- authenticated owner of the requested business
- authenticated owner of another business
- admin

The policies and role-specific visibility fixture are reused from the corrected RLS v2 harness: authenticated direct correlated joins and owner/admin OR branches, RLS on `businesses`, `business_directory_sections`, and `app_sections`, and anon-only visibility view grant/use. This benchmark therefore retains the same RLS behavior as the preceding corrected audit.

## Warm-median results

Five EXPLAIN ANALYZE repetitions per strategy and principal; medians use repetitions 2–5. Shared buffers are inclusive totals from the root plan node, counted once.

| Principal | Current businesses-first | Offers-first candidate | Runtime regression | Current shared buffers | Candidate shared buffers | Buffer multiplier |
|---|---:|---:|---:|---:|---:|---:|
| anon | 25.179 ms | 521.185 ms | 20.7× | 23,104 | 485,458 | 21.0× |
| authenticated public/non-owner | 89.723 ms | 2,262.556 ms | 25.2× | 34,967 | 2,266,932 | 64.8× |
| authenticated requested owner | 93.743 ms | 2,410.678 ms | 25.7× | 39,348 | 2,393,804 | 60.8× |
| authenticated other owner | 92.541 ms | 2,287.352 ms | 24.7× | 35,054 | 2,267,531 | 64.7× |
| admin | 94.049 ms | 2,384.491 ms | 25.4× | 36,686 | 2,390,386 | 65.2× |

The candidate also wrote temporary blocks in the owner and admin contexts (3,084 and 3,147 respectively); the baseline wrote none. No shared-read blocks were reported in the representative warm plans; the large differences are shared buffer hits from repeated work.

## Plan evidence: actual rows, loops, and rows removed

The figures below are from representative final EXPLAIN samples; the raw artifact retains every sample and every node.

### Current businesses-first

- The businesses sequential scan examines 12,000 rows and removes about 11,800 by its business filters, leaving 164 public-visible candidates for anon and authenticated public/non-owner.
- The plan then probes `offers_business_idx` for each eligible business: about 164 loops for anon/public users (194 for admin in the representative plan), with roughly 10 returned offer rows per loop and about 11–12 removed by the remaining offer/search filters per loop.
- The correlated public visibility subplan on the parent business/directory-section chain executes about 2,965 times in the anon/public context; authenticated additionally evaluates nested RLS and owner/admin branches.
- The current plan's root buffer use remains about 23k for anon and 35k–39k for authenticated/admin.

### Offers-first candidate

- The offers discovery index scans 200,000 rows through the status/window/search filters in the anon/public fixture, returning 92,738 and removing 107,262 by filter.
- For authenticated owner/admin contexts, RLS owner/admin branches admit more rows into the materialized CTE before the outer business filters: about 130,973 rows for the requested owner and 133,661 for admin in the representative plans.
- The authenticated RLS chain is then evaluated for a very large number of offer candidates. The `business_directory_sections` index-only scan executes about 200,000 loops in public/non-owner and other-owner cases; the business primary-key lookup executes about 171,646 loops and a nested directory-section lookup about 139,063 loops.
- Even anon incurs about 92,738 parent-business primary-key lookups after materializing the offer set.
- The final sort still needs top-N heapsort; owner/admin plans also spill to temporary blocks.

This shows why simply scanning offers first is the wrong shape for this workload: the offer-side predicate is not selective enough to offset the loss of the highly selective business area/category restriction, and RLS on offers evaluates the correlated business visibility policy for a very large number of rows before the business join eliminates most of them.

## Decision

**Reject the offers-first candidate. Keep the existing businesses-first plan.** It returned exactly the same ordered 25 rows while using roughly 21×–65× fewer shared buffers and running roughly 21×–26× faster in this synthetic fixture.

No application query or policy change is proposed from this comparison. The next sensible investigation is not to reverse the join order; it is to investigate policy-safe reduction of repeated correlated RLS work while retaining the selective business-first access path. Any such helper/view or policy refactor requires a separate security review and adversarial tenant-isolation tests before implementation.

## Reproduction

Run: [#49063893393](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49063893393)  
Workflow: `.github/workflows/nargis-global-offers-join-order-benchmark.yml`  
Harness: `scripts/benchmark-nargis-global-offers-join-order-v1.py`  
Raw artifact: `nargis-global-offers-join-order-postgres17` (`16655291073`)


## 2026-12-13 final integration-branch rerun

The benchmark was rerun on the merged integration branch after correcting workflow checkout so the job tests the exact branch commit (not a hard-coded historical performance branch).

- Run: [#49085985072](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085985072)
- PostgreSQL: 17.12, ephemeral service container; transaction rollback confirmed.
- Fixture: 12,000 businesses, 500,000 catalog items, 250,000 offers; five warm repetitions per strategy and principal.
- The current businesses-first query and offers-first candidate returned the same ordered 25 IDs for all five principals.
- The query retained the same title/description search, active time window, area/category filters, ordering, and LIMIT 25.

| Principal | Businesses-first median | Offers-first median | Offers-first slowdown | Shared buffers: businesses-first → offers-first |
|---|---:|---:|---:|---:|
| anon | 44.362 ms | 787.302 ms | 17.8× | 23,104 → 485,458 |
| authenticated public non-owner | 178.150 ms | 3,412.552 ms | 19.2× | 34,967 → 2,266,932 |
| authenticated requested owner | 184.230 ms | 3,702.527 ms | 20.1× | 39,348 → 2,393,804 |
| authenticated other owner | 175.188 ms | 3,558.440 ms | 20.3× | 35,054 → 2,267,531 |
| admin | 179.929 ms | 3,607.193 ms | 20.1× | 36,686 → 2,390,386 |

The businesses-first plans used zero temporary blocks in these warm medians. The offers-first owner/admin plans spilled to temporary blocks (3,084 and 3,147 respectively).

**Final decision: keep businesses-first; reject offers-first.** The offers-first candidate is about 18×–20× slower while producing identical ordered results. This is a synthetic PostgreSQL 17 result, not a production latency guarantee. No app query, RLS policy, index, or database migration was changed by this benchmark.
- Raw artifact: nargis-global-offers-join-order-postgres17 (ID 16665084227).
