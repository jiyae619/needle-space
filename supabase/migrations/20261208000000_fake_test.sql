-- THROWAWAY: tests the migrations-applied check. Never run or merge.
alter table public.cafes add column if not exists fake_test_column text;
