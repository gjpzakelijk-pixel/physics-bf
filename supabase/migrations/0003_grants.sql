-- Newer Supabase projects no longer grant table privileges to the API roles automatically.
-- Without these grants every read/write fails with "permission denied for table ...".
-- Row level security (owner-only policies from 0001) still decides WHICH rows a user can touch.

grant usage on schema public to anon, authenticated, service_role;

-- Signed-in users: full CRUD on their own data (RLS limits it to their own rows)
grant select, insert, update, delete on all tables in schema public to authenticated;

-- users table: read own row, change only the language. Plan/subscription stay server-only.
revoke insert, update, delete on public.users from authenticated;
grant select on public.users to authenticated;
grant update (locale) on public.users to authenticated;

-- Exercise library: read-only for everyone
revoke insert, update, delete on public.exercises from authenticated;
grant select on public.exercises to anon, authenticated;

-- Server (service role) keeps full access for account deletion and webhooks
grant all on all tables in schema public to service_role;
