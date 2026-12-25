// Synthetic channel integration tests. No production credentials or network calls are used.
const originalFetch = globalThis.fetch;
const telegramMessages: Array<Record<string, unknown>> = [];
const forwardedEvents: Array<{ url: string; body: string }> = [];
const pendingEdgeTasks: Promise<unknown>[] = [];
const deniedNetwork: string[] = [];

Deno.env.set("TELEGRAM_BOT_TOKEN", "synthetic-telegram-token");
Deno.env.set("SUPABASE_URL", "https://supabase.synthetic.test");
Deno.env.set("SUPABASE_ANON_KEY", "synthetic-anon-key");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "synthetic-service-role-key");
Deno.env.set("FREELLMAPI_API_KEY", "synthetic-llm-key");
Deno.env.set("FREELLMAPI_MODEL", "synthetic-test-model");

Object.defineProperty(globalThis, "EdgeRuntime", {
  configurable: true,
  value: { waitUntil: (promise: Promise<unknown>) => pendingEdgeTasks.push(Promise.resolve(promise)) },
});

globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = input instanceof Request ? input.url : String(input);
  const method = init?.method || (input instanceof Request ? input.method : "GET");
  const body = typeof init?.body === "string" ? init.body : "";

  if (url.startsWith("https://supabase.synthetic.test/rest/v1/")) {
    const path = new URL(url).pathname + new URL(url).search;
    if (path.includes("tm_bot_settings?")) {
      return Response.json([{ setting_value: "synthetic-hook-secret" }]);
    }
    return Response.json([]);
  }

  if (url.startsWith("https://api.telegram.org/bot")) {
    if (url.endsWith("/sendMessage")) telegramMessages.push(JSON.parse(body));
    return Response.json({ ok: true, result: { message_id: 7001 } });
  }

  if (url.startsWith("https://freellmapi-production-2b76ae9a.up.railway.app/v1/chat/completions")) {
    const request = JSON.parse(body);
    const task = request.messages?.[0]?.content?.includes("классификатор обращений") ? "analyze_intent" : "chat";
    const content = task === "analyze_intent"
      ? JSON.stringify({
          intent: "booking_request",
          confidence: 0.97,
          needs_human: false,
          entities: {
            client_name: null,
            date: "27 декабря 2026",
            time: "18:00",
            placement: "правое предплечье",
            style: "графика",
            subject: "волк",
            budget: null
          },
          summary: "Клиент хочет записаться на татуировку волка в графике."
        })
      : "Давай уточним детали татуировки.";
    return Response.json({
      model: "synthetic-test-model",
      choices: [{ message: { content }, finish_reason: "stop" }],
      usage: { prompt_tokens: 40, completion_tokens: 25, total_tokens: 65 }
    });
  }

  if (url.startsWith("https://ndetzxmpkfqcbzftaxtv.supabase.co/functions/v1/")) {
    forwardedEvents.push({ url, body });
    return new Response("synthetic-upstream-ok", { status: 200 });
  }

  deniedNetwork.push(method + " " + url);
  throw new Error("Blocked non-synthetic network request: " + method + " " + url);
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error("ASSERTION_FAILED: " + message);
}

const { handleTelegramWebhook } = await import("../supabase/functions/tattoo-manager-bot/index.ts");
const { handler: telegramAiHandler } = await import("../supabase/functions/ai-sdk-prototype/index.ts");
const { handleVkCallback } = await import("../supabase/functions/vk-callback/index.ts");
const { handleVkAiRequest } = await import("../supabase/functions/tattoo-manager-vk-ai/index.ts");

