-- Welcome email: when it was sent to a visitor who ticked "OK to email me".
--
-- Empty until sent. The site (src/app/api/welcome-email) and the catch-up job
-- (scripts/send-welcome-emails.mjs) both only send when it is empty, and stamp
-- it first, so each visitor gets the welcome email at most once.
--
-- Additive and idempotent: one new empty column. Run it BEFORE merging the code
-- that uses it. Every value in the last row should read true.

alter table public.visitor_prefs
  add column if not exists welcome_sent_at timestamptz;

notify pgrst, 'reload schema';

select
  exists (select 1 from information_schema.columns where table_schema = 'public'
          and table_name = 'visitor_prefs' and column_name = 'welcome_sent_at') as welcome_column_ok,
  has_table_privilege('service_role', 'public.visitor_prefs', 'update')     as server_can_stamp_ok;
