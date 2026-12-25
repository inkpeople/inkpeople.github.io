import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";

const GROUP_ID = 165526060;
const STUDIO_ID = "1c0a88f4-cae4-4bb7-9e3a-cefada2b8e46";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

let client: ReturnType<typeof postgres> | null = null;
function db() {
  if (!client) {
    const url = Deno.env.get("DATABASE_URL");
    if (!url) throw new Error("DATABASE_URL_MISSING");
    client = postgres(url, { ssl: "require", max: 2, idle_timeout: 10, connect_timeout: 10 });
  }
  return client;
}
function clean(v: unknown, max = 1000): string {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}
function answersObject(value: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (Array.isArray(value)) {
    for (const item of value) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const key = clean(row.key || row.question || "Ответ", 180);
      const answer = Array.isArray(row.answer) ? row.answer.map(x => clean(x, 500)).join(", ") : clean(row.answer, 1000);
      if (answer) out[key] = answer;
    }
  } else if (value && typeof value === "object") {
    Object.assign(out, value as Record<string, unknown>);
  }
  return out;
}
function firstValue(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = clean(obj[key], 500);
    if (value) return value;
  }
  return "";
}
async function sha256Hex(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...digest].map(x => x.toString(16).padStart(2, "0")).join("");
}
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  let event: Record<string, unknown>;
  try { event = await req.json(); } catch { return json({ error: "INVALID_JSON" }, 400); }

  if (String(event.group_id ?? "") !== String(GROUP_ID)) return json({ error: "WRONG_GROUP" }, 403);
  if (String(event.type || "") !== "lead_forms_new") return json({ ok: true, ignored: true });

  // VK Callback API secret is supplied at the event root. Verify it against
  // the SHA-256 hash stored for this exact studio/community before any CRM write.
  let callbackConfig: { secret_sha256: string }[];
  try {
    callbackConfig = await db()`select secret_sha256
      from private.tm_vk_callback_config
      where community_id = ${String(GROUP_ID)}
        and studio_id = ${STUDIO_ID}::uuid
        and enabled = true
      limit 1`;
  } catch (error) {
    console.error("VK_LEAD_FORM_CONFIG_LOOKUP_FAILED", error instanceof Error ? error.message : String(error));
    return json({ error: "CALLBACK_CONFIG_UNAVAILABLE" }, 503);
  }
  if (!callbackConfig.length) {
    console.warn("VK_LEAD_FORM_REJECTED", JSON.stringify({ reason: "CALLBACK_NOT_CONFIGURED", group_id: GROUP_ID }));
    return json({ error: "VK_CALLBACK_NOT_CONFIGURED" }, 403);
  }
  const expectedHash = clean(callbackConfig[0].secret_sha256, 64).toLowerCase();
  const incomingSecret = String(event.secret ?? "").trim();
  if (!/^[a-f0-9]{64}$/.test(expectedHash) || !incomingSecret) {
    console.warn("VK_LEAD_FORM_REJECTED", JSON.stringify({ reason: "CALLBACK_SECRET_MISSING_OR_INVALID", group_id: GROUP_ID }));
    return json({ error: "VK_CALLBACK_SECRET_INVALID" }, 403);
  }
  const incomingHash = await sha256Hex(incomingSecret);
  if (!constantTimeEqual(incomingHash, expectedHash)) {
    console.warn("VK_LEAD_FORM_REJECTED", JSON.stringify({ reason: "CALLBACK_SECRET_MISMATCH", group_id: GROUP_ID }));
    return json({ error: "VK_CALLBACK_SECRET_INVALID" }, 403);
  }

  const obj = (event.object && typeof event.object === "object" ? event.object : {}) as Record<string, unknown>;
  const leadId = clean(obj.lead_id || obj.id, 100);
  if (!leadId) return json({ error: "LEAD_ID_MISSING" }, 400);

  const answers = answersObject(obj.answers);
  const contact = (obj.contact_info && typeof obj.contact_info === "object" ? obj.contact_info : {}) as Record<string, unknown>;
  const name = clean(firstValue(contact, ["name", "full_name", "first_name"]) || firstValue(answers, ["Имя", "Ваше имя", "first_name", "name"]), 200) || "Заявка из VK";
  const phone = clean(firstValue(contact, ["phone", "phone_number"]) || firstValue(answers, ["Телефон", "Номер телефона", "phone", "phone_number"]), 80);
  const formId = clean(obj.form_id, 100);
  const formName = clean(obj.form_name || obj.title, 200);
  const externalUserId = clean(obj.lead_form_user_id || obj.user_id, 100);
  const submittedAt = clean(obj.created_at, 100);
  const adData = JSON.parse(JSON.stringify({
    source: "vk_lead_form",
    lead_id: leadId,
    form_id: formId,
    form_name: formName,
    banner_id: clean(obj.banner_id, 100),
    ad_plan_id: clean(obj.ad_plan_id, 100),
    ad_group_id: clean(obj.ad_group_id, 100),
    vk_user_id: externalUserId,
    phone,
    answers,
    raw_object: obj,
  }));
  const lines = [
    "Новая заявка из VK Рекламы",
    "Форма: " + (formName || formId || "не указана"),
    "Имя: " + name,
    phone ? "Телефон: " + phone : "",
    ...Object.entries(answers).map(([k, v]) => clean(k, 180) + ": " + clean(v, 500)),
  ].filter(Boolean);
  const message = lines.join("\n").slice(0, 8000);
  const threadId = "vk-lead-form:" + leadId;
  const messageId = "vk-lead-form-message:" + leadId;

  try {
    const sql = db();
    const leadRows = await sql`
      insert into public.tm_ai_leads
        (studio_id, source_channel, external_thread_id, external_user_id, contact_name,
         lead_status, ai_mode, master_takeover, last_message, ai_summary, last_inbound_at, created_at, updated_at)
      values
        (${STUDIO_ID}::uuid, 'vk', ${threadId}, ${externalUserId || null}, ${name},
         'new', 'suggest', false, ${message}, ${"Заявка из VK Реклама · " + (formName || formId || leadId)}, 
         ${submittedAt ? new Date(submittedAt).toISOString() : new Date().toISOString()}, now(), now())
      on conflict (studio_id, source_channel, external_thread_id)
      do update set
        external_user_id = coalesce(nullif(excluded.external_user_id, ''), tm_ai_leads.external_user_id),
        contact_name = coalesce(nullif(excluded.contact_name, ''), tm_ai_leads.contact_name),
        last_message = excluded.last_message,
        updated_at = now()
      returning id
    `;
    const leadUuid = leadRows[0].id;
    await sql`
      insert into public.tm_ai_lead_messages
        (studio_id, lead_id, source_channel, external_message_id, direction, message_text, sent_at, metadata)
      values
        (${STUDIO_ID}::uuid, ${leadUuid}::uuid, 'vk', ${messageId}, 'inbound', ${message},
         ${submittedAt ? new Date(submittedAt).toISOString() : new Date().toISOString()}, ${sql.json(adData)})
      on conflict (studio_id, source_channel, external_message_id)
      do update set message_text = excluded.message_text, metadata = excluded.metadata
    `;
    console.log("VK_LEAD_FORM_SAVED", JSON.stringify({ leadId, formId, leadUuid }));
    return json({ ok: true, lead_id: leadUuid, external_lead_id: leadId });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error("VK_LEAD_FORM_SAVE_FAILED", reason);
    return json({ error: "LEAD_SAVE_FAILED" }, 500);
  }
});