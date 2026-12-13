# NARGIS full-query PostgreSQL 17 benchmark with role-specific RLS

**Branch:** work/nargis-performance-optimization-v1  
**PR:** [#14](https://github.com/abdelrahmanalaaegy/nargis/pull/14) (open, draft; not merged)  
**Verified run:** [GitHub Actions #49055048039](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49055048039)  
**Artifact:** nargis-full-query-rls-postgres17 (30-day retention; raw JSON EXPLAIN plans)  
**Run head:** af79e1587955877e4395e86f596d4875191dd5de

## Scope and safety

- PostgreSQL **17.12**, in an ephemeral GitHub Actions service container.
- Synthetic fixture: 12,000 businesses, 500,000 catalog items, 250,000 offers.
- 11 workload variants (9 logical query paths, with two owner child-feed repetitions), 3 index stages, 5 samples per workload/stage: **165 EXPLAIN ANALYZE plans**.
- Full selected projections and the actual parent-business join shape were used for resident store and global offer paths.
- RLS was enabled and the current anon/authenticated SELECT-policy logic from migrations 20261211150500_nargis_select_rls_role_split_fix_v1.sql and 20261211150728_nargis_public_business_lookup_v1.sql was mirrored in the ephemeral schema. Tests ran as anon, authenticated public/non-owner, and authenticated owner contexts. auth.uid() was represented by a transaction-local JWT-sub setting.
- The public-business visibility lookup was represented by a security-barrier view over synthetic businesses, directory-section memberships, and app sections.
- Every table, role, view, policy, and index was created inside one transaction. The run verified ROLLBACK = true.
- **No Supabase URL/key, Supabase project, production database, Cloudflare, or application runtime was used or changed.**

This is a controlled synthetic PostgreSQL benchmark with the current policy logic and query shapes. It is not a staging/production latency test, and absolute milliseconds must not be treated as production predictions.

## Query and index stages

The workload covers:

1. Business owner home feed: complete business projection, owner_id, created_at DESC, id DESC, LIMIT 25.
2. Merchant catalog and offer feeds: complete projections, business_id, created_at DESC, id DESC, LIMIT 25, under authenticated owner RLS.
3. Resident store catalog and offer feeds: complete child projections plus embedded business fields, parent join, approved/available or active-window filters, parent visibility, area/category filters, created_at DESC, id ASC, LIMIT 25; tested as anon and authenticated public user.
4. Global offers discovery: complete offer projection plus embedded business fields, active-window and approved-parent filters, area/category filters, title/description search, created_at DESC, id ASC, LIMIT 24; tested as anon and authenticated public user.

Compared stages:

- **single_column_baseline:** original business/catalog/offer single-column and discovery indexes.
- **current_composite_indexes:** baseline plus the three existing NARGIS composites:
  - businesses(owner_id, created_at DESC, id DESC)
  - catalog_items(business_id, created_at DESC, id DESC)
  - offers(business_id, created_at DESC, id DESC)
- **candidate_public_order_indexes:** current stage plus test-only alternatives:
  - catalog_items(business_id, created_at DESC, id ASC)
  - offers(business_id, created_at DESC, id ASC)
  - offers(status, created_at DESC, id ASC)

Candidate indexes existed only in the ephemeral transaction. None was added to an application migration.

## Warm median results

Execution time is the median of repetitions 2–5 (milliseconds). Buffer counts are shared hit + read blocks.

| Query / role context | Single-column baseline | Current composites | Change vs baseline |
|---|---:|---:|---:|
| Business owner home / authenticated owner | 5.998 ms / 757 blocks | 3.703 ms / 315 blocks | 38.3% faster |
| Merchant catalog / authenticated owner | 13.380 ms / 3,355 blocks | 12.832 ms / 2,749 blocks | 4.1% faster |
| Merchant offers / authenticated owner | 12.875 ms / 3,320 blocks | 0.168 ms / 929 blocks | 98.7% faster |
| Resident store catalog / anon | 2.705 ms / 37,892 blocks | 0.174 ms / 1,441 blocks | 93.6% faster |
| Resident store catalog / authenticated public | 8.030 ms / 2,891 blocks | 7.375 ms / 2,798 blocks | 8.2% faster |
| Resident store offers / anon | 7.764 ms / 2,843 blocks | 0.197 ms / 1,442 blocks | 97.5% faster |
| Resident store offers / authenticated public | 12.817 ms / 3,926 blocks | 0.216 ms / 1,442 blocks | 98.3% faster |
| Global offers / anon | 34.298 ms / 164,153 blocks | 37.155 ms / 164,153 blocks | 8.3% slower |
| Global offers / authenticated public | 46.102 ms / 164,887 blocks | 46.997 ms / 164,887 blocks | 1.9% slower |

The large gains on merchant offers and resident store feeds came from ordered business-leading composites allowing PostgreSQL to stop near the requested page size and avoid a full top-N sort / broad child-row scan. Business owner home also improved with fewer buffers. Merchant catalog owner improved only modestly; its authenticated RLS policy expansion remains a material part of the plan.

## Candidate index results

| Candidate | Anon result vs current | Authenticated public result vs current | Decision |
|---|---:|---:|---|
| Catalog (business_id, created_at DESC, id ASC) | 7.369 ms vs 0.174 ms (~42× slower) | 7.392 ms vs 7.375 ms (no gain) | Reject |
| Offers (business_id, created_at DESC, id ASC) | 0.174 ms vs 0.197 ms (11.7% faster) | 0.197 ms vs 0.216 ms (8.8% faster) | Do not add yet |
| Global offers (status, created_at DESC, id ASC) | Not selected by planner; 34.410 ms vs 37.155 ms | Not selected; 46.973 ms vs 46.997 ms | No demonstrated benefit |

The public catalog candidate avoided incremental sort but changed the anon plan: it built/checked the visible-business set across the full synthetic directory before returning the page. The existing DESC/DESC composite instead scanned a short business-specific range, checked the visibility condition for those candidates, and used a small incremental sort for the ASC tie-break. The candidate therefore regressed sharply for anon.

The offers ASC candidate removed incremental sort and reduced buffers from 1,442 to 1,202, but saved only about 0.02 ms on these runs. It adds another approximately **14.06 MiB** index alongside the existing offers composite of similar size. That trade-off is not justified by this synthetic result alone.

The global candidate index was not selected. The global offers plan remains dominated by broad parent-business visibility/join work and the active-window/search filters; the existing business-leading offers index is used for per-business probes. Adding a global order index did not change that plan.

## Index sizes in the synthetic fixture

- businesses_owner_feed_idx: **0.69 MiB**
- catalog_items_business_feed_idx: **28.10 MiB**
- offers_business_feed_idx: **14.06 MiB**
- Catalog public-order candidate: **28.10 MiB** additional
- Offers public-order candidate: **14.06 MiB** additional
- Global offers-order candidate: **13.87 MiB** additional

These sizes reflect the synthetic data volume and are not production size estimates.

## Decision

1. **Keep all three current composite indexes.** The business owner, merchant offers, and resident store workloads show useful reductions in sort/scan work.
2. **Do not add the catalog ASC candidate.** It regresses anon store reads sharply and does not materially help authenticated public reads.
3. **Do not add the offers ASC candidate yet.** The absolute improvement is small relative to an additional ~14 MiB index and its write/storage cost.
4. **Do not add the global offers candidate.** PostgreSQL did not use it; the dominant cost is not solved by this ordering key.
5. **Do not drop any existing single-column indexes.** This benchmark did not establish that FK-supporting or discovery indexes are redundant across other query paths.
6. The next evidence-led investigation should focus on the global offers and authenticated catalog RLS plan shapes: reduce repeated public-visibility evaluation and avoid expanding the whole visible/owned business set when a request is already scoped to one business. Any policy/query rewrite must be proposed separately and reviewed before implementation.

No application query order, migration, index definition, Supabase object, production resource, or deployment was changed by this benchmark.
