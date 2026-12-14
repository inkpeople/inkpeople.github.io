import { generateText } from "npm:ai@7.1.5";

const jsonHeaders = {
  "content-type": "application/json; charset=utf-8",
};

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        ...jsonHeaders,
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  if (req.method === "GET") {
    return Response.json(
      {
        ok: true,
        service: "ai-sdk-prototype",
        sdk: "7.1.5",
        runtime: "supabase-edge-deno",
        mode: "isolated-no-production-writes",
      },
      { headers: jsonHeaders },
    );
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, {
      status: 405,
      headers: { ...jsonHeaders, allow: "GET, POST, OPTIONS" },
    });
  }

  let body: { prompt?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, {
      status: 400,
      headers: jsonHeaders,
    });
  }

  if (typeof body.prompt !== "string" || body.prompt.trim().length === 0) {
    return Response.json({ error: "prompt must be a non-empty string" }, {
      status: 400,
      headers: jsonHeaders,
    });
  }

  if (body.prompt.length > 2000) {
    return Response.json({ error: "prompt is too long (max 2000 characters)" }, {
      status: 400,
      headers: jsonHeaders,
    });
  }

  const apiKey = Deno.env.get("AI_GATEWAY_API_KEY");
  const model = Deno.env.get("AI_SDK_TEST_MODEL");

  if (!apiKey || !model) {
    return Response.json(
      {
        error: "Prototype is ready, but model execution is not configured.",
        requiredSecrets: ["AI_GATEWAY_API_KEY", "AI_SDK_TEST_MODEL"],
        productionChanged: false,
      },
      { status: 503, headers: jsonHeaders },
    );
  }

  try {
    const result = await generateText({
      model,
      prompt: body.prompt.trim(),
      maxOutputTokens: 96,
    });

    return Response.json({
      ok: true,
      text: result.text,
      usage: result.usage,
      model,
    }, { headers: jsonHeaders });
  } catch (error) {
    return Response.json({
      error: "AI SDK generation failed",
      detail: error instanceof Error ? error.message : "Unknown error",
    }, { status: 502, headers: jsonHeaders });
  }
}

if (import.meta.main) {
  Deno.serve(handler);
}
