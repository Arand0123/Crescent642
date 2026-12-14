// Turns a parsed workbook into one SQL script for Supabase's SQL Editor.
// Run as one query, so it's all-or-nothing. Safe to run again: brothers are
// matched by email (or by name when the file has no email), expenses are only
// added once, and an import never marks anyone unpaid or removes a treasurer.

const lit = (v) => (v == null ? 'null' : `'${String(v).replace(/\u0000/g, '').replace(/'/g, "''")}'`);
const bool = (v) => (v ? 'true' : 'false');
const json = (obj) => `${lit(JSON.stringify(obj))}::jsonb`;

export function buildImportSql({ dues, budget, members, expenses }, { preamble = '', source = 'workbook' } = {}) {
  const out = [];
  out.push(`-- Chapter Dues import from ${source.replace(/[\r\n]/g, ' ')}`);
  out.push(`-- ${members.length} brothers, ${expenses.length} expenses. Paste all of this into SQL Editor and Run.`);
  out.push(`-- It runs as one transaction: if anything fails, nothing changes. Safe to run again.`);
  if (preamble) out.push('', preamble.trim());

  // Settings: only what the file has; anything missing keeps its current value.
  out.push('', '-- Dues and budget, matched by class and category name');
  out.push(`update public.settings set dues = dues || ${json(dues)}, budget = budget || ${json(budget)} where id = 1;`);

  // Roster
  out.push('', 'drop table if exists import_roster, import_match, import_expenses;');
  out.push('create temp table import_roster (row_no int, name text, email text, class text, paid boolean, treasurer boolean);');
  if (members.length) {
    out.push('insert into import_roster values');
    out.push(members.map((m, i) => `  (${i + 1}, ${lit(m.name)}, ${lit(m.email)}, ${lit(m.class)}, ${bool(m.paid)}, ${bool(m.treasurer)})`).join(',\n') + ';');
  }
  out.push(`
-- Match each row to a brother already on the roster: by email first, then by name.
create temp table import_match as
select i.*,
  coalesce(
    (select m.id from public.members m where i.email is not null and m.email = i.email),
    (select m.id from public.members m where lower(m.name) = lower(i.name) order by (m.email is null) desc, m.created_at limit 1)
  ) as member_id
from import_roster i;

-- A brother on the roster without an email gets the one from the file (if no one else has it).
update public.members m set email = x.email
from import_match x
where x.member_id = m.id and m.email is null and x.email is not null
  and not exists (select 1 from public.members o where o.email = x.email);

-- Update name and class. Paid and treasurer only ever switch on, never off.
update public.members m set
  name = x.name,
  class = x.class,
  paid = m.paid or x.paid,
  is_treasurer = m.is_treasurer or x.treasurer
from import_match x
where x.member_id = m.id;

-- New brothers.
insert into public.members (name, email, class, paid, is_treasurer)
select name, email, class, paid, treasurer from import_match where member_id is null order by row_no;`);

  // Expenses
  out.push('', 'create temp table import_expenses (name text, spent_on date, cost numeric(10,2), category text);');
  if (expenses.length) {
    out.push('insert into import_expenses values');
    out.push(expenses.map((e) => `  (${lit(e.name)}, ${lit(e.spent_on)}, ${Number(e.cost).toFixed(2)}, ${lit(e.category)})`).join(',\n') + ';');
  }
  out.push(`insert into public.expenses (name, spent_on, cost, category)
select i.name, i.spent_on, i.cost, i.category from import_expenses i
where not exists (
  select 1 from public.expenses e
  where e.name = i.name and e.spent_on = i.spent_on and e.cost = i.cost and e.category = i.category
);`);

  // What happened, shown as the result table in SQL Editor.
  out.push(`
select 'Brothers added' as result, count(*)::text as detail from import_match where member_id is null
union all
select 'Brothers updated', count(*)::text from import_match where member_id is not null
union all
select 'Email in file differs; kept the current one', x.name || ': kept ' || m.email || ', file has ' || x.email
  from import_match x join public.members m on m.id = x.member_id
  where x.email is not null and m.email is not null and m.email <> x.email
union all
select 'On the website but not in the file (not removed)', m.name
  from public.members m where not exists (select 1 from import_match x where x.member_id = m.id)
    and not exists (select 1 from import_roster r where lower(r.name) = lower(m.name))
union all
select 'Brothers still without an email', count(*)::text from public.members where email is null
union all
select 'Expenses in file', count(*)::text from import_expenses;`);

  return out.join('\n') + '\n';
}
