-- Nutrition coach: preferences, coach memory, active plan, water, food log and weekly check-ins.
-- All tables are owner-only (RLS). Nobody — including the app administrator via the API — can read another user's data.
-- Safe to run more than once.

create table if not exists public.nutrition_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  prefs jsonb,              -- multi-select preferences, allergies, goals (never shared)
  memory jsonb,             -- liked / banned / replaced meals, pantry — visible and editable in the app
  plan jsonb,               -- the active 7-day plan
  water jsonb,              -- ml per date
  extras jsonb,             -- favourites, recent foods, boxing mode, reminder settings
  updated_at timestamptz not null default now()
);

create table if not exists public.food_logs (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  data jsonb not null,      -- snapshot: name, slot, source, kcal/macros, estimated flag
  created_at timestamptz not null default now()
);
create index if not exists food_logs_user_date on public.food_logs(user_id, date desc);

create table if not exists public.nutrition_checkins (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  week date not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists nutrition_checkins_user_week on public.nutrition_checkins(user_id, week desc);

do $$
declare t text;
begin
  foreach t in array array['nutrition_profiles', 'food_logs', 'nutrition_checkins'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner all" on public.%I', t);
    execute format('create policy "owner all" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
