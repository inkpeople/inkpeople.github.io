import { handler } from "./index.ts";

Deno.test("GET returns prototype health without calling a model", async () => {
  const response = await handler(new Request("http://localhost/"));
  const body = await response.json();

  if (response.status !== 200) throw new Error("Expected HTTP 200");
  if (body.service !== "ai-sdk-prototype") throw new Error("Unexpected service name");
  if (body.sdk !== "7.1.5") throw new Error("Unexpected SDK version");
});

Deno.test("POST rejects an empty prompt", async () => {
  const response = await handler(new Request("http://localhost/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt: "   " }),
  }));

  if (response.status !== 400) throw new Error("Expected HTTP 400");
});
