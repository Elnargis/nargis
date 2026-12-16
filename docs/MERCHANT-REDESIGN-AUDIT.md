# Merchant UI/UX Redesign — Feature Inventory and Preservation Contract

Base: `work/nargis-business-home-photo-resilience-v1` at `300a69f619e3d7b55d1024a2cfae2844e335391f`.

## Architecture observed

- Merchant entry document: `business.html` (`lang="ar"`, `dir="rtl"`, business PWA manifest).
- React 19 + Vite shell: `src/main.jsx`; merchant route composition: `src/business-routes.jsx`.
- Merchant React workspaces: `src/business-home-workspace.jsx`, `src/business-workspace.jsx`, `src/growth-v1.jsx`, `src/rating-feedback.jsx`.
- The application remains hybrid. `reference-ui.js` and the ordered legacy modules included by `vite.config.js` continue to own some account/auth, notices, business lifecycle, image, inbox, catalog, and verification/loyalty destinations.
- Supabase calls and business rules remain in the existing `window.nargis*` integrations. The redesign changes presentation and navigation only.

## Merchant route and feature inventory

| Route | Existing responsibility | Preservation rule |
|---|---|---|
| `#mine` | Owner-scoped business list, status, add/manage/edit shortcuts, ratings shortcut | Keep owner feed, status meanings, retry and links |
| `#business/new` | Two-step business submission form | Keep every field, validation, consent and save contract |
| `#edit/:businessId` | Edit business details and resubmit where applicable | Keep identity/status rules and save contract |
| `#manage/:businessId` | Business details, status, edit, products/services, offers, 30-day interaction counts | Keep owner-scoped feed and all existing actions |
| `#item/catalog_items/:businessId/:itemId?` | Product, menu and service create/edit; availability and image editing | Keep item type, fields, save path and ListingPhotoEditor |
| `#item/offers/:businessId/:itemId?` | Offer create/edit; price, old price, start/end dates and image editing | Keep existing offer semantics and save path |
| `#growth` | Ad package and request flow, demand/search signals, creative upload, quote acceptance, campaign results | Keep package data, eligibility, approval/payment rules and existing RPC wrappers |
| `#rating-feedback/:businessId` | Quality metrics, customer feedback, owner replies and pagination | Keep visibility, permissions, metrics and reply integration |
| `#account` and auth subroutes | Profile, sign-in/sign-up, recovery and security actions | Legacy auth remains authoritative; no auth logic changes |
| `#notices` | Merchant notifications and notification destinations | Keep existing notification service, unread state and route mapping |
| `#business-life/:businessId` | Business lifecycle/status/hours controls | Preserve existing workflow and owner checks |
| `#photo/business/:businessId` | Business photo management | Preserve image processing and upload contract |
| `#merchant-inbox/:businessId/0` | Merchant requests/inbox | Preserve current request data and actions |
| `#catalog-tools/:businessId` | Catalog management tools | Preserve existing catalog behavior |
| `#merchant05/:businessId` | Verification and loyalty-related merchant tools | Preserve existing eligibility and server-side checks |
| `#verification-details/:businessId` | Business verification status and submission details | Preserve verification method, owner checks and existing submit action |
| `#decisions/businesses/:page` | Business moderation decision history | Preserve owner-scoped decision visibility and pagination |
| `#decisions/business_verifications/:page` | Verification decision history and appeal entry | Preserve entity permissions and appeal revision checks |
| `#my-appeals/:page` | Merchant appeals and their statuses | Preserve appeal creation, pagination and account scoping |
| `#account-requests/:page` | Privacy and account-management request center | Preserve export/deletion request rules and confirmation gates |
| `#loyalty-member-search/:businessId` | Merchant search for loyalty members | Preserve business ownership and loyalty member visibility |
| `#post/:postId` and request categories | Open a community request from merchant inbox and review/update the merchant response | Preserve request ownership, reply status and existing actions |
| Push/install overlays | PWA installation and opt-in notifications | Keep opt-in explicit; do not request browser permission without user action |

## Data-backed dashboard policy

The current owner feed provides businesses and their status, not aggregate product counts, offer counts, total views, or total customer interactions across all businesses. The redesigned dashboard therefore derives only:
- Total businesses in the returned owner feed.
- Approved businesses in that feed.
- Pending businesses in that feed.

Per-business 30-day views, contact clicks, and product opens remain on the existing manage screen, sourced from its existing metrics. No fabricated numbers or new analytics queries are introduced.

## Protected integration boundaries

