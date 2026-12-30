-- Searchable views over the saved data. Safe to run again. Row level security still applies.
create or replace view public.v_records with (security_invoker = true) as
select split_part(m.key, ':', 1) as module, m.key as record_key, i.n as item_no, i.record
from public.app_settings m
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(m.value) = 'array' then m.value else jsonb_build_array(m.value) end) with ordinality i(record, n);

create or replace view public.v_enrolment with (security_invoker = true) as
select term_id, class_key, section, adm_no, name, gender,
  data->>'dob' as date_of_birth, data->>'guardianName' as guardian_name, data->>'guardianPhone' as guardian_phone,
  data->>'guardianAddress' as guardian_address, data->>'nationality' as nationality, data->>'placeOfBirth' as place_of_birth,
  data->>'countryOfBirth' as country_of_birth, data->>'homeLanguage' as home_language, data->>'nrc' as nrc,
  data->>'joinedDate' as joined_date, data->>'previousAdmNo' as previous_adm_no
from public.students;

grant select on public.v_records, public.v_enrolment to authenticated;
