# Admin dashboard information architecture audit

## Scope
This change reorganizes only the React control-home dashboard shortcuts. It does not alter route destinations, queue counts, authorization, moderation actions, or backend behavior.

## Findings
- The dashboard displayed the promotion-request and campaign-review destinations twice: once in a prominent two-card row and again in the general shortcut list.
- Eleven general shortcuts were rendered as one undifferentiated block, increasing scan effort and making related tasks harder to locate.
- The moderation queue is distinct from these management destinations and remains unchanged; its links and live counts continue to be rendered from `controlLinks`.

## Changes
- Removed the duplicate two-card promotion row. The two destinations remain available exactly once in the grouped shortcuts.
- Grouped the eleven shortcuts into four task-oriented sections: account/business setup, content quality, advertising/communications, and follow-up/account.
- Preserved every shortcut href and label, including the existing legacy route hashes.
- Added visible section headings, accessible `aria-labelledby` relationships, keyboard focus styling, and a single-column mobile layout.
- Removed the now-unused `.control-ad-review-actions` CSS rules.

## UX rationale
Admins can scan by task category rather than interpreting one long flat shortcut list. Removing the duplicated destinations reduces repetition without removing capabilities. The existing moderation queue remains the primary work queue, while grouped shortcuts remain secondary navigation.

## Verification limits
- Static source checks only: all 11 original shortcut destinations and labels are retained once; the two duplicated promotion destinations are no longer rendered in a separate row; group headings and accessible labels are present; unused row CSS selectors are removed; CSS braces remain balanced.
- No tests, build, browser profiling, visual regression, or assistive-technology checks were run, per instruction.
- No database, production data, environment variables, secrets, Cloudflare settings, merge, or deployment changes.
- Splash screen identity, animation, and timing were not changed.
