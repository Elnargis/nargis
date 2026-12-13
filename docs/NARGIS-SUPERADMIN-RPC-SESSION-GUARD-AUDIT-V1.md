# NARGIS super-admin SECURITY DEFINER session-guard audit v1

**Branch:** `work/nargis-performance-optimization-v1`  
**PR:** [#14](https://github.com/abdelrahmanalaaegy/nargis/pull/14) — open, draft, unmerged  
**Verified source commit:** `252bb0226eaf34d90bb6d2bc030fda4e1b928f94`  
**PostgreSQL run:** [GitHub Actions #49068040330](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49068040330) — workflow success  
**Artifact:** `nargis-superadmin-session-guard-postgres17`, ID `16657310570`  
**Engine:** PostgreSQL 17.12

## Finding

The existing restrictive active-session policy correctly blocks direct table updates when the caller's `auth.sessions` row has been revoked. However, the tested super-admin business-control path is a `SECURITY DEFINER` function that checks `auth.uid()` and `nargis_private.v5_is_super_admin()`, but does not call `nargis_private.is_account_access_allowed(..., session_id)`.

The current `v5_is_super_admin()` predicate relies on the owner invitation, admin membership, verified Google identity, and account-control state. It does not validate the JWT session against `auth.sessions`. The administrative business-control trigger also relies on that same super-admin predicate.

Because the function executes with its definer's privileges, the table's restrictive RLS session policy does not protect the function's internal business UPDATE. In the isolated PostgreSQL test, the trigger accepted the update because the stale JWT still satisfied `v5_is_super_admin()`.

## Evidence from the isolated PostgreSQL 17.12 run

| Check | Observed | Expected |
|---|---:|---:|
| Super-admin RPC with valid session | Accepted | Accepted |
| Direct business table UPDATE after session revocation | 0 rows | 0 rows |
| Same super-admin RPC after session revocation | **Accepted** | Rejected |
| `is_account_access_allowed(user, revoked_session)` | false | false |
| Business admin pause after revoked-session RPC | **true** | false |

The detector reports `security_gap_found: true`. Transaction rollback completed. The test used only synthetic identities/businesses on an ephemeral PostgreSQL 17.12 service; Supabase and production were not used.

## Source paths reviewed

- `supabase/migrations/20261211123855_nargis_auth_ban_session_revocation_v1.sql`: defines `is_account_access_allowed` and adds restrictive session policies to RLS-enabled public tables.
- `supabase/v5/001_admin_access_candidate.sql`: defines `v5_is_super_admin()`; it does not validate the session ID.
- `supabase/migrations/20261211122436_nargis_superadmin_control_expiry_fix.sql`: current `v5_verified_google()` checks active account restrictions, but not `auth.sessions`.
- `supabase/migrations/20261211122705_nargis_business_control_null_action_guard.sql` and `20261211123040_nargis_superadmin_audit_and_restore_fix.sql`: define/replace `nargis_private.set_business_control_v1`; the function checks the super-admin predicate but not the active session.
- `supabase/migrations/20261211123210_nargis_business_admin_fields_guard.sql`: the business admin-fields trigger delegates authorization to `v5_is_super_admin()`.

The function is granted to the `authenticated` database role, and the private schema has authenticated usage in the migration history. Whether the same path is reachable through the project's PostgREST API depends on the deployed exposed-schema configuration; that configuration was not available in this repository review. The SQL-role-level permission and the SECURITY DEFINER bypass are reproduced.

## Recommendation

Treat this as a security blocker before approving any broader RLS optimization or promoting the candidate policy. Do not change the application schema from this benchmark branch yet.

Next safe step: inventory every authenticated-executable `SECURITY DEFINER` admin RPC that uses `v5_is_super_admin()` or performs administrative writes, then add isolated regression coverage for valid, missing, mismatched, revoked, expired, and suspended sessions. A remediation proposal should explicitly validate `is_account_access_allowed(auth.uid(), nullif(auth.jwt()->>'session_id','')::uuid)` at the SECURITY DEFINER entry point(s), and test the trigger/RPC composition before any migration is proposed.

This report records a confirmed SQL-role-level session-check gap for the tested business-control function; it does not claim every admin RPC is exploitable or that the path is externally reachable over PostgREST without confirming exposed schemas.

## Reproduction

- Harness: `scripts/benchmark-nargis-superadmin-session-guard-v1.py`
- Workflow: `.github/workflows/nargis-superadmin-session-guard-audit.yml`
- Run: [#49068040330](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49068040330)
- Artifact: `nargis-superadmin-session-guard-postgres17` (`16657310570`)
