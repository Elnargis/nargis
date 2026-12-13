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

### Controlled before/after browser benchmark

GitHub Actions run `49047439114` compared the PR build against `main` on the same runner. Each role/variant was loaded three times and the median was used.

Conditions: 360×800 viewport, simulated 4G (80 ms latency, 200 KiB/s download, 94 KiB/s upload), 4× CPU slowdown, service workers disabled, Supabase and external fonts blocked. This isolates cold frontend startup; it does not model Cloudflare edge caching or database latency.

| App | React shell main → branch | Legacy ready main → branch | Transfer bytes main → branch |
|---|---:|---:|---:|
| Resident | 1,044.7 → 1,043.9 ms (-0.1%) | 1,428.6 → 1,426.0 ms (-0.2%) | 874,379 → 874,406 (0.0%) |
| Business | 999.4 → 1,003.8 ms (+0.4%) | 1,340.5 → 1,338.5 ms (-0.1%) | 815,571 → 815,586 (0.0%) |
| Control | 1,010.0 → 1,016.7 ms (+0.7%) | 1,352.7 → 1,353.0 ms (0.0%) | 822,746 → 822,761 (0.0%) |

**Interpretation:** cold-start timings and transfer sizes are effectively unchanged and within run-to-run noise. This is expected: the main delivery optimization is long-lived browser caching for repeat visits, while this benchmark deliberately uses a no-store local static server and measures cold loads. It would be misleading to claim a cold-load speedup from these results.

### Throttled role checks

The Chromium role checks also ran with 4G and 4× CPU slowdown:

- Resident primary cards: 2,312.8 ms; delayed rating response caused 0 px card-height change.
- Business primary data visible: 2,308.7 ms; feed-to-visible interval 683 ms.
- Control dashboard data visible: 2,386.5 ms; feed execution 350.3 ms; repeated-open maximum 137 ms.
- Authenticated resident cold home: 5 core data requests, one auth verification, and one batched photo request.
- Role-specific chunks loaded only for their owning app; directory/store/maintenance/offers remained deferred until their routes were opened.

These are controlled CI-browser measurements, not field Core Web Vitals from physical Android devices. Supabase requests were mocked/blocked in the browser scenarios, so no backend query latency or index speedup is claimed.

## 5. Validation status

- `npm ci`: passed in GitHub Actions.
- Isolated main baseline build and performance-branch build: both passed.
- `npm test`: **306 passed, 0 failed**.
- Chromium shell/legacy readiness, resident recovery, business startup, role chunk isolation, CSS profiling, and admin data startup: passed for all three apps.
- Main-vs-branch before/after benchmark under simulated 4G and 4× CPU: passed; results are recorded above and in the GitHub Actions job summary.
- Staging migration: applied successfully; all three composite indexes verified.
- The authenticated cold-home budget test now treats the single batched photo request separately from the five core data reads; the corrected browser suite passed.
- Cloudflare preview deployment was not run because the linked Pages projects have preview deployments disabled. No production deployment or production configuration change was attempted.

## 6. Release checklist

- [x] Run `npm ci && npm test` in GitHub Actions (306/306 tests passed).
- [x] Run isolated main and performance-branch builds.
- [x] Run the three-app Chromium suite under simulated 4G and 4× CPU.
- [x] Compare main and performance branch cold startup using three samples per role.
- [ ] Verify `Cache-Control` on a real Cloudflare preview response for HTML, `/build/*`, `/assets/*`, and versioned legacy runtime URLs.
- [ ] Confirm browser cache hits on a warm repeat visit and compare transferred bytes through Cloudflare.
- [ ] Capture LCP, INP, CLS, FCP, and TTFB on low-end Android devices.
- [ ] Benchmark the three merchant feed queries against realistic staging data with `EXPLAIN (ANALYZE, BUFFERS)`.
- [ ] Compare Supabase query latency and request diagnostics before/after with the same workload.
- [ ] Review the draft PR before any merge or production rollout.

## 7. Recommended next steps

1. Enable an isolated Cloudflare preview (with explicit approval) to verify the actual edge headers and warm-cache hit behavior; do not change production settings.
2. Seed representative synthetic staging data and measure the composite feed indexes with query plans and realistic read volume.
3. Add privacy-safe Web Vitals RUM before setting field-performance targets.
4. Reassess further caching or infrastructure work only after those measurements.
