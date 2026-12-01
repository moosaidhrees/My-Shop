-- Ends every session of a user immediately (force sign-out, deactivation). Service role only.
create or replace function public.admin_kill_sessions(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  delete from auth.sessions where user_id = p_user;
end;
$$;
revoke all on function public.admin_kill_sessions(uuid) from public, anon, authenticated;
grant execute on function public.admin_kill_sessions(uuid) to service_role;
