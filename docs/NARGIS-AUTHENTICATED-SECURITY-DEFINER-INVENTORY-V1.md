# NARGIS authenticated SECURITY DEFINER inventory — V1

**Status:** expanded source/catalog audit; remediation and regression coverage still in progress.  
**Candidate branch:** `work/nargis-performance-optimization-v1`  
**Integration target:** `integration/nargis-final-hardening-v1`  
**Staging inspected:** `nargis-phone-staging` (`tvjghotcgsdzafnkeudn`), PostgreSQL 17.12.  
**Production:** not inspected or changed by this audit.

## Executive result

The existing V2 PostgreSQL 17 matrix tests 21 explicitly named RPC paths across nine session/account states, plus the first-admin bootstrap across the same nine states: 198 checks. It is valid evidence for those 21 paths in its isolated fixture. It is **not** a complete inventory or proof for every authenticated-executable SECURITY DEFINER function.

A source scan covered 73 SQL migrations and 16 additional SQL files under `supabase/v5`, `supabase/phone-auth-v1`, and tests. A read-only `pg_proc` / function-privilege inventory was also run against the linked staging project. It confirmed additional authenticated SECURITY DEFINER functions and public wrappers that need explicit review and regression coverage.

No staging SQL was written, no migration was applied to staging, and no production database or Cloudflare setting was changed.

## Public SECURITY DEFINER endpoints surfaced by Supabase security checks

The staging security checks reported seven exposed SECURITY DEFINER endpoints callable by authenticated users. Their current disposition is:

| Public RPC | Staging source check | Disposition |
|---|---|---|
| `admin_set_app_section_visibility` | Active-session/account guard present | Keep; add regression coverage to the full matrix |
| `business_rating_public_comments` | Public/anonymous read-only approved comments | Intentional public read; retain explicit allowlist and test data filtering |
| `get_business_directory_sections` | Active-session/account guard present | Keep; add regression coverage |
| `moderate_business_rating` | No active-session guard in the SECURITY DEFINER wrapper | **Remediation blocker** |
| `record_personal_search_interest_v1` | No active-session guard in the SECURITY DEFINER wrapper | **Remediation blocker** |
| `reply_business_rating` | No active-session guard in the SECURITY DEFINER wrapper | **Remediation blocker** |
| `save_business_directory_sections` | Active-session/account guard present | Keep; add regression coverage |

The advisor also reported one anonymous SECURITY DEFINER endpoint: `business_rating_public_comments`. It is designed to return only approved public comments, so it must be verified as an intentional public read rather than blanket-disabled.

## Additional authenticated SECURITY DEFINER paths requiring review

The staging catalog and current migration sources surfaced these delegated paths. Several live in private schemas and are called through public SECURITY INVOKER wrappers; the wrapper's security mode does not remove the SECURITY DEFINER behavior of the callee.

### Business, merchant, and account operations

- `accept_quote_v1`
- `merchant_campaigns_v1`
- `merchant_demand_v2`
- `merchant_search_interest_v2`
- `merchant_metrics`
- `change_post_lifecycle`
- `can_appeal`
- `my_account_control`
- `submit_business_rating`
- `business_rating_feedback`
- `business_rating_quality_metrics`
- `reply_business_rating` (private implementation and public wrapper)
- `moderate_business_rating` (private implementation and public wrapper)

### Notifications, push, and advertising

- `push_register_v1`
- `open_smart_notice_v2`
- `reserve_notice_image_v2`
- `notice_can_send_v2`
- `can_upload_notice_image_v2`
- `broadcast_stats_v2`
- `ad_admin_campaigns_read_v1`
- `merchant_campaigns_v1`
- `record_personal_search_interest_v1` (private implementation and public wrapper)

### Administrative account access

- `v5_request_admin`
- `v5_admin_access_status`
- `v5_verified_google` (helper; review direct execute grants and schema exposure separately)

The original 21-path matrix already includes the named admin-control, verification, notification-permission, broadcast, trial-claim, and first-admin paths. Their existing isolated test results remain valid for that bounded set; the new inventory must not silently expand the claim made by those results.

## SQL SECURITY DEFINER replacement regression

The migration chain contains a particularly important replacement:

