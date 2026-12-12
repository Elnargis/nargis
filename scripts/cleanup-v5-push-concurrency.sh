#!/usr/bin/env bash
set -euo pipefail
: "${PG_CONTAINER:?isolated container required}"
docker exec "$PG_CONTAINER" createdb -U postgres nargis_push_v5
run(){ docker exec -i "$PG_CONTAINER" psql -X -v ON_ERROR_STOP=1 -U postgres -d nargis_push_v5 "$@"; }
run < scripts/cleanup-v5-push-fixture.sql
run < supabase/migrations/20261210074411_nargis_cleanup_v4_push_registration_guard.sql
# Actual migrated function; two concurrent transactions attempt to exceed the five-device cap.
tmp=$(mktemp -d);trap 'rm -rf "$tmp"' EXIT
attempt(){ run <<SQL
begin;
set local statement_timeout='10s';
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select nargis_growth_private.push_register_v1('resident','https://fcm.googleapis.com/isolated-$1',repeat('a',87),repeat('b',22),true);
select pg_sleep(1);
commit;
SQL
}
set +e
attempt 5 >"$tmp/5" 2>&1 & a=$!
attempt 6 >"$tmp/6" 2>&1 & b=$!
wait "$a"; ra=$?
wait "$b"; rb=$?
set -e
if [ "$ra" = 0 ] && [ "$rb" != 0 ];then grep -q 'device limit' "$tmp/6";
elif [ "$rb" = 0 ] && [ "$ra" != 0 ];then grep -q 'device limit' "$tmp/5";
else cat "$tmp/5" "$tmp/6";exit 1;fi
run <<'SQL'
do $$begin if (select count(*) from nargis_growth_private.push_subscriptions_v1)<>5 then raise exception 'device cap violated';end if;end$$;
begin;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select nargis_growth_private.push_register_v1('resident','https://fcm.googleapis.com/isolated-1',null,null,false);
do $$begin if (select count(*) from nargis_growth_private.push_subscriptions_v1)<>5 then raise exception 'foreign disable altered another account';end if;end$$;
rollback;
SQL
echo 'PASS actual migrated SQL concurrent registration: exactly one succeeds, one device limit, total five; foreign disable denied; isolated fixture only'
