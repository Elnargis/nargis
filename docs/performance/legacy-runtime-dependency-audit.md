# Legacy Runtime Dependency Audit

Base: `df9dd51269e8af66e2bda148de4089ecbaa222b1` (main, rechecked 2026-12-17).

## Scope and findings

The Vite shell builds a classic runtime from 20 source files, in this exact order:

`backend.js`, `app.js`, `n02.js`, `n03.js`, `n04.js`, `n05.js`, `n06.js`, `n07.js`, `demo.js`, `n09.js`, `n12.js`, `n13.js`, `n14.js`, `n15.js`, `n16.js`, `n18.js`, `reference-ui.js`, `notices-v52.js`, `video-ui05.js`, `n29-roles.js`.

The build already runs `splitLegacy()` and emits:
- `legacy-runtime.js`: shared source after reviewed function extraction.
- `legacy-business.js`: business-only declarations currently extracted by `scripts/legacy-role-split.mjs`.
- `legacy-control.js`: control-only declarations currently extracted by that script.

The HTML shell preloads the common runtime for all roles and provides a role preload for business/control. `src/main.jsx` loads the role script before the common runtime, then loads the scripts sequentially. This means there is already role-level extraction; adding a second runtime loader would duplicate responsibilities.

## Current extraction coverage

The current split script extracts only a small, explicit set of whole declarations:
- Control: `audit06`, moderation helpers, selected account-control functions, and `taxonomy13`.
- Business: `verify15`, `catalogTools13`, `merchantInbox12`, and `memberSearch16`.

It intentionally leaves route wrappers, shared state, top-level constants, and cross-role dependencies in source order. This is conservative and safer than moving arbitrary text ranges.

## Large shared hotspot: reference-ui.js

`reference-ui.js` is 75,402 source bytes (735 lines at this base). It contains several distinct domains in one file:

### Resident/discovery and shared presentation candidates
- Home feed, approved business photos, listing photos, directory state/page, offers feed/categories, resident store data, favorites, and directory navigation.
- Presentation/navigation functions such as `videoOpenDirectory`, `videoRememberDetail`, `videoMark`, `videoDecor`, `videoDialog`, and `videoMenuOpen`.

### Business-oriented API exports (candidate classification; not yet safe to extract)
- Business form/save/soft-delete/restore/manage APIs.
- Business item form/save APIs.
- Merchant demand and merchant search-interest APIs.
- Some listing/photo APIs are shared with resident-visible listings, so they must not be classified by filename or role name alone.

### Control/admin-oriented API exports (candidate classification; not yet safe to extract)
- Admin section visibility and admin read caches.
- Admin advertising, growth, broadcast, audience targeting, and campaign APIs.
- Some ad/listing/notification APIs have both public and admin call paths and must remain shared until their consumers are mapped.

### Cross-role/shared services
- Push registration/status/enable/disable, notice preferences and upload helpers, smart inbox and notice routing, auth/data-cache event listeners.
- These have cross-role or session lifecycle behavior and are not candidates for blanket role extraction.

The exported `window.nargis*` functions are compatibility contracts consumed by React components and classic pages. Moving an export requires a complete call-site search across all three applications, plus proof that it is only invoked after the corresponding role script is loaded.

## Navigation and DOM work

- `n02.js` through `n18.js` contain sequential route wrappers that capture the previous `route` and delegate when they do not own the current hash.
- `reference-ui.js`, `video-ui05.js`, and `n29-roles.js` add later route/presentation wrappers.
- `video-ui05.js` wraps both `route` and `setView`; presentation decoration can be requested after route handling and after successful view replacement.
- `n09.js` and `n29-roles.js` observe the full `#main` subtree. PR #37 proposes frame-coalescing their callbacks; it does not remove observers or change their coverage.
- React-owned route detection exists, but classic wrappers still need to preserve legacy routes and post-login/auth transitions.