- `20261212232950_nargis_admin_data_read_fastpaths_v1.sql` defines `ad_admin_campaigns_read_v1` as PL/pgSQL and explicitly checks `is_account_access_allowed`.
- `20261213000500_nargis_admin_batch_reads_v2.sql` later replaces it with a SQL SECURITY DEFINER implementation without the active-session check.

The same later batch migration defines SQL SECURITY DEFINER `broadcast_stats_v2`. The earlier notification migration also defines SQL SECURITY DEFINER `notice_can_send_v2` and `merchant_campaigns_v1`. These SQL functions need explicit guard-preserving definitions; a PL/pgSQL-only regex injection does not cover them.

## Intentional anonymous/public functions

Do not apply a blanket session requirement to anonymous flows. These functions require explicit allowlist decisions and dedicated tests:

- Public approved-rating aggregate/comment reads: `business_rating_summary`, `business_rating_summaries`, `business_rating_public_comments`.
- Public ad delivery-load aggregate: `ad_delivery_load_v2`.
- Anonymous ad-event and search-interest telemetry: `record_ad_event_v1`, `record_search_interest_v2`.
- Public push key read: `push_public_key_v1`.

The exact public fields, tenant filtering, rate limiting, and write effects still need to be tested. The allowlist must be based on the actual public contract, not merely on a function name.

## Candidate V2 remediation added to the PR branch

A follow-up migration has now been added at `supabase/migrations/20261213075457_nargis_complete_authenticated_definer_session_guard_v2.sql`. It:
- Injects the active-session guard into every authenticated-executable PL/pgSQL SECURITY DEFINER function across the application schemas, with explicit exceptions for anonymous `record_search_interest_v2` and `record_ad_event_v1` telemetry.
- Also guards the private PL/pgSQL implementations behind the public rating-reply, rating-moderation, and personal-search-interest wrappers.
- Rewrites the affected SQL SECURITY DEFINER read paths as guarded PL/pgSQL implementations while retaining their output columns and ordering.
- Changes the three public rating/interest wrappers to SECURITY INVOKER and grants authenticated execution only on the guarded private implementations.
- Revokes direct authenticated execution of the internal `v5_verified_google` helper.
- Fails the migration if any authenticated-executable PL/pgSQL SECURITY DEFINER function remains unguarded, or if an SQL SECURITY DEFINER function is neither guarded nor on the documented safe/delegating allowlist.

The PostgreSQL 17 harness was expanded to apply V1 and V2 in an ephemeral database and exercise 28 additional authenticated paths across the same nine session/account states (49 paths × 9 states = 441 matrix cases, plus 9 first-admin bootstrap cases). The expanded PostgreSQL 17 CI run passed: 441 matrix cases, zero invalid-session acceptances, zero valid-session unexpected rejections, and zero unauthorized side effects; all 9 first-admin cases were included. Six anonymous/public-read allowlist checks and one authenticated public-key safe-read check also passed. The ephemeral harness also verified that the three public rating/interest wrappers are SECURITY INVOKER with authenticated-only EXECUTE, their three private SECURITY DEFINER callees contain the active-session guard, and direct authenticated/anonymous EXECUTE on `nargis_private.v5_verified_google` is revoked. The SQL allowlist includes only the session-check helper, wrappers delegating to guarded callees, public-key read, public rating aggregates/comments, and public ad-load aggregate. The SQL replacement bodies and grants still require review against the full migration chain and live catalog before staging application.

## Remediation requirements

1. Extend the inventory to all SECURITY DEFINER functions in the deployed schemas, their effective EXECUTE grants, public wrappers, callers, trigger/service-role-only functions, and intended anonymous functions.
2. Add the active-session guard to every authenticated user-facing privileged implementation, including private SECURITY DEFINER callees reached through public wrappers.
3. Rewrite SQL SECURITY DEFINER functions that need a guard without changing their result shape, ordering, filters, or business semantics.
4. Keep service-role/cron/trigger paths and intentional anonymous public reads/telemetry working. Do not weaken their existing authentication or rate-limit contracts.
5. Extend PostgreSQL 17 regression coverage to every endpoint in the inventory. Test valid sessions and all nine invalid session/account states, checking both returned results and database side effects.
6. Add a fail-closed catalog assertion that fails if a newly added authenticated-executable SECURITY DEFINER function is neither guarded nor explicitly allowlisted.
7. Run Supabase security advisors after the candidate migration is applied to an isolated test database. Resolve or document each finding.
8. Only after the branch tests pass, apply the reviewed migration to staging with explicit approval, verify the live catalog and advisors again, then deploy the exact tested commit. Production must remain untouched until a separate promotion decision.

