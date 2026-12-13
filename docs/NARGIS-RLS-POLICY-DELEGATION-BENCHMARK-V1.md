# NARGIS authenticated offers RLS delegation benchmark — PostgreSQL 17

**Starting checkpoint:** `2fd41260599b91edff14751cb264ac10fb66a880`  
**Branch:** `work/nargis-performance-optimization-v1`  
**PR:** [#14](https://github.com/abdelrahmanalaaegy/nargis/pull/14) — open, draft, unmerged  
**Verified run:** [GitHub Actions #49064895213](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49064895213) — success  
**Raw artifact:** `nargis-rls-policy-delegation-postgres17`, artifact ID `16655199190`, 30-day retention  
**Engine:** PostgreSQL 17.12

## Scope and safety

This is a benchmark-only investigation. The workflow creates an ephemeral PostgreSQL 17 service and reuses the corrected synthetic RLS fixture: 12,000 businesses, 500,000 catalog items, and 250,000 offers. The transaction is rolled back and the service container is destroyed.

No Supabase project, production database, Cloudflare resource, application query, application RLS policy, migration, or application index was changed. No deployment and no merge to `main`.

The policy candidate exists only inside the benchmark transaction. It is not a proposed production migration and was not installed in any persistent environment.

## Compared policy shapes

### Current authenticated offers policy

The public branch directly correlates the offer row to `businesses`, `business_directory_sections`, and `app_sections`, while also checking the public business state. The authenticated policy separately retains owner and admin branches. RLS on the referenced relations is also active.

### Candidate: delegate public business eligibility to businesses RLS

The candidate replaces the repeated explicit public-visibility join chain in the offers policy with:

- the same approved offer status and active-window predicates;
- the same enabled `offers` app-section gate;
- `EXISTS (SELECT 1 FROM businesses WHERE businesses.id = offers.business_id)`, relying on the existing `businesses` SELECT RLS policy to enforce public visibility or owner/admin access;
- a separate owner branch that checks the matching business owner;
- the same admin-membership exception.

This is **not** a SECURITY DEFINER helper, bypass-RLS view, or service-role path. It delegates to the existing businesses RLS boundary. The benchmark drops and recreates only the synthetic `offers_authenticated_read` policy after resetting the SQL role to the fixture owner.

## Query equivalence and tenant isolation

The exact global-offers query remained unchanged: approved offers, active time window, approved/non-paused business, area/category filters, title and description search with AND-of-OR token semantics, `created_at DESC, id ASC`, and `LIMIT 25`.

All five principals returned 25 rows with identical ordered IDs under both policy shapes:

- anon
- authenticated public/non-owner
- authenticated owner of the requested business
- authenticated owner of another business
- admin

The adversarial tenant checks covered two private synthetic businesses and their offers. Both policy shapes produced the same access matrix:

| Principal | Owner 1 private business | Owner 2 private business |
|---|---:|---:|
| anon | 0 business / 0 offers | 0 business / 0 offers |
| authenticated public/non-owner | 0 / 0 | 0 / 0 |
| authenticated owner 1 | 1 / 500 | 0 / 0 |
| authenticated owner 2 | 0 / 0 | 1 / 5 |
| admin | 1 / 500 | 1 / 5 |

The benchmark fails if either the business visibility or the corresponding offer visibility crosses the tenant boundary. All checks passed for both policy shapes.

## Warm-median performance

Five EXPLAIN ANALYZE BUFFERS repetitions per policy/principal; medians use repetitions 2–5. Shared buffers are root-plan inclusive totals.

| Principal | Current ms | Candidate ms | Runtime change | Current buffers | Candidate buffers | Buffer change |
|---|---:|---:|---:|---:|---:|---:|
| anon | 26.047 | 27.943 | +7.3% slower | 23,104 | 23,104 | unchanged |
| authenticated public/non-owner | 94.539 | 84.264 | 10.9% faster | 34,967 | 23,106 | 33.9% fewer |
| authenticated requested owner | 99.039 | 87.436 | 11.7% faster | 39,348 | 26,254 | 33.3% fewer |
| authenticated other owner | 96.384 | 87.035 | 9.7% faster | 35,054 | 23,172 | 33.9% fewer |
| admin | 100.103 | 88.207 | 11.9% faster | 36,686 | 26,928 | 26.6% fewer |

No temporary blocks were reported in either strategy.

The anon plan is unchanged in shared-buffer use and is slightly slower in this run. The benefit is specific to the authenticated/admin synthetic contexts; the benchmark does not support claiming a universal improvement.

## Interpretation

The candidate reduces authenticated/admin buffer work by about 27–34% and improves the synthetic warm median by about 10–12%, while preserving ordered global-offers results and the tested tenant visibility matrix.

This supports the hypothesis that repeating the explicit businesses/directory-sections/app-sections chain in the offers policy adds work beyond relying on the businesses table's own RLS boundary. It does **not** prove the same percentage improvement in Supabase, under concurrent production traffic, or for other query paths.

The candidate still performs correlated checks and the EXPLAIN plans retain nested RLS work. This is a measured reduction, not elimination of repeated RLS evaluation.

## Recommendation — review only, no application change

Keep the current application policy unchanged for now. The candidate is worth a separate policy/security review because the synthetic results are directionally positive and all tested tenant-isolation invariants passed.

Before any production proposal, review the complete live policy set, grants, views, triggers, and all code paths that depend on owners/admins seeing private offers. Then expand adversarial tests to cover disabled directory/offers sections, paused/deleted/admin-paused businesses, null/changed JWT claims, multiple businesses per owner, and all relevant SELECT/UPDATE/DELETE paths. Only after that review should a concrete migration be presented for approval.

## Reproduction

- Workflow: `.github/workflows/nargis-rls-policy-delegation-benchmark.yml`
- Harness: `scripts/benchmark-nargis-rls-policy-delegation-v1.py`
- Fixture: `scripts/benchmark-nargis-authenticated-rls-v2.py`
- Run: [#49064895213](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49064895213)
- Raw EXPLAIN JSON: artifact `nargis-rls-policy-delegation-postgres17` (`16655199190`)

The artifact retains all EXPLAIN JSON plans, actual rows, loops, rows removed, buffer counts, ordered IDs, and per-principal tenant checks.