Do not modify:
- Supabase schema, tables, columns, relationships, records, RLS policies or migrations.
- Supabase Auth logic or session handling.
- Existing `window.nargis*` API contracts, Supabase queries, mutations, RPC functions or business rules.
- Existing route hashes or the legacy runtime source order.
- Cloudflare Pages configuration, bindings, secrets or GitHub workflows.

## Guest access and in-app action policy

- The merchant shell starts in a non-actionable `checking` state and performs an Auth-only session check before exposing merchant navigation or controls; an expired token may use the existing Auth refresh flow.
- A guest or invalid session is limited to the in-app `#account` authentication flow. Deep links to merchant workflows are redirected to `#account`; the legacy content region stays hidden while the redirect/auth route settles.
- Before authentication, the sidebar, bottom navigation, skip-to-content control, add-business CTA, notification bell, install/push prompts, merchant React routes, and feature navigation are not rendered. The only shell CTA is the in-app sign-in/create-account entry in the header and the authentication controls on the account page.
- The guest mobile shell omits the bottom navigation entirely, avoiding a duplicate sign-in action; the header entry and account form remain the only visible authentication path. The header entry uses a dedicated, branded secondary CTA style. The guest shell also omits the skip-to-content control because no merchant navigation exists before authentication. The guest-only shell now removes the redundant pre-login banner and releases the reserved desktop sidebar width so the account form is centered. Authenticated-user viewport acceptance remains pending.
- After a valid session is confirmed, the existing merchant navigation and feature routes are restored unchanged.
- The check reuses the existing `api.sessionUser` helper. If the stored access token has expired, it may use the existing Auth refresh-token flow; it does not write application tables or alter Auth configuration, API contracts, database schema, RLS, or existing write handlers. Server-side authorization remains authoritative.
- Merchant workflow destinations remain hash routes within the application. Public phone/WhatsApp contact actions are retained for resident-facing cards only; both business directory cards and community-post views now explicitly require the `resident` role before rendering those outbound actions. This gate is a UI/route-access rule, not a replacement for backend authorization.
- The final guest-gate pass also removes non-authentication feedback actions from the guest shell and keeps the boot/retry/accessibility affordances separate from merchant feature actions.

## Guest-gate implementation checkpoint

- Implemented on the redesign branch at `d47e974fad09944ac2adf9ddf095cf194b2cfccc` (with the session-order fix in its parent chain).
- The shell waits for the legacy runtime before calling the Auth-only session check, so the helper is available before the first check; an expired access token may use the existing Auth refresh flow.
- Guest state renders only the in-app account entry; merchant feature routes, action CTAs, notification/install/push actions, and legacy content are hidden or redirected.
- Static source acceptance checks: 18/18 passed manually, covering guest session gating, deep-link redirects, removal of pre-login feature navigation/actions, internal merchant workflow destinations, and guest responsive layout rules.
- Full Node test suite: 333 passed, 0 failed, 0 skipped. The suite ran in an isolated Preview build; a separate clean Preview build then succeeded with the original Pages build command.
- Browser Rendering checks on that preview:
  - Direct guest navigation to `#mine` at 360×800, 390×844, 430×932, 768×1024, and 1366×900 reached a visible `#auth-form`; screenshots showed the in-app sign-in/create-account flow with no merchant sidebar or feature navigation. The 1920×1080 viewport was also verified; all requested guest viewport widths now have screenshots.
  - Direct guest navigation to legacy `#notices` at 390×844 reached the same authentication flow. Its accessibility tree contained only the in-app sign-in link, email/password fields, sign-in button, password-recovery link, and create-account button; no merchant feature actions or external contact links appeared.
- Authenticated-session route/viewport acceptance remains pending; no test accounts were created. GitHub Actions has no run for this branch; the full Node suite was executed separately in the isolated Preview build and passed 333/333.

- The guest header and account content no longer reserve space for the authenticated sidebar; the account form is centered on desktop and mobile.



- An attempted synthetic authenticated-shell check did not complete: Browser Rendering did not transition to the authenticated state. No authenticated UI pass is claimed; the temporary fixture deployments were deleted. No real account or Supabase application data was used.



## Follow-up: merchant-only external-action hardening

