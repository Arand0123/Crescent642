-- Give signed-in users table access (row rules still apply). Safe to re-run.
grant usage on schema public to authenticated;
grant select, update on public.settings to authenticated;
grant select, insert, update, delete on public.members, public.expenses to authenticated;
revoke all on public.settings, public.members, public.expenses from anon;
