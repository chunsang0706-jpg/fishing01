-- 적용 완료 (2026-12-16): 관리자 테이블과 관리자 전용 조회 함수
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
insert into public.admins (user_id) select id from auth.users where email = 'chunsang0706@naver.com' on conflict do nothing;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins a where a.user_id = (select auth.uid())) $$;

create index play_logs_created_idx on public.play_logs (created_at desc);

create or replace function public.admin_players()
returns table (user_id uuid, email text, signed_up timestamptz, last_sign_in timestamptz,
               sessions bigint, catches bigint, taps bigint, last_play timestamptz, play_seconds bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select u.id, u.email::text, u.created_at, u.last_sign_in_at,
         count(distinct l.session_id), count(*) filter (where l.event = 'catch'),
         count(*) filter (where l.event = 'tap'), max(l.created_at),
         coalesce(sum((l.data->>'seconds')::bigint) filter (where l.event = 'session_end'), 0)::bigint
  from auth.users u left join public.play_logs l on l.user_id = u.id
  group by u.id order by max(l.created_at) desc nulls last, u.created_at desc;
end $$;

create or replace function public.admin_logs(p_user uuid default null, p_event text default null,
  p_since timestamptz default null, p_limit int default 300)
returns table (id bigint, user_id uuid, email text, session_id uuid, event text, data jsonb, client_time timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select l.id, l.user_id, u.email::text, l.session_id, l.event, l.data, l.client_time, l.created_at
  from public.play_logs l left join auth.users u on u.id = l.user_id
  where (p_user is null or l.user_id = p_user) and (p_event is null or l.event = p_event)
    and (p_since is null or l.created_at >= p_since)
  order by l.created_at desc limit least(greatest(p_limit, 1), 2000);
end $$;

revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.admin_players() from public, anon;
revoke execute on function public.admin_logs(uuid, text, timestamptz, int) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_players() to authenticated;
grant execute on function public.admin_logs(uuid, text, timestamptz, int) to authenticated;
