#!/usr/bin/env bash
set -euo pipefail
: "${PG_CONTAINER:?isolated container required}"
docker exec "$PG_CONTAINER" createdb -U postgres nargis_trial_v6
run(){ docker exec -i "$PG_CONTAINER" psql -X -v ON_ERROR_STOP=1 -U postgres -d nargis_trial_v6 "$@"; }
run < scripts/cleanup-v6-trial-fixture.sql
run < supabase/migrations/20261210085350_nargis_cleanup_v6_trial_fail_closed_lock_order.sql
run <<'SQL'
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$begin
 begin
 perform nargis_growth_private.claim_trial_v2('20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001');
 raise exception 'missing policy accepted';
 exception when raise_exception then if sqlerrm<>'trial not eligible' then raise;end if;end;
end$$;
insert into public.ad_trial_policy_v2 values(true,false,null,null);
do $$begin
 begin
 perform nargis_growth_private.claim_trial_v2('20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001');
 raise exception 'disabled policy accepted';
 exception when raise_exception then if sqlerrm<>'trial not eligible' then raise;end if;end;
end$$;
update public.ad_trial_policy_v2 set enabled=true,duration_days=1,max_awards=1;
SQL
tmp=$(mktemp -d);trap 'rm -rf "$tmp"' EXIT
attempt(){ run <<SQL
begin;
set local statement_timeout='10s';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select nargis_growth_private.claim_trial_v2('20000000-0000-4000-8000-00000000000$1','50000000-0000-4000-8000-00000000000$1');
select pg_sleep(1);
commit;
SQL
}
set +e
attempt 1 >"$tmp/1" 2>&1 & a=$!
attempt 2 >"$tmp/2" 2>&1 & b=$!
wait "$a"; ra=$?
wait "$b"; rb=$?
set -e
if [ "$ra" = 0 ] && [ "$rb" != 0 ];then grep -q 'trial allocation exhausted' "$tmp/2";
elif [ "$rb" = 0 ] && [ "$ra" != 0 ];then grep -q 'trial allocation exhausted' "$tmp/1";
else cat "$tmp/1" "$tmp/2";exit 1;fi
run <<'SQL'
do $$begin if (select count(*) from nargis_growth_private.trial_awards_v2)<>1 then raise exception 'trial cap violated';end if;end$$;
SQL
echo 'PASS V6 missing/disabled trial policy denied; actual migrated SQL concurrent allocation cap: exactly one award; isolated fixture only'
