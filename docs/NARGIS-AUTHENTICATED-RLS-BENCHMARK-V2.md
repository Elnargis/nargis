# NARGIS authenticated RLS benchmark v2 — exact policy fixture

**Branch:** `work/nargis-performance-optimization-v1`  
**Base checkpoint:** `3d8979c774ae3955172e50dc9a6a7bb828a2a584`  
**PR:** [#14](https://github.com/abdelrahmanalaaegy/nargis/pull/14) — open, draft, unmerged  
**Verified run:** [GitHub Actions #49060980684](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49060980684) — success  
**Raw artifact:** `nargis-authenticated-rls-v2-postgres17` (artifact ID `16652978968`, 30-day retention)  
**Engine:** PostgreSQL 17.12  
**Scope:** benchmark harness and documentation only. No application policy, query, index, migration, Supabase project, production resource, or deployment was changed.

## What the corrected harness reproduces

The isolated fixture is synthetic and created inside one transaction:

- 12,000 businesses
- 500,000 catalog items
- 250,000 offers
- 5 principal contexts: anon, authenticated public/non-owner, authenticated owner of the requested business, authenticated owner of another business, and admin
- 5 query signatures × 5 repetitions × 5 principal contexts = 125 EXPLAIN ANALYZE plans (25 workload groups)
- 15 access-control checks; rollback verified

Policy shape is aligned to the repository migrations:

1. `20261211141301_nargis_section_public_policy_split_v1.sql`: `app_sections` RLS enabled; anon can read enabled sections; authenticated can read enabled sections or all sections as admin.
2. `20261211150000_nargis_consolidate_select_rls_v1.sql`: `business_directory_sections` RLS enabled with the SELECT semantics for enabled sections or admin membership.
3. `20261211150500_nargis_select_rls_role_split_fix_v1.sql`: authenticated catalog/offers policies use the direct correlated joins to businesses, business_directory_sections, and app_sections, plus the admin and owner OR branches.
4. `20261211150728_nargis_public_business_lookup_v1.sql`: `nargis_public_lookup.visible_business_ids` is granted to anon only and is used only by anon catalog/offers policies. It is not granted to authenticated.

The harness uses the same SQL text for anon and authenticated for each corresponding query path:

- Resident catalog: business_id only; and business_id plus current-region filter. No category filter is invented.
- Resident offers: business_id only; and business_id plus current-region filter. No category filter is invented.
- Global offers: same title OR description search, active window, area/category filters, ordering, and `LIMIT 25` for both roles.

The benchmark uses `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS, SUMMARY, FORMAT JSON)`. Buffer totals are taken from the plan root to avoid double-counting inclusive per-node buffer values. Per-node actual rows, loops, rows removed by filter/index recheck, and buffer details remain in the raw JSON.

## Access-control results

| Principal | Requested public business | Another owner's private business | Its own private business |
|---|---:|---:|---:|
| anon | visible (712 catalog rows) | hidden (0) | hidden (0) |
| authenticated public/non-owner | visible (712) | hidden (0) | hidden (0) |
| authenticated requested-business owner | visible (1,000) | visible (1,000; same owner owns both fixture businesses) | hidden (0) |
| authenticated other-business owner | visible (712) | hidden (0) | visible (11) |
| admin | visible (1,000) | visible (1,000) | visible (11) |

The requested-business owner and the second private fixture business are both owned by the same synthetic owner; this deliberately verifies that the owner branch covers all of that user's businesses. The other-owner context proves the opposite boundary: it can read its own private fixture business (11 rows), but not the first owner's private fixture business (0 rows). Admin can read all fixture businesses. The public/non-owner user has no owner fixture and cannot read either private business.

## Warm-median measurements

Milliseconds are synthetic PostgreSQL execution medians (samples 2–5); buffers are the root plan's shared hit + shared read blocks. These are comparative diagnostic measurements, not staging/production latency predictions.

| Query signature | anon ms / buffers | authenticated public/non-owner ms / buffers | authenticated requested owner ms / buffers | authenticated other owner ms / buffers | admin ms / buffers |
|---|---:|---:|---:|---:|---:|
| Resident catalog — business_id | 13.889 / 1,105 | 10.895 / 8,509 | 10.808 / 8,509 | 10.954 / 8,509 | 11.021 / 8,509 |
| Resident catalog — business_id + region | 13.581 / 1,105 | 10.748 / 8,509 | 10.712 / 8,509 | 10.785 / 8,509 | 10.846 / 8,509 |
| Resident offers — business_id | 6.108 / 455 | 5.832 / 4,607 | 5.954 / 4,607 | 5.890 / 4,607 | 5.918 / 4,607 |
| Resident offers — business_id + region | 6.210 / 455 | 5.752 / 4,607 | 5.807 / 4,607 | 5.796 / 4,607 | 5.789 / 4,607 |
| Global offers — title + description | 24.197 / 23,104 | 89.236 / 34,967 | 93.244 / 39,348 | 92.446 / 35,054 | 91.610 / 36,686 |

The resident timings vary with runner/cache conditions and should not be over-interpreted. Buffer counts and the plan shapes are more useful here. Authenticated resident catalog performs materially more policy work than anon (8,509 vs 1,105 root buffers); resident offers also has more policy work (4,607 vs 455), even though median runtime is close in this fixture.

## Plan findings

### Resident catalog

The public/non-owner authenticated plan evaluates the correlated visibility chain against the 712 candidate catalog rows. The nested parent-business checks and directory-section checks each run 712 times. The parent business primary-key probe and repeated directory-section index probes are visible in the JSON plan. The corresponding anon query uses the anon-only visibility view and has substantially fewer root buffers.

### Resident offers

The authenticated public path evaluates the nested business/directory-section visibility path 400 times for the 400 candidate offers in this fixture. Directory-section index probes and app-section checks repeat under RLS. The anon path has the same public business visibility semantics through the view but avoids the authenticated policy OR branches.

### Global offers

This is the clearest expansion hotspot:

- The outer business scan reads 12,000 synthetic businesses and removes about 11,800 rows by filter, leaving roughly 164 public-visible businesses for the public discovery path.
- The offers feed is then probed by business_id (about 164–194 loops depending on principal/branch) and filters inactive/status/search candidates before the top-N result.
- The anon public visibility subplan executes about 2,965 times; it performs business primary-key probes, directory-section index-only scans, and app-section checks. Its subplan accounts for about 20,755 shared-hit blocks in the plan.
- The authenticated public branch also repeats the correlated visibility path about 2,965 times, but reading the parent businesses and directory-section relations invokes their own RLS policies. The authenticated plans show nested business/directory-section/app-section checks and higher total root buffers (about 34,967 for public/non-owner).
- The requested-business owner plan adds an owner-branch subplan with about 616 additional parent checks in this fixture. The other-owner case has about 10 such checks. The admin plan evaluates the admin OR branch and shows about 3,686 loops through the top correlated authenticated policy node.

This confirms that the expensive expansion is not simply a directory-wide visible-ID hash in the authenticated catalog/offers policies. It is the nested, repeated evaluation of the public business visibility predicate while the parent business and directory-section relations themselves have RLS, combined with the authenticated owner/admin OR branches. The global discovery query also retains a broad parent-business scan before per-business offer probes.

## Proposed next investigation — not implemented

1. Keep application policies, query builders, and indexes unchanged.
2. For global offers, compare a semantics-preserving offers-first candidate against the current businesses-first plan in the same isolated fixture, keeping title/description, active-window, area/category, ordering, and LIMIT 25 identical.
3. For resident store, compare only business-scoped query plans with the two actual call signatures (business_id only; business_id + region). Do not add category predicates.
4. Explore any authenticated visibility helper/view only as a separate security-reviewed candidate; do not grant the anon view to authenticated or change the current grants without explicit security review.
5. Preserve access invariants: anon/public users see only public rows; owners see all their own rows; another tenant's private rows remain hidden; admin behavior remains unchanged.

## Safety and verification

- PostgreSQL 17.12 ran in an ephemeral GitHub Actions service container.
- All tables, roles, policies, views, and synthetic rows were created in the benchmark transaction and rolled back. The report records `rollback: true`.
- No Supabase URL/key or production connection was configured or used.
- No persistent database objects or application data were changed.
- No application policy, query, index, or migration was changed.
- PR #14 and follow-up integration PRs are merged only into the temporary integration branch; `main` and the Pages deployment branch remain unchanged.
- No deployment.


## 2026-12-13 final integration-branch rerun

- Run: [#49085985116](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085985116)
- PostgreSQL 17.12, ephemeral service container, 5 principal contexts, synthetic data, rollback verified.
- Query-path medians (warm):

| Principal | Catalog business-only | Catalog + region | Offers business-only | Offers + region | Global title/description offers |
|---|---:|---:|---:|---:|---:|
| anon | 3.291 ms | 3.228 ms | 8.460 ms | 8.323 ms | 38.326 ms |
| authenticated public non-owner | 5.326 ms | 5.328 ms | 8.247 ms | 8.136 ms | 154.104 ms |
| authenticated requested owner | 5.338 ms | 5.335 ms | 8.274 ms | 8.208 ms | 158.669 ms |
| authenticated other owner | 5.347 ms | 5.378 ms | 8.262 ms | 8.192 ms | 156.193 ms |
| admin | 5.265 ms | 5.345 ms | 8.195 ms | 8.177 ms | 159.025 ms |

RLS visibility checks matched the fixture's intended tenant boundaries: anon/public non-owner saw the requested public business but no private businesses; an owner saw their own requested and other owned private business but not another owner's business; another owner saw only public requested content plus their own business; admin saw all. All ordered query results and access expectations passed.

The separate exact-semantics join-order benchmark [#49085985072](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085985072) compared businesses-first and offers-first for title/description, active-window, area/category filters, ordering and LIMIT 25. Ordered IDs were identical across all five principals, while offers-first was 17.8×–20.3× slower. Keep businesses-first.

Raw artifact: nargis-authenticated-rls-v2-postgres17 (ID 16664720939).\n\nNo application RLS policy, query, or index was changed by these benchmark runs. The policy-delegation experiment remains benchmark-only; it is not an approved migration.
