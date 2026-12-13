# Authenticated catalog/offers RLS plan audit — evidence and benchmark fidelity

**Branch:** work/nargis-performance-optimization-v1  
**Base checkpoint:** 35331c242c705186cdb4bab5f55d83644a11ef26  
**PR:** #14 — remains open and draft  
**Plan source:** PostgreSQL 17.12 run #49055048039, artifact nargis-full-query-rls-postgres17  
**Scope:** analysis only. No application SQL, query order, policy, migration, index, Supabase object, or deployment was changed.

## Executive finding

The previous benchmark is useful for understanding the anonymous public-visibility lookup and for spotting the shape of potentially expensive correlated checks. It is **not an exact authenticated-RLS benchmark**. The benchmark script applies the anon-only nargis_public_lookup.visible_business_ids view inside its authenticated catalog/offers public-policy branch. The real authenticated policies in migration 20261211150500_nargis_select_rls_role_split_fix_v1.sql use a direct correlated join to businesses, business_directory_sections, and app_sections. The later migration 20261211150728_nargis_public_business_lookup_v1.sql replaces only the TO anon policies and grants the visibility view to anon, not authenticated.

There are two further fidelity gaps:
1. The benchmark does not enable RLS or create the SELECT policy on business_directory_sections that is present in migration 20261211150000_nargis_consolidate_select_rls_v1.sql.
2. The authenticated global-offers benchmark query searches only title, while the actual shared queryParams('offers') path searches both title and description. The anon benchmark uses title OR description, so the two role timings are not an apples-to-apples comparison. The application requests LIMIT 25 for 24-row display pagination.
3. The benchmark resident-store query adds fixed area_id=11 and category_id=11 filters. The n03.js storePage path scopes by business_id and does not add those filters; the reference-ui.js resident store data path adds the current region but no category filter. Those benchmark predicates should not be treated as the exact store-page query signature.

Therefore the authenticated timings and plans below are diagnostic clues, not a faithful measurement of the production authenticated policy. Do not use them to justify a policy rewrite yet.

## What the captured plans show

The raw JSON artifact contains complete EXPLAIN ANALYZE plans. On the current-composite-index stage:

### Resident store catalog — authenticated public context

- Warm median: **7.3745 ms**, **2,798 buffers**.
- The child feed uses catalog_items_business_feed_idx and examines 26 rows for a 25-row page.
- The benchmark's authenticated policy branch expands nargis_visible_business_ids into a hashed subplan:
  - scans 12,000 synthetic businesses; 9,249 pass the public-visibility predicates;
  - scans and joins 10,286 directory-membership rows with app sections;
  - consumes about 430 shared-hit buffers in that subplan.
- The owner branch then performs a primary-key lookup on the parent business, plus nested business-visibility and membership checks. In this public/non-owner fixture, the parent owner predicate does not pass.
- The top-level resident query also joins the one requested parent business and applies area/category/publication filters.

**Interpretation:** the large visible-ID hash set is real in this benchmark plan, but it is caused by the benchmark using the anon visibility view in the authenticated policy. It cannot be attributed to the actual authenticated policy until rerun with the direct correlated JOIN from the migration. The query is already scoped to one business_id; an exact policy plan should establish whether that correlation allows a primary-key probe rather than a directory-wide set build.

### Global offers — anon context (the role shape that does match the anon view policy)

- Warm median: **37.1545 ms**, **164,153 buffers**.
- The outer parent-business scan reads 12,000 synthetic rows and retains 164 after status, pause, area/category, and public-visibility conditions.
- It probes offers by business_id for those 164 businesses.
- The visibility check is correlated to offer rows: **2,965 loops** through the parent-business primary key, directory-membership index, and app-sections lookup.
- That repeated visibility subplan accounts for approximately **20,755 shared-hit buffers** in the captured plan.
- The offer probes contribute approximately **22,038 shared-hit buffers**; a top-N sort is required for the final order.

**Interpretation:** this plan identifies two expensive shapes: (a) scanning/filtering the parent-business population for global discovery, and (b) rechecking public visibility for thousands of candidate offers. The current business-leading offers index does not solve the global discovery order/filter combination.

### Global offers — authenticated public context (provisional only)

- Captured median: **46.997 ms**, **164,887 buffers**.
- The plan has the same broad parent scan and offer probes, plus authenticated policy branches for admin and owner access.
- The view-based public branch again runs approximately 2,975 correlated visibility checks (about 20,805 buffers); the owner branch performs additional parent primary-key checks.
- This is not the real authenticated policy shape, for the reasons above, and the query text differs from the anon variant.

**Interpretation:** the ~9.8 ms difference from anon is not evidence of the true cost of authenticated RLS. The benchmark itself introduces a hashed view branch and the two query texts differ.

## Where the expansion comes from in the actual policy definitions

The authenticated policies currently combine three access paths with OR:

- public-visible item/offer branch;
- admin membership branch (admin_members for auth.uid());
- owner branch (businesses.id = child.business_id AND businesses.owner_id = auth.uid()).

