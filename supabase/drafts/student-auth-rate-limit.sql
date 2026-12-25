-- DRAFT ONLY: reviewed branch artifact. Do not apply to production before approval.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.tm_student_auth_rate_limits (
  key_hash text primary key,
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count >= 0),
  updated_at timestamptz not null default clock_timestamp()
);
alter table private.tm_student_auth_rate_limits enable row level security;
revoke all on table private.tm_student_auth_rate_limits from public, anon, authenticated;

create or replace function public.tm_consume_student_auth_rate_limit(
  p_key_hash text, p_limit integer default 5, p_window_seconds integer default 600
) returns boolean language plpgsql security definer
set search_path = pg_catalog, private
as $function$
declare v_now timestamptz := clock_timestamp(); v_allowed boolean;
begin
  if p_key_hash is null or length(p_key_hash) <> 64
     or p_limit < 1 or p_limit > 20
     or p_window_seconds < 60 or p_window_seconds > 3600 then
    raise exception 'INVALID_RATE_LIMIT_ARGUMENTS';
  end if;
  insert into private.tm_student_auth_rate_limits(key_hash,window_started_at,attempt_count,updated_at)
  values(p_key_hash,v_now,1,v_now)
  on conflict(key_hash) do update set
    window_started_at=case when private.tm_student_auth_rate_limits.window_started_at <= v_now-make_interval(secs=>p_window_seconds) then v_now else private.tm_student_auth_rate_limits.window_started_at end,
    attempt_count=case when private.tm_student_auth_rate_limits.window_started_at <= v_now-make_interval(secs=>p_window_seconds) then 1 else private.tm_student_auth_rate_limits.attempt_count+1 end,
    updated_at=v_now
  returning attempt_count <= p_limit into v_allowed;
  delete from private.tm_student_auth_rate_limits where updated_at < v_now-interval '2 days';
  return v_allowed;
end;
$function$;
revoke all on function public.tm_consume_student_auth_rate_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.tm_consume_student_auth_rate_limit(text,integer,integer) to service_role;
