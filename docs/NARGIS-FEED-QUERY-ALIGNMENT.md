# NARGIS feed query-to-index alignment audit

**Checkpoint:** PR #14, branch `work/nargis-performance-optimization-v1`, head `97645eb8db0776e4ac3943396ab772ef4e009c55`  
**Scope:** source inspection only. No database connection, data mutation, schema change, deployment, or merge was performed.

## 1. Source of truth inspected

- `reference-ui.js`: React-to-legacy data adapters, including `nargisRoleHomeFeed`, `nargisBusinessManageFeed`, `nargisResidentStoreData`, and `nargisOffersFeed`.
- `n03.js`: `queryParams`, `storePage`, and the discovery query path.
- `n02.js`: legacy owner feed and `businessFields`.
- `supabase/migrations/20261203105200_nargis_n03_catalog_offers.sql`: base columns, single-column FK indexes, discovery indexes, and initial RLS policies.
- `supabase/migrations/20261211150000_nargis_consolidate_select_rls_v1.sql` and `20261211150500_nargis_select_rls_role_split_fix_v1.sql`: consolidated public/authenticated SELECT policies and role split.
- `supabase/migrations/20261211150728_nargis_public_business_lookup_v1.sql`: anon lookup view used by catalog/offer public policies.
- `scripts/benchmark-nargis-feed-indexes.py`: actual SQL used by the prior synthetic benchmark.

## 2. Actual query signatures

### A. Business owner home feed

From `reference-ui.js → nargisRoleHomeFeed('business')`:

```sql
SELECT id, name, status, category_id, area_id, paused
FROM businesses
WHERE owner_id = :auth_uid
ORDER BY created_at DESC, id DESC
LIMIT 25;
```

The same request also reads `profiles(display_name, contact_phone, area_id, building_number)` by `id = auth_uid LIMIT 1` for profile completion; this is not part of the businesses feed index.

**Alignment:** `businesses_owner_feed_idx(owner_id, created_at DESC, id DESC)` exactly matches the filter and ordering. The six selected business columns are not all present in the index, so this is not an index-only query.

### B. Merchant management feed

From `reference-ui.js → nargisBusinessManageFeed(id)`:

```sql
SELECT id, name, description, status, category_id, area_id, paused
FROM businesses
WHERE id = :business_id AND owner_id = :auth_uid
LIMIT 1;

SELECT id, business_id, kind, name, description, price,
       available, status, created_at
FROM catalog_items
WHERE business_id = :business_id
ORDER BY created_at DESC, id DESC
LIMIT 25;

SELECT id, business_id, title, description, price, old_price,
       starts_at, ends_at, status, created_at
FROM offers
WHERE business_id = :business_id
ORDER BY created_at DESC, id DESC
LIMIT 25;
```

The parent-business lookup is keyed by the primary key `businesses.id` and also constrained by `owner_id`. The two child feeds exactly match `catalog_items_business_feed_idx(business_id, created_at DESC, id DESC)` and `offers_business_feed_idx(business_id, created_at DESC, id DESC)`.

**Alignment:** the composite indexes match the merchant child-feed filters and order. Their selected projections include many non-index columns, so heap access is required; the prior benchmark's narrow projection materially understates this part of the real read cost.

### C. Resident store page (public item and offer feeds)

From `reference-ui.js → nargisResidentStoreData(id)` and `n03.js → queryParams/storePage`:

First, the parent business lookup selects the complete `businessFields` projection and filters by `id = :business_id`, `status = 'approved'`, and `paused = false`, with `LIMIT 1`.

Then the item and offer requests use an embedded `businesses!inner(id,name,area_id,category_id,public_phone,status)` relation and these child filters:

Common:
- `business_id = :business_id`
- child `status = 'approved'`
- embedded `businesses.status = 'approved'`
- embedded `businesses.paused = false`
- optional embedded `businesses.area_id = :area`
- optional embedded `businesses.category_id = :category`
- `ORDER BY created_at DESC, id ASC`
- `LIMIT 25 OFFSET :page_offset`

Catalog-only:
- selected columns: `id,business_id,kind,name,description,price,available,status,created_at`
- `available = true`

Offer-only:
- selected columns: `id,business_id,title,description,price,old_price,starts_at,ends_at,status,created_at`
- `starts_at <= :now AND ends_at > :now`

**Alignment:** the existing merchant composites begin with `business_id`, so they can help locate a store's rows. However, their ordering is `created_at DESC, id DESC`, while the public store query explicitly requests `created_at DESC, id ASC`. The composite cannot fully satisfy that mixed-direction ordering; a sort or additional ordering work may remain. The public queries also apply publication/availability/time-window filters and an inner parent-business join that the prior benchmark did not reproduce.