Deno.test("synthetic VK and Telegram dialogue paths stay isolated", async () => {
  // Telegram Bot webhook: authenticated synthetic /start update returns the role-selection menu.
  const telegramUpdate = {
    update_id: 910001,
    message: {
      message_id: 1,
      from: { id: 990001, is_bot: false, first_name: "Synthetic", username: "test_client" },
      chat: { id: 990001, type: "private" },
      date: 1798200000,
      text: "/start"
    }
  };
  const botResponse = await handleTelegramWebhook(new Request(
    "https://local.synthetic.test/functions/v1/tattoo-manager-bot?hook=synthetic-hook-secret",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-bot-api-secret-token": "synthetic-hook-secret"
      },
      body: JSON.stringify(telegramUpdate)
    }
  ));
  const botPayload = await botResponse.json();
  assert(botResponse.status === 200 && botPayload.ok === true, "Telegram /start webhook should be accepted");
  const roleMenu = telegramMessages.find((message) => String(message.text || "").includes("Выберите свой профиль"));
  assert(!!roleMenu, "Telegram bot should send role-selection menu");
  const keyboard = (roleMenu?.reply_markup as { inline_keyboard?: Array<Array<{ callback_data?: string }>> })?.inline_keyboard || [];
  const roleActions = keyboard.flat().map((button) => button.callback_data);
  assert(roleActions.includes("role_master") && roleActions.includes("role_client") && roleActions.includes("role_student"), "Telegram menu should expose the three existing roles");

  // Telegram AI booking analyzer: synthetic conversation history is parsed, but no calendar or booking is written.
  const telegramAiResponse = await telegramAiHandler(new Request("https://local.synthetic.test/functions/v1/ai-sdk-prototype", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      task: "analyze_intent",
      messages: [
        { role: "assistant", content: "Какую татуировку хочешь и на каком участке?" },
        { role: "user", content: "Хочу графического волка на правом предплечье, примерно 15 см. Хочу записаться 27 декабря 2026 в 18:00." }
      ]
    })
  }));
  const aiPayload = await telegramAiResponse.json();
  assert(telegramAiResponse.status === 200 && aiPayload.ok === true, "Telegram AI analyzer should accept synthetic dialogue");
  assert(aiPayload.result.intent === "booking_request", "intent should be classified as booking request");
  assert(aiPayload.result.entities.subject === "волк", "tattoo subject should be preserved");
  assert(aiPayload.result.entities.placement === "правое предплечье", "tattoo placement should be preserved");
  assert(aiPayload.result.entities.style === "графика", "tattoo style should be preserved");
  assert(aiPayload.result.date_iso === "2026-12-27" && aiPayload.result.entities.time === "18:00", "requested date and time should be normalized");
  assert(aiPayload.result.availability_check_ready === true, "complete request should be marked ready for a calendar availability check");
  assert(aiPayload.result.availability_checked === false && aiPayload.result.booking_creation_ready === false, "analysis must not claim availability or create a booking");

  // VK Callback API: a synthetic message_new event is forwarded unchanged to the notification handler.
  const vkEvent = {
    type: "message_new",
    group_id: 165526060,
    event_id: "synthetic-vk-event-001",
    object: { message: { id: 501, peer_id: 2000000001, from_id: 900001, text: "Хочу тату волка" } }
  };
  const vkCallbackResponse = await handleVkCallback(new Request("https://local.synthetic.test/functions/v1/vk-callback", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(vkEvent)
  }));
  await Promise.all(pendingEdgeTasks.splice(0));
  assert(vkCallbackResponse.status === 200, "VK callback should acknowledge synthetic message");
  assert(forwardedEvents.length === 1, "VK callback should forward one synthetic event");
  assert(forwardedEvents[0].url.endsWith("/tattoo-manager-notifications"), "VK message should route to notifications handler");
  assert(JSON.parse(forwardedEvents[0].body).event_id === "synthetic-vk-event-001", "VK event payload should be forwarded unchanged");

  // VK AI entrypoint guards: reject missing service auth and malformed synthetic input before DB access.
  const unauthorizedVk = await handleVkAiRequest(new Request("https://local.synthetic.test/functions/v1/tattoo-manager-vk-ai", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "Хочу тату волка" })
  }));
  assert(unauthorizedVk.status === 401, "VK AI entrypoint must reject missing service authorization");

  const invalidVk = await handleVkAiRequest(new Request("https://local.synthetic.test/functions/v1/tattoo-manager-vk-ai", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer synthetic-service-role-key"
    },
    body: JSON.stringify({
      studio_id: "not-a-studio-uuid",
      community_id: "",
      peer_id: 0,
      vk_user_id: 0,
      message_id: 0,
      message: ""
    })
  }));
  const invalidVkPayload = await invalidVk.json();
  assert(invalidVk.status === 400 && invalidVkPayload.error === "INVALID_INPUT", "VK AI entrypoint must reject malformed synthetic event before database access");

  assert(deniedNetwork.length === 0, "all outbound calls must be intercepted; no real service may be contacted");
  globalThis.fetch = originalFetch;
});
