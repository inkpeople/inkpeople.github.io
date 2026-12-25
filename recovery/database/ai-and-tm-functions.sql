-- private.capture_ramzes_vk_error_type()
CREATE OR REPLACE FUNCTION private.capture_ramzes_vk_error_type()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_key text;
  v_category text;
  v_severity text;
  v_description text;
  v_expected text;
  v_test text;
begin
  if new.studio_id <> '1c0a88f4-cae4-4bb7-9e3a-cefada2b8e46'::uuid
     or new.status <> 'failed' then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'failed'
     and old.error_code is not distinct from new.error_code then
    return new;
  end if;

  if new.error_code = 'STALE_RUN_NO_COMPLETION' then
    v_key := 'stale_run_no_completion';
    v_category := 'execution_lifecycle';
    v_severity := 'medium';
    v_description := 'Agent run ended without a completion state. Only the normalized error type and aggregate count are retained.';
    v_expected := 'Every started run must reach a terminal state or be safely timed out and recorded.';
    v_test := 'test_run_completion';
  elsif new.error_code = 'Cannot access ''priorImageInHistory'' before initialization' then
    v_key := 'runtime_prior_image_init_order';
    v_category := 'runtime_initialization';
    v_severity := 'high';
    v_description := 'A variable was accessed before initialization. Raw runtime text and client data are not retained.';
    v_expected := 'Initialize variables before use and verify the deployed function with a runtime test.';
    v_test := 'test_runtime_initialization';
  else
    v_key := 'unclassified_agent_failure';
    v_category := 'unclassified_runtime';
    v_severity := 'medium';
    v_description := 'An agent run failed with an unclassified error. Raw error text and client data are deliberately discarded.';
    v_expected := 'Classify the failure from sanitized technical diagnostics, fix it, and add a regression test.';
    v_test := 'test_unclassified_failure';
  end if;

  insert into private.ramzes_vk_error_catalog
    (studio_id,error_key,category,severity,sanitized_description,expected_behavior,source,observed_count,first_seen,last_seen,status,regression_test_category)
  values
    (new.studio_id,v_key,v_category,v_severity,v_description,v_expected,'automatic_agent_run_aggregation',1,new.created_at,new.created_at,'open',v_test)
  on conflict (studio_id,error_key) do update set
    observed_count = private.ramzes_vk_error_catalog.observed_count + 1,
    first_seen = least(private.ramzes_vk_error_catalog.first_seen, excluded.first_seen),
    last_seen = greatest(private.ramzes_vk_error_catalog.last_seen, excluded.last_seen),
    updated_at = now(),
    status = case
      when private.ramzes_vk_error_catalog.status = 'resolved' then 'open'
      else private.ramzes_vk_error_catalog.status
    end;

  return new;
end;
$function$