## Current branch / deployment state

- `integration/nargis-final-hardening-v1` was created from the configured deploy branch's current commit, which matched `main`.
- PR #14 and PR #6 now target the integration branch and are both reported mergeable; both remain draft and unmerged.
- PR #14 remains blocked on the expanded security inventory and tests above.
- PR #6 changes the guest smart-ad request path and overlaps two test files with PR #14; it must be integrated and tested after the security candidate is ready.
- The configured Cloudflare production branch remains unchanged. No Pages deployment was triggered by this audit.


## 10. Staging application and post-migration verification (2026-12-13)

Applied to the dedicated staging project `nargis-phone-staging` (PostgreSQL 17.12, project ref `tvjghotcgsdzafnkeudn`), not production:

- `20261213075449_nargis_authenticated_definer_session_guard_v1`
- `20261213075457_nargis_complete_authenticated_definer_session_guard_v2`

The Supabase migration ledger confirms both versions. Repository migration filenames were aligned to those exact applied versions so a later `supabase db push` does not try to replay them under the earlier proposed timestamps.

Post-migration catalog verification:
- 49 authenticated-executable PL/pgSQL SECURITY DEFINER functions found; 47 contain the active-session guard.
- The only two unguarded PL/pgSQL exceptions are the intentional anonymous telemetry endpoints `record_search_interest_v2` and `record_ad_event_v1`; both retain their anon EXECUTE grants.
- No unexpected unguarded authenticated SQL SECURITY DEFINER function remains outside the explicit safe/delegating allowlist.
- The three public rating/interest wrappers are SECURITY INVOKER.
- Direct authenticated EXECUTE on `nargis_private.v5_verified_google(uuid)` is revoked.
- `nargis_private.require_active_session()` exists.
- A staging transaction with a synthetic authenticated JWT missing `session_id` was rejected by six representative guarded RPC paths (admin section write/read, fast admin queue, broadcast compatibility wrapper, and notice-image permission); the transaction was rolled back.
- Four public read endpoints were exercised under the actual `anon` database role and returned zero rows for non-existent IDs/empty batches: approved public comments, rating summaries, single-business rating summary, and ad delivery load. The transaction was rolled back.

The 49-path × 9-state PostgreSQL 17 matrix passed in CI run [#49085092130](https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49085092130), with 441 authenticated cases, zero invalid-session acceptances, zero unexpected valid-session rejections, zero unauthorized side effects, nine first-admin cases, six anonymous/public-read checks, one authenticated safe-read check, and the catalog assertions above.

### Remaining Supabase advisor findings

The advisor still reports findings; these must not be described as zero:

- **4 authenticated SECURITY DEFINER warnings:** `admin_set_app_section_visibility`, `business_rating_public_comments`, `get_business_directory_sections`, and `save_business_directory_sections`. The three admin/section RPCs remain SECURITY DEFINER because they access protected tables and are now guarded internally. `business_rating_public_comments` is an intentional public read limited to approved comments. The advisor is generic and does not prove these are exploitable; the session matrix and catalog checks are the relevant evidence.
- **1 anon SECURITY DEFINER warning:** the same approved-public-comments RPC. It is intentionally callable without signing in and returns only approved public comments.
- **Leaked password protection remains disabled** in Supabase Auth. This is a separate Auth configuration setting and was not changed by the SQL migrations.
- **24 RLS-enabled tables have no policies** in private application schemas. No broad policies were added to silence this warning; access remains constrained by grants and guarded RPCs.
- **76 unused-index notices** remain informational. The staging dataset is very small and index usage counters are not sufficient evidence to drop indexes. No index was removed.
- **Health advisor:** no findings.

No production Supabase project, production Pages settings, or deployment branch was changed in this step.
