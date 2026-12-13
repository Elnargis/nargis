# NARGIS Performance Audit & Optimization Report

**Scope:** Resident, Business, and Control PWAs  
**Base:** `main` at `97285978ed56b444b006eda13e18eee478765eb6`  
**Working branch:** `work/nargis-performance-optimization-v1`  
**Pull request:** #14 (draft; not merged)  
**Database target:** isolated `nargis-phone-staging` only

## 1. Detected architecture

- React 19 + Vite 7; three independent Arabic RTL PWA entry points.
- Shared React shell plus progressively integrated classic JavaScript runtime.
- Supabase PostgreSQL 17 accessed from the browser through Supabase REST/RPC.
- Cloudflare Pages for static delivery and edge distribution.
- Node's built-in test runner plus Playwright browser tests.
- No self-hosted API server or AI chat/generation service was found.

## 2. Bottlenecks and findings

### Confirmed gaps addressed

1. `_headers` had no explicit long-lived browser cache policy for Vite's content-hashed `/build/*` chunks or stable public assets. The service worker already cached a static shell, but explicit browser caching was missing.
2. The three HTML entry points preconnected to Google Fonts, while the inspected CSS uses system fonts and contains no Google Fonts stylesheet import. Those connection hints were unnecessary.
3. Shared category illustration images did not request native lazy loading, unlike approved business photos and several home images.
4. The resident business-card favorite action waited for the network before showing the saved state.

### Existing optimizations confirmed; not reimplemented

- Route and role splitting through `React.lazy` and Suspense.
- Loading skeletons for directory results and role home feeds.
- WebP illustrations and IntersectionObserver/native lazy loading for approved business photos.
- Directory search debounce (180 ms), 24-item pages with a 25th-row lookahead, and bounded result windows.
- Identity-scoped GET caching, in-flight GET deduplication, read-only RPC memoization, cache invalidation on auth/write changes, guarded retries, and request timeouts.
- Parallel reads for independent profile/business and multi-feed requests.
- Batched approved-business photo lookup and batched admin aggregate reads.

### Not applicable or intentionally deferred

- **Redis / app-level connection pool:** no self-hosted API server exists; browser clients use Supabase REST. Supabase manages its own database connection layer.
- **AI streaming:** no AI chat or text-generation endpoint was found.
- **Virtualized lists:** current directory and catalog feeds are paginated and capped at 24 visible rows.
- **SSR:** the product is three authenticated/hash-routed PWAs; no SEO requirement was evidenced that justifies introducing SSR into these app shells.
- **Image conversion:** shipped editorial/category illustrations are already WebP. User-submitted base64 media needs a separate storage/transform design before changing the upload pipeline.
- **Background queue expansion:** the database already contains push job infrastructure and has `pg_cron` / `pg_net`; no evidence justified introducing another queue in this pass.
- **OpenTelemetry:** there is no server/Worker instrumentation pipeline in this change. Add OTel when a server-side service is introduced; use Cloudflare Web Analytics plus Web Vitals RUM for the current static PWAs.
- **Horizontal scaling / co-location:** Cloudflare Pages is edge-distributed; Supabase currently reports `eu-west-1`. There is no separately hosted API to co-locate. Revisit database region only after measuring real user latency, since moving a live database is a migration project.

## 3. Exact changes made

### UX and loading
- Added `loading="lazy"` and retained `decoding="async"` on shared category artwork.
- Changed favorite save to optimistic UI: the heart updates immediately; signed-out, invalid, or failed responses roll the state back and show the existing error feedback.
- Kept existing route skeletons and role-home loading states.

### API and frontend
- Preserved the existing 180 ms search debounce, pagination, request deduplication, and bounded request timeouts; no duplicate implementations were added.
- Removed unused Google Fonts preconnects from `index.html`, `business.html`, and `control.html`.

