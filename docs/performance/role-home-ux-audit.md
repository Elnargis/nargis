# Nargis role-home UX audit and refinement

Date: 2026-12-17
Branch: `work/nargis-role-home-ux-refinement-v1`

## Scope reviewed

Static source review of the resident home, merchant home, control home, admin broadcast composer, admin section management, and their current role-specific styles. This is a source-level UX review, not a live usability study or visual regression audit.

## Findings

### Resident experience

- When the home feed successfully returns zero nearby businesses, the featured-business section previously disappeared without explaining whether the area was empty or loading had failed. This left a large discovery gap even though the directory remained available.
- Existing search, category navigation, sponsored placements, community links, and loading/error feedback were retained.

### Merchant experience

- The merchant dashboard showed total, approved, and pending counts, but did not surface rejected or paused activity in its summary.
- All businesses were rendered in one continuous list. As the account grows, finding pending, rejected, paused, or deleted activity required scanning every card.
- The approved count included paused businesses even though the label said published.

### Control/admin experience

- The control home combines queue cards with a separate set of static shortcuts. This creates a potentially long dashboard; a follow-up pass should map the actual route overlap and group actions by operational task before changing navigation.
- The broadcast composer is a long single-page form with conditional target selection. It should be reviewed for task grouping, schedule validation, and a more legible preview/confirmation step. No changes were made here because sending and scheduling are high-impact actions.
- Admin section visibility is immediately changed from each card. A later pass should evaluate whether a confirmation or undo affordance is appropriate without adding unnecessary friction.

## Implemented in this branch

1. Merchant dashboard:
   - Correct the published count so paused businesses are not counted as currently published.
   - Add a follow-up KPI for rejected or paused businesses.
   - Add accessible status filters for all, published, pending, needs-edit, paused, deleted, and other statuses.
   - Add a clear no-results state with a one-click reset to all activities.
   - Keep all existing business cards, actions, permissions, and data loading unchanged.
2. Resident home:
   - When a real (non-demo) feed succeeds with no nearby businesses, show a helpful empty state and a direct route to explore the full directory.
   - Preserve existing loading/error states and all home navigation.
3. Styling:
   - Reuse the existing merchant and resident visual language.
   - Provide horizontally scrollable filter chips on narrow screens, visible keyboard focus, 40px minimum control height, and reduced-motion handling.

## Prioritized next UX work

1. Control dashboard information architecture: deduplicate or clearly distinguish queue cards and shortcuts, group actions by review/operations/configuration, and add a quick-find only if the route inventory supports it.
2. Broadcast composer: organize audience, targeting, content, schedule, preview, and final confirmation into clear sections; validate past schedule times and ensure changing any audience-affecting field invalidates the preview count.
3. Admin section management: improve status feedback and assess an undo pattern for visibility changes.
4. Resident discovery: review category hierarchy, empty/error/loading consistency, search affordance, and mobile density.
5. Merchant workflows: audit create/edit/manage flows, rejected-state recovery, and action hierarchy across mobile and desktop.

## Constraints and verification

- Product identity and splash screen are out of scope and remain untouched.
- No database, production data, secrets, environment variables, or Cloudflare settings changed.
- No tests, build, browser profiling, accessibility automation, or visual regression tests were run.
- The code was reviewed statically after writing; runtime behavior and actual visual appearance still require the later approved verification stage.
