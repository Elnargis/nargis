-- Candidate only: do not apply to the live NARGIS database until the
-- previously agreed verified-backup gate is satisfied.
--
-- Removes only the two artificial broadcast quotas. Authorization, active
-- session checks, audience validation, marketing consent, duplicate protection,
-- schedule validation, destination validation, and image ownership checks
-- remain exactly as defined in the live function.
BEGIN;

DO $migration$
DECLARE
  v_signature regprocedure :=
    'nargis_growth_private.broadcast_v2(text,text,text,text,text,boolean,text,timestamp with time zone,boolean,text,text)'::regprocedure;
  v_original text;
  v_definition text;
BEGIN
  SELECT pg_get_functiondef(v_signature) INTO v_original;
  v_definition := v_original;

  -- The current deployed definition must contain both exact guard clauses.
  IF v_original !~ $quota$if n>10000 then raise exception 'audience limit';end if;$quota$
     OR v_original !~ $quota$if (select count(*) from public.smart_broadcasts_v1 where created_at>now()-interval '1 hour')>=3 then raise exception 'broadcast rate limit';end if;$quota$ THEN
    RAISE EXCEPTION 'Broadcast definition differs from the reviewed baseline; stop and review manually.';
  END IF;

  v_definition := regexp_replace(
    v_definition,
    $quota$[[:space:]]*if n>10000 then raise exception 'audience limit';end if;[[:space:]]*$quota$,
    E'\n',
    'g'
  );

  v_definition := regexp_replace(
    v_definition,
    $quota$[[:space:]]*if (select count(*) from public.smart_broadcasts_v1 where created_at>now()-interval '1 hour')>=3 then raise exception 'broadcast rate limit';end if;[[:space:]]*$quota$,
    E'\n',
    'g'
  );

  IF v_definition = v_original
     OR v_definition ~ $quota$audience limit|broadcast rate limit$quota$ THEN
    RAISE EXCEPTION 'Quota removal verification failed; no function change was applied.';
  END IF;

  EXECUTE v_definition;
END
$migration$;

COMMIT;
