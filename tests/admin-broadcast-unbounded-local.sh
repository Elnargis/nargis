#!/usr/bin/env bash
set -Eeuo pipefail
DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
ADMIN_ID="00000000-0000-4000-8000-000000000001"
SESSION_ID="00000000-0000-4000-8000-000000000011"
FAILED=0

echo "== Schema-aware synthetic fixture =="
psql -X -v ON_ERROR_STOP=1 "$DB_URL" -f tests/admin-broadcast-unbounded-local-fixture.sql
echo "== Authorization, marketing consent, duplicate and hourly quota assertions =="
psql -X -v ON_ERROR_STOP=1 "$DB_URL" -f tests/admin-broadcast-unbounded-local-assertions.sql

run_benchmark() {
  local label="$1" area="$2" expected="$3" run started ended elapsed output title sql got
  local -a timings=()
  echo "== Benchmark \${label}: expected \${expected} recipients; authenticated; statement_timeout=8s; five runs =="
  for run in 1 2 3 4 5; do
    title="B\${label}-R\${run}-$(date +%s%N)"
    sql=$(cat <<SQL
BEGIN;
SET LOCAL statement_timeout='8s';
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='\${ADMIN_ID}';
SET LOCAL request.jwt.claims='{"sub":"\${ADMIN_ID}","role":"authenticated","session_id":"\${SESSION_ID}"}';
SELECT public.smart_broadcast_v2('resident','\${area}',NULL,'\${title}','Synthetic local benchmark \${label} run \${run}',true,'#notices',now(),false,'general',NULL);
COMMIT;
SQL
)
    started=$(date +%s%N)
    if output=$(psql -X -qAt -v ON_ERROR_STOP=1 "$DB_URL" -c "$sql" 2>&1); then
      ended=$(date +%s%N); elapsed=$(((ended-started)/1000000))
      got=$(printf '%s\n' "$output" | tail -n 1 | python3 -c 'import json,sys; print(json.load(sys.stdin).get("recipients",-1))')
      if [[ "$got" != "$expected" ]]; then
        echo "FAIL benchmark \${label} run \${run}: expected \${expected}, got \${got}; client_wall_ms=\${elapsed}"
        printf '%s\n' "$output"; FAILED=$((FAILED+1))
      else
        timings+=("$elapsed")
        echo "PASS benchmark \${label} run \${run}: recipients=\${got}; client_wall_ms=\${elapsed}"
      fi
    else
      ended=$(date +%s%N); elapsed=$(((ended-started)/1000000))
      echo "FAIL benchmark \${label} run \${run}: client_wall_ms=\${elapsed}; raw PostgreSQL/psql error follows:"
      printf '%s\n' "$output"; FAILED=$((FAILED+1))
    fi
  done
  if (("\${#timings[@]}" > 0)); then
    printf '%s\n' "\${timings[@]}" | sort -n | awk '
      { a[NR]=$1 }
      END { n=NR; median=(n%2 ? a[(n+1)/2] : (a[n/2]+a[n/2+1])/2);
        p95=a[int((n*0.95)+0.999999)]; if(p95<1)p95=a[n];
        printf "SUMMARY benchmark: successful_runs=%d median_client_wall_ms=%.1f p95_nearest_rank_ms=%.1f max_ms=%d\n",n,median,p95,a[n] }'
  else
    echo "SUMMARY benchmark \${label}: no successful runs"
  fi
}
run_benchmark "10K" "n1" "10000"
run_benchmark "50K" "all" "50000"
if ((FAILED > 0)); then
 echo "FAILED: \${FAILED} benchmark run(s) timed out, errored, or returned an unexpected audience count."
 exit 1
fi
echo "PASS: all ten authenticated benchmark runs completed with exact audience sizes."
