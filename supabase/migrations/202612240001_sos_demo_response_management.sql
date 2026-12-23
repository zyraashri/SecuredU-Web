-- SecureU FYP SOS response management
-- IMPORTANT:
-- 1. This migration creates a demo-only visibility boundary.
-- 2. Do not mark real student profiles as FYP demo profiles.
-- 3. The Edge Function uses the service-role key server-side only; never put it in Vite env vars.

-- Mark only explicitly approved synthetic profiles as FYP demo data.
alter table public.profiles
  add column if not exists is_fyp_demo boolean not null default false;

alter table public."SOSAlert"
  add column if not exists is_fyp_demo boolean not null default false;

alter table public."SOSAlert" enable row level security;

-- Preview candidate student accounts before enabling them as synthetic demo profiles.
-- Run this SELECT first and review the returned names/phone numbers with your FYP dataset.
-- select p.id, p.full_name, p.phone, p.user_type
-- from public.profiles p
-- where p.user_type = 'student'
--   and exists (select 1 from public."SOSAlert" s where s.user_id = p.id)
-- order by p.full_name;

-- After confirming the listed accounts are fictional, uncomment and run this separately:
-- update public.profiles p
-- set is_fyp_demo = true
-- where p.user_type = 'student'
--   and exists (select 1 from public."SOSAlert" s where s.user_id = p.id);

-- Backfill SOS demo flags from the explicitly approved profile flag.
update public."SOSAlert" s
set is_fyp_demo = true
from public.profiles p
where p.id = s.user_id
  and p.is_fyp_demo is true;

create or replace function public.set_sos_fyp_demo_flag()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
begin
  select coalesce(p.is_fyp_demo, false)
    into new.is_fyp_demo
  from public.profiles p
  where p.id = new.user_id;

  if new.is_fyp_demo is null then
    new.is_fyp_demo := false;
  end if;

  return new;
end;
$function$;

drop trigger if exists set_sos_fyp_demo_flag_before_insert on public."SOSAlert";
create trigger set_sos_fyp_demo_flag_before_insert
before insert on public."SOSAlert"
for each row execute function public.set_sos_fyp_demo_flag();


create or replace function public.sync_sos_fyp_demo_flag_from_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
begin
  update public."SOSAlert"
  set is_fyp_demo = new.is_fyp_demo
  where user_id = new.id;
  return new;
end;
$function$;

drop trigger if exists sync_sos_fyp_demo_flag_after_profile_update on public.profiles;
create trigger sync_sos_fyp_demo_flag_after_profile_update
after update of is_fyp_demo on public.profiles
for each row execute function public.sync_sos_fyp_demo_flag_from_profile();

create table if not exists public.sos_response_assignments (
  sos_id varchar primary key references public."SOSAlert"("sosID") on delete cascade,
  assigned_officer_id uuid references public.osem_officers(id) on delete set null,
  assignment_note text,
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sos_activity_logs (
  id uuid primary key default gen_random_uuid(),
  sos_id varchar not null references public."SOSAlert"("sosID") on delete cascade,
  action text not null,
  old_status text,
  new_status text,
  officer_id uuid references public.osem_officers(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists sos_activity_logs_sos_created_idx
  on public.sos_activity_logs (sos_id, created_at desc);

create index if not exists sos_response_assignments_officer_idx
  on public.sos_response_assignments (assigned_officer_id);

alter table public.sos_response_assignments enable row level security;
alter table public.sos_activity_logs enable row level security;

-- No direct browser policies are created for internal response notes/history.
revoke all on public.sos_response_assignments from anon, authenticated;
revoke all on public.sos_activity_logs from anon, authenticated;
grant all on public.sos_response_assignments to service_role;
grant all on public.sos_activity_logs to service_role;

-- The browser may receive Realtime events only for explicitly approved fictional SOS rows.
-- Exact GPS is therefore exposed only for synthetic FYP records, never for unflagged profiles.
grant select on public."SOSAlert" to anon;
drop policy if exists "FYP demo SOS alerts are visible to anon" on public."SOSAlert";
create policy "FYP demo SOS alerts are visible to anon"
on public."SOSAlert"
for select
to anon
using (is_fyp_demo is true);

-- Realtime must include SOSAlert. It was already enabled in your project, but this is safe to repeat.
do $publication$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'SOSAlert'
  ) then
    alter publication supabase_realtime add table public."SOSAlert";
  end if;
end;
$publication$;
