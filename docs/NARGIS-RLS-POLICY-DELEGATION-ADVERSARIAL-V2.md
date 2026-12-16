# NARGIS RLS delegation — adversarial PostgreSQL 17 validation v2

**Starting checkpoint:** `fd38833b171c05732976a8f5305b184173f23ac8`  
**Branch:** `work/nargis-performance-optimization-v1`  
**PR:** [#14](https://github.com/abdelrahmanalaaegy/nargis/pull/14) — open, draft, unmerged  
**Benchmark commit:** `427886211939265db9a132503009b3f0a49f062c`  
**Verified run:** [GitHub Actions #49066774303](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49066774303) — success  
**Raw artifact:** `nargis-rls-policy-delegation-adversarial-postgres17`, artifact ID `16655548928`, retained until 2027-01-12  
**Engine:** PostgreSQL 17.12

## Scope and safety

This is a synthetic, benchmark-only validation. The workflow created an ephemeral PostgreSQL 17 service, populated it with synthetic data, ran both policy shapes in a transaction, confirmed rollback, and destroyed the service.

No Supabase project, production database, Cloudflare resource, application query, application RLS policy, migration, or persistent database object was changed. No deployment and no merge to `main`.

The candidate policy was installed only in the benchmark transaction. It is not an application migration and has not been approved for deployment.

## Test fixture and principals

The corrected base fixture contains 12,000 businesses, 500,000 catalog items, and 250,000 offers. Eight additional adversarial businesses and 16 active synthetic offers were added:

- Two private businesses owned by owner 1, with no directory-section mapping.
- One private business owned by owner 2, with no directory-section mapping.
- One public business owned by a separate, untested user.
- Four directory-mapped businesses used to exercise paused, active admin-pause, expired admin-pause, and admin-deleted states.

The test principals were anon, authenticated public/non-owner, owner 1, owner 2, admin, authenticated with a missing JWT subject, and authenticated with a changed foreign JWT subject.

The separate public-business owner is deliberately not one of the tested principals, so the authenticated public/non-owner case is genuinely a non-owner.

## Compared policy shapes

- **Current:** the existing authenticated offers policy explicitly correlates the public branch to businesses, business-directory sections, and enabled app sections, retaining the existing owner and admin exceptions.
- **Candidate:** the public offers branch delegates business visibility to the existing `businesses` SELECT RLS policy through `EXISTS (SELECT 1 FROM businesses WHERE id = offers.business_id)`. The offers-section gate and the explicit owner/admin exceptions remain.

The candidate does not use SECURITY DEFINER, a bypass-RLS view, a service role, or a privileged function.

## Adversarial scenarios

Both policy shapes were tested under all seven scenarios and all seven principals:

1. Baseline visibility.
2. Directory app section disabled.
3. Offers app section disabled.
4. Business paused.
5. Admin-paused with a future expiry.
6. Admin-paused with an expired timestamp.
7. Admin-deleted timestamp set.

The missing-JWT and changed-foreign-JWT principals were exercised in every scenario. This confirms that neither a missing subject nor a subject switched to an unrelated user gains owner or admin visibility.

### Expected and observed access rules

- Public users and authenticated non-owners see only businesses that satisfy the public business policy and have an enabled directory section.
- Public offers additionally require the offers app section to be enabled.
- A business with `paused=true`, an active admin pause, or `admin_deleted_at IS NOT NULL` is hidden from public users.
- An admin pause whose `admin_paused_until` is in the past restores public visibility, matching the existing predicate.
- Owners continue to see their own businesses and offers through the explicit owner exception, including when the directory/offers section is disabled or the business is paused/deleted.
- Admin continues to see all fixture businesses and offers through the admin exception.
- Owner 1 sees both of their private businesses and neither owner 2's private business nor its offers. Owner 2 sees only their own private business and offers. Public users and unrelated JWT subjects see neither private tenant.

## Validation results

**Result: all adversarial checks passed.**

- PostgreSQL: **17.12**.
- **49** scenario/principal result contexts were compared between policy shapes.
- **49/49** ordered global-offers result sets matched exactly, including IDs and order.
- **784/784** tenant/business-and-offer visibility checks passed across both policy shapes.
- The dedicated multi-business owner invariant passed: owner 1 sees both private businesses; owner 2 and unrelated principals cannot see either.
- Missing and changed JWT subject cases passed.
- Transaction rollback: **true**.
- Supabase/production used: **no**.
- Application policy/query/migration changes: **none**.

## Performance recheck

Five EXPLAIN ANALYZE BUFFERS repetitions per policy/principal; warm medians use repetitions 2–5. This is a repeat on the expanded fixture, not a production latency claim.

| Principal | Current ms | Candidate ms | Runtime change | Current shared buffers | Candidate shared buffers | Buffer change |
|---|---:|---:|---:|---:|---:|---:|
| anon | 22.954 | 25.330 | 10.4% slower | 23,220 | 23,233 | +0.1% |
| authenticated public/non-owner | 82.306 | 73.857 | 10.3% faster | 35,123 | 23,235 | 33.8% fewer |
| authenticated owner 1 | 85.872 | 76.323 | 11.1% faster | 39,540 | 26,415 | 33.2% fewer |
| authenticated owner 2 | 84.312 | 75.686 | 10.2% faster | 35,228 | 23,317 | 33.8% fewer |
| admin | 87.923 | 83.201 | 5.4% faster | 36,866 | 27,105 | 26.5% fewer |

No temporary blocks were reported in these warm medians. The anon path remains a slight regression with effectively unchanged buffers. Authenticated contexts retain the benefit, but the admin runtime gain is smaller in this expanded fixture.

## Decision

**Do not change the application policy yet.** The candidate passed the tested SELECT visibility matrix and preserved the ordered global-offers result across all tested combinations. It also reduced authenticated shared-buffer work in this synthetic workload.

This is strong evidence for proceeding to a policy review, not proof that the candidate is safe for every production path. Before proposing a migration, the next review must inspect the complete live policy set, grants, views, triggers, and any dependent write paths. This benchmark covers SELECT visibility for businesses and offers; it does not certify UPDATE/DELETE behavior, all related tables, or every JWT/session integration edge case.

Recommendation: retain the current policy, preserve the candidate as a benchmark-only alternative, and submit a concrete migration for approval only after the broader policy/grant audit and additional write-path isolation tests.

## Reproduction

- Harness: `scripts/benchmark-nargis-rls-policy-delegation-v1.py`
- Workflow: `.github/workflows/nargis-rls-policy-delegation-benchmark.yml`
- Fixture source: `scripts/benchmark-nargis-authenticated-rls-v2.py`
- Run: [#49066774303](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49066774303)
- Raw artifact: `nargis-rls-policy-delegation-adversarial-postgres17` (`16655548928`)

The raw artifact retains all ordered IDs, per-principal visibility checks, EXPLAIN plan-node loops/rows-removed/buffer data, and warm-median summaries.


## 2026-12-13 final integration-branch rerun

- Run: [#49085985079](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085985079)
- PostgreSQL 17.12; 10 strategies; 49 result contexts; 784 adversarial tenant checks; transaction rollback confirmed.
- All ordered result IDs were identical and all 784 tenant checks matched expectations.

| Principal | Current direct correlated joins | Candidate delegate-to-businesses RLS | Change |
|---|---:|---:|---:|
| anon | 32.266 ms | 36.755 ms | 13.9% slower |
| authenticated public non-owner | 120.368 ms | 112.999 ms | 6.1% faster |
| authenticated owner 1 | 124.278 ms | 116.629 ms | 6.2% faster |
| authenticated owner 2 | 124.191 ms | 114.374 ms | 7.9% faster |
| authenticated admin | 127.417 ms | 112.257 ms | 11.9% faster |

Authenticated shared-buffer work fell from 35,123 to 23,235 for public non-owners, 39,540 to 26,415 for owner 1, 35,228 to 23,317 for owner 2, and 36,866 to 27,105 for admin. Anon buffers were effectively unchanged (23,220 → 23,233).

Raw artifact: nargis-rls-policy-delegation-adversarial-postgres17 (ID 16664691083).\n\n**Decision remains: benchmark-only; do not change the live policy.** The candidate is modestly faster for authenticated roles but slower for anon. The experiment covers SELECT visibility and ordered result equivalence in a synthetic fixture. It does not certify every live policy, write path, trigger, grant, or JWT/session edge. The separate write-path equivalence run [#49085985035](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085985035) passed 8/8 read contexts and 9/9 write outcomes, but that still does not replace a complete live dependency review.
