-- =====================================================================
--  Roster-only sign-up. Run in SQL Editor, then turn it on in:
--  Authentication > Auth Hooks > Add hook > "Before User Created"
--  > Postgres > schema public > function hook_roster_only.
--  Safe to run again.
-- =====================================================================
create or replace function public.hook_roster_only(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from members where email = lower(coalesce(event -> 'user' ->> 'email', ''))) then
    return '{}'::jsonb;  -- on the roster: allow
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'That email isn''t on the chapter roster. Ask your treasurer to add you.'));
end $$;

-- Only Supabase's sign-in service may call it.
revoke execute on function public.hook_roster_only(jsonb) from public, anon, authenticated;
grant execute on function public.hook_roster_only(jsonb) to supabase_auth_admin;