-- public.tm_apply_sync_event(p_origin_id uuid, p_table_name text, p_operation text, p_event_at timestamp with time zone, p_pk jsonb, p_row_data jsonb)
CREATE OR REPLACE FUNCTION public.tm_apply_sync_event(p_origin_id uuid, p_table_name text, p_operation text, p_event_at timestamp with time zone, p_pk jsonb, p_row_data jsonb DEFAULT NULL::jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_existing_at timestamptz;
  v_existing_origin uuid;
  v_pk_cols text[];
  v_conflict text;
  v_set text;
  v_where text;
  v_sql text;
begin
  if p_table_name !~ '^tm_[a-z0-9_]+$'
     or p_table_name in ('tm_sync_config','tm_sync_outbox','tm_sync_versions')
     or p_operation not in ('INSERT','UPDATE','DELETE')
     or p_pk is null or jsonb_typeof(p_pk) <> 'object'
     or not exists (select 1 from information_schema.tables
                    where table_schema='public' and table_name=p_table_name) then
    raise exception 'Invalid sync event';
  end if;

  select event_at, origin_id into v_existing_at, v_existing_origin
  from public.tm_sync_versions
  where table_name=p_table_name and pk=p_pk;

  if found and (p_event_at, p_origin_id::text) <= (v_existing_at, v_existing_origin::text) then
    return false;
  end if;

  select array_agg(key order by key) into v_pk_cols from jsonb_object_keys(p_pk) as x(key);
  if coalesce(array_length(v_pk_cols,1),0)=0 then raise exception 'Missing primary key'; end if;

  select string_agg(format('%I', c), ', ' order by c),
         string_agg(format('%I = EXCLUDED.%I', c, c), ', ' order by c),
         string_agg(format('t.%I IS NOT DISTINCT FROM r.%I', c, c), ' AND ' order by c)
    into v_conflict, v_set, v_where
  from unnest(v_pk_cols) c;

  perform set_config('tm.replication','on',true);

  if p_operation = 'DELETE' then
    v_sql := format(
      'DELETE FROM public.%I t USING (SELECT (jsonb_populate_record(NULL::public.%I, $1)).*) r WHERE %s',
      p_table_name, p_table_name, v_where
    );
    execute v_sql using p_pk;
  else
    if p_row_data is null or jsonb_typeof(p_row_data) <> 'object' then
      raise exception 'Missing row payload';
    end if;
    select string_agg(format('%I = EXCLUDED.%I', column_name, column_name), ', ' order by ordinal_position)
      into v_set
    from information_schema.columns
    where table_schema='public' and table_name=p_table_name
      and not (column_name = any(v_pk_cols));
    if v_set is null then
      v_sql := format(
        'INSERT INTO public.%I SELECT (jsonb_populate_record(NULL::public.%I, $1)).* ON CONFLICT (%s) DO NOTHING',
        p_table_name, p_table_name, v_conflict
      );
    else
      v_sql := format(
        'INSERT INTO public.%I SELECT (jsonb_populate_record(NULL::public.%I, $1)).* ON CONFLICT (%s) DO UPDATE SET %s',
        p_table_name, p_table_name, v_conflict, v_set
      );
    end if;
    execute v_sql using p_row_data;
  end if;

  insert into public.tm_sync_versions(table_name, pk, event_at, origin_id)
  values (p_table_name, p_pk, p_event_at, p_origin_id)
  on conflict (table_name, pk) do update
    set event_at=excluded.event_at, origin_id=excluded.origin_id;
  return true;
end;
$function$

-- public.tm_block_blacklisted_client_booking()
CREATE OR REPLACE FUNCTION public.tm_block_blacklisted_client_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ begin if new.client_id is not null and exists (select 1 from public.tm_clients c where c.id = new.client_id and c.studio_id = new.studio_id and c.is_blacklisted = true) then raise exception 'CLIENT_BLACKLISTED: booking is blocked by the master' using errcode = 'P0001'; end if; return new; end; $function$

-- public.tm_cancel_client_queue_before_delete()
CREATE OR REPLACE FUNCTION public.tm_cancel_client_queue_before_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  update public.tm_client_message_queue
     set status = 'cancelled',
         last_error = 'Client deleted',
         updated_at = now()
   where client_id = old.id
     and status in ('queued', 'sending');
  return old;
end;
$function$

-- public.tm_capture_sync_change()
CREATE OR REPLACE FUNCTION public.tm_capture_sync_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_row jsonb;
  v_pk jsonb := '{}'::jsonb;
  v_col text;
  v_origin uuid;
  v_at timestamptz := clock_timestamp();
begin
  if current_setting('tm.replication', true) = 'on' then
    if TG_OP = 'DELETE' then return OLD; else return NEW; end if;
  end if;

  if TG_OP = 'DELETE' then v_row := to_jsonb(OLD); else v_row := to_jsonb(NEW); end if;
  foreach v_col in array TG_ARGV loop
    v_pk := v_pk || jsonb_build_object(v_col, v_row -> v_col);
  end loop;

  select origin_id into v_origin from public.tm_sync_config where singleton = true;
  insert into public.tm_sync_outbox(origin_id, table_name, operation, event_at, pk, row_data)
  values (v_origin, TG_TABLE_NAME, TG_OP, v_at, v_pk,
          case when TG_OP = 'DELETE' then null else v_row end);

  insert into public.tm_sync_versions(table_name, pk, event_at, origin_id)
  values (TG_TABLE_NAME, v_pk, v_at, v_origin)
  on conflict (table_name, pk) do update
    set event_at = excluded.event_at, origin_id = excluded.origin_id
    where (public.tm_sync_versions.event_at, public.tm_sync_versions.origin_id::text)
        < (excluded.event_at, excluded.origin_id::text);

  if TG_OP = 'DELETE' then return OLD; else return NEW; end if;
end;
$function$

-- public.tm_consume_inventory_for_appointment(p_studio_id uuid, p_appointment_id uuid, p_created_by_telegram_user_id bigint, p_usage jsonb)
CREATE OR REPLACE FUNCTION public.tm_consume_inventory_for_appointment(p_studio_id uuid, p_appointment_id uuid, p_created_by_telegram_user_id bigint, p_usage jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_run_id uuid;
  v_item record;
  v_qty numeric(14,4);
  v_total numeric(14,2):=0;
  v_count integer:=0;
  v_low jsonb:='[]'::jsonb;
  v_appointment public.tm_appointments%rowtype;
begin
  if p_usage is not null and jsonb_typeof(p_usage)<>'array' then
    raise exception 'INVALID_INVENTORY_USAGE';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_appointment_id::text,0));
  select * into v_appointment
  from public.tm_appointments
  where id=p_appointment_id and studio_id=p_studio_id;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;

  select id,total_cost,items_count
  into v_run_id,v_total,v_count
  from public.tm_inventory_session_runs
  where appointment_id=p_appointment_id;
  if found then
    return jsonb_build_object(
      'ok',true,'already_processed',true,'run_id',v_run_id,
      'total_cost',coalesce(v_total,0),'items_count',coalesce(v_count,0),
      'low_stock',v_low
    );
  end if;

  -- SELECT INTO без найденной строки присваивает NULL всем целевым переменным.
  -- Сбрасываем агрегаты перед созданием новой записи списания.
  v_total:=0;
  v_count:=0;

  insert into public.tm_inventory_session_runs(
    studio_id,appointment_id,total_cost,items_count,created_by_telegram_user_id
  )
  values(p_studio_id,p_appointment_id,0,0,p_created_by_telegram_user_id)
  returning id into v_run_id;

  for v_item in
    select id,name,unit,quantity,min_quantity,unit_cost,usage_per_session
    from public.tm_inventory_items
    where studio_id=p_studio_id
      and (usage_per_session>0 or (
        p_usage is not null and exists(
          select 1 from jsonb_array_elements(p_usage) x
          where x->>'item_id'=tm_inventory_items.id::text
        )
      ))
    order by id
    for update
  loop
    select (x->>'quantity')::numeric into v_qty
    from jsonb_array_elements(coalesce(p_usage,'[]'::jsonb)) x
    where x->>'item_id'=v_item.id::text
    limit 1;

    if v_qty is null then v_qty:=v_item.usage_per_session; end if;
    if v_qty<0 or v_qty>100000 then raise exception 'INVALID_INVENTORY_USAGE'; end if;
    if v_qty=0 then continue; end if;
    if v_item.quantity<v_qty then
      raise exception 'INSUFFICIENT_INVENTORY:%:%:%:%',
        v_item.name,v_item.quantity,v_qty,v_item.unit;
    end if;

    update public.tm_inventory_items
    set quantity=quantity-v_qty,updated_at=now()
    where id=v_item.id and studio_id=p_studio_id;

    insert into public.tm_inventory_session_usage(
      studio_id,run_id,appointment_id,item_id,quantity,unit_cost,total_cost,item_name,unit
    )
    values(
      p_studio_id,v_run_id,p_appointment_id,v_item.id,v_qty,v_item.unit_cost,
      round(v_qty*v_item.unit_cost,2),v_item.name,v_item.unit
    );

    insert into public.tm_inventory_movements(
      studio_id,item_id,movement_type,quantity,reason,
      created_by_telegram_user_id,appointment_id,unit_cost
    )
    values(
      p_studio_id,v_item.id,'out',v_qty,
      'Автосписание после завершения сеанса',
      p_created_by_telegram_user_id,p_appointment_id,v_item.unit_cost
    );

    v_total:=v_total+round(v_qty*v_item.unit_cost,2);
    v_count:=v_count+1;

    if v_item.quantity>v_item.min_quantity
       and v_item.quantity-v_qty<=v_item.min_quantity then
      v_low:=v_low||jsonb_build_array(jsonb_build_object(
        'name',v_item.name,'quantity',v_item.quantity-v_qty,
        'min_quantity',v_item.min_quantity,'unit',v_item.unit
      ));
    end if;
  end loop;

  update public.tm_inventory_session_runs
  set total_cost=v_total,items_count=v_count
  where id=v_run_id;

  return jsonb_build_object(
    'ok',true,'already_processed',false,'run_id',v_run_id,
    'total_cost',v_total,'items_count',v_count,'low_stock',v_low
  );
