-- Keeps the API on Render awake, so that it watches for disasters day and night.
-- Lives in the Supabase database (Dashboard > Integrations > Cron). Set up on 2026-12-27.
--
-- Render's free plan stops a server after 15 minutes without a visitor. Every
-- 5 minutes is often enough for two calls in a row to fail without harm.
--
-- Render gives 750 free hours a month to the whole account. One server that
-- never sleeps uses up to 744. A second free server would use the rest, and
-- then Render stops them all until the next month.
--
-- Safe to run again. To switch it off:
--   select cron.unschedule('keep-api-awake');

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- A sleeping server needs about a minute to wake up, so give it time to answer.
select cron.schedule(
  'keep-api-awake',
  '*/5 * * * *',
  $$ select net.http_get(url := 'https://nir-backend.onrender.com/health', timeout_milliseconds := 90000) $$
);

-- The list of past runs is never emptied by itself.
select cron.schedule(
  'keep-api-awake-cleanup',
  '20 0 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$
);
