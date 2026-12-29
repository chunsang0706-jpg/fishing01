-- v4.2 접속을 끊은 동안의 자동낚시. 2026-12-29 운영에 적용.
-- 적용 순서: 이 파일 → auto-fish 함수 배포 → 20261229091000_auto_fishing_cron.sql. 되돌리기: supabase/rollback/auto_fishing.sql

-- 계정마다 하나. 저장본(game_saves)에서 트리거가 자동으로 맞추며, 사용자는 자기 것을 읽기만 합니다.
create table public.auto_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state text not null check (state in ('active', 'stopped')),
  reason text not null default '',              -- 멈춘 이유: user, cooler, bait, fish
  sid text not null,                            -- 세션 번호와 마지막 투척 순번
  seq bigint not null default 0,
  rules text not null default '',               -- 규칙 버전
  place text not null default '',
  genre text not null default '',
  stage jsonb not null default '[]'::jsonb,     -- 던져 둔 투척: 번호, 시각, 대기, 판정
  next_at timestamptz not null default now(),   -- 다음에 정산할 것이 생기는 시각
  seen_at timestamptz not null default now(),   -- 화면이 마지막으로 저장한 시각
  lease_until timestamptz not null default '-infinity', -- 정산 중복 방지
  error text,
  updated_at timestamptz not null default now()
);
create index auto_sessions_due_idx on public.auto_sessions (next_at) where state = 'active';

-- 투척마다 결과 하나. 같은 투척은 두 번 들어갈 수 없습니다.
create table public.auto_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  cast_id text not null check (char_length(cast_id) < 80),
  at timestamptz not null,
  result text not null check (result in ('land', 'release', 'blank', 'slip', 'heavy')),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, cast_id)
);
create index auto_events_created_idx on public.auto_events (created_at);

-- 시간마다의 날씨와 수온 기록. point_weather가 바뀔 때마다 쌓입니다.
create table public.point_weather_log (
  point_id text not null,
  observed_at timestamptz not null,
  sky text,
  sst real,
  primary key (point_id, observed_at)
);
create index point_weather_log_time_idx on public.point_weather_log (observed_at);

alter table public.auto_sessions enable row level security;
alter table public.auto_events enable row level security;
alter table public.point_weather_log enable row level security;
create policy "read own auto session" on public.auto_sessions for select to authenticated using ((select auth.uid()) = user_id);
create policy "read own auto events" on public.auto_events for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.auto_sessions, public.auto_events, public.point_weather_log from anon, authenticated;
grant select on public.auto_sessions, public.auto_events to authenticated;
grant select, insert, update, delete on public.auto_sessions, public.auto_events, public.point_weather_log to service_role;

create function public.log_point_weather() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.observed_at is not null then
    insert into public.point_weather_log as l (point_id, observed_at, sky, sst) values (new.point_id, new.observed_at, new.sky, new.sst)
      on conflict (point_id, observed_at) do update set sky = excluded.sky, sst = excluded.sst;
  end if;
  return null;
end $$;
create trigger point_weather_logged after insert or update on public.point_weather for each row execute function public.log_point_weather();
insert into public.point_weather_log (point_id, observed_at, sky, sst)
  select point_id, observed_at, sky, sst from public.point_weather where observed_at is not null;

-- 저장본을 받을 때: 사용자가 올린 것은 서버의 순번(rev) 바로 다음만 받습니다. 오래된 창이 새 진행을 덮어쓰지 못합니다.
-- 자동낚시 시각은 서버 시계에 맞춥니다. 기기 시계를 바꿔도 시간을 벌 수 없습니다.
create or replace function public.touch_game_save() returns trigger language plpgsql set search_path = '' as $$
declare v_now numeric := floor(extract(epoch from now()) * 1000); v_gap numeric;
begin
  new.updated_at = now();
  new.lv = floor(public.save_level(new.data, 'lv', 1, 100000))::int; -- 랭킹에 쓰는 값
  new.xp = public.save_level(new.data, 'xp', 0, 1000000000000);
  if current_user not in ('authenticated', 'anon') then return new; end if; -- 서버 함수와 관리자
  if tg_op = 'UPDATE' and jsonb_typeof(old.data->'rev') = 'number'
     and (jsonb_typeof(new.data->'rev') is distinct from 'number' or (new.data->>'rev')::numeric <> (old.data->>'rev')::numeric + 1) then
    raise exception 'stale_save' using errcode = 'P0001', hint = '다른 곳에서 더 새로운 저장본이 올라왔습니다.';
  end if;
  if jsonb_typeof(new.data->'auto'->'t') = 'number' then
    v_gap := v_now - (new.data->'auto'->>'t')::numeric;
    if abs(v_gap) > 90000 then
      new.data := jsonb_set(new.data, '{auto,t}', to_jsonb(v_now));
      if jsonb_typeof(new.data->'live') = 'array' then
        new.data := jsonb_set(new.data, '{live}', coalesce((select jsonb_agg(case when jsonb_typeof(c->'t') = 'number' then jsonb_set(c, '{t}', to_jsonb((c->>'t')::numeric + v_gap)) else c end order by n)
          from jsonb_array_elements(new.data->'live') with ordinality as x(c, n)), '[]'::jsonb));
      end if;
    end if;
  end if;
  return new;
