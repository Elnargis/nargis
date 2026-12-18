# NARGIS — Admin Broadcast Quota Removal (Candidate)

## Approved behavior

- Only an authenticated administration member with the server-side `can_send` permission may create a directed broadcast.
- Administration can target residents, merchants, or both, using the existing audience, area, and category selectors.
- No fixed product quota on recipients per broadcast.
- No fixed product quota on the number of broadcasts per hour.
- Existing immediate and scheduled delivery behavior remains.
- Operational/event-triggered notices remain separate from human-created broadcasts.
- Marketing broadcasts continue to require the recipient's explicit marketing preference and applicable category preference.

## Candidate migration

The migration reads the currently deployed `nargis_growth_private.broadcast_v2` definition and removes only the two reviewed checks:

1. The fixed 10,000-recipient ceiling.
2. The fixed three-broadcasts-per-hour ceiling.

It fails closed if either exact clause is absent or if the resulting definition still contains either quota error. It preserves the existing function definition rather than rebuilding its logic from a partial copy.

## Test status — PASSED in isolated local Supabase CI

The PR workflow completed successfully on the public GitHub-hosted standard runner:

- Tested commit: `9e82ec2c5713d8575783b479114669d4f821a568`.
- Run: https://github.com/abdelrahmanalaaegy/nargis/actions/runs/49983375951
- Job timeout: 30 minutes; actual job completed successfully.
- `supabase init --force` created a temporary runner-only config (`supabase/config.jsonc` with the current CLI); it was not committed.
- `supabase start` excluded Studio, imgproxy, Edge Runtime, Logflare, Vector, and Supavisor.
- `supabase db reset --local --no-seed` replayed the complete `supabase/migrations` chain, including `20261217190000_nargis_admin_broadcast_unbounded_v1.sql`. No migration failed.
- The fixture inspected `information_schema.columns` for `auth.users`, `auth.sessions`, and `public.profiles`; it aborts if unhandled mandatory columns appear instead of guessing values.
- Exactly 50,000 synthetic residents were created (10,000 in n1 and 40,000 in n2). No Push subscriptions were present; Edge Runtime and the Push worker were not started.

### Integration assertions — PASSED

- An admin with a missing/invalid active session was rejected with SQLSTATE `42501`.
- An admin with a valid active session but `can_send=false` was rejected with SQLSTATE `42501`.
- Marketing preview contained the opted-in synthetic recipient and excluded the opted-out recipient.
- The persisted marketing inbox contained exactly the opted-in recipient; the opted-out recipient had no inbox row.
- An identical campaign was rejected as a duplicate.
- Four distinct campaigns were accepted within one hour, proving removal of the former three-campaign quota.
- Both audience sizes returned the exact expected recipient counts.

### Authenticated benchmark — PASSED

Each measurement used the authenticated role and `statement_timeout=8s`; five independent calls were run per size. Times below are client wall-clock milliseconds, including the `psql` process/connection overhead, not pure server execution time.

| Audience | Five runs (ms) | Median | p95 nearest-rank | Maximum |
|---|---:|---:|---:|---:|
| 10,000 | 350, 353, 453, 376, 472 | 376 | 472 | 472 |
| 50,000 | 1,871, 1,901, 1,914, 1,924, 1,908 | 1,908 | 1,924 | 1,924 |

All 10 benchmark calls completed below the 8-second statement timeout. The 50,000-recipient p95/max is below the 6-second engineering trigger defined below, so this local result does not itself trigger the proposed batch architecture.

**Important limitation:** this is an isolated local Supabase stack on a GitHub-hosted runner, not a load test on the hosted Supabase project's compute tier. It demonstrates the migration and function behavior on the local stack; it does not guarantee identical hosted latency under production load. Do not treat it as a production deployment authorization.

No Supabase branch or paid external service was created. No production database was contacted or modified, no real notification was sent, and no Push worker was started.

### Supabase timeout evidence

Read-only settings queried on the currently live project:
- PostgreSQL 17.12.
- `authenticated` role `statement_timeout=8s`.
- `authenticator` role `statement_timeout=8s` and `lock_timeout=8s`.
- `anon` role `statement_timeout=3s`.
- The SQL tool session itself reported `statement_timeout=2min`, which is not the PostgREST authenticated-role limit.

These live settings were read only; no production broadcast or benchmark query was run.

### Performance risk and batch design trigger

The local benchmark shows the current single-transaction function completed five 50,000-recipient runs with a maximum client wall time of 1.924 seconds on the CI runner. This is comfortably below the 6-second trigger (75% of the 8-second authenticated statement timeout). Therefore no batch implementation is included or recommended solely on the basis of this local benchmark.

