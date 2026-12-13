# NARGIS Admin RPC Active-Session Security Audit — V2

**Current candidate branch:** `integration/nargis-final-release-candidate-v1`  
**Integration PRs:** #14, #15, #16, and #17 merged into the temporary integration branch only; `main` and the deployment branch remain unchanged.  
**Current PostgreSQL run:** [GitHub Actions #49085092130](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085092130) — success  
**Current artifact:** `nargis-admin-rpc-session-matrix-postgres17`, ID `16663354797`  
**Engine:** PostgreSQL 17.12

## Historical initial finding (pre-remediation, 21-path / 7-state matrix)

The isolated database-role harness executed 21 authenticated admin/business RPC paths across seven account/session states (147 checks), plus all seven states against the first-admin bootstrap function (7 more checks): 154 total attempts.

- All 21 paths accepted a valid session; no valid-session regressions.
- Revoked, expired, missing, mismatched, and auth-banned session states each produced a successful operation or sensitive read on all 21 matrix paths. The first-admin bootstrap also succeeded in each of those states.
- A suspended admin account was still able to use eight of the 21 matrix paths, and the first-admin bootstrap still succeeded.
- Total confirmed non-valid-session outcomes: 119.
- Transaction rollback: true.
- Synthetic PostgreSQL only; no Supabase or production connection.

This is a confirmed database authorization gap: the relevant SECURITY DEFINER functions rely on identity/role/ownership predicates but do not consistently verify the current JWT session against auth.sessions. RLS on the underlying tables does not protect statements executed inside SECURITY DEFINER functions.

## Test matrix

Session/account states:

1. Valid active session.
2. Revoked session: the session row was deleted while the JWT session_id remained.
3. Expired session: auth.sessions.not_after was in the past.
4. Missing session claim: JWT had no session_id.
5. Mismatched session: session_id referenced a row owned by another user.
6. Auth-banned account: auth.users.banned_until was in the future.
7. Suspended account: active account_controls suspension.

The 21 tested RPC paths:

| Area | RPC path |
|---|---|
| Business admin writes | set_business_control_v1 |
| Admin membership | set_admin_role_v1 |
| Account suspension | set_account_control_v2 |
| Account archive/restore | set_account_deleted_v1 |
| Legacy account control | set_account_control |
| Auth ban/sync control | begin_account_auth_control_v1 |
| V5 admin decisions | v5_decide_admin |
| Business owner controls | set_business_pause |
| Business verification | nargis_private.submit_verification (private-schema function; no public wrapper found) |
| Legacy account read | admin_accounts |
| Account control history | account_control_history |
| Account control reads | admin_accounts_control_v1 and admin_accounts_control_v2 |
| Business admin read | admin_businesses_control_v1 |
| Admin audit read | admin_control_audit_v1 |
| V5 admin queue read | v5_admin_access_list |
| Notification permissions | notice_permissions_read_v2 |
| Notification permission grant/revoke | notice_permission_set_v2 (tested true and false) |
| Admin broadcast | smart_broadcast_v2 (preview mode only) |
| Trial award | nargis_growth_private.claim_trial_v2 (private-schema function; exact eligibility conditions were populated with synthetic eligible records) |

The first-admin bootstrap, claim_first_admin, was tested separately across all seven states.

## Confirmed outcomes by category

### 1. Super-admin writes and decisions

The following authenticated public RPCs succeeded despite revoked, expired, missing, mismatched, and auth-banned sessions:

- set_business_control_v1: business pause action applied.
- set_admin_role_v1: target user was added to admin_members.
- set_account_control_v2: target account was suspended.
- set_account_deleted_v1: target account was marked deleted.
- begin_account_auth_control_v1: account-control and auth-sync state was changed.
- v5_decide_admin: pending admin request was approved and membership granted.

These functions check auth.uid() and/or v5_is_super_admin(), but do not validate auth.jwt()->>'session_id' through is_account_access_allowed.

### 2. Legacy admin functions

The legacy set_account_control, admin_accounts, and account_control_history paths rely on admin_members membership. They also accepted suspended admins because the admin_members membership remained present.

This means the newer V5 checks do not protect older authenticated RPC entry points that remain granted.

### 3. Business owner operations

set_business_pause changed the owner's business pause state under invalid session states. submit_verification also changed the verification state under invalid session states. Both rejected the suspended-account case in this fixture, but neither required a valid session.

submit_verification was found as a private-schema SECURITY DEFINER function; no public wrapper was found in the reviewed migrations. Its direct authenticated database-role behavior is reproduced, but actual PostgREST reachability depends on the deployed exposed-schema configuration, which was not available in this repository review.

### 4. Notification and trial administration

notice_permission_set_v2 granted and revoked notification send permission under invalid session states. notice_permissions_read_v2 returned the permission-manager view. smart_broadcast_v2 returned a successful preview. claim_trial_v2 created an eligible synthetic trial award.

The legacy permission manager and admin_members checks do not validate an active session. The claim_trial_v2 function is in a private schema, has an authenticated EXECUTE grant, and has no public wrapper in the reviewed migrations; API reachability depends on whether that schema is exposed.

### 5. First-admin bootstrap

claim_first_admin succeeded in all six invalid states, including missing session, revoked session, expired session, mismatched session, banned account, and suspended account. The function checks the one-time invitation and confirmed email, but does not check an active session or account-access predicate.

This is a particularly sensitive bootstrap path because it can create the first admin membership when the invitation is still unclaimed and no admin exists.

### 6. Sensitive admin reads

The admin account, business, audit, V5 queue, and notification-permission read paths returned data under invalid session states. The legacy admin_accounts and account_control_history paths also returned data for a suspended admin.

## Root cause

There are several distinct authorization patterns in the current migration set:

- V5 admin RPCs use v5_is_super_admin(), which verifies owner-invitation/admin membership and verified Google identity/account restrictions, but does not validate auth.sessions or the JWT session_id.
- Legacy admin RPCs use admin_members membership directly and do not check active session or account suspension.
- Notification permission RPCs use can_manage/can_send flags and do not check active session.
- Business owner RPCs check auth.uid(), ownership, business state, or account suspension, but omit active-session validation.
- claim_first_admin checks the invitation and confirmed email, but not active session or account status.

The existing restrictive RLS session policy blocks direct table updates. It does not protect internal table writes made by SECURITY DEFINER functions running with the function owner's privileges.

## Source review: paths already protected

The central-section visibility RPCs added/updated by the central-sections session-guard migrations explicitly call the account-access/session predicate. Those paths were not counted as confirmed gaps.

The newer admin read fast paths in the latest admin batch-read migrations are SECURITY INVOKER rather than SECURITY DEFINER, so they rely on their underlying RLS policies instead of bypassing them.

Service-role-only functions such as account-session revocation and completion of external auth synchronization are not authenticated admin RPC entry points and were excluded from this matrix.

## Scope and limitations

This is an isolated PostgreSQL 17.12 harness built from the current migration function definitions and their authorization branches. It uses synthetic users, sessions, businesses, accounts, admin memberships, notification permissions, and eligible trial data. It is not a full replay of every Supabase migration and does not connect to a Supabase project.

The harness preserves the relevant authorization gates and tests representative writes or reads. Some read functions are represented by focused synthetic return queries; the harness is intended to prove the session-check omission and resulting database-role behavior, not to benchmark every query's full production output.

The broadcast test used preview mode only; it did not send notifications. The private-schema functions submit_verification and claim_trial_v2 were tested as authenticated database-role calls. Their actual PostgREST reachability cannot be asserted without the deployed exposed-schema configuration.

The auth-banned cases establish that the database functions themselves do not enforce the account-access predicate. They do not prove whether a particular deployed GoTrue/PostgREST gateway configuration would reject a banned or revoked JWT before the RPC reaches PostgreSQL.

## Minimum safe remediation proposal

Do not promote the RLS delegation candidate or deploy any policy optimization until the session gap is addressed.

1. Add an early active-session check inside every authenticated SECURITY DEFINER entry point that performs privileged reads or writes:
   is_account_access_allowed(auth.uid(), nullif(auth.jwt()->>'session_id','')::uuid)
   A false result must fail closed with SQLSTATE 42501.
2. Apply the check to the private SECURITY DEFINER implementation, not only the public wrapper. Several private functions are independently granted to authenticated; a wrapper-only check would leave a bypass.
3. Add defense-in-depth checks to public wrappers where appropriate, while retaining the underlying check.
4. Bring legacy admin functions into the same authorization model. In particular, replace admin_members-only gates on set_account_control, admin_accounts, and account_control_history with active-session and current-admin checks.
5. Add the same session check to notification permission read/write and broadcast paths, and to owner business operations that mutate business state.
6. Protect claim_first_admin with an active session and account-access check while retaining its one-time invitation, confirmed-email, and no-existing-admin constraints.
7. Keep v5_is_super_admin() as a role/identity predicate if it is used by triggers. Enforce session validity at each authenticated RPC boundary rather than blindly adding session assumptions to trigger helpers.
8. Re-run the full matrix and direct-table RLS controls after a remediation migration is proposed. Test service-role auth-sync flows separately so user-session checks do not break trusted server-side completion paths.

The remediation described above was subsequently implemented in V1/V2, applied to the dedicated staging project only, and verified by the complete matrix below. No application RLS policy change was made.

## Reproduction artifacts

- Harness: scripts/benchmark-nargis-admin-rpc-session-matrix-v2.py
- Workflow: .github/workflows/nargis-admin-rpc-session-matrix-v2.yml
- Run: [#49075689831](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49075689831)
- Artifact: nargis-admin-rpc-session-matrix-postgres17 (16660460571)
- Earlier focused public-wrapper reproduction: [#49068571278](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49068571278)


## Remediation follow-up — implemented and verified

The proposed active-session remediation has now been implemented in
`supabase/migrations/20261213075449_nargis_authenticated_definer_session_guard_v1.sql`.
It guards the audited authenticated SECURITY DEFINER implementation boundaries,
including legacy admin paths, owner business mutations, notification permission
operations, trial/broadcast paths, and first-admin bootstrap. The V5 super-admin
predicate also now requires a valid active session.

The exact migration was applied only inside an ephemeral PostgreSQL 17.12 CI
database and rolled back. Final run #49079052711 passed all 154 checks:
147 checks across 21 RPC paths and 7 session/account states, plus 7 first-admin
bootstrap checks. There were zero invalid-session acceptances, zero confirmed
unauthorized side effects, and zero unexpected valid-session rejections.

Detailed implementation and limitations:
`docs/NARGIS-ADMIN-RPC-SESSION-HARDENING-V1.md`.

The migration has not been applied to Supabase. Do not publish the app until it
is applied to the intended staging backend and deployment verification passes.


### Historical expanded 21-path matrix — superseded by the complete 49-path inventory

The remediation test was expanded to cover both remaining account-access blockers in
`is_account_access_allowed`: soft-deleted accounts and `auth_sync_pending` accounts.

Latest verified run: [#49079474604](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49079474604)
on PostgreSQL 17.12.

- 21 RPC paths × 9 states = 189 matrix checks.
- First-admin bootstrap across the same 9 states = 9 checks.
- 198 total checks.
- Invalid-session/account-state acceptances: **0**.
- Confirmed unauthorized side effects: **0**.
- Unexpected valid-session rejections: **0**.
- Migration applied only in ephemeral PostgreSQL; transaction rollback confirmed.
- Raw artifact: `nargis-admin-rpc-session-matrix-postgres17` (ID `16660954867`).

The nine states are valid, revoked, expired, missing session claim, mismatched session,
auth-banned, suspended, soft-deleted, and auth-sync-pending. This expanded run
supersedes the earlier 7-state/154-check remediation verification.


## Current post-remediation verification — complete inventory

Latest run: [#49085092130](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085092130), PostgreSQL 17.12, exact release-candidate checkout.

- **49 authenticated RPC paths × 9 session/account states = 441 checks.**
- First-admin bootstrap across the same 9 states: **9 checks**.
- Anonymous/public-read allowlist: **6 checks**.
- Authenticated no-session safe-read allowlist: **1 check**.
- Catalog privilege/SECURITY INVOKER assertions: **7 checks**.
- Invalid-session/account-state acceptances: **0**.
- Unexpected valid-session rejections: **0**.
- Unauthorized side effects: **0**.
- Anonymous allowlist failures: **0**.
- Safe-read allowlist failures: **0**.
- Catalog assertion failures: **0**.
- Migration application in this workflow: ephemeral PostgreSQL only; rollback confirmed.

The nine states are valid active session, revoked, expired, missing session claim, mismatched session, auth-banned, suspended, soft-deleted, and auth-sync-pending.

The matrix applies the repository migrations:
- `20261213075449_nargis_authenticated_definer_session_guard_v1.sql`
- `20261213075457_nargis_complete_authenticated_definer_session_guard_v2.sql`

Those exact versions are also recorded in the dedicated staging project's migration ledger. Staging application and live catalog/smoke-test evidence are documented in `docs/NARGIS-AUTHENTICATED-SECURITY-DEFINER-INVENTORY-V1.md`.

The V1 super-admin bypass script remains a historical pre-remediation reproduction and is manual-only. Its expected `security_gap_found: true` output is not the current post-fix gate; this 49-path V2 matrix is.
