import "jsr:@supabase/functions-js/edge-runtime.d.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const VK_GROUP_ID = 165526060;
const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "http://127.0.0.1:54321").replace(/\/+$/, "");
const TARGET = Deno.env.get("TM_NOTIFICATIONS_FUNCTION_URL") || supabaseUrl + "/functions/v1/tattoo-manager-notifications";
const LEAD_TARGET = Deno.env.get("TM_LEAD_FORM_FUNCTION_URL") || supabaseUrl + "/functions/v1/vk-lead-form-webhook";

export async function handleVkCallback(req: Request) {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  let raw: string;
  let event: Record<string, unknown>;
  try {
    raw = await req.text();
    event = JSON.parse(raw);
  } catch {
    console.warn("VK_CALLBACK_BAD_JSON");
    return new Response("Bad Request", { status: 400 });
  }

  if (Number(event.group_id) !== VK_GROUP_ID) {
    console.warn("VK_CALLBACK_WRONG_GROUP", JSON.stringify({ group_id: String(event.group_id ?? "") }));
    return new Response("Invalid group", { status: 403 });
  }

  const eventType = String(event.type ?? "unknown");
  const destination = eventType === "lead_forms_new" ? LEAD_TARGET : TARGET;
  const forward = async () => {
    try {
      const upstream = await fetch(destination, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: raw,
        signal: AbortSignal.timeout(45000),
      });
      const body = await upstream.text();
      console.log("VK_CALLBACK_FORWARDED", JSON.stringify({
        type: eventType,
        destination: eventType === "lead_forms_new" ? "lead_form" : "notifications",
        upstream_status: upstream.status,
        response_length: body.length,
      }));
      if (eventType === "confirmation") return body;
      if (!upstream.ok) throw new Error("UPSTREAM_HTTP_" + upstream.status + ":" + body.slice(0,160));
      return body;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.error("VK_CALLBACK_FORWARD_FAILED", JSON.stringify({ type: eventType, reason }));
      throw error;
    }
  };

  if (eventType !== "confirmation") {
    EdgeRuntime.waitUntil(forward().catch(() => undefined));
    return new Response("ok", {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  try {
    const body = await forward();
    return new Response(body, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return new Response("Temporary callback processing failure", {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "5" },
    });
  }
}

if (import.meta.main) Deno.serve(handleVkCallback);
