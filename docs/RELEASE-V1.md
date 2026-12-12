# Nargis V1 — frozen functional scope
Owner approval in N17: post lifetimes, manual verification, account closure through review. Approval to integrate/test/deploy/release NOT granted yet.

## Approved policy
- Nargis 1 (645 feddans) and Nargis 2 (309 feddans), including both-area browsing. Arabic RTL mobile-first, independent from the legacy site. Existing visual identity and guest browsing retained.
- One resident account can submit an activity as merchant/provider. Email/password and confirmed email; first admin invitation reserved for the owner's previously approved email; no automatic elevation of other users. Role checks enforced at database level. Real owner activation remains pending verification.
- Community expiry from submission or renewal: urgent service 1 day; item/service request 7 days; local news 14 days; lost/found, used listings, jobs, initiatives 30 days. Expiry hides content; it does not erase records or replies. Renewal returns to pending review. No automatic data deletion or scheduled external job.
- Merchant verification: manual private details (public commercial contact, public shop/page, professional reference with consent). No identity-document upload, ID/license validation or guarantee. Public badge is not governmental accreditation or quality guarantee.
- Account closure: request and administrative review only; no permanent deletion, automatic erasure, authentication disablement, or retention period selected by this release. Existing app-action suspension/reinstatement and privacy/export/appeal path retained. Account closure approval is not represented as completed deletion.
- Public phone only with affirmative consent. Historic community posts without recorded consent are not made public by default. No personal address disclosure by default. No new real listings seeded; clearly labelled 26 demo activities and associated examples remain in development preview, isolated from live records, with no callable demo phone numbers.
- No payment processing, commission, paid integration, automated dispatch, external notifications, public fake reviews, or new platform cost. Group buying is an expression of interest only. Existing one compressed moderated photo per activity/post. No alteration to legacy site.

## Functional source review (not acceptance)
| Area | Code and local SQL paths | Coverage |
| --- | --- | --- |
| Area, discovery, PWA, Arabic RTL and navigation | app.js, style.css, n02.js, n03.js, demo.js, n12.js, n13.js, n16.js, sw.js | browse, region, categories, specialties, search, demo preview, account intent, navigation |
| Auth and accounts | backend.js, n02.js, demo.js, n07.js, n09.js, n14.js, n15.js | registration, login, recovery, email confirmation, session refresh/logout, profile, owner invitation, restriction, privacy and appeals |
| Directory / commerce | n02.js, n03.js, n05.js, n09.js, n12.js–n16.js | shops, home food/projects, providers, delivery/health/education/property categories, catalog/menu, offers, contact, favorites, photos, pause, hours, availability and price comparison |
| Community | n04.js, n07.js, n09.js, n12.js, n13.js, n16.js | requests/replies, urgent service, used, lost/found, news, jobs, initiatives, moderation, expiry/closure/renewal, contact consent |
| Merchant operations | n05.js, n06.js, n12.js, n13.js, n16.js | reply inbox, aggregate metrics, loyalty card/history, campaigns/membership, paginated listings, bulk catalog availability |
| Administration | n07.js, n09.js, n13.js, n14.js, n15.js | review queues, exact report/appeal target, review reasons and revisions, verification evidence, taxonomy, audit, account restrictions, counts, privacy requests |
| Integration & acceptance | existing tests, docs/N17.md | explicitly deferred; no claim of functional success or complete visual/device review |

This is a code-path inventory, not an exhaustive proof that each path works. No new features outside this scope without approval. Freeze functional requirements now; defect fixes discovered during authorized acceptance remain in scope.
