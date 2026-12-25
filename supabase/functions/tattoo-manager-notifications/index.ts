import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-telegram-init-data, authorization, x-cron-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const out = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
let sql: ReturnType<typeof postgres> | null = null;
function db() {
  if (!sql) {
    const url = Deno.env.get("DATABASE_URL");
    if (!url) throw new Error("DATABASE_URL_MISSING");
    sql = postgres(url, { ssl: "require", max: 2, idle_timeout: 10, connect_timeout: 10 });
  }
  return sql;
}
function extractBodyLocations(value:string):string[] {
  const t=String(value||"").toLowerCase().replace(/ё/g,"е");
  const rules:[string,RegExp][]=[
    ["рукав",/(?:на\s*)?(?:всю|вся|полный|полную)\s+рук(?:у|и|а|е)|рукав(?:а|е|ом|ы)?/i],
    ["вся нога",/(?:на\s*)?(?:всю|вся|полный|полную)\s+ног(?:у|и|а|е)/i],
    ["обе ноги",/обе\s+ноги|две\s+ноги/i],
    ["предплечье",/предплеч(?:ье|ья|ье|ью|ьи)|предплеч/i],
    ["плечо",/плеч(?:о|а|е|у|ом|и)/i],
    ["бицепс",/бицепс(?:а|е|ом|ы)?/i],
    ["кисть",/кист(?:ь|и|ью|ях|ей)/i],
    ["ладонь",/ладон(?:ь|и|ью|ях)/i],
    ["пальцы",/пальц(?:ы|ев|ам|ами|ах|е)/i],
    ["локоть",/локт(?:ь|я|ю|ем|е|и)/i],
    ["запястье",/запяст(?:ье|ья|ью|ье|ьи)/i],
    ["шея сбоку",/(?:с\s*боку|сбоку|боков\w*)[^.!?;]{0,20}ше[ияею]|ше[ияею][^.!?;]{0,20}(?:с\s*боку|сбоку|боков\w*)/i],
    ["шея сзади",/сзади[^.!?;]{0,20}ше[ияею]|ше[ияею][^.!?;]{0,20}сзади|задн\w*[^.!?;]{0,20}ше[ияею]/i],
    ["шея",/ше[ияею]/i],
    ["торс",/торс(?:а|е|ом|ы)?/i],
    ["под грудью",/под\s+груд(?:ью|и|ью)/i],
    ["грудь",/груд(?:ь|и|ью|ях)/i],
    ["рёбра",/ребр(?:а|о|ам|ами|ах|у)|ребер/i],
    ["живот",/живот(?:а|е|у|ом|ы)?/i],
    ["спина",/спин(?:а|у|е|ы|ой|ою)/i],
    ["лопатка",/лопатк(?:а|у|е|и|ой)/i],
    ["поясница",/поясниц(?:а|у|е|ы|ей)/i],
    ["ступня",/ступн(?:я|ю|е|и|ей)|стоп(?:а|у|е|ы|ой)/i],
    ["голень",/голен(?:ь|и|ью|ях)/i],
    ["колено",/колен(?:о|а|е|у|ом|и)/i],
    ["икра",/икр(?:а|у|е|ы|ой|ами)/i],
    ["бедро / ляжка",/бедр(?:о|а|е|у|ом|ы)|ляжк(?:а|у|е|и|ой)/i],
    ["ягодицы",/поп(?:а|у|е|ы|ой)|ягодиц(?:а|ы|у|е|ами)/i],
    ["нога",/ног(?:а|у|е|и|ой|ою)/i],
    ["рука",/рук(?:а|у|е|и|ой|ою)/i]
  ];
  const found:string[]=[];
  for(const [label,re] of rules) if(re.test(t)) found.push(label);
  if(found.includes("вся нога")||found.includes("обе ноги")){const i=found.indexOf("нога");if(i>=0)found.splice(i,1);}
  if(found.includes("рукав")){const i=found.indexOf("рука");if(i>=0)found.splice(i,1);}
  if(found.includes("обе ноги")){const i=found.indexOf("вся нога");if(i>=0)found.splice(i,1);}
  if(found.includes("шея сбоку")||found.includes("шея сзади")) { const i=found.indexOf("шея"); if(i>=0) found.splice(i,1); }
  if(found.includes("под грудью")) { const i=found.indexOf("грудь"); if(i>=0) found.splice(i,1); }
  return [...new Set(found)];
}
async function telegramUser(initData: string) {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN_NOT_CONFIGURED");
  const p = new URLSearchParams(initData);
  const hash = p.get("hash");
  if (!hash) throw new Error("INVALID_TELEGRAM_INIT_DATA");
  p.delete("hash");
  const check = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k,v]) => k + "=" + v).join("\n");
  const enc = new TextEncoder();
  const k0 = await crypto.subtle.importKey("raw", enc.encode("WebAppData"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const secret = await crypto.subtle.sign("HMAC", k0, enc.encode(token));
  const k1 = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", k1, enc.encode(check)));
  const actual = [...digest].map(x => x.toString(16).padStart(2,"0")).join("");
  if (actual !== hash) throw new Error("INVALID_TELEGRAM_SIGNATURE");
  const ts = Number(p.get("auth_date") || 0);
  if (!ts || Date.now()/1000-ts > 600 || ts > Date.now()/1000+30) throw new Error("TELEGRAM_INIT_DATA_EXPIRED");
  const raw = p.get("user");
  if (!raw) throw new Error("TELEGRAM_USER_MISSING");
  return JSON.parse(raw) as { id: number };
}
async function decrypt(ciphertext: string) {
  const raw = Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY");
  if (!raw) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY_NOT_CONFIGURED");
  const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
  if (bytes.length !== 32) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY_MUST_BE_32_BYTES_BASE64");
  const key = await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["decrypt"]);
  const packed = Uint8Array.from(atob(ciphertext), c => c.charCodeAt(0));
  if (packed.length < 29) throw new Error("VK_TOKEN_CIPHERTEXT_INVALID");
  const iv = packed.slice(0,12), data = packed.slice(12);
  const clear = await crypto.subtle.decrypt({ name:"AES-GCM", iv }, key, data);
  return new TextDecoder().decode(clear);
}
async function sendTelegram(chatId: number, message: string, replyMarkup?: unknown) {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN_NOT_CONFIGURED");
  const r = await fetch("https://api.telegram.org/bot"+token+"/sendMessage", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({chat_id:chatId,text:message,disable_web_page_preview:true,...(replyMarkup ? {reply_markup:replyMarkup} : {})}),
  });
  const j = await r.json().catch(()=>({}));
  if (!r.ok || !j.ok) throw new Error("TELEGRAM_"+String(j.error_code || r.status)+":"+String(j.description || "send failed"));
  return String(j.result?.message_id || "");
}
async function vkCredentials(studioId: string) {
  const rows = await db()`select access_token_ciphertext, community_id from private.tm_social_vk_communities where studio_id=${studioId}::uuid and status='connected' order by created_at desc limit 1`;
  if (!rows.length) throw new Error("VK_COMMUNITY_NOT_CONNECTED");
  return { token: await decrypt(String(rows[0].access_token_ciphertext)), communityId: String(rows[0].community_id) };
}
async function sendVk(studioId: string, userId: number, message: string, keyboard?: unknown) {
  const { token, communityId } = await vkCredentials(studioId);
  const values: Record<string,string> = {
    peer_id:String(userId), random_id:String(crypto.getRandomValues(new Uint32Array(1))[0]),
    message, access_token:token, v:"5.199", group_id:communityId,
  };
  if (keyboard) values.keyboard = JSON.stringify(keyboard);
  const params = new URLSearchParams(values);
  const r = await fetch("https://api.vk.com/method/messages.send", {
    method:"POST", headers:{"Content-Type":"application/x-www-form-urlencoded"}, body:params.toString()
  });
  const j = await r.json().catch(()=>({}));
  if (!r.ok || j.error || typeof j.response !== "number") throw new Error("VK_"+String(j.error?.error_code || r.status)+":"+String(j.error?.error_msg || "send failed"));
  console.log("VK_MESSAGE_SENT",JSON.stringify({userId,messageId:j.response,keyboardAttached:!!keyboard}));
  return String(j.response);
}
async function answerVkEvent(studioId: string, event: any, text: string) {
  const { token } = await vkCredentials(studioId);
  const params = new URLSearchParams({
    event_id:String(event.event_id), user_id:String(event.user_id), peer_id:String(event.peer_id),
    event_data:JSON.stringify({type:"show_snackbar",text}), access_token:token, v:"5.199",
  });
  const r = await fetch("https://api.vk.com/method/messages.sendMessageEventAnswer?"+params.toString());
  const j = await r.json().catch(()=>({}));
  if (!r.ok || j.error) throw new Error("VK_EVENT_ANSWER_"+String(j.error?.error_code || r.status)+":"+String(j.error?.error_msg || "send failed"));
}
async function safeAnswerVkEvent(studioId:string,event:any,text:string) {
  try { await answerVkEvent(studioId,event,text); }
  catch(err) { console.error("VK_EVENT_ANSWER_FAILED",String(err)); }
}
async function sha256Hex(value: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...digest].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function formatAppointmentDate(value: unknown) {
  const raw = String(value || "").trim();
  if (!raw) return "Дата не указана";
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return match[3] + "." + match[2] + "." + match[1];
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC"
  }).format(parsed);
}
function randomHex(bytes: number) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map(x=>x.toString(16).padStart(2,"0")).join("");
}
async function ramzesTakeoverKeyboard(studioId:string,communityId:string,peerId:number) {
  const makeLink=async(desiredState:"master"|"ai")=>{
    const token=randomHex(32), tokenHash=await sha256Hex(token);
    await db()`insert into private.ramzes_vk_takeover_tokens
      (token_hash,studio_id,community_id,peer_id,desired_state,expires_at)
      values (${tokenHash},${studioId}::uuid,${communityId},${peerId},${desiredState},now()+interval '30 days')`;
    return "https://ndetzxmpkfqcbzftaxtv.supabase.co/functions/v1/tattoo-manager-notifications?control=dialog&token="+token;
  };
  const [takeUrl,resumeUrl]=await Promise.all([makeLink("master"),makeLink("ai")]);
  return {inline_keyboard:[
    [{text:"✋ Взять диалог",url:takeUrl},{text:"🤖 Вернуть ИИ",url:resumeUrl}],
    [{text:"Открыть диалог VK",url:"https://vk.com/im?sel="+peerId}]
  ]};
}
async function handleVkCallback(body: any) {
  const groupId = String(body.group_id || "");
  if (!groupId) return out({error:"VK_GROUP_ID_MISSING"},400);
  const configs = await db()`select studio_id,secret_sha256,confirmation_code from private.tm_vk_callback_config where community_id=${groupId} and enabled=true limit 1`;
  if (!configs.length) { console.warn("VK_CALLBACK_REJECTED", JSON.stringify({reason:"NOT_CONFIGURED",group_id:groupId,type:String(body.type||"")})); return out({error:"VK_CALLBACK_NOT_CONFIGURED"},403); }
  const cfg = configs[0];
  if (body.type === "confirmation") {
    // Refresh the confirmation code from VK on every Callback API handshake.
    // Keep the last known database value as a safe fallback if VK is temporarily unavailable.
    let confirmationCode = String(cfg.confirmation_code || "").trim();
    try {
      const credentials = await vkCredentials(String(cfg.studio_id));
      if (credentials.communityId !== groupId) throw new Error("VK_COMMUNITY_ID_MISMATCH");
      const params = new URLSearchParams({
        group_id: groupId,
        access_token: credentials.token,
        v: "5.199",
      });
      const response = await fetch("https://api.vk.com/method/groups.getCallbackConfirmationCode?" + params.toString());
      const result = await response.json().catch(() => ({}));
      const freshCode = String(result?.response?.code || result?.response?.confirmation_code || "").trim();
      if (!response.ok || result?.error || !freshCode) {
        throw new Error("VK_CONFIRMATION_CODE_REFRESH_FAILED:" + String(result?.error?.error_code || response.status || "EMPTY_RESPONSE"));
      }
      confirmationCode = freshCode;
      await db()`update private.tm_vk_callback_config
        set confirmation_code=${confirmationCode}
        where community_id=${groupId} and enabled=true`;
      console.log("VK_CONFIRMATION_CODE_REFRESHED", JSON.stringify({group_id:groupId, source:"vk_api"}));
    } catch (error) {
      console.warn("VK_CONFIRMATION_CODE_REFRESH_FALLBACK", JSON.stringify({
        group_id:groupId,
        reason:error instanceof Error ? error.message : String(error),
        has_cached_code:!!confirmationCode
      }));
    }
    if (!confirmationCode) return out({error:"VK_CONFIRMATION_CODE_UNAVAILABLE"},503);
    return new Response(confirmationCode, {status:200,headers:{"Content-Type":"text/plain; charset=utf-8"}});
  }
  if (body.type !== "message_event" && body.type !== "message_new" && body.type !== "message_reply" && body.type !== "message_allow" && body.type !== "message_deny" && body.type !== "group_join" && body.type !== "group_leave") {
    console.log("VK_CALLBACK_IGNORED", JSON.stringify({type:String(body.type||""),group_id:groupId}));
    return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
  }
  // Normalize exactly as save_vk_callback_secret does: trim accidental
  // whitespace from copied VK secrets before hashing. Never log the secret itself.
  const incomingSecret = String(body.secret || "").trim();
  const incomingSecretHash = incomingSecret ? await sha256Hex(incomingSecret) : "";
  const storedSecretHash = String(cfg.secret_sha256 || "").trim().toLowerCase();
  const secretMatches = !!incomingSecretHash && incomingSecretHash === storedSecretHash;
  if (!secretMatches) {
    console.warn("VK_CALLBACK_REJECTED", JSON.stringify({
      reason:"SECRET_INVALID",group_id:groupId,type:String(body.type||""),
      hasSecret:!!incomingSecret, incomingHashPrefix:incomingSecretHash.slice(0,8),
      storedHashPrefix:storedSecretHash.slice(0,8), storedHashValid:/^[a-f0-9]{64}$/.test(storedSecretHash)
    }));
    return out({error:"VK_CALLBACK_SECRET_INVALID"},403);
  }

  // Community membership analytics: VK only sends these events after the owner enables them in Callback API.
  const root = body.object || {};
  if (body.type === "group_join" || body.type === "group_leave") {
    const memberUserId = Number(root.user_id || root.member_id || 0);
    if (!Number.isSafeInteger(memberUserId) || memberUserId <= 0) {
      console.warn("VK_MEMBERSHIP_EVENT_INVALID", JSON.stringify({group_id:groupId,type:body.type}));
      return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
    }
    const eventId = String(body.event_id || "");
    const eventSeconds = Number(root.join_date || root.date || body.date || 0);
    const eventAt = eventSeconds > 0 ? new Date(eventSeconds * 1000).toISOString() : new Date().toISOString();
    const joinType = body.type === "group_join" ? String(root.join_type || "") : "";
    await db()`insert into public.tm_vk_membership_events
      (studio_id,community_id,event_id,event_type,vk_user_id,join_type,event_at,raw_event)
      values (${cfg.studio_id}::uuid,${groupId},${eventId || null},${body.type},${memberUserId},${joinType || null},${eventAt}::timestamptz,${JSON.stringify(root)}::jsonb)
      on conflict (community_id,event_id) do nothing`;
    console.log("VK_MEMBERSHIP_EVENT_SAVED",JSON.stringify({group_id:groupId,type:body.type,user_id:memberUserId,join_type:joinType||null}));
    return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
  }
  if (body.type === "message_allow" || body.type === "message_deny") {
    const vkUserId = Number(root.user_id || root.from_id || 0);
    if (!Number.isSafeInteger(vkUserId) || vkUserId <= 0) {
      return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
    }
    const allowed = body.type === "message_allow";
    const changed = await db()`update public.tm_clients
      set notifications_enabled=${allowed},
          notification_consent_at=${allowed ? new Date().toISOString() : null},
          notification_consent_source=${body.type},
          updated_at=now()
      where studio_id=${cfg.studio_id}::uuid and vk_user_id=${vkUserId}
      returning id`;
    console.log("VK_CLIENT_MESSAGE_PERMISSION",JSON.stringify({vkUserId,allowed,matchedClients:changed.length}));
    return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
  }
  // Callback API has no message_event event type. Text keyboard buttons arrive as message_new.
  const isTextButton = body.type === "message_new" || body.type === "message_reply";
  const event = isTextButton ? (root.message || root) : (root.message_event || root);
  let payload: any = event.payload ?? {};
  if (typeof payload === "string") {
    try { payload = JSON.parse(payload); } catch { payload = {}; }
  }
  if (payload && typeof payload === "object" && payload.payload !== undefined &&
      payload.action === undefined && payload.command === undefined) {
    let nested = payload.payload;
    if (typeof nested === "string") { try { nested = JSON.parse(nested); } catch { nested = {}; } }
    if (nested && typeof nested === "object") payload = nested;
  }
  const incomingText = String(event.text || event.body || "").trim().toLowerCase();
  const textAppointmentId = incomingText.match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i)?.[0] || "";
  let appointmentId = String(payload.appointment_id || payload.appointmentId || textAppointmentId);
  const actionRaw = String(payload.action || payload.command || "");
  // Visit reminders use the exact VK text button label "Подтвердить визит".
  // When VK omits the button payload, keep this distinct from booking confirmation.
  const textAction = /да,?\s*подтверждаю|подтвердить\s+перенос/.test(incomingText) ? "reschedule_accept" :
    /отклонить\s+перенос|не\s+подходит/.test(incomingText) ? "reschedule_reject" :
    /подтвердить\s+визит|подтверждение\s+визита/.test(incomingText) ? "visit_confirm" :
    /подтвердить|подтверждаю|confirm/.test(incomingText) ? "confirm" :
    /перенести|перенос|reschedule/.test(incomingText) ? "reschedule" :
    /отменить|отмена|cancel/.test(incomingText) ? "cancel" : "";
  const action = (actionRaw === "confirm_booking" ? "confirm" :
    actionRaw === "request_reschedule" ? "reschedule" :
    actionRaw === "request_cancel" ? "cancel" :
    actionRaw === "accept_reschedule" ? "reschedule_accept" :
    actionRaw === "reject_reschedule" ? "reschedule_reject" : actionRaw) || textAction;
  const vkUserId = Number(event.from_id || event.user_id || root.user_id || 0);
  const eventId = String(event.event_id || (isTextButton ? body.type + ":" + String(event.conversation_message_id || event.id || event.message_id || "") : ""));
  const peerId = Number(event.peer_id || vkUserId);

  // A real reply written by a community administrator in VK is delivered as
  // message_reply and carries admin_author_id. API/bot messages do not identify
  // a human administrator this way. Pause automation for this peer only.
  const masterAdminId = Number(event.admin_author_id || 0);
  const masterMessageId = Number(event.conversation_message_id || event.id || event.message_id || 0);
  if ((body.type === "message_reply" || body.type === "message_new") && Number(event.out || 0) === 1 &&
      masterAdminId > 0 && peerId > 0) {
    try {
      await db()`insert into private.ramzes_vk_takeover_state
        (studio_id,community_id,peer_id,state,updated_at)
        values (${cfg.studio_id}::uuid,${String(groupId)},${peerId},'master',now())
        on conflict (studio_id,community_id,peer_id)
        do update set state='master',updated_at=now()`;
      await db()`update public.tm_ai_leads set master_takeover=true,ai_mode='paused',updated_at=now()
        where studio_id=${cfg.studio_id}::uuid and source_channel='vk' and external_thread_id=${String(peerId)}`;
      if (Number.isSafeInteger(masterMessageId) && masterMessageId > 0) {
        await db()`insert into private.ramzes_vk_messages
          (studio_id,community_id,peer_id,vk_message_id,from_id,direction,message_text,sent_at,attachments,raw_metadata)
          values (${cfg.studio_id}::uuid,${String(groupId)},${peerId},${masterMessageId},
            ${masterAdminId},'outbound',${String(event.text || event.body || '').slice(0,10000)},
            now(),${JSON.stringify(Array.isArray(event.attachments) ? event.attachments : [])}::jsonb,
            ${JSON.stringify({event_type:body.type,source:'manual_master_reply',admin_author_id:masterAdminId})}::jsonb)
          on conflict (studio_id,community_id,peer_id,vk_message_id) do nothing`;
      }
      console.log("RAMZES_VK_MANUAL_MASTER_TAKEOVER",JSON.stringify({peerId,masterAdminId,masterMessageId}));
      // Send the owner a direct control message with a one-time resume-AI link.
      try {
        const ownerRows = await db()`select owner_telegram_user_id from public.tm_studios where id=${cfg.studio_id}::uuid limit 1`;
        const ownerId = Number(ownerRows?.[0]?.owner_telegram_user_id || 0);
        const clientRows = await db()`select full_name from public.tm_clients where studio_id=${cfg.studio_id}::uuid and vk_user_id=${vkUserId} limit 1`;
        const clientName = String(clientRows?.[0]?.full_name || ("VK ID " + vkUserId));
        if (ownerId > 0) {
          const controls = await ramzesTakeoverKeyboard(String(cfg.studio_id),String(groupId),peerId);
          await sendTelegram(ownerId, "✋ Диалог VK передан вам: "+clientName+"\\n\\nИИ временно остановлен только в этой переписке. Когда закончите отвечать, нажмите «🤖 Вернуть ИИ» под этим сообщением.", controls);
        }
      } catch (notifyError) {
        console.error("RAMZES_VK_TAKEOVER_CONTROL_NOTIFY_FAILED",String(notifyError).slice(0,240));
      }
    } catch (masterTakeoverError) {
      console.error("RAMZES_VK_MANUAL_MASTER_TAKEOVER_FAILED",String(masterTakeoverError).slice(0,260));
    }
    return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
  }

  // RAMZES_VK_ARCHIVE_WRITE: archive messages and forward only new inbound messages to the authenticated RAMZES AI bridge.
  if (isTextButton && peerId > 0 && vkUserId > 0) {
    const messageId = Number(event.conversation_message_id || event.id || event.message_id || 0);
    if (Number.isSafeInteger(messageId) && messageId > 0) {
      const isIncoming = Number(event.out || 0) !== 1 && Number(event.from_id || 0) > 0;
      const direction = isIncoming ? "inbound" : "outbound";
      const messageDate = Number(event.date || 0);
      const sentAt = messageDate > 0 ? new Date(messageDate * 1000).toISOString() : new Date().toISOString();
      const attachmentData = normalizeVkAttachments(event.attachments,event.message?.attachments,root.attachments);
      console.log("VK_INBOUND_ATTACHMENT_SHAPE",JSON.stringify({eventType:String(body.type||""),attachmentCount:attachmentData.length,types:attachmentData.map((a:any)=>String(a.type||"")).slice(0,5),hasPhoto:attachmentData.some((a:any)=>String(a.type||"")==="photo")}));
      const textBody = String(event.text || event.body || "");
      try {
        await db()`insert into private.ramzes_vk_conversations
          (studio_id,community_id,peer_id,vk_user_id,last_message_at,metadata,updated_at)
          values (${cfg.studio_id}::uuid,${groupId},${peerId},${vkUserId},${sentAt}::timestamptz,
            jsonb_build_object('source','vk_callback'),now())
          on conflict (studio_id,community_id,peer_id) do update
            set vk_user_id=excluded.vk_user_id,last_message_at=greatest(
              coalesce(private.ramzes_vk_conversations.last_message_at,excluded.last_message_at),
              excluded.last_message_at),updated_at=now()`;
        const archived = await db()`insert into private.ramzes_vk_messages
          (studio_id,community_id,peer_id,vk_message_id,from_id,direction,message_text,sent_at,attachments,raw_metadata)
          values (${cfg.studio_id}::uuid,${groupId},${peerId},${messageId},${Number(event.from_id || vkUserId)},
            ${direction},${textBody.slice(0,10000)},${sentAt}::timestamptz,${JSON.stringify(attachmentData)}::jsonb,
            ${JSON.stringify({event_type:body.type,conversation_message_id:event.conversation_message_id || null})}::jsonb)
          on conflict (studio_id,community_id,peer_id,vk_message_id) do nothing returning id`;
        if (archived.length && isIncoming && !action) {
          try {
            const takeoverRows=await db()`select state from private.ramzes_vk_takeover_state
              where studio_id=${cfg.studio_id}::uuid and community_id=${String(groupId)} and peer_id=${peerId} limit 1`;
            const takeoverActive=String(takeoverRows?.[0]?.state||"ai")==="master";
            const matchedClients=await db()`select id,full_name from public.tm_clients
              where studio_id=${cfg.studio_id}::uuid and vk_user_id=${vkUserId} limit 1`;
            const matchedClient=matchedClients?.[0]||null;
            const leadRows=await db()`insert into public.tm_ai_leads
              (studio_id,source_channel,external_thread_id,external_user_id,client_id,contact_name,
               lead_status,ai_mode,master_takeover,last_message,last_inbound_at,updated_at)
              values (${cfg.studio_id}::uuid,'vk',${String(peerId)},${String(vkUserId)},
                ${matchedClient?.id ? matchedClient.id : null}::uuid,
                ${String(matchedClient?.full_name||("VK ID "+vkUserId)).slice(0,100)},
                'new','auto',${takeoverActive},${textBody.slice(0,1500)},${sentAt}::timestamptz,now())
              on conflict (studio_id,source_channel,external_thread_id) do update set
                external_user_id=excluded.external_user_id,
                client_id=coalesce(excluded.client_id,public.tm_ai_leads.client_id),
                contact_name=excluded.contact_name,last_message=excluded.last_message,
                last_inbound_at=excluded.last_inbound_at,master_takeover=excluded.master_takeover,
                updated_at=now()
              returning id`;
            const leadId=leadRows?.[0]?.id||null;
            if(leadId) await db()`insert into public.tm_ai_lead_messages
              (studio_id,lead_id,source_channel,external_message_id,direction,message_text,sent_at,metadata)
              values (${cfg.studio_id}::uuid,${leadId}::uuid,'vk',${"vk:"+String(groupId)+":"+String(peerId)+":"+String(messageId)},
                'inbound',${textBody.slice(0,10000)},${sentAt}::timestamptz,
                ${JSON.stringify({vk_user_id:vkUserId,community_id:String(groupId),peer_id:peerId})}::jsonb)
              on conflict (studio_id,source_channel,external_message_id) do nothing`;
            if (takeoverActive) {
              // The master was already notified when this conversation was handed over.
              // Do not send another Telegram alert for every subsequent client message.
              console.log("RAMZES_VK_AI_SKIPPED_MASTER_TAKEOVER",JSON.stringify({peerId,vkUserId,messageId,owner_notified:false}));
              return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
            }
            const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
            if (!serviceRoleKey) throw new Error("TM_SERVICE_ROLE_KEY_MISSING");
            const aiPayload = JSON.stringify({
              studio_id:String(cfg.studio_id),community_id:String(groupId),
              peer_id:peerId,vk_user_id:vkUserId,message_id:messageId,message:textBody,
              attachments:attachmentData,sent_at:sentAt
            });
            let aiResponse: Response | null = null;
            // Supabase may temporarily reject an Edge invocation with HTTP 546
            // when the project has insufficient compute. Retry transient failures
            // with short backoff; do not retry validation or client errors.
            for (let attempt = 0; attempt < 3; attempt++) {
              try {
                aiResponse = await fetch("https://ndetzxmpkfqcbzftaxtv.supabase.co/functions/v1/tattoo-manager-vk-ai", {
                  method:"POST",
                  headers:{"Content-Type":"application/json","Authorization":"Bearer "+serviceRoleKey},
                  body:aiPayload,
                  signal: AbortSignal.timeout(25000)
                });
                if (aiResponse.ok || ![429,500,502,503,504,546].includes(aiResponse.status) || attempt === 2) break;
                console.warn("RAMZES_VK_AI_TRANSIENT_RETRY",JSON.stringify({status:aiResponse.status,attempt:attempt+1,peerId}));
              } catch (retryError) {
                if (attempt === 2) throw retryError;
                console.warn("RAMZES_VK_AI_FETCH_RETRY",JSON.stringify({attempt:attempt+1,peerId,reason:String(retryError).slice(0,160)}));
              }
              await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)));
            }
            if (!aiResponse) throw new Error("TATTOO_MANAGER_VK_AI_NO_RESPONSE");
            const aiResult = await aiResponse.json().catch(()=>({}));
            const latestTakeover=await db()`select state from private.ramzes_vk_takeover_state
              where studio_id=${cfg.studio_id}::uuid and community_id=${String(groupId)} and peer_id=${peerId} limit 1`;
            if (String(latestTakeover?.[0]?.state||"ai")==="master" || aiResult.skip_reply === true) {
              const alreadyTakenOver=String(latestTakeover?.[0]?.state||"ai")==="master";
              if (!alreadyTakenOver && aiResult.handoff === true) {
                await db()`insert into private.ramzes_vk_takeover_state(studio_id,community_id,peer_id,state,updated_at)
                  values (${cfg.studio_id}::uuid,${String(groupId)},${peerId},'master',now())
                  on conflict(studio_id,community_id,peer_id) do update set state='master',updated_at=now()`;
                await db()`update public.tm_ai_leads set master_takeover=true,ai_mode='paused',updated_at=now()
                  where studio_id=${cfg.studio_id}::uuid and source_channel='vk' and external_thread_id=${String(peerId)}`;
                try {
                  const owners=await db()`select owner_telegram_user_id from public.tm_studios where id=${cfg.studio_id}::uuid limit 1`;
                  const owner=Number(owners?.[0]?.owner_telegram_user_id||0);
                  const clients=await db()`select full_name from public.tm_clients where studio_id=${cfg.studio_id}::uuid and vk_user_id=${vkUserId} limit 1`;
                  const clientName=String(clients?.[0]?.full_name||("VK ID "+vkUserId));
                  if(owner) {
                    const controls=await ramzesTakeoverKeyboard(String(cfg.studio_id),String(groupId),peerId);
                    await sendTelegram(owner,
                      "🟡 НУЖНО УЧАСТИЕ МАСТЕРА VK"+
                      "\\nКлиент: "+clientName+
                      "\\nСообщение: "+textBody.slice(0,850)+
                      "\\n\\nИИ остановил ответ и передал диалог тебе."+
                      "\\nОткрой переписку: https://vk.com/im?sel="+peerId,controls);
                  }
                } catch(handoffNotifyError) {
                  console.error("RAMZES_VK_SKIP_REPLY_HANDOFF_NOTIFY_FAILED",String(handoffNotifyError).slice(0,220));
                }
              }
              console.log("RAMZES_VK_AI_REPLY_SUPPRESSED",JSON.stringify({peerId,vkUserId,messageId,masterTakeover:alreadyTakenOver,skipReply:aiResult.skip_reply===true,handoff:aiResult.handoff===true}));
              return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
            }
            // Suppress stale replies when the client has already sent a newer message while AI was processing.
            const newestInbound=await db()`select max(vk_message_id)::bigint as newest_id from private.ramzes_vk_messages where studio_id=${cfg.studio_id}::uuid and community_id=${String(groupId)} and peer_id=${peerId} and direction='inbound'`;
            if (Number(newestInbound?.[0]?.newest_id||0)>messageId) {
              console.log("RAMZES_VK_STALE_REPLY_SUPPRESSED",JSON.stringify({peerId,vkUserId,messageId,newestMessageId:Number(newestInbound[0].newest_id)}));
              return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
            }
            if (!aiResponse.ok || !String(aiResult.reply || "").trim()) {
              throw new Error("TATTOO_MANAGER_VK_AI_HTTP_"+aiResponse.status+":"+String(aiResult.error || aiResult.message || "EMPTY_REPLY").slice(0,180));
            }
            if (aiResult.handoff === true) {
              await db()`insert into private.ramzes_vk_takeover_state(studio_id,community_id,peer_id,state,updated_at)
                values (${cfg.studio_id}::uuid,${String(groupId)},${peerId},'master',now())
                on conflict(studio_id,community_id,peer_id) do update set state='master',updated_at=now()`;
              await db()`update public.tm_ai_leads set master_takeover=true,ai_mode='paused',updated_at=now()
                where studio_id=${cfg.studio_id}::uuid and source_channel='vk' and external_thread_id=${String(peerId)}`;
              console.log("RAMZES_VK_AUTO_HANDOFF_PAUSED_AI",JSON.stringify({peerId,vkUserId,messageId}));
            }
            const activeClient = await db()`select id from public.tm_clients where studio_id=${cfg.studio_id}::uuid and vk_user_id=${vkUserId} limit 1`;
            let activeBooking = false;
            if (activeClient.length) {
              const activeAppointments = await db()`select id from public.tm_appointments
                where studio_id=${cfg.studio_id}::uuid and client_id=${activeClient[0].id}::uuid
                  and status in ('pending','confirmed') limit 1`;
              activeBooking = activeAppointments.length > 0;
            }
            const keyboard = undefined;
            const aiReplyText = String(aiResult.reply).slice(0,1800);
            const sentVkMessageId = await sendVk(String(cfg.studio_id),peerId,aiReplyText,keyboard);
            if(leadId) {
              await db()`update public.tm_ai_leads set ai_draft=${aiReplyText},
                ai_summary=${String(aiResult.lead_summary||"").slice(0,1200)},
                last_outbound_at=now(),updated_at=now() where id=${leadId}::uuid`;
              await db()`insert into public.tm_ai_lead_messages
                (studio_id,lead_id,source_channel,external_message_id,direction,message_text,sent_at,metadata)
                values (${cfg.studio_id}::uuid,${leadId}::uuid,'vk',${"vk:"+String(groupId)+":"+String(peerId)+":out:"+String(sentVkMessageId)},
                  'outbound',${aiReplyText},now(),${JSON.stringify({source:"tattoo_manager_vk_ai",in_reply_to:messageId})}::jsonb)
                on conflict (studio_id,source_channel,external_message_id) do nothing`;
            }
            // Persist the administrator's outgoing message so the AI can understand
            // what it previously asked and interpret short client replies in context.
            await db()`insert into private.ramzes_vk_messages
              (studio_id,community_id,peer_id,vk_message_id,from_id,direction,message_text,sent_at,attachments,raw_metadata)
              values (${cfg.studio_id}::uuid,${String(groupId)},${peerId},${Number(sentVkMessageId)},${-Math.abs(Number(groupId))},'outbound',
                ${aiReplyText},now(),'[]'::jsonb,${JSON.stringify({source:"tattoo_manager_vk_ai",in_reply_to:messageId,provider:String(aiResult.provider||"unknown")})}::jsonb)
              on conflict (studio_id,community_id,peer_id,vk_message_id) do nothing`;
            console.log("TATTOO_MANAGER_VK_AI_REPLIED",JSON.stringify({peerId,vkUserId,messageId,sentVkMessageId,provider:String(aiResult.provider || "unknown"),handoff:aiResult.handoff===true}));
            if (aiResult.handoff === true) {
              try {
                const owners=await db()`select owner_telegram_user_id from public.tm_studios where id=${cfg.studio_id}::uuid limit 1`;
                const owner=Number(owners?.[0]?.owner_telegram_user_id||0);
                const clients=await db()`select full_name from public.tm_clients where studio_id=${cfg.studio_id}::uuid and vk_user_id=${vkUserId} limit 1`;
                const clientName=String(clients?.[0]?.full_name||("VK ID "+vkUserId));
                if(owner) {
                  const controls=await ramzesTakeoverKeyboard(String(cfg.studio_id),String(groupId),peerId);
                  await sendTelegram(owner,
                    "🟡 НУЖНО УЧАСТИЕ МАСТЕРА VK"+
                    "\\nКлиент: "+clientName+
                    "\\nСообщение клиента: "+textBody.slice(0,850)+
                    "\\nОтвет ИИ: "+aiReplyText.slice(0,850)+
                    "\\n\\nИИ передал диалог тебе. Управление ниже.",controls);
                }
                console.log("RAMZES_VK_MASTER_HANDOFF_NOTIFIED",JSON.stringify({peerId,vkUserId,messageId}));
              } catch(controlNotifyError) {
                console.error("RAMZES_VK_TAKEOVER_NOTIFICATION_FAILED",String(controlNotifyError).slice(0,220));
              }
            }
            if (aiResult.followup_reminder === true) {
              try {
                const owners = await db()`select owner_telegram_user_id from public.tm_studios where id=${cfg.studio_id}::uuid limit 1`;
                const clients = await db()`select full_name from public.tm_clients where studio_id=${cfg.studio_id}::uuid and vk_user_id=${vkUserId} limit 1`;
                const owner = Number(owners?.[0]?.owner_telegram_user_id || 0);
                const clientName = String(clients?.[0]?.full_name || ("VK ID " + vkUserId));
                if (owner) await sendTelegram(owner,
                  "⏰ НАПОМИНАНИЕ ПО КЛИЕНТУ VK\n\nКлиент согласился, чтобы мастер напомнил ему продолжить обсуждение в течение недели.\nКлиент: "+clientName+
                  "\nПоследнее сообщение: "+textBody.slice(0,700)+
                  "\n\nНапишите клиенту в течение 7 дней: https://vk.com/im?sel="+peerId);
                else console.error("VK_FOLLOWUP_REMINDER_OWNER_MISSING",JSON.stringify({studioId:String(cfg.studio_id),peerId}));
              } catch (reminderError) {
                console.error("VK_FOLLOWUP_REMINDER_NOTIFY_FAILED",String(reminderError).slice(0,250));
              }
            }
          } catch (bridgeError) {
            const reason = String(bridgeError instanceof Error ? bridgeError.message : bridgeError).slice(0,350);
            console.error("RAMZES_VK_FORWARD_FAILED",reason);
            // Safe fallback: the incoming VK message is already archived. Alert the master
            // and acknowledge the client instead of silently losing the lead.
            try {
              const owners = await db()`select owner_telegram_user_id from public.tm_studios where id=${cfg.studio_id}::uuid limit 1`;
              const clients = await db()`select full_name from public.tm_clients where studio_id=${cfg.studio_id}::uuid and vk_user_id=${vkUserId} limit 1`;
              const owner = Number(owners?.[0]?.owner_telegram_user_id || 0);
              const clientName = String(clients?.[0]?.full_name || ("VK ID " + vkUserId));
              if (owner) {
                await sendTelegram(owner,
                  "⚠️ НЕОБРАБОТАННОЕ СООБЩЕНИЕ VK\\n\\nКлиент: " + clientName +
                  "\\nСообщение: " + textBody.slice(0,1200) +
                  "\\n\\nИИ временно недоступен. Ответьте клиенту вручную: https://vk.com/im?sel=" + peerId +
                  "\\nПричина: " + reason.slice(0,180));
              } else {
                console.error("VK_FALLBACK_MASTER_ID_MISSING",JSON.stringify({studioId:String(cfg.studio_id),peerId}));
              }
            } catch (notifyError) {
              console.error("VK_FALLBACK_MASTER_NOTIFY_FAILED",String(notifyError).slice(0,300));
            }
            // Honest client acknowledgement on AI/runtime failure. This does not claim
            // that the master has already taken over; the Telegram alert is independent.
            try {
              // Deterministic backup consultant: continue discovery without an LLM.
              // Read archived client messages so already supplied answers are not requested again.
              const prior = await db().unsafe(
                "select direction,message_text,attachments from private.ramzes_vk_messages m where studio_id=$1::uuid and community_id=$2 and peer_id=$3 and sent_at >= coalesce((select max(g.sent_at) from private.ramzes_vk_messages g where g.studio_id=$1::uuid and g.community_id=$2 and g.peer_id=$3 and g.direction='inbound' and lower(coalesce(g.message_text,'')) ~ '(^|[[:space:][:punct:]])(привет|здравствуйте|добрый день|добрый вечер|хочу тату|хочу сделать тату)'), now()-interval '2 hours') order by sent_at desc limit 40",
                [String(cfg.studio_id),String(groupId),peerId]
              );
              const clientText = (prior || []).filter((x:any)=>String(x.direction)==="inbound").map((x:any)=>String(x.message_text||"")).reverse().join(" ").toLowerCase();
              const combinedText = (clientText+" "+String(textBody||"")).toLowerCase();
              // Use the last real bot message to interpret short answers and prevent asking the same field twice.
              const lastBotText = String((prior || []).find((x:any)=>String(x.direction)==="outbound")?.message_text || "").toLowerCase();
              const backupFirstReply = !(prior || []).some((x:any)=>String(x.direction)==="outbound");
              const lastAskedSize = /(размер|сколько сантиметр|в сантиметрах)/i.test(lastBotText);
              const bareNumber = /^\s*\d{1,3}(?:[.,]\d+)?\s*$/.test(String(textBody||""));
              // Preserve numeric size answers from earlier turns even after the bot has moved on to reference/style questions.
              const chronologicalPrior = [...(prior || [])].reverse();
              let previousOutbound = "";
              let historicalBareSize = false;
              for (const item of chronologicalPrior as any[]) {
                const direction = String(item.direction || "");
                const body = String(item.message_text || "").trim();
                if (direction === "outbound") previousOutbound = body;
                else if (direction === "inbound" && /^\d{1,3}(?:[.,]\d+)?$/.test(body) && /(размер|сколько сантиметр|в сантиметрах)/i.test(previousOutbound)) historicalBareSize = true;
              }
              const bareSizeAnswer = (lastAskedSize && bareNumber) || historicalBareSize;
              const bodyLocationLabels=extractBodyLocations(combinedText);
              const hasPlacement = bodyLocationLabels.length > 0;
              const hasSize = /\b\d{1,3}(?:[.,]\d+)?\s*(?:см|сантиметр)/i.test(combinedText) || bareSizeAnswer || /(?:на всю спину|вся спина|по всей спине|на всю грудь|вся грудь|на всю руку|вся рука|полный рукав|на всю ногу|вся нога|на всю голень)/i.test(combinedText);
              const hasStyle = /(график|реализм|акварел|олдскул|неотрад|традиш|минимализм|минималистич|японск|дотворк|лайнворк|мультяш|комич|детализир|мрачн|карикатур|объ[её]мн|ч[её]ткие контур|нежн|лаконичн|контурн|мягк)/i.test(combinedText);
              const hasColor = /(ч[её]рно.?бел|ч[её]б|цветн|в цвете)/i.test(combinedText);
              const hasTiming = /(срочно|как можно скорее|в ближайш|на следующ|в декабр|в январ|в феврале|в марте|в апреле|в мае|в июне|в июле|в августе|в сентябре|в октябре|в ноябре|в течение месяца|через месяц|через неделю|на следующей неделе|пока не знаю|не определил)/i.test(combinedText);
              const imageReceived = (attachmentData||[]).some((x:any)=>String(x?.type||"")==="photo" || (String(x?.type||"")==="doc" && /^(jpg|jpeg|png|webp|gif|heic|bmp)$/i.test(String(x?.doc?.ext||""))));
              const referenceLinkPattern = /(https?:|pin\.it|pinterest\.|instagram\.com)/i;
              const referenceInHistory = (prior||[]).some((x:any)=>String(x.direction)==="inbound" && (referenceLinkPattern.test(String(x.message_text||"")) || (Array.isArray(x.attachments) && x.attachments.some((a:any)=>String(a?.type||"")==="photo" || (String(a?.type||"")==="doc" && /^(jpg|jpeg|png|webp|gif|heic|bmp)$/i.test(String(a?.doc?.ext||"")))))));
              const currentClientMessage=String(textBody||"").trim().toLowerCase();
              const hasReference = imageReceived || referenceInHistory || referenceLinkPattern.test(String(textBody||""));
              const explicitMaster = /(позови мастера|хочу поговорить с мастером|соедини с мастером|жалоб|претензи|болит|воспал|аллерги|беремен|несовершеннолет)/i.test(String(textBody||""));
              const motifPattern=/зме(?:я|и|ю|ей|е|ями)|медвед\\w*|волк\\w*|лис(?:а|ы|у|ой|е)|птиц\\w*|голуб(?:ь|я|ю|ем|е|и|ей|ями)|ор[её]л\\w*|ласточк\\w*|ворон\\w*|акул\\w*|крокодил\\w*|дельфин\\w*|кит\\w*|роз(?:а|ы|у|ой|е|ами)|пион\\w*|орхиде\\w*|архиде\\w*|тюльпан\\w*|лист(?:ья|ьев|у|ом|е|ы|ок|очк\\w*)/i;
              const detectedMotif=String(currentClientMessage.match(motifPattern)?.[0]||combinedText.match(motifPattern)?.[0]||"").toLowerCase();
              let fallbackReply = "";
              let fallbackHandoff = false;
              if (backupFirstReply && /^(?:привет|здравствуй(?:те)?|доброе утро|добрый день|добрый вечер)[!,.…\\s—-]*$/i.test(currentClientMessage)) {
                fallbackReply="Здравствуйте! 😊 Рады знакомству. Какую татуировку хотели бы сделать — уже есть идея или пока подбираете вариант?";
              } else if (backupFirstReply && /мне вас посоветовали|вас посоветовали|посоветовали к вам|по рекомендации/i.test(currentClientMessage)) {
                fallbackReply="Очень приятно, спасибо за рекомендацию! 😊 Расскажите, какую татуировку планируете — уже есть задумка или поможем определиться?";
              } else if (backupFirstReply && /^(?:а\\s+)?подскажите[.!?,\\s]*$/i.test(currentClientMessage)) {
                fallbackReply="Конечно, подскажу! 😊 Что именно хотелось бы узнать или какую татуировку планируете?";
              } else if (backupFirstReply && /^(?:хочу тату(?:ировку)?|хочу сделать тату)[.!?,\\s]*$/i.test(currentClientMessage)) {
                fallbackReply="С удовольствием помогу! 😊 Что хотелось бы изобразить — персонажа, животное, символ, надпись или что-то своё?";
              } else if (explicitMaster) {
                fallbackReply = "Понял. Передаю диалог мастеру, он подключится и ответит лично.";
                fallbackHandoff = true;
              } else if (/^(надпись|текст|фраза)$/.test(currentClientMessage) && /(что хотелось бы изобразить|какую татуировку планируете|животное, символ, надпись)/i.test(lastBotText)) {
                fallbackReply = "Понял, рассматриваешь надпись. Это будет одно слово, фраза, имя или дата?";
              } else if (currentClientMessage === "слово" && /(одно слово|какой текст|какой текст хочешь)/i.test(lastBotText)) {
                fallbackReply = "Понял, будет одно слово. Напиши само слово — можно пока без окончательного выбора шрифта. Если ещё не определился с текстом, расскажи, какой смысл или идею хочешь передать.";
              } else if (!hasPlacement) fallbackReply = detectedMotif ? "Понял, идея — «"+detectedMotif+"». На каком участке тела хочешь разместить татуировку?" : "На каком участке тела хочешь сделать татуировку?";
              else if (!hasSize) fallbackReply = "Понял! Какой примерно размер татуировки рассматриваешь — в сантиметрах?";
              else if (!hasStyle && /(не разбираюсь в стилях|не разбираюсь со стилями|не знаю (?:стиль|какой стиль|какие стили)|не знаю названий стилей|не понимаю в стилях|не определил(?:ся|ась) со стилем|подскажи (?:со стилем|какой стиль)|помоги (?:мне )?выбрать стиль)/i.test(combinedText)) {
                fallbackReply = /корол[ья].{0,20}артур|артур/i.test(combinedText)
                  ? "Ничего страшного, помогу выбрать 😊 Для короля Артура подойдут разные решения: реализм — король в доспехах с мечом и объёмными деталями; графика — контрастный образ с гербами и орнаментами; художественная композиция — атмосферный фон и выразительные акценты. Какой образ тебе ближе: реалистичный или более графичный?"
                  : /(ч[её]рно.?бел|ч[её]б|только ч[её]рн|без цвета)/i.test(combinedText)
                  ? "Ничего страшного, помогу определиться 😊 Для твоей идеи можно рассмотреть графику — чёткие контуры; реализм — объём и детали; или лаконичную композицию. Какой характер изображения тебе ближе?"
                  : "Ничего страшного, помогу определиться 😊 Для твоей идеи можно сравнить графику — чёткие контуры и контраст; реализм — объём и детали; акварель — мягкие цветовые переходы. Какой характер изображения тебе ближе?";
              }
              else if (!hasStyle) fallbackReply = "В каком стиле хочешь эту работу — графика, реализм, акварель или что-то другое?";
              else if (!hasColor) fallbackReply = "Хочешь чёрно-белую татуировку или цветную?";
              else if (!hasTiming) fallbackReply = "Когда примерно планируешь сделать татуировку?";
              else {
                fallbackReply = "Отлично, основные пожелания уже понятны 😊 Есть ли у тебя пример изображения или референс? Можно прислать его сюда, а если примера нет — поможем разработать индивидуальную композицию.";
                fallbackHandoff = false;
              }
              // Final duplicate-question guard: if this field was just asked, advance to the next missing field.
              const questionKind = (value:string) => {
                const v=String(value||"").toLowerCase();
                if (/(на каком участке|где именно|на какой части тела)/i.test(v)) return "placement";
                if (/(какой.*размер|размер.*тату|в сантиметр)/i.test(v)) return "size";
                if (/(какой.*стил|в каком стиле|вариант.*ближе)/i.test(v)) return "style";
                if (/(ч[её]рно-бел|цветн)/i.test(v)) return "color";
                if (/(когда.*планиру|к какому времени|по срокам)/i.test(v)) return "timing";
                if (/(референс|пример изображения|картинк)/i.test(v)) return "reference";
                return "";
              };
              const previousQuestion=questionKind(lastBotText);
              const currentQuestion=questionKind(fallbackReply);
              if (hasReference && currentQuestion==="reference") {
                if (!hasTiming) fallbackReply="Отлично, референс уже получил! Когда примерно планируешь сделать татуировку?";
                else { fallbackReply="Понял, референс уже получил. Передаю собранную информацию мастеру для продолжения консультации."; fallbackHandoff=true; }
              }
              if (previousQuestion && currentQuestion===previousQuestion) {
                if (!hasPlacement) fallbackReply="На каком участке тела хочешь сделать татуировку?";
                else if (!hasSize) fallbackReply="Какой примерно размер татуировки рассматриваешь — в сантиметрах?";
                else if (!hasStyle) fallbackReply="Могу предложить несколько подходящих вариантов стиля под твою идею. Что хочешь изобразить?";
                else if (!hasColor) fallbackReply="Хочешь чёрно-белую татуировку или цветную?";
                else if (!hasTiming) fallbackReply="Когда примерно планируешь сделать татуировку?";
                else if (!hasReference) fallbackReply="Есть ли у тебя референс или пример изображения?";
                else { fallbackReply="Понял, референс уже получил. Передаю собранную информацию мастеру для продолжения консультации."; fallbackHandoff=true; }
                if (questionKind(fallbackReply)===previousQuestion) {
                  if (!hasPlacement) fallbackReply="На каком участке тела хочешь сделать татуировку?";
                  else if (!hasSize) fallbackReply="Какой примерно размер рассматриваешь? Если работа на всю зону, можешь так и написать — например, «на всю спину».";
                  else if (!hasStyle) fallbackReply="Давай подберём стиль вместе. Что для тебя важнее: реалистичные детали, чёткая графика или более мягкая художественная подача?";
                  else if (!hasColor) fallbackReply="Хочешь чёрно-белую работу или с цветными элементами?";
                  else if (!hasTiming) fallbackReply="Когда примерно планируешь сделать татуировку?";
                  else if (!hasReference) fallbackReply="Есть ли пример или референс? Если нет — ничего страшного, поможем придумать композицию.";
                  else { fallbackReply="Спасибо, основные пожелания собраны. Могу помочь обсудить композицию и следующий шаг — хочешь сначала консультацию по эскизу или обсудим запись?"; fallbackHandoff=false; }
                }
              }
              // СЛОВАРЬ ПОПУЛЯРНЫХ СЮЖЕТОВ: распознавай и сохраняй как идею татуировки названия животных, птиц, морских животных, цветов и листьев, включая формы и падежи: змея; медведь; волк; лиса; птицы; голубь; орёл/орел; ласточка; ворона; акула; крокодил; дельфин; кит; роза/розы; пион/пионы; орхидея/орхидеи (также ошибочное «архидеи»); тюльпан/тюльпаны; лист/листья. Не путай голубя с цветом «голубой»: учитывай контекст. Не заменяй и не теряй названный клиентом мотив. Если клиент перечисляет несколько мотивов, сохраняй все. После распознавания уточняй следующий неизвестный параметр, обычно место нанесения, а не проси назвать сюжет повторно.
              // Sales-aware deterministic fallback: interpret the latest answer in context.
              // Never invent prices, claim calendar access, or pretend a booking was created.
              
              const fullSleeve=/полный рукав|на всю руку|вся рука|от плеча до запястья|плечо.{0,30}запяст/i.test(combinedText);
              const fullLeg=/на всю ногу|вся нога|полная нога|обе ноги|две ноги/i.test(combinedText);

              const asksPriceNow=/(сколько.*стоит|сколько.*будет стоить|какая.*цена|цен[ауы]|стоимость|прайс|ценник|во сколько обойд)/i.test(currentClientMessage);
              const asksAvailability=/(свободн.{0,20}(?:даты|дата|время|окна)|какие даты|когда можно записаться|есть ли места|ближайш.{0,20}(?:дата|время|запись)|на какой день есть)/i.test(currentClientMessage);
              const asksBooking=/(хочу записаться|давай запис|запишите меня|забронируй|бронирую|готов забронировать|хочу забронировать)/i.test(currentClientMessage);
              const explicitBW=/(ч[её]рно.?бел|ч[её]б|полностью ч[её]рн)/i.test(combinedText);
              const assistantAskedColor=/(ч[её]рно.?бел.{0,45}или.{0,45}цвет|цвет.{0,45}или.{0,45}ч[её]рно.?бел|цветн.{0,25}(?:элемент|акцент)|цветн.{0,25}работ)/i.test(lastBotText);
              const noAccent=/^(нет|неа|без цвета|полностью ч[её]рно.?белая?)([.!?,\s]|$)/i.test(currentClientMessage) || /цветные элементы не нужны|никаких цветных|без цветных элементов|не добавля(?:ть|ем) цвет/i.test(currentClientMessage);
              const yesAccent=/^(да|ага|угу|конечно|давай|будут)([.!?,\s]|$)/i.test(currentClientMessage);
              const concreteAccent=/(красн|ж[её]лт|син|голуб|зел[её]н|фиолет|оранж|розов).{0,30}(?:глаз|элемент|детал|акцент)|(?:глаз|элемент|детал|акцент).{0,30}(красн|ж[её]лт|син|голуб|зел[её]н|фиолет|оранж|розов)/i.test(currentClientMessage);
              if (asksBooking) {
                fallbackReply="Отлично, давай перейдём к записи. Передаю мастеру собранные пожелания: он проверит свободное время и подтвердит дату. Бронирование даты и времени — 1 000 ₽; после согласования реквизитов нужно будет прислать чек.";
                fallbackHandoff=true;
              } else if (asksAvailability) {
                fallbackReply="Сейчас передам мастеру запрос по свободным датам. Он сверит расписание и предложит только действительно свободное время.";
                fallbackHandoff=true;
              } else if (asksPriceNow) {
                fallbackReply="Стоимость зависит от размера, места, сложности композиции и детализации. Не хочу называть сумму наугад. Если референса пока нет — ничего страшного, помогу определиться с идеей и стилем. Что примерно хотелось бы изобразить?";
                fallbackHandoff=false;
              } else if (explicitBW && assistantAskedColor && noAccent) {
                fallbackReply="Понял, фиксирую полностью чёрно-белое исполнение, без цветных деталей. Какой сюжет или элементы обязательно должны быть в композиции?";
                fallbackHandoff=false;
              } else if (explicitBW && assistantAskedColor && yesAccent) {
                fallbackReply="Отлично! Основа будет чёрно-белой. Какие именно детали хочешь выделить цветом — например, глаза дракона, огонь или отдельные элементы?";
                fallbackHandoff=false;
              } else if (explicitBW && assistantAskedColor && concreteAccent) {
                fallbackReply="Понял: основа чёрно-белая, цвет добавим только в указанные детали. Что ещё важно учесть в сюжете или композиции?";
                fallbackHandoff=false;
              } else if ((fullSleeve || fullLeg) && lastAskedSize && !bareNumber) {
                fallbackReply=fullSleeve?"Для полного рукава не нужно измерять всё в сантиметрах. Давай уточним саму идею: какой сюжет или образы хочешь объединить в рукав?":"Для всей ноги не нужно измерять всю зону в сантиметрах. Давай уточним саму идею: какой сюжет или образы хочешь разместить?";
                fallbackHandoff=false;
              } else if (/(не разбираюсь|не знаю.*стил|помоги.*стил|подскажи.*стил)/i.test(currentClientMessage) && !hasStyle) {
                fallbackReply="Ничего страшного, помогу выбрать. Для твоей идеи можно рассмотреть графику — чёткие контуры и контраст; реализм — объём и детали; акварель — мягкие цветовые переходы; blackwork — плотные чёрные заливки. Что ближе: чёткая графика, реалистичные детали или мягкая художественная подача?";
                fallbackHandoff=false;
              }
              // Greet once at the beginning of a new dialogue, after all fallback guards have finalized the reply.
              if (backupFirstReply) {
                fallbackReply = fallbackReply.replace(/^(?:(?:привет(?:ствую)?|здравствуйте|доброе утро|добрый день|добрый вечер)[!,.…\s—-]*)+/i,"").trim();
                fallbackReply = "Привет! Рад помочь с идеей татуировки 😊 " + fallbackReply;
              }
              if (imageReceived && !/^классная идея/i.test(fallbackReply)) fallbackReply = "Классная идея! 🔥 "+fallbackReply;
              if (fallbackHandoff) {
                await db().unsafe("insert into private.ramzes_vk_takeover_state(studio_id,community_id,peer_id,state,updated_at) values($1::uuid,$2,$3,'master',now()) on conflict(studio_id,community_id,peer_id) do update set state='master',updated_at=now()",[String(cfg.studio_id),String(groupId),peerId]);
              }
              const ackId = await sendVk(String(cfg.studio_id),peerId,fallbackReply);
              await db().unsafe(
                "insert into private.ramzes_vk_messages(studio_id,community_id,peer_id,vk_message_id,from_id,direction,message_text,sent_at,attachments,raw_metadata) values($1::uuid,$2,$3,$4,$5,'outbound',$6,now(),'[]'::jsonb,$7::jsonb) on conflict(studio_id,community_id,peer_id,vk_message_id) do nothing",
                [String(cfg.studio_id),String(groupId),peerId,Number(ackId),-Math.abs(Number(groupId)),fallbackReply,JSON.stringify({source:"ramzes_deterministic_backup",in_reply_to:messageId,reason:reason.slice(0,160)})]
              );
              console.warn("VK_DETERMINISTIC_BACKUP_REPLY_SENT",JSON.stringify({peerId,messageId,ackId,handoff:fallbackHandoff,imageReceived}));
              if (fallbackHandoff) {
                try {
                  const owners = await db().unsafe("select owner_telegram_user_id from public.tm_studios where id=$1::uuid limit 1",[String(cfg.studio_id)]);
                  const owner = Number(owners?.[0]?.owner_telegram_user_id||0);
                  if (owner) {
                    const controls = await ramzesTakeoverKeyboard(String(cfg.studio_id),String(groupId),peerId);
                    await sendTelegram(owner,"🟡 РЕЗЕРВНЫЙ БОТ ПЕРЕДАЛ ДИАЛОГ МАСТЕРУ\nКлиент VK ID: "+vkUserId+"\nСобранные ответы: "+combinedText.slice(-1200)+"\n\nИИ приостановлен. Диалог: https://vk.com/im?sel="+peerId,controls);
                  }
                } catch (notifyFallbackError) { console.error("VK_BACKUP_HANDOFF_NOTIFY_FAILED",String(notifyFallbackError).slice(0,220)); }
              }
            } catch (ackError) {
              console.error("VK_CLIENT_TECHNICAL_ACK_FAILED",JSON.stringify({peerId,messageId,reason:String(ackError).slice(0,220)}));
            }
          }
        }
      } catch (archiveError) {
        console.error("RAMZES_VK_ARCHIVE_WRITE_FAILED", String(archiveError).slice(0,300));
      }
    }
  }
  const respond = async (message:string) => {
    if (isTextButton) {
      try {
        await sendVk(String(cfg.studio_id),vkUserId,message);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        // VK_901 is a permanent recipient-permission restriction, not a server outage.
        // Do not fail the Callback API delivery or cause repeated VK retries for it.
        if (reason.startsWith("VK_901:")) {
          console.warn("VK_REPLY_NOT_ALLOWED", JSON.stringify({ vkUserId, reason }));
          return;
        }
        throw error;
      }
    } else {
      await safeAnswerVkEvent(String(cfg.studio_id),event,message);
    }
  };

  if (isTextButton && incomingText && !actionRaw && !textAction && vkUserId) {
    const clients = await db()`select id,full_name,studio_id from public.tm_clients where studio_id=${cfg.studio_id}::uuid and vk_user_id=${vkUserId} limit 1`;
    if (clients.length) {
      const client = clients[0];
      const recent = await db()`select message_type,sent_at from public.tm_client_message_queue where client_id=${client.id}::uuid and status='sent' and message_type in ('review','correction_reminder','return_reminder') order by sent_at desc limit 1`;
      if (recent.length && recent[0].sent_at && Date.now()-new Date(recent[0].sent_at).getTime() < 30*24*60*60*1000) {
        const owners = await db()`select owner_telegram_user_id from public.tm_studios where id=${cfg.studio_id}::uuid limit 1`;
        const owner = Number(owners[0]?.owner_telegram_user_id || 0);
        if (owner) await sendTelegram(owner,"💬 ОТВЕТ КЛИЕНТА НА ПОСЛЕСЕАНСНОЕ СООБЩЕНИЕ\n\nКлиент: "+String(client.full_name||"Клиент")+"\nКанал: VK\nСообщение: "+incomingText.slice(0,1500)+"\n\nПоследний контакт: "+String(recent[0].message_type));
        await respond("Спасибо, что ответили! 🖤 Я передал ваше сообщение мастеру. Если после заживления захочется что-то подправить, можем обсудить коррекцию. Мастер свяжется с вами.");
        return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
      }
    }
  }

  // Callback API sends text-keyboard clicks as message_new. If payload is absent,
  // resolve only when there is exactly one active appointment matching this action.
  if (!appointmentId && isTextButton && action && vkUserId) {
    const pending = await db()`select a.id from public.tm_appointments a
      join public.tm_clients c on c.id=a.client_id and c.studio_id=a.studio_id
      where a.studio_id=${cfg.studio_id}::uuid and c.vk_user_id=${vkUserId}
        and (
          (${action}='confirm' and a.status='pending' and a.client_confirmation_required=true)
          or (${action} in ('visit_confirm','reschedule','cancel') and a.status='confirmed')
          or (${action} in ('reschedule_accept','reschedule_reject') and a.status='reschedule_pending')
        )
      order by a.created_at desc limit 2`;
    if (pending.length === 1) appointmentId = String(pending[0].id);
    else if (pending.length > 1) {
      await respond("У вас несколько активных записей. Откройте личный кабинет и выберите нужную запись.");
      return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
    }
  }
  console.log("VK_MESSAGE_EVENT_RECEIVED", JSON.stringify({
    hasEventId:!!eventId, hasAppointmentId:!!appointmentId, action,
    vkUserId, peerId, eventId, appointmentId, payloadType:typeof payload
  }));
  if (!appointmentId || !vkUserId || !eventId || !["confirm","visit_confirm","reschedule","cancel","reschedule_accept","reschedule_reject"].includes(action)) {
    // Ordinary incoming client messages belong to the AI conversation flow,
    // not to the appointment-action parser. Never answer them with a false error.
    const inboundFreeText = isTextButton && Number(event.from_id || 0) > 0 &&
      Number(event.out || 0) !== 1 && !actionRaw && !textAction;
    if (inboundFreeText) {
      console.log("VK_FREE_TEXT_HANDLED_BY_CHAT_FLOW",JSON.stringify({peerId,vkUserId,eventId}));
      return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
    }
    if (eventId && vkUserId > 0 && peerId > 0) await respond("Не удалось распознать действие. Напишите мастеру.");
    return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
  }

  const found = await db()`select a.id,a.status,a.studio_id,a.client_id,a.client_confirmation_required,a.client_name,a.requested_date,a.requested_time,a.proposed_date,a.proposed_time,a.proposal_note,a.proposal_previous_status,c.vk_user_id,s.owner_telegram_user_id
    from public.tm_appointments a
    join public.tm_clients c on c.id=a.client_id and c.studio_id=a.studio_id
    join public.tm_studios s on s.id=a.studio_id
    where a.id=${appointmentId}::uuid and a.studio_id=${cfg.studio_id}::uuid limit 1`;
  console.log("VK_APPOINTMENT_ACTOR_CHECK",JSON.stringify({appointmentId,vkUserId,storedVkUserId:found.length?Number(found[0].vk_user_id):null,appointmentFound:!!found.length}));
  if (!found.length || Number(found[0].vk_user_id) !== vkUserId) {
    await respond("Эта кнопка не относится к вашей записи.");
    console.log("VK_MESSAGE_EVENT_NOT_MATCHED", JSON.stringify({appointmentFound:!!found.length,userMatched:!!found.length && Number(found[0].vk_user_id)===vkUserId}));
    return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
  }
  const ap = found[0];
  if (action === "reschedule_accept" || action === "reschedule_reject") {
    if (String(ap.status) !== "reschedule_pending" || !ap.proposed_date || !ap.proposed_time) {
      await respond("Это предложение переноса уже неактуально.");
      return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
    }
    const accepted = action === "reschedule_accept";
    const restoredStatus = String(ap.proposal_previous_status || "confirmed");
    const updated = accepted
      ? await db()`update public.tm_appointments
          set requested_date=proposed_date,requested_time=proposed_time,
              status=${restoredStatus},reschedule_count=reschedule_count+1,
              proposed_date=null,proposed_time=null,proposal_note=null,proposal_previous_status=null,
              updated_at=now()
          where id=${appointmentId}::uuid and studio_id=${cfg.studio_id}::uuid
            and client_id=${ap.client_id}::uuid and status='reschedule_pending'
          returning id,requested_date,requested_time,status`
      : await db()`update public.tm_appointments
          set status=${restoredStatus},proposed_date=null,proposed_time=null,
              proposal_note=null,proposal_previous_status=null,updated_at=now()
          where id=${appointmentId}::uuid and studio_id=${cfg.studio_id}::uuid
            and client_id=${ap.client_id}::uuid and status='reschedule_pending'
          returning id,requested_date,requested_time,status`;
    if (!updated.length) {
      await respond("Статус записи уже изменился. Напишите мастеру, если нужна помощь.");
      return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
    }
    const masterText = accepted
      ? "✅ Клиент согласился на перенос записи.\n\nКлиент: " + String(ap.client_name || "Клиент") +
        "\nНовая дата: " + formatAppointmentDate(ap.proposed_date) +
        "\nВремя: " + String(ap.proposed_time || "").slice(0,5)
      : "❌ Клиент отклонил предложение переноса.\n\nКлиент: " + String(ap.client_name || "Клиент") +
        "\nПредложенная дата: " + formatAppointmentDate(ap.proposed_date) +
        "\nВремя: " + String(ap.proposed_time || "").slice(0,5);
    if (ap.owner_telegram_user_id) {
      try { await sendTelegram(Number(ap.owner_telegram_user_id),masterText); }
      catch(err) {
        console.error("VK_RESCHEDULE_RESPONSE_MASTER_NOTIFY_FAILED",String(err));
        await db()`insert into public.tm_client_message_queue
          (message_type,studio_id,target_type,target_id,telegram_user_id,scheduled_at,channel,status,message_text,idempotency_key)
          values ('master_reschedule_response',${cfg.studio_id}::uuid,'appointment',${appointmentId}::uuid,
            ${Number(ap.owner_telegram_user_id)},now(),'telegram','queued',${masterText},
            ${"master-reschedule-response:"+appointmentId+":"+(accepted?"accepted":"rejected")})
          on conflict (idempotency_key) do nothing`;
      }
    }
    const finalDate = formatAppointmentDate(updated[0].requested_date);
    const finalTime = String(updated[0].requested_time || "").slice(0,5);
    await respond(accepted
      ? "Ваша запись перенесена на " + finalDate + " в " + finalTime + "."
      : "Предложение переноса отклонено. Ваша запись остаётся на " + finalDate + " в " + finalTime + ".");
    console.log("VK_RESCHEDULE_PROPOSAL_RESPONSE",JSON.stringify({appointmentId,accepted,updated:true}));
    return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
  }
  if (action === "visit_confirm") {
    if (String(ap.status) !== "confirmed") {
      await respond("Эта запись уже не активна. Напишите мастеру.");
      return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
    }
    const idempotencyKey = "vk-visit-confirm:" + appointmentId + ":" + vkUserId;
    const confirmationText = "Клиент подтвердил, что придёт на сеанс: " + String(ap.client_name || "Клиент") +
      " · " + String(ap.requested_date || "") + " в " + String(ap.requested_time || "").slice(0,5);
    const claim = await db()`insert into public.tm_notification_log
      (studio_id,client_id,appointment_id,channel,event_type,status,recipient_id,message_text,idempotency_key)
      values (${cfg.studio_id}::uuid,${ap.client_id}::uuid,${appointmentId}::uuid,'vk','visit_confirmed','processing',${String(vkUserId)},${confirmationText},${idempotencyKey})
      on conflict do nothing returning id`;
    if (!claim.length) {
      await respond("Вы уже подтвердили этот визит.");
      return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
    }
    let delivered = true;
    if (ap.owner_telegram_user_id) {
      try {
        await sendTelegram(Number(ap.owner_telegram_user_id),"✅ КЛИЕНТ ПОДТВЕРДИЛ ВИЗИТ\n\n" + confirmationText);
      } catch (err) {
        delivered = false;
        console.error("VK_VISIT_CONFIRM_MASTER_NOTIFICATION_FAILED",String(err));
      }
    }
    await db()`update public.tm_notification_log set status=${delivered ? "sent" : "failed"},
      error_code=${delivered ? null : "MASTER_TELEGRAM_DELIVERY_FAILED"},
      error_message=${delivered ? null : "VK visit confirmation accepted, but Telegram notification failed"}
      where id=${claim[0].id}::uuid`;
    await respond(delivered ? "Спасибо! Визит подтверждён, мастер получил уведомление." : "Визит подтверждён, но уведомление мастеру не доставлено.");
    console.log("VK_VISIT_CONFIRM_RESULT",JSON.stringify({appointmentId,notifiedMaster:delivered}));
    return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
  }
  if (action === "confirm") {
    if (["pending","confirmed"].includes(String(ap.status))) {
      const changed = await db()`update public.tm_appointments set status='confirmed',client_confirmation_required=false,client_confirmation_channel='vk',updated_at=now()
        where id=${appointmentId}::uuid and studio_id=${cfg.studio_id}::uuid and client_id=${ap.client_id}
          and status in ('pending','confirmed') and client_confirmation_required is distinct from false
        returning id`;
      let masterQueued = false;
      if (changed.length && ap.owner_telegram_user_id) {
        const masterText = "✅ Клиент подтвердил запись\n\n" +
          "Клиент: " + String(ap.client_name || "Клиент") +
          "\nДата: " + formatAppointmentDate(ap.requested_date) +
          "\nВремя: " + String(ap.requested_time || "").slice(0,5);
        try {
          await sendTelegram(Number(ap.owner_telegram_user_id), masterText);
        } catch (err) {
          try {
            await db()`insert into public.tm_client_message_queue(message_type,studio_id,client_id,target_type,target_id,telegram_user_id,scheduled_at,channel,status,message_text,idempotency_key)
              values ('master_vk_booking_confirmation',${cfg.studio_id}::uuid,null,'appointment',${appointmentId}::uuid,${Number(ap.owner_telegram_user_id)},now(),'telegram','queued',${masterText},${"master-vk-booking-confirm:"+appointmentId})
              on conflict (idempotency_key) do nothing`;
            masterQueued = true;
            console.warn("VK_MASTER_CONFIRM_NOTIFICATION_QUEUED", JSON.stringify({appointmentId}));
          } catch (queueError) {
            console.error("VK_MASTER_CONFIRM_NOTIFICATION_FAILED", String(err), String(queueError));
          }
        }
      }
      const message = changed.length ? (masterQueued ? "Запись подтверждена! Уведомление мастеру поставлено в очередь." : "Запись подтверждена!") : ap.client_confirmation_required === false ? "Запись уже подтверждена." : "Статус записи уже изменился.";
      await respond(message);
      console.log("VK_APPOINTMENT_CONFIRM_RESULT", JSON.stringify({appointmentId,updated:changed.length>0}));
      return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
    }
    await respond("Эту запись уже нельзя подтвердить.");
    return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
  }
  if (!["pending","confirmed"].includes(String(ap.status))) {
    await respond("Эту запись уже нельзя перенести или отменить через сообщение.");
    return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
  }
  const actionName = action === "reschedule" ? "reschedule_requested" : "cancellation_requested";
  const actionRows = await db()`insert into public.tm_appointment_client_actions
    (studio_id,appointment_id,client_id,vk_user_id,action,vk_event_id)
    values (${cfg.studio_id}::uuid,${appointmentId}::uuid,${ap.client_id}::uuid,${vkUserId},${actionName},${eventId})
    on conflict (vk_event_id) do nothing returning id`;
  if (actionRows.length && ap.owner_telegram_user_id) {
    const label = action === "reschedule" ? "перенос" : "отмену";
    await db()`insert into public.tm_client_message_queue
      (message_type,studio_id,client_id,target_type,target_id,telegram_user_id,scheduled_at,channel,status,message_text,idempotency_key)
      values (${actionName},${cfg.studio_id}::uuid,${ap.client_id}::uuid,'appointment',${appointmentId}::uuid,
        ${ap.owner_telegram_user_id},now(),'telegram','queued',
        ${"Клиент запросил "+label+" записи в VK. Откройте TATTOO MANAGER и обработайте запрос."},
        ${"vk-action:"+eventId}) on conflict do nothing`;
  }
  await respond(action === "reschedule" ? "Запрос на перенос отправлен мастеру." : "Запрос на отмену отправлен мастеру.");
  console.log("VK_APPOINTMENT_ACTION_RECORDED", JSON.stringify({appointmentId,action,inserted:actionRows.length>0}));
  return new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
}
function normalizeVkAttachments(...sources:any[]):any[] {
 const out:any[]=[];
 const visit=(v:any,depth=0)=>{
  if(v==null||depth>5)return;
  if(typeof v==="string"){try{visit(JSON.parse(v),depth+1);}catch{}return;}
  if(Array.isArray(v)){for(const x of v)visit(x,depth+1);return;}
  if(typeof v!=="object")return;
  if(typeof v.type==="string" && (v.photo||v.doc||v.video||v.audio||v.link||v.sticker||v.type==="photo"||v.type==="doc")){out.push(v);return;}
  for(const k of ["attachments","items","items_list","attachment"]) if(v[k]!==undefined)visit(v[k],depth+1);
 };
 for(const v of sources)visit(v);
 return out;
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:cors});
  if (req.method === "GET") {
    try {
      const url=new URL(req.url);
      if (url.searchParams.get("control")!=="dialog") return out({error:"UNKNOWN_CONTROL"},404);
      const token=String(url.searchParams.get("token")||"");
      if (!/^[a-f0-9]{64}$/i.test(token)) return out({error:"INVALID_CONTROL_TOKEN"},400);
      const tokenHash=await sha256Hex(token);
      const changed=await db()`with claimed as (
        update private.ramzes_vk_takeover_tokens set used_at=now()
        where token_hash=${tokenHash} and expires_at>now()
        returning studio_id,community_id,peer_id,desired_state
      )
      insert into private.ramzes_vk_takeover_state(studio_id,community_id,peer_id,state,updated_at)
      select studio_id,community_id,peer_id,desired_state,now() from claimed
      on conflict(studio_id,community_id,peer_id)
      do update set state=excluded.state,updated_at=now()
      returning state,peer_id,studio_id,community_id`;
      if (!changed.length) {
        const html = "<!doctype html><html lang=\"ru\"><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Ссылка недействительна</title></head><body style=\"font:16px system-ui;padding:28px;background:#111;color:#fff\"><h2>Ссылка недействительна</h2><p>Ссылка уже использована или срок её действия истёк.</p><p>Откройте последнее уведомление RAMZES в Telegram.</p></body></html>";
        return new Response(new TextEncoder().encode(html), {status:410,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
      }
      const masterMode=String(changed[0].state)==="master";
      await db()`update public.tm_ai_leads set master_takeover=${masterMode},ai_mode=${masterMode?"paused":"auto"},updated_at=now() where studio_id=${changed[0].studio_id}::uuid and source_channel='vk' and external_thread_id=${String(changed[0].peer_id||"")}`;
      // After successfully restoring AI, return the user to the exact VK conversation.
      // VK universal link opens the installed app when the OS supports app-link handling.
      if (!masterMode) {
        // VK's im selector needs the user's VK ID, not necessarily the API peer_id
        // (community conversations can use a composite peer_id such as 2000000000+chat_id).
        const conversation = await db()`select vk_user_id from private.ramzes_vk_conversations
          where studio_id=${changed[0].studio_id}::uuid
            and community_id=${String(changed[0].community_id||"")}
            and peer_id=${Number(changed[0].peer_id||0)}
          limit 1`;
        const vkUserId = Number(conversation?.[0]?.vk_user_id || changed[0].peer_id || 0);
        const vkConversationUrl = "https://vk.com/im?sel=" + encodeURIComponent(String(vkUserId));
        console.log("RAMZES_VK_AI_RESUMED_REDIRECT", JSON.stringify({peerId:String(changed[0].peer_id||""),vkUserId,destination:"vk_conversation"}));
        return new Response(null, {status:302, headers:{"Location":vkConversationUrl,"Cache-Control":"no-store"}});
      }
      const title=masterMode?"Диалог передан мастеру":"ИИ снова отвечает клиенту";
      const detail=masterMode?"Автоответы RAMZES для этого диалога приостановлены.":"RAMZES продолжит диалог с сохранением переписки.";
      // Encode all user-facing Russian text as HTML numeric entities. This keeps the confirmation page readable even if an intermediary mis-decodes UTF-8 bytes.
      const toHtmlEntities=(value:string)=>Array.from(value).map(ch=>{const cp=ch.codePointAt(0)||0;return cp<128?ch:"&#"+cp+";";}).join("");
      const safeTitle=toHtmlEntities(title);
      const safeDetail=toHtmlEntities(detail);
      const html = "<!doctype html><html lang=\"ru\"><head><meta charset=\"utf-8\"><meta http-equiv=\"Content-Type\" content=\"text/html; charset=utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>"+safeTitle+"</title></head><body style=\"font:16px system-ui;padding:28px;background:#111;color:#fff\"><main><h2>"+safeTitle+"</h2><p>"+safeDetail+"</p><p>&#1052;&#1086;&#1078;&#1085;&#1086; &#1074;&#1077;&#1088;&#1085;&#1091;&#1090;&#1100;&#1089;&#1103; &#1074; Telegram.</p></main></body></html>";
      return new Response(html, {status:200,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});

    } catch (e) {
      console.error("RAMZES_VK_TAKEOVER_LINK_FAILED",String(e).slice(0,200));
      return out({error:"CONTROL_LINK_FAILED"},500);
    }
  }
  if (req.method !== "POST") return out({error:"METHOD_NOT_ALLOWED"},405);
  try {
    const body = await req.json();
    if (body.group_id) return await handleVkCallback(body);
    if (body.action === "process_due") {
      const cronSecrets = await db()`select decrypted_secret from vault.decrypted_secrets where name='tm_task_reminder_cron_secret' limit 1`;
      const expected = String(cronSecrets?.[0]?.decrypted_secret || "");
      if (!expected || req.headers.get("x-cron-secret") !== expected) return out({error:"CRON_UNAUTHORIZED"},401);
      await db()`update public.tm_client_message_queue set status='cancelled',last_error='Expired: more than 2 hours overdue',updated_at=now() where status='queued' and scheduled_at < now()-interval '2 hours'`;
      const due = await db()`select id,studio_id,client_id,telegram_user_id,channel,message_text,message_type,target_type,target_id,attempt_count from public.tm_client_message_queue where status='queued' and scheduled_at<=now() and scheduled_at>=now()-interval '2 hours' order by scheduled_at asc limit 50`;
      const results = [];
      for (const item of due) {
        const claimed = await db()`update public.tm_client_message_queue set status='sending',attempt_count=attempt_count+1,updated_at=now() where id=${item.id}::uuid and status='queued' returning id`;
        if (!claimed.length) continue;
        let messageText = String(item.message_text || "").trim();
        try {
          if (item.client_id) {
            const recipientGuard = await db()`select is_blacklisted,notifications_enabled from public.tm_clients where id=${item.client_id}::uuid and studio_id=${item.studio_id}::uuid limit 1`;
            const guard = recipientGuard[0];
            if (guard?.is_blacklisted === true || guard?.notifications_enabled === false) {
              const reason = guard?.is_blacklisted === true ? "Client is blacklisted" : "Client notifications disabled";
              await db()`update public.tm_client_message_queue set status='cancelled',last_error=${reason},updated_at=now() where id=${item.id}::uuid and status='sending'`;
              continue;
            }
          }
          messageText = String(item.message_text || "").trim();
          messageText = messageText.replace(/\\\r?\n/g, "\n").replace(/\\n/g, "\n").replace(/\\r/g, "\n");
          let followupClient:any = null;
          if (["review","correction_reminder","return_reminder"].includes(String(item.message_type))) {
            const clientRows = await db()`select id,full_name,return_reminders_enabled,review_requests_enabled,notifications_enabled,preferred_notification_channel,telegram_user_id,vk_user_id from public.tm_clients where id=${item.client_id}::uuid and studio_id=${item.studio_id}::uuid limit 1`;
            followupClient = clientRows[0] || null;
            if (item.message_type === "review" && followupClient?.review_requests_enabled === false) {
              await db()`update public.tm_client_message_queue set status='cancelled',last_error='Review requests disabled for this client',updated_at=now() where id=${item.id}::uuid and status='sending'`;
              continue;
            }
            if (!followupClient || followupClient.notifications_enabled !== true) throw new Error("CLIENT_NOTIFICATIONS_DISABLED");
            if (item.message_type === "return_reminder" && followupClient.return_reminders_enabled === false) throw new Error("RETURN_REMINDERS_DISABLED");
            const name = String(followupClient.full_name || "друг").split(/\s+/)[0];
            if (!messageText && item.message_type === "review") messageText = "🖤 " + name + ", прошло две недели после сеанса. Как зажила татуировка? Всё ли хорошо с результатом? Если удобно, можете прислать фото — посмотрю. Если потребуется коррекция после заживления, обсудим её вместе. Я на связи!";
            else if (!messageText && item.message_type === "correction_reminder") messageText = "🖤 " + name + ", привет! Хотел узнать, как сейчас выглядит татуировка и всё ли тебя устраивает. Если хочется что-то подправить после заживления, напиши — обсудим коррекцию. Если всё отлично, буду рад увидеть фото результата!";
            else if (!messageText && item.message_type === "return_reminder") {
              const sentCount = await db()`select count(*)::int as n from public.tm_client_message_queue where client_id=${item.client_id}::uuid and message_type='return_reminder' and status='sent'`;
              const cycle = Number(sentCount?.[0]?.n || 0) + 1;
              const openings = ["Как твоя татуировка, всё ли нравится?","Давно не общались — как поживает твоя татуировка?","Как сейчас выглядит наша работа? Буду рад узнать, как она зажила.","Привет! Как татуировка спустя время, всё ли хорошо с результатом?"];
              const invitation = cycle === 1 ? "Если давно думал(а) о новой татуировке или продолжении проекта, можем обсудить идею и подобрать время." : "Если появилось желание дополнить работу, начать новый проект или обсудить идею — напиши, буду рад помочь.";
              messageText = "🖤 " + name + ", привет! " + openings[(cycle-1)%openings.length] + "\n\n" + invitation + "\n\nЕсли сейчас не до новых татуировок — всё в порядке. Я просто хотел узнать, как дела.";
            }
            if (item.message_type === "return_reminder") {
              const source = await db()`select created_at from public.tm_appointments where id=${item.target_id}::uuid and studio_id=${item.studio_id}::uuid limit 1`;
              if (source?.[0]?.created_at) {
                const newer = await db()`select id from public.tm_appointments where studio_id=${item.studio_id}::uuid and client_id=${item.client_id}::uuid and created_at>${source[0].created_at}::timestamptz and status not in ('cancelled','declined') limit 1`;
                if (newer?.length) throw new Error("CLIENT_HAS_NEWER_APPOINTMENT");
              }
            }
          }
          if (!messageText && item.message_type === "completion_consult_0") {
            const fallbackClient = await db()`select full_name from public.tm_clients where id=${item.client_id}::uuid and studio_id=${item.studio_id}::uuid limit 1`;
            const fallbackName = String(fallbackClient[0]?.full_name || "друг");
            messageText = "🖤 Спасибо за встречу!\\n\\n" + fallbackName + ", спасибо, что нашли время на консультацию у RAMZES · Tattoo Artist. Если появятся вопросы или будете готовы обсудить следующий шаг, напишите мастеру в ответ на это сообщение. Хорошего дня!";
          }
          if (!messageText) throw new Error("MESSAGE_TEXT_MISSING");
          let providerId = "";
          let recipientId = String(item.telegram_user_id || "");
          let deliveryChannel = String(item.channel || "telegram");
          const clientMessage = !!item.client_id && !String(item.message_type||"").startsWith("master_") && !["reschedule_requested","cancellation_requested"].includes(String(item.message_type||""));
          let clientRecord:any = null;
          if (clientMessage) {
            const clientRows = await db()`select telegram_user_id,vk_user_id,preferred_notification_channel,notifications_enabled from public.tm_clients where id=${item.client_id}::uuid and studio_id=${item.studio_id}::uuid limit 1`;
            clientRecord = clientRows[0] || null;
            if (!clientRecord || clientRecord.notifications_enabled !== true) throw new Error("CLIENT_NOTIFICATIONS_DISABLED");
            deliveryChannel = String(clientRecord.preferred_notification_channel || "telegram");
            if (deliveryChannel === "none") throw new Error("CLIENT_NOTIFICATIONS_DISABLED");
          }
          if (deliveryChannel === "vk") {
            const c = clientRecord ? [clientRecord] : await db()`select vk_user_id from public.tm_clients where id=${item.client_id}::uuid and studio_id=${item.studio_id}::uuid`;
            if (!c.length || !c[0].vk_user_id) {
              throw new Error("VK_CLIENT_ID_MISSING");
            } else {
            recipientId = String(c[0].vk_user_id);
            const appointmentId = item.target_type === "appointment" ? String(item.target_id || "") : "";
            const keyboard = appointmentId && item.message_type === "booking_reschedule_proposal" ? {
              inline: true,
              buttons: [
                [{ action: { type: "text", label: "Да, подтверждаю", payload: JSON.stringify({ action: "accept_reschedule", appointment_id: appointmentId }) }, color: "positive" }],
                [{ action: { type: "text", label: "Отклонить", payload: JSON.stringify({ action: "reject_reschedule", appointment_id: appointmentId }) }, color: "negative" }]
              ]
            } : item.message_type === "booking_created" && appointmentId ? {
              inline: true,
              buttons: [
                [{ action: { type: "text", label: "Подтвердить запись", payload: JSON.stringify({ action: "confirm", appointment_id: appointmentId }) }, color: "positive" }],
                [{ action: { type: "text", label: "Перенести запись", payload: JSON.stringify({ action: "reschedule", appointment_id: appointmentId }) }, color: "primary" }],
                [{ action: { type: "text", label: "Отменить запись", payload: JSON.stringify({ action: "cancel", appointment_id: appointmentId }) }, color: "negative" }]
              ]
            } : undefined;
            if (item.message_type === "booking_created") {
              messageText = messageText.replace(/Нажмите кнопку ниже[^.]*\.?/gi, "Нажмите кнопку ниже или ответьте сообщением: ПОДТВЕРДИТЬ. Для переноса напишите: ПЕРЕНЕСТИ. Для отмены: ОТМЕНИТЬ.");
            }
            try {
              providerId = await sendVk(String(item.studio_id),Number(c[0].vk_user_id),messageText,keyboard);
              await db()`insert into public.tm_notification_attempts(studio_id,queue_id,client_id,channel,recipient_id,attempt_number,status,provider_message_id) values (${item.studio_id},${item.id}::uuid,${item.client_id},'vk',${String(c[0].vk_user_id)},${Number(item.attempt_count||1)},'sent',${providerId})`;
            } catch (primaryError) {
              const primaryMessage=String(primaryError instanceof Error?primaryError.message:primaryError).slice(0,400);
              await db()`insert into public.tm_notification_attempts(studio_id,queue_id,client_id,channel,recipient_id,attempt_number,status,error_code,error_message) values (${item.studio_id},${item.id}::uuid,${item.client_id},'vk',${String(c[0].vk_user_id)},${Number(item.attempt_count||1)},'failed',${primaryMessage.split(":")[0]},${primaryMessage})`;
              throw primaryError;
            }
            }
          } else if (deliveryChannel === "telegram") {
            const chat = Number(clientRecord?.telegram_user_id || item.telegram_user_id);
            if (!chat) {
              throw new Error("TELEGRAM_CLIENT_ID_MISSING");
            } else {
            recipientId = String(chat);
            const appointmentId = item.target_type === "appointment" ? String(item.target_id || "") : "";
            const telegramKeyboard = item.message_type === "booking_created" && appointmentId ? {
              inline_keyboard: [
                [{ text: "Подтвердить запись", callback_data: "bc|" + appointmentId }],
                [{ text: "Перенести запись", callback_data: "vr|a|" + appointmentId }],
                [{ text: "Отменить запись", callback_data: "vx|a|" + appointmentId }]
              ]
            } : undefined;
            try {
              providerId = await sendTelegram(chat,messageText,telegramKeyboard);
              await db()`insert into public.tm_notification_attempts(studio_id,queue_id,client_id,channel,recipient_id,attempt_number,status,provider_message_id) values (${item.studio_id},${item.id}::uuid,${item.client_id},'telegram',${String(chat)},${Number(item.attempt_count||1)},'sent',${providerId})`;
            } catch(primaryError) {
              const primaryMessage=String(primaryError instanceof Error?primaryError.message:primaryError).slice(0,400);
              await db()`insert into public.tm_notification_attempts(studio_id,queue_id,client_id,channel,recipient_id,attempt_number,status,error_code,error_message) values (${item.studio_id},${item.id}::uuid,${item.client_id},'telegram',${String(chat)},${Number(item.attempt_count||1)},'failed',${primaryMessage.split(":")[0]},${primaryMessage})`;
              throw primaryError;
            }
            }
          } else {
            throw new Error("UNSUPPORTED_NOTIFICATION_CHANNEL");
          }
          await db()`update public.tm_client_message_queue set status='sent',sent_at=now(),last_error=null,updated_at=now() where id=${item.id}::uuid`;
          await db()`insert into public.tm_notification_log(studio_id,client_id,appointment_id,channel,event_type,status,recipient_id,message_text,provider_message_id,idempotency_key) values (${item.studio_id},${item.client_id},${item.target_type === "appointment" ? item.target_id : null},${deliveryChannel},${item.message_type},'sent',${recipientId},${messageText},${providerId},${"queue:"+item.id}) on conflict (idempotency_key) where idempotency_key is not null do update set channel=excluded.channel,status='sent',recipient_id=excluded.recipient_id,message_text=excluded.message_text,provider_message_id=excluded.provider_message_id,error_code=null,error_message=null,created_at=now()`;
          if (item.message_type === "return_reminder" && followupClient?.return_reminders_enabled !== false) {
            const nextDate = new Date(); nextDate.setUTCMonth(nextDate.getUTCMonth()+2); const nextAt = nextDate.toISOString();
            await db()`insert into public.tm_client_message_queue(message_type,studio_id,client_id,target_type,target_id,telegram_user_id,channel,scheduled_at,status)
              values ('return_reminder',${item.studio_id}::uuid,${item.client_id}::uuid,'appointment',${item.target_id}::uuid,${Number(followupClient?.telegram_user_id||0)},${deliveryChannel},${nextAt}::timestamptz,'queued')
              on conflict do nothing`;
          }
          results.push({id:item.id,status:"sent"});
        } catch (e) {
          const message = String(e instanceof Error ? e.message : e).slice(0,500);
          // VK_902 is a permanent recipient privacy restriction, not a transient delivery failure.
          // Try Telegram once when the client has a linked Telegram account; otherwise pause
          // notifications for this client to prevent repeated VK failures.
          if (/^VK_902\b/i.test(message)) {
            const fallbackRows = await db()`select telegram_user_id from public.tm_clients where id=${item.client_id}::uuid and studio_id=${item.studio_id}::uuid limit 1`;
            const fallbackTelegramId = Number(fallbackRows?.[0]?.telegram_user_id || 0);
            if (fallbackTelegramId) {
              try {
                const fallbackProviderId = await sendTelegram(fallbackTelegramId, messageText);
                await db()`update public.tm_clients set preferred_notification_channel='telegram',updated_at=now() where id=${item.client_id}::uuid and studio_id=${item.studio_id}::uuid`;
                await db()`update public.tm_client_message_queue set status='sent',sent_at=now(),last_error=null,updated_at=now() where id=${item.id}::uuid`;
                await db()`insert into public.tm_notification_attempts(studio_id,queue_id,client_id,channel,recipient_id,attempt_number,status,provider_message_id) values (${item.studio_id},${item.id}::uuid,${item.client_id},'telegram',${String(fallbackTelegramId)},${Number(item.attempt_count||1)},'sent',${fallbackProviderId})`;
                await db()`insert into public.tm_notification_log(studio_id,client_id,appointment_id,channel,event_type,status,recipient_id,message_text,provider_message_id,idempotency_key) values (${item.studio_id},${item.client_id},${item.target_type === "appointment" ? item.target_id : null},'telegram',${item.message_type},'sent',${String(fallbackTelegramId)},${messageText},${fallbackProviderId},${"queue:"+item.id}) on conflict (idempotency_key) where idempotency_key is not null do update set channel='telegram',status='sent',recipient_id=excluded.recipient_id,message_text=excluded.message_text,provider_message_id=excluded.provider_message_id,error_code=null,error_message=null,created_at=now()`;
                results.push({id:item.id,status:"sent",fallback:"telegram"});
                continue;
              } catch (fallbackError) {
                console.error("VK_902_TELEGRAM_FALLBACK_FAILED",String(fallbackError).slice(0,250));
              }
            }
            await db()`update public.tm_clients set notifications_enabled=false,updated_at=now() where id=${item.client_id}::uuid and studio_id=${item.studio_id}::uuid`;
            const blockedMessage = message + " (уведомления приостановлены: Telegram не привязан или недоступен)";
            await db()`update public.tm_client_message_queue set status='failed',last_error=${blockedMessage},updated_at=now() where id=${item.id}::uuid`;
            await db()`update public.tm_notification_log set error_message=${blockedMessage},updated_at=now() where idempotency_key=${"queue:"+item.id}`;
            results.push({id:item.id,status:"failed",error:blockedMessage,notifications_paused:true});
            continue;
          }
          const transient = /(?:429|5\d\d|546|TIMEOUT|timed? out|temporar|fetch failed|ECONN|NETWORK)/i.test(message);
          const attemptNo = Number(item.attempt_count || 1);
          const retry = transient && attemptNo < 3;
          const retryDelay = attemptNo === 1 ? 1 : 5;
          if (retry) {
            await db()`update public.tm_client_message_queue set status='queued',scheduled_at=now()+(${retryDelay} * interval '1 minute'),last_error=${message},updated_at=now() where id=${item.id}::uuid`;
            await db()`insert into public.tm_notification_attempts(studio_id,queue_id,client_id,channel,recipient_id,attempt_number,status,error_code,error_message) values (${item.studio_id},${item.id}::uuid,${item.client_id},${item.channel || "telegram"},${String(item.telegram_user_id || "")},${attemptNo},'retry_scheduled',${message.split(":")[0]},${message})`;
            results.push({id:item.id,status:"retry_scheduled",retry_in_minutes:retryDelay,error:message});
          } else {
            await db()`update public.tm_client_message_queue set status='failed',last_error=${message},updated_at=now() where id=${item.id}::uuid`;
            const [log] = await db()`insert into public.tm_notification_log(studio_id,client_id,appointment_id,channel,event_type,status,recipient_id,message_text,error_code,error_message,idempotency_key) values (${item.studio_id},${item.client_id},${item.target_type === "appointment" ? item.target_id : null},${item.channel || "telegram"},${item.message_type},'failed',${String(item.telegram_user_id || "")},${item.message_text || ""},${message.split(":")[0]},${message},${"queue:"+item.id}) on conflict do nothing returning id`;
            await db()`insert into public.tm_notification_attempts(studio_id,notification_log_id,queue_id,client_id,channel,recipient_id,attempt_number,status,error_code,error_message) values (${item.studio_id},${log?.id || null},${item.id}::uuid,${item.client_id},${item.channel || "telegram"},${String(item.telegram_user_id || "")},${attemptNo},'failed',${message.split(":")[0]},${message})`;
            try {
              const owners = await db()`select s.owner_telegram_user_id,coalesce(c.full_name,(select st.full_name from public.tm_student_lessons sl join public.tm_students st on st.id=sl.student_id and st.studio_id=sl.studio_id where sl.id=${item.target_id}::uuid and sl.studio_id=${item.studio_id}::uuid limit 1)) as full_name from public.tm_studios s left join public.tm_clients c on c.id=${item.client_id}::uuid where s.id=${item.studio_id}::uuid limit 1`;
              const owner = Number(owners?.[0]?.owner_telegram_user_id || 0);
              const recipientLabel = String(item.target_type || "") === "student_lesson" ? "Ученик" : "Клиент";
              if (owner) await sendTelegram(owner,"⚠️ Не удалось доставить сообщение.\n"+recipientLabel+": "+String(owners[0]?.full_name || "не указан")+"\nТип: "+String(item.message_type || "уведомление")+"\nПопыток: "+attemptNo+"\nОшибка: "+message.slice(0,220));
            } catch (masterNotifyError) { console.error("MASTER_DELIVERY_FAILURE_ALERT_FAILED",String(masterNotifyError).slice(0,200)); }
            results.push({id:item.id,status:"failed",error:message,master_notified:true});
          }
        }
      }
      return out({ok:true,processed:results.length,results});
    }

    const user = await telegramUser(req.headers.get("x-telegram-init-data") || "");
    const own = await db()`select id from public.tm_studios where owner_telegram_user_id=${user.id} limit 1`;
    if (!own.length) return out({error:"MASTER_NOT_LINKED"},403);
    const studioId = String(own[0].id);

    if (body.action === "vk_community_analytics") {
      const period = ["day","week","month"].includes(String(body.period||"month")) ? String(body.period||"month") : "month";
      const days = period === "day" ? 1 : period === "week" ? 7 : 30;
      const credentials = await vkCredentials(studioId);
      const api = async (method:string, params:Record<string,string>) => {
        const query = new URLSearchParams({...params,access_token:credentials.token,v:"5.199"});
        const response = await fetch("https://api.vk.com/method/"+method+"?"+query.toString());
        const payload = await response.json().catch(()=>({}));
        if (!response.ok || payload.error) throw new Error("VK_API_"+String(payload.error?.error_code||response.status)+":"+String(payload.error?.error_msg||"request failed"));
        return payload.response;
      };
      let currentMembers:number|null = null;
      let communityName = "";
      try {
        const group = await api("groups.getById",{group_id:credentials.communityId,fields:"members_count"});
        const item = Array.isArray(group) ? group[0] : group?.groups?.[0] || group;
        currentMembers = Number.isFinite(Number(item?.members_count)) ? Number(item.members_count) : null;
        communityName = String(item?.name||"");
      } catch (e) { console.warn("VK_ANALYTICS_MEMBER_COUNT_FAILED",String(e).slice(0,180)); }
      const events = await db()`select id,event_id,event_type,vk_user_id,join_type,event_at,first_name,last_name,profile_url
        from public.tm_vk_membership_events
        where studio_id=${studioId}::uuid and community_id=${credentials.communityId}
          and event_at >= now() - (${days}::text || ' days')::interval
        order by event_at desc limit 500`;
      const ids = [...new Set(events.map((x:any)=>Number(x.vk_user_id)).filter((x:number)=>Number.isSafeInteger(x)&&x>0))];
      const missing = ids.filter((id:number)=>!events.some((x:any)=>Number(x.vk_user_id)===id&&x.first_name));
      const names = new Map<number,any>();
      for(let offset=0;offset<missing.length;offset+=100){
        try {
          const users = await api("users.get",{user_ids:missing.slice(offset,offset+100).join(","),fields:"screen_name"});
          for(const u of (Array.isArray(users)?users:[])) names.set(Number(u.id),u);
        } catch(e) { console.warn("VK_ANALYTICS_USER_LOOKUP_FAILED",String(e).slice(0,160)); }
      }
      for(const [id,u] of names){
        await db()`update public.tm_vk_membership_events set first_name=${String(u.first_name||"")},last_name=${String(u.last_name||"")},profile_url=${u.screen_name ? "https://vk.com/"+String(u.screen_name) : "https://vk.com/id"+id}
          where studio_id=${studioId}::uuid and community_id=${credentials.communityId} and vk_user_id=${id} and (first_name is null or first_name='')`;
      }
      const enriched = events.map((e:any)=>{
        const u=names.get(Number(e.vk_user_id));
        return {...e,first_name:e.first_name||u?.first_name||"",last_name:e.last_name||u?.last_name||"",profile_url:e.profile_url||(u?.screen_name?"https://vk.com/"+u.screen_name:"https://vk.com/id"+e.vk_user_id)};
      });
      const totals = await db()`select count(*) filter(where event_type='group_join')::int as joined,
        count(*) filter(where event_type='group_leave')::int as left_count
        from public.tm_vk_membership_events where studio_id=${studioId}::uuid and community_id=${credentials.communityId}
        and event_at >= now() - (${days}::text || ' days')::interval`;
      const byDay = await db()`select to_char((event_at at time zone 'Europe/Moscow')::date,'YYYY-MM-DD') as day,
        count(*) filter(where event_type='group_join')::int as joined,
        count(*) filter(where event_type='group_leave')::int as left_count
        from public.tm_vk_membership_events where studio_id=${studioId}::uuid and community_id=${credentials.communityId}
        and event_at >= now() - (${days}::text || ' days')::interval
        group by (event_at at time zone 'Europe/Moscow')::date order by (event_at at time zone 'Europe/Moscow')::date`;
      const joined=Number(totals?.[0]?.joined||0), leftCount=Number(totals?.[0]?.left_count||0);
      return out({ok:true,period,days,community_id:credentials.communityId,community_name:communityName,current_members:currentMembers,
        joined,left:leftCount,net:joined-leftCount,by_day:byDay,events:enriched,
        attribution_note:"VK Callback API может передать join_type (способ вступления), но не гарантирует рекламный источник/UTM. Источник рекламы показывается только при наличии отдельной подтверждённой метки."});
    }

    if (body.action === "save_vk_callback_secret") {
      const callbackSecret = String(body.secret || "").trim();
      if (callbackSecret.length < 8 || callbackSecret.length > 256) {
        return out({error:"VK_CALLBACK_SECRET_LENGTH_INVALID"},400);
      }
      const communities = await db()`select community_id from private.tm_social_vk_communities
        where studio_id=${studioId}::uuid and status='connected' order by created_at desc limit 1`;
      if (!communities.length) return out({error:"VK_COMMUNITY_NOT_CONNECTED"},409);
      const communityId = String(communities[0].community_id);
      const configs = await db()`select id from private.tm_vk_callback_config
        where studio_id=${studioId}::uuid and community_id=${communityId} and enabled=true limit 1`;
      if (!configs.length) return out({error:"VK_CALLBACK_NOT_INITIALIZED"},409);
      const secretHash = await sha256Hex(callbackSecret);
      await db()`update private.tm_vk_callback_config
        set secret_sha256=${secretHash},updated_at=now()
        where studio_id=${studioId}::uuid and community_id=${communityId} and enabled=true`;
      console.log("VK_CALLBACK_SECRET_UPDATED",JSON.stringify({studio_id:studioId,community_id:communityId}));
      return out({ok:true,saved:true,community_id:communityId});
    }

    if (body.action === "setup_vk_callback") {
      const communities = await db()`select community_id from private.tm_social_vk_communities
        where studio_id=${studioId}::uuid and status='connected' order by created_at desc limit 1`;
      if (!communities.length) return out({error:"VK_COMMUNITY_NOT_CONNECTED"},409);
      const communityId = String(communities[0].community_id);
      const callbackSecret = randomHex(32);
      const confirmationCode = randomHex(12);
      const secretHash = await sha256Hex(callbackSecret);
      await db()`insert into private.tm_vk_callback_config(studio_id,community_id,secret_sha256,confirmation_code,enabled,updated_at)
        values (${studioId}::uuid,${communityId},${secretHash},${confirmationCode},true,now())
        on conflict (studio_id,community_id) do update set secret_sha256=excluded.secret_sha256,
          confirmation_code=excluded.confirmation_code,enabled=true,updated_at=now()`;
      return out({ok:true,community_id:communityId,callback_url:"https://ndetzxmpkfqcbzftaxtv.supabase.co/functions/v1/tattoo-manager-notifications",secret:callbackSecret,confirmation_code:confirmationCode,api_version:"5.199"});
    }


    if (body.action === "resolve_vk_profile") {
      const rawUrl = String(body.vk_profile_url || "").trim();
      if (!rawUrl) return out({error:"VK_PROFILE_URL_REQUIRED"},400);
      let parsed: URL;
      try { parsed = new URL(rawUrl.startsWith("http") ? rawUrl : "https://" + rawUrl); } catch { return out({error:"INVALID_VK_PROFILE_URL"},400); }
      const host = parsed.hostname.toLowerCase().replace(/^www\\./,"");
      if (!["vk.com","vk.ru","m.vk.com"].includes(host)) return out({error:"VK_PROFILE_DOMAIN_NOT_ALLOWED"},400);
      const slug = decodeURIComponent(parsed.pathname.split("/").filter(Boolean)[0] || "").replace(/^@/,"");
      if (/^id[0-9]+$/i.test(slug)) return out({ok:true,vk_user_id:Number(slug.slice(2))});
      if (!slug) return out({error:"VK_PROFILE_SLUG_NOT_FOUND"},400);
      const {token} = await vkCredentials(studioId);
      const params = new URLSearchParams({user_ids:slug,access_token:token,v:"5.199"});
      const response = await fetch("https://api.vk.com/method/users.get?"+params.toString());
      const data = await response.json().catch(()=>({}));
      if (!response.ok || data.error || !data.response?.[0]?.id) return out({error:"VK_PROFILE_LOOKUP_FAILED",details:String(data.error?.error_msg || response.status)},422);
      return out({ok:true,vk_user_id:Number(data.response[0].id)});
    }

    if (body.action === "save_client_preferences") {
      const clientId = String(body.client_id || "");
      const requestedChannel = String(body.preferred_channel || "");
      const enabled = body.notifications_enabled !== false;
      const profileUrl = String(body.vk_profile_url || "").trim();
      const channel = profileUrl ? "vk" : (requestedChannel || "telegram");
      const returnRemindersEnabled = body.return_reminders_enabled === true;
      let vkId: number | null = null;
      if (profileUrl) {
        let parsed: URL;
        try { parsed = new URL(profileUrl.startsWith("http") ? profileUrl : "https://" + profileUrl); } catch { return out({error:"INVALID_VK_PROFILE_URL"},400); }
        const host = parsed.hostname.toLowerCase().replace(/^www\\./,"");
        if (!["vk.com","vk.ru","m.vk.com"].includes(host)) return out({error:"VK_PROFILE_DOMAIN_NOT_ALLOWED"},400);
        const slug = decodeURIComponent(parsed.pathname.split("/").filter(Boolean)[0] || "").replace(/^@/,"");
        if (/^id[0-9]+$/i.test(slug)) vkId = Number(slug.slice(2));
        else {
          if (!slug) return out({error:"VK_PROFILE_SLUG_NOT_FOUND"},400);
          const {token} = await vkCredentials(studioId);
          const params = new URLSearchParams({user_ids:slug,access_token:token,v:"5.199"});
          const response = await fetch("https://api.vk.com/method/users.get?"+params.toString());
          const data = await response.json().catch(()=>({}));
          if (!response.ok || data.error || !data.response?.[0]?.id) return out({error:"VK_PROFILE_LOOKUP_FAILED",details:String(data.error?.error_msg || response.status)},422);
          vkId = Number(data.response[0].id);
        }
      }
      if (!clientId || !["telegram","vk","none"].includes(channel)) return out({error:"INVALID_PREFERENCES"},400);
      if (vkId !== null && (!Number.isSafeInteger(vkId) || vkId <= 0)) return out({error:"INVALID_VK_USER_ID"},400);
      if (channel === "vk" && vkId === null) {
        const existing = await db()`select vk_user_id from public.tm_clients where id=${clientId}::uuid and studio_id=${studioId}::uuid limit 1`;
        if (!existing.length || !existing[0].vk_user_id) return out({error:"VK_USER_ID_MISSING",message:"Для уведомлений VK добавьте ссылку на профиль VK."},409);
      }
      const rows = await db()`update public.tm_clients set preferred_notification_channel=${channel},notifications_enabled=${enabled},return_reminders_enabled=${returnRemindersEnabled},vk_user_id=coalesce(${vkId},vk_user_id),vk_link=coalesce(${profileUrl || null},vk_link),updated_at=now() where id=${clientId}::uuid and studio_id=${studioId} returning id,preferred_notification_channel,notifications_enabled,return_reminders_enabled,vk_user_id,vk_link`;
      if (!rows.length) return out({error:"CLIENT_NOT_FOUND"},404);
      return out({ok:true,client:rows[0]});
    }

    if (body.action === "send") {
      const clientId = String(body.client_id || ""), eventType = String(body.event_type || "manual").slice(0,80);
      const message = String(body.message || "").trim().slice(0,3500);
      const idempotencyKey = String(body.idempotency_key || "").slice(0,180);
      if (!clientId || !message || !idempotencyKey) return out({error:"CLIENT_MESSAGE_AND_IDEMPOTENCY_KEY_REQUIRED"},400);
      const clients = await db()`select id,full_name,telegram_user_id,vk_user_id,preferred_notification_channel,notifications_enabled,is_blacklisted from public.tm_clients where id=${clientId}::uuid and studio_id=${studioId} limit 1`;
      if (!clients.length) return out({error:"CLIENT_NOT_FOUND"},404);
      const c = clients[0];
      if (c.is_blacklisted === true) return out({error:"CLIENT_BLACKLISTED"},409);
      if (!c.notifications_enabled || c.preferred_notification_channel === "none") return out({error:"CLIENT_NOTIFICATIONS_DISABLED"},409);
      const channel = String(c.preferred_notification_channel || "telegram");
      const recipient = channel === "vk" ? Number(c.vk_user_id || 0) : Number(c.telegram_user_id || 0);
      if (!recipient) return out({error:channel === "vk" ? "VK_USER_ID_MISSING" : "TELEGRAM_USER_ID_MISSING",fallback_available:channel !== "telegram" && !!c.telegram_user_id},409);
      const appointmentId = body.appointment_id ? String(body.appointment_id) : null;
      if (appointmentId) {
        const ap = await db()`select id from public.tm_appointments where id=${appointmentId}::uuid and studio_id=${studioId} and client_id=${clientId} limit 1`;
        if (!ap.length) return out({error:"APPOINTMENT_NOT_FOUND"},404);
      }
      const prior = await db()`select id,status,channel from public.tm_notification_log where idempotency_key=${idempotencyKey} limit 1`;
      if (prior.length) return out({ok:true,duplicate:true,notification:prior[0]});
      try {
        let deliveredChannel=channel,deliveredRecipient=recipient,providerId="";
        try {
          providerId=channel==="vk"?await sendVk(studioId,recipient,message):await sendTelegram(recipient,message);
          await db()`insert into public.tm_notification_attempts(studio_id,client_id,channel,recipient_id,attempt_number,status,provider_message_id) values (${studioId},${clientId},${channel},${String(recipient)},1,'sent',${providerId})`;
        } catch(primaryError) {
          const primaryMessage=String(primaryError instanceof Error?primaryError.message:primaryError).slice(0,400);
          await db()`insert into public.tm_notification_attempts(studio_id,client_id,channel,recipient_id,attempt_number,status,error_code,error_message) values (${studioId},${clientId},${channel},${String(recipient)},1,'failed',${primaryMessage.split(":")[0]},${primaryMessage})`;
          throw primaryError;
        }
        const [log] = await db()`insert into public.tm_notification_log(studio_id,client_id,appointment_id,channel,event_type,status,recipient_id,message_text,provider_message_id,idempotency_key) values (${studioId},${clientId},${appointmentId},${deliveredChannel},${eventType},'sent',${String(deliveredRecipient)},${message},${providerId},${idempotencyKey}) returning id,channel,status,created_at`;
        return out({ok:true,fallback:deliveredChannel!==channel,notification:log});
      } catch (e) {
        const error = String(e instanceof Error ? e.message : e).slice(0,500);
        const [log] = await db()`insert into public.tm_notification_log(studio_id,client_id,appointment_id,channel,event_type,status,recipient_id,message_text,error_code,error_message,idempotency_key) values (${studioId},${clientId},${appointmentId},${channel},${eventType},'failed',${String(recipient)},${message},${error.split(":")[0]},${error},${idempotencyKey}) on conflict (idempotency_key) where idempotency_key is not null do update set status='failed',error_message=excluded.error_message returning id,channel,status,created_at`;
        const retryQueue = await db()`insert into public.tm_client_message_queue(message_type,studio_id,client_id,target_type,target_id,telegram_user_id,channel,status,message_text,scheduled_at,attempt_count,idempotency_key)
          values (${eventType},${studioId}::uuid,${clientId}::uuid,${appointmentId ? "appointment" : "client"},${appointmentId || clientId}::uuid,${Number(c.telegram_user_id || 0)},${channel},'queued',${message},now(),0,${"notification-retry:"+idempotencyKey})
          on conflict (idempotency_key) do nothing returning id`;
        return out({ok:!!retryQueue?.length,error:"DELIVERY_FAILED_RETRY_QUEUED",details:error,fallback_available:channel === "vk" ? !!c.telegram_user_id : !!c.vk_user_id,queued:!!retryQueue?.length,queue_id:retryQueue?.[0]?.id||null,notification:log},retryQueue?.length?202:502);
      }
    }

    if (body.action === "center" || body.action === "history") {
      const clientId = body.client_id ? String(body.client_id) : null;
      const rows = clientId
        ? await db()`select id,client_id,appointment_id,channel,event_type,status,recipient_id,error_code,error_message,created_at,message_text from public.tm_notification_log where studio_id=${studioId} and client_id=${clientId}::uuid order by created_at desc limit 100`
        : await db()`select id,client_id,appointment_id,channel,event_type,status,recipient_id,error_code,error_message,created_at,message_text from public.tm_notification_log where studio_id=${studioId} order by created_at desc limit 100`;
      const queue = clientId
        ? await db()`select q.id,q.client_id,c.full_name,q.message_type,q.channel,q.status,q.scheduled_at,q.sent_at,q.attempt_count,q.last_error,q.message_text from public.tm_client_message_queue q left join public.tm_clients c on c.id=q.client_id where q.studio_id=${studioId} and q.client_id=${clientId}::uuid order by q.updated_at desc limit 100`
        : await db()`select q.id,q.client_id,c.full_name,q.message_type,q.channel,q.status,q.scheduled_at,q.sent_at,q.attempt_count,q.last_error,q.message_text from public.tm_client_message_queue q left join public.tm_clients c on c.id=q.client_id where q.studio_id=${studioId} order by q.updated_at desc limit 100`;
      const attempts = clientId
        ? await db()`select a.id,a.queue_id,a.client_id,a.channel,a.recipient_id,a.attempt_number,a.status,a.provider_message_id,a.error_code,a.error_message,a.attempted_at from public.tm_notification_attempts a where a.studio_id=${studioId} and a.client_id=${clientId}::uuid order by a.attempted_at desc limit 200`
        : await db()`select a.id,a.queue_id,a.client_id,a.channel,a.recipient_id,a.attempt_number,a.status,a.provider_message_id,a.error_code,a.error_message,a.attempted_at from public.tm_notification_attempts a where a.studio_id=${studioId} order by a.attempted_at desc limit 200`;
      return out({ok:true,notifications:rows,queue,attempts});
    }
    if (body.action === "delete_unsent") {
      const queueId=String(body.queue_id||"");
      if(!queueId) return out({error:"QUEUE_ID_REQUIRED"},400);
      const removed=await db()`delete from public.tm_client_message_queue where id=${queueId}::uuid and studio_id=${studioId}::uuid and status in ('queued','failed') returning id,status`;
      if(!removed.length) return out({error:"MESSAGE_NOT_DELETABLE",message:"Можно удалить только сообщения в очереди или с ошибкой. Отправляемые и отправленные сообщения не удаляются."},409);
      return out({ok:true,deleted:true,id:queueId,previous_status:removed[0].status});
    }
    if (body.action === "retry_failed") {
      const queueId=String(body.queue_id||"");
      if(!queueId) return out({error:"QUEUE_ID_REQUIRED"},400);
      const blocked=await db()`select id,last_error from public.tm_client_message_queue where id=${queueId}::uuid and studio_id=${studioId}::uuid and status='failed' limit 1`;
      if (/^VK_902\b/i.test(String(blocked?.[0]?.last_error||""))) return out({error:"VK_RECIPIENT_BLOCKED",message:"VK ограничил получение сообщений этим пользователем. Повторная отправка невозможна до изменения настроек приватности."},409);
      const retried=await db()`update public.tm_client_message_queue set status='queued',scheduled_at=now(),attempt_count=0,last_error=null,updated_at=now() where id=${queueId}::uuid and studio_id=${studioId}::uuid and status='failed' returning id`;
      if(!retried.length) return out({error:"FAILED_QUEUE_ITEM_NOT_FOUND"},404);
      return out({ok:true,queued:true,id:queueId});
    }
    return out({error:"UNKNOWN_ACTION"},400);
  } catch (e) {
    const message = String(e instanceof Error ? e.message : e);
    const status = message.includes("TELEGRAM_INIT_DATA") || message.includes("INVALID_TELEGRAM") ? 401 : 500;
    console.error("NOTIFICATION_FUNCTION_ERROR",message);
    return out({error:message.slice(0,300)},status);
  }
});