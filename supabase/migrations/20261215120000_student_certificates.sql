-- Per-student certificates. Files are private and accessed only through the Telegram-authenticated Edge Function.
create table if not exists public.tm_student_certificates (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.tm_studios(id) on delete cascade,
  student_id uuid not null unique references public.tm_students(id) on delete cascade,
  object_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png','image/webp')),
  file_size bigint not null check (file_size > 0 and file_size <= 8388608),
  title text not null default 'Сертификат',
  issued_at date,
  uploaded_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tm_student_certificates_studio_idx on public.tm_student_certificates(studio_id);
alter table public.tm_student_certificates enable row level security;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('tm-student-certificates','tm-student-certificates',false,8388608,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=8388608,allowed_mime_types=excluded.allowed_mime_types;
