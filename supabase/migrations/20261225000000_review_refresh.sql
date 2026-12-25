-- Monthly review refresh: when each cafe was last re-read, when something about
-- working there last changed, and one row per Google call for the monthly cap.
--
-- Additive and idempotent. Run it BEFORE merging the code that uses it. Every
-- value in the last row should read true.

alter table public.cafes
  add column if not exists reviews_refreshed_at timestamptz,
  add column if not exists reviews_changed_at   timestamptz;

create table if not exists public.google_review_calls (
  id              bigserial   primary key,
  google_place_id text        not null,
  called_at       timestamptz not null default now()
);
create index if not exists google_review_calls_called_at on public.google_review_calls (called_at);
alter table public.google_review_calls enable row level security;   -- service role only
grant select, insert on public.google_review_calls to service_role;
grant usage, select on sequence public.google_review_calls_id_seq to service_role;

-- Count the calls already made this month (only into an empty table).
insert into public.google_review_calls (google_place_id, called_at)
select google_place_id, reviews_checked_at from public.cafes
where google_place_id is not null
  and reviews_checked_at >= date_trunc('month', now())
  and not exists (select 1 from public.google_review_calls);

notify pgrst, 'reload schema';

select
  exists (select 1 from information_schema.columns where table_schema = 'public'
          and table_name = 'cafes' and column_name = 'reviews_refreshed_at') as refreshed_column_ok,
  exists (select 1 from information_schema.columns where table_schema = 'public'
          and table_name = 'cafes' and column_name = 'reviews_changed_at')   as changed_column_ok,
  has_table_privilege('service_role', 'public.google_review_calls', 'insert') as call_log_ok;
