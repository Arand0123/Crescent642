-- =====================================================================
--  Expected Freshmen: how many the treasurer expects this term, for
--  budget planning before they're on the roster. Safe to run again.
-- =====================================================================
alter table public.settings add column if not exists expected_freshmen int not null default 0;
alter table public.settings drop constraint if exists settings_expected_freshmen_check;
alter table public.settings add constraint settings_expected_freshmen_check
  check (expected_freshmen between 0 and 1000);
