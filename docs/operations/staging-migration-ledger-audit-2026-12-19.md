# Staging migration ledger audit — 2026-12-19

## Scope

Read-only comparison of the NARGIS staging migration ledger (`nargis-phone-staging`, project `tvjghotcgsdzafnkeudn`) with the current `main` tree, plus targeted inspection of the applied SQL stored in `supabase_migrations.schema_migrations`.

This document is an audit record, not a migration plan. It does not authorize replaying, renaming, repairing, or deleting historical migrations on production.

## Current counts

- Staging migration records after the broadcast migration: **80 unique versions**.
- Current repository files under `supabase/migrations/`: **82 unique versions**.
- Exact version overlap: **55**.
- Staging versions without an exact same-version file in `supabase/migrations/`: **25**.
- Of those 25, **13** are represented by the canonical V2 baseline / V5 replay SQL in `supabase/v5/replay/`; **12** are not represented by a same-version file or replay range.
- Repository versions absent from the staging ledger: **27**. This is not proof that 27 migrations are pending: the older N02–N17 files predate the canonical V2 baseline, and several later files have matching SQL under different applied version IDs.

## Twelve applied versions requiring reconciliation

| Applied staging version | Applied name | Comparison with repository |
|---|---|---|
| `20261209171135` | `nargis_v5_smart_commerce_accepted` | No same-version migration file. The stored applied SQL is a 23,576-character release migration; neither `supabase/v5/006_full_schema_integration.sql` nor `007_v10_remaining_integration.sql` is an exact substitute. It contains an account-specific bootstrap check, so its raw SQL is intentionally not copied into this public audit. |
| `20261211144250` | `nargis_rls_jwt_initplan_fix_v1` | Stored SQL exactly matches repository file `20261211144500_nargis_rls_jwt_initplan_fix_v1.sql`; version differs. |
| `20261211144824` | `nargis_consolidate_select_rls_v1` | Stored SQL exactly matches repository file `20261211150000_nargis_consolidate_select_rls_v1.sql`; version differs. |
| `20261211144903` | `nargis_select_rls_role_split_fix_v1` | Not byte-identical to `20261211150500_nargis_select_rls_role_split_fix_v1.sql`. After whitespace removal, the strings have equal length but differ at the `catalog_items_authenticated_read` predicate by one closing parenthesis. Do not assume semantic equivalence without checking the live policy definition and validating the exact expression. |
| `20261212204755` | `nargis_personal_interest_notifications_v1` | Stored SQL exactly matches `20261212193000_nargis_personal_interest_notifications_v1.sql`; version differs. |
| `20261213000532` | `nargis_admin_batch_reads_v2` | Stored SQL exactly matches `20261213000500_nargis_admin_batch_reads_v2.sql`; version differs. |
| `20261214105823` | `nargis_property_archive_and_area_names_v1` | No matching repository migration. The applied SQL snapshots the property category, section, specialties, related business/catalog/ad/broadcast records, and updates the two area labels. |
| `20261214105935` | `nargis_remove_property_section_v1` | No matching repository migration. The applied SQL checks for live references, then removes the property directory links, subcategories, app section, and category. This is a historical data-removal migration and must not be replayed blindly. |
| `20261216112921` | `nargis_listing_photos_allow_webp` | No matching repository migration. The applied constraint allows bounded JPEG and WebP base64 payloads. The current staging constraint was read and confirms both formats. |
| `20261216112927` | `nargis_business_social_links_soft_delete` | Not equivalent to `20261216091100_nargis_business_social_links_soft_delete.sql`. Applied SQL is materially shorter and directly adds the JSON constraint; the repository version adds an idempotent constraint-existence guard and a NOT VALID/VALIDATE sequence. |
| `20261216112959` | `nargis_merchant_soft_delete_rls_hardening` | Not byte-identical to `20261216103000_nargis_merchant_soft_delete_rls_hardening.sql`; the normalized SQL differs materially in policy/helper sections. The live business-table policies and owner/session-guard functions were inspected separately; related-table policy parity still needs a complete review. |
| `20261216121130` | `nargis_merchant_soft_delete_session_guard_v1` | Stored SQL exactly matches `20261216113000_nargis_merchant_soft_delete_session_guard_v1.sql`; version differs. |

## Verified staging state

### Property archive

The archive tables created by `20261214105823` currently contain:

- 1 property category and 1 app-section row.
- 3 archived property specialties.
- 0 archived businesses, offers, catalog items, ad campaigns, ad requests, broadcasts, notices, directory memberships, specialty-directory links, or section-audit rows.

The live `property` category is absent. The two area labels are currently `النرجس 1 · 645 عمارة` and `النرجس 2 · 309 عمارة`.

### Listing-photo format constraint

The live `listing_photos_v5_image_b64_check` constraint accepts JPEG and WebP signatures and enforces the 16–128,000 character size bounds.

### Merchant soft deletion

The current `merchant_soft_delete_business` and `merchant_restore_business` functions both call `nargis_private.require_active_session()`, restrict mutation to the owning account, and update `deleted_at` reversibly. The current `businesses` table has the expected anonymous read filter and authenticated owner/admin read and update policies. The live database also has the paired anonymous/authenticated restrictive policies `nargis_business_not_deleted_anon_v1` and `nargis_business_not_deleted_auth_v1` on 14 related tables: ad campaigns, ad requests, business availability, directory memberships, business events, verifications, catalog items, entity photos, favorites, group campaigns, loyalty programs, offers, request replies, and verification details (28 policies total). This confirms the expected soft-delete filter is present across those related tables; the full RLS behavior still needs role-switched integration tests against the current staging schema.

## Broadcast quota decision — staging execution completed

The approved product behavior is that there is no fixed product cap on recipient count or number of admin campaigns. Technical batching and abuse protections remain.

- Local Supabase integration run **50427985888** passed from a clean database.
- The local test rejected an invalid session and an admin with `can_send=false`, verified marketing opt-in/opt-out behavior, rejected duplicate campaigns, and accepted four distinct campaigns within one hour.
- Synthetic audience benchmarks passed five runs each: 10,000 recipients (median 282 ms, nearest-rank p95 316 ms) and 50,000 recipients (median 1,265 ms, p95 1,296 ms).
- Before applying to staging, the exact reviewed recipient and hourly quota clauses were confirmed present, and the active-session, admin-permission, and marketing-consent guards were confirmed present.
- Migration `20261217190000_nargis_admin_broadcast_unbounded_v1` was applied to staging only. The function was re-read afterward: the two fixed quotas are absent, while active-session enforcement, admin send permission, marketing consent, and duplicate protection remain.
- The migration tool initially recorded its own timestamp (`20261219021741`). The stored SQL was compared byte-for-byte with the repository migration, then the staging ledger version was transactionally corrected to `20261217190000`. The final ledger contains the repository version and no longer contains the auto-generated version.
- No campaign was sent. No production database, Cloudflare deployment, or production data was changed.

## Production access and safe next step

A read-only production migration-list request failed with PostgreSQL `28P01 password authentication failed for user postgres`. Therefore production migration parity is **unknown**.

Do not rename canonical migration files, add aliases under `supabase/migrations/`, run `migration repair`, or replay the missing SQL until production migration history can be read and compared. In particular, the two property migrations and the differing social-link/RLS migrations require a deliberate reconciliation plan, not blind replay.

The next safe action is to restore read-only production database access, export both migration ledgers, compare the actual function/policy definitions, and then choose a single canonical migration history that will not re-run already-applied destructive SQL.
