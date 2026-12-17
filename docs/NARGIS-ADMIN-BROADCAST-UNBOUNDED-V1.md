# NARGIS — Admin Broadcast Quota Removal (Candidate)

## Approved behavior

- Only an authenticated administration member with the server-side `can_send` permission may create a directed broadcast.
- Administration can target residents, merchants, or both, using the existing audience, area, and category selectors.
- No fixed product quota on recipients per broadcast.
- No fixed product quota on the number of broadcasts per hour.
- Existing immediate and scheduled delivery behavior remains.
- Operational/event-triggered notices remain separate from human-created broadcasts.
- Marketing broadcasts continue to require the recipient's explicit marketing preference and applicable category preference.

## What this candidate changes

The migration reads the currently deployed `nargis_growth_private.broadcast_v2` definition and removes only these two reviewed checks:

1. The fixed 10,000-recipient ceiling.
2. The fixed three-broadcasts-per-hour ceiling.

It fails closed if either exact clause is absent or if the resulting definition still contains either quota error. It uses `CREATE OR REPLACE` through the existing function definition, preserving the function's existing authorization, destination, consent, schedule, image ownership, duplicate, and session checks.

## Important technical boundary

“No fixed product quota” does not mean physically infinite throughput. The current in-app recipient rows are inserted by a set-based database operation in the broadcast transaction; Web Push delivery is handled by the existing worker queue. Very large campaigns can still be constrained by database transaction duration, database resources, worker throughput, and browser push-provider limits. No arbitrary 10,000/3-per-hour policy cap is retained by this candidate.

If observed campaign sizes later exceed safe transaction capacity, the next engineering step should be a separately designed durable campaign-recipient queue with resumable batches, idempotency, progress reporting, and retry/dead-letter handling. That architecture is not silently introduced by this patch.

## Safety gate

- Candidate branch only; not applied to either Supabase project.
- No schema or data changes have been made.
- No Cloudflare deployment or environment-variable changes have been made.
- Do not merge/apply this migration to the live database until the previously agreed verified-backup gate is satisfied.
- Review the live function definition and test the migration on an isolated restored copy before production application.
