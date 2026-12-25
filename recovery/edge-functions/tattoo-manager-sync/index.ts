// Bidirectional outbox replication between the primary and recovery Supabase projects.
// Protected by SYNC_WORKER_SECRET. Never expose this endpoint to the browser.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

type Project = { name: string; url: string; key: string };

async function requestJson(url: string, key: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers || {});
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${key}`);
  headers.set("Content-Type", "application/json");
  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 500)}`);
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

async function syncDirection(source: Project, target: Project) {
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  let cursorId = 0;
  const failures: Array<{ id: number; table: string; operation: string; error: string }> = [];

  // A bad event must never block all later events in the outbox.
  // Move the cursor forward within this run; failed events remain pending
  // and are retried on the next scheduled run.
  for (let page = 0; page < 5; page++) {
    const rows = await requestJson(
      `${source.url}/rest/v1/tm_sync_outbox?select=id,origin_id,table_name,operation,event_at,pk,row_data&delivered_at=is.null&order=id.asc&limit=100&id=gt.${cursorId}`,
      source.key,
    ) as Array<Record<string, unknown>>;
    if (!Array.isArray(rows) || rows.length === 0) break;

    for (const row of rows) {
      const rowId = Number(row.id);
      if (Number.isFinite(rowId)) cursorId = Math.max(cursorId, rowId);
      try {
        const result = await requestJson(
          `${target.url}/rest/v1/rpc/tm_apply_sync_event`,
          target.key,
          {
            method: "POST",
            body: JSON.stringify({
              p_origin_id: row.origin_id,
              p_table_name: row.table_name,
              p_operation: row.operation,
              p_event_at: row.event_at,
              p_pk: row.pk,
              p_row_data: row.row_data ?? null,
            }),
          },
        );
        if (result !== true && result !== false) {
          throw new Error(`Unexpected apply result: ${JSON.stringify(result).slice(0, 300)}`);
        }
        // Acknowledge each event immediately so a later bad event cannot
        // cause already-applied rows to be replayed forever.
        await requestJson(
          `${source.url}/rest/v1/tm_sync_outbox?id=eq.${encodeURIComponent(String(row.id))}`,
          source.key,
          {
            method: "PATCH",
            headers: { "Prefer": "return=minimal" },
            body: JSON.stringify({ delivered_at: new Date().toISOString() }),
          },
        );
        if (result === false) skipped++;
        else sent++;
      } catch (e) {
        failed++;
        const detail = String(e).slice(0, 500);
        failures.push({
          id: rowId,
          table: String(row.table_name || ""),
          operation: String(row.operation || ""),
          error: detail,
        });
        console.error("SYNC_EVENT_FAILED", JSON.stringify({
          direction: source.name + "_to_" + target.name,
          id: rowId,
          table: String(row.table_name || ""),
          operation: String(row.operation || ""),
          error: detail,
        }));
      }
    }
    if (rows.length < 100) break;
  }
  return { sent, skipped, failed, failures };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return response({ error: "POST required" }, 405);

  const secret = Deno.env.get("SYNC_WORKER_SECRET");
  if (!secret || req.headers.get("x-sync-secret") !== secret) {
    return response({ error: "Unauthorized" }, 401);
  }

  const backupUrl = Deno.env.get("SUPABASE_URL");
  const backupKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const primaryUrl = Deno.env.get("PRIMARY_SUPABASE_URL");
  const primaryKey = Deno.env.get("PRIMARY_SUPABASE_SERVICE_ROLE_KEY");
  if (!backupUrl || !backupKey || !primaryUrl || !primaryKey) {
    return response({
      error: "Missing sync configuration",
      required: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "PRIMARY_SUPABASE_URL", "PRIMARY_SUPABASE_SERVICE_ROLE_KEY", "SYNC_WORKER_SECRET"],
    }, 503);
  }

  const backup: Project = { name: "backup", url: backupUrl.replace(/\/$/, ""), key: backupKey };
  const primary: Project = { name: "primary", url: primaryUrl.replace(/\/$/, ""), key: primaryKey };

  try {
    // Each direction is independent: if one side is temporarily unavailable,
    // its undelivered outbox entries remain queued for the next run.
    const results: Record<string, unknown> = {};
    const errors: string[] = [];
    for (const [name, source, target] of [
      ["primary_to_backup", primary, backup],
      ["backup_to_primary", backup, primary],
    ] as Array<[string, Project, Project]>) {
      try { results[name] = await syncDirection(source, target); }
      catch (e) { errors.push(`${name}: ${String(e).slice(0, 400)}`); }
    }
    return response({ ok: errors.length === 0, results, errors, checked_at: new Date().toISOString() }, errors.length ? 207 : 200);
  } catch (e) {
    return response({ error: String(e).slice(0, 500) }, 500);
  }
});
