\set ON_ERROR_STOP on
DO $schema_probe$
DECLARE v_auth text; v_profile text; v_sessions text; v_missing text;
BEGIN
 SELECT string_agg(format('%I:%s nullable=%s default=%s',column_name,data_type,is_nullable,coalesce(column_default,'<none>')),'; ' ORDER BY ordinal_position)
 INTO v_auth FROM information_schema.columns WHERE table_schema='auth' AND table_name='users';
 SELECT string_agg(format('%I:%s nullable=%s default=%s',column_name,data_type,is_nullable,coalesce(column_default,'<none>')),'; ' ORDER BY ordinal_position)
 INTO v_profile FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles';
 SELECT string_agg(format('%I:%s nullable=%s default=%s',column_name,data_type,is_nullable,coalesce(column_default,'<none>')),'; ' ORDER BY ordinal_position)
 INTO v_sessions FROM information_schema.columns WHERE table_schema='auth' AND table_name='sessions';
 RAISE NOTICE 'SCHEMA auth.users: %',coalesce(v_auth,'<missing>');
 RAISE NOTICE 'SCHEMA public.profiles: %',coalesce(v_profile,'<missing>');
 RAISE NOTICE 'SCHEMA auth.sessions: %',coalesce(v_sessions,'<missing>');
 IF to_regclass('auth.users') IS NULL OR to_regclass('auth.sessions') IS NULL OR to_regclass('public.profiles') IS NULL
 OR to_regclass('public.admin_members') IS NULL OR to_regclass('nargis_growth_private.notification_permissions_v2') IS NULL
 OR to_regclass('public.notice_preferences_v2') IS NULL
 OR to_regprocedure('public.smart_broadcast_v2(text,text,text,text,text,boolean,text,timestamp with time zone,boolean,text,text)') IS NULL
 THEN RAISE EXCEPTION 'Required broadcast schema objects are missing after migration replay'; END IF;
 IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='auth' AND table_name='users' AND column_name='id' AND data_type='uuid')
 OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='auth' AND table_name='users' AND column_name='email')
 OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='auth' AND table_name='users' AND column_name='encrypted_password')
 OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='id' AND data_type='uuid')
 OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='display_name')
 OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='area_id')
 OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='auth' AND table_name='sessions' AND column_name='id' AND data_type='uuid')
 OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='auth' AND table_name='sessions' AND column_name='user_id' AND data_type='uuid')
 THEN RAISE EXCEPTION 'Local schema does not match the minimum fixture column contract'; END IF;
 SELECT string_agg(format('%I.%I.%I',table_schema,table_name,column_name),', ')
 INTO v_missing FROM information_schema.columns
 WHERE (table_schema,table_name) IN (('auth','users'),('auth','sessions'),('public','profiles'))
 AND is_nullable='NO' AND column_default IS NULL AND is_generated='NEVER'
 AND NOT ((table_schema='auth' AND table_name='users' AND column_name IN ('id','aud','role','email','encrypted_password','email_confirmed_at','raw_app_meta_data','raw_user_meta_data'))
 OR (table_schema='auth' AND table_name='sessions' AND column_name IN ('id','user_id'))
 OR (table_schema='public' AND table_name='profiles' AND column_name IN ('id','display_name','area_id')));
 IF v_missing IS NOT NULL THEN RAISE EXCEPTION 'Fixture stopped: additional NOT NULL/no-default columns require reviewed values: %',v_missing; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.areas WHERE id='n1') OR NOT EXISTS(SELECT 1 FROM public.areas WHERE id='n2')
 THEN RAISE EXCEPTION 'Expected seeded local areas n1 and n2 are absent'; END IF;
END
$schema_probe$;

INSERT INTO auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
VALUES
('00000000-0000-4000-8000-000000000001','authenticated','authenticated','broadcast-admin@example.invalid','',now(),'{"provider":"email","providers":["email"]}','{}'),
('00000000-0000-4000-8000-000000000002','authenticated','authenticated','broadcast-denied@example.invalid','',now(),'{"provider":"email","providers":["email"]}','{}');
INSERT INTO auth.sessions(id,user_id) VALUES
('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001'),
('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002');
INSERT INTO public.admin_members(user_id) VALUES
('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO nargis_growth_private.notification_permissions_v2(user_id,can_send,can_manage) VALUES
('00000000-0000-4000-8000-000000000001',true,false),('00000000-0000-4000-8000-000000000002',false,false);

INSERT INTO auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
SELECT md5('nargis-broadcast-recipient-'||g)::uuid,'authenticated','authenticated',
'broadcast-recipient-'||g||'@example.invalid','',now(),'{"provider":"email","providers":["email"]}','{}'
FROM generate_series(1,50000) AS g;
INSERT INTO public.profiles(id,display_name,area_id)
SELECT md5('nargis-broadcast-recipient-'||g)::uuid,'Fixture resident '||g,
CASE WHEN g<=10000 THEN 'n1' ELSE 'n2' END FROM generate_series(1,50000) AS g;
INSERT INTO public.notice_preferences_v2(user_id,app_role,marketing_enabled,categories)
VALUES (md5('nargis-broadcast-recipient-1')::uuid,'resident',true,'{}'),
       (md5('nargis-broadcast-recipient-2')::uuid,'resident',false,'{}');
DO $fixture_assertions$
BEGIN
 IF (SELECT count(*) FROM public.profiles WHERE area_id='n1')<>10000
 OR (SELECT count(*) FROM public.profiles WHERE area_id='n2')<>40000
 THEN RAISE EXCEPTION 'Synthetic audience counts are not exactly 10,000 / 40,000'; END IF;
 IF EXISTS(SELECT 1 FROM nargis_growth_private.push_subscriptions_v1)
 THEN RAISE EXCEPTION 'Push subscriptions unexpectedly exist in clean local fixture; refusing Push job creation'; END IF;
 RAISE NOTICE 'PASS synthetic fixture: 50,000 residents; zero Push subscriptions; worker is not started';
END
$fixture_assertions$;
