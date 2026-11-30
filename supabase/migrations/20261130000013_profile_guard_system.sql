-- The profile guard must not block the database's own clean-up: deleting a client company
-- unlinks its portal logins (client_id -> null) and server jobs run with no signed-in person.
-- Browsers always carry a signed-in person (auth.uid()), so they are still checked.
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return new; -- server / system change (service role, cascades from admin deletes)
  end if;
  if not public.is_admin() and (
    new.role is distinct from old.role
    or new.team_ids is distinct from old.team_ids
    or new.client_id is distinct from old.client_id
    or new.email is distinct from old.email
    or new.permissions is distinct from old.permissions
  ) then
    raise exception 'Only an admin can change role, teams, company, email or permissions';
  end if;
  if new.id = auth.uid() and old.role = 'admin' and new.role <> 'admin' then
    raise exception 'You can''t remove your own admin role';
  end if;
  return new;
end;
$$;
