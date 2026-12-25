-- Synthetic-only schema for local Supabase Edge Function integration tests.
-- This file is used only by the disposable GitHub Actions local stack.
create table public.tm_studios (
  id uuid primary key,
  studio_name text not null,
  artist_name text not null,
  city text,
  owner_telegram_user_id bigint not null
);
create table public.tm_students (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.tm_studios(id),
  full_name text not null,
  phone text,
  date_of_birth date,
  status text not null default 'active' check (status in ('active','paused','completed')),
  telegram_user_id bigint,
  invite_code text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tm_students_phone_test_idx on public.tm_students(phone);
create index tm_students_telegram_test_idx on public.tm_students(telegram_user_id);
alter table public.tm_studios enable row level security;
alter table public.tm_students enable row level security;
grant all on public.tm_studios, public.tm_students to service_role;
insert into public.tm_studios(id,studio_name,artist_name,city,owner_telegram_user_id)
values ('10000000-0000-4000-8000-000000000001','Synthetic Test Studio','Test Master','Test City',90001);
insert into public.tm_students(studio_id,full_name,phone,date_of_birth,status,invite_code)
values
 ('10000000-0000-4000-8000-000000000001','Invite Student','5550001234','1990-01-02','active','ABCDEF1234'),
 ('10000000-0000-4000-8000-000000000001','Duplicate A','5550009999','1991-02-03','active',null),
 ('10000000-0000-4000-8000-000000000001','Duplicate B','5550009999','1991-02-03','active',null);
