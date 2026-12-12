create or replace function nargis_private.valid_profile_name_v2(p_name text)
returns boolean language plpgsql immutable set search_path to ''
as $fn$
declare s text:=lower(normalize(btrim(coalesce(p_name,'')),NFKC)); w text; n integer; dominant integer;
begin
 s:=regexp_replace(s,'[ً-ٰٟ]','','g');
 if char_length(s) not between 2 and 60 or s !~ $re$^[[:alpha:]][[:alpha:] .'-]*$$re$ then return false; end if;
 for w in select x from regexp_split_to_table(s,$re$[ .'-]+$re$) x where x<>'' loop
   n:=char_length(w);
   if n not between 2 and 24 or w ~ $re$([[:alpha:]])\1{2,}$re$ or w ~ $re$([[:alpha:]]{2,4})\1{2,}$re$ then return false; end if;
   if n>=8 then
     select max(c) into dominant from (select count(*) c from regexp_split_to_table(w,'') ch group by ch) q;
     if dominant*2>n then return false; end if;
   end if;
 end loop;
 return true;
end
$fn$;
revoke all on function nargis_private.valid_profile_name_v2(text) from public,anon;
grant execute on function nargis_private.valid_profile_name_v2(text) to authenticated,service_role;
alter table public.profiles add constraint profiles_name_quality_v2 check (nargis_private.valid_profile_name_v2(display_name)) not valid;