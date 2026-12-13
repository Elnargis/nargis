# NARGIS authenticated SECURITY DEFINER session hardening V1

## Status

Implemented on `work/nargis-performance-optimization-v1`. The migration is committed to the branch but has **not** been applied to Supabase, staging, or production. The only database application of the migration was inside an ephemeral PostgreSQL 17.12 CI service and was rolled back.

Migration:
`supabase/migrations/20261213070000_nargis_authenticated_definer_session_guard_v1.sql`

## Remediation

- Added `nargis_private.require_active_session()`, which fails closed unless the JWT has a syntactically valid `session_id` and `nargis_private.is_account_access_allowed(auth.uid(), session_id)` confirms that the session exists, belongs to the current user, has not expired, and the account is not banned, suspended, deleted, or awaiting auth synchronization.
- Retained a service-role exception for trusted server-side auth synchronization jobs that do not carry an end-user JWT.
- Updated `nargis_private.v5_is_super_admin()` so its role/identity predicate also requires an active session.
- Injected the guard at the start of the audited PL/pgSQL SECURITY DEFINER implementations (not merely their public SECURITY INVOKER wrappers). The migration scopes this one-time patch to the audited RPC names and excludes trigger functions and unrelated SECURITY DEFINER helpers.
- The migration aborts if it cannot inject the guard into any targeted implementation or if a targeted authenticated SECURITY DEFINER function remains unguarded.
- No table schema, RLS policy, application query, business rule, RPC argument, or return type was changed.

## Covered RPC implementation names

`set_business_control_v1`, `set_admin_role_v1`, `set_account_control_v2`, `set_account_deleted_v1`, `set_account_control`, `begin_account_auth_control_v1`, `v5_decide_admin`, `set_business_pause`, `submit_verification`, `admin_accounts`, `account_control_history`, `admin_accounts_control_v1`, `admin_accounts_control_v2`, `admin_businesses_control_v1`, `admin_control_audit_v1`, `v5_admin_access_list`, `notice_permissions_read_v2`, `notice_permission_set_v2`, `broadcast_v2`, `claim_trial_v2`, and `claim_first_admin`.

The matrix invokes the public RPC wrappers where present and the private-schema functions directly where no public wrapper was found. For private-schema functions, external PostgREST reachability remains dependent on deployed exposed-schema configuration and is not asserted here.

## Verification

GitHub Actions run [#49079474604](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49079474604) completed successfully on PostgreSQL 17.12.

- 21 RPC paths × 9 session/account states = 189 matrix checks.
- First-admin bootstrap tested separately across all 9 states = 9 checks.
- 198 total checks.
- Invalid-session acceptances: **0**.
- Confirmed unauthorized side effects: **0**.
- Unexpected valid-session rejections: **0**.
- Migration application in ephemeral PostgreSQL: **passed**.
- Transaction rollback: **confirmed**.
- No Supabase or production connection was used.

The nine states are valid active session, revoked session, expired session, missing session claim, mismatched session, auth-banned account, suspended account, deleted account, and auth-sync-pending account.

Raw matrix artifact: `nargis-admin-rpc-session-matrix-postgres17` (ID `16660954867`, 30-day retention).

The first CI attempt caught a syntax problem in the initial migration draft. The migration was rebuilt cleanly and the final run above passed. The successful run tested the corrected migration source.

## Scope limitations and deployment gate

This is an isolated authorization reproduction using synthetic identities and the existing source-based RPC fixture. It is not a full replay of every Supabase migration and does not prove gateway behavior for banned/revoked JWTs before PostgREST reaches PostgreSQL.

The migration remains pending application to the NARGIS staging Supabase project. Do not publish the Pages application until the migration is applied to the intended backend and the deployed RPC behavior is verified. The Cloudflare Pages projects currently use `work/nargis-performance-repair-v1` as their production branch, while this work is on `work/nargis-performance-optimization-v1`; preview deployments are disabled. No Cloudflare project settings or deployments were changed by this task.