end;
$function$

-- public.tm_enqueue_appointment_notifications()
CREATE OR REPLACE FUNCTION public.tm_enqueue_appointment_notifications()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  c record;
  local_start timestamptz;
  channel_name text;
  msg text;
begin
  if new.client_id is null then return new; end if;
  select id, telegram_user_id, vk_user_id, preferred_notification_channel,
         notifications_enabled, full_name
    into c
  from public.tm_clients
  where id = new.client_id and studio_id = new.studio_id;
  if not found or c.notifications_enabled is not true then return new; end if;

  channel_name := coalesce(c.preferred_notification_channel, 'telegram');
  if channel_name not in ('telegram','vk') then return new; end if;
  if channel_name = 'telegram' and c.telegram_user_id is null then return new; end if;
  if channel_name = 'vk' and c.vk_user_id is null then return new; end if;

  local_start := ((new.requested_date + new.requested_time) at time zone
    coalesce((select timezone from public.tm_studios where id = new.studio_id), 'Asia/Novosibirsk'));

  if channel_name = 'vk' then
    if tg_op = 'INSERT' then
      msg := '🗓 Новая запись' || E'\n' || new.client_name ||
        E'\nДата: ' || new.requested_date::text || ' в ' || left(new.requested_time::text,5) ||
        case when new.client_confirmation_required
          then E'\nНажмите кнопку ниже, чтобы подтвердить запись или отправить запрос мастеру.'
          else E'\nЗаявка принята. Нажмите кнопку ниже, если хотите подтвердить время или связаться с мастером.' end;
      insert into public.tm_client_message_queue
        (message_type,studio_id,client_id,target_type,target_id,telegram_user_id,scheduled_at,channel,status,message_text,idempotency_key)
      values ('booking_created',new.studio_id,new.client_id,'appointment',new.id,coalesce(c.telegram_user_id,0),now(),'vk','queued',msg,'appointment:'||new.id||':created')
      on conflict do nothing;
    elsif old.status is distinct from new.status and new.status = 'confirmed' and coalesce(new.client_confirmation_channel, '') <> 'vk' then
      msg := '✅ Запись подтверждена!' || E'\nДата: ' || new.requested_date::text || ' в ' || left(new.requested_time::text,5);
      insert into public.tm_client_message_queue
        (message_type,studio_id,client_id,target_type,target_id,telegram_user_id,scheduled_at,channel,status,message_text,idempotency_key)
      values ('booking_confirmed',new.studio_id,new.client_id,'appointment',new.id,coalesce(c.telegram_user_id,0),now(),'vk','queued',msg,'appointment:'||new.id||':confirmed:'||new.updated_at)
      on conflict do nothing;
    elsif old.requested_date is distinct from new.requested_date or old.requested_time is distinct from new.requested_time then
      msg := '🔁 Время вашего сеанса изменено.' || E'\nНовая дата: ' || new.requested_date::text || ' в ' || left(new.requested_time::text,5);
      insert into public.tm_client_message_queue
        (message_type,studio_id,client_id,target_type,target_id,telegram_user_id,scheduled_at,channel,status,message_text,idempotency_key)
      values ('booking_rescheduled',new.studio_id,new.client_id,'appointment',new.id,coalesce(c.telegram_user_id,0),now(),'vk','queued',msg,'appointment:'||new.id||':rescheduled:'||new.updated_at)
      on conflict do nothing;
    elsif old.status is distinct from new.status and new.status in ('cancelled','declined') then
      msg := case when new.status='cancelled' then '❌ Запись отменена.' else '↩️ Запись отклонена.' end;
      insert into public.tm_client_message_queue
        (message_type,studio_id,client_id,target_type,target_id,telegram_user_id,scheduled_at,channel,status,message_text,idempotency_key)
      values ('booking_cancelled',new.studio_id,new.client_id,'appointment',new.id,coalesce(c.telegram_user_id,0),now(),'vk','queued',msg,'appointment:'||new.id||':status:'||new.status||':'||new.updated_at)
      on conflict do nothing;
    end if;
  end if;

  if tg_op = 'INSERT'
     or old.requested_date is distinct from new.requested_date
     or old.requested_time is distinct from new.requested_time
     or (old.status is distinct from new.status and new.status = 'confirmed') then
    update public.tm_client_message_queue
      set status='cancelled', updated_at=now(), last_error='Appointment schedule changed'
      where target_type='appointment' and target_id=new.id
        and message_type in ('appointment_reminder_24h','appointment_reminder_2h')
        and status='queued';

    -- Appointment reminders are sent only by tattoo-task-reminders.
  end if;

  if tg_op='UPDATE' and new.status in ('cancelled','declined','completed') then
    update public.tm_client_message_queue
      set status='cancelled', updated_at=now(), last_error='Appointment is no longer active'
      where target_type='appointment' and target_id=new.id
        and message_type in ('appointment_reminder_24h','appointment_reminder_2h')
        and status='queued';
  end if;
  return new;
