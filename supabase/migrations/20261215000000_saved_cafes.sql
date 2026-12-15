-- Saved cafes and research opt-in for visitors who sign in with Google.
--
--   saved_cafes    one row per (visitor, cafe) they saved. Visitors who never
--                  sign in keep their list in the browser only.
--   visitor_prefs  research_ok: the visitor ticked "OK to email me" (a short
--                  research chat, and Needle Space coworking meetups). Never
--                  pre-ticked. Only these visitors may be emailed.
--
-- Row-level security: a signed-in visitor reads and writes only their own rows,
-- straight from the browser. anon gets nothing. Deleting the auth user (from the
-- site's "Delete my account", or the Supabase dashboard) removes both.
--
-- Additive and idempotent: it only creates two new, empty tables and their
-- rules. Nothing existing is changed or removed. Run it BEFORE merging the
-- code that uses these tables: paste the whole file into the Supabase SQL editor with nothing
-- highlighted. Every value in the last row should read true.
--
-- To list who agreed to be contacted (run in the SQL editor; never expose it):
--   select u.email, p.research_ok_at, count(s.cafe_id) as saved
--   from public.visitor_prefs p
--   join auth.users u on u.id = p.user_id
--   left join public.saved_cafes s on s.user_id = p.user_id
--   where p.research_ok
--   group by u.email, p.research_ok_at
--   order by saved desc;

create table if not exists public.saved_cafes (
  user_id    uuid not null references auth.users(id) on delete cascade,
  cafe_id    uuid not null references public.cafes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, cafe_id)
);

create table if not exists public.visitor_prefs (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  research_ok    boolean not null default false,
  research_ok_at timestamptz
);

alter table public.saved_cafes   enable row level security;
alter table public.visitor_prefs enable row level security;

-- Created only if missing, so re-running changes nothing.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'saved_cafes' and policyname = 'own saved cafes') then
    create policy "own saved cafes" on public.saved_cafes
      for all to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'visitor_prefs' and policyname = 'own prefs') then
    create policy "own prefs" on public.visitor_prefs
      for all to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
end $$;

-- Automatic Data API grants are off on this project, so anon gets nothing.
grant select, insert, update, delete on table public.saved_cafes   to authenticated, service_role;
grant select, insert, update         on table public.visitor_prefs to authenticated, service_role;
grant delete                         on table public.visitor_prefs to service_role;

notify pgrst, 'reload schema';

select
  to_regclass('public.saved_cafes')   is not null as saved_cafes_ok,
  to_regclass('public.visitor_prefs') is not null as visitor_prefs_ok,
  (select relrowsecurity from pg_class where oid = 'public.saved_cafes'::regclass)   as saved_rls_ok,
  (select relrowsecurity from pg_class where oid = 'public.visitor_prefs'::regclass) as prefs_rls_ok,
  has_table_privilege('authenticated', 'public.saved_cafes', 'insert')  as saved_grant_ok,
  not has_table_privilege('anon', 'public.saved_cafes', 'select')       as anon_blocked_ok;
