# Nargis V2 — React and Vite

The current development branch builds three separate Arabic RTL PWA entry points from a shared React/Vite shell:

- `index.html` — النرجس (residents)
- `business.html` — النرجس بيزنس (shops, professionals, food and home businesses)
- `control.html` — إدارة النرجس (moderation and administration)

Run `npm ci`, `npm run dev`, or `npm run build`. Build output is `dist/`. The existing Supabase authorization, business flows, moderation, community posts, search, recovery, and session logic is retained while the presentation shell and role entry points move to React. The route-level screens are still progressively integrated from the existing classic JavaScript modules; the V2 build is not evidence that every route has been rewritten in React or accepted end to end.

The shared design uses Tajawal, Arabic-first layouts, six primary discovery shortcuts, role-specific Nargis flower branding, responsive WebP editorial illustrations, and distinct PWA manifests/icons. No shopping cart, checkout, payment, order management, delivery fleet, or sales commission is included. Sample businesses remain explicitly labelled as examples and are not database records.

Service worker shell caching is public static content only. Supabase requests and private account data are not cached. The three route paths use separate app IDs and role-aware menus but share the existing development backend. Admin access still depends on existing server-side membership/invitation checks.

## Historical notes and current state

Older N01–N19 documents are retained as project history, not as current build or release instructions. Their migration and backup gates describe an earlier checkpoint and are superseded by the current development state.

N12–N17 are already applied in the development database. Their canonical, timestamped migration files remain under `supabase/migrations/`; duplicate `supabase/pending/` copies were removed to prevent accidental replay. Do not rerun those migrations. No database changes were made during the current cleanup.

Current V2 progress, verification evidence, and remaining release blockers are tracked in [docs/NARGIS-V2-DELIVERY.md](docs/NARGIS-V2-DELIVERY.md). Build and test the current React/Vite app with `npm run build` and `npm test`.

## Cleanup V4 distribution

Classic modules remain source files and are concatenated in their existing order into `legacy-runtime.js`. The V4 static build no longer publishes the 19 duplicate standalone JavaScript files. `scripts/cleanup-v4-build-size.cjs` verifies the distribution contract. The three React entry points, offline cache and isolated backend remain unchanged.
