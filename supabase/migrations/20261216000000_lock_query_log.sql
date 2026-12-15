-- Make the search log private again.
--
-- nl_query_log holds the text of every search typed on the site. The first AI
-- migration made it readable by anyone with the public (anon) key, and
-- 20260928000000_architecture_upgrade.sql meant to close that, but on
-- 2026-12-15 the live database still let anon read it. Only the server (service
-- role) writes it, and only scripts read it, so nobody else needs access.
--
-- This removes the public read rule and the anon/authenticated grants. It
-- changes no data. Supabase will warn about "destructive operations" because of
-- the words drop and revoke: they only remove the public's access to this table.
-- Safe to run more than once. Every value in the last row should read true.

drop policy if exists "Public query log is readable by everyone" on public.nl_query_log;
revoke all on table public.nl_query_log from anon, authenticated;
grant select, insert on table public.nl_query_log to service_role;

notify pgrst, 'reload schema';

select
  not has_table_privilege('anon', 'public.nl_query_log', 'select')          as anon_blocked_ok,
  not has_table_privilege('authenticated', 'public.nl_query_log', 'select') as signed_in_blocked_ok,
  has_table_privilege('service_role', 'public.nl_query_log', 'insert')      as server_can_log_ok,
  not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'nl_query_log'
              and policyname = 'Public query log is readable by everyone')  as public_policy_gone_ok;
