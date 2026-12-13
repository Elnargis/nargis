# NARGIS super-admin SECURITY DEFINER session-guard audit v1

> **Superseded by the comprehensive V2 audit:** [NARGIS-ADMIN-RPC-SESSION-MATRIX-V2.md](NARGIS-ADMIN-RPC-SESSION-MATRIX-V2.md). V1 remains the historical focused reproduction of the first two public-wrapper bypasses; V2 expands the inventory and tests 21 RPC paths plus the first-admin bootstrap across seven session/account states.

**Branch:** `work/nargis-performance-optimization-v1`  
**PR:** [#14](https://github.com/abdelrahmanalaaegy/nargis/pull/14) — merged into the temporary integration branch. This V1 script remains a historical pre-remediation reproduction; it is not the post-fix gate.  
**Verified source commit:** `203b4a5ff111886c69c7b19982e6fb2d6d896328`  
**PostgreSQL run:** [GitHub Actions #49068571278](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49068571278) — workflow success  
**Artifact:** `nargis-superadmin-session-guard-postgres17`, ID `16656583587`  
**Engine:** PostgreSQL 17.12

## Finding

The existing restrictive active-session policy correctly blocks direct table updates when the caller's `auth.sessions` row has been revoked. However, two tested API-facing public wrappers—`public.set_business_control_v1` and `public.set_admin_role_v1`—are `SECURITY INVOKER` functions that delegate to `SECURITY DEFINER` implementations. Both implementations check `auth.uid()` and `nargis_private.v5_is_super_admin()`, but neither calls `nargis_private.is_account_access_allowed(..., session_id)`.

The current `v5_is_super_admin()` predicate relies on the owner invitation, admin membership, verified Google identity, and account-control state. It does not validate the JWT session against `auth.sessions`. The administrative business-control trigger also relies on that same super-admin predicate.

The public wrapper is granted to `authenticated`; it forwards to the private SECURITY DEFINER implementation. Because the implementation executes with its definer's privileges, the table's restrictive RLS session policy does not protect its internal business UPDATE. In the isolated PostgreSQL test, the trigger accepted the business update because the stale JWT still satisfied `v5_is_super_admin()`. The same revoked-session JWT also successfully called `public.set_admin_role_v1` and inserted a new target into `public.admin_members`, proving the issue can reach admin-role grants—not just business pause controls.

## Evidence from the isolated PostgreSQL 17.12 run

| Check | Observed | Expected |
|---|---:|---:|
| Super-admin RPC with valid session | Accepted | Accepted |
| Direct business table UPDATE after session revocation | 0 rows | 0 rows |
| Same super-admin RPC after session revocation | **Accepted** | Rejected |
| `is_account_access_allowed(user, revoked_session)` | false | false |
| Business admin pause after revoked-session RPC | **true** | false |
| Public `set_admin_role_v1` after session revocation | **Accepted** | Rejected |
| Target user added to `admin_members` | **true** | false |

The detector reports `security_gap_found: true` by design because this V1 fixture intentionally reproduces the pre-remediation state. The candidate-branch rerun [#49085167530](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085167530) also reproduced that historical gap; it did not apply V1/V2. Do not interpret it as a current staging vulnerability. Post-fix verification is the V2 49-path session matrix [#49085092130](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085092130), which passed 441 session-state cases plus bootstrap/allowlist/catalog assertions. Transaction rollback completed. The test used only synthetic identities/businesses on an ephemeral PostgreSQL 17.12 service; Supabase and production were not used.

## Source paths reviewed

- `supabase/migrations/20261211123855_nargis_auth_ban_session_revocation_v1.sql`: defines `is_account_access_allowed` and adds restrictive session policies to RLS-enabled public tables.
- `supabase/v5/001_admin_access_candidate.sql`: defines `v5_is_super_admin()`; it does not validate the session ID.
- `supabase/migrations/20261211122436_nargis_superadmin_control_expiry_fix.sql`: current `v5_verified_google()` checks active account restrictions, but not `auth.sessions`.
- `supabase/migrations/20261211122340_nargis_superadmin_control_v1.sql`: defines `nargis_private.set_admin_role_v1` and its authenticated `public.set_admin_role_v1` wrapper; it checks the super-admin predicate but not the active session.
- `supabase/migrations/20261211122705_nargis_business_control_null_action_guard.sql` and `20261211123040_nargis_superadmin_audit_and_restore_fix.sql`: define/replace `nargis_private.set_business_control_v1`; the function checks the super-admin predicate but not the active session.
- `supabase/migrations/20261211123210_nargis_business_admin_fields_guard.sql`: the business admin-fields trigger delegates authorization to `v5_is_super_admin()`.

The migrations create both `public.set_business_control_v1(...)` and `public.set_admin_role_v1(...)` as SECURITY INVOKER wrappers and grant EXECUTE to `authenticated`; their private implementations are also granted to that role, and the private schema has authenticated usage. The harness calls both public wrappers—not only the private functions—so it reproduces the API-facing function shapes. The deployed PostgREST schema configuration was not inspected, but both wrappers live in the standard Supabase `public` API schema.

## Recommendation

Treat this as a security blocker before approving any broader RLS optimization or promoting the candidate policy. Do not change the application schema from this benchmark branch yet.

Next safe step: inventory every authenticated-executable `SECURITY DEFINER` admin RPC that uses `v5_is_super_admin()` or performs administrative writes, then add isolated regression coverage for valid, missing, mismatched, revoked, expired, and suspended sessions. A remediation proposal should explicitly validate `is_account_access_allowed(auth.uid(), nullif(auth.jwt()->>'session_id','')::uuid)` at the SECURITY DEFINER entry point(s), and test the trigger/RPC composition before any migration is proposed.

This report records confirmed revoked-session bypasses through two authenticated public RPC wrappers: one can pause a business and one can grant admin membership. Other functions in the inventory remain untested individually; do not infer their exploitability solely from the shared missing check.



## Initial authenticated admin-RPC inventory

A source-level pass over the super-admin/control migrations found additional authenticated-executable SECURITY DEFINER admin functions (or public SECURITY INVOKER wrappers that call them) without an explicit `is_account_access_allowed(auth.uid(), session_id)` check in the function body:

- Account/admin writes: `set_account_control_v2`, `set_account_deleted_v1`, `set_admin_role_v1`, `set_business_control_v1`, and `begin_account_auth_control_v1`.
- Sensitive admin reads: `admin_accounts_control_v1/v2`, `admin_businesses_control_v1`, and `admin_control_audit_v1`.
- V5 admin-access decision path: `v5_decide_admin`.

The list is an initial inventory from the reviewed migration definitions, not proof that every listed function is exploitable. The business-control and admin-role-grant paths are now reproduced through their public wrappers. Each remaining function needs a focused caller/session/privilege test before deciding the exact remediation scope.

## Reproduction

- Harness: `scripts/benchmark-nargis-superadmin-session-guard-v1.py`
- Workflow: `.github/workflows/nargis-superadmin-session-guard-audit.yml`
- Run: [#49068571278](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49068571278)
- Artifact: `nargis-superadmin-session-guard-postgres17` (`16656583587`)


**Workflow status:** `.github/workflows/nargis-superadmin-session-guard-audit.yml` is now manual-only (`workflow_dispatch`) and labelled as a historical baseline reproduction. The V2 matrix is the automated post-remediation gate.
