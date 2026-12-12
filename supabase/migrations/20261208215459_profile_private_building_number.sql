-- Applied to dedicated staging only, version verified from Supabase migration history.
alter table public.profiles add column building_number text constraint profiles_building_number_check check (building_number is null or (char_length(btrim(building_number)) between 1 and 20 and building_number=btrim(building_number)));
grant select (building_number), insert (building_number), update (building_number) on public.profiles to authenticated;
comment on column public.profiles.building_number is 'Private self-reported building number; not public directory or verified address.';
