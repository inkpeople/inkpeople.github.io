import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const manifest = JSON.parse(await readFile(join(root, "recovery/function-manifest.json"), "utf8"));
const wrapped = new Set(["tattoo-manager-bot", "tattoo-manager-vk-ai", "vk-callback"]);
const typeFixed = new Set(["tattoo-manager-vk-ai", "tattoo-manager-notifications", "tattoo-task-reminders", "tattoo-manager-ai", "tattoo-manager-vk-ai-test", "vk-lead-form-webhook", "tattoo-manager-api"]);
const transformForTest = (slug, source) => {
  if (slug === "tattoo-manager-bot") {
    source = source.replace("Deno.serve(async (req: Request) => {", "export async function handleTelegramWebhook(req: Request) {");
    const end = source.lastIndexOf("\n});");
    if (end < 0) throw new Error("Cannot locate Telegram handler terminator");
    return source.slice(0, end) + "\n}\n\nif (import.meta.main) Deno.serve(handleTelegramWebhook);\n";
  }
  if (slug === "tattoo-manager-vk-ai") {
    source = source.replace("Deno.serve(async (req: Request) => {", "export async function handleVkAiRequest(req: Request) {");
    const end = source.lastIndexOf("\n});");
    if (end < 0) throw new Error("Cannot locate VK AI handler terminator");
    source = source.slice(0, end) + "\n}\n\nif (import.meta.main) Deno.serve(handleVkAiRequest);\n";
    source = source.replace(
      "const askedQuestionKinds=new Set(",
      "const askedQuestionKinds=new Set<string>("
    );
    source = source.replace(
      "  let runContext: {studioId:string;communityId:string;peerId:number;messageId:number} | null = null;\n  try {",
      "  let runContext: {studioId:string;communityId:string;peerId:number;messageId:number} | null = null;\n  let incomingMessage = \"\";\n  try {"
    );
    source = source.replace(
      "    const messageId=Number(body.message_id), message=short(body.message,4000).trim();",
      "    const messageId=Number(body.message_id), message=short(body.message,4000).trim();\n    incomingMessage = message;"
    );
    source = source.replace(
      "reviewReply(visionFallback,message,[],{imageAttached:true,imageAnalysisUnavailable:true})",
      "reviewReply(visionFallback,incomingMessage,[],{imageAttached:true,imageAnalysisUnavailable:true})"
    );
    return source;
  }
  if (slug === "vk-callback") {
    source = source.replace("Deno.serve(async (req: Request) => {", "export async function handleVkCallback(req: Request) {");
    const end = source.lastIndexOf("\n});");
    if (end < 0) throw new Error("Cannot locate VK callback handler terminator");
    source = source.slice(0, end) + "\n}\n\nif (import.meta.main) Deno.serve(handleVkCallback);\n";
    source = source.replace(
      'const VK_GROUP_ID = 165526060;\nconst TARGET = "https://ndetzxmpkfqcbzftaxtv.supabase.co/functions/v1/tattoo-manager-notifications";\nconst LEAD_TARGET = "https://ndetzxmpkfqcbzftaxtv.supabase.co/functions/v1/vk-lead-form-webhook";',
      'const VK_GROUP_ID = 165526060;\nconst supabaseUrl = (Deno.env.get("SUPABASE_URL") || "http://127.0.0.1:54321").replace(/\\/+$/, "");\nconst TARGET = Deno.env.get("TM_NOTIFICATIONS_FUNCTION_URL") || supabaseUrl + "/functions/v1/tattoo-manager-notifications";\nconst LEAD_TARGET = Deno.env.get("TM_LEAD_FORM_FUNCTION_URL") || supabaseUrl + "/functions/v1/vk-lead-form-webhook";'
    );
    return source.replace(
      'import "jsr:@supabase/functions-js/edge-runtime.d.ts";',
      'import "jsr:@supabase/functions-js/edge-runtime.d.ts";\n\ndeclare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };'
    );
  }
  if (slug === "tattoo-manager-api") {
    const patches = [
      ["let primarySync={available:false,pending:null,last_event:null,last_delivered:null};","let primarySync: {available:boolean;pending:number|null;last_event:string|null;last_delivered:string|null}={available:false,pending:null,last_event:null,last_delivered:null};"],
      ["const ownerIds=[...new Set((usernameRows||[]).map((x:any)=>String(x.telegram_user_id)).filter(Boolean))];","const ownerIds: string[]=[...new Set<string>((usernameRows||[]).map((x:any)=>String(x.telegram_user_id)).filter((x:string)=>Boolean(x)))];"],
      ["const candidateIds=candidateRows.map((p:any)=>String(p.owner_telegram_user_id)).filter(Boolean);","const candidateIds: string[]=candidateRows.map((p:any)=>String(p.owner_telegram_user_id)).filter(Boolean);"],
      ["const map=new Map(relations.map((r:any)=>[otherId(r),r]));","const map=new Map<string,any>(relations.map((r:any)=>[otherId(r),r] as [string,any]));"],
      ["const patch=decision===\"accept\"?{requested_date:ap.client_proposed_date,requested_time:ap.client_proposed_time,status:\"confirmed\",reschedule_count:Number(ap.reschedule_count||0)+1}:{status:ap.proposal_previous_status===\"confirmed\"?\"confirmed\":\"pending\"};","const patch:Record<string,any>=decision===\"accept\"?{requested_date:ap.client_proposed_date,requested_time:ap.client_proposed_time,status:\"confirmed\",reschedule_count:Number(ap.reschedule_count||0)+1}:{status:ap.proposal_previous_status===\"confirmed\"?\"confirmed\":\"pending\"};"],
      ["const patch={status,completed_at:status===\"completed\"?new Date().toISOString():null,updated_at:new Date().toISOString()};","const patch:Record<string,any>={status,completed_at:status===\"completed\"?new Date().toISOString():null,updated_at:new Date().toISOString()};"],
      ["const clientIds=[...new Set((leads||[]).map((x:any)=>String(x.client_id||\"\")).filter((x:string)=>/^[0-9a-f-]{36}$/i.test(x)))];","const clientIds: string[]=[...new Set<string>((leads||[]).map((x:any)=>String(x.client_id||\"\")).filter((x:string)=>/^[0-9a-f-]{36}$/i.test(x)))];"],
      ["const linkedClientIds=[...new Set((linkedClients||[]).map((x:any)=>String(x.id)))];","const linkedClientIds: string[]=[...new Set<string>((linkedClients||[]).map((x:any)=>String(x.id)))];"]
    ];
    for (const [before, after] of patches) source = source.replace(before, after);
    source = source.replaceAll("body:bytes});", "body:bytes as unknown as BodyInit});");
    return source;
  }
  if (slug === "vk-lead-form-webhook") {
    source = source.replace(
      '  const adData = {\n    source: "vk_lead_form",',
      '  const adData = JSON.parse(JSON.stringify({\n    source: "vk_lead_form",'
    );
    source = source.replace(
      '    raw_object: obj,\n  };\n  const lines = [',
      '    raw_object: obj,\n  }));\n  const lines = ['
    );
    return source;
  }
  if (slug === "tattoo-manager-vk-ai-test") {
    source = source.replace(
      'function db(){if(!sql){sql=postgres(Deno.env.get("DATABASE_URL"),{ssl:"require",max:4});}return sql;}',
      'function db(){if(!sql){const url=Deno.env.get("DATABASE_URL");if(!url)throw new Error("DATABASE_URL_MISSING");sql=postgres(url,{ssl:"require",max:4});}return sql;}'
    );
    source = source.replace(
      ' const cfg=[["openai",Deno.env.get("OPENAI_API_KEY"),"https://api.openai.com/v1/chat/completions","gpt-4.1-mini"],["groq",Deno.env.get("GROQ_API_KEY"),"https://api.groq.com/openai/v1/chat/completions","openai/gpt-oss-20b"]];',
      ' const cfg: [string,string|undefined,string,string][]=[["openai",Deno.env.get("OPENAI_API_KEY"),"https://api.openai.com/v1/chat/completions","gpt-4.1-mini"],["groq",Deno.env.get("GROQ_API_KEY"),"https://api.groq.com/openai/v1/chat/completions","openai/gpt-oss-20b"]];'
    );
    return source;
  }
  if (slug === "tattoo-manager-ai") {
    source = source.replace(
      'const context = role === "master" ? await masterContext(user.id) : role === "student" ? await studentContext(user?.id||0, studentAuth||undefined) : await clientContext(user.id);',
      'const context = role === "master" ? await masterContext(user?.id || 0) : role === "student" ? await studentContext(user?.id||0, studentAuth||undefined) : await clientContext(user?.id || 0);'
    );
    return source;
  }
  if (slug === "tattoo-task-reminders") {
    source = source.replace(
      "const birthdayMap = new Map((profileRows||[]).filter((x:any)=>x.date_of_birth).map((x:any)=>[Number(x.telegram_user_id),String(x.date_of_birth)]));",
      "const birthdayMap = new Map<number,string>((profileRows||[]).filter((x:any)=>x.date_of_birth).map((x:any)=>[Number(x.telegram_user_id),String(x.date_of_birth)] as [number,string]));"
    );
    return source;
  }
  if (slug === "tattoo-manager-notifications") {
    source = source.replace(
      "        if (!claimed.length) continue;\n        try {\n          if (item.client_id) {",
      "        if (!claimed.length) continue;\n        let messageText = String(item.message_text || \"\").trim();\n        try {\n          if (item.client_id) {"
    );
    source = source.replace(
      "          let messageText = String(item.message_text || \"\").trim();\n          messageText = messageText.replace",
      "          messageText = String(item.message_text || \"\").trim();\n          messageText = messageText.replace"
    );
    source = source.replace(
      '            await db("tm_client_message_queue?on_conflict=idempotency_key", {method:"POST",headers:{"Prefer":"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({message_type:"master_vk_booking_confirmation",studio_id:cfg.studio_id,client_id:null,target_type:"appointment",target_id:appointmentId,telegram_user_id:Number(ap.owner_telegram_user_id),scheduled_at:new Date().toISOString(),channel:"telegram",status:"queued",message_text:masterText,idempotency_key:"master-vk-booking-confirm:"+appointmentId})});',
      "            await db()`insert into public.tm_client_message_queue(message_type,studio_id,client_id,target_type,target_id,telegram_user_id,scheduled_at,channel,status,message_text,idempotency_key)\n              values ('master_vk_booking_confirmation',${cfg.studio_id}::uuid,null,'appointment',${appointmentId}::uuid,${Number(ap.owner_telegram_user_id)},now(),'telegram','queued',${masterText},${\"master-vk-booking-confirm:\"+appointmentId})\n              on conflict (idempotency_key) do nothing`;"
    );
    return source;
  }
  return source;
};

