-- =====================================================================
--  Chapter Dues Ledger: database setup
--  Run once in Supabase: SQL Editor > New query > paste all of this > Run.
--  BEFORE RUNNING: edit the last section (your name, email and class).
--  Safe to run again later; it won't erase data.
-- =====================================================================

-- ---------- Tables ----------
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  chapter text not null default 'Our Chapter',
  term text not null default 'Spring 2027',
  dues jsonb not null default '{"Senior":0,"Junior":0,"Sophomore":0,"Freshman":0}',
  budget jsonb not null default '{"Housing":0,"Social":0,"Rush":0,"Brotherhood":0,"Mardi Gras":0,"Senior Week":0,"Misc":0}'
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text unique check (email = lower(email)),  -- may be blank until collected; he can't sign in until it's set
  class text not null check (class in ('Senior','Junior','Sophomore','Freshman')),
  paid boolean not null default false,
  is_treasurer boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  spent_on date not null,
  cost numeric(10,2) not null check (cost > 0),
  category text not null,
  created_at timestamptz not null default now()
);

-- ---------- Changes for existing databases (safe to re-run) ----------
-- Brothers can be on the roster before their email is collected.
alter table public.members alter column email drop not null;

-- The seven expense categories. Re-created here so older databases pick up new ones.
alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check
  check (category in ('Housing','Social','Rush','Brotherhood','Mardi Gras','Senior Week','Misc'));

-- Every category has a budget entry.
update public.settings set budget = budget || '{"Senior Week":0}'::jsonb
  where not (budget ? 'Senior Week');
alter table public.settings alter column budget set default
  '{"Housing":0,"Social":0,"Rush":0,"Brotherhood":0,"Mardi Gras":0,"Senior Week":0,"Misc":0}'::jsonb;

-- ---------- Helper functions ----------
create or replace function public.my_email() returns text
language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where email = my_email())
$$;

create or replace function public.is_treasurer() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where email = my_email() and is_treasurer)
$$;

-- Total dues of everyone on the roster. Brothers can't see each other,
-- but every split is (cost x my dues / total dues), so they need this one number.
create or replace function public.dues_pool() returns numeric
language sql stable security definer set search_path = public as $$
  select case when is_member()
    then coalesce(sum((s.dues ->> m.class)::numeric), 0) else 0 end
  from members m cross join settings s
$$;

-- Functions are executable by PUBLIC by default, so revoke from public too.
revoke execute on function public.dues_pool() from public, anon;
grant execute on function public.dues_pool() to authenticated;

-- Never leave the chapter without a treasurer (no one could fix the roster).
create or replace function public.keep_a_treasurer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_treasurer and (tg_op = 'DELETE' or not new.is_treasurer)
     and not exists (select 1 from members where is_treasurer and id <> old.id) then
    raise exception 'The chapter needs at least one treasurer';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists keep_a_treasurer on public.members;
create trigger keep_a_treasurer before update or delete on public.members
  for each row execute function public.keep_a_treasurer();

-- ---------- Table access ----------
-- Newer Supabase projects don't expose new tables to the API by default.
-- Signed-in users get table access here; the security rules below still
-- decide which rows each person can see or change. Signed-out visitors get nothing.
grant usage on schema public to authenticated;
grant select, update on public.settings to authenticated;
grant select, insert, update, delete on public.members, public.expenses to authenticated;
revoke all on public.settings, public.members, public.expenses from anon;

-- ---------- Security rules ----------
alter table public.settings enable row level security;
alter table public.members  enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "members read settings" on public.settings;
create policy "members read settings" on public.settings
  for select to authenticated using (is_member());

drop policy if exists "treasurer edits settings" on public.settings;
create policy "treasurer edits settings" on public.settings
  for update to authenticated using (is_treasurer()) with check (is_treasurer());

-- A brother sees only his own row; the treasurer sees everyone.
drop policy if exists "read own row" on public.members;
create policy "read own row" on public.members
  for select to authenticated using (email = my_email() or is_treasurer());

drop policy if exists "treasurer manages roster" on public.members;
create policy "treasurer manages roster" on public.members
  for all to authenticated using (is_treasurer()) with check (is_treasurer());

drop policy if exists "members read expenses" on public.expenses;
create policy "members read expenses" on public.expenses
  for select to authenticated using (is_member());

drop policy if exists "treasurer manages expenses" on public.expenses;
create policy "treasurer manages expenses" on public.expenses
  for all to authenticated using (is_treasurer()) with check (is_treasurer());

-- ---------- Live updates ----------
do $$
declare t text;
begin
  foreach t in array array['settings','members','expenses'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
--  EDIT THIS: make yourself the first treasurer.
--  Use the email you'll sign in with. Class must be Senior, Junior,
--  Sophomore or Freshman.
-- =====================================================================
insert into public.members (name, email, class, is_treasurer)
values ('Your Name', lower('you@example.com'), 'Senior', true)
on conflict (email) do update set is_treasurer = true;
