-- v4.2 자동낚시 정산 예약. auto-fish 함수를 배포한 다음에 적용합니다. 2026-12-29 운영에 적용.
select cron.schedule('auto-fish-sweep', '*/5 * * * *',
  $$select net.http_post(url := 'https://athwcovrfgtaayygdmni.supabase.co/functions/v1/auto-fish', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{"action":"sweep"}'::jsonb, timeout_milliseconds := 55000)$$);
-- 오래된 기록 정리: 정산 기록 7일, 날씨 14일
select cron.schedule('auto-fish-clean', '20 19 * * *',
  $$delete from public.auto_events where created_at < now() - interval '7 days'; delete from public.point_weather_log where observed_at < now() - interval '14 days'$$);
