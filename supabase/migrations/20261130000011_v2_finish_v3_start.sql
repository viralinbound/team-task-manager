-- Finish Version 2 and start Version 3.
-- NOT YET APPLIED to the live database. Apply with `supabase db push` when ready to ship.

-- ---------------------------------------------------------------- V2: private per-person settings
-- Kept out of `profiles`, which teammates and clients can read.
create table if not exists public.user_private (
  user_id uuid primary key references public.profiles (id) on delete cascade default auth.uid(),
  calendar_token uuid not null default gen_random_uuid() unique,
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp_alerts boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.user_private enable row level security;
create policy "own private settings" on public.user_private for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------- V3: dates, budgets, automations
alter table public.cards add column if not exists start date;
alter table public.boards add column if not exists automations jsonb not null default '[]';
-- Budgets and rates are internal money figures. Clients can read their own `clients` row and their
-- projects, so these live in separate tables only the team can read and only admins can change.
create table if not exists public.client_budgets (
  client_id uuid primary key references public.clients (id) on delete cascade,
  budget_hours numeric check (budget_hours is null or budget_hours >= 0),
  hourly_rate numeric check (hourly_rate is null or hourly_rate >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.project_budgets (
  board_id uuid primary key references public.boards (id) on delete cascade,
  budget_hours numeric check (budget_hours is null or budget_hours >= 0),
  updated_at timestamptz not null default now()
);
alter table public.client_budgets enable row level security;
alter table public.project_budgets enable row level security;
create policy "team reads client budgets" on public.client_budgets for select to authenticated using (public.is_staff());
create policy "admin sets client budgets" on public.client_budgets for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "team reads project budgets" on public.project_budgets for select to authenticated using (public.is_staff() and public.can_see_board(board_id));
create policy "admin sets project budgets" on public.project_budgets for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- V3: project chat (team only)
create table if not exists public.project_messages (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  text text not null check (length(text) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists project_messages_board on public.project_messages (board_id, created_at);
alter table public.project_messages enable row level security;
create policy "team reads chat" on public.project_messages for select to authenticated using (public.is_staff() and public.can_see_board(board_id));
create policy "team writes chat" on public.project_messages for insert to authenticated with check (user_id = auth.uid() and public.is_staff() and public.can_see_board(board_id));
create policy "own or admin deletes chat" on public.project_messages for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------- V3: project docs (can be shared with the client)
create table if not exists public.project_docs (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  body text not null default '' check (length(body) <= 100000),
  client_visible boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists project_docs_board on public.project_docs (board_id);
alter table public.project_docs enable row level security;
create policy "read docs" on public.project_docs for select to authenticated using (public.can_see_board(board_id) and (public.is_staff() or client_visible));
create policy "team writes docs" on public.project_docs for insert to authenticated with check (public.is_staff() and public.can_see_board(board_id));
create policy "team edits docs" on public.project_docs for update to authenticated using (public.is_staff() and public.can_see_board(board_id)) with check (public.is_staff() and public.can_see_board(board_id));
create policy "team deletes docs" on public.project_docs for delete to authenticated using (public.is_staff() and public.can_see_board(board_id));

-- ---------------------------------------------------------------- V3: public API keys (admins)
-- Only a SHA-256 hash is stored; the key itself is shown once when created.
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  prefix text not null,
  key_hash text not null unique,
  revoked boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.api_keys enable row level security;
create policy "admins manage api keys" on public.api_keys for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- V3: Slack
-- Admins save a Slack incoming-webhook URL; only the server can read it back.
create or replace function public.set_integration(p_key text, p_value text) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can change integrations'; end if;
  if p_key not in ('slack_webhook') then raise exception 'Unknown integration'; end if;
  if p_value is null or p_value = '' then
    delete from private.config where key = p_key;
  else
    if p_key = 'slack_webhook' and p_value !~ '^https://hooks\.slack\.com/services/' then
      raise exception 'That is not a Slack incoming-webhook URL';
    end if;
    insert into private.config (key, value) values (p_key, p_value) on conflict (key) do update set value = excluded.value;
  end if;
end;
$$;
grant execute on function public.set_integration(text, text) to authenticated;

create or replace function public.integration_status() returns jsonb
language sql stable security definer set search_path = public, private as $$
  select case when public.is_admin()
    then jsonb_build_object('slack', exists (select 1 from private.config where key = 'slack_webhook'))
    else '{}'::jsonb end
$$;
grant execute on function public.integration_status() to authenticated;

-- Each activity entry (one per real event) is offered to the app's activity hook, which posts
-- the important ones to Slack. Uses the same secret as the email hook.
create or replace function public.hook_on_activity() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare
  hook text;
  secret text;
begin
  if not exists (select 1 from private.config where key = 'slack_webhook') then return new; end if;
  select replace(value, '/api/email/notification', '/api/hooks/activity') into hook from private.config where key = 'email_hook_url';
  select value into secret from private.config where key = 'email_hook_secret';
  if hook is null or secret is null then return new; end if;
  perform net.http_post(url := hook, body := jsonb_build_object('id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', secret));
  return new;
end;
$$;
drop trigger if exists hook_on_activity on public.activity;
create trigger hook_on_activity after insert on public.activity for each row execute function public.hook_on_activity();

alter publication supabase_realtime add table public.project_messages, public.project_docs;

-- The server (service role) reads integration secrets through this; browsers can't call it.
create or replace function public.get_integration(p_key text) returns text
language sql stable security definer set search_path = public, private as $$
  select value from private.config where key = p_key and p_key in ('slack_webhook')
$$;
revoke execute on function public.get_integration(text) from public, anon, authenticated;
grant execute on function public.get_integration(text) to service_role;
