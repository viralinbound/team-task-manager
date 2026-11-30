-- Full edit, per-person permissions, and tighter limits.

-- ---------------------------------------------------------------- per-person permissions
-- Admins can switch individual abilities off for a member. Missing key = allowed.
-- Keys: create_projects, edit_projects, create_tasks, edit_all_tasks, delete_tasks, track_time, project_chat
alter table public.profiles add column if not exists permissions jsonb not null default '{}';

create or replace function public.can_do(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.my_role() = 'admin' then true
    when public.my_role() = 'member' then coalesce(
      (select (permissions ->> p)::boolean from profiles where id = auth.uid()), true)
    else false
  end
$$;

create or replace function public.my_team_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce((select team_ids from profiles where id = auth.uid()), '{}')
$$;

-- Only an admin changes roles, teams, company, email or permissions.
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and (
    new.role is distinct from old.role
    or new.team_ids is distinct from old.team_ids
    or new.client_id is distinct from old.client_id
    or new.email is distinct from old.email
    or new.permissions is distinct from old.permissions
  ) then
    raise exception 'Only an admin can change role, teams, company, email or permissions';
  end if;
  -- an admin can't lock themself out
  if new.id = auth.uid() and old.role = 'admin' and new.role <> 'admin' then
    raise exception 'You can''t remove your own admin role';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- projects
drop policy if exists "staff create boards" on public.boards;
create policy "staff create boards" on public.boards for insert to authenticated
  with check (public.is_staff() and created_by = auth.uid() and public.can_do('create_projects'));

drop policy if exists "members edit boards" on public.boards;
create policy "members edit boards" on public.boards for update to authenticated using (
  public.is_admin()
  or (public.is_staff() and public.can_do('edit_projects') and (auth.uid() = any (member_ids) or created_by = auth.uid()))
);

-- columns: project editors; a brand-new project's own creator can add its first columns
drop policy if exists "staff write lists" on public.lists;
create policy "edit lists" on public.lists for all to authenticated
  using (public.is_staff() and public.can_see_board(board_id) and public.can_do('edit_projects'))
  with check (public.is_staff() and public.can_see_board(board_id) and length(name) between 1 and 100 and (
    public.can_do('edit_projects')
    or exists (select 1 from boards b where b.id = board_id and b.created_by = auth.uid())
  ));

-- ---------------------------------------------------------------- tasks
create or replace function public.client_may_add_to(l uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from lists x
    where x.id = l and x.board_id = b
      and (
        x.kind = 'requests'
        or (not exists (select 1 from lists r where r.board_id = b and r.kind = 'requests')
            and x.position = (select min(position) from lists m where m.board_id = b))
      )
  )
$$;

drop policy if exists "create cards" on public.cards;
create policy "create cards" on public.cards for insert to authenticated with check (
  public.can_see_board(board_id)
  and public.list_on_board(list_id, board_id)
  and (
    (public.is_staff() and public.can_do('create_tasks'))
    or (
      public.my_role() = 'client'
      and client_visible
      and assignee_ids = '{}'
      and team_id is null
      and claimed_by is null
      and not archived
      and public.client_may_add_to(list_id, board_id)
    )
  )
);

-- Members without "edit all tasks" may only change tasks that are theirs
-- (assigned to them, claimed by them, given out by them, or waiting for their team).
drop policy if exists "staff edit cards" on public.cards;
create policy "staff edit cards" on public.cards for update to authenticated
  using (
    public.is_staff() and public.can_see_board(board_id) and (
      public.can_do('edit_all_tasks')
      or auth.uid() = any (assignee_ids)
      or claimed_by = auth.uid()
      or assigned_by = auth.uid()
      or (team_id is not null and team_id = any (public.my_team_ids()))
    )
  )
  with check (public.is_staff() and public.can_see_board(board_id) and public.list_on_board(list_id, board_id));

drop policy if exists "staff delete cards" on public.cards;
create policy "staff delete cards" on public.cards for delete to authenticated
  using (public.is_staff() and public.can_see_board(board_id) and public.can_do('delete_tasks'));

alter table public.cards drop constraint if exists cards_sizes;
alter table public.cards add constraint cards_sizes check (
  length(title) between 1 and 500
  and length(description) <= 50000
  and jsonb_array_length(checklist) <= 300
  and jsonb_array_length(attachments) <= 200
  and jsonb_array_length(history) <= 500
) not valid;

-- ---------------------------------------------------------------- comments: edit / delete your own
alter table public.comments add column if not exists edited_at timestamptz;
create policy "edit own comments" on public.comments for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_see_card(card_id) and (public.is_staff() or not internal) and length(text) between 1 and 10000);
create policy "delete own comments" on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- comment edits can't move a comment to another task
create or replace function public.protect_comment() returns trigger
language plpgsql as $$
begin
  if new.card_id <> old.card_id or new.board_id <> old.board_id or new.user_id <> old.user_id then
    raise exception 'A comment can''t be moved';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_comment on public.comments;
