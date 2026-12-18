#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# NARGIS full database backup (schema + data, including auth schema).
# Set NARGIS_SOURCE_DB_URL to a connection URI WITHOUT a password.
# Prompt once; PGPASSWORD is held only in this process environment, never written to disk.

command -v pg_dump >/dev/null || { echo "pg_dump is required" >&2; exit 1; }
command -v pg_restore >/dev/null || { echo "pg_restore is required" >&2; exit 1; }
command -v psql >/dev/null || { echo "psql is required" >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required" >&2; exit 1; }
: "${NARGIS_SOURCE_DB_URL:?Set NARGIS_SOURCE_DB_URL to the source database URI (omit password)}"

if [[ "$NARGIS_SOURCE_DB_URL" =~ ://[^/@:]+:[^/@]+@ ]]; then
  echo "Do not put a password in the URI." >&2
  exit 1
fi
python3 - "$NARGIS_SOURCE_DB_URL" <<'PY'
from urllib.parse import parse_qs, unquote, urlparse
import sys
u = urlparse(sys.argv[1])
host = (u.hostname or "").lower()
user = unquote(u.username or "")
database = unquote((u.path or "").lstrip("/"))
query_values = parse_qs(u.query)
query = {key.lower() for key in query_values}
if query.intersection(("host", "hostaddr", "service", "password")):
    raise SystemExit("REFUSED: source URI cannot override its pinned host/service or embed a password.")
sslmode = (query_values.get("sslmode") or [""])[0].lower()
if sslmode not in ("require", "verify-ca", "verify-full"):
    raise SystemExit("REFUSED: source URI must require TLS with sslmode=require, verify-ca, or verify-full.")
if database.lower() != "postgres":
    raise SystemExit("REFUSED: source URI must target the project's postgres database.")
project_ref = "tvjghotcgsdzafnkeudn"
if "bgvexegmjzzwjnovikqx" in host + " " + user:
    raise SystemExit("REFUSED: this is the old production project, not the approved staging source.")
direct = host == f"db.{project_ref}.supabase.co"
pooler = host.endswith(".pooler.supabase.com") and project_ref in user
if not (direct or pooler):
    raise SystemExit("REFUSED: use the direct DB host or Supabase pooler identity for staging project tvjghotcgsdzafnkeudn.")
PY
for name in PGHOST PGHOSTADDR PGSERVICE PGSERVICEFILE; do
  if [[ -n "${!name:-}" ]]; then
    echo "REFUSED: unset $name before running a staging backup." >&2
    exit 1
  fi
done
if [[ -z "${PGPASSWORD:-}" ]]; then
  read -rsp "Source database password (hidden): " PGPASSWORD
  echo
  export PGPASSWORD
fi

ROOT="${1:-./nargis-backup-$(date -u +%Y%m%dT%H%M%SZ)}"
PARENT="$(dirname "$ROOT")"
mkdir -p "$PARENT"
if ! mkdir -m 700 "$ROOT"; then
  echo "Refusing to overwrite an existing backup directory: $ROOT" >&2
  exit 1
fi
chmod 700 "$ROOT"
ROOT="$(cd "$ROOT" && pwd)"
TMP="$ROOT/.image-payloads.csv"
trap 'rm -f "$TMP"' EXIT

echo "[1/5] Full custom archive (all schemas and data, including auth)..."
pg_dump --format=custom --no-owner --no-acl --verbose \
  --dbname "$NARGIS_SOURCE_DB_URL" --file "$ROOT/database.dump"
pg_restore --list "$ROOT/database.dump" >/dev/null

echo "[2/5] Extract readable schema and data from the same archive snapshot..."
pg_restore --schema-only --no-owner --no-acl \
  --file "$ROOT/schema.sql" "$ROOT/database.dump"
pg_restore --data-only --no-owner --no-acl \
  --file "$ROOT/data.sql" "$ROOT/database.dump"

echo "[3/5] Count every non-system table (includes auth)..."
: > "$ROOT/row-counts.tsv"
while IFS= read -r query; do
  [[ -z "$query" ]] && continue
  psql -X -v ON_ERROR_STOP=1 -At --dbname "$NARGIS_SOURCE_DB_URL" -c "$query" >> "$ROOT/row-counts.tsv"
done < <(psql -X -v ON_ERROR_STOP=1 -At --dbname "$NARGIS_SOURCE_DB_URL" -c "
  SELECT format('SELECT %L, count(*) FROM %I.%I;', schemaname||'.'||tablename, schemaname, tablename)
  FROM pg_tables
  WHERE schemaname NOT IN ('pg_catalog','information_schema')
  ORDER BY schemaname, tablename;")

echo "[4/5] Build SHA-256 manifest for legacy Base64 image rows..."
psql -X -v ON_ERROR_STOP=1 --dbname "$NARGIS_SOURCE_DB_URL" -c "\\copy (
  SELECT 'public.entity_photos' AS source_table,
         COALESCE(to_jsonb(t)->>'id', md5(image_b64)) AS source_id, image_b64
  FROM public.entity_photos t WHERE image_b64 IS NOT NULL
  UNION ALL
  SELECT 'public.listing_photos_v5', COALESCE(to_jsonb(t)->>'id', md5(image_b64)), image_b64
  FROM public.listing_photos_v5 t WHERE image_b64 IS NOT NULL
  UNION ALL
  SELECT 'public.ad_requests_v1', COALESCE(to_jsonb(t)->>'id', md5(creative_b64)), creative_b64
  FROM public.ad_requests_v1 t WHERE creative_b64 IS NOT NULL
) TO STDOUT WITH CSV HEADER" > "$TMP"

python3 - "$TMP" "$ROOT/image-manifest.json" <<'PY'
import base64, csv, hashlib, json, re, sys
src, dst = sys.argv[1:]
items = []
with open(src, newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):
        raw = row["image_b64"] if "image_b64" in row else row.get("creative_b64", "")
        # COPY's UNION output column name is image_b64 (first SELECT).
        if not raw:
            raw = row.get("image_b64", "")
        raw = re.sub(r"^data:[^,]+,", "", raw.strip(), flags=re.I)
        raw = re.sub(r"\s+", "", raw)
        payload = base64.b64decode(raw, validate=True)
        if payload.startswith(b"\xff\xd8\xff"): fmt = "jpeg"
        elif payload.startswith(b"RIFF") and payload[8:12] == b"WEBP": fmt = "webp"
        elif payload.startswith(b"\x89PNG\r\n\x1a\n"): fmt = "png"
        elif payload.startswith(b"\x00\x00\x00") and b"ftypheic" in payload[:32]: fmt = "heic"
        else: fmt = "unknown"
        items.append({"source_table": row["source_table"], "source_id": row["source_id"],
                      "decoded_bytes": len(payload), "format": fmt,
                      "sha256": hashlib.sha256(payload).hexdigest()})
items.sort(key=lambda x: (x["source_table"], x["source_id"], x["sha256"]))
with open(dst, "w", encoding="utf-8") as f:
    json.dump({"algorithm":"SHA-256","image_count":len(items),"images":items},
              f, ensure_ascii=False, indent=2, sort_keys=True)
print(f"Manifest: {len(items)} image rows")
PY

echo "[5/5] Checksums and backup metadata..."
python3 - "$ROOT" <<'PY'
from pathlib import Path
import hashlib, sys
root = Path(sys.argv[1])
names = ["database.dump", "schema.sql", "data.sql", "row-counts.tsv", "image-manifest.json"]
lines = []
for name in names:
    digest = hashlib.sha256((root / name).read_bytes()).hexdigest()
    lines.append(f"{digest}  {name}")
(root / "SHA256SUMS").write_text("\\n".join(lines) + "\\n", encoding="utf-8")
PY
cat > "$ROOT/backup-info.txt" <<EOF
created_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)
source_project=nargis-phone-staging
database_archive=database.dump
includes_auth_schema=yes
storage_object_files=NOT_INCLUDED
EOF
echo "Backup completed: $ROOT"
echo "IMPORTANT: Storage object bytes are not part of PostgreSQL dumps; back them up separately before any Storage migration."