- Updated `n02.js`: public business-card phone and WhatsApp links now render only when `document.body.dataset.appRole === 'resident'`. This closes the remaining case where a signed-in merchant browsing another business could leave the app through a call or WhatsApp action. The resident-facing behavior is unchanged.
- Added contract assertions for resident-only contact actions and for the React merchant route components not containing external URL schemes, `target="_blank"`, or `window.open` workflow actions.
- Expanded `.github/workflows/n29-roles.yml` to include this redesign branch in its push filter and branch guard. GitHub Actions returned no workflow run for the latest branch commit, so the updated test file has not yet been executed by CI.
- Manually rechecked 18 focused source conditions against the latest branch files; all passed. This is not a substitute for running `npm test` on the latest commit.
- A Cloudflare Pages Preview deployment record was created for the latest commit but remained `idle`; it did not reach the build stage. The temporary preview-branch allowlist change was reverted immediately. The previous successful preview remains at the earlier code commit and does not contain this final `n02.js` change.
- No Supabase requests, real accounts, application writes, production deployment, merge, or production configuration changes were performed.

## Redesign verification gates

- Verify all route hashes listed above at desktop and mobile widths.
- Verify add/edit/manage product/service/offer workflows using isolated synthetic fixtures or authorized test accounts only.
- Verify existing image upload/edit flows without touching real merchant images.
- Verify review replies, growth request and quote acceptance only in a safe isolated environment; do not write to the live Supabase project.
- Guest view checked at 360, 390, 430, 768 (tablet), 1366, and 1920 CSS pixels. Authenticated-user viewports remain pending.
- Confirm no horizontal overflow, clipping, dead links, console errors, or regressions to consumer/admin entry points.
- Keep PR Draft until these checks pass. Do not merge or deploy production without explicit approval.

## Current UI implementation checkpoint

The first implementation checkpoint adds the orange merchant design tokens, a system-first Arabic font stack with no third-party font request, desktop sidebar, mobile bottom navigation, compact live dashboard, and shared presentation rules for React and legacy merchant pages. The route contract and backend integrations remain untouched.

The existing mobile-layout regression expects the original `<a href="#business/new">إضافة نشاط</a>` anchor contract. The redesigned CTA retains that exact destination and label; visual treatment is applied by CSS rather than changing the route markup.

The latest checkpoint preserves the exact add-business anchor expected by the pre-existing mobile-layout test. The Pages preview build command is restored to the project's original `npm ci && npm run build` pipeline; no deployment workflow or production branch is being changed.

The merchant stylesheet is loaded conditionally only when the document role is `business`, keeping the consumer and admin startup CSS bundles free of the merchant redesign layer.

The full `npm test` suite has now passed: 333 tests, 0 failures, 0 skipped. It was executed in a temporary Preview-only build step; the original Pages build command and deployment settings have been restored.

The clean Cloudflare Pages Preview build succeeded for commit `0512131d2f23dcf6b2bacdc7da7aa663529297f1`; deployment `f024e4de-d9ea-48f4-82ed-ee0889c0b24e`; URL: https://f024e4de.nargis-business.pages.dev. It used the original Pages build command. The preview allowlist and production-deployment setting have both been restored to their original values; the production branch remains unchanged.

Page-specific styling now covers business submission/edit forms, product and offer editors, campaign requests/results, and owner review/reply cards.

## Build and bundle checkpoint

Cloudflare Pages preview build `eaaed329-fd3c-45aa-91eb-097136c0cf4f` succeeded for commit `7b32301b449d4b9573de8ea82bd81a7b18c28c4a`. Vite reported the merchant stylesheet as a separate deferred CSS chunk (41,650 bytes raw) rather than part of the initial CSS. Compared with the prior preview build, initial CSS decreased from 199,123 to 163,768 bytes (-35,355 bytes, about 17.8%); gzip initial CSS decreased from 36,054 to 31,571 bytes (-4,483 bytes). This is a build-output comparison, not a browser RUM measurement.

Eighteen focused source acceptance checks passed manually. The full `npm test` suite also passed (333/333). Guest Browser Rendering screenshots covered 360×800, 390×844, 430×932, 768×1024, 1366×900, and 1920×1080; the legacy `#notices` route was checked at 390×844. Authenticated-session workflow/viewport acceptance remains pending.

The merchant PWA theme color in both `business.html` and `business.webmanifest` now matches the refined primary orange `#F97316`; Arabic RTL metadata and existing icons/start URL remain unchanged.

Historical initial-redesign preview (superseded by the current guest-gate preview): `https://56ab6381.nargis-business.pages.dev`, deployment `56ab6381-c79e-4689-aac8-f2074072e75b`, commit `c82143ffc23231d7c37800848ae12891e8c7bfbd`.

## Merchant profile social links and reversible business removal

