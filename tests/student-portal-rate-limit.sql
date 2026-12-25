\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
\i supabase/drafts/student-auth-rate-limit.sql

do $$
begin
  if not has_table_privilege('anon','private.tm_student_auth_rate_limits','select')
     and not has_table_privilege('anon','private.tm_student_auth_rate_limits','insert')
     and not has_table_privilege('authenticated','private.tm_student_auth_rate_limits','select')
     and not has_table_privilege('authenticated','private.tm_student_auth_rate_limits','insert') then
    null;
  else
    raise exception 'anon/authenticated unexpectedly have table privileges';
  end if;
  if has_table_privilege('service_role','private.tm_student_auth_rate_limits','select') then
    raise exception 'service_role should access limiter only through the SECURITY DEFINER RPC';
  end if;
  if not has_function_privilege('service_role','public.tm_consume_student_auth_rate_limit(text,integer,integer)','execute') then
    raise exception 'service_role is missing RPC execute';
  end if;
  if has_function_privilege('anon','public.tm_consume_student_auth_rate_limit(text,integer,integer)','execute')
     or has_function_privilege('authenticated','public.tm_consume_student_auth_rate_limit(text,integer,integer)','execute') then
    raise exception 'client role can execute the rate-limit RPC';
  end if;
  if has_schema_privilege('anon','private','usage')
     or has_schema_privilege('authenticated','private','usage')
     or has_schema_privilege('anon','private','create')
     or has_schema_privilege('authenticated','private','create') then
    raise exception 'client role has private schema privileges';
  end if;
  if not (select relrowsecurity from pg_class where oid='private.tm_student_auth_rate_limits'::regclass) then
    raise exception 'RLS is not enabled';
  end if;
end $$;

set role service_role;
do $$
declare i integer; allowed boolean; test_key text := repeat('a',64);
begin
  for i in 1..5 loop
    select public.tm_consume_student_auth_rate_limit(test_key,5,600) into allowed;
    if not allowed then raise exception 'rate limiter blocked attempt % unexpectedly', i; end if;
  end loop;
  select public.tm_consume_student_auth_rate_limit(test_key,5,600) into allowed;
  if allowed then raise exception 'rate limiter allowed attempt 6'; end if;
end $$;
reset role;
select 'SQL rate-limit tests passed' as result;