end;
$function$

-- public.tm_enqueue_booking_and_reminders_fallback()
CREATE OR REPLACE FUNCTION public.tm_enqueue_booking_and_reminders_fallback()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  c record;
  chosen_channel text;
  local_start timestamptz;
  booking_message text;
  schedule_changed boolean := false;
begin
  if new.client_id is null then return new; end if;

  select id, telegram_user_id, vk_user_id, preferred_notification_channel,
         notifications_enabled, full_name
    into c
  from public.tm_clients
  where id = new.client_id and studio_id = new.studio_id;

  if not found or c.notifications_enabled is not true then return new; end if;

  if coalesce(c.preferred_notification_channel, 'telegram') = 'none' then
    return new;
  end if;

  chosen_channel := coalesce(c.preferred_notification_channel, 'telegram');

  if chosen_channel = 'telegram' and c.telegram_user_id is null and c.vk_user_id is not null then
    chosen_channel := 'vk';
  elsif chosen_channel = 'vk' and c.vk_user_id is null and c.telegram_user_id is not null then
    chosen_channel := 'telegram';
  end if;

  if (chosen_channel = 'telegram' and c.telegram_user_id is null)
     or (chosen_channel = 'vk' and c.vk_user_id is null) then
    return new;
  end if;

  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and old.client_id is distinct from new.client_id) then
    booking_message := '🗓 Новая запись' || E'\n' ||
      coalesce(new.client_name, c.full_name, 'Клиент') || E'\n' ||
      'Дата: ' || new.requested_date::text || ' в ' || left(new.requested_time::text,5) ||
      case when new.client_confirmation_required
        then E'\nНажмите кнопку ниже, чтобы подтвердить запись или связаться с мастером.'
        else E'\nЗаявка принята. Если нужно уточнить детали, свяжитесь с мастером.' end;

    insert into public.tm_client_message_queue
      (message_type, studio_id, client_id, target_type, target_id, telegram_user_id,
       scheduled_at, channel, status, message_text, idempotency_key)
    values
      ('booking_created', new.studio_id, new.client_id, 'appointment', new.id,
       coalesce(c.telegram_user_id, 0), now(), chosen_channel, 'queued', booking_message,
       case when tg_op = 'INSERT'
         then 'appointment:' || new.id::text || ':created'
         else 'appointment:' || new.id::text || ':created:client:' || new.client_id::text end)
    on conflict do nothing;
  end if;

  -- Appointment reminders are sent only by tattoo-task-reminders.

  if tg_op = 'UPDATE' and (
       new.status in ('cancelled','declined','completed')
       or old.requested_date is distinct from new.requested_date
       or old.requested_time is distinct from new.requested_time
       or old.client_id is distinct from new.client_id
     ) then
    update public.tm_client_message_queue
       set status = 'cancelled', updated_at = now(), last_error = 'Appointment changed or is no longer active'
     where target_type = 'appointment' and target_id = new.id
       and message_type in ('appointment_reminder_24h','appointment_reminder_2h')
       and status = 'queued'
       and (new.status in ('cancelled','declined','completed')
            or old.requested_date is distinct from new.requested_date
            or old.requested_time is distinct from new.requested_time
            or old.client_id is distinct from new.client_id);
  end if;

  return new;
