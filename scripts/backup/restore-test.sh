#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# Restore only into a fresh, local PostgreSQL database. Never accepts remote hosts.
# Password is prompted once and kept only in this process environment.
command -v pg_restore >/dev/null || { echo "pg_restore is required" >&2; exit 1; }
command -v psql >/dev/null || { echo "psql is required" >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required" >&2; exit 1; }
BACKUP_DIR="${1:?Usage: ./restore-test.sh <backup-directory>}"
: "${NARGIS_LOCAL_TEST_DB_URL:?Set NARGIS_LOCAL_TEST_DB_URL to an EMPTY local PostgreSQL database URI}"
[[ -f "$BACKUP_DIR/database.dump" && -f "$BACKUP_DIR/row-counts.tsv" && -f "$BACKUP_DIR/image-manifest.json" ]] || {
  echo "Backup directory is incomplete." >&2; exit 1;
}
if [[ "$NARGIS_LOCAL_TEST_DB_URL" =~ ://[^/@:]+:[^/@]+@ ]]; then
  echo "Do not put a password in the URI." >&2; exit 1
fi
if [[ -z "${PGPASSWORD:-}" ]]; then
  read -rsp "Local test database password (hidden): " PGPASSWORD
  echo
  export PGPASSWORD
fi

python3 - "$NARGIS_LOCAL_TEST_DB_URL" <<'PY'
from urllib.parse import parse_qs, unquote, urlparse
import sys
u = urlparse(sys.argv[1])
host = u.hostname
database = unquote((u.path or "").lstrip("/"))
query = {key.lower() for key in parse_qs(u.query)}
if query.intersection(("host", "hostaddr", "service")):
    raise SystemExit("REFUSED: connection URI cannot override the local target through host/hostaddr/service parameters.")
if host not in ("localhost", "127.0.0.1", "::1"):
    raise SystemExit("REFUSED: restore target must be localhost/127.0.0.1/::1")
if not database or database.lower() in ("postgres", "template0", "template1"):
    raise SystemExit("REFUSED: restore target must be a dedicated local database, not a PostgreSQL system database.")
PY
for name in PGHOST PGHOSTADDR PGSERVICE PGSERVICEFILE; do
  if [[ -n "${!name:-}" ]]; then
    echo "REFUSED: unset $name before running a local restore test." >&2
    exit 1
  fi
done

echo "[1/5] Verify backup checksums..."
python3 - "$BACKUP_DIR" <<'PY'
from pathlib import Path
import hashlib, sys
root = Path(sys.argv[1])
manifest = root / "SHA256SUMS"
for line in manifest.read_text(encoding="utf-8").splitlines():
    expected, name = line.split("  ", 1)
    if Path(name).name != name:
        raise SystemExit(f"Unsafe checksum filename: {name}")
    actual = hashlib.sha256((root / name).read_bytes()).hexdigest()
    if actual != expected:
        raise SystemExit(f"CHECKSUM MISMATCH: {name}")
    print(f"OK: {name}")
PY

echo "[2/5] Refuse non-empty databases..."
EXISTING="$(psql -X -v ON_ERROR_STOP=1 -At --dbname "$NARGIS_LOCAL_TEST_DB_URL" -c "
 SELECT
   (SELECT count(*) FROM pg_namespace
     WHERE nspname NOT IN ('pg_catalog','information_schema','public','pg_toast'))
 + (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname='public')
 + (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE n.nspname='public')
 + (SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
     WHERE n.nspname='public' AND t.typtype IN ('c','d','e','r'));")"
if [[ "$EXISTING" != "0" ]]; then
  echo "REFUSED: target DB contains $EXISTING non-empty user schema/object entries; use a fresh plain PostgreSQL database." >&2
  exit 1
fi

echo "[3/5] Create standard Supabase roles if absent (no passwords)..."
psql -X -v ON_ERROR_STOP=1 --dbname "$NARGIS_LOCAL_TEST_DB_URL" <<'SQL'
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY[
    'anon','authenticated','service_role','authenticator',
    'supabase_admin','supabase_auth_admin','supabase_storage_admin',
    'dashboard_user','pgbouncer'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', r);
    END IF;
  END LOOP;
END $$;
SQL

echo "[4/5] Restore complete archive (schema + data, including auth)..."
pg_restore --single-transaction --exit-on-error --verbose --no-owner --no-acl \
  --dbname "$NARGIS_LOCAL_TEST_DB_URL" "$BACKUP_DIR/database.dump"

echo "[5/5] Compare all table counts and image SHA-256 manifest..."
ACTUAL_COUNTS="$(mktemp)"
TMP_PAYLOADS="$(mktemp)"
ACTUAL_MANIFEST="$(mktemp)"
trap 'rm -f "$ACTUAL_COUNTS" "$TMP_PAYLOADS" "$ACTUAL_MANIFEST"' EXIT

while IFS= read -r query; do
  [[ -z "$query" ]] && continue
  psql -X -v ON_ERROR_STOP=1 -At --dbname "$NARGIS_LOCAL_TEST_DB_URL" -c "$query" >> "$ACTUAL_COUNTS"
done < <(psql -X -v ON_ERROR_STOP=1 -At --dbname "$NARGIS_LOCAL_TEST_DB_URL" -c "
  SELECT format('SELECT %L, count(*) FROM %I.%I;', schemaname||'.'||tablename, schemaname, tablename)
  FROM pg_tables
  WHERE schemaname NOT IN ('pg_catalog','information_schema')
  ORDER BY schemaname, tablename;")

diff -u "$BACKUP_DIR/row-counts.tsv" "$ACTUAL_COUNTS"

psql -X -v ON_ERROR_STOP=1 --dbname "$NARGIS_LOCAL_TEST_DB_URL" -c "\\copy (
  SELECT 'public.entity_photos' AS source_table,
         COALESCE(to_jsonb(t)->>'id', md5(image_b64)) AS source_id, image_b64
  FROM public.entity_photos t WHERE image_b64 IS NOT NULL
  UNION ALL
  SELECT 'public.listing_photos_v5', COALESCE(to_jsonb(t)->>'id', md5(image_b64)), image_b64
  FROM public.listing_photos_v5 t WHERE image_b64 IS NOT NULL
  UNION ALL
  SELECT 'public.ad_requests_v1', COALESCE(to_jsonb(t)->>'id', md5(creative_b64)), creative_b64
  FROM public.ad_requests_v1 t WHERE creative_b64 IS NOT NULL
) TO STDOUT WITH CSV HEADER" > "$TMP_PAYLOADS"

python3 - "$TMP_PAYLOADS" "$ACTUAL_MANIFEST" <<'PY'
import base64, csv, hashlib, json, re, sys
src, dst = sys.argv[1:]
items=[]
with open(src, newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):
        raw = re.sub(r"^data:[^,]+,", "", row.get("image_b64","").strip(), flags=re.I)
        raw = re.sub(r"\s+", "", raw)
        payload=base64.b64decode(raw, validate=True)
        if payload.startswith(b"\xff\xd8\xff"): fmt="jpeg"
        elif payload.startswith(b"RIFF") and payload[8:12]==b"WEBP": fmt="webp"
        elif payload.startswith(b"\x89PNG\r\n\x1a\n"): fmt="png"
        elif payload.startswith(b"\x00\x00\x00") and b"ftypheic" in payload[:32]: fmt="heic"
        else: fmt="unknown"
        items.append({"source_table":row["source_table"],"source_id":row["source_id"],
                      "decoded_bytes":len(payload),"format":fmt,
                      "sha256":hashlib.sha256(payload).hexdigest()})
items.sort(key=lambda x: (x["source_table"], x["source_id"], x["sha256"]))
with open(dst,"w",encoding="utf-8") as f:
    json.dump({"algorithm":"SHA-256","image_count":len(items),"images":items},
              f,ensure_ascii=False,indent=2,sort_keys=True)
PY

diff -u "$BACKUP_DIR/image-manifest.json" "$ACTUAL_MANIFEST"
echo "PASS: restore succeeded; all table row counts and image hashes match."
echo "This proves database restore only. It does not verify Storage object files."
