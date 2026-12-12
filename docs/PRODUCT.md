# Nargis — Product & UX execution v1.0

## Product
Local marketplace and community for Nargis 1 (645 feddans), Nargis 2 (309 feddans), or both. Resident can browse anonymously and optionally activate a merchant or provider profile. Admin is a separate protected interface. No fake listings or reviews; no paid integration or payment collection assumed. Legacy site remains untouched.

## User journeys
- Resident: choose area (saved, changeable), search or browse, view real listing, contact merchant, optionally save, ask for item/service, report issue.
- Merchant/home business/provider: register, submit activity and contact consent, moderation, publish catalog/offers and availability, respond to requests, see aggregate contact metrics.
- Admin: authenticated authorized moderation, verification, reports, taxonomy and audit records; no client-side role trust.

## UI
Mobile-first Arabic RTL, accessible semantic controls, readable typography, touch targets, keyboard focus, reduced motion, useful empty/error/loading states. Provisional palette #205B44 #F9D84A #E7F2DF #FAFAF7 #172A23. Bottom navigation Home, Explore, Publish, Favorites, Account. Home prioritizes search, offers, food, shops, services and requests. All categories accessible in Explore; not a giant feed. Region filter everywhere. Public contact only with consent; no home address disclosure by default.

## Delivery / acceptance weights
- N01 15% foundation: route navigation, shell, area, search, accessibility, PWA, responsive verification. Local draft is not real publishing.
- N02 15% data + identity: versioned Supabase migrations, auth, profiles, area and category tables, merchant onboarding, admin role checks, RLS for exposed tables; verify access as anonymous/owner/other user/admin.
- N03 25% directory, offers and search: real published stores, products and menus, service providers, offer validity, filters, favorites, contact links. End-to-end merchant publishes, admin approves, resident discovers.
- N04 20% requests, community: item/service requests, replies, local delivery listings, used items, lost and found, verified alerts, jobs, property and education/health directory. Abuse controls, reporting, moderation, expiry and privacy.
- N05 15% operations: merchant aggregate metrics, admin moderation and audit, opt-in loyalty and group-buying discovery. Commercial features only after policy approval.
- N06 10% acceptance: real-data smoke, auth/RLS/abuse/concurrency, mobile and desktop browser, performance, install/offline checks, Cloudflare deployment only after review.

## Architecture
Current starter intentionally dependency-free; can migrate to a maintained typed framework as complexity grows. Cloudflare static hosting and Supabase backend planned. Separate dev and production configuration; no secrets in public repo. Use public client key only; never expose service role. Secure uploads by owner and moderation state, validate content and limit sizes. Public listing visibility only when approved. No medical/emergency guarantees. Admin must be authorized by database role, not front-end toggles. Record audit history and retention policies. Avoid publishing personal addresses or unconsented contact info.

## Open decisions
Final brand/logo; authentication method; merchant verification and review rules; address precision; moderation/appeals; launch categories; commercial fees and payment policies; deployment name. These are not final decisions or implemented features.
