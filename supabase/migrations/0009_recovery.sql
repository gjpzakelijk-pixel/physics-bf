-- Adaptive Training & Recovery: daily check-ins, post-workout evaluations, adapted day plans (originals kept)
-- and the personal recovery model. Owner-only (RLS). Safe to run more than once. No existing data is changed.

create table if not exists public.recovery_checkins (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists recovery_checkins_user_date on public.recovery_checkins(user_id, date desc);

create table if not exists public.training_evaluations (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  session_id uuid,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists training_evaluations_user on public.training_evaluations(user_id, created_at desc);

create table if not exists public.recovery_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  overrides jsonb,   -- per planned day: proposal, status and the ORIGINAL day
  model jsonb,       -- learned recovery factors per region / exercise
  prefs jsonb,
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['recovery_checkins', 'training_evaluations', 'recovery_profiles'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner all" on public.%I', t);
    execute format('create policy "owner all" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