end;
$function$

-- public.tm_notify_master_on_appointment_confirmed()
CREATE OR REPLACE FUNCTION public.tm_notify_master_on_appointment_confirmed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  owner_chat bigint;
  message_body text;
begin
  if old.status is not distinct from new.status or new.status <> 'confirmed' then
    return new;
  end if;

  -- Telegram bot and VK callback send their own channel-specific notification.
  -- Do not enqueue a second master message for those explicit sources.
  if new.client_confirmation_channel in ('telegram', 'vk') then
    return new;
  end if;

  select owner_telegram_user_id into owner_chat
  from public.tm_studios where id = new.studio_id;

  if owner_chat is null then
    return new;
  end if;

  message_body :=
    '✅ Клиент подтвердил запись в TATTOO MANAGER' || E'\n' ||
    coalesce(new.client_name, 'Клиент') || E'\n' ||
    'Дата: ' || new.requested_date::text || ' в ' || left(new.requested_time::text, 5) ||
    E'\n\nЗапись подтверждена клиентом в приложении TATTOO MANAGER.';

  insert into public.tm_client_message_queue
    (message_type, studio_id, client_id, target_type, target_id,
     telegram_user_id, scheduled_at, channel, status, message_text, idempotency_key)
  values
    ('master_booking_confirmed', new.studio_id, new.client_id, 'appointment', new.id,
     owner_chat, now(), 'telegram', 'queued', message_body,
     'master:appointment:' || new.id::text || ':confirmed')
  on conflict do nothing;

  return new;
end;
$function$

-- public.tm_notify_master_on_new_appointment()
CREATE OR REPLACE FUNCTION public.tm_notify_master_on_new_appointment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  owner_chat bigint;
  message_body text;
