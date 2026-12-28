-- 챔피언쉽(지역별 주간 상금), 레벨 랭킹, 생생조과통(대물 자막)
-- 잡은 기록은 이미 쌓고 있는 play_logs의 'catch' 이벤트에서 서버가 직접 집계합니다. 브라우저는 집계 표를 고칠 수 없습니다.

create table public.championship_settings (
  id boolean primary key default true check (id),
  rate numeric not null check (rate >= 0 and rate <= 1)
);
insert into public.championship_settings (rate) values (0.0001); -- 판매가의 0.01% (2026-12-28 Wilson 결정)

-- 한 주는 한국 시간 월요일 0시부터 다음 월요일 0시까지
create table public.championship_weeks (
  week date not null,
  sea text not null check (sea in ('E','W','S','J','I')),
  sales numeric not null default 0,
  settled_at timestamptz,
  primary key (week, sea)
);
-- 사람마다 그 주·그 지역에서 가장 무거운 한 마리
create table public.championship_entries (
  week date not null,
  sea text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  fish_id int not null references public.fish_limits(fish_id),
  w numeric not null,
  len numeric not null,
  caught_at timestamptz not null,
  primary key (week, sea, user_id)
);
create index championship_entries_top_idx on public.championship_entries (week, sea, w desc, caught_at);
create index championship_entries_user_idx on public.championship_entries (user_id);
create index championship_entries_fish_idx on public.championship_entries (fish_id);
create table public.championship_prizes (
  id bigint generated always as identity primary key,
  week date not null,
  sea text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  fish_id int not null references public.fish_limits(fish_id),
  w numeric not null,
  amount int not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (week, sea)
);
create index championship_prizes_user_idx on public.championship_prizes (user_id, id);
create index championship_prizes_fish_idx on public.championship_prizes (fish_id);
-- 최근 대물 10마리만 남깁니다
create table public.big_catches (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  point_id text not null,
  sea text not null,
  fish_id int not null references public.fish_limits(fish_id),
  w numeric not null,
  len numeric not null,
  caught_at timestamptz not null
);
create index big_catches_user_idx on public.big_catches (user_id);
create index big_catches_fish_idx on public.big_catches (fish_id);

-- 표는 직접 열지 않고 아래 함수로만 읽습니다.
alter table public.championship_settings enable row level security;
alter table public.championship_weeks enable row level security;
alter table public.championship_entries enable row level security;
alter table public.championship_prizes enable row level security;
alter table public.big_catches enable row level security;
revoke all on public.championship_settings, public.championship_weeks, public.championship_entries, public.championship_prizes, public.big_catches from anon, authenticated;

create function public.kst_week(p_at timestamptz) returns date language sql immutable set search_path = ''
as $$ select date_trunc('week', p_at at time zone 'Asia/Seoul')::date $$;

