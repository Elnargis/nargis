# Resident directory result identity audit

Date: 2026-12-17
Branch: `work/nargis-directory-result-identity-v1`
Base: `work/nargis-resident-discovery-ux-v1`

## Findings

- Directory result reuse was keyed only by the text query. Changing category, sort order, page, or region while keeping the same query could leave the previous result set visible as if it were still current while the new request was pending. If the new request failed, the stale set could also be retained as the apparent fallback.
- The specialty picker concatenated specialty taxonomy rows and non-primary category rows without a stable-ID deduplication pass. If both sources contained the same ID, users could see duplicate choices.

## Changes

- Introduced a complete request identity based on query, category, sort, page, and region.
- Retain stale-while-refresh behavior only when the full request identity matches; otherwise show the loading state until the new request resolves.
- Keep the last-known result set on refresh failure only when it belongs to the exact same request identity.
- Deduplicate specialty choices by stable ID before applying the specialty search filter.

## Preserved

- Query debounce, cancellation, search-interest tracking, pagination, sorting, region selection, existing RPC parameters, and all result card/navigation behavior.
- Existing visual identity, logo, and splash screen.

## Verification limits

- Static source assertions and post-write file re-fetch only.
- No tests, build, browser profiling, visual regression, or screen-reader automation.
- No live database/RPC calls, schema changes, production data, secrets, environment variables, Cloudflare changes, merge, or deployment.
