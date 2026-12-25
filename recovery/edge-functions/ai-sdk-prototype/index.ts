import { generateText } from "npm:ai@7.1.5";
import { createGroq } from "npm:@ai-sdk/groq@4.0.95";

const jsonHeaders = { "content-type": "application/json; charset=utf-8" };
const MODEL = "openai/gpt-oss-20b";
const MAX_MESSAGES = 12;
const MAX_TOTAL_CHARS = 8000;
const CHAT_SYSTEM = "Ты — тестовый помощник Tattoo Manager. Учитывай всю переданную историю сообщений. Не выдумывай факты о клиенте: используй только сведения из истории. Если данных нет, прямо скажи об этом.";
const INTENT_SYSTEM = `Ты — классификатор обращений клиентов тату-мастера.
Определи главное намерение по последнему сообщению клиента с учетом всей истории.
Верни только JSON без Markdown, со строго такими ключами:
{"intent":"booking_request|reschedule_request|cancellation_request|price_question|consultation_request|tattoo_idea|aftercare_question|complaint|other","confidence":0.0,"needs_human":false,"entities":{"client_name":null,"date":null,"time":null,"placement":null,"style":null,"subject":null,"budget":null},"summary":"кратко"}
Правила:
- Не выдумывай сведения. Неизвестные значения — null.
- Распознавай стиль и разговорные формулировки: "в графике", "графическая", "графика" => "графика"; "реализм", "реалистичная" => "реализм"; "акварель", "акварельная" => "акварель"; "олдскул", "традишнл" => "олдскул"; "неотрадишнл" => "неотрадишнл"; "лайнворк", "тонкие линии" => "лайнворк"; "леттеринг", "надпись" => "леттеринг". Не подменяй стиль темой рисунка.
- Даты и время извлекай буквально, не выдумывай год и свободные слоты.
- budget — сумма и валюта, если валюта указана или однозначно следует из контекста; иначе сумма как текст.
- needs_human=true для жалобы, конфликта, медицинского осложнения, нестандартной отмены/переноса или явного запроса решения мастера.
- Не классифицируй общий интерес к идее как запись.
- Не включай в summary предположения о наличии свободного времени.
- Не добавляй ключи, которых нет в схеме.`;

type ChatMessage = { role: "user" | "assistant"; content: string };
const allowedIntents = new Set(["booking_request","reschedule_request","cancellation_request","price_question","consultation_request","tattoo_idea","aftercare_question","complaint","other"]);
const entityKeys = ["client_name","date","time","placement","style","subject","budget"] as const;
const monthMap: Record<string, string> = { "января":"01","февраля":"02","марта":"03","апреля":"04","мая":"05","июня":"06","июля":"07","августа":"08","сентября":"09","октября":"10","ноября":"11","декабря":"12" };

function parseMessages(body: { prompt?: unknown; messages?: unknown }): { messages: ChatMessage[]; contextMode: string } | { error: string } {
  if (Array.isArray(body.messages)) {
    if (body.messages.length === 0 || body.messages.length > MAX_MESSAGES) return { error: `messages must contain 1–${MAX_MESSAGES} items` };
    let totalChars = 0;
    const parsed: ChatMessage[] = [];
    for (const item of body.messages) {
      if (!item || (item.role !== "user" && item.role !== "assistant") || typeof item.content !== "string" || !item.content.trim()) return { error: "Each message must have role user|assistant and non-empty string content" };
      if (item.content.length > 3000) return { error: "Each message content must be at most 3000 characters" };
      totalChars += item.content.length;
      parsed.push({ role: item.role, content: item.content.trim() });
    }
    if (totalChars > MAX_TOTAL_CHARS) return { error: `Total message content exceeds ${MAX_TOTAL_CHARS} characters` };
    if (!parsed.some((item) => item.role === "user") || parsed[parsed.length - 1].role !== "user") return { error: "messages must include a user message and end with a user message" };
    return { messages: parsed, contextMode: "explicit-history" };
  }
  if (typeof body.prompt === "string" && body.prompt.trim()) {
    if (body.prompt.length > 2000) return { error: "prompt is too long (max 2000 characters)" };
    return { messages: [{ role: "user", content: body.prompt.trim() }], contextMode: "single-prompt" };
  }
  return { error: "Provide a non-empty prompt or a messages array" };
}

function extractJson(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(cleaned); } catch { /* bounded extraction below */ }
  const start = cleaned.indexOf("{"), end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
  throw new Error("Model returned invalid JSON");
}

function localToday(): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Novosibirsk", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}