begin
  select owner_telegram_user_id
    into owner_chat
  from public.tm_studios
  where id = new.studio_id;

  if owner_chat is null then
    return new;
  end if;

  message_body :=
    '🗓 Новая запись в TATTOO MANAGER' || E'\n' ||
    coalesce(new.client_name, 'Клиент') || E'\n' ||
    'Дата: ' || new.requested_date::text || ' в ' || left(new.requested_time::text, 5) ||
    case when nullif(new.project_type, '') is not null then E'\nПроект: ' || new.project_type else '' end ||
    case when nullif(new.body_placement, '') is not null then E'\nМесто: ' || new.body_placement else '' end ||
    case when nullif(new.idea, '') is not null then E'\nИдея: ' || left(new.idea, 500) else '' end ||
    E'\n\nОткройте TATTOO MANAGER, чтобы обработать запись.';

  insert into public.tm_client_message_queue
    (message_type, studio_id, client_id, target_type, target_id,
     telegram_user_id, scheduled_at, channel, status, message_text, idempotency_key)
  values
    ('master_booking_created', new.studio_id, new.client_id, 'appointment', new.id,
     owner_chat, now(), 'telegram', 'queued', message_body,
     'master:appointment:' || new.id::text || ':created')
  on conflict do nothing;

  return new;
end;
$function$

-- public.tm_record_ai_lead_stage_change()
CREATE OR REPLACE FUNCTION public.tm_record_ai_lead_stage_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_source text := coalesce(nullif(current_setting('app.sales_change_source',true),''),'system');
begin
  if tg_op='INSERT' then
    insert into private.tm_sales_stage_history
      (studio_id,lead_id,from_stage,to_stage,from_status,to_status,changed_by,change_source,note)
    values (new.studio_id,new.id,null,new.funnel_stage,null,new.lead_status,auth.uid(),v_source,'Первичное создание заявки');
    return new;
  end if;
  if old.funnel_stage is distinct from new.funnel_stage or old.lead_status is distinct from new.lead_status then
    insert into private.tm_sales_stage_history
      (studio_id,lead_id,from_stage,to_stage,from_status,to_status,changed_by,change_source,note)
    values (new.studio_id,new.id,old.funnel_stage,new.funnel_stage,old.lead_status,new.lead_status,auth.uid(),v_source,
      nullif(current_setting('app.sales_change_note',true),''));
  end if;
  return new;
end;
$function$

