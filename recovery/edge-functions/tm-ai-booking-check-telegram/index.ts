import { createClient } from "npm:@supabase/supabase-js@2.117.1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-telegram-init-data",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

type TelegramUser = { id: number; first_name?: string; username?: string };

async function verifyTelegramInitData(initData: string): Promise<TelegramUser> {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN_NOT_CONFIGURED");
  if (!initData || initData.length > 16000) throw new Error("INVALID_TELEGRAM_INIT_DATA");

  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");
  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) throw new Error("INVALID_TELEGRAM_INIT_DATA");
  params.delete("hash");

  const checkString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => key + "=" + value)
    .join("\n");

  const encoder = new TextEncoder();
  const webAppKey = await crypto.subtle.importKey(
    "raw", encoder.encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const secret = await crypto.subtle.sign("HMAC", webAppKey, encoder.encode(token));
  const signingKey = await crypto.subtle.importKey(
    "raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", signingKey, encoder.encode(checkString)));
  const actualHash = [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");

  let mismatch = actualHash.length ^ receivedHash.length;
  for (let i = 0; i < Math.min(actualHash.length, receivedHash.length); i++) {
    mismatch |= actualHash.charCodeAt(i) ^ receivedHash.charCodeAt(i);
  }
  if (mismatch !== 0) throw new Error("INVALID_TELEGRAM_SIGNATURE");

  const authDate = Number(params.get("auth_date") || 0);
  if (!authDate || Math.abs(Date.now() / 1000 - authDate) > 86400) {
    throw new Error("TELEGRAM_INIT_DATA_EXPIRED");
  }
  const rawUser = params.get("user");
  if (!rawUser) throw new Error("TELEGRAM_USER_MISSING");
  let user: TelegramUser;
  try { user = JSON.parse(rawUser); } catch { throw new Error("INVALID_TELEGRAM_USER"); }
  if (!Number.isSafeInteger(user.id) || user.id <= 0) throw new Error("INVALID_TELEGRAM_USER");
  return user;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
function validDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(value + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
function minutes(value: string): number {
  const [h, m] = value.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}
function clock(value: number): string {
  return String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
}
function localDate(timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return get("year") + "-" + get("month") + "-" + get("day");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 204, headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json({ ok: false, error: "SERVER_CONFIGURATION_ERROR" }, 503);
  }

  let user: TelegramUser;
  try {
    user = await verifyTelegramInitData(req.headers.get("x-telegram-init-data") || "");
  } catch (error) {
    const message = error instanceof Error ? error.message : "TELEGRAM_AUTH_FAILED";
    const status = message === "TELEGRAM_BOT_TOKEN_NOT_CONFIGURED" ? 503 : 401;
    return json({ ok: false, error: message }, status);
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ ok: false, error: "INVALID_JSON" }, 400); }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Studio identity is derived only from the verified Telegram user, never from client input.
  const { data: studios, error: studioError } = await admin
    .from("tm_studios")
    .select("id, timezone")
    .eq("owner_telegram_user_id", user.id)
    .limit(2);
  if (studioError) return json({ ok: false, error: "STUDIO_LOOKUP_FAILED" }, 500);
  if (!studios?.length) return json({ ok: false, error: "MASTER_NOT_LINKED" }, 403);
  if (studios.length !== 1) return json({ ok: false, error: "MULTIPLE_STUDIOS_FOR_OWNER" }, 409);
  const studio = studios[0];
  const studioId = String(studio.id);

  const selectedStart = body.start_time;
  const selectedEnd = body.end_time;
  if (typeof selectedStart !== "string" || !TIME_RE.test(selectedStart) ||
      typeof selectedEnd !== "string" || !TIME_RE.test(selectedEnd) ||
      minutes(selectedEnd) <= minutes(selectedStart)) {
    return json({ ok: false, error: "INVALID_SELECTED_TIME_RANGE", details: "Выберите корректное время начала и окончания." }, 400);
  }
  if (minutes(selectedStart) < 11 * 60 || minutes(selectedEnd) > 19 * 60) {
    return json({ ok: false, error: "OUTSIDE_BOOKING_CHECK_WINDOW", details: "Проверка доступна для интервала с 11:00 до 19:00." }, 400);
  }
  if (!Array.isArray(body.messages) && !(typeof body.prompt === "string" && body.prompt.trim())) {
    return json({ ok: false, error: "MESSAGES_OR_PROMPT_REQUIRED" }, 400);
  }

  // Server-to-server call: the service key stays inside this Edge Function.
  const aiResponse = await fetch(supabaseUrl + "/functions/v1/ai-sdk-prototype", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + serviceKey,
      "apikey": anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...body, task: "analyze_intent" }),
  });
  const aiPayload = await aiResponse.json().catch(() => ({ ok: false, error: "INVALID_AI_RESPONSE" }));
  if (!aiResponse.ok || aiPayload?.ok !== true || !aiPayload?.result) {
    return json({ ok: false, task: "analyze_and_check_availability", stage: "analyze_intent", analysis_error: aiPayload }, 502);
  }
  const analysis = aiPayload.result;
  if (analysis.availability_check_ready !== true) {
    return json({
      ok: true, task: "analyze_and_check_availability", analysis,
      availability: { checked: false, reason: "missing_or_invalid_booking_details" },
      booking_created: false, read_only: true,
    });
  }

  const date = analysis.date_iso;
  if (typeof date !== "string" || !validDate(date)) {
    return json({ ok: false, error: "INVALID_OR_MISSING_DATE_ISO" }, 400);
  }
  const selectedStartMinutes = minutes(selectedStart as string);
  const selectedEndMinutes = minutes(selectedEnd as string);

  const timezone = studio.timezone || "Asia/Novosibirsk";
  if (date < localDate(timezone)) return json({ ok: false, error: "DATE_IN_PAST", date, timezone }, 400);

  // Keep this read-only check in exact parity with scheduleConflictsServer()
  // used by tattoo-manager-api:create_master_booking.
  const [appointmentsResult, eventsResult] = await Promise.all([
    admin.from("tm_appointments")
      .select("id,client_name,requested_time,duration_minutes,status")
      .eq("studio_id", studioId).eq("requested_date", date)
      .not("status", "in", "(cancelled,declined)"),
    admin.from("tm_calendar_events")
      .select("event_time,event_type,name")
      .eq("studio_id", studioId).eq("event_date", date),
  ]);
  if (appointmentsResult.error || eventsResult.error) {
    return json({ ok: false, error: "CALENDAR_READ_FAILED" }, 500);
  }

  const conflicts: string[] = [];
  for (const appointment of appointmentsResult.data ?? []) {
    const rawTime = String(appointment.requested_time ?? "").slice(0, 5);
    if (!TIME_RE.test(rawTime)) continue;
    const otherStart = minutes(rawTime);
    const otherEnd = otherStart + (Number(appointment.duration_minutes) || 120);
    const overlap = selectedStartMinutes < otherEnd && selectedEndMinutes > otherStart;
    const gap = overlap ? 0 : Math.min(
      Math.abs(selectedStartMinutes - otherEnd),
      Math.abs(otherStart - selectedEndMinutes),
    );
    const clientName = String(appointment.client_name || "Клиент");
    if (overlap) {
      conflicts.push("Пересечение с записью «" + clientName + "» (" +
        rawTime + "–" + clock(otherEnd) + ")");
    } else if (gap < 30) {
      conflicts.push("Перерыв до/после записи «" + clientName + "» менее 30 минут");
    }
  }

  for (const event of eventsResult.data ?? []) {
    if (String(event.event_type || "") === "worktime") continue;
    if (!event.event_time) {
      conflicts.push("Весь день занято событием «" +
        String(event.name || event.event_type || "календаря") + "»");
      continue;
    }
    const rawTime = String(event.event_time).slice(0, 5);
    if (!TIME_RE.test(rawTime)) continue;
    const point = minutes(rawTime);
    if (point >= selectedStartMinutes - 30 && point <= selectedEndMinutes + 30) {
      conflicts.push("Рядом по времени событие «" +
        String(event.name || event.event_type || "календаря") + "» в " + rawTime);
    }
  }

  const slots = conflicts.length ? [] : [{ start: selectedStart as string, end: selectedEnd as string }];
  return json({
    ok: true,
    task: "analyze_and_check_availability",
    analysis: { ...analysis, availability_checked: true, booking_creation_ready: false },
    availability: {
      ok: true, task: "check_calendar_availability", studio_id: studioId, date, timezone,
      selected_start_time: selectedStart, selected_end_time: selectedEnd, checked: true,
      availability_checked: true, available: slots.length > 0, available_slots: slots,
      conflicts,
      returned_slots: slots.length, calendar_sources: ["tm_appointments", "tm_calendar_events"],
      booking_created: false, read_only: true,
    },
    provider: aiPayload.provider, model: aiPayload.model, booking_created: false, read_only: true,
  });
});
