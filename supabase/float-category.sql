-- =====================================================================
--  Adds the Float category. Safe to run again.
-- =====================================================================
alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check
  check (category in ('Housing','Social','Rush','Brotherhood','Mardi Gras','Float','Senior Week','Misc'));

update public.settings set budget = budget || '{"Float":0}'::jsonb
  where not (budget ? 'Float');

alter table public.settings alter column budget set default
  '{"Housing":0,"Social":0,"Rush":0,"Brotherhood":0,"Mardi Gras":0,"Float":0,"Senior Week":0,"Misc":0}'::jsonb;
