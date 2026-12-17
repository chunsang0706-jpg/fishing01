-- run the weather-sync edge function at 50 minutes past every hour
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('weather-sync-hourly', '50 * * * *',
  $$select net.http_post(url := 'https://athwcovrfgtaayygdmni.supabase.co/functions/v1/weather-sync', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 120000)$$);