end $$;

-- 저장본에서 자동낚시 세션을 맞춥니다. 사용자가 끄거나 수동으로 바꾸면 멈추고, 저절로 다시 켜지지 않습니다.
create function public.sync_auto_session() returns trigger language plpgsql security definer set search_path = '' as $$
declare d jsonb := new.data; v_server boolean := d->>'tab' = 'server'; v_stop text := coalesce(d->'away'->>'stop', ''); v_on boolean;
begin
  if jsonb_typeof(d->'auto') is distinct from 'object' or d->'auto'->>'sid' is null then return null; end if;
  v_on := d->>'mode' = 'auto' and d->'auto'->'on' = 'true'::jsonb and not (v_server and v_stop <> '');
  insert into public.auto_sessions as a (user_id, state, reason, sid, seq, rules, place, genre, stage)
    values (new.user_id, case when v_on then 'active' else 'stopped' end, case when v_on then '' when v_server and v_stop <> '' then v_stop else 'user' end,
      left(d->'auto'->>'sid', 80), case when jsonb_typeof(d->'auto'->'seq') = 'number' then (d->'auto'->>'seq')::numeric::bigint else 0 end,
      left(coalesce(d->'auto'->>'v', ''), 20), left(coalesce(d->>'pt', ''), 40), left(coalesce(d->>'genre', ''), 4), case when jsonb_typeof(d->'live') = 'array' then d->'live' else '[]'::jsonb end)
    on conflict (user_id) do update set state = excluded.state, reason = excluded.reason, sid = excluded.sid, seq = excluded.seq, rules = excluded.rules, place = excluded.place, genre = excluded.genre, stage = excluded.stage,
      next_at = case when v_server then a.next_at else now() end, seen_at = case when v_server then a.seen_at else now() end, error = null, updated_at = now();
  return null;
exception when others then
  raise warning 'sync_auto_session: %', sqlerrm; return null; -- 세션을 맞추지 못해도 저장은 됩니다
end $$;
create trigger game_saves_auto after insert or update on public.game_saves for each row execute function public.sync_auto_session();

-- 화면 신호가 2분 넘게 끊긴 계정을 나눠 갖습니다. 동시에 불려도 한 계정은 한 곳에서만 정산합니다.
create function public.auto_claim(p_limit int default 25) returns table (user_id uuid) language sql set search_path = '' as $$
  update public.auto_sessions a set lease_until = now() + interval '90 seconds'
  where a.user_id in (select s.user_id from public.auto_sessions s where s.state = 'active' and s.next_at <= now() and s.seen_at < now() - interval '120 seconds' and s.lease_until < now()
    order by s.next_at limit least(greatest(p_limit, 1), 200) for update skip locked)
  returning a.user_id
$$;

-- 정산 결과를 한 번에 저장합니다. 순번이 다르면 아무것도 바꾸지 않고 false.
create function public.auto_commit(p_user uuid, p_rev int, p_data jsonb, p_events jsonb, p_next timestamptz) returns boolean language plpgsql set search_path = '' as $$
declare v_old jsonb;
begin
  select s.data into v_old from public.game_saves s where s.user_id = p_user for update;
  if not found or coalesce(case when jsonb_typeof(v_old->'rev') = 'number' then (v_old->>'rev')::numeric end, 0) <> p_rev then return false; end if;
  insert into public.auto_events (user_id, cast_id, at, result, data)
    select p_user, e->>'cast_id', (e->>'at')::timestamptz, e->>'result', coalesce(e->'data', '{}'::jsonb) from jsonb_array_elements(p_events) e; -- 같은 투척이 있으면 오류로 전체를 되돌림
  insert into public.play_logs (user_id, session_id, event, data, client_time)
    select p_user, (p_data->'auto'->>'sid')::uuid, 'catch', (e->'data') || jsonb_build_object('cast', e->>'cast_id', 'away', true), (e->>'at')::timestamptz
    from jsonb_array_elements(p_events) with ordinality x(e, n) where e->>'result' in ('land', 'release') order by n;
  update public.game_saves s set data = p_data where s.user_id = p_user;
  update public.auto_sessions a set next_at = p_next, lease_until = '-infinity' where a.user_id = p_user;
  return true;
end $$;
revoke all on function public.log_point_weather(), public.sync_auto_session(), public.auto_claim(int), public.auto_commit(uuid, int, jsonb, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.auto_claim(int), public.auto_commit(uuid, int, jsonb, jsonb, timestamptz) to service_role;
