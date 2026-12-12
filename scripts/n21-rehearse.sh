#!/usr/bin/env bash
# Isolated PostgreSQL 17 rehearsal ONLY. Never connects to the hosted database.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
for cmd in docker python3 sha256sum timeout; do
  command -v "$cmd" >/dev/null || { echo "BLOCKED: $cmd missing"; exit 2; }
done
docker info >/dev/null 2>&1 || { echo 'BLOCKED: Docker daemon unavailable'; exit 2; }
work=$(mktemp -d "$HOME/nargis-rehearsal.XXXXXXXX")
name="nargis-rehearsal-$(basename "$work" | tr -cd '[:alnum:]' | tr '[:upper:]' '[:lower:]')"
cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; }
trap cleanup EXIT
exec > >(tee "$work/report.txt") 2>&1
printf 'ISOLATED ONLY; private output: %s\n' "$work"
# No published port, no remote networking inside the database container, no real credentials.
timeout 300 docker pull postgres:17 >/dev/null
docker image inspect postgres:17 --format '{{index .RepoDigests 0}}'
docker run -d --name "$name" --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17 >/dev/null
for i in $(seq 1 60); do
  if docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
psql_db() { docker exec -i "$name" psql -X -U postgres -v ON_ERROR_STOP=1 -d "$1" "${@:2}"; }
psql_db postgres -Atc 'select version();'
psql_db postgres <<'SQL'
create role anon nologin;
create role authenticated nologin;
create database nargis_baseline;
create database nargis_rehearsal;
SQL
# Emulates the narrow SQL auth interface solely for local RLS testing; not real Supabase Auth.
psql_db nargis_baseline <<'SQL'
create schema auth;
create table auth.users(id uuid primary key,email text unique,email_confirmed_at timestamptz,created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
SQL
mapfile -t applied < <(find supabase/migrations -maxdepth 1 -name '*.sql' | sort)
[[ ${#applied[@]} == 16 ]] || { echo 'BLOCKED: unexpected applied migration-file count'; exit 2; }
for f in "${applied[@]}"; do
  printf 'ISOLATED CANONICAL SCHEMA %s\n' "$f"
  psql_db nargis_baseline < "$f" >/dev/null
done
# Actual pg_dump/pg_restore round trip of reconstructed baseline only.
docker exec "$name" pg_dump -U postgres -Fc nargis_baseline > "$work/baseline.dump"
(cd "$work"; sha256sum baseline.dump > SHA256SUMS; sha256sum -c SHA256SUMS)
docker exec -i "$name" pg_restore -U postgres --exit-on-error -d nargis_rehearsal < "$work/baseline.dump"
for db in nargis_baseline nargis_rehearsal; do
  psql_db "$db" -Atc "select (select count(*) from public.areas),(select count(*) from public.categories),(select count(*) from auth.users),(select count(*) from pg_tables where schemaname='public');" > "$work/$db.counts"
  docker exec "$name" pg_dump -U postgres --schema-only --no-owner "$db" | sed '/^\\restrict /d; /^\\unrestrict /d' > "$work/$db.schema"
done
cmp "$work/nargis_baseline.counts" "$work/nargis_rehearsal.counts"
# PostgreSQL 17 may flatten nested AND nodes on dump/restore.
# Accept only the two exact representations observed in the diagnostic.
python3 - "$work" <<'PY'
from pathlib import Path
import difflib
import sys
work = Path(sys.argv[1])
old = "    CONSTRAINT entity_photos_image_b64_check CHECK ((((length(image_b64) >= 16) AND (length(image_b64) <= 128000)) AND ((length(image_b64) % 4) = 0) AND (image_b64 ~ '^/9j/[A-Za-z0-9+/]*={0,2}$'::text))),"
canonical = "    CONSTRAINT entity_photos_image_b64_check CHECK (((length(image_b64) >= 16) AND (length(image_b64) <= 128000) AND ((length(image_b64) % 4) = 0) AND (image_b64 ~ '^/9j/[A-Za-z0-9+/]*={0,2}$'::text))),"
def normalize(path):
    lines = path.read_text().splitlines(keepends=True)
    matches = [i for i, line in enumerate(lines) if line.rstrip("\n") in (old, canonical)]
    if len(matches) != 1:
        raise SystemExit("BLOCKED: expected exactly one known image CHECK representation")
    lines[matches[0]] = canonical + "\n"
    return lines
a = normalize(work / "nargis_baseline.schema")
b = normalize(work / "nargis_rehearsal.schema")
if a != b:
    sys.stderr.writelines(difflib.unified_diff(a, b, fromfile="baseline", tofile="restored"))
    raise SystemExit("BLOCKED: schema mismatch beyond the reviewed CHECK representation")
print("PASS: full schema comparison with exact CHECK normalization")
PY
[[ $(cat "$work/nargis_rehearsal.counts") == '2|15|0|26' ]]
echo 'PASS: isolated baseline dump/restore, counts and schema match'
psql_db nargis_rehearsal < scripts/n21-role-smoke.sql
# This verifies the canonical applied-schema snapshot locally only. No remote migration runs here.
echo 'PASS: isolated PostgreSQL rehearsal complete'
echo 'REMOTE_MIGRATIONS=0; RELEASE_READINESS=NOT_ASSESSED'
