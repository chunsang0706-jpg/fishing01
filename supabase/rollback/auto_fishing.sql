-- v4.2 자동낚시 되돌리기. 저장본(game_saves)과 플레이 로그는 건드리지 않습니다.
-- 1) 정산만 잠시 멈추기: 첫 두 줄만 실행합니다. 화면은 그대로 동작하고, 창을 닫으면 자동낚시가 쉽니다.
select cron.unschedule('auto-fish-sweep');
select cron.unschedule('auto-fish-clean');
-- 2) 모두 되돌리기 (auto-fish 함수도 지웁니다)
drop trigger if exists game_saves_auto on public.game_saves;
drop trigger if exists point_weather_logged on public.point_weather;
drop function if exists public.sync_auto_session(), public.log_point_weather(), public.auto_claim(int), public.auto_commit(uuid, int, jsonb, jsonb, timestamptz);
create or replace function public.touch_game_save() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  new.lv = floor(public.save_level(new.data, 'lv', 1, 100000))::int;
  new.xp = public.save_level(new.data, 'xp', 0, 1000000000000);
  return new;
end $$;
drop table if exists public.auto_events, public.auto_sessions, public.point_weather_log;
