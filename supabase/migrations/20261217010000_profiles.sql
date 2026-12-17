-- game nickname (게임 아이디) and gender per account
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nick text not null check (nick ~ '^[가-힣ㄱ-ㅎa-zA-Z0-9_]{1,6}$'),
  gender text not null check (gender in ('m','f')),
  created_at timestamptz not null default now()
);
create unique index profiles_nick_key on public.profiles (lower(nick));
alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
grant select, insert on public.profiles to authenticated;
revoke all on public.profiles from anon;

-- create the profile from sign-up metadata (works even when e-mail confirmation is on)
create or replace function public.handle_new_user_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n text := new.raw_user_meta_data->>'nick'; g text := new.raw_user_meta_data->>'gender';
begin
  if n is not null and g in ('m','f') then
    insert into public.profiles (user_id, nick, gender) values (new.id, n, g);
  end if;
  return new;
end $$;
revoke execute on function public.handle_new_user_profile() from public, anon, authenticated;
create trigger on_auth_user_created_profile after insert on auth.users
  for each row execute function public.handle_new_user_profile();

-- nickname availability check before sign-up
create or replace function public.nick_available(p_nick text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_nick ~ '^[가-힣ㄱ-ㅎa-zA-Z0-9_]{1,6}$' and not exists (select 1 from public.profiles where lower(nick) = lower(p_nick))
$$;
revoke execute on function public.nick_available(text) from public;
grant execute on function public.nick_available(text) to anon, authenticated;

-- admin player list now shows nickname and gender
drop function public.admin_players();
create function public.admin_players()
returns table (user_id uuid, email text, nick text, gender text, signed_up timestamptz, last_sign_in timestamptz,
               sessions bigint, catches bigint, taps bigint, last_play timestamptz, play_seconds bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select u.id, u.email::text, p.nick, p.gender, u.created_at, u.last_sign_in_at,
         count(distinct l.session_id), count(*) filter (where l.event = 'catch'),
         count(*) filter (where l.event = 'tap'), max(l.created_at),
         coalesce(sum((l.data->>'seconds')::bigint) filter (where l.event = 'session_end'), 0)::bigint
  from auth.users u left join public.profiles p on p.user_id = u.id
  left join public.play_logs l on l.user_id = u.id
  group by u.id, p.nick, p.gender order by max(l.created_at) desc nulls last, u.created_at desc;
end $$;
revoke execute on function public.admin_players() from public, anon;
grant execute on function public.admin_players() to authenticated;
