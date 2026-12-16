-- 적용 완료 (2026-12-16): 계정별 게임 진행 저장
create table public.game_saves (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 1048576),
  played double precision not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.game_saves enable row level security;
create policy "read own save" on public.game_saves for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own save" on public.game_saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own save" on public.game_saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.game_saves to authenticated;
revoke all on public.game_saves from anon;

create or replace function public.touch_game_save() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger game_saves_touch before insert or update on public.game_saves
  for each row execute function public.touch_game_save();
