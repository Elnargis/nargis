# NARGIS performance repair — checkpoint

## Scope
- Branch: `work/nargis-performance-repair-v1`
- Supabase Staging: `tvjghotcgsdzafnkeudn`
- Supabase Production `bgvexegmjzzwjnovikqx` was not accessed or modified.
- No Cloudflare configuration or deployment was changed.

## Observed incident window
- Window: 2026-12-11 14:10–14:45 UTC.
- PostgreSQL logs showed 19 `statement timeout` events in the 24-hour sample, clustered in this window:
  - 12 requests to `ad_campaigns_v1`
  - 2 to `admin_queue_counts`
  - 2 to `listing_photos_v5`
  - 2 to `entity_photos`
  - 1 to `businesses`
- Edge logs showed cross-endpoint latency spikes, not a single slow table:
  - `businesses`: max 18,448 ms
  - `ad_campaigns_v1`: max 14,950 ms
  - `smart_notice_inbox_v1`: max 13,555 ms
  - `auth/v1/user`: max 10,022 ms
  - `admin_queue_counts`: max 10,034 ms
- No lock waiters were present at the later live snapshot. PgBouncer logs showed routine hourly server-lifetime recycling, not pool-exhaustion errors.
- `ad_campaigns_v1` query plan under anon role used `ad_campaigns_v1_live_idx`, completed in about 0.15 ms on the empty staging table. This does not reproduce the timeout incident and does not justify adding an index.
- Latest 30-minute log window had 0 new statement timeouts; no user edge traffic was present in that window. Therefore the 19-event burst cannot yet be declared fixed or attributed to a single SQL plan.

## Confirmed application inefficiency
- `api.user()` issued a new `GET /auth/v1/user` for every caller even when multiple route handlers asked for the same verified identity at once.
- Added a 10-second, token/session-epoch keyed cache plus in-flight request coalescing. Cache is cleared whenever the auth session changes; protected data operations continue to be authorized by RLS/session checks.

## Database fast path
- Added `nargis_private.admin_queue_counts_fast_v1()`, a private SECURITY DEFINER helper with fixed empty search_path.
- It checks the current user, active session/account guard, and admin membership before counting; the public `admin_queue_counts()` remains SECURITY INVOKER and calls the private helper.
- The helper is not executable by anon and the private schema is not usable by anon.
- Before: admin `admin_queue_counts()` EXPLAIN ANALYZE measured 166.96 ms and 2,972 shared buffer hits.
- After: same admin-role EXPLAIN ANALYZE measured 14.31 ms and 2,525 shared buffer hits (about 91% lower elapsed time in this sample).
- Result contract preserved: 12 queue categories, all zero in the current staging fixture.

## Role/security verification
- Admin with valid session: 12 queue rows returned.
- Owner/non-admin: zero rows.
- Ordinary authenticated/non-admin: zero rows.
- Admin with invalid session: zero rows.
- anon cannot execute the private helper; authenticated can execute it through the public wrapper.
- No new table grants or broad public access were added.

## Remaining validation
- The app-side auth cache and full regression suite must pass CI.
- The original 19 timeouts were a historical burst across multiple services. The last 30-minute sample showed no new timeouts, but there is no live request traffic in that window, so the incident is not yet closed.
- Re-run the performance log window under controlled app traffic after the branch change. Do not deploy or change Cloudflare without separate approval.
