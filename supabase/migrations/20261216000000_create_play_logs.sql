-- 적용 완료 (Supabase 프로젝트 mulbit-fishing, 2026-12-16)
create table public.play_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id uuid not null,
  event text not null check (char_length(event) between 1 and 40),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 4096),
  client_time timestamptz,
  created_at timestamptz not null default now()
);
create index play_logs_user_created_idx on public.play_logs (user_id, created_at desc);
create index play_logs_event_idx on public.play_logs (event);
alter table public.play_logs enable row level security;
create policy "insert own play logs" on public.play_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "read own play logs" on public.play_logs
  for select to authenticated using ((select auth.uid()) = user_id);
grant select, insert on public.play_logs to authenticated;
revoke all on public.play_logs from anon;
