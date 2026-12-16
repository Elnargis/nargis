# NARGIS RLS delegation — isolated read/write-path equivalence v1

**Branch:** `work/nargis-performance-optimization-v1`  
**PR:** [#14](https://github.com/abdelrahmanalaaegy/nargis/pull/14) — open, draft, unmerged  
**Commit containing final harness:** `5cefe4c69fcb50d24381230a3a8c3aba9a008b53`  
**Verified run:** [GitHub Actions #49067655248](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49067655248) — success  
**Raw artifact:** `nargis-rls-write-path-equivalence-postgres17`, artifact ID `16656259472`  
**Engine:** PostgreSQL 17.12

## Purpose

The previous adversarial benchmark validated SELECT visibility for businesses and offers. This follow-up checks whether delegating the authenticated offers public-visibility branch to the existing businesses SELECT RLS changes the relevant offers INSERT/UPDATE behavior, column-grant boundaries, or active-session enforcement.

This is a focused isolated validation of the businesses/offers path, not a certification of every NARGIS table, RPC, trigger, or SECURITY DEFINER function.

## Reproduced security shape

The ephemeral fixture models:

- Current authenticated businesses SELECT policy: public visibility OR owner OR admin.
- Current authenticated offers SELECT policy: public offer predicate OR owner OR admin.
- Candidate offers SELECT policy: same public offer status/time/section gates, with public business eligibility delegated to `EXISTS (SELECT 1 FROM businesses ...)`; explicit owner/admin exceptions retained.
- Offers owner INSERT policy: pending-only, and the parent business must be approved and owned by the caller.
- Offers owner UPDATE policy: existing row must not be suspended and parent business must be approved and owned by caller; resulting row must be pending and remain attached to the caller's approved business.
- Offers admin UPDATE policy.
- Column-level offers grants matching the migration: INSERT excludes id/status (database defaults supply them); UPDATE excludes business_id.
- Restrictive authenticated active-session policy, with valid session, missing session, foreign-subject/session mismatch, and suspended-account cases.

The test intentionally uses a public business owned by a user outside the tested principal set, so the public/non-owner principal is not accidentally the business owner.

## Results

**All tests passed on PostgreSQL 17.12.**

- 8 principal contexts compared across current and candidate policies.
- Ordered visible offer IDs were identical for all 8 contexts.
- 9 write-path cases compared; every current/candidate outcome matched.
- Transaction rollback: true.
- Supabase or production used: no.
- Application policy/query/migration changed: no.

### Read visibility

| Principal | Current visible offers | Candidate visible offers |
|---|---:|---:|
| anon | 1 | 1 |
| authenticated public non-owner | 1 | 1 |
| owner 1 | 4 | 4 |
| owner 2 | 2 | 2 |
| admin | 5 | 5 |
| authenticated with missing session | 0 | 0 |
| foreign subject with another user's session | 0 | 0 |
| suspended account | 0 | 0 |

The actual ordered IDs, not only counts, matched exactly.

### Write-path checks

| Case | Observed result under both policy shapes |
|---|---|
| Owner inserts pending offer for own approved business | Allowed |
| Owner inserts offer for another owner's business | Rejected by RLS |
| Owner changes own offer to pending | Allowed |
| Owner updates another tenant's offer | 0 rows affected; no cross-tenant write |
| Owner changes own offer to approved | Rejected by RLS WITH CHECK |
| Owner reassigns offer business_id | Rejected by column-level grant |
| Admin updates another tenant's offer | Allowed |
| Authenticated user with missing session attempts update | 0 rows affected |
| Direct DELETE from offers | Rejected; no DELETE grant |

The zero-row cases are fail-closed outcomes: no protected row was changed. They are distinct from a SQL error but preserve the same effective access boundary.

## Interpretation and limits

This phase adds evidence that the SELECT delegation candidate does not alter the tested offers write paths, column privileges, or active-session guard. It also confirms the intended owner/admin behavior for the tested synthetic rows.

It does **not** test every business UPDATE/INSERT trigger, the administrative business-control guard, every RPC, every table's grants, or every view/function dependency. Those remain part of the broader review before any application migration can be proposed.

## Recommendation

Keep the candidate benchmark-only for now. It has now passed:
1. The expanded SELECT adversarial matrix (49/49 ordered global-offers contexts; 784/784 business/offers visibility checks).
2. This focused read/write-path comparison (8/8 read contexts and 9/9 write outcomes identical).

Do not merge or deploy the candidate. The remaining work is to finish the broader dependency review—especially business administrative-control triggers and related SECURITY DEFINER/RPC boundaries—and then decide whether a migration is justified. No policy change is authorized by these benchmark results.

## Reproduction

- Harness: `scripts/benchmark-nargis-rls-write-path-v1.py`
- Workflow: `.github/workflows/nargis-rls-write-path-equivalence.yml`
- Run: [#49067655248](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49067655248)
- Artifact: `nargis-rls-write-path-equivalence-postgres17` (`16656259472`)


## 2026-12-13 final integration-branch rerun

- Run: [#49085985035](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085985035)
- PostgreSQL 17.12, ephemeral fixture.
- Read equivalence: **8/8 contexts identical**.
- Write equivalence: **9/9 outcomes identical**.
- Transaction rollback: **true**; Supabase and production were not used.
- Raw artifact: nargis-rls-write-path-equivalence-postgres17 (ID 16664141800).

This confirms the tested candidate policy does not change selected read rows or tested write outcomes in this fixture. It does not certify every business trigger, every table grant, all RPCs, or every live JWT/session integration path. Keep the policy candidate benchmark-only; no application policy change is approved by this result.