function datePartsFromSource(source: string): { raw: string; year: number | null; month: number; day: number } | null {
  const t=source.toLowerCase();
  let m=t.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if(m) return {raw:m[0],year:Number(m[1]),month:Number(m[2]),day:Number(m[3])};
  m=t.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](20\d{2}))?\b/);
  if(m) return {raw:m[0],year:m[3]?Number(m[3]):null,month:Number(m[2]),day:Number(m[1])};
  m=t.match(/(?:^|[^0-9])(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)(?:\s+(20\d{2}))?(?=$|[^а-яё])/);
  if(!m) return null;
  return {raw:m[0],year:m[3]?Number(m[3]):null,month:Number(monthMap[m[2]]),day:Number(m[1])};
}
function resolveDate(source:string, modelDate:string|null) {
  const p=datePartsFromSource(source) ?? (modelDate?datePartsFromSource(modelDate):null);
  if(!p) return {raw:modelDate,iso:null as string|null,status:"unknown" as const,explicitYear:false};
  const today=localToday(); let year=p.year ?? today.year;
  const dt=new Date(Date.UTC(year,p.month-1,p.day));
  if(!Number.isInteger(p.month)||p.month<1||p.month>12||!Number.isInteger(p.day)||dt.getUTCMonth()!==p.month-1||dt.getUTCDate()!==p.day)
    return {raw:p.raw,iso:null,status:"invalid" as const,explicitYear:p.year!==null};
  if(p.year===null && (p.month<today.month||(p.month===today.month&&p.day<today.day))) year++;
  const iso=String(year).padStart(4,"0")+"-"+String(p.month).padStart(2,"0")+"-"+String(p.day).padStart(2,"0");
  const todayIso=String(today.year)+"-"+String(today.month).padStart(2,"0")+"-"+String(today.day).padStart(2,"0");
  return {raw:p.raw,iso,status:iso<todayIso?"past" as const:"valid" as const,explicitYear:p.year!==null};
}
function extractTime(source:string, modelTime:string|null) {
  const t=source.toLowerCase().replace(/ё/g,"е");
  const clock="(?:[01]?\\d|2[0-3])(?::[0-5]\\d)?";
  let m=t.match(new RegExp("(?:с|между)\\s*("+clock+")\\s*(?:до|и|—|-)\\s*("+clock+")"));
  const fmt=(v:string)=>v.includes(":")?v.padStart(5,"0"):v.padStart(2,"0")+":00";
  if(m) return {time:fmt(m[1]),phrase:m[0],operator:"between" as const,endTime:fmt(m[2])};
  m=t.match(new RegExp("(после|позже|с|от)\\s*("+clock+")"));
  if(m) return {time:fmt(m[2]),phrase:m[0],operator:"after" as const,endTime:null};
  m=t.match(new RegExp("(до|раньше)\\s*("+clock+")"));
  if(m) return {time:fmt(m[2]),phrase:m[0],operator:"before" as const,endTime:null};
  m=t.match(new RegExp("(?:в|к|на)\\s*("+clock+")(?!\\d)")) ?? t.match(new RegExp("\\b("+clock+")(?!\\d)"));
  if(m) return {time:fmt(m[1]),phrase:m[0].trim(),operator:"exact" as const,endTime:null};
  return {time:modelTime,phrase:modelTime,operator:"unspecified" as const,endTime:null};
}
function normalizePlacement(source:string, modelPlacement:string|null):string|null {
  const t=(source+" "+(modelPlacement??"")).toLowerCase().replace(/ё/g,"е");
  const patterns:[RegExp,string][]=[
    [/лев(?:ое|ом|ую|ой|ая|ей)?\s+предплеч[ьеяи]/,"левое предплечье"],
    [/прав(?:ое|ом|ую|ой|ая|ей)?\s+предплеч[ьеяи]/,"правое предплечье"],
    [/\bпредплеч[ьеяи]\b/,"предплечье"],
    [/лев(?:ое|ом|ую|ой|ая|ей)?\s+плеч[оаеи]/,"левое плечо"],
    [/прав(?:ое|ом|ую|ой|ая|ей)?\s+плеч[оаеи]/,"правое плечо"],
    [/\bплеч[оаеи]\b/,"плечо"],
    [/лев(?:ую|ой|ом|ая)?\s+голен[ьи]/,"левая голень"],
    [/прав(?:ую|ой|ом|ая)?\s+голен[ьи]/,"правая голень"],
    [/лев(?:ое|ом|ую|ой)?\s+бедр[оаеи]/,"левое бедро"],
    [/прав(?:ое|ом|ую|ой)?\s+бедр[оаеи]/,"правое бедро"],
    [/запясть[еяе]/,"запястье"],[/кист[ьиу]/,"кисть"],[/ше[яеи]/,"шея"],
    [/спин[аеуы]/,"спина"],[/груд[ьиу]/,"грудь"],[/икр[аеуы]/,"икра"]
  ];
  for(const [re,canonical] of patterns){if(re.test(t))return canonical;}
  return modelPlacement;
}

