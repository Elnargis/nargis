# CSS ownership and loading audit

Date: 2026-12-17
Base: `main` at `df9dd51269e8af66e2bda148de4089ecbaa222b1`

## Scope and safety

This is a source-level inventory only. No CSS imports, selectors, runtime behavior, startup/splash markup, database, environment variables, or deployment configuration were changed. No build or tests were run, per the current instruction to defer tests.

The sizes below are source character/byte counts returned by GitHub for UTF-8 text; they are not compressed transfer sizes, parsed CSS sizes, or measured browser costs.

## Current entry imports

`src/main.jsx` statically imports the following stylesheets for the shared React entry:

- `src/styles.css`
- `style.css`
- `reference-ui.css`
- `video-ui02.css`
- `video-ui03.css`
- `video-ui05.css`
- `src/vibrant-v2.css`
- `src/visual-lock.css`
- `src/visual-lock-inner.css`
- `src/smart-navigation.css`
- `src/commerce-v4.css`

It additionally dynamically imports `src/merchant-redesign.css` when `document.body.dataset.appRole === 'business'`.

## Inventory

| Stylesheet | Source size | Observed ownership signals |
|---|---:|---|
| `src/styles.css` | 1,152 | Base shell, root, header actions, splash/fallback selectors. Shared entry and startup-sensitive. |
| `style.css` | 18,189 | Broad legacy shell and generic UI selectors; includes merchant/admin/business-related selectors. Shared legacy surface. |
| `reference-ui.css` | 20,708 | Reference header, nav, and legacy `#main` presentation. Cross-role selectors; not safe to role-split by filename. |
| `video-ui02.css` | 6,912 | Video-derived header, nav, resident home hero and search presentation. |
| `video-ui03.css` | 3,066 | Refinements to video-derived home, directory, offers and menu surfaces. |
| `video-ui05.css` | 8,041 | Legacy `#main[data-ui05]` internal screen styling; business/admin pages can use it. |
| `src/vibrant-v2.css` | 9,494 | Broad shell/header/nav selectors; shared cascade layer. |
| `src/visual-lock.css` | 8,059 | Brand lock plus resident home and resident offer visual selectors; contains some cross-role brand rules. |
| `src/visual-lock-inner.css` | 5,550 | Role-scoped internal UI refinements, including business and control surfaces. |
| `src/smart-navigation.css` | 55,465 | Largest file; resident home/directory/offers/store, role home, smart pages, install and navigation surfaces. Contains mixed ownership. |
| `src/commerce-v4.css` | 33,794 | Shared role-scoped commerce layer; contains resident-specific and cross-role selectors. |

The eleven statically imported files total approximately 170 KB of source text. This is not a gzip/brotli or network-transfer measurement.

## React route ownership evidence

The role route factories are split into separate modules and use React.lazy for route-level chunks:

- Resident: `src/resident-routes.jsx` — home, directory, maintenance, offers, listing detail and store.
- Business: `src/business-routes.jsx` — growth, feedback, home, create/edit and manage.
- Control: `src/control-routes.jsx` — admin sections, ads, growth, broadcasts, feedback and control home.

This does not imply that their styles are already split. Most of the shared styles above are imported by `src/main.jsx` before route-specific rendering.

## Safe conclusions

1. The largest candidates for investigation are `smart-navigation.css` (~55.5 KB) and `commerce-v4.css` (~33.8 KB), but both contain mixed/shared selectors. Moving either wholesale into one role bundle would be unsafe.
2. `visual-lock.css` includes resident-specific visual surfaces, but also brand treatment used across roles. Any extraction must preserve the shared brand selectors.
3. `video-ui02.css` and `video-ui03.css` appear resident/video-design oriented from their selector families, but their actual runtime consumers must be exhaustively mapped before changing import timing.
4. `video-ui05.css`, `reference-ui.css`, and `style.css` style legacy `#main` content. Legacy routes remain active, so these cannot be removed merely because React route components exist.
5. `src/styles.css` contains splash/fallback selectors. It is explicitly excluded from startup refactoring to preserve the approved splash identity, animation and timing.
6. `merchant-redesign.css` is already dynamically imported for the business role; avoid duplicating that optimization.

## Required next audit before any CSS movement

- Build a selector-to-component map from all React JSX/TSX and legacy render/template code, including dynamically assembled class names.
- Identify overlapping selectors and order-sensitive overrides across the eleven files.
- Trace CSS loaded by non-React HTML/legacy entry points and route-specific imports.
- Determine whether any stylesheets are duplicated in built output and measure actual per-role transfer/coverage using a browser build/profile. This measurement is intentionally deferred until tests/build are authorized.
- Split only isolated, role-exclusive groups into role/route chunks; keep base, splash, legacy compatibility and cross-role design tokens shared.
- Compare screenshots and interaction states for resident, business and control before proposing merge.

## Explicit non-actions

- No selector deletion or CSS relocation.
- No changes to splash, startup, routing, permissions, data access or backend.
- No tests/build/browser profiling.
- No merge or deployment.