## React consumer inventory (static source scan)

I scanned all 35 JavaScript/TypeScript source files under `src/` listed by the recursive Git tree at the base commit and matched the exported symbol names. This establishes direct React consumers, not all possible dynamic or string-based consumers.

### Resident-only React consumers observed
- `nargisHomeFeed`, `nargisOpenDirectory`, `nargisCachedVisibleSectionIds`, `nargisVisibleSectionIds`: `src/resident-home-workspace.jsx`.
- `nargisDirectorySelection`, `nargisDirectoryUpdate`, `nargisDirectoryFilters`, `nargisDirectorySpecialties`, `nargisCancelDirectoryPage`, `nargisDirectoryPage`: `src/resident-directory-workspace.jsx`.
- `nargisOffersFeed`, `nargisOfferCategories`: `src/resident-offers.jsx`.
- `nargisResidentStoreData`, `nargisStoreLoyalty`, `nargisJoinStoreLoyalty`, `nargisRecordStoreInteraction`, `nargisSaveFavorite`: `src/resident-store-workspace.jsx` and/or `src/resident-catalog-shared.jsx`.
- `nargisVisibleSectionIds`: also `src/resident-maintenance.jsx`.
- `nargisRecordSearchInterest`: `src/smart-ads-ui.jsx`; this is a resident discovery signal even though it belongs to the advertising/analytics domain.

### Business-only React consumers observed
- `nargisBusinessFormData`, `nargisSaveBusiness`, `nargisSoftDeleteBusiness`, `nargisRestoreBusiness`, `nargisBusinessManageFeed`, `nargisBusinessItemFormData`, `nargisSaveBusinessItem`: `src/business-workspace.jsx`.
- `nargisMerchantDemand`, `nargisMerchantSearchInterest`: `src/growth-v1.jsx` (merchant-side growth workflow).
- Listing-photo helpers are not safely business-only: `nargisListingPhotoV5` and `nargisSaveListingPhotoV5` have a resident/merchant shared listing lifecycle; `nargisPrepareListingPhotoV5` is consumed by both `src/listing-photo-v5.jsx` and `src/smart-ads-studio.jsx` / `src/growth-v1.jsx`.

### Control-only React consumers observed
- `nargisAdminSectionsFeed`, `nargisSetSectionVisibility`: `src/admin-sections.jsx`.
- `nargisAdsRead`, `nargisAdTargets`, `nargisAdSave`, `nargisAdDelete`: `src/ads-admin.jsx`.
- `nargisBroadcastRead`, `nargisNoticeTargets`, `nargisBroadcast`, `nargisNoticePermissionSet`, `nargisNoticeUpload`, `nargisNoticeImageUrl`: `src/broadcast-admin.jsx`.
- Growth administration functions: `src/growth-admin.jsx`; merchant-facing request/accept functions are in `src/growth-v1.jsx`, so the growth family is mixed-role.
- Smart Ads Studio control operations: `src/smart-ads-studio.jsx`; public/listing interaction operations also appear in `src/smart-ads-ui.jsx`, so the smart-ads family is mixed-role.
- `nargisAdminReadCacheGet`: `src/growth-common.jsx`.

### Cross-role or shell-lifecycle consumers observed
- Push offer/enable APIs are referenced by `src/main.jsx`; the runtime itself limits roles to resident/business. Do not move the push subsystem into one role chunk without tracing the full shell boot/auth lifecycle.
- Notification inbox and preference APIs support resident and business roles, while broadcast/permission management is control-only. Keep recipient and sender flows separated; the shared runtime currently owns both.
- `nargisApprovedBusinessPhoto` is referenced by `src/main.jsx` and is used by resident discovery UI; verify whether shell-level references make it common before extraction.
- `nargisRoleHomeFeed` is called through `src/role-home-feed.jsx` for both business and control roles. Its implementation branches by role and is therefore intentionally cross-role.

