-- =====================================================================
--  Past balances (and Start a new term). Safe to run again, and fine
--  whether or not new-term.sql was run before: this includes it.
-- =====================================================================

-- Past balance: money a brother still owes from earlier terms, set by the treasurer.
alter table public.members add column if not exists past_balance numeric(10,2) not null default 0;
alter table public.members add column if not exists past_note text;
alter table public.members drop constraint if exists members_past_balance_check;
alter table public.members add constraint members_past_balance_check check (past_balance >= 0);

create table if not exists public.term_archive (
  id uuid primary key default gen_random_uuid(),
  term text not null,
  closed_at timestamptz not null default now(),
  snapshot jsonb not null
);

alter table public.term_archive enable row level security;

drop policy if exists "treasurer reads archive" on public.term_archive;
create policy "treasurer reads archive" on public.term_archive
  for select to authenticated using (is_treasurer());

revoke all on public.term_archive from anon;
grant select on public.term_archive to authenticated;
-- No insert/update/delete rights: only start_new_term() writes here.

-- Closes the current term in one transaction:
--   1. saves a snapshot (settings, roster with paid status and past balances, expenses),
--   2. optionally adds each unpaid brother's dues to his past balance,
--   3. clears expenses, 4. optionally removes Seniors (never treasurers) and
--   moves everyone else up a class, 5. marks everyone unpaid, 6. renames the term.
--   Dues, budgets and past balances carry over.
drop function if exists public.start_new_term(text, boolean, boolean);
create or replace function public.start_new_term(
  new_term text,
  remove_seniors boolean default false,
  move_up boolean default false,
  carry_unpaid boolean default false
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.settings%rowtype;
  archive_id uuid;
begin
  if not is_treasurer() then
    raise exception 'Only the treasurer can start a new term';
  end if;

  new_term := btrim(coalesce(new_term, ''));
  if new_term = '' then
    raise exception 'Give the new term a name';
  end if;

  select * into s from public.settings where id = 1 for update;
  if lower(new_term) = lower(s.term) then
    raise exception 'The new term needs a different name from %', s.term;
  end if;

  insert into public.term_archive (term, snapshot)
  values (s.term, jsonb_build_object(
    'chapter', s.chapter,
    'term', s.term,
    'dues', s.dues,
    'budget', s.budget,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'email', email, 'class', class, 'paid', paid,
                                          'past_balance', past_balance, 'past_note', past_note) order by name)
      from public.members), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'spent_on', spent_on, 'cost', cost, 'category', category) order by spent_on, created_at)
      from public.expenses), '[]'::jsonb)
  ))
  returning id into archive_id;

  -- Unpaid dues become a past balance, noted with the term they're from.
  if carry_unpaid then
    update public.members m
       set past_balance = m.past_balance + (s.dues ->> m.class)::numeric,
           past_note = concat_ws('; ', nullif(btrim(m.past_note), ''), s.term || ' dues')
     where not m.paid and coalesce((s.dues ->> m.class)::numeric, 0) > 0;
  end if;

  delete from public.expenses where true;

  -- Remove graduates before moving anyone up, or the new Seniors would go too.
  if remove_seniors then
    delete from public.members where class = 'Senior' and not is_treasurer;
  end if;

  if move_up then
    update public.members set class = case class
      when 'Junior' then 'Senior'
      when 'Sophomore' then 'Junior'
      when 'Freshman' then 'Sophomore'
      else class end
    where class <> 'Senior';
  end if;

  update public.members set paid = false where paid;
  update public.settings set term = new_term where id = 1;

  return archive_id;
end $$;

revoke execute on function public.start_new_term(text, boolean, boolean, boolean) from public, anon;
grant execute on function public.start_new_term(text, boolean, boolean, boolean) to authenticated;
