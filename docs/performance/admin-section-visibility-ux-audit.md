# Admin section visibility feedback audit

## Finding
The section visibility RPC and the subsequent section/audit feed refresh were handled in one try/catch. If the visibility mutation succeeded but the refresh failed, the UI could display a generic save failure even though the section had already changed. This made the result ambiguous and could encourage an unnecessary repeated action.

## Changes
- Separate the mutation result from the subsequent feed refresh.
- Reflect the confirmed saved visibility in the local section list immediately after the mutation succeeds.
- Report a successful save distinctly from a failed audit/list refresh.
- Lock further visibility changes while the refreshed section revision is unavailable, avoiding a second mutation with a stale revision.
- Provide an explicit refresh action to reload section state and audit history after a refresh failure.
- Expose the in-progress state through button text, `aria-busy`, `aria-describedby`, and a live status message.
- Keep direct toggling without a confirmation modal; the operation is reversible and does not delete section data.
- Preserve the existing revision-aware RPC, audit history, authorization checks, and server-side behavior.

## Verification limits
- 12/12 static source checks passed after re-fetching the updated component and stylesheet.
- No tests, build, browser profiling, visual regression, screen-reader automation, or live RPC calls were run, per instruction.
- No database, production data, environment, secrets, Cloudflare settings, merge, or deployment changes.
- No changes to the splash screen or brand identity.
