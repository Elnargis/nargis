# NARGIS staging-backed release

## Scope
- Release branch: `work/nargis-performance-repair-v1`
- Supabase target: `tvjghotcgsdzafnkeudn` (Nargis phone staging)
- Production Supabase project `bgvexegmjzzwjnovikqx` is not a migration or application target.

## Pages applications
- `elnargis`: resident entry point (`index.html`)
- `nargis-business`: business entry point (`business.html` copied to the deployed `index.html`)
- `nargis-admin`: administration entry point (`control.html` copied to the deployed `index.html`)

All three Pages projects build from this release branch. Their build environments must set `NARGIS_PHONE_STAGING=1`, `NARGIS_PHONE_STAGING_URL`, and the staging publishable key. The Vite build rejects missing or production backend configuration.

## Database change
Migration `20261211150728_nargis_public_business_lookup_v1.sql` was applied to staging. It gives anonymous catalog and offer policies a narrow lookup of public business IDs only; it does not grant anon SELECT on `public.businesses`.

## Verification
- Anonymous catalog and offer SELECTs succeeded against staging.
- Admin, business owner, and ordinary authenticated read checks succeeded.
- Invalid session ID was denied by the active-session guard.
- The current Actions validation run passed regression tests, all three isolated staging builds, admin browser preview, and staging-only configuration checks.
- A real banned-account test was not run because the staging Auth dataset has no currently banned account.
