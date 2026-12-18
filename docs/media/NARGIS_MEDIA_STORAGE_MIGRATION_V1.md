# NARGIS Media Storage Migration V1 — approved implementation constraints

Status: planning / isolated implementation only. No production or staging database changes are authorized until a full backup has been created, restored successfully in an isolated environment, and the user has reviewed the evidence.

## Approved architecture
- One public Supabase Storage bucket for approved/published images only.
- No private Storage bucket. Existing original Base64 image payloads are preserved in the full database backup with a manifest and SHA-256 hashes; they are not copied to a private bucket.
- Convert images to WebP and inspect/decode HEIC/HEIF on the user's device before upload. Server-side handling must not decode or transcode images. Server validates actual file signature/MIME, byte size, and declared/verified dimensions using bounded metadata inspection only; reject malformed or unsafe files.
- New upload pipeline must never store Base64 image content in database rows.
- Listing queries must select thumbnail_path only and must not select or otherwise read any Base64 image column. Detail views use the optimized WebP path.
- Keep all existing Base64 columns unchanged throughout this phase. Removing them requires a separate migration and explicit user approval.

## Backup gate — mandatory before any database change
1. Produce a complete backup of schema and data for the live project, including relevant Storage metadata and any existing stored objects.
2. Produce an image manifest containing source table, primary key, byte count, decoded original byte count, detected format, and SHA-256 of every original image payload.
3. Verify backup integrity and record checksums.
4. Restore the backup into an isolated non-production Supabase/Postgres environment.
5. Verify schema, row counts, image manifest counts, and SHA-256 values against the source.
6. Present backup/restore evidence to the user and wait for explicit approval before any change to nargis-phone-staging.
No backup or restore should be attempted by mutating the live project.

## Migration design after approval
- Inventory every image writer, reader, SQL function, view, RPC, and list query in resident, business, and admin apps.
- Implement client-side WebP conversion with a maximum dimension of 1280px and quality 0.75, plus a 400px thumbnail. HEIC/HEIF decode happens client-side using a supported decoder; validate on a representative device/browser matrix.
- Upload approved assets to the single public bucket using non-guessable object paths and appropriate ownership/approval checks.
- Store object paths, thumbnail paths, MIME, dimensions, byte size, and SHA-256 metadata. Keep Base64 columns untouched.
- Backfill in idempotent batches only after the backup gate and explicit authorization. Validate object count, file readability, dimensions, checksum provenance, and app rendering.
- Migrate list queries to thumbnail_path only and assert via SQL/query tests that no list path reads Base64.
- Do not drop or null any Base64 column in this phase.

## Preview and testing restrictions
- Preview tests must use dedicated test accounts and synthetic/test images only.
- Never use real resident, merchant, admin, or customer accounts for migration Preview testing.
- CI must cover image format handling (including HEIC/HEIF), corrupt files, size/dimension limits, WebP output, upload authorization, list-query Base64 exclusion, and all three application roles.

## Rollback
- Before any Base64-column removal, rollback is code/config reversal: restore prior readers and stop using the new Storage paths; original Base64 remains available.
- For partially backfilled objects, use the manifest to identify and remove only objects created by the migration after verifying they are not referenced; do not delete source data.
- If schema changes are involved, use a reviewed down migration or restore the verified isolated backup only under an explicitly approved recovery plan.
- Base64-column removal is out of scope and requires a separate PR, separate backup, and explicit approval.

## Explicit non-goals
- No database changes, Storage bucket creation, uploads, backfill, or production deployment in this planning PR.
- No project/database transfer or Supabase binding changes.
