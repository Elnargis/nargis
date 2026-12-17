# Notification and Push Runtime Ownership Audit

## Scope

Static source audit on the stacked runtime branch after PR #42
(`8b06aafd31147aeb7d4c686ee436b7a40cd9649d`).

Reviewed:
- All 20 files in the configured legacy runtime source sequence.
- All 35 JavaScript/TypeScript files under `src/`.
- `sw.js`, the Smart Push Edge Function, role entry HTML files, and focused inbox/Push tests and acceptance scripts.
- The role splitter's current extraction boundaries.

This is a static ownership review. No tests, build, browser run, hosted service call, database operation, or deployment was performed.

## Ownership confirmed

| API / area | Current owner | Evidence and decision |
|---|---|---|
| `nargisBroadcastRead`, `nargisNoticeTargets`, `nargisBroadcast` | Control-only | Consumed by `src/broadcast-admin.jsx`; already assigned to the control bundle by PR #39. Keep there. |
| `nargisNoticePermissionSet`, `nargisNoticeUpload` | Control-only | Consumed by the admin broadcast UI; already assigned to control by PR #39. Keep there. |
| `nargisNoticeImageUrl` | Shared | Used by the legacy `n13.js` notices route and by `src/broadcast-admin.jsx` to render campaign images. Do not move to control. |
| `nargisSmartInbox`, `nargisSmartNoticeRead` | Resident + business | The shared unread calculation and the legacy notices route consume the inbox/read APIs. The inbox filters by the active role and recipient. Keep common. |
| `nargisSmartNoticeOpen` | Resident + business | Validates the active role against resident/business before opening a notice; participates in deep-link handling. Keep common. |
| `nargisNoticeDestinationV3` | All roles | Contains separate allowlists for resident, business, and control destinations; the Service Worker has corresponding role-specific destination validation. Keep common. |
| `nargisFocusNoticeV2` | Shared legacy notices route | Called by the legacy notices route after rendering. Keep with the common notices route. |
| `nargisPushOfferState`, `nargisEnablePush` | Resident + business | Used by the shared React `PushOffer` component in `src/main.jsx`; role checks explicitly allow resident/business only. Keep common. |
| `nargisSyncPushRegistration` | Resident + business | Called internally by Push enablement, auth-change reconciliation, and boot reconciliation. Keep with the shared Push lifecycle. |
| `nargisPushStatus` | Shared Push API / acceptance contract | The focused Push bridge browser acceptance script calls it to verify a linked subscription. It is not currently called by the React shell, but is not a safe deletion candidate. |
| Service Worker Push receiver and click routing | Role-aware PWA infrastructure | `sw.js` receives Push independently of the in-app inbox, validates destinations per role, focuses/navigates only same-origin clients, and falls back to opening the role app. Do not split this behavior without a separate end-to-end review. |
| Smart Push Edge Function | Server-side delivery | Claims queued jobs, validates endpoints and payload fields, sends web-push, and records delivery results. It is independent of client role-bundle extraction. No changes proposed. |

## Orphaned API candidates — not removed

The following names have declarations in the shared legacy runtime, but no direct consumer was found in the 35 React source files or the 20 configured legacy runtime files reviewed:

- `nargisNoticePreferencesRead`
- `nargisNoticePreferencesSave`
- `nargisDisablePush`

The inbox UI contract test explicitly prevents preference/settings controls from appearing inside the inbox route. That does not prove the global APIs are dead: they may be retained for compatibility, future account settings, or an external integration. They remain candidates for a separate compatibility review, not approved deletion.

`nargisPushStatus` is also not called by the React shell, but it is referenced by `scripts/v10-push-bridge-browser.cjs`; it is therefore retained.

## Consent and authorization boundary

- Campaign creation and sending remain administration-only through the control-owned broadcast APIs and server-side authorization.
- Resident/business inbox and Push registration are self-service role-scoped paths, not campaign-sending capabilities.
- Marketing consent enforcement belongs to the server-side campaign/recipient policy. This audit did not alter consent storage, RPCs, schema, or delivery behavior.
- The existence of preference read/save wrappers does not establish that a user-facing preference screen currently consumes them. That UI/product gap requires a separate decision; this audit does not add or remove settings.

## Outcome

No additional notification or Push API was moved or deleted in this pass. PR #39 already contains the safe control-only campaign/permission extraction. The remaining client APIs are cross-role or role-aware shared infrastructure, while the three orphaned wrappers remain unresolved compatibility candidates.

## Safety

- No database, Supabase project, migration, environment variable, secret, Worker, Service Worker, or production deployment was changed.
- No Push notification was sent.
- No Splash or startup behavior was changed.
- No tests or build were run, per the current instruction to defer testing.