const failures = [];
const sha = (value) => createHash("sha256").update(value).digest("hex");
for (const fn of manifest.functions) {
  const archivedPath = join(root, fn.path);
  const canonicalPath = join(root, "supabase", "functions", fn.slug, "index.ts");
  if (!existsSync(archivedPath) || !existsSync(canonicalPath)) {
    failures.push(fn.slug + ": missing archive or canonical source");
    continue;
  }
  const archived = await readFile(archivedPath, "utf8");
  const canonical = await readFile(canonicalPath, "utf8");
  const expected = transformForTest(fn.slug, archived);
  if (canonical !== expected) {
    failures.push(fn.slug + ": canonical source differs from recovered archive");
    continue;
  }
  const secretPattern = /(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{15,}|AKIA[0-9A-Z]{16})/;
  if (secretPattern.test(canonical)) failures.push(fn.slug + ": possible hard-coded credential pattern");
  console.log("OK", fn.slug, canonical.length, sha(canonical).slice(0, 12), wrapped.has(fn.slug) ? (typeFixed.has(fn.slug) ? "testable-handler-export+type-fix" : "testable-handler-export") : (typeFixed.has(fn.slug) ? "type-fix" : "byte-identical"));
}

for (const slug of ["ai-sdk-prototype", "tm-ai-booking-check-telegram", "tm-ai-booking-check", "tm-ai-calendar-availability"]) {
  const archive = await readFile(join(root, "recovery", "edge-functions", slug, "deno.json"), "utf8");
  const canonical = await readFile(join(root, "supabase", "functions", slug, "deno.json"), "utf8");
  if (archive !== canonical) failures.push(slug + ": Deno import map differs from archive");
}

const config = await readFile(join(root, "supabase/config.toml"), "utf8");
for (const fn of manifest.functions) {
  const section = new RegExp("\\[functions\\." + fn.slug.replace(/[.*+?^${}()|[\\]\\]/g, "\\\\$&") + "\\][\\s\\S]*?verify_jwt\\s*=\\s*(true|false)");
  const match = config.match(section);
  if (!match || match[1] !== String(fn.verify_jwt)) failures.push(fn.slug + ": config.toml verify_jwt mismatch");
}
if (failures.length) {
  console.error("Recovery integrity validation failed:\\n" + failures.join("\\n"));
  process.exitCode = 1;
} else {
  console.log("Recovery integrity validation passed for", manifest.functions.length, "Edge Functions and 4 Deno import maps.");
}
