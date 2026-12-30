-- A constant-only view for checking the website's Supabase connection.
-- It contains no school records.
create or replace view public.ecole_connection_status as
select 'ecole-ms'::text as project, 1 as version;