The merchant business form now accepts optional HTTPS links for Facebook, Instagram, TikTok, YouTube, and a website. The save boundary normalizes and validates each URL against its platform host before persisting the `social_links` JSON object. Resident business details render only validated HTTPS links; empty or malformed values are omitted.

Business removal is intentionally a reversible soft delete, not a physical delete. The owner action calls `merchant_soft_delete_business(uuid)`, which checks `auth.uid()` against `businesses.owner_id` and sets `deleted_at`. `merchant_restore_business(uuid)` performs the inverse ownership check. Both SECURITY DEFINER functions use an empty search path, revoke PUBLIC/anon execution, and grant execution only to authenticated users. Related catalog, offers, ratings, and requests are retained.

Public directory, store-detail, embedded listing, promotion, push-eligibility, and ad-delivery queries now exclude `deleted_at IS NOT NULL` businesses. Owner dashboards retain deleted rows and show a restore action. A deleted business cannot create or manage new catalog items through the existing merchant routes.

Migration: `supabase/migrations/20261216091100_nargis_business_social_links_soft_delete.sql`.

The migration is tested in a dedicated GitHub Actions service using `supabase/postgres:17.6.1.136`, not against any connected Supabase project. The workflow invokes the pinned Supabase CLI to generate a migration skeleton, applies the committed migration twice to an isolated fixture, and tests owner-only delete/restore, anonymous denial, JSON shape, and row preservation. No staging or production Supabase project is targeted by this workflow.


## Merchant soft-delete database guard follow-up

The base branch `work/nargis-performance-repair-v1` already contained 75 tracked SQL migration files before PR #30. The merchant-operations branch adds the social-links/soft-delete migration and a follow-up RLS hardening migration. The earlier PR note claiming that the repository had no tracked migration history was incorrect and is superseded by this section.

The existence of migration files in Git does not prove which migrations have been applied to any hosted Supabase project. The hosted migration ledger and schema must still be reconciled against the exact target before any rollout. Do not run `supabase db push` blindly.

The follow-up migration `20261216103000_nargis_merchant_soft_delete_rls_hardening.sql`:
- Grants anon read access to the public social-link and deleted-state projection, and grants authenticated merchants INSERT/UPDATE only on `social_links`; it does not grant direct writes to `deleted_at`.
- Keeps a soft-deleted business visible to its owner and admins for recovery, hides it from anonymous readers, and blocks merchant updates until it is restored through the owner-checked RPC.
- Adds restrictive RLS guards to every RLS-enabled public table with a foreign key `business_id` to `public.businesses`, excluding reports so reporters retain their own report records.
- Updates the narrow public business-ID view to exclude merchant-deleted businesses.
- Disables linked ad campaigns when a business is soft-deleted. Restoring the business does not silently reactivate a campaign.

The updated isolated PostgreSQL 17 fixture models the relevant current policy shape for businesses, directory sections, catalog items, and ad campaigns. Its assertions cover anonymous visibility, owner recovery visibility, blocked edits and catalog writes, public column grants, campaign shutdown, idempotent application, and restoration. This remains an isolated compatibility fixture, not a restore of the hosted NARGIS schema and not proof of the hosted migration ledger.


## Full tracked migration-chain blocker

A separate clean-database run against the tracked migration chain (77 SQL files, Supabase PostgreSQL 17.6.1.136) exposed a pre-existing missing prerequisite before it reaches the new merchant migrations:

- `20261210070710_nargis_cleanup_v2_foreign_key_indexes.sql` creates an index on `nargis_private.admin_access_requests_v5(decided_by)`, but the relation does not exist at that point.
- A scan of all tracked migration files found no `CREATE TABLE` for `nargis_private.admin_access_requests_v5`. The later `20261211122340_nargis_superadmin_control_v1.sql` also inserts into this table without creating it.
- The full-chain workflow now stops with an explicit missing-baseline diagnostic rather than masking the problem with a guessed table definition.

This is an existing migration-history gap, not introduced by PR #30. The exact table constraints, RLS, grants, and lifecycle are not established by the later INSERT alone. Do not synthesize a production table or assume the hosted database has the same state. The missing baseline must be recovered from its authoritative SQL/source or reconciled against an explicitly approved read-only schema source before the full migration chain can be certified.

The two PR #30 migrations themselves still pass the isolated PostgreSQL 17.6.1.136 behavior fixture: applied twice, with grants, RLS visibility, archived-write denial, campaign shutdown/reactivation prevention, and restore assertions all passing. The full tracked-chain job remains a deliberate blocker until the pre-existing prerequisite is resolved.
