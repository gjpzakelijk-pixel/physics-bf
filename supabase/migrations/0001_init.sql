-- FORM AI — initial schema
-- Users live in auth.users (Supabase Auth). Every user-owned table has RLS: owner-only access.
-- The exercise database is public read-only and is managed via seed / service role only.

create extension if not exists "pgcrypto";

-- ───────────────────────── enums ─────────────────────────
create type plan_tier as enum ('free', 'premium');
create type preference_level as enum ('favorite', 'enjoy', 'neutral', 'dislike', 'never');
create type session_status as enum ('active', 'paused', 'finished');

-- ───────────────────────── users / profiles ─────────────────────────
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  plan plan_tier not null default 'free',
  stripe_customer_id text unique,           -- prepared for Stripe, unused in MVP
  subscription_status text,                 -- 'active' | 'past_due' | 'canceled' ...
  subscription_renews_at timestamptz,
  locale text not null default 'en' check (locale in ('en', 'nl')),
  created_at timestamptz not null default now()
);

create table public.user_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  age int not null check (age between 14 and 100),
  height_cm numeric(5,1) not null check (height_cm between 120 and 230),
  weight_kg numeric(5,1) not null check (weight_kg between 30 and 300),
  target_weight_kg numeric(5,1) not null check (target_weight_kg between 30 and 300),
  experience text not null check (experience in ('beginner','intermediate','advanced')),
  activity text not null check (activity in ('sedentary','light','moderate','very_active')),
  days_per_week int not null check (days_per_week between 1 and 6),
  preferred_days int[] not null default '{}',
  rest_days int[] not null default '{}',
  minutes_per_workout int not null check (minutes_per_workout between 15 and 150),
  location text not null check (location in ('commercial_gym','home_gym','home_none','outdoor')),
  equipment text[] not null default '{}',
  priority_muscles text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.fitness_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  goal text not null check (goal in ('fat_loss','muscle','weight_gain','strength','endurance','athletic','mobility','maintain','recomp')),
  is_primary boolean not null default false,
  unique (user_id, goal)
);
create unique index one_primary_goal on public.fitness_goals(user_id) where is_primary;

-- ───────────────────────── exercise database (public, read-only) ─────────────────────────
create table public.exercises (
  id text primary key,
  name_en text not null, name_nl text not null,
  pattern text not null,
  primary_muscles text[] not null, secondary_muscles text[] not null default '{}',
  equipment text[] not null,
  difficulty int not null check (difficulty between 1 and 3),
  compound boolean not null default false,
  contraindications text[] not null default '{}',
  instructions_en text[] not null, instructions_nl text[] not null,
  breathing_en text not null, breathing_nl text not null,
  mistakes_en text[] not null, mistakes_nl text[] not null,
  demo_pose text not null,
  demo_verified boolean not null default false,
  demo_media_path text,                     -- optional licensed video/GIF in storage
  is_seed boolean not null default true
);

create table public.exercise_preferences (
  user_id uuid not null references public.users(id) on delete cascade,
  exercise_id text not null references public.exercises(id),
  preference preference_level not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

create table public.physical_restrictions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  restriction text,                         -- e.g. 'no_overhead' (null when only an excluded exercise)
  excluded_exercise_id text references public.exercises(id),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  check (restriction is not null or excluded_exercise_id is not null)
);

-- ───────────────────────── programs ─────────────────────────
create table public.workout_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  split text not null, style text not null,
  weeks int not null, seed bigint not null,
  version int not null default 1,
  rationale jsonb not null default '[]',
  adjustments jsonb not null default '[]',     -- explained change log (AI + feedback adaptations)
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index one_active_program on public.workout_programs(user_id) where is_active;

