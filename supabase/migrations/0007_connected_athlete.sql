-- Connected athlete: GPS/imported activities, daily health metrics, goals, planned routes and per-user activity settings/consents.
-- All tables are owner-only (RLS). Nobody — including the app administrator via the API — can read another user's data.
-- Safe to run more than once.

alter table public.user_profiles add column if not exists activity_settings jsonb;

create table if not exists public.activities (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  sport text not null,
  name text not null,
  started_at timestamptz not null,
  tz text,
  source text not null,
  device text,
  duration_sec integer not null default 0,
  moving_sec integer not null default 0,
  distance_m numeric not null default 0,
  elev_gain_m integer not null default 0,
  elev_loss_m integer not null default 0,
  stats jsonb,
  samples jsonb,                 -- GPS/HR/cadence/power samples (downsampled). Routes are private by default.
  laps jsonb, rounds jsonb, combat jsonb, pool jsonb,
  is_private boolean not null default true,
  quality jsonb,
  dedup_key text,
  notes text, rpe smallint check (rpe between 1 and 10),
  bests jsonb, zone_sec jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activities_user_started on public.activities(user_id, started_at desc);

create table if not exists public.daily_metrics (
  id text not null,
  user_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  type text not null,
  value numeric not null,
  unit text not null,
  source text not null,
  quality text not null check (quality in ('measured', 'imported', 'manual', 'estimated')),
  primary key (user_id, id)
);
create index if not exists daily_metrics_user_date on public.daily_metrics(user_id, date);

create table if not exists public.user_goals (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null, target numeric not null, distance_m numeric, exercise_id text, deadline date,
  created_at timestamptz not null default now(), done boolean not null default false
);

create table if not exists public.planned_routes (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null, points jsonb not null, distance_m numeric not null default 0,
  loop boolean not null default false, favorite boolean not null default false,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['activities', 'daily_metrics', 'user_goals', 'planned_routes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner all" on public.%I', t);
    execute format('create policy "owner all" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