function enrichIntent(value:unknown,sourceText:string) {
  if(!value||typeof value!=="object")throw new Error("Structured result is not an object");
  const v=value as Record<string,unknown>;
  if(typeof v.intent!=="string"||!allowedIntents.has(v.intent))throw new Error("Unknown intent");
  if(typeof v.confidence!=="number"||v.confidence<0||v.confidence>1)throw new Error("Invalid confidence");
  if(typeof v.needs_human!=="boolean")throw new Error("Invalid needs_human");
  if(!v.entities||typeof v.entities!=="object"||Array.isArray(v.entities))throw new Error("Invalid entities");
  const raw=v.entities as Record<string,unknown>, entities:Record<string,string|null>={};
  for(const key of entityKeys){const field=raw[key];if(field!==null&&typeof field!=="string")throw new Error("Invalid entity: "+key);entities[key]=typeof field==="string"&&field.trim()?field.trim():null;}
  const t=sourceText.toLowerCase();
  if(!entities.style){
    const styles:[RegExp,string][]=[[/график\\w*|graphic/,"графика"],[/реализм\\w*|realism/,"реализм"],[/акварел\\w*|watercolor/,"акварель"],[/олдскул|old\\s?school|традишнл/,"олдскул"],[/неотрадишнл|neo.?traditional/,"неотрадишнл"],[/лайнворк|line.?work|тонк\\w* лини\\w*/,"лайнворк"],[/леттеринг|lettering/,"леттеринг"],[/дотворк|dotwork/,"дотворк"],[/трайбл|tribal/,"трайбл"]];
    const found=styles.find(([re])=>re.test(t));if(found)entities.style=found[1];
  }
  const date=resolveDate(sourceText,entities.date), time=extractTime(sourceText,entities.time);
  const budgetOperator = /(?:до|не более|максимум)\s*\d[\d\s]*(?:[.,]\d+)?\s*(?:₽|руб(?:лей|ля|ль)?)/i.test(sourceText)
    ? "max" as const
    : /(?:от|не менее|минимум)\s*\d[\d\s]*(?:[.,]\d+)?\s*(?:₽|руб(?:лей|ля|ль)?)/i.test(sourceText)
      ? "min" as const
      : null;
  if(date.raw)entities.date=date.raw.trim();if(time.time)entities.time=time.time;
  entities.placement=normalizePlacement(sourceText,entities.placement);
  const missing:string[]=[];
  if(v.intent==="booking_request"||v.intent==="reschedule_request"){
    if(v.intent==="booking_request"&&!entities.subject)missing.push("сюжет или идея татуировки");
    if(v.intent==="booking_request"&&!entities.placement)missing.push("место нанесения");
    if(!date.iso||date.status!=="valid")missing.push(date.status==="past"?"будущая дата записи":"желаемая дата");
    if(!time.time)missing.push("желаемое время или временной диапазон");
  }
  const availabilityReady=(v.intent==="booking_request"||v.intent==="reschedule_request")&&missing.length===0;
  const readiness=v.intent==="booking_request"?(availabilityReady?"ready_for_availability_check":"need_client_details"):"not_applicable";
  const nextQuestion=missing.length?"Подскажите, пожалуйста: "+missing[0]+"?":null;
  if(typeof v.summary!=="string")throw new Error("Invalid summary");
  return {intent:v.intent,confidence:v.confidence,needs_human:v.needs_human,entities,
    budget_operator:budgetOperator,
    date_iso:date.iso,date_status:date.status,date_year_explicit:date.explicitYear,
    time_phrase:time.phrase,time_operator:time.operator,time_end:time.endTime,
    missing_information:missing,booking_readiness:readiness,availability_check_ready:availabilityReady,
    availability_checked:false,booking_creation_ready:false,
    next_action:availabilityReady?"check_calendar_availability":"ask_client_for_missing_details",
    next_question:nextQuestion,summary:v.summary};
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...jsonHeaders, "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "authorization, x-client-info, apikey, content-type" } });
  if (req.method === "GET") return Response.json({
    ok: true, service: "ai-sdk-prototype", sdk: "7.1.5", provider: Deno.env.get("FREELLMAPI_API_KEY") ? "freellmapi" : "groq", model: Deno.env.get("FREELLMAPI_API_KEY") ? (Deno.env.get("FREELLMAPI_MODEL") || "auto") : MODEL,
    reasoningEffort: "low", maxOutputTokens: 512, modes: ["prompt","messages"],
    tasks: ["chat","analyze_intent"], maxMessages: MAX_MESSAGES, maxTotalChars: MAX_TOTAL_CHARS,
    analyzerVersion: 5, runtime: "supabase-edge-deno", mode: "isolated-no-production-writes"
  }, { headers: jsonHeaders });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: { ...jsonHeaders, allow: "GET, POST, OPTIONS" } });

  let body: { prompt?: unknown; messages?: unknown; task?: unknown };
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid JSON body" }, { status: 400, headers: jsonHeaders }); }
  const parsed = parseMessages(body);
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400, headers: jsonHeaders });
  const task = body.task === undefined ? "chat" : body.task;
  if (task !== "chat" && task !== "analyze_intent") return Response.json({ error: "task must be chat or analyze_intent" }, { status: 400, headers: jsonHeaders });
  const apiKey = Deno.env.get("GROQ_API_KEY");
  const freeLlmApiKey = Deno.env.get("FREELLMAPI_API_KEY");
  const freeLlmApiModel = Deno.env.get("FREELLMAPI_MODEL") || "auto";
  const freeLlmApiBase = "https://freellmapi-production-2b76ae9a.up.railway.app/v1";
  if (!apiKey && !freeLlmApiKey) return Response.json({ error: "AI provider is not configured.", requiredSecrets: ["FREELLMAPI_API_KEY"], productionChanged: false }, { status: 503, headers: jsonHeaders });

  try {
    let generatedText = "";
    let finishReason = "";
    let usage: unknown = null;
    let provider = "";
    let model = "";

    if (freeLlmApiKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      try {
        const response = await fetch(freeLlmApiBase + "/chat/completions", {
          method: "POST",
          signal: controller.signal,
          headers: { "Authorization": "Bearer " + freeLlmApiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: freeLlmApiModel,
            messages: [{ role: "system", content: task === "analyze_intent" ? INTENT_SYSTEM : CHAT_SYSTEM }, ...parsed.messages],
            temperature: 0.2,
            max_tokens: 512,
            ...(task === "analyze_intent" ? { response_format: { type: "json_object" } } : {})
          })
        });
        const data = await response.json().catch(() => ({}));
        const text = data?.choices?.[0]?.message?.content;
        const finish = String(data?.choices?.[0]?.finish_reason || "");
        if (response.ok && typeof text === "string" && text.trim() && finish !== "length") {
          generatedText = text;
          finishReason = finish;
          usage = data?.usage ?? null;
          provider = "freellmapi";
          model = response.headers.get("x-routed-via") || data?.model || freeLlmApiModel;
        } else {
          console.warn("FREELLMAPI_REQUEST_FAILED", response.status, finish || "empty_response");
        }
      } catch (error) {
        console.warn("FREELLMAPI_REQUEST_FAILED", error instanceof Error ? error.name : "network_error");
      } finally {
        clearTimeout(timer);
      }
    }

    if (!generatedText && apiKey) {
      const groq = createGroq({ apiKey });
      const result = await generateText({
        model: groq(MODEL), system: task === "analyze_intent" ? INTENT_SYSTEM : CHAT_SYSTEM,
        messages: parsed.messages, maxOutputTokens: 512,
        providerOptions: { groq: { reasoningEffort: "low" } }
      });
      generatedText = result.text;
      finishReason = String(result.finishReason || "");
      usage = result.usage ?? null;
      provider = "groq";
      model = MODEL;
    }

    if (!generatedText.trim()) {
      return Response.json({ ok: false, error: "AI providers are unavailable", provider: "none" }, { status: 502, headers: jsonHeaders });
    }

    if (task === "analyze_intent") {
      try {
        const lastUserText = parsed.messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
        const structured = enrichIntent(extractJson(generatedText), lastUserText);
        return Response.json({
          ok: true, task, result: structured, finishReason, usage,
          provider, model, reasoningEffort: provider === "groq" ? "low" : undefined,
          messageCount: parsed.messages.length, contextMode: parsed.contextMode
        }, { headers: jsonHeaders });
      } catch (error) {
        return Response.json({ ok: false, task, error: "Structured intent parsing failed", detail: error instanceof Error ? error.message : "Unknown validation error", rawText: generatedText, provider, model, usage }, { status: 502, headers: jsonHeaders });
      }
    }
    return Response.json({ ok: true, text: generatedText, finishReason, usage, provider, model, reasoningEffort: provider === "groq" ? "low" : undefined, messageCount: parsed.messages.length, contextMode: parsed.contextMode }, { headers: jsonHeaders });
  } catch (error) {
    return Response.json({ error: "AI SDK generation failed", detail: error instanceof Error ? error.message : "Unknown error" }, { status: 502, headers: jsonHeaders });
  }
}

if (import.meta.main) Deno.serve(handler);
