# Admin activity name search

Date: 2026-12-17
Branch: `work/nargis-admin-moderation-business-name-search-v1`
Base: `work/nargis-directory-result-identity-v1`

## Finding

The admin moderation route `#moderate/businesses/{status}/{page}` listed activities by creation date and status, but offered no name search. A separate legacy control screen already had a broader search, but it was not the same workflow as activity moderation.

## Implemented

- Added a name-only search field to the activities moderation list.
- Uses the existing `businesses.name` column with a case-insensitive partial match (`ilike`).
- Search is scoped only to the activities moderation route; other moderation entity lists are unchanged.
- Keeps the query in the route so status chips and previous/next pagination retain the search.
- Provides a clear-search action and a search-specific no-results message.
- Normalizes and bounds input to 80 characters before using it in the filter.

## Preserved

- Existing moderation status filters, ordering, page size, review cards, review revision checks, decision confirmation, and reason requirements.
- Existing admin authorization checks and write flow.
- No database/schema/RPC changes; this uses the existing business name field and existing read path.
- Brand identity, logo, and splash screen.

## Verification limits

- Focused static source assertions and post-write re-fetch only.
- No tests, build, browser profiling, visual regression, or screen-reader automation.
- No live database/RPC calls, production data changes, secrets, environment variables, Cloudflare changes, merge, or deployment.