Because hosted Supabase compute and concurrent production load differ from the CI runner, retain the 6-second p95 / any 8-second run threshold for a future hosted-equivalent benchmark before enabling large-scale production campaigns. If that threshold is crossed, use the batch architecture below rather than raising timeouts.

Proposed next architecture if a future hosted-equivalent benchmark crosses that threshold:
1. Create a campaign in a short transaction with a stable audience snapshot/cursor and `queued` state.
2. Populate recipients in resumable batches (for example 500–1,000 rows per transaction), using a unique campaign/recipient/role key for idempotency.
3. Have a worker claim batches with `FOR UPDATE SKIP LOCKED`, leases, bounded retries, and a dead-letter state.
4. Expose campaign progress and allow pause/cancel before dispatch completes.
5. Keep marketing consent checked at recipient materialization and again before Push dispatch; preserve operational notices as a separate path.
6. Do not report completion until all batches are committed; make retries safe after worker crashes.

This batch architecture is a proposal only. It is not included in this PR.

## Notice-image allocation cap — proposal only

The current implementation reserves a path in `nargis_growth_private.notice_images_v2` before upload and rejects reservations when the metadata row count reaches 300. Each object is limited to 200 KiB, so the intended maximum object footprint is approximately 60 MiB. The reviewed function has no corresponding expiry/garbage-collection path in this migration, so abandoned reservations and old image rows can permanently consume slots.

Recommended bounded lifecycle (not implemented):
- Keep the hard cap of 300 objects and the 200 KiB per-file limit; do not increase either.
- Give a newly reserved path a short upload lease (for example 60 minutes). Expire and delete reservations that never became a Storage object.
- On successful campaign creation, mark the image as attached to that campaign.
- Retain images while any scheduled or retained campaign references them.
- Apply an explicit history retention period (suggested 180 days, subject to product approval); after expiry, delete the Storage object first and then its metadata row, leaving a safe placeholder in old campaign history.
- Run cleanup in small batches with a lock/lease and metrics; never delete a referenced image.
- Add a hard Storage usage check as a second guard, not as a replacement for the 300-object cap.

This reclaims abandoned and expired slots while keeping a strict upper bound. It requires schema/function/Storage-policy and UI fallback changes, so it is deliberately not part of this PR pending approval.

## UI behavior

The admin UI no longer displays the claim “no fixed cap”. It only shows neutral guidance that large audiences may take longer to prepare. This avoids promising the new policy while the migration is not yet applied.

## Apply and deploy order — NOT PERFORMED

After all tests pass and the live-database safety gate is separately satisfied:

1. Save and securely retain the exact current function definition (rollback section below).
2. Apply the database migration first.
3. Verify the deployed function definition and authorization/consent behavior.
4. Deploy the matching admin UI only after the database migration is confirmed.
5. Run a preview-only smoke check; do not send a real campaign as a deployment test.

The database migration has NOT been applied and the UI has NOT been deployed.

## Rollback procedure — NOT EXECUTED

Before any future application, run the following read-only query and save the complete returned text outside the database in a protected change record:

```sql
SELECT pg_get_functiondef(
  'nargis_growth_private.broadcast_v2(text,text,text,text,text,boolean,text,timestamptz,boolean,text,text)'::regprocedure
);
```

Also save a checksum for comparison:

```sql
SELECT md5(pg_get_functiondef(
  'nargis_growth_private.broadcast_v2(text,text,text,text,text,boolean,text,timestamptz,boolean,text,text)'::regprocedure
)) AS function_definition_md5;
```

If rollback is required:
1. Stop new admin campaign submissions and pause the worker only through an approved operational procedure.
2. Restore the saved complete `CREATE OR REPLACE FUNCTION ...` definition verbatim in a controlled transaction. Do not reconstruct it from memory or from this PR.
3. Verify the restored function checksum against the saved checksum.
4. Confirm EXECUTE grants and the `notice_can_send_v2()` permission gate remain intact.
5. Roll back the admin UI to the previous deployment.
6. Re-enable campaign submissions only after a preview-only verification.

The candidate migration only changes the function body and does not alter tables or grants. The saved definition is the authoritative rollback artifact.

## Safety

- PR branch only; not merged.
- Migration has NOT been applied to either Supabase project.
- No schema or data changes have been made.
- No Cloudflare deployment or environment-variable changes have been made.
- No real notification or Push was sent.
- No image-cap change was made.
- No benchmark or database integration test is claimed as passed.