### Delivery and caching
- `/build/*`: `public, max-age=31536000, immutable` for Vite content-hashed assets.
- Versioned `legacy-runtime.js`, `legacy-business.js`, and `legacy-control.js`: one-year immutable caching; their URLs include a SHA-256 version query.
- `/assets/*`: one-day browser cache with seven-day stale-while-revalidate.
- Root and HTML entry points revalidate; service worker remains no-cache/no-store; boot scripts revalidate.
- Cloudflare Pages remains the CDN/edge delivery layer. No production Pages settings or deployment targets were changed.

### Database
Added and applied migration `20261213003021_nargis_merchant_feed_composite_indexes_v1.sql` to isolated staging:

- `businesses(owner_id, created_at DESC, id DESC)`
- `catalog_items(business_id, created_at DESC, id DESC)`
- `offers(business_id, created_at DESC, id DESC)`

These match the actual owner/merchant feed filters and ordering. Existing single-column indexes were retained; no index was dropped without production query evidence.

Staging verification confirmed all three indexes exist. The staging sample is very small (3 businesses, 3 catalog items, 1 offer), so it cannot support a meaningful latency or query-plan benchmark.

## 4. Before vs. after

| Area | Before | After | Evidence / expected effect |
|---|---|---|---|
| Hashed JS/CSS browser cache | No explicit long-lived policy | 1 year, immutable | Repeat visits can reuse unchanged versioned assets without downloading them again |
| Stable public assets | No explicit bounded browser policy | 1 day + stale revalidation | Fewer repeat transfers while allowing updated stable-name images |
| HTML / service worker | Service worker no-cache existed; entry policy not explicit | Explicit revalidation | Avoids stale app shell after deployment |
| Category images | No native lazy attribute | Native lazy + async decode | Offscreen illustrations are deferred until near viewport |
| Favorite interaction | State updated after API response | Immediate optimistic state + rollback | Perceived interaction delay removed; server latency unchanged |
| Merchant feeds | Single-column indexes for owner/business lookup | Composite filter + sort indexes | Avoids a separate sort for matching feed query shapes as data grows; not benchmarked |
| Google Fonts hints | Two unused preconnects per entry point | Removed from all three entries | Avoids unnecessary DNS/TLS connection work |

**No measured Core Web Vitals, request timings, or production query timings are available in this pass.** No numeric speedup is claimed. Actual gains must be measured on representative devices and realistic data before/after rollout.

## 5. Validation status

- Static source assertions for cache policies, font hint removal, optimistic state/rollback, lazy image loading, search debounce, and migration contents: passed.
- Syntax compilation of the three new Node test files: passed.
- Staging migration: applied successfully; all three indexes verified.
- Full `npm test`: not executed in this environment.
- `npm run build`: not executed in this environment.
- GitHub Actions status for the PR head currently reports no status checks.
- Cloudflare preview deployment was not run; existing Pages projects have preview deployments disabled. No production deployment was attempted.

## 6. Release checklist

- [ ] Run `npm ci && npm test`.
- [ ] Run the isolated staging build with the repository's explicit `NARGIS_PHONE_STAGING=1` configuration.
- [ ] Run the full Playwright suite at 360 px and 390 px viewport widths.
- [ ] Verify `Cache-Control` on a real Cloudflare preview response for HTML, `/build/*`, `/assets/*`, and versioned legacy runtime URLs.
- [ ] Confirm browser cache hits on a warm repeat visit and compare transferred bytes.
- [ ] Test on Slow 4G and Fast 3G, with CPU throttling at 4x and 6x.
- [ ] Capture LCP, INP, CLS, FCP, and TTFB on low-end Android devices.
- [ ] Benchmark the three merchant feed queries against realistic staging data with `EXPLAIN (ANALYZE, BUFFERS)`.
- [ ] Compare Supabase query latency and request diagnostics before/after with the same workload.
- [ ] Review the draft PR before any merge or production rollout.

## 7. Recommended next steps

1. Get a runnable CI/build environment and close all test/build failures.
2. Validate response headers and repeat-visit transfer sizes on a preview deployment.
3. Seed representative synthetic staging data and measure the composite feed indexes.
4. Add privacy-safe Web Vitals RUM (Cloudflare Web Analytics or a small first-party endpoint) before setting numeric performance targets.
5. Only then decide whether any additional caching, query, or infrastructure work is justified.