The owner branch queries businesses, which itself has an authenticated SELECT policy with public-visible, owner, and admin branches. The public branch also joins businesses; reading that parent relation under authenticated role can invoke its own RLS policy. This creates nested policy evaluation, but its exact execution cost has not yet been measured faithfully.

For business_directory_sections, the migration also defines a SELECT policy that checks enabled app sections (or admin membership). The prior benchmark omitted RLS on this table, so it omits one layer of the actual policy graph.

## Recommended plan — proposal only, not implemented

### P0 — correct the isolated benchmark before deciding on policy changes

Create a new ephemeral PostgreSQL 17 harness revision that:

1. Reproduces the exact authenticated catalog/offers policies from 20261211150500, including direct parent-business JOIN predicates and owner/admin OR branches.
2. Enables RLS and applies the exact business_directory_sections SELECT policy from 20261211150000; include the same app-sections and admin-member semantics.
3. Keeps the nargis_public_lookup.visible_business_ids view only in the anon policies, matching 20261211150728; do not use it for authenticated until a separate candidate stage is explicitly being tested.
4. Runs the same resident store and global offers SQL for anon and authenticated users. The global offers search must use the same title/description predicate, and the same LIMIT 25, ordering, area/category, active-window, and offset behavior for both roles. Resident-store cases must mirror each real call path separately (business_id-only storePage versus business_id plus current region in resident data), without inventing a category filter.
5. Separately tests authenticated public/non-owner, authenticated owner of the requested business, authenticated owner of a different business, and admin. This distinguishes which OR branch is actually responsible.
6. Captures per-node actual rows/loops, rows removed by filter, buffers, planning/execution time, sort method, and subplan loops; compare plans after EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS, FORMAT JSON).
7. Uses transaction rollback and synthetic data only.

### P1 — candidates to test only after the corrected baseline

- **Scoped owner check:** compare the current owner EXISTS against a narrowly scoped parent lookup that uses the already-filtered business_id, while preserving the public, owner, and admin visibility semantics.
- **Shared public-visibility predicate:** test whether the anon visibility view can safely and efficiently serve as a public-only branch for authenticated users as well, with owner/admin branches kept separate. This requires explicit security review because the view owner bypasses RLS; the exposed result must remain IDs of publicly visible businesses only.
- **Avoid repeated directory membership work:** test a policy-safe helper or materialized/maintained visibility representation only if the exact plans show repeated membership scans remain dominant. Any SECURITY DEFINER option requires fixed search_path, narrow grants, and adversarial access tests.
- **Global discovery:** test a candidate query plan that starts from the selective offer filters/search and probes parent visibility, versus the current business-first join. Do not add an index based on the previous global candidate result alone.

### Acceptance criteria before implementation

- Identical results for anon/authenticated public users for public rows.
- Authenticated owners can still read their own non-public/pending rows as currently intended; users cannot read another owner's private rows.
- Admin visibility remains unchanged.
- RLS on businesses and business_directory_sections remains enforced as intended.
- No cross-tenant leakage under direct REST access, not just UI flows.
- Repeatable reduction in execution time and buffers across owner/public/admin fixtures, without regressions to anon.
- Only after these checks should a policy/query migration be proposed for review. No changes are approved by this audit.

## Current status

- PR #14 remains open and draft.
- The prior full-query benchmark passed on PostgreSQL 17.12 and rolled back its transaction, but its authenticated RLS coverage has the fidelity gaps documented above.
- The working tree changes for this audit are documentation only. No application policy, query, index, migration, Supabase project, or production resource was changed.


## Corrected authenticated RLS benchmark v2 — completed

The P0 harness correction has now been run successfully on ephemeral PostgreSQL 17.12. See [docs/NARGIS-AUTHENTICATED-RLS-BENCHMARK-V2.md](NARGIS-AUTHENTICATED-RLS-BENCHMARK-V2.md) for the full policy mapping, access matrix, root-buffer medians, per-node loop findings, and raw artifact reference.

Verified run: [GitHub Actions #49060980684](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49060980684). The final harness includes app_sections RLS from 20261211141301 as well as business_directory_sections RLS from 20261211150000, authenticated direct-join catalog/offers policies from 20261211150500, and anon-only visibility view grants/use from 20261211150728.

The corrected run contains 25 workload groups (5 query signatures × 5 principal contexts), 5 repetitions each, 15 access checks, and confirms transaction rollback. The public/non-owner, requested-business owner, other-business owner, and admin access checks passed their expected visibility boundaries. Root buffer totals are taken once from the top plan node; per-node loops and rows-removed remain available in the raw EXPLAIN JSON.

The strongest remaining hotspot is global offers: authenticated execution repeats the correlated business/directory-section/app-section visibility path about 2,965 times, while the parent businesses scan removes about 11.8k of 12k synthetic rows. Authenticated plans show additional nested RLS/owner/admin work and materially higher buffer use than anon. This is synthetic evidence only and does not justify an application policy/query/index change by itself.

No application policies, queries, indexes, migrations, Supabase resources, production resources, or deployments were changed. PR #14 remains open and draft; no merge to main.