-- 잡은 기록 한 건을 집계합니다. 값이 이상하면 조용히 넘깁니다.
create function public.count_catch(p_user uuid, p_data jsonb, p_at timestamptz, p_champ boolean, p_feed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.fish_limits; v_sea text; v_w numeric; v_len numeric; v_price numeric; v_week date := public.kst_week(p_at);
begin
  if jsonb_typeof(p_data->'fish') is distinct from 'number' or jsonb_typeof(p_data->'w') is distinct from 'number'
     or jsonb_typeof(p_data->'len') is distinct from 'number' or jsonb_typeof(p_data->'price') is distinct from 'number' then return; end if;
  select * into f from public.fish_limits l where l.fish_id = (p_data->>'fish')::numeric;
  if not found then return; end if;
  select pw.sea into v_sea from public.point_weather pw where pw.point_id = p_data->>'pt';
  if v_sea is null or strpos(f.seas, v_sea) = 0 then return; end if;
  v_w := (p_data->>'w')::numeric; v_len := (p_data->>'len')::numeric; v_price := (p_data->>'price')::numeric;
  if v_w <= 0 or v_w > f.max_w or v_len <= 0 or v_len > f.max_len or v_price < 0
     or v_price > (38 + f.kg * power(v_w, 0.72)) * f.mult * 1.6 + 1 then return; end if;
  if not exists (select 1 from public.profiles p where p.user_id = p_user) then return; end if;

  if p_champ then
    insert into public.championship_weeks as c (week, sea, sales) values (v_week, v_sea, v_price)
      on conflict (week, sea) do update set sales = c.sales + excluded.sales;
    insert into public.championship_entries as e (week, sea, user_id, fish_id, w, len, caught_at)
      values (v_week, v_sea, p_user, f.fish_id, v_w, v_len, p_at)
      on conflict (week, sea, user_id) do update
        set fish_id = excluded.fish_id, w = excluded.w, len = excluded.len, caught_at = excluded.caught_at
        where excluded.w > e.w;
  end if;
  if p_feed and p_data->'big' = 'true'::jsonb then
    insert into public.big_catches (user_id, point_id, sea, fish_id, w, len, caught_at)
      values (p_user, p_data->>'pt', v_sea, f.fish_id, v_w, v_len, p_at);
    delete from public.big_catches b where b.id <= (select x.id from public.big_catches x order by x.id desc offset 10 limit 1);
  end if;
end $$;

create function public.play_logs_catch() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform public.count_catch(new.user_id, new.data, now(), true, true);
  exception when others then raise warning 'count_catch: %', sqlerrm; -- 집계가 실패해도 플레이 로그는 저장
  end;
  return null;
end $$;
create trigger play_logs_count_catch after insert on public.play_logs
  for each row when (new.event = 'catch') execute function public.play_logs_catch();

-- 끝난 주의 우승자에게 상금을 정합니다. 상금은 원 단위로 올림합니다.
create function public.settle_championship() returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select c.week, c.sea, c.sales from public.championship_weeks c
           where c.settled_at is null and c.week < public.kst_week(now()) order by c.week, c.sea for update
  loop
    insert into public.championship_prizes (week, sea, user_id, fish_id, w, amount)
      select e.week, e.sea, e.user_id, e.fish_id, e.w, ceil(r.sales * (select rate from public.championship_settings))::int
      from public.championship_entries e where e.week = r.week and e.sea = r.sea
      order by e.w desc, e.caught_at, e.user_id limit 1
      on conflict (week, sea) do nothing;
    update public.championship_weeks set settled_at = now() where week = r.week and sea = r.sea;
  end loop;
end $$;

-- 게임이 부르는 조회 함수
create function public.championship_board() returns jsonb language sql stable security definer set search_path = '' as $$
  with wk as (select public.kst_week(now()) as week)
  select jsonb_build_object(
    'rate', (select rate from public.championship_settings),
    'ends_at', (select (week + 7)::timestamp at time zone 'Asia/Seoul' from wk),
    'regions', (select jsonb_object_agg(s.sea, jsonb_build_object(
        'prize', coalesce((select c.sales from public.championship_weeks c, wk where c.week = wk.week and c.sea = s.sea), 0) * (select rate from public.championship_settings),
        'top', coalesce((select jsonb_agg(jsonb_build_object('nick', t.nick, 'fish', t.fish_id, 'w', t.w, 'len', t.len, 'me', t.user_id = (select auth.uid())) order by t.w desc, t.caught_at, t.user_id)
          from (select e.*, p.nick from public.championship_entries e join public.profiles p on p.user_id = e.user_id, wk
                where e.week = wk.week and e.sea = s.sea order by e.w desc, e.caught_at, e.user_id limit 3) t), '[]'::jsonb),
        'last', (select jsonb_build_object('nick', p.nick, 'fish', z.fish_id, 'w', z.w, 'amount', z.amount)
          from public.championship_prizes z join public.profiles p on p.user_id = z.user_id, wk where z.week = wk.week - 7 and z.sea = s.sea)
      )) from unnest(array['E','W','S','J','I']) as s(sea)))
$$;

create function public.my_championship_prizes(p_after bigint default 0) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'week', z.week, 'sea', z.sea, 'fish', z.fish_id, 'w', z.w, 'amount', z.amount) order by z.id), '[]'::jsonb)
  from public.championship_prizes z where z.user_id = (select auth.uid()) and z.id > p_after
