-- Other sports / main sport per user (e.g. boxing Mon/Wed/Fri, hard). Used to plan gym work around them.
alter table public.user_profiles add column if not exists sports jsonb not null default '[]';
