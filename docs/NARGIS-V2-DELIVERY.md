# NARGIS V2 — delivery checkpoint

## Current checkpoint

- Branch: `work/nargis-reference-ui`
- Current deployed checkpoint before this change: `d32f830762a8771dfe37d59383874e727ca4482f`
- Starting commit: `a3bcf36d454a0dbdba11bc5ed6e79d757326eb25`
- Stack: React 19 + Vite, three independent Arabic RTL PWA entries.
- Development database: the seven N12–N17 migrations are applied. Keep the canonical SQL files under `supabase/migrations/`; never replay them. Duplicate pending copies were removed in the cleanup that follows this checkpoint.

## Integrated screens

- **النرجس:** home, directory/search, offers, and activity details with public products, offers, consented contact links, pagination, and real interaction recording.
- **النرجس بيزنس:** activity dashboard and submission, product/service/offer management, owner-scoped 30-day interaction metrics.
- **إدارة النرجس:** authenticated dashboard with live moderation counts and direct links to the existing review queues.
- Existing resident community, account, authentication, moderation, privacy, and lifecycle screens continue through the established data and route modules while migration to React proceeds.

## Evidence

- Last verified code checkpoint before cleanup: `a3bcf36d454a0dbdba11bc5ed6e79d757326eb25`.
- Starting checkpoint passed 91/91 tests, the Vite production build, and GitHub Actions run #19.
- Cleanup verification: `npm test` passed 91/91; `npm run build` passed; `node --check` passed for built backend, role layer, service worker, and bundle; `bash -n scripts/n21-rehearse.sh` and `git diff --check` passed.

## Current cleanup

- Removed three provisional SVG crops with no runtime references; retained the current WebP illustrations and the three apps’ logo, icon, maskable, and splash assets.
- Removed duplicate `supabase/pending/` migration copies. The canonical applied migration history is untouched.
- Removed the legacy N26–N28 static preview pipeline and its preview-only guard/backend files; current CI is the N29 React/Vite pipeline.
- Removed obsolete backup/fingerprint scripts explicitly superseded by N25.
- Updated the isolated PostgreSQL rehearsal to use the canonical 16-file schema only; it no longer stages/replays the seven applied migration copies. The rehearsal itself was not run in this environment.
- Updated the N16 lifecycle test to read the canonical applied migration.
- Updated route comments and the README so the old backup/migration gate is not presented as current.

## Release status

Three independent Cloudflare Pages development preview aliases are deployed from the work branch:

- Resident: `https://nargis-resident.nargis-dev-preview.pages.dev/`
- Business: `https://nargis-business.nargis-dev-preview.pages.dev/business`
- Control: `https://nargis-control.nargis-dev-preview.pages.dev/control`

Most recent preview browser checks verified role entry screens, internal hash navigation, refresh on those routes, and login gates without an authenticated session. Build and source suite passed 91/91 before this privacy fix; current verification passes 92/92 and a fresh Vite build. The community post detail now exposes contact actions only when the author explicitly consented and a phone exists.

No production or main-branch changes. No database mutation, migration replay, or paid service was used. Full authenticated business-to-control-to-resident acceptance, PWA installation, real session testing, and broad visual comparison remain open. Do not assign a weighted completion percentage until those checks are evidenced.