$$;

create function public.big_catch_feed() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nick', t.nick, 'pt', t.point_id, 'sea', t.sea, 'fish', t.fish_id, 'w', t.w, 'len', t.len, 'at', t.caught_at) order by t.id desc), '[]'::jsonb)
  from (select b.*, p.nick from public.big_catches b join public.profiles p on p.user_id = b.user_id order by b.id desc limit 10) t
$$;

-- 레벨 랭킹: 저장본의 레벨·경험치를 따로 두고 색인합니다. 값은 저장할 때마다 트리거가 채웁니다.
alter table public.game_saves add column lv int not null default 1, add column xp numeric not null default 0;
create function public.save_level(p_data jsonb, p_key text, p_min numeric, p_max numeric) returns numeric language sql immutable set search_path = ''
as $$ select case when jsonb_typeof(p_data->p_key) = 'number' then least(greatest((p_data->>p_key)::numeric, p_min), p_max) else p_min end $$;
create or replace function public.touch_game_save() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  new.lv = floor(public.save_level(new.data, 'lv', 1, 100000))::int;
  new.xp = public.save_level(new.data, 'xp', 0, 1000000000000);
  return new;
end $$;
-- updated_at이 바뀌면 브라우저가 옛 저장본을 더 최근 것으로 오해하므로 트리거를 끄고 채웁니다.
alter table public.game_saves disable trigger game_saves_touch;
update public.game_saves set lv = floor(public.save_level(data, 'lv', 1, 100000))::int, xp = public.save_level(data, 'xp', 0, 1000000000000);
alter table public.game_saves enable trigger game_saves_touch;
create index game_saves_level_idx on public.game_saves (lv desc, xp desc);

create function public.level_ranking() returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select g.lv, g.xp, p.nick, p.gender from public.game_saves g join public.profiles p on p.user_id = g.user_id where g.user_id = (select auth.uid())),
  top as (select g.user_id, g.lv, g.xp, p.nick, p.gender, rank() over (order by g.lv desc, g.xp desc) as pos
          from public.game_saves g join public.profiles p on p.user_id = g.user_id order by g.lv desc, g.xp desc, p.nick limit 50)
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(jsonb_build_object('pos', pos, 'nick', nick, 'gender', gender, 'lv', lv, 'xp', xp, 'me', user_id = (select auth.uid())) order by pos, nick) from top), '[]'::jsonb),
    'me', (select jsonb_build_object('pos', 1 + (select count(*) from public.game_saves g join public.profiles p on p.user_id = g.user_id where (g.lv, g.xp) > (me.lv, me.xp)), 'nick', me.nick, 'gender', me.gender, 'lv', me.lv, 'xp', me.xp) from me))
$$;

revoke execute on function public.kst_week(timestamptz), public.count_catch(uuid, jsonb, timestamptz, boolean, boolean), public.play_logs_catch(), public.settle_championship() from public, anon, authenticated;
revoke execute on function public.championship_board(), public.my_championship_prizes(bigint), public.big_catch_feed(), public.level_ranking() from public, anon;
grant execute on function public.championship_board(), public.my_championship_prizes(bigint), public.big_catch_feed(), public.level_ranking() to authenticated;

-- 이번 주에 이미 잡은 물고기와 최근 대물을 채웁니다. 지난주 기록은 상금에 넣지 않습니다.
select public.count_catch(user_id, data, created_at, public.kst_week(created_at) = public.kst_week(now()), true)
from (select user_id, data, created_at from public.play_logs where event = 'catch' order by id) x;

-- 매시 1분에 끝난 주를 정산합니다(월요일 0시 1분에 새 주의 첫 정산). 한 번 놓쳐도 다음 시간에 처리됩니다.
select cron.schedule('championship-settle', '1 * * * *', 'select public.settle_championship()');
