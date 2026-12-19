# G01 — Server-managed authentication sessions

## Status

Approved for implementation on an isolated Git branch and Staging only. No Cloudflare resources, bindings, secrets, Supabase objects, production settings, or deployments are created or changed by this change set.

## Current exposure

The browser runtime in `backend.js` persists the Supabase access token, refresh token, expiry, and user object under `nargis-session-v2` in `localStorage`. It also performs password sign-in, PKCE exchange, refresh, logout, recovery, MFA, authenticated REST/RPC requests, and Storage uploads directly from the browser. Moving only the login call would therefore leave authenticated credentials exposed in other client paths.

## Target design

- Keep the three Pages origins independent: `elnargis.pages.dev`, `nargis-business.pages.dev`, and `nargis-admin.pages.dev`.
- Deploy the same BFF contract independently to each Pages project. Each project must have its own session-store binding/database and its own secrets; never share a session cookie or session record across app origins.
- Use a cryptographically random opaque session identifier in a host-only `__Host-nargis_session` cookie with `HttpOnly; Secure; Path=/; SameSite=Lax`. Never put access or refresh tokens in browser-readable storage, URLs, or JSON responses.
- Keep Supabase access/refresh tokens only in the server-side session store. Refresh under a per-session concurrency lock/transaction, rotate refresh tokens atomically, and invalidate the session on definitive revocation.
- Enforce exact configured-origin checks on state-changing requests. Use a session-bound CSRF token for browser writes; reject missing, mismatched, or untrusted origins.
- Forward the user's Supabase JWT to PostgREST, RPC, Auth MFA, and Storage from the BFF so existing Supabase RLS and user-level authorization remain authoritative. Do not use a service-role key to impersonate users or bypass RLS.
- Preserve unauthenticated allowlisted reads, health checks, and startup diagnostics as explicitly public server-side paths. Do not attach a user session to these requests.
- Handle Google OAuth PKCE server-side: create and retain the verifier/state, validate callback state and the exact app origin, exchange the code on the server, then issue the opaque cookie. Keep the three callback URLs role-local.
- Handle signup confirmation and password recovery callbacks without exposing tokens in the SPA URL or JavaScript. Preserve current user-facing confirmation and recovery semantics.
- Preserve MFA enrollment, challenge, verification, AAL2 token adoption, and pending-factor removal through authenticated BFF routes.

## Storage contract

The initial implementation targets a D1 binding named `AUTH_SESSIONS` in each isolated Pages project. This is an implementation dependency, not a resource created by this branch. The staging rollout is blocked until each Staging Pages project has a separately provisioned D1 database, binding, and server-side Supabase configuration. No Production binding is to be added.

The schema is intentionally minimal: opaque session ID, encrypted-at-rest provider tokens as managed by the database platform, token expiry, timestamps, and a revocation marker. OAuth state/verifier records must be single-use and short-lived. Expired/revoked rows require bounded cleanup.

## Migration sequence

1. Add the session-store schema and server-side session primitives with deterministic unit tests.
2. Add BFF handlers for session bootstrap, password auth, OAuth PKCE, refresh, logout, confirmation, and recovery.
3. Move REST/RPC and Storage calls behind the BFF while preserving public allowlists and RLS.
4. Move MFA routes and test AAL1/AAL2 transitions.
5. Remove browser token persistence and direct authenticated Supabase calls only after every consumer is migrated.
6. Validate all three origins independently in isolated Staging, including cookie attributes, CSRF rejection, OAuth callbacks, token rotation races, logout, recovery, MFA, REST/RPC, and image upload.
7. Keep PR #110 open until its health-check path is verified against the new public BFF route and the combined branch is reviewed.

## Non-goals and safety boundaries

- No merge, production deployment, or Production configuration changes.
- No Supabase schema/data changes.
- No service-role key in browser code or in the BFF.
- No cross-subdomain/domain-wide session cookie.
- No client-side encryption of browser storage as a substitute for HttpOnly cookies.
- No claim of completion until browser-level tests demonstrate that access/refresh tokens are absent from localStorage, sessionStorage, URLs, and JavaScript-visible responses.