### Important negative finding

Several exports in `reference-ui.js` did not appear in this 35-file React-source scan. That is **not evidence they are unused**: they may be called by legacy pages, referenced through dynamic property access, invoked from event handlers, or used by shell code not represented as a direct identifier in these files. Do not delete or relocate them based on this scan alone.

## Legacy observer and event-listener inventory

A static scan of the 19 runtime files (excluding the separately inventoried `reference-ui.js`) found these persistent DOM-observation hotspots on the current main branch:

- `n09.js`: one `IntersectionObserver` for lazy-loading visible business/post photos, plus one `MutationObserver` watching all child-list changes under `#main`. The mutation callback re-scans photo targets, releases detached nodes, and schedules queued photo fetches. This observer is functionally justified by legacy HTML rendering; removing it would break photo hydration unless replaced with explicit route-level registration.
- `scripts/n29-roles.js`: one `MutationObserver` watching all child-list changes under `#main` and calling `decorate()`. This is a broad observer and is a candidate for narrower observation or explicit decoration hooks, but only after every legacy renderer and route transition is mapped. PR #37 proposes coalescing this callback once per animation frame; it does not narrow the observed subtree.
- `app.js`: one global `hashchange` listener calls the legacy `route()`, then scrolls to top and focuses `#main`. PR #33 proposes skipping this legacy work for React-owned routes while preserving legacy route behavior. Main is unchanged until merge.
- `n02.js`: temporary `visibilitychange` and `pageshow` listeners exist only during the Google sign-in redirect flow; the local cleanup removes both. These are not permanent per-navigation observers.
- The scan did not find persistent `ResizeObserver` or `scroll` listeners in the remaining legacy source files. This is a static pattern scan, not proof that listeners are absent when attached through aliases or helper abstractions.

## Observer conclusions

The two broad `#main` subtree MutationObservers are the clearest recurring DOM-work hotspots. They are not safe to delete as generic cleanup: one hydrates photo cards and the other decorates role UI. A future optimization should replace broad subtree rescans with targeted registration or filtered MutationRecords, then verify that dynamic legacy forms, auth transitions, photo hydration, and role decorations still work. No such behavioral rewrite is included in this audit.

## Updated next extraction candidates

The cleanest *potential* first candidates are the admin-only section-management APIs (`nargisAdminSectionsFeed`, `nargisSetSectionVisibility`) and the merchant-only business CRUD APIs (`nargisBusinessFormData`, `nargisSaveBusiness`, `nargisSoftDeleteBusiness`, `nargisRestoreBusiness`, `nargisBusinessManageFeed`, `nargisBusinessItemFormData`, `nargisSaveBusinessItem`). They have clear React consumer files, but extraction is still blocked on proving their helper/state dependency closure and checking legacy callsites. Do not change `legacy-role-split.mjs` until that closure is established.

## Safe next steps

1. Build a symbol/call-site inventory for the `window.nargis*` exports in `reference-ui.js`, including consumers in `apps/resident`, `apps/business`, `apps/control`, and legacy modules.
2. Mark each export as resident-only, business-only, control-only, cross-role, or unresolved. Do not move unresolved or cross-role exports.
3. Trace top-level state/constants and helper dependencies for any proposed extraction. Only whole declarations with explicit dependency closure should be added to `legacy-role-split.mjs`.
4. Measure emitted common/business/control JS and gzip/Brotli output after each extraction using the existing Vite PERF V7 logs. Raw source bytes alone are not a transfer metric.
5. After a candidate extraction, run build and role-specific browser checks before considering merge.

## Explicitly not done

- No runtime source changed in this audit branch.
- No files were deleted and no compatibility exports were removed.
- No build, tests, browser profiling, or visual regression was run.
- No PR was merged and no deployment was made.
- No Supabase, database, environment, secret, or production resource was accessed or modified.
- Splash screen implementation and timing remain out of scope.
