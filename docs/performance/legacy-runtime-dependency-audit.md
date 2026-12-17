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
