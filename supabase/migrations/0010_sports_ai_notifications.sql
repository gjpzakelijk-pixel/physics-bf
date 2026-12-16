-- Sport planning, notifications (in-app + web push) and the Physics AI Coach (memory, conversations, usage, limits).
-- User data is owner-only (RLS). Usage and limits are written by the server only (service role). Safe to re-run.

alter table public.recovery_profiles add column if not exists sports jsonb;      -- plans, per-date changes, prefs (tz, morning time)
alter table public.recovery_profiles add column if not exists sport_log jsonb;   -- check-in status per session occurrence

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  key text not null,                 -- dedupe key, e.g. "sport:<plan>:<date>" or "morning:<date>"
  kind text not null, title text not null, body text not null, url text,
  data jsonb, created_at timestamptz not null default now(), pushed_at timestamptz, read_at timestamptz,
  unique (user_id, key)
);
create index if not exists notifications_user_created on public.notifications(user_id, created_at desc);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  endpoint text not null unique, p256dh text, auth text, ua text,
  created_at timestamptz not null default now(), last_ok_at timestamptz, failures int not null default 0
);

create table if not exists public.ai_settings (
  user_id uuid primary key references public.users(id) on delete cascade,
  consent_at timestamptz,            -- explicit consent to process training / health data with the AI provider
  voice_reply boolean not null default false,
  proactive boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  category text not null, fact text not null, source text not null default 'ai',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists ai_memory_user on public.ai_memory(user_id, created_at desc);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')), content text not null,
  page text, meta jsonb, created_at timestamptz not null default now()
);
create index if not exists ai_messages_user on public.ai_messages(user_id, created_at desc);

create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid references public.users(id) on delete set null,
  at timestamptz not null default now(), kind text not null, model text not null, provider text not null,
  input_tokens int not null default 0, output_tokens int not null default 0, cost_usd numeric(12,6) not null default 0,
  request_id text unique, ok boolean not null default true
);
create index if not exists ai_usage_at on public.ai_usage(at desc);
create index if not exists ai_usage_user_at on public.ai_usage(user_id, at desc);

create table if not exists public.ai_limits (
  id int primary key default 1 check (id = 1),
  user_daily_requests int not null default 60,
  user_daily_usd numeric(10,4) not null default 0.50,
  total_daily_usd numeric(10,2) not null default 5.00,
  total_monthly_usd numeric(10,2) not null default 50.00,
  updated_at timestamptz not null default now()
);
insert into public.ai_limits (id) values (1) on conflict (id) do nothing;

do $$
declare t text;
begin
  foreach t in array array['notifications', 'push_subscriptions', 'ai_settings', 'ai_memory', 'ai_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner all" on public.%I', t);
    execute format('create policy "owner all" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
-- usage: users may read their own rows; only the server writes
alter table public.ai_usage enable row level security;
drop policy if exists "owner read" on public.ai_usage;
create policy "owner read" on public.ai_usage for select to authenticated using (user_id = auth.uid());
grant select on public.ai_usage to authenticated;
grant all on public.ai_usage to service_role;
-- limits: server only
alter table public.ai_limits enable row level security;
grant all on public.ai_limits to service_role;