-- public.tm_redeem_referral_balance(p_studio_id uuid, p_client_id uuid, p_amount numeric)
CREATE OR REPLACE FUNCTION public.tm_redeem_referral_balance(p_studio_id uuid, p_client_id uuid, p_amount numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_earned numeric(12,2);
  v_credited numeric(12,2);
  v_redeemed numeric(12,2);
  v_balance numeric(12,2);
  v_now timestamptz := now();
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_REDEMPTION_AMOUNT';
  end if;
  perform id from public.tm_referrals
   where studio_id = p_studio_id and referrer_client_id = p_client_id and status = 'earned'
   for update;
  perform id from public.tm_referral_transactions
   where studio_id = p_studio_id and client_id = p_client_id
   for update;
  select coalesce(sum(reward_amount),0) into v_earned
    from public.tm_referrals
   where studio_id = p_studio_id and referrer_client_id = p_client_id and status = 'earned';
  select coalesce(sum(amount),0) into v_credited
    from public.tm_referral_transactions
   where studio_id = p_studio_id and client_id = p_client_id and transaction_type = 'credited';
  select coalesce(sum(amount),0) into v_redeemed
    from public.tm_referral_transactions
   where studio_id = p_studio_id and client_id = p_client_id and transaction_type = 'redeemed';
  v_balance := greatest(0, v_earned + v_credited - v_redeemed);
  if v_balance <= 0 then raise exception 'NO_AVAILABLE_REFERRAL_DISCOUNT'; end if;
  if p_amount > v_balance then raise exception 'REDEMPTION_EXCEEDS_BALANCE'; end if;
  insert into public.tm_referral_transactions(studio_id,client_id,transaction_type,amount)
  values (p_studio_id,p_client_id,'redeemed',p_amount);
  if p_amount = v_balance and v_earned > 0 then
    update public.tm_referrals set status='redeemed', redeemed_at=v_now
     where studio_id=p_studio_id and referrer_client_id=p_client_id and status='earned';
  end if;
  return jsonb_build_object('ok',true,'redeemed_amount',p_amount,'balance',v_balance-p_amount);
end;
$function$

-- public.tm_schedule_student_lesson_reminders()
CREATE OR REPLACE FUNCTION public.tm_schedule_student_lesson_reminders()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_student record;
  v_timezone text;
  v_lesson_at timestamptz;
  v_at_24h timestamptz;
  v_at_2h timestamptz;
  v_date text;
  v_time text;
  v_name text;
  v_title text;
  v_key text;
begin
  if tg_op = 'UPDATE' then
    if old.lesson_date is not distinct from new.lesson_date
       and old.start_time is not distinct from new.start_time
       and old.student_id is not distinct from new.student_id
       and old.status is not distinct from new.status
       and old.studio_id is not distinct from new.studio_id then
      return new;
    end if;
    update public.tm_client_message_queue
       set status = 'cancelled',
           last_error = 'Lesson changed or cancelled',
           updated_at = now()
     where target_type = 'student_lesson'
       and target_id = old.id
       and status = 'queued'
       and message_type in ('student_lesson_reminder_24h','student_lesson_reminder_2h');
  end if;

  if coalesce(new.status, 'scheduled') in ('cancelled','completed','declined') then
    return new;
  end if;

  select st.full_name, st.telegram_user_id, coalesce(s.timezone, 'Asia/Novosibirsk') as timezone
    into v_student
    from public.tm_students st
    join public.tm_studios s on s.id = new.studio_id
   where st.id = new.student_id and st.studio_id = new.studio_id
   limit 1;

  if not found or coalesce(v_student.telegram_user_id,0) <= 0 then
    return new;
  end if;

  v_timezone := v_student.timezone;
  v_lesson_at := (new.lesson_date + new.start_time) at time zone v_timezone;
  v_at_24h := v_lesson_at - interval '24 hours';
  v_at_2h := v_lesson_at - interval '2 hours';
  v_date := to_char(new.lesson_date, 'DD.MM.YYYY');
  v_time := to_char(new.start_time, 'HH24:MI');
  v_name := coalesce(nullif(btrim(v_student.full_name),''),'ученик');
  v_title := coalesce(nullif(btrim(new.title),''),'Учебное занятие');

  if v_at_24h > now() then
    v_key := 'student-lesson:' || new.studio_id::text || ':' || new.student_id::text || ':' || new.lesson_date::text || ':' || v_time || ':24h';
    insert into public.tm_client_message_queue
      (message_type,studio_id,client_id,target_type,target_id,telegram_user_id,channel,status,message_text,scheduled_at,idempotency_key)
    values
      ('student_lesson_reminder_24h',new.studio_id,null,'student_lesson',new.id,v_student.telegram_user_id,'telegram','queued',
       '🎓 НАПОМИНАНИЕ О ЗАНЯТИИ' || E'\n\n' ||
       'Здравствуйте, ' || v_name || '! Завтра у тебя занятие.' || E'\n\n' ||
       '📚 Тема: ' || v_title || E'\n' ||
       '📅 Дата: ' || v_date || E'\n' ||
       '🕒 Начало: ' || v_time || E'\n\n' ||
       'Пожалуйста, подготовься к занятию. Если планы изменились, заранее сообщи мастеру.',
       v_at_24h,v_key)
    on conflict (idempotency_key) do update
      set status = case when public.tm_client_message_queue.status = 'cancelled' then 'queued' else public.tm_client_message_queue.status end,
          scheduled_at = excluded.scheduled_at,
          message_text = excluded.message_text,
          last_error = null,
          updated_at = now()
      where public.tm_client_message_queue.status = 'cancelled';
  end if;

  if v_at_2h > now() then
    v_key := 'student-lesson:' || new.studio_id::text || ':' || new.student_id::text || ':' || new.lesson_date::text || ':' || v_time || ':2h';
    insert into public.tm_client_message_queue
      (message_type,studio_id,client_id,target_type,target_id,telegram_user_id,channel,status,message_text,scheduled_at,idempotency_key)
    values
      ('student_lesson_reminder_2h',new.studio_id,null,'student_lesson',new.id,v_student.telegram_user_id,'telegram','queued',
       '🎓 СКОРО НАЧИНАЕТСЯ ЗАНЯТИЕ' || E'\n\n' ||
       'Здравствуйте, ' || v_name || '! Напоминаю: через 2 часа у тебя занятие.' || E'\n\n' ||
       '📚 Тема: ' || v_title || E'\n' ||
       '📅 Дата: ' || v_date || E'\n' ||
       '🕒 Начало: ' || v_time || E'\n\n' ||
       'Пожалуйста, подготовь всё необходимое и будь готов(а) к началу.',
       v_at_2h,v_key)
    on conflict (idempotency_key) do update
      set status = case when public.tm_client_message_queue.status = 'cancelled' then 'queued' else public.tm_client_message_queue.status end,
          scheduled_at = excluded.scheduled_at,
          message_text = excluded.message_text,
          last_error = null,
          updated_at = now()
      where public.tm_client_message_queue.status = 'cancelled';
  end if;

  return new;
end;
$function$

-- public.tm_sync_ai_lead_from_appointment()
CREATE OR REPLACE FUNCTION public.tm_sync_ai_lead_from_appointment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_stage text;
  v_status text;
begin
  if new.client_id is null then return new; end if;
  if new.status='confirmed' then
    v_stage:='booked'; v_status:='booked';
  elsif new.status='completed' then
    v_stage:='won'; v_status:='closed';
  elsif new.status in ('cancelled','declined') then
    v_stage:='follow_up'; v_status:='waiting_client';
  elsif new.status='pending' then
    v_stage:='booking'; v_status:='in_progress';
  else
    return new;
  end if;
  perform set_config('app.sales_change_source','appointment_sync',true);
  perform set_config('app.sales_change_note','Автоматическая синхронизация со статусом записи: '||new.status,true);
  update public.tm_ai_leads l
  set client_id=coalesce(l.client_id,new.client_id),
      linked_appointment_id=new.id,
      funnel_stage=v_stage,
      lead_status=v_status,
      booked_at=case when new.status in ('confirmed','completed') then coalesce(l.booked_at,now()) else l.booked_at end,
      won_at=case when new.status='completed' then coalesce(l.won_at,now()) else l.won_at end,
      actual_value=case when new.status='completed' then coalesce(l.actual_value,new.price) else l.actual_value end,
      next_followup_at=null,
      followup_reason=null,
      next_action=case when new.status in ('cancelled','declined') then 'Уточнить, актуальна ли запись' else null end,
      next_action_at=null,
      updated_at=now()
  where l.studio_id=new.studio_id
    and (
      l.client_id=new.client_id
      or (
        l.client_id is null and exists (
          select 1 from public.tm_clients c
          where c.id=new.client_id
            and (
              (l.source_channel='vk' and c.vk_user_id is not null and c.vk_user_id::text=l.external_user_id)
              or
              (l.source_channel='telegram' and c.telegram_user_id is not null and c.telegram_user_id::text=l.external_user_id)
            )
        )
      )
    );
  return new;
end;
$function$

-- public.tm_touch_ai_lead_stage_timestamp()
CREATE OR REPLACE FUNCTION public.tm_touch_ai_lead_stage_timestamp()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if old.funnel_stage is distinct from new.funnel_stage or old.lead_status is distinct from new.lead_status then
    new.stage_changed_at:=now();
  end if;
  return new;
end;
$function$

-- public.tm_update_ai_lead_stage(p_lead_id uuid, p_stage text, p_note text, p_next_action text, p_next_action_at timestamp with time zone, p_lost_reason text, p_followup_consent boolean)
CREATE OR REPLACE FUNCTION public.tm_update_ai_lead_stage(p_lead_id uuid, p_stage text, p_note text DEFAULT NULL::text, p_next_action text DEFAULT NULL::text, p_next_action_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_lost_reason text DEFAULT NULL::text, p_followup_consent boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_studio_id uuid;
  v_status text;
  v_row public.tm_ai_leads%rowtype;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select l.studio_id into v_studio_id
  from public.tm_ai_leads l
  join public.tm_studios s on s.id=l.studio_id
  where l.id=p_lead_id and s.owner_user_id=auth.uid();
  if v_studio_id is null then raise exception 'LEAD_NOT_FOUND_OR_FORBIDDEN'; end if;
  if p_stage not in ('new','discovery','value','objection','ready_to_book','booking','booked','follow_up','human_handoff','won','lost') then
    raise exception 'INVALID_FUNNEL_STAGE';
  end if;
  if p_stage='lost' and nullif(trim(coalesce(p_lost_reason,'')),'') is null then
    raise exception 'LOST_REASON_REQUIRED';
  end if;
  if p_next_action_at is not null and not coalesce(p_followup_consent,false) then
    raise exception 'FOLLOWUP_CONSENT_REQUIRED';
  end if;
  v_status := case
    when p_stage='new' then 'new'
    when p_stage='booked' then 'booked'
    when p_stage='won' then 'closed'
    when p_stage='lost' then 'lost'
    when p_stage='follow_up' then 'waiting_client'
    else 'in_progress'
  end;
  perform set_config('app.sales_change_source','owner_dashboard',true);
  perform set_config('app.sales_change_note',coalesce(nullif(trim(p_note),''),nullif(trim(p_lost_reason),'')),true);
  update public.tm_ai_leads
  set funnel_stage=p_stage,
      lead_status=v_status,
      lost_reason=case when p_stage='lost' then left(trim(p_lost_reason),500) else null end,
      lost_at=case when p_stage='lost' then coalesce(lost_at,now()) else null end,
      won_at=case when p_stage='won' then coalesce(won_at,now()) else null end,
      next_action=nullif(trim(coalesce(p_next_action,'')),''),
      next_action_at=p_next_action_at,
      next_followup_at=p_next_action_at,
      followup_reason=case when p_next_action_at is not null then nullif(trim(coalesce(p_next_action,'')),'') else null end,
      followup_consent=coalesce(p_followup_consent,false),
      updated_at=now()
  where id=p_lead_id
  returning * into v_row;
  return jsonb_build_object('ok',true,'lead_id',v_row.id,'funnel_stage',v_row.funnel_stage,'lead_status',v_row.lead_status,'next_action_at',v_row.next_action_at);
end;
$function$
