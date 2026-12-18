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
  v_recipient_quota text := $quota$ if n>10000 then raise exception 'audience limit';end if;
$quota$;
  v_campaign_quota text := $quota$ if (select count(*) from public.smart_broadcasts_v1 where created_at>now()-interval '1 hour')>=3 then raise exception 'broadcast rate limit';end if;
$quota$;
BEGIN
  SELECT pg_get_functiondef(v_signature) INTO v_original;
  v_definition := v_original;

  -- Fail closed if the live function no longer matches the reviewed clauses.
  IF position(v_recipient_quota IN v_original)=0
     OR position(v_campaign_quota IN v_original)=0 THEN
    RAISE EXCEPTION 'Broadcast definition differs from the reviewed baseline; stop and review manually.';
  END IF;

  v_definition := replace(v_definition, v_recipient_quota, E'\n');
  v_definition := replace(v_definition, v_campaign_quota, E'\n');

  IF v_definition = v_original
     OR position('audience limit' IN v_definition)>0
     OR position('broadcast rate limit' IN v_definition)>0 THEN
    RAISE EXCEPTION 'Quota removal verification failed; no function change was applied.';
  END IF;

  EXECUTE v_definition;
END
$migration$;

COMMIT;
