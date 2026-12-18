-- Run once in Supabase > SQL Editor.
-- The website (anon key) may only READ predictions. Only predict.py (service key) writes them.

create table if not exists public.predictions (
  horizon      int primary key,          -- 7 or 30 (days); predict.py upserts on this
  generated_at timestamptz not null,
  payload      jsonb not null
);

alter table public.predictions enable row level security;

drop policy if exists "website can read predictions" on public.predictions;
create policy "website can read predictions"
  on public.predictions for select
  to anon
  using (true);

-- predict.py also needs the incidents table to have these columns (names are set in src/ml/.env):
--   created_at (timestamptz), location (text), latitude (float8), longitude (float8)