The pre-existing `catalog_discovery_idx(status, available, created_at DESC)` is relevant to public catalog filtering, while `offers_discovery_idx(status, ends_at, starts_at)` is relevant to active-offer filtering. Neither exactly covers the complete public ordering and projection.

### D. Global offers feed

From `reference-ui.js → nargisOffersFeed` and `n03.js → queryParams('offers')`:

- no `business_id` equality predicate;
- child `status = 'approved'`;
- `starts_at <= :now AND ends_at > :now`;
- embedded parent business must be approved and not paused;
- optional parent area/category filters;
- optional title/description search;
- order `created_at DESC, id ASC`, limit 25 and offset.

**Alignment:** `offers_business_feed_idx` is not a leading-key match for this global feed because the query does not filter by `business_id`. The pre-existing discovery index is the relevant starting point for filtering, but its range predicates and the requested sort mean the global feed needs its own realistic plan measurement. The prior business-scoped synthetic benchmark says nothing reliable about this global query.

## 3. Current SELECT RLS conditions

The latest relevant policy definitions are in the 2026-12-11 consolidation/role-split migrations; the later anon lookup migration changes the anon parent-business lookup for catalog and offers but does not remove the authenticated owner/admin visibility branches.

- **Businesses, anon:** approved, not admin-deleted, not paused, not currently admin-paused, and has at least one directory-section membership whose app section is enabled.
- **Businesses, authenticated:** the same public-visible branch **OR** `owner_id = (SELECT auth.uid())` **OR** an `admin_members` membership exists for the current user.
- **Catalog items, anon:** approved and available, and parent business is publicly visible through `nargis_public_lookup.visible_business_ids`.
- **Catalog items, authenticated:** the public-visible approved/available branch **OR** admin membership **OR** an owning-business EXISTS check matching `business_id` and `businesses.owner_id = (SELECT auth.uid())`.
- **Offers, anon:** approved, `starts_at <= now()`, `ends_at > now()`, offers section enabled, and parent business publicly visible through `nargis_public_lookup.visible_business_ids`.
- **Offers, authenticated:** the public-active branch **OR** admin membership **OR** an owning-business EXISTS check matching `business_id` and `businesses.owner_id = (SELECT auth.uid())`.

Consequences for measurement:
1. A query executed as the database owner bypasses RLS and is not an authenticated endpoint benchmark.
2. The prior temporary-table harness had no parent business table, directory-section membership, app-section state, admin membership, or RLS policies. It therefore measured only an index-shape microbenchmark.
3. Exact end-to-end comparison needs the full selected columns, embedded business join, publication predicates, and authenticated/anon policy context. The auth context must be simulated in the isolated PostgreSQL service without writing to Supabase or production.

## 4. What the prior benchmark actually measured

The harness issued only:

```sql
SELECT id, <owner_id_or_business_id>, created_at
FROM <table>
WHERE <owner_id_or_business_id> = <synthetic_uuid>
ORDER BY created_at DESC, id DESC
LIMIT 24;
```

It did not select the actual UI projections, reproduce the embedded business relation, include publication/availability/time-window filters, or execute RLS. The 90 plans and reported timings remain valid for that narrow synthetic signature, but they must not be represented as timings for the full NARGIS UI requests.

## 5. Evidence-based decision and next optimization

**Do not add, replace, or remove indexes in this step.** The current evidence supports keeping the three composites for owner/merchant feeds, but does not establish that they accelerate public store or global offer discovery. It also does not justify dropping the existing single-column FK indexes.

The next engineering priority is a second isolated PostgreSQL 17 benchmark that reproduces four distinct workloads with full projections and policy context:

1. business owner feed (authenticated owner);
2. merchant catalog feed (authenticated owner);
3. merchant offer feed (authenticated owner);
4. resident store catalog/offer feeds plus global offers feed (anon and authenticated public-visible user).

For each workload, retain the current baseline indexes, compare the composite indexes, and capture the exact plan, buffers, sort method, heap fetches, rows removed by filter, and index/table sizes. Use skewed business sizes and realistic status distributions. Do not collapse public and owner feeds into one query signature.

Only after those plans identify a repeatable bottleneck should the next schema change be chosen. The most useful candidates to test—not pre-approved changes—are the public catalog ordering tie-breaker (`id ASC` versus the current composite's `id DESC`) and the global offers feed's filter-versus-order tradeoff. No query ordering or index definition is changed by this audit.

## 6. Safety

- Read-only source inspection only.
- No Supabase connection or query was made in this task.
- No data, schema, RLS policy, index, or database setting was changed.
- No Cloudflare setting or deployment was changed.
- PR #14 remains open, Draft, and unmerged; `main` was not changed.