create trigger protect_comment before update on public.comments for each row execute function public.protect_comment();

-- ---------------------------------------------------------------- chat: edit your own, chat permission
alter table public.project_messages add column if not exists edited_at timestamptz;
drop policy if exists "team reads chat" on public.project_messages;
create policy "team reads chat" on public.project_messages for select to authenticated
  using (public.is_staff() and public.can_see_board(board_id) and public.can_do('project_chat'));
drop policy if exists "team writes chat" on public.project_messages;
create policy "team writes chat" on public.project_messages for insert to authenticated
  with check (user_id = auth.uid() and public.is_staff() and public.can_see_board(board_id) and public.can_do('project_chat'));
create policy "edit own chat" on public.project_messages for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_see_board(board_id));

-- ---------------------------------------------------------------- time: edit own, permission
drop policy if exists "staff read time" on public.time_entries;
create policy "staff read time" on public.time_entries for select to authenticated
  using (public.is_staff() and public.can_see_board(board_id) and public.can_do('track_time'));
drop policy if exists "log own time" on public.time_entries;
create policy "log own time" on public.time_entries for insert to authenticated with check (
  user_id = auth.uid() and public.is_staff() and public.can_do('track_time')
  and public.can_see_card(card_id)
  and exists (select 1 from public.cards c where c.id = card_id and c.board_id = time_entries.board_id)
  and minutes between 1 and 1440
);
create policy "edit own time" on public.time_entries for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (minutes between 1 and 1440 and length(note) <= 500);

-- ---------------------------------------------------------------- budgets follow the time permission
drop policy if exists "team reads client budgets" on public.client_budgets;
create policy "team reads client budgets" on public.client_budgets for select to authenticated using (public.is_staff() and public.can_do('track_time'));
drop policy if exists "team reads project budgets" on public.project_budgets;
create policy "team reads project budgets" on public.project_budgets for select to authenticated using (public.is_staff() and public.can_see_board(board_id) and public.can_do('track_time'));

-- ---------------------------------------------------------------- notifications: clear your own
create policy "delete own notifications" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------- client requests: staff can remove
create policy "staff delete requests" on public.client_requests for delete to authenticated using (public.is_staff());

-- ---------------------------------------------------------------- sizes on the rest
alter table public.boards drop constraint if exists boards_sizes;
alter table public.boards add constraint boards_sizes check (length(name) between 1 and 200 and coalesce(length(description), 0) <= 5000) not valid;
alter table public.clients drop constraint if exists clients_sizes;
alter table public.clients add constraint clients_sizes check (length(name) between 1 and 200 and length(contact) <= 200 and length(phone) <= 40 and length(email) <= 320 and length(industry) <= 100) not valid;
alter table public.teams drop constraint if exists teams_sizes;
alter table public.teams add constraint teams_sizes check (length(name) between 1 and 60) not valid;
alter table public.labels drop constraint if exists labels_sizes;
alter table public.labels add constraint labels_sizes check (length(name) between 1 and 40) not valid;
alter table public.client_requests drop constraint if exists requests_sizes;
alter table public.client_requests add constraint requests_sizes check (length(title) between 1 and 300 and length(description) <= 10000) not valid;
alter table public.profiles drop constraint if exists profiles_sizes;
alter table public.profiles add constraint profiles_sizes check (length(name) <= 120 and length(title) <= 120) not valid;

-- ---------------------------------------------------------------- realtime
-- Screens apply each change as it arrives (see store.tsx); deletes carry the row id.
do $$ begin
  begin alter publication supabase_realtime add table public.activity; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.client_budgets, public.project_budgets; exception when duplicate_object then null; end;
end $$;