create table public.workout_days (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.workout_programs(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  client_id text not null,                 -- deterministic id from the engine
  week int not null, weekday int not null check (weekday between 0 and 6),
  title text not null, focus text[] not null default '{}',
  warmup text[] not null default '{}', cooldown text[] not null default '{}',
  est_minutes int not null, deload boolean not null default false,
  unique (program_id, client_id)
);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.workout_days(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  position int not null,
  exercise_id text not null references public.exercises(id),
  sets int not null check (sets between 1 and 10),
  reps_min int not null, reps_max int not null check (reps_max >= reps_min),
  rest_sec int not null, rpe numeric(3,1) not null check (rpe between 1 and 10),
  timed boolean not null default false, priority boolean not null default false, note text
);

-- ───────────────────────── sessions & logging ─────────────────────────
create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  day_id uuid references public.workout_days(id) on delete set null,
  status session_status not null default 'active',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  paused_ms bigint not null default 0,
  exercises jsonb not null default '[]',   -- actual prescription after skip/replace/add
  skipped text[] not null default '{}'
);

create table public.completed_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  exercise_id text not null references public.exercises(id),
  set_index int not null,
  reps int not null check (reps between 0 and 200),
  weight_kg numeric(6,2) not null check (weight_kg between 0 and 600),
  completed boolean not null default true,
  logged_at timestamptz not null default now(),
  unique (session_id, exercise_id, set_index)
);

create table public.personal_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  exercise_id text not null references public.exercises(id),
  weight_kg numeric(6,2) not null, reps int not null, e1rm numeric(6,2) not null,
  achieved_at timestamptz not null,
  unique (user_id, exercise_id)
);

create table public.progress_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  measured_at timestamptz not null default now(),
  weight_kg numeric(5,1) check (weight_kg between 30 and 300),
  photo_path text                           -- object in private bucket 'progress-photos'
);

create table public.ai_recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  source text not null check (source in ('rules', 'live_ai')),
  prompt text, actions jsonb not null, reasons jsonb not null,
  status text not null default 'proposed' check (status in ('proposed', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  difficulty int not null check (difficulty between 1 and 5),
  energy int not null check (energy between 1 and 5),
  completed_all boolean not null,
  discomfort boolean not null,
  discomfort_note text check (char_length(discomfort_note) <= 500),
  recovery int not null check (recovery between 1 and 5),
  created_at timestamptz not null default now(),
  unique (session_id)
);

-- ───────────────────────── indexes ─────────────────────────
create index on public.workout_days(user_id, week, weekday);
create index on public.workout_exercises(day_id, position);
create index on public.workout_sessions(user_id, started_at desc);
create index on public.completed_sets(user_id, exercise_id, logged_at desc);
create index on public.progress_measurements(user_id, measured_at desc);

-- ───────────────────────── row level security ─────────────────────────
alter table public.users enable row level security;
alter table public.user_profiles enable row level security;
alter table public.fitness_goals enable row level security;
alter table public.exercises enable row level security;
alter table public.exercise_preferences enable row level security;
alter table public.physical_restrictions enable row level security;
alter table public.workout_programs enable row level security;
alter table public.workout_days enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.completed_sets enable row level security;
alter table public.personal_records enable row level security;
alter table public.progress_measurements enable row level security;
alter table public.ai_recommendations enable row level security;
alter table public.user_feedback enable row level security;

create policy "exercises are readable by signed-in users" on public.exercises for select to authenticated using (true);

-- users: may read and update own row, but NOT their plan/subscription columns (server/webhook only)
create policy "own user row" on public.users for select to authenticated using (id = auth.uid());
create policy "own user row update" on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- Column-level revoke is not enough when a table-level grant exists, so revoke the table grant and allow only 'locale'.
revoke update on public.users from authenticated, anon;
grant update (locale) on public.users to authenticated;

create policy "own profile" on public.user_profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['fitness_goals','exercise_preferences','physical_restrictions','workout_programs','workout_days',
    'workout_exercises','workout_sessions','completed_sets','personal_records','progress_measurements','ai_recommendations','user_feedback']
  loop
    execute format('create policy "owner all" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- auto-create public.users row on signup
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, email) values (new.id, new.email) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ───────────────────────── private storage for progress photos ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- objects must live under "<uid>/..." and are only visible to their owner
create policy "own photos read" on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos write" on storage.objects for insert to authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);
