-- Applied to Physics BF Supabase (cezgjtobykytbmksjbot) only. The secret is stored in Vault (created separately,
-- value = Vercel env CRON_SECRET); it is not committed here.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('physics-bf-tick') where exists (select 1 from cron.job where jobname = 'physics-bf-tick');
select cron.schedule('physics-bf-tick', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://form-ai-beryl.vercel.app/api/cron/tick',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'physics_bf_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 55000);
$$);
