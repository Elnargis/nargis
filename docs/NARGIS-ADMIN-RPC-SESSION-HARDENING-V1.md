# NARGIS authenticated SECURITY DEFINER session hardening V1

## Status

Implemented on `work/nargis-performance-optimization-v1`. The migration is committed to the branch but has **not** been applied to Supabase, staging, or production. The only database application of the migration was inside an ephemeral PostgreSQL 17.12 CI service and was rolled back.

Migration:
`supabase/migrations/20261213075449_nargis_authenticated_definer_session_guard_v1.sql`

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

The initial 21-path/198-case verification is historical and superseded by the complete 49-path matrix.

Latest release-candidate run: [#49085985103](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085985103), PostgreSQL 17.12.

- 49 authenticated RPC paths × 9 session/account states = **441 matrix checks**.
- First-admin bootstrap: **9 checks**.
- Anonymous/public-read allowlist: **6 checks**.
- Authenticated safe-read allowlist: **1 check**.
- Catalog privilege and SECURITY INVOKER assertions: **7 checks**.
- Invalid-session acceptances: **0**.
- Unauthorized side effects: **0**.
- Unexpected valid-session rejections: **0**.
- Anonymous allowlist, safe-read allowlist, and catalog assertion failures: **0**.
- Ephemeral PostgreSQL migration transaction rollback: **confirmed**.

The exact V1/V2 migrations were also applied to the dedicated staging Supabase project. The migration ledger records versions 20261213075449 and 20261213075457, and repository filenames have been aligned to those versions. Staging catalog verification found 49 authenticated-executable PL/pgSQL SECURITY DEFINER functions: 47 guarded and only the two intended anonymous telemetry exceptions unguarded. Six representative guarded RPCs rejected a synthetic authenticated JWT with no session_id; four anonymous public-read endpoints remained callable.

Raw matrix artifact: `nargis-admin-rpc-session-matrix-postgres17` (ID `16664078510`).

## Scope limitations and deployment gate

This remains an isolated authorization reproduction using synthetic identities and PostgreSQL 17.12. It does not prove gateway behavior for banned/revoked JWTs before PostgREST reaches PostgreSQL. The staging catalog and six negative smoke tests supplement the isolated matrix but do not replace a full authenticated end-to-end test with a real user session.

The migration has been applied to the dedicated staging Supabase project only. No production Supabase project or production migration was changed.

Cloudflare Pages projects `elnargis`, `nargis-business`, and `nargis-admin` still use `work/nargis-performance-repair-v1` as their production branch, and their Production environment variables point to the staging Supabase project. Preview deployments are disabled. Merging the release candidate into that branch would publish the applications publicly while connecting them to staging. Therefore no deployment-branch merge or Pages deployment has been performed; explicit confirmation or production-backend configuration is required first.
