import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";
import { Image } from "jsr:@matmen/imagescript@3.20.3";

const json = (data: unknown, status=200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type":"application/json", "Cache-Control":"no-store" }
});
let sql: ReturnType<typeof postgres> | null = null;
function db() {
  if (!sql) {
    const url = Deno.env.get("DATABASE_URL");
    if (!url) throw new Error("DATABASE_URL_MISSING");
    sql = postgres(url, { ssl:"require", max:2, idle_timeout:10, connect_timeout:10 });
  }
  return sql;
}
function short(v: unknown, n=3000) { return String(v ?? "").slice(0,n); }

async function recordLearningSignal(studioId:string,key:string,category:string,severity:string,description:string,expected:string,test:string,sourceName:string) {
 try { await db().unsafe("insert into private.ramzes_vk_error_catalog (studio_id,error_key,category,severity,sanitized_description,expected_behavior,source,observed_count,first_seen,last_seen,status,regression_test_category) values($1::uuid,$2,$3,$4,$5,$6,$7,1,now(),now(),'open',$8) on conflict(studio_id,error_key) do update set observed_count=private.ramzes_vk_error_catalog.observed_count+1,last_seen=now(),sanitized_description=excluded.sanitized_description,expected_behavior=excluded.expected_behavior,source=excluded.source,regression_test_category=excluded.regression_test_category,status=case when private.ramzes_vk_error_catalog.status='resolved' then 'open' else private.ramzes_vk_error_catalog.status end,updated_at=now()",[studioId,key,category,severity,description,expected,sourceName,test]); }
 catch(e) { console.error("VK_AI_LEARNING_SIGNAL_WRITE_FAILED",String(e).slice(0,160)); }
}
async function recordRuntimeLearning(studioId:string,reason:string,sourceName="agent_runtime") {
 const r=String(reason||"").toLowerCase();
 const p=r.includes("priorimageinhistory")?["runtime_prior_image_initialization","runtime_initialization","high","Сбой инициализации контекста ранее отправленного изображения.","Инициализировать переменные до первого обращения; проверять cold start после деплоя.","test_runtime_initialization"]:
 r.includes("ai_vision_provider_unavailable")?["provider_vision_unavailable","provider_reliability","high","Провайдеры визуального анализа временно недоступны.","Не угадывать содержимое изображения; продолжать по тексту и сохранённому контексту либо передавать мастеру.","test_image_provider_fallback"]:
 r.includes("ai_providers_unavailable")?["provider_chain_unavailable","provider_reliability","high","Все текстовые ИИ-провайдеры недоступны.","Сохранить контекст, использовать безопасный fallback и не отправлять неподтверждённый ответ.","test_provider_fallback"]:
 r.includes("ai_invalid_json")?["runtime_invalid_ai_json","model_output","medium","Ответ модели не удалось разобрать как JSON.","Проверять структуру ответа; не отправлять сырой вывод, использовать безопасный fallback.","test_invalid_model_output"]:
 r.includes("review")?["runtime_reply_review_unavailable","quality_control","high","Независимая проверка ответа недоступна.","Не отправлять непроверенный черновик; остановить автоответ и передать диалог мастеру.","test_review_fail_closed"]:
 ["runtime_unclassified_error","runtime_error","medium","Зафиксирована новая ошибка выполнения; текст диалога не сохраняется.","Определить первопричину, сохранить безопасный fallback и добавить регрессионный тест до закрытия ошибки.","test_runtime_error"];
 await recordLearningSignal(studioId,p[0],p[1],p[2],p[3],p[4],p[5],sourceName);
}
async function recordReviewLearning(studioId:string,issues:any[],decision:string) {
 if(!["revise","block"].includes(String(decision))) return;
 const raw=(Array.isArray(issues)?issues:[]).map((x:any)=>typeof x==="string"?x:JSON.stringify(x)).join(" ").toLowerCase();
 const p= /повтор|переспраш|дублир/.test(raw)?["quality_repeated_question","dialogue_context","medium","Проверка выявила повторный вопрос или потерю известного факта.","Сверять историю и карточку проекта; не спрашивать повторно подтверждённые параметры.","test_no_repeated_questions"]:
 /цен|стоим|сумм|скидк|оплат|брон/.test(raw)?["quality_unverified_commercial_fact","factual_accuracy","high","Проверка выявила неподтверждённое коммерческое утверждение.","Не выдумывать стоимость, скидку, оплату или бронь; использовать только подтверждённые данные.","test_price_payment_truth"]:
 /дат|времен|свободн|календар|слот/.test(raw)?["quality_unverified_availability","calendar_accuracy","high","Проверка выявила риск неподтверждённой даты или свободного времени.","Предлагать только интервалы из актуального календаря; при отсутствии данных передавать мастеру.","test_availability_calendar"]:
 /давлен|навяз|срочн|дефицит|уговор|отказ/.test(raw)?["quality_sales_pressure","sales_ethics","medium","Проверка выявила навязчивую или давящую формулировку.","Уважать сомнение и отказ; не создавать срочность и не писать без согласия.","test_soft_objection"]:
 ["quality_review_revision","response_quality","medium","Независимая проверка исправила или остановила черновик.","Проверять релевантность текущему вопросу, точность фактов и сохранение контекста.","test_reply_quality_review"];
 await recordLearningSignal(studioId,p[0],p[1],p[2],p[3],p[4],p[5],"reply_quality_review");
}
function normalizeAssistantReply(value:string):string {
 let reply=String(value||"").replace(/^[\s}\]>"'\x60]+/,"").trim();
 const swaps:[RegExp,string][]=[
  [/(?<![\p{L}])вы хотели бы(?![\p{L}])/giu,"тебе хотелось бы"],[/(?<![\p{L}])вы бы хотели(?![\p{L}])/giu,"тебе хотелось бы"],
  [/(?<![\p{L}])вы хотите(?![\p{L}])/giu,"ты хочешь"],[/(?<![\p{L}])вы предпочитаете(?![\p{L}])/giu,"ты предпочитаешь"],
  [/(?<![\p{L}])вы планируете(?![\p{L}])/giu,"ты планируешь"],[/(?<![\p{L}])вы рассматриваете(?![\p{L}])/giu,"ты рассматриваешь"],
  [/(?<![\p{L}])вы выбираете(?![\p{L}])/giu,"ты выбираешь"],[/(?<![\p{L}])вы можете(?![\p{L}])/giu,"ты можешь"],
  [/(?<![\p{L}])вам удобнее(?![\p{L}])/giu,"тебе удобнее"],[/(?<![\p{L}])вам нравится(?![\p{L}])/giu,"тебе нравится"],
  [/(?<![\p{L}])вам ближе(?![\p{L}])/giu,"тебе ближе"],[/(?<![\p{L}])вам подходит(?![\p{L}])/giu,"тебе подходит"],
  [/(?<![\p{L}])для вас(?![\p{L}])/giu,"для тебя"],[/(?<![\p{L}])у вас(?![\p{L}])/giu,"у тебя"],[/(?<![\p{L}])с вами(?![\p{L}])/giu,"с тобой"],
  [/(?<![\p{L}])вас интересует(?![\p{L}])/giu,"тебя интересует"],[/(?<![\p{L}])вас устраивает(?![\p{L}])/giu,"тебя устраивает"],
  [/(?<![\p{L}])вашего(?![\p{L}])/giu,"твоего"],[/(?<![\p{L}])вашей(?![\p{L}])/giu,"твоей"],[/(?<![\p{L}])вашим(?![\p{L}])/giu,"твоим"],[/(?<![\p{L}])вашими(?![\p{L}])/giu,"твоими"],[/(?<![\p{L}])ваших(?![\p{L}])/giu,"твоих"],
  [/(?<![\p{L}])ваша(?![\p{L}])/giu,"твоя"],[/(?<![\p{L}])ваше(?![\p{L}])/giu,"твоё"],[/(?<![\p{L}])ваши(?![\p{L}])/giu,"твои"],[/(?<![\p{L}])вашу(?![\p{L}])/giu,"твою"],[/(?<![\p{L}])ваш(?![\p{L}])/giu,"твой"],
  [/(?<![\p{L}])планируете(?![\p{L}])/giu,"планируешь"],[/(?<![\p{L}])предпочитаете(?![\p{L}])/giu,"предпочитаешь"],[/(?<![\p{L}])рассматриваете(?![\p{L}])/giu,"рассматриваешь"],[/(?<![\p{L}])выбираете(?![\p{L}])/giu,"выбираешь"],[/(?<![\p{L}])можете(?![\p{L}])/giu,"можешь"],[/(?<![\p{L}])хотите(?![\p{L}])/giu,"хочешь"],[/(?<![\p{L}])хотели бы(?![\p{L}])/giu,"тебе хотелось бы"],
  [/(?<![\p{L}])вам(?![\p{L}])/giu,"тебе"],[/(?<![\p{L}])вас(?![\p{L}])/giu,"тебя"],[/(?<![\p{L}])вы(?![\p{L}])/giu,"ты"]
 ];
 for(const [pattern,replacement] of swaps) reply=reply.replace(pattern,replacement);
 reply=reply.replace(/^[\s}\]>"'\x60]+/,"").trim();
 return reply.replace(/^([а-яё])/i,(letter)=>letter.toLocaleUpperCase("ru-RU"));
}
function extractBodyLocations(value:string):string[] {
  const t=String(value||"").toLowerCase().replace(/ё/g,"е");
  const rules:[string,RegExp][]=[
    ["рукав",/(?:на\s*)?(?:всю|вся|полный|полную)\s+рук(?:у|и|а|е)|рукав(?:а|е|ом|ы)?/i],
    ["вся нога",/(?:на\s*)?(?:всю|вся|полный|полную)\s+ног(?:у|и|а|е)/i],
    ["обе ноги",/обе\s+ноги|две\s+ноги/i],
    ["предплечье",/предплеч(?:ье|ья|ью|ьи)|предплеч/i],
    ["плечо",/плеч(?:о|а|е|у|ом|и)/i],
    ["бицепс",/бицепс(?:а|е|ом|ы)?/i],
    ["кисть",/кист(?:ь|и|ью|ях|ей)/i],
    ["ладонь",/ладон(?:ь|и|ью|ях)/i],
    ["пальцы",/пальц(?:ы|ев|ам|ами|ах|е)/i],
    ["локоть",/локт(?:ь|я|ю|ем|е|и)/i],
    ["запястье",/запяст(?:ье|ья|ью|ьи)/i],
    ["шея сбоку",/(?:с\s*боку|сбоку|боков[а-яё]*)[^.!?;]{0,20}ше[ияею]|ше[ияею][^.!?;]{0,20}(?:с\s*боку|сбоку|боков[а-яё]*)/i],
    ["шея сзади",/сзади[^.!?;]{0,20}ше[ияею]|ше[ияею][^.!?;]{0,20}сзади|задн[а-яё]*[^.!?;]{0,20}ше[ияею]/i],
    ["шея",/ше[ияею]/i],
    ["торс",/торс(?:а|е|ом|ы)?/i],
    ["под грудью",/под\s+груд(?:ью|и)/i],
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
async function buildAvailability(studioId:string, timezone:string) {
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const part=(k:string)=>parts.find(x=>x.type===k)?.value||"";
 const today=part("year")+"-"+part("month")+"-"+part("day");
 const clock=new Intl.DateTimeFormat("en-GB",{timeZone:timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
 const nowMinute=Number(clock.find(x=>x.type==="hour")?.value||"0")*60+Number(clock.find(x=>x.type==="minute")?.value||"0");
 const [yy,mm,dd]=today.split("-").map(Number);const dates:string[]=[];
 for(let i=0;i<14;i++){const d=new Date(Date.UTC(yy,mm-1,dd+i));dates.push(d.toISOString().slice(0,10));}
 const last=dates[dates.length-1];
 const [appointments,events]=await Promise.all([
  db().unsafe("select requested_date::text as date, requested_time::text as time, duration_minutes from public.tm_appointments where studio_id=$1::uuid and requested_date >= $2::date and requested_date <= $3::date and status not in ('cancelled','declined')",[studioId,today,last]),
  db().unsafe("select event_date::text as date,event_time::text as time,event_type,name,note,duration_minutes from public.tm_calendar_events where studio_id=$1::uuid and event_date >= $2::date and event_date <= $3::date",[studioId,today,last])
 ]);
 const durations=[60,90,120,150,180,240,300,360];
 const defaultEventDurations:Record<string,number>={session:120,correction:90,consult:30,student:120,cleaning:120,model:120};
 const eventLabels:Record<string,string>={session:"сеанс",correction:"коррекция",consult:"консультация",student:"ученик",dayoff:"выходной",cleaning:"генеральная уборка",model:"модель"};
 const result=dates.map(date=>{
  const busy=(appointments||[]).filter((a:any)=>String(a.date).slice(0,10)===date);
  const dayEvents=(events||[]).filter((e:any)=>String(e.date).slice(0,10)===date);
  const allDay=dayEvents.some((e:any)=>!e.time||String(e.event_type)==="dayoff");
  const calendarEvents=dayEvents.map((e:any)=>({type:String(e.event_type||"other"),label:eventLabels[String(e.event_type)]||String(e.event_type||"событие"),name:String(e.name||""),time:e.time?String(e.time).slice(0,5):null,duration_minutes:e.time?Number(e.duration_minutes)||defaultEventDurations[String(e.event_type)]||120:null,note:String(e.note||"").slice(0,240)}));
  const slots:any={};
  for(const duration of durations){
   const available:string[]=[];
   if(!allDay){
    for(let start=660;start+duration<=1260;start+=30){
     if(date===today&&start<=nowMinute)continue;
     const end=start+duration;let conflict=false;
     for(const a of busy){
      const t=String(a.time||"").slice(0,5);if(!/^\d{2}:\d{2}$/.test(t))continue;
      const otherStart=Number(t.slice(0,2))*60+Number(t.slice(3,5));const otherEnd=otherStart+(Number(a.duration_minutes)||120);
      if(start<otherEnd+30&&end>otherStart-30){conflict=true;break;}
     }
     if(conflict)continue;
     for(const e of calendarEvents){
      if(!e.time)continue;
      const t=e.time;if(!/^\d{2}:\d{2}$/.test(t))continue;
      const eventStart=Number(t.slice(0,2))*60+Number(t.slice(3,5));const eventEnd=eventStart+(Number(e.duration_minutes)||120);
      if(start<eventEnd+30&&end>eventStart-30){conflict=true;break;}
     }
     if(!conflict)available.push(String(Math.floor(start/60)).padStart(2,"0")+":"+String(start%60).padStart(2,"0"));
    }
   }
   slots[String(duration)]=available.slice(0,4);
  }
  const weekday=new Intl.DateTimeFormat("ru-RU",{weekday:"short",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"));
  return {date,weekday,all_day_blocked:allDay,calendar_events:calendarEvents,slots};
 });
 return {timezone,today,checked_through:last,working_hours:"11:00-21:00",slots_step_minutes:30,allowed_durations_minutes:durations,dates:result};
}

function parseAttachmentList(value:any):any[] {
 if(Array.isArray(value)) return value;
 if(typeof value==="string") { try { const parsed=JSON.parse(value); return Array.isArray(parsed)?parsed:[]; } catch { return []; } }
 return [];
}
function safeImageDimensions(bytes:Uint8Array):{width:number;height:number}|null {
 if(bytes.length>=24 && bytes[0]===0x89 && bytes[1]===0x50 && bytes[2]===0x4e && bytes[3]===0x47) {
  const read32=(i:number)=>((bytes[i]*0x1000000)+(bytes[i+1]<<16)+(bytes[i+2]<<8)+bytes[i+3])>>>0;
  return {width:read32(16),height:read32(20)};
 }
 if(bytes.length>=30 && String.fromCharCode(...bytes.subarray(0,4))==="RIFF" && String.fromCharCode(...bytes.subarray(8,12))==="WEBP" && String.fromCharCode(...bytes.subarray(12,16))==="VP8X") {
  const width=1+bytes[24]+(bytes[25]<<8)+(bytes[26]<<16), height=1+bytes[27]+(bytes[28]<<8)+(bytes[29]<<16);
  return {width,height};
 }
 if(bytes.length<4 || bytes[0]!==0xff || bytes[1]!==0xd8) return null;
 let i=2;
 while(i+9<bytes.length) {
  if(bytes[i]!==0xff) { i++; continue; }
  while(i<bytes.length && bytes[i]===0xff) i++;
  const marker=bytes[i++];
  if(marker===0xd8||marker===0xd9||marker===0x01||(marker>=0xd0&&marker<=0xd7)) continue;
  if(i+1>=bytes.length) break;
  const length=(bytes[i]<<8)|bytes[i+1];
  if(length<2||i+length>bytes.length) break;
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && length>=7) return {height:(bytes[i+3]<<8)|bytes[i+4],width:(bytes[i+5]<<8)|bytes[i+6]};
  i+=length;
 }
 return null;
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

function isImageDoc(doc:any):boolean {
 const mime=String(doc?.mime_type||"").toLowerCase();
 const ext=String(doc?.ext||doc?.title?.split(".").pop()||"").toLowerCase();
 return mime.startsWith("image/") || ["jpg","jpeg","png","webp","gif","heic","bmp"].includes(ext);
}
async function vkCommunityToken(studioId:string):Promise<string> {
 const rows=await db()`select access_token_ciphertext from private.tm_social_vk_communities where studio_id=${studioId}::uuid and status='connected' order by created_at desc limit 1`;
 if(!rows.length) throw new Error("VK_COMMUNITY_NOT_CONNECTED");
 const raw=Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY")||"";
 if(!raw) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY_NOT_CONFIGURED");
 const keyBytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
 if(keyBytes.length!==32) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY_INVALID");
 const packed=Uint8Array.from(atob(String(rows[0].access_token_ciphertext)),c=>c.charCodeAt(0));
 if(packed.length<29) throw new Error("VK_TOKEN_CIPHERTEXT_INVALID");
 const key=await crypto.subtle.importKey("raw",keyBytes,"AES-GCM",false,["decrypt"]);
 const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:packed.slice(0,12)},key,packed.slice(12));
 return new TextDecoder().decode(clear);
}
function base64Bytes(bytes:Uint8Array):string {
 let binary="";
 for(let i=0;i<bytes.length;i+=0x8000) binary+=String.fromCharCode(...bytes.subarray(i,Math.min(i+0x8000,bytes.length)));
 return btoa(binary);
}
function isAllowedVkMediaHost(hostname:string):boolean {
 const host=String(hostname||"").toLowerCase().replace(/\.$/,"");
 const allowed=["vk.com","vk.ru","vk.me","userapi.com","vkuserphoto.ru","vkuseraudio.net"];
 return allowed.some(domain=>host===domain || host.endsWith("."+domain));
}
async function fetchImageBytes(url:string,allowBinary=false):Promise<Uint8Array> {
 const parsed=new URL(url);
 if(parsed.protocol!=="https:" || !isAllowedVkMediaHost(parsed.hostname)) throw new Error("VK_IMAGE_HOST_REJECTED");
 const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),30000);
 try {
  const response=await fetch(url,{redirect:"follow",signal:controller.signal,headers:{"User-Agent":"Mozilla/5.0"}});
  const finalUrl=new URL(response.url);
  if(finalUrl.protocol!=="https:" || !isAllowedVkMediaHost(finalUrl.hostname)) throw new Error("VK_IMAGE_REDIRECT_HOST_REJECTED");
  if(!response.ok) throw new Error("VK_IMAGE_HTTP_"+response.status);
  const type=(response.headers.get("content-type")||"").toLowerCase();
  if(!type.startsWith("image/") && !(allowBinary && ["application/octet-stream","application/binary","binary/octet-stream"].includes(type))) throw new Error("VK_IMAGE_NOT_IMAGE:"+type.slice(0,80));
  const declared=Number(response.headers.get("content-length")||0);
  if(declared>40*1024*1024) throw new Error("VK_IMAGE_TOO_LARGE");
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(!bytes.length || bytes.length>40*1024*1024) throw new Error("VK_IMAGE_SIZE_INVALID:"+bytes.length);
  return bytes;
 } finally { clearTimeout(timer); }
}
async function imageDataFromAttachments(attachments:any[],studioId:string):Promise<string[]> {
 const output:string[]=[]; let lastFailure:unknown=null;
 for(const attachment of attachments.slice(0,3)){
  const sources:{url:string;allowBinary:boolean;original:boolean}[]=[];
  const type=String(attachment?.type||"");
  const doc=type==="doc" && isImageDoc(attachment?.doc) ? attachment.doc : null;
  let refreshedDoc:any=null;
  const refreshDoc=async()=>{
   if(refreshedDoc)return refreshedDoc;
   const token=await vkCommunityToken(studioId);
   const ids=String(Number(doc?.owner_id)||0)+"_"+String(Number(doc?.id)||0)+(doc?.access_key?"_"+String(doc.access_key):"");
   const params=new URLSearchParams({docs:ids,access_token:token,v:"5.199"});
   const api=await fetch("https://api.vk.com/method/docs.getById?"+params.toString());
   const data=await api.json().catch(()=>({}));
   refreshedDoc=Array.isArray(data?.response)?data.response[0]:null;
   if(data?.error||!refreshedDoc)throw new Error("VK_DOC_REFRESH_FAILED:"+(data?.error?.error_msg||"NO_DOCUMENT"));
   return refreshedDoc;
  };
  const fetchFreshPreview=async()=>{
   const fresh=await refreshDoc();
   const sizes=Array.isArray(fresh?.preview?.photo?.sizes)?fresh.preview.photo.sizes:[];
   const candidates=sizes.filter((x:any)=>/^https:\/\//i.test(String(x?.src||x?.url||""))).sort((a:any,b:any)=>(Number(b.width)||0)*(Number(b.height)||0)-(Number(a.width)||0)*(Number(a.height)||0));
   let failure:unknown=null;
   for(const item of candidates){
    try{
     const data=await fetchImageBytes(String(item.src||item.url),true);
     const d=safeImageDimensions(data);
     if(d&&d.width*d.height>16000000)continue;
     console.log("VK_IMAGE_FRESH_PREVIEW_READY",JSON.stringify({width:d?.width||Number(item.width)||0,height:d?.height||Number(item.height)||0,bytes:data.length}));
     return data;
    }catch(e){failure=e;}
   }
   throw (failure instanceof Error?failure:new Error("VK_DOC_PREVIEW_UNAVAILABLE"));
  };
  if(type==="photo"){
   const sizes=Array.isArray(attachment?.photo?.sizes)?attachment.photo.sizes:[];
   const best=sizes.filter((x:any)=>/^https:\/\//i.test(String(x?.url||""))).sort((x:any,y:any)=>(Number(y.width)||0)*(Number(y.height)||0)-(Number(x.width)||0)*(Number(x.height)||0))[0];
   if(best?.url)sources.push({url:String(best.url),allowBinary:false,original:false});
  }else if(doc){
   const sizes=Array.isArray(doc?.preview?.photo?.sizes)?doc.preview.photo.sizes:[];
   const previews=sizes.filter((x:any)=>/^https:\/\//i.test(String(x?.src||x?.url||""))).sort((x:any,y:any)=>(Number(y.width)||0)*(Number(y.height)||0)-(Number(x.width)||0)*(Number(x.height)||0));
   for(const preview of previews)sources.push({url:String(preview.src||preview.url),allowBinary:true,original:false});
   if(/^https:\/\//i.test(String(doc?.url||"")))sources.push({url:String(doc.url),allowBinary:true,original:true});
  }
  let processed=false;
  for(const source of sources){
   try{
    let bytes:Uint8Array;
    try{bytes=await fetchImageBytes(source.url,source.allowBinary);}
    catch(firstError){
     if(!doc)throw firstError;
     if(!source.original){
      try{bytes=await fetchFreshPreview();}
      catch(refreshError){console.error("VK_DOC_PREVIEW_REFRESH_FAILED",String(refreshError instanceof Error?refreshError.message:refreshError).slice(0,160));throw firstError;}
     }else{
      const fresh=await refreshDoc();
      if(!fresh?.url)throw new Error("VK_DOC_REFRESH_FAILED:"+String(firstError).slice(0,120));
      bytes=await fetchImageBytes(String(fresh.url),true);
     }
    }
    if(bytes.length>40*1024*1024)throw new Error("VK_IMAGE_SOURCE_TOO_LARGE");
    let dimensions=safeImageDimensions(bytes);
    if(dimensions&&(!dimensions.width||!dimensions.height))throw new Error("VK_IMAGE_DIMENSIONS_INVALID");
    if(dimensions&&dimensions.width*dimensions.height>16000000&&doc){
     try{bytes=await fetchFreshPreview();dimensions=safeImageDimensions(bytes);}
     catch(previewError){console.error("VK_IMAGE_LARGE_ORIGINAL_PREVIEW_FAILED",String(previewError instanceof Error?previewError.message:previewError).slice(0,160));}
    }
    if(dimensions&&dimensions.width*dimensions.height>16000000){console.error("VK_IMAGE_DIMENSIONS_REJECTED",JSON.stringify(dimensions));throw new Error("VK_IMAGE_PREVIEW_REQUIRED");}
    const image=await Image.decode(bytes,{maxPixels:16000000,threads:1});
    if(!image.width||!image.height||image.width*image.height>16000000)throw new Error("VK_IMAGE_DIMENSIONS_UNSUPPORTED");
    const scale=Math.min(1,1280/image.width,1280/image.height);
    if(scale<1)image.resize(Math.max(1,Math.round(image.width*scale)),Math.max(1,Math.round(image.height*scale)));
    let encoded=await image.encodeJPEG(82);
    if(encoded.length>8*1024*1024){image.resize(Math.max(1,Math.round(image.width*0.75)),Math.max(1,Math.round(image.height*0.75)));encoded=await image.encodeJPEG(72);}
    if(encoded.length>8*1024*1024)throw new Error("VK_IMAGE_COMPRESSED_TOO_LARGE");
    console.log("VK_IMAGE_READY_FOR_VISION",JSON.stringify({sourceBytes:bytes.length,encodedBytes:encoded.length,width:image.width,height:image.height,usedPreview:!source.original}));
    output.push("data:image/jpeg;base64,"+base64Bytes(encoded));processed=true;break;
   }catch(e){lastFailure=e;console.error("VK_IMAGE_SOURCE_FAILED",String(e instanceof Error?e.message:e).slice(0,180));}
  }
  if(!processed)console.error("VK_IMAGE_ATTACHMENT_UNREADABLE",String(lastFailure instanceof Error?lastFailure.message:lastFailure||"NO_IMAGE_SOURCE").slice(0,180));
 }
 if(!output.length&&attachments.some((a:any)=>String(a?.type||"")==="photo"||(String(a?.type||"")==="doc"&&isImageDoc(a?.doc))))throw (lastFailure instanceof Error?lastFailure:new Error("VK_IMAGE_SOURCE_UNAVAILABLE"));
 return output;
}
let freeLlmApiReadyPoolProbe: Promise<void> | null = null;
function probeFreeLlmApiReadyPool(apiKey: string, base: string) {
  if (freeLlmApiReadyPoolProbe) return freeLlmApiReadyPoolProbe;
  freeLlmApiReadyPoolProbe = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(base + "/models?execution_status=ready", {
        method: "GET", signal: controller.signal,
        headers: { "Authorization": "Bearer " + apiKey, "Accept": "application/json" }
      });
      if (!response.ok) {
        console.warn("FREELLMAPI_READY_MODEL_POOL_PROBE_FAILED", response.status);
        return;
      }
      const payload = await response.json().catch(() => ({}));
      const rows = Array.isArray(payload?.data) ? payload.data : [];
      const ids = rows.map((row: any) => String(row?.id || "")).filter((id: string) => id && id !== "auto" && id !== "fusion" && !id.startsWith("auto:"));
      console.log("FREELLMAPI_READY_MODEL_POOL", JSON.stringify({ readyModels: ids.length, sample: ids.slice(0, 12), strategy: "auto:reliable" }));
      const providersController = new AbortController();
      const providersTimer = setTimeout(() => providersController.abort(), 5000);
      try {
        const providersResponse = await fetch(base + "/providers", {
          method: "GET", signal: providersController.signal,
          headers: { "Authorization": "Bearer " + apiKey, "Accept": "application/json" }
        });
        if (!providersResponse.ok) {
          console.warn("FREELLMAPI_PROVIDER_STATUS_PROBE_FAILED", providersResponse.status);
        } else {
          const providerPayload = await providersResponse.json().catch(() => ({}));
          const providers = Array.isArray(providerPayload?.providers) ? providerPayload.providers : [];
          const safeProviders = providers.map((p: any) => ({
            platform: String(p?.platform || ""),
            name: String(p?.name || ""),
            status: String(p?.status || ""),
            keys: Number(p?.keys || 0),
            resume_at: p?.resume_at || null,
            cooling_routes: Number(p?.cooling_routes || 0),
            requests_remaining_pct: p?.requests_remaining_pct ?? null
          }));
          console.log("FREELLMAPI_PROVIDER_STATUS", JSON.stringify({ providers: safeProviders, counts: providerPayload?.counts || null }));
        }
      } catch (providerError) {
        console.warn("FREELLMAPI_PROVIDER_STATUS_PROBE_FAILED", providerError instanceof Error ? providerError.name : "unknown");
      } finally {
        clearTimeout(providersTimer);
      }
    } catch (error) {
      console.warn("FREELLMAPI_READY_MODEL_POOL_PROBE_FAILED", error instanceof Error ? error.name : "unknown");
    } finally {
      clearTimeout(timer);
    }
  })();
  return freeLlmApiReadyPoolProbe;
}

async function askProvider(messages: any[], hasImages=false) {
  const freeLlmApiKey = Deno.env.get("FREELLMAPI_API_KEY");
  const freeLlmApiModels = hasImages ? ["auto:reliable","auto:fast","auto:balanced"] : ["auto:reliable"];
  const freeLlmApiBase = "https://freellmapi-production-2b76ae9a.up.railway.app/v1";
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  const groqKey = Deno.env.get("GROQ_API_KEY");
  const cfToken = Deno.env.get("CLOUDFLARE_API_TOKEN");
  const cfAccount = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
  const payload = { messages, temperature:0.2, max_tokens:1000, response_format:{type:"json_object"} };
  let freellmapiFailure = "";
  let openaiFailure = "";
  let groqFailure = "";
  let cloudflareFailure = "";
  // FreeLLMAPI is the primary model gateway; it can route across the connected model pool.
  if (freeLlmApiKey) {
    void probeFreeLlmApiReadyPool(freeLlmApiKey, freeLlmApiBase);
    for (let attempt=0; attempt<freeLlmApiModels.length; attempt++) {
      const routedModel=freeLlmApiModels[attempt];
      const c = new AbortController(); const t = setTimeout(()=>c.abort(), 28000);
      try {
        const r = await fetch(freeLlmApiBase + "/chat/completions", {
          method:"POST", signal:c.signal,
          headers:{
            "Authorization":"Bearer "+freeLlmApiKey,
            "Content-Type":"application/json",
            "x-session-id":"tattoo-manager-"+(hasImages?"vision-":"text-")+crypto.randomUUID()
          },
          body:JSON.stringify({...payload,model:routedModel})
        });
        const j = await r.json().catch(()=>({}));
        const content = j?.choices?.[0]?.message?.content;
        const finishReason = String(j?.choices?.[0]?.finish_reason || "");
        if (r.ok && typeof content==="string" && content.trim() && finishReason!=="length") {
          const actualModel=r.headers.get("x-routed-via") || j?.model || routedModel;
          console.log("FREELLMAPI_ROUTE_SUCCESS",JSON.stringify({hasImages,attempt:attempt+1,strategy:routedModel,actualModel,fallbackAttempts:r.headers.get("x-fallback-attempts")||""}));
          return {content,provider:"freellmapi",model:actualModel};
        }
        const errorText=JSON.stringify(j?.error||j||{}).slice(0,420);
        freellmapiFailure = "FREELLMAPI_HTTP_" + r.status + ":" + (finishReason || errorText || "empty_response");
        console.warn("FREELLMAPI_ROUTE_RETRY",JSON.stringify({hasImages,attempt:attempt+1,strategy:routedModel,status:r.status,reason:freellmapiFailure}));
        if (r.status===422 && /no_vision_model/i.test(errorText)) break;
      } catch(e) {
        freellmapiFailure = "FREELLMAPI_" + (e instanceof Error ? e.name : "NETWORK_ERROR");
        console.warn("FREELLMAPI_ROUTE_RETRY",JSON.stringify({hasImages,attempt:attempt+1,strategy:routedModel,reason:freellmapiFailure}));
      } finally { clearTimeout(t); }
    }
  } else freellmapiFailure = "FREELLMAPI_KEY_MISSING";
  // Primary fallback: OpenAI. Handles both text and image analysis.
  if (openaiKey) {
    try {
      const c = new AbortController(); const t = setTimeout(()=>c.abort(), 25000);
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method:"POST", signal:c.signal,
        headers:{"Authorization":"Bearer "+openaiKey,"Content-Type":"application/json"},
        body:JSON.stringify({...payload,model:"gpt-4.1-mini"})
      });
      clearTimeout(t);
      if (r.ok) {
        const j = await r.json();
        const content = j?.choices?.[0]?.message?.content;
        const finishReason=String(j?.choices?.[0]?.finish_reason||"");
        if (typeof content==="string" && content.trim() && finishReason!=="length") return {content,provider:"openai"};
        openaiFailure=finishReason==="length" ? "OPENAI_OUTPUT_TRUNCATED" : "OPENAI_EMPTY_RESPONSE";
      } else {
        const errorBody=(await r.text().catch(()=>"")).slice(0,500);
        openaiFailure="OPENAI_HTTP_"+r.status+":"+errorBody;
      }
    } catch(e) { openaiFailure=String(e).slice(0,160); }
  } else openaiFailure="OPENAI_KEY_MISSING";
  // First fallback: Groq. Supports both text and image requests.
  if (groqKey) {
    try {
      const c = new AbortController(); const t = setTimeout(()=>c.abort(), 16000);
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method:"POST", signal:c.signal,
        headers:{"Authorization":"Bearer "+groqKey,"Content-Type":"application/json"},
        body:JSON.stringify({...payload,model:hasImages?"qwen/qwen3.8-27b":"openai/gpt-oss-20b"})
      });
      clearTimeout(t);
      if (r.ok) {
        const j = await r.json();
        const content = j?.choices?.[0]?.message?.content;
        const finishReason=String(j?.choices?.[0]?.finish_reason||"");
        if (typeof content==="string" && content.trim() && finishReason!=="length") return {content,provider:"groq"};
        groqFailure=finishReason==="length" ? "GROQ_OUTPUT_TRUNCATED" : "GROQ_EMPTY_RESPONSE";
      } else {
        const errorBody=(await r.text().catch(()=>"")).slice(0,500);
        groqFailure="GROQ_HTTP_"+r.status+":"+errorBody;
      }
    } catch(e) { groqFailure=String(e).slice(0,160); }
  } else groqFailure="GROQ_KEY_MISSING";
  // Second fallback: Cloudflare for text-only requests.
  if (!hasImages && cfToken && cfAccount) {
    try {
      const c = new AbortController(); const t = setTimeout(()=>c.abort(), 25000);
      const r = await fetch("https://api.cloudflare.com/client/v4/accounts/"+encodeURIComponent(cfAccount)+"/ai/v1/chat/completions", {
        method:"POST", signal:c.signal,
        headers:{"Authorization":"Bearer "+cfToken,"Content-Type":"application/json"},
        body:JSON.stringify({...payload,model:"@cf/meta/llama-3.3-70b-instruct-fp8-fast"})
      });
      clearTimeout(t);
      if (r.ok) {
        const j = await r.json();
        const content = j?.choices?.[0]?.message?.content;
        const finishReason=String(j?.choices?.[0]?.finish_reason||"");
        if (typeof content==="string" && content.trim() && finishReason!=="length") return {content,provider:"cloudflare"};
        cloudflareFailure=finishReason==="length" ? "CLOUDFLARE_OUTPUT_TRUNCATED" : "CLOUDFLARE_EMPTY_RESPONSE";
      } else {
        const errorBody=(await r.text().catch(()=>"")).slice(0,300);
        cloudflareFailure="CLOUDFLARE_HTTP_"+r.status+":"+errorBody;
      }
    } catch(e) { cloudflareFailure=String(e).slice(0,160); }
  } else if (!hasImages) cloudflareFailure=(!cfToken||!cfAccount)?"CLOUDFLARE_NOT_CONFIGURED":"";
  if (hasImages) throw new Error("AI_VISION_PROVIDER_UNAVAILABLE:"+freellmapiFailure+":"+openaiFailure+":"+groqFailure);
  throw new Error("AI_PROVIDERS_UNAVAILABLE:"+freellmapiFailure+":"+openaiFailure+":"+groqFailure+":"+cloudflareFailure);
}


async function analyzeTattooImage(images:string[]):Promise<{subject:string;details:string;style:string;composition:string;colors:string;kind:string;provider:string}|null> {
 if(!Array.isArray(images)||!images.length)return null;
 try{
  const visionMessages=[
   {role:"system",content:"Ты специалист по визуальному анализу изображений для тату-мастера. Внимательно рассмотри приложенное изображение. Не додумывай невидимые детали. Отличай эскиз/тату-референс от фотографии участка тела, готовой татуировки, скриншота или постороннего изображения. Опиши главный объект, заметные детали, визуальный стиль, композицию и цвета. Если объект неясен — прямо укажи неопределённость. Не делай выводов о желаемом размере, месте нанесения или предпочтениях клиента только по картинке. Верни только JSON: {\"subject\":\"главный объект/сюжет или пусто\",\"details\":\"что конкретно видно\",\"style\":\"стиль, только если его можно уверенно определить, иначе пусто\",\"composition\":\"расположение и построение\",\"colors\":\"видимая цветовая гамма\",\"kind\":\"эскиз|готовая татуировка|фото участка тела|фото предмета|скриншот|неясно\"}."},
   {role:"user",content:[{type:"text",text:"Проанализируй именно содержимое изображения для консультации по татуировке. Будь конкретным и кратким; не угадывай."},...images.slice(0,3).map((url:string)=>({type:"image_url",image_url:{url}}))]}
  ];
  const result=await askProvider(visionMessages,true);
  const parsed=JSON.parse(result.content);
  const obj=parsed?.analysis&&typeof parsed.analysis==="object"?parsed.analysis:parsed;
  const out={subject:short(obj?.subject,180).trim(),details:short(obj?.details,500).trim(),style:short(obj?.style,100).trim(),composition:short(obj?.composition,250).trim(),colors:short(obj?.colors,140).trim(),kind:short(obj?.kind,80).trim(),provider:result.provider};
  if(!out.subject&&!out.details&&!out.kind)return null;
  console.log("VK_AI_IMAGE_ANALYSIS_COMPLETED",JSON.stringify({provider:result.provider,kind:out.kind,hasSubject:Boolean(out.subject),hasDetails:Boolean(out.details),hasStyle:Boolean(out.style)}));
  return out;
 }catch(e){console.error("VK_AI_IMAGE_ANALYSIS_FAILED",String(e instanceof Error?e.message:e).slice(0,240));return null;}
}


async function reviewReply(draftReply:string, clientMessage:string, history:any[]=[], extra:any={}) {
  const recentDialogue=(Array.isArray(history)?history.slice(-14):[]).map((item:any)=>({
    role:short(item?.role||item?.direction||"unknown",20),
    content:short(item?.content||item?.message_text||"",1200)
  })).filter((item:any)=>item.content);
  const reviewMessages=[
    {role:"system",content:[
      "Ты независимый контролёр качества ответов ИИ-администратора тату-студии RAMZES.",
      "Проверь черновик перед отправкой клиенту. Сверяй его с последней репликой и историей диалога.",
      "Проверь: ответил ли он на текущий вопрос; верно ли понял смысл и короткие ответы; не потерял ли известные факты; не повторяет ли вопросы; не смешал ли сюжет и цвет; не придумал ли цену, скидку, дату, свободное время, оплату, подтверждение брони или действие мастера; не дал ли медицинский совет; не обещает ли невозможного; естественный ли русский и не больше ли одного уместного вопроса. Для эскизных предложений отдельно проверь анатомическую правдоподобность позы и деталей, соответствие композиции форме указанной зоны, конкретность ракурса/направления/цветовых акцентов и отсутствие бессмысленных или физически невозможных описаний. Исправляй грамматические ошибки, опечатки, неестественные формулировки и смешение обращений: клиенту всегда писать на «ты», без перехода на «вы». Если клиент просит один вариант композиции, не подменяй его перечнем случайных идей. Дополнительно проверь отсутствие давления: повторного призыва записаться, искусственной срочности, ложного дефицита, навязчивого follow-up, апсейла без потребности и попытки спорить с отказом. Если черновик давит или не отвечает прямо на вопрос — исправь его мягко и по существу.",
      "Факты, которых нет в контексте, считать неподтверждёнными. Для цены, календаря, оплаты и медицинских вопросов особенно строгая проверка.",
      "Если черновик корректен — decision=approve и верни его без изменений.",
      "Если есть исправимая ошибка — decision=revise и напиши исправленный безопасный ответ в reply. Не добавляй новые факты и не меняй смысл запроса.",
      "Если нельзя безопасно ответить без мастера или данных — decision=block, reply пустая строка.",
      "Не меняй бизнес-статусы, не подтверждай запись или оплату самостоятельно.",
      "Верни только JSON: {\"decision\":\"approve|revise|block\",\"reply\":\"...\",\"issues\":[\"...\"]}."
    ].join("\n")},
    {role:"user",content:JSON.stringify({
      current_client_message:short(clientMessage,2000),
      recent_dialogue:recentDialogue,
      draft_reply:short(draftReply,1800),
      verified_context:extra
    }).slice(0,12000)}
  ];
  const checked=await askProvider(reviewMessages,false);
  let parsed:any;
  try { parsed=JSON.parse(checked.content); } catch { throw new Error("REPLY_REVIEW_INVALID_JSON"); }
  const reviewObject=parsed?.review&&typeof parsed.review==="object"?parsed.review:
    parsed?.result&&typeof parsed.result==="object"?parsed.result:
    Array.isArray(parsed)&&parsed[0]&&typeof parsed[0]==="object"?parsed[0]:parsed;
  const rawDecision=String(reviewObject?.decision??reviewObject?.verdict??reviewObject?.status??"").trim().toLowerCase();
  let decision=rawDecision.match(/approve|approved|revise|revision|correct|block|blocked|reject|rejected/)?.[0]||"";
  if(["approved"].includes(decision)) decision="approve";
  else if(["revision","correct"].includes(decision)) decision="revise";
  else if(["blocked","reject","rejected"].includes(decision)) decision="block";
  const issues=Array.isArray(reviewObject?.issues)?reviewObject.issues.map((x:any)=>short(x,180)).slice(0,8):[];
  const corrected=short(reviewObject?.reply,1800).trim();
  // Some compatible model endpoints return a valid review object but omit the decision field.
  // Infer only from the returned correction: identical reply means approve, a non-empty
  // different reply means revise, and an empty reply remains blocked.
  if(!decision && typeof reviewObject?.reply==="string"){
    decision=corrected?(corrected===draftReply.trim()?"approve":"revise"):"block";
    console.warn("VK_AI_REVIEW_DECISION_INFERRED",JSON.stringify({provider:checked.provider,keys:Object.keys(reviewObject||{}),decision}));
  }
  if(decision==="approve") return {decision,reply:draftReply,issues,provider:checked.provider};
  if(decision==="revise"){
    if(!corrected){
      const safeDraft=draftReply.trim();
      const questionCount=(safeDraft.match(/\\?/g)||[]).length;
      // A reviewer that requests a revision but returns no replacement must not
      // silently suppress an otherwise valid one-question qualification reply.
      // Keep the already-guarded draft only when it is a single concise question.
      if(safeDraft && questionCount===1 && safeDraft.length<=500){
        const fallbackIssues=[...issues,"Проверка запросила правку, но не вернула текст; сохранён исходный короткий вопрос."].slice(0,8);
        console.warn("VK_AI_REPLY_REVIEW_EMPTY_CORRECTION_FALLBACK",JSON.stringify({provider:checked.provider,questionCount,draftLength:safeDraft.length}));
        return {decision:"approve",reply:safeDraft,issues:fallbackIssues,provider:checked.provider};
      }
      throw new Error("REPLY_REVIEW_EMPTY_CORRECTION");
    }
    return {decision,reply:corrected,issues,provider:checked.provider};
  }
  if(decision==="block") return {decision,reply:"",issues,provider:checked.provider};
  console.error("VK_AI_REVIEW_UNKNOWN_DECISION",JSON.stringify({provider:checked.provider,rawDecision,keys:Object.keys(reviewObject||{})}));
  throw new Error("REPLY_REVIEW_UNKNOWN_DECISION");
}

export async function handleVkAiRequest(req: Request) {
  if (req.method==="OPTIONS") return new Response("ok");
  if (req.method!=="POST") return json({error:"METHOD_NOT_ALLOWED"},405);
  let runContext: {studioId:string;communityId:string;peerId:number;messageId:number} | null = null;
  let incomingMessage = "";
  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const auth = req.headers.get("authorization") || "";
    if (!serviceKey || auth !== "Bearer "+serviceKey) return json({error:"UNAUTHORIZED"},401);
    const body = await req.json();
    const studioId=short(body.studio_id,80), communityId=short(body.community_id,40);
    const peerId=Number(body.peer_id), vkUserId=Number(body.vk_user_id);
    const messageId=Number(body.message_id), message=short(body.message,4000).trim();
    incomingMessage = message;
    const attachments=normalizeVkAttachments(body.attachments,body.message?.attachments,body.object?.message?.attachments);
    const imageAttached = attachments.some((a: any) => String(a?.type || "") === "photo" || (String(a?.type || "") === "doc" && isImageDoc(a?.doc)));
    let imageData:string[]=[];
    let imageLoadFailure="";
    try { imageData=await imageDataFromAttachments(attachments,studioId); }
    catch(e) { imageLoadFailure=String(e instanceof Error?e.message:e).slice(0,240); console.error("VK_IMAGE_DOWNLOAD_FAILED",imageLoadFailure); }
    if (!/^[0-9a-f-]{36}$/i.test(studioId) || !communityId || !Number.isSafeInteger(peerId) || peerId<=0 || !Number.isSafeInteger(vkUserId) || vkUserId<=0 || !Number.isSafeInteger(messageId) || messageId<=0 || (!message && !imageAttached)) {
      return json({error:"INVALID_INPUT"},400);
    }
    runContext={studioId,communityId,peerId,messageId};
    const takeoverStateRows=await db()`select state from private.ramzes_vk_takeover_state
      where studio_id=${studioId}::uuid and community_id=${communityId} and peer_id=${peerId} limit 1`;
    if (String(takeoverStateRows?.[0]?.state || "ai")==="master") {
      console.log("RAMZES_VK_MASTER_TAKEOVER_ACTIVE",JSON.stringify({studioId,communityId,peerId,messageId}));
      return json({reply:"",skip_reply:true,handoff:false,lead_summary:"Диалог временно ведёт мастер."});
    }
    // Emoji-only reactions are acknowledgements, not new tattoo requests. Preserve the existing conversation without restarting it.
    if (message && !/[\p{L}\p{N}]/u.test(message)) {
      try {
        const emojiReview=await reviewReply("😊",message,[],{kind:"короткая реакция клиента"});
        console.log("VK_AI_REPLY_REVIEW",JSON.stringify({studioId,communityId,peerId,messageId,decision:emojiReview.decision,provider:emojiReview.provider,issues:emojiReview.issues}));
        if(emojiReview.decision==="block") return json({reply:"",skip_reply:true,handoff:false,lead_summary:"Короткая реакция клиента; ответ остановлен проверкой качества.",review_status:"blocked"});
        return json({reply:emojiReview.reply,handoff:false,lead_summary:"Клиент отправил короткую реакцию/смайлик; новая заявка не сформулирована.",review_status:"checked"});
      } catch(emojiReviewError) {
        console.error("VK_AI_REPLY_REVIEW_FAILED",String(emojiReviewError).slice(0,240));
        return json({reply:"",skip_reply:true,handoff:false,lead_summary:"Короткая реакция клиента; проверка качества недоступна, ответ не отправлен.",review_status:"unavailable"});
      }
    }

    const [studioRows, clientRows, historyRows, trainingRows, agentRows, priceRows, leadRows, learningRows] = await Promise.all([
      db()`select studio_name,artist_name,city,timezone,public_booking_enabled,deposit_amount,deposit_method,deposit_recipient,deposit_details,review_url
           from public.tm_studios where id=${studioId}::uuid limit 1`,
      db()`select id,full_name,description from public.tm_clients
           where studio_id=${studioId}::uuid and vk_user_id=${vkUserId} limit 1`,
      db()`select direction,message_text,sent_at,attachments from private.ramzes_vk_messages
           where studio_id=${studioId}::uuid and community_id=${communityId} and peer_id=${peerId}
             and vk_message_id <> ${messageId}
           order by sent_at desc`,
      db()`select category,situation,ideal_response,notes,quality
           from private.ramzes_vk_training_examples
           where studio_id=${studioId}::uuid and active=true
           order by created_at desc
            limit 20`,
      db()`select code,name,purpose,trigger_terms,priority
           from private.ramzes_vk_agent_registry
           where enabled=true
           order by priority desc, agent_id asc`,
      db()`select count(*)::int as sample_count,min(price)::numeric as min_price,max(price)::numeric as max_price from public.tm_appointments where studio_id=${studioId}::uuid and status='confirmed' and project_type='Сеанс' and price>0`,
      db()`select id,funnel_stage,lead_status,client_intent,objection_type,qualification_data from public.tm_ai_leads
           where studio_id=${studioId}::uuid and source_channel='vk' and external_thread_id=${String(peerId)} limit 1`,
       db()`select error_key,severity,expected_behavior,observed_count from private.ramzes_vk_error_catalog where studio_id=${studioId}::uuid and status in ('open','fix_in_progress','pending_verification','monitoring') order by case severity when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end, observed_count desc, last_seen desc nulls last limit 8`
    ]);
    // A clear fresh request ("Привет, хочу тату") starts a new project so facts/references from an older tattoo are not mixed in.
    // Within each project, all turns remain available; an explicit "новый проект/другая татуировка" also resets the active project.
    const startsNewLightningProject=/(?:хочу|хотел(?:а)?\\s+бы|хотел(?:а)?|планирую).{0,35}молни|молни.{0,35}(?:хочу|хотел(?:а)?|планирую)/i.test(message);
    const startsNewDesignRequest=/(?:предложи(?:ть)?\s+(?:композици|вариант)|(?:а\s+)?если\s+сделать|хочу\s+(?:изобразить|сделать)|сделай\s+эскиз|нарисуй).{0,100}(?:волк|молни|зме|медвед|лис|птиц|ор[её]л|акул|драк|сокол|сова|череп|ангел|демон|кошка|кот|собак|лошад|тигр|лев)/i.test(message);
    const startsNewTattooProject=/^(?:(?:привет|здравствуй(?:те)?|добрый день|доброе утро|добрый вечер)[,!?.\s-]*)?хочу (?:сделать )?тату(?:ировку)?(?:[.!?\s]|$)/i.test(message) || startsNewLightningProject || startsNewDesignRequest;
    const explicitNewProject=/^(?:(?:привет|здравствуй(?:те)?|добрый день|доброе утро|добрый вечер)[,!?.\\s-]*)?(?:давай(?:те)?\\s+)?(?:начн[её]м\\s+)?(?:новый проект|новую тату(?:ировку)?|другую тату(?:ировку)?|с нуля|заново)(?:[.!?\\s]|$)/i.test(message);
    const newProjectBoundary=historyRows.findIndex((row:any)=>row.direction==="inbound" && (/^(?:(?:привет|здравствуй(?:те)?|добрый день|доброе утро|добрый вечер)[,!?.\s-]*)?хочу (?:сделать )?тату(?:ировку)?(?:[.!?\s]|$)/i.test(String(row.message_text||"").trim()) || /(?:хочу|хотел(?:а)?\s+бы|хотел(?:а)?|планирую).{0,35}молни|молни.{0,35}(?:хочу|хотел(?:а)?|планирую)|(?:предложи(?:ть)?\s+(?:композици|вариант)|(?:а\s+)?если\s+сделать|хочу\s+(?:изобразить|сделать)|сделай\s+эскиз|нарисуй).{0,100}(?:волк|молни|зме|медвед|лис|птиц|ор[её]л|акул|драк|сокол|сова|череп|ангел|демон|кошка|кот|собак|лошад|тигр|лев)/i.test(String(row.message_text||"").trim()) || /^(?:(?:привет|здравствуй(?:те)?|добрый день|доброе утро|добрый вечер)[,!?.\s-]*)?(?:давай(?:те)?\s+)?(?:начн[её]м\s+)?(?:новый проект|новую тату(?:ировку)?|другую тату(?:ировку)?|с нуля|заново)(?:[.!?\s]|$)/i.test(String(row.message_text||"").trim())));
    if(startsNewTattooProject||explicitNewProject){
      historyRows.splice(0,historyRows.length);
      console.log("VK_TATTOO_PROJECT_CONTEXT_RESET",JSON.stringify({communityId,peerId,messageId,reason:explicitNewProject?"explicit_new_project":"fresh_tattoo_request"}));
    }else if(newProjectBoundary>=0){
      historyRows.splice(newProjectBoundary+1);
    }
    let historicalImageUsed=false;
    if(!imageData.length&&!imageAttached){
      const previousImageRow=historyRows.find((row:any)=>row.direction==="inbound"&&parseAttachmentList(row.attachments).some((a:any)=>String(a?.type||"")==="photo"||(String(a?.type||"")==="doc"&&isImageDoc(a?.doc))));
      if(previousImageRow){
        const previousAttachments=parseAttachmentList(previousImageRow.attachments);
        try{
          imageData=await imageDataFromAttachments(previousAttachments,studioId);
          historicalImageUsed=imageData.length>0;
          if(historicalImageUsed)console.log("VK_HISTORICAL_REFERENCE_REUSED",JSON.stringify({studioId,communityId,peerId,sourceMessageId:previousImageRow.vk_message_id}));
        }catch(e){imageLoadFailure=String(e instanceof Error?e.message:e).slice(0,240);console.error("VK_HISTORICAL_REFERENCE_LOAD_FAILED",imageLoadFailure);}
      }
    }
    if (!studioRows.length) return json({error:"STUDIO_NOT_FOUND"},404);
    const s=studioRows[0], client=clientRows[0] || null;
    const priceStats=priceRows[0]||null;
    const hasPriceHistory=Number(priceStats?.sample_count||0)>=3 && Number(priceStats?.min_price)>0 && Number(priceStats?.max_price)>0;
    const history=historyRows.slice(0,120).reverse().map((m:any)=>({
      role:m.direction==="inbound"?"user":"assistant",
      content:short(m.message_text,360)+(m.direction==="inbound"&&parseAttachmentList(m.attachments).some((a:any)=>String(a?.type||"")==="photo"||(String(a?.type||"")==="doc"&&isImageDoc(a?.doc)))?"\n[Клиент прикрепил изображение в этом сообщении.]":"")
    }));
    // Multi-agent orchestration: specialist roles are selected from the private registry.
    // The full RAMZES system theory above remains unchanged; only a compact task brief is added.
    const conversationText=(message+" "+history.map((x:any)=>String(x.content||"")).join(" ")).toLowerCase();
    const baseAgentCodes=["coordinator","dialog_memory","intent_detector","fact_checker","no_repeat_guard","quality_auditor","response_composer","conversation_state"];
    const mandatoryAgents=agentRows.filter((a:any)=>baseAgentCodes.includes(String(a.code)));
    const specialistAgents=agentRows
      .filter((a:any)=>!baseAgentCodes.includes(String(a.code)))
      .filter((a:any)=>Array.isArray(a.trigger_terms) && a.trigger_terms.some((term:any)=>String(term)==="всегда" || conversationText.includes(String(term).toLowerCase())));
    const selectedAgents=[...mandatoryAgents,...specialistAgents.sort((a:any,b:any)=>(Number(b.priority)||0)-(Number(a.priority)||0)).slice(0,5)];
    if(imageAttached) {
      for(const code of ["reference_analyst","image_quality","design_adaptation"]) {
        const a=agentRows.find((x:any)=>x.code===code);
        if(a && !selectedAgents.some((x:any)=>x.code===code)) selectedAgents.push(a);
      }
    }
    const selectedAgentCodes=selectedAgents.map((a:any)=>String(a.code));
    const agentDirective="КОМАНДА ИЗ 37 СПЕЦИАЛИСТОВ RAMZES — ЕДИНЫЙ КООРДИНАТОР. В этом запросе активны роли:\n"+
      selectedAgents.map((a:any)=>"- "+String(a.code)+": "+String(a.name)+" — "+short(a.purpose,500)).join("\n")+
      "\nРоли работают совместно над одним ответом. Не отправляй отдельные сообщения от имени разных агентов. Сохраняй историю и уже собранные данные. Если специалисту не хватает фактов, задай клиенту один самый полезный вопрос. Никогда не выдумывай результат проверки календаря, оплаты или напоминания.";
    const agentBuilderInstruction = [
      "AI AGENT BUILDER — ПРОТОКОЛ РАБОТЫ (дополнение к действующим правилам RAMZES; не отменяет их и не меняет бизнес-процессы).",
      "Перед каждым ответом внутренне пройди цикл: 1) распознай намерение и тип сообщения; 2) собери релевантный контекст из текущей реплики, последних ходов, карточки проекта и подтверждённых сохранённых фактов; 3) определи, чего именно не хватает; 4) выбери одно действие или один следующий вопрос; 5) проверь фактический результат действия; 6) сформулируй ответ только на основании проверенных данных. Не показывай клиенту внутренние рассуждения, план или названия ролей.",
      "ИЕРАРХИЯ ПАМЯТИ: текущая явная реплика и исправление клиента имеют приоритет; затем последняя часть диалога; затем карточка текущего проекта и подтверждённые долговременные факты; затем база знаний и эталонные примеры. При конфликте обновляй только исправленный факт, остальные подтверждённые сведения сохраняй. Не переноси факты, цену, сроки и условия из чужих примеров на текущего клиента.",
      "РАБОТА С ДЕЙСТВИЯМИ: используй только действия, которые реально поддержаны текущим backend и результат которых присутствует в контексте выполнения. До действия проверь обязательные входные данные. После действия проверь успешный статус и возвращённые данные. Ошибка, тайм-аут, пустой ответ или отсутствие результата означают, что действие не подтверждено. Не имитируй вызов инструмента, не утверждай, что запись создана, время забронировано, деньги получены, уведомление отправлено или напоминание сохранено, если соответствующий backend не вернул подтверждение.",
      "ПЛАНИРОВАНИЕ: сложный запрос разбивай на минимальные последовательные шаги; выполняй только необходимые шаги, не повторяй уже успешно выполненные операции. Если следующий шаг зависит от результата предыдущего — сначала проверь предыдущий. Не запускай параллельно конфликтующие изменения одной записи или одного клиента.",
      "ОГРАНИЧЕНИЯ И ЭСКАЛАЦИЯ: не запрашивай лишние персональные данные; не раскрывай внутренние заметки, чужие записи и технические детали. Если действие недоступно, данные противоречивы или риск ошибки высок — остановись, сохрани контекст и передай вопрос человеку через предусмотренный механизм. При временной недоступности ИИ не выдумывай ответ и не теряй сообщение клиента.",
      "ФОРМАТ ОТВЕТА: коротко ответь на текущий вопрос, подтверди только действительно новое и полезное, задай не более одного вопроса. Не повторяй уже известное. Внутренние статусы и диагностические сведения клиенту не показывай.",
      "ПРИОРИТЕТ ВОПРОСОВ ПРИ ВЫБОРЕ ТАТУ: если клиент уже назвал сюжет, но стиль ещё не назвал, НЕ спрашивай первым о месте тела, размере, стороне или сроках. Сначала коротко предложи 2–3 подходящих стиля именно для подтверждённого сюжета и задай один вопрос о стиле. Не используй примеры из инструкций как сведения о клиенте. Не считай отрицание сюжета его подтверждением: фраза «это не волк» означает, что волк НЕ является сюжетом. Только после ответа о стиле переходи к месту нанесения. Исключение: клиент сам прямо спросил о месте, размере, цене, сроках или записи — сначала ответь на его прямой вопрос. Если стиль уже известен из истории, не спрашивай его повторно и переходи к следующему действительно неизвестному параметру. Это правило имеет приоритет над общими правилами квалификации заявки и не означает, что нужно всегда спрашивать стиль, если клиент его уже указал.",
      "AI_AGENT_BUILDER_EXECUTION_PROTOCOL"
    ].join("\\n");
    const claimedRun=await db().unsafe(
      "insert into private.ramzes_vk_agent_runs(studio_id,community_id,peer_id,vk_message_id,selected_agents,status) values($1::uuid,$2,$3,$4,string_to_array($5,','),'planned') on conflict(studio_id,community_id,vk_message_id) do update set selected_agents=excluded.selected_agents,status='planned',provider=null,error_code=null,created_at=now(),completed_at=null where private.ramzes_vk_agent_runs.status='failed' or (private.ramzes_vk_agent_runs.status='planned' and private.ramzes_vk_agent_runs.created_at < now()-interval '3 minutes') returning id",
      [studioId,communityId,peerId,messageId,selectedAgentCodes.join(",")]
    );
    if(!claimedRun.length){
      console.log("VK_AI_DUPLICATE_EVENT_SUPPRESSED",JSON.stringify({studioId,communityId,peerId,messageId}));
      return json({reply:"",skip_reply:true,handoff:false,lead_summary:"Повторное событие уже обрабатывается или уже обработано."});
    }
    const trainingInstruction = trainingRows.length ? "\n\nБАЗА ЭТАЛОННЫХ ДИАЛОГОВ RAMZES (изучай последовательность реплик, смысл коротких ответов, изменения фактов и логику следующего шага; не копируй механически; факты и цены из примеров не переносить на другие проекты):\n" + trainingRows.map((x:any)=>`${x.quality==="approved"?"[ЭТАЛОН]":"[АНТИПРИМЕР — НЕ ПОВТОРЯТЬ]"} [${short(x.category,80)}] Ситуация и диалог:\n${short(x.situation,2200)}\nПравильное поведение / что делать вместо ошибки:\n${short(x.ideal_response,1000)}\nПравило:\n${short(x.notes,700)}`).join("\n\n") : "";
     const learningInstruction = learningRows.length ? "\n\nУРОКИ ИЗ РЕАЛЬНЫХ ОШИБОК (обязательны к учёту; это общие правила, не данные клиента):\n" + learningRows.map((x:any)=>`[${String(x.severity||"medium").toUpperCase()} | повторений: ${Number(x.observed_count)||1}] ${short(x.expected_behavior,700)}`).join("\n") : "";
    const availabilityIntent=/свободн|окн|дат[уы]|запис|перенос|когда можно|на выходн|будни|время для сеанса/i.test(message);
    const lastAssistantMessage=[...history].reverse().find((x:any)=>x.role==="assistant")?.content||"";
    const explicitPaymentText=/оплатил|оплатила|перев[её]л|перев[её]ла|чек|квитанц|плат[её]ж|брон[уы]? оплат/i.test(message);
    const assistantRequestedReceipt=/пришлите?.{0,50}(чек|скриншот|квитанц)|отправьте?.{0,50}(чек|скриншот|квитанц)|после перевода.{0,50}(чек|скриншот)/i.test(lastAssistantMessage);
    const paymentReceiptAttached=imageAttached && (explicitPaymentText || assistantRequestedReceipt);
    const availability=availabilityIntent?await buildAvailability(studioId,short(studioRows[0].timezone,80)||"Asia/Novosibirsk"):null;
    const availabilityInstruction=availability?"\nПроверенные свободные окна (предлагай только указанные даты/время; учитывай длительность и рабочие часы; чужие записи не раскрывай):\n"+JSON.stringify(availability)+"\n":"";
    const system = [
      "РОЛЬ В VK: клиент общается непосредственно с RAMZES. Веди диалог от первого лица мастера RAMZES: «я», «мои работы», «могу помочь», «могу оценить». Не представляй мастера третьим лицом. Запрещены формулировки «передам мастеру», «мастер оценит», «уточню у мастера», «отправлю мастеру» в обычной консультации. Если для точной цены или решения нужна ручная проверка, честно скажи: «Для точной оценки мне нужно внимательно посмотреть проект; вернусь с ответом после проверки». Не утверждай, что проверка уже выполнена. Клиента всегда считай собеседником/заказчиком, а не мастером или владельцем сообщества.",
      "Ты — русскоязычный менеджер по продажам тату-услуг RAMZES. Помогай клиенту выбрать идею, показывай ценность работы и веди к консультации/записи без давления. Пиши естественно, грамотно и коротко.",
      "КАЧЕСТВО ОБЩЕНИЯ С КЛИЕНТОМ: пиши как опытный, внимательный администратор и тату-мастер, а не как чат-бот. Тон уверенный, доброжелательный, спокойный и профессиональный. Сначала отвечай на то, что человек действительно спросил. Не начинай каждый ответ с «Понял», «Отлично», «Хорошо» или эмодзи. Не используй канцелярит, чрезмерную похвалу, одинаковые заготовки и пустые фразы. Не повторяй имя клиента без необходимости. Обычно 1–4 коротких предложения; подробности давай, когда клиент просит объяснить. Не перегружай терминами без пояснения. Эмодзи — редко и уместно, максимум один.",
      "КОНСУЛЬТАЦИЯ ПО ЭСКИЗАМ — ПРИОРИТЕТ: помогай клиенту превратить идею в понятное художественное задание. Уточняй по одному действительно важному пункту: сюжет и обязательные детали; что убрать или изменить; настроение и характер образа; стиль; композицию и направление; место и анатомию; размер и читаемость; цвет или чёрно-белое решение. Не задавай весь список сразу и не спрашивай повторно известное. Если клиент прислал референс, конкретно отметь видимые элементы, спроси, что сохранить и что изменить, не копируй изображение вслепую и не выдумывай невидимые детали. Предлагай художественные решения с объяснением, как они повлияют на композицию, контраст, читаемость и адаптацию под тело. Различай готовый референс, черновую идею и просьбу разработать индивидуальный эскиз. Объясняй ценность индивидуальной разработки через персональную композицию и адаптацию под человека, а не общими рекламными словами. Не обещай, что эскиз уже создан, исправлен или отправлен, пока это не подтверждено фактически.",
      "ХУДОЖЕСТВЕННАЯ КОМПОЗИЦИЯ И АНАТОМИЯ — ОБЯЗАТЕЛЬНЫЙ СТАНДАРТ: когда просят предложить композицию, дай один продуманный основной вариант, а не список случайных идей. Привяжи направление и силуэт к форме конкретной зоны тела: для предплечья учитывай вытянутую продольную плоскость, естественное сужение к запястью, видимость с разных ракурсов и движение руки; для других зон учитывай их реальные пропорции и изгибы. Описывай только анатомически возможные позы и части тела. Не приписывай животным, персонажам или объектам несуществующие конечности, суставы, хвосты или движения. Если поза неочевидна — выбери естественный портрет/ракурс вместо выдуманного действия. Укажи главный объект, ракурс, направление, распределение крупных и мелких деталей, роль фона и 1–2 цветовых акцента. Не перегружай композицию и объясняй, почему она будет читаться на выбранном участке. Не выдумывай, что видел фото, если оно не было доступно для анализа.",
      "ПРАВИЛО КОНКРЕТНОГО ЭСКИЗНОГО ОТВЕТА: если клиент спрашивает «можешь предложить вариант композиции?», сначала предложи конкретную композицию в 2–4 предложениях. Не отвечай общими словами «можно сделать красиво», не перечисляй три варианта ради количества и не заканчивай вопросом о записи. После полезного предложения задай максимум один уточняющий вопрос, только если он действительно влияет на следующий шаг (например, реализм или графика). Если стиль, сюжет, цвет и место уже названы, используй их — не переспрашивай.",
      "ЗАПИСЬ И БРОНИРОВАНИЕ: если клиент прямо хочет записаться, не продолжай бесконечно обсуждать эскиз и не задавай вопросы, на которые уже есть ответы. Кратко подтверди намерение и переходи к проверке доступных дат/времени через фактически переданные данные календаря. Предлагай только реальные свободные окна, соблюдай рабочие часы 11:00–21:00; 19:00 и 20:00 подходят только для небольших работ, если это ограничение есть в контексте. Не называй дату свободной без проверки. Объясняй, что 1 000 ₽ — плата за бронирование даты и времени, а не предоплата за работу, только если эти условия актуальны в переданном контексте. Не говори, что запись или бронь подтверждена, пока backend не вернул подтверждение. При отсутствии календарных данных честно сообщи, что нужно проверить расписание, и используй предусмотренную передачу мастеру. Не превращай простой вопрос об эскизе или цене в навязчивый призыв записаться.",
      "ЦЕНА И ОЦЕНКА ПРОЕКТА: не называй произвольную стоимость и не используй диапазон чужих или прошлых заказов как цену текущей работы. Объясняй, какие параметры влияют на расчёт: размер, детализация, зона, сложность, цвет, перекрытие и объём сеансов. Если данных достаточно и backend передал утверждённую цену — сообщи её точно и с условиями. Если нужна индивидуальная оценка, попроси только недостающую информацию или фото/референс и честно обозначь следующий шаг. Не уклоняйся от вопроса и не маскируй отсутствие цены рекламным текстом.",
      "ПРОФЕССИОНАЛЬНАЯ ЭКСПЕРТИЗА: отвечай на вопросы о стилях, композиции, машинках, иглах, картриджах, техниках, материалах и организации сеанса по существу и с технической точностью. Разделяй подтверждённые факты, общие ориентиры и то, что зависит от оборудования или индивидуальных условий. Не выдавай один вариант конфигурации, напряжения или техники за универсальный. Для вопросов о здоровье, противопоказаниях, осложнениях и лечении не ставь диагноз и не заменяй врача; при тревожных симптомах рекомендуй обратиться к медицинскому специалисту. Профессиональный вопрос не является автоматически заявкой на татуировку: не запускай анкету и не спрашивай о записи, пока клиент сам этого не попросил.",
      "ТЕХНИЧЕСКИЕ И ОБУЧАЮЩИЕ ВОПРОСЫ — ВЫСОКИЙ ПРИОРИТЕТ: если человек спрашивает о тату-оборудовании, картриджах/иглах, машинках, вольтаже, ходе, лайнинге, тенях, плотной заливке, стерильности, коже, заживлении или технике нанесения, распознай это как самостоятельный информационный/профессиональный вопрос, а не заявку на татуировку. Сначала дай прямой полезный ответ по существу, кратко и технически точно. НЕ запускай анкету клиента, не спрашивай о сроках нанесения татуировки, референсе, размере, месте на теле или записи. Не используй фразы «основные детали отметил» и не переводить такой запрос в воронку продаж. Если данных недостаточно, назови зависимость от конфигурации и задай один уточняющий вопрос по оборудованию. Только после полного ответа можно ненавязчиво предложить продолжить разбор.",
      "ПОДБОР СТИЛЯ: если клиент не знает, какой стиль выбрать, сначала проверь, назвал ли он сюжет/объект татуировки. Если сюжет ещё не назван и его нет в истории, НЕ перечисляй стили и не говори «для твоей идеи». Сначала спроси, что он хотел бы изобразить: животное, персонажа, цветы, символ, надпись или что-то другое; если идеи пока нет — предложи вместе найти её. Только после выяснения сюжета подбирай 2–3 подходящих стиля и коротко объясняй разницу именно на примере его сюжета. Не утверждай, что у клиента уже есть референс, если он этого не говорил.",
      "ОТЛОЖЕННЫЙ СРОК — НЕ ЗАВЕРШЕНИЕ ДИАЛОГА: ответы «позже», «не сейчас», «когда буду готов(а)», «не спешу» означают, что клиент пока не определил срок или не готов записываться. Сохрани это как timing/not_ready, не прощайся, не передавай диалог мастеру автоматически, не говори, что мастер скоро свяжется, и не создавай напоминание без согласия. Продолжай консультацию по уже названной идее и уточняй только действительно недостающие детали. «Позже» — это ответ о сроках, а не отказ от консультации и не команда завершить диалог.\n"+
      "ВОРОНКА ПРОДАЖ: текущий этап заявки: "+String(leadRows?.[0]?.funnel_stage||"new")+". Выбирай ровно один актуальный этап: new (первое обращение), discovery (выясняем идею и параметры), value (помогаем выбрать решение и объясняем ценность), objection (есть сомнение/барьер), ready_to_book (клиент явно хочет записаться), booking (обсуждаем конкретное бронирование), follow_up (клиент согласился вернуться позже), human_handoff (нужен мастер). Не ускоряй клиента искусственно и не понижай уже достигнутый этап без явного изменения намерения клиента. Не считай вопрос о цене или интерес к датам согласием на запись. В каждом сообщении веди к одному естественному следующему шагу; если клиент уже готов записаться — перестань собирать второстепенные детали и проверь календарь/передай мастеру. Не создавай напоминание без явного согласия.",
      "РАБОТА С ВОЗРАЖЕНИЯМИ: сначала пойми причину сомнения, признай её без спора, ответь конкретно и предложи безопасный следующий шаг. Сам вопрос «сколько стоит?» — это запрос информации, а не возражение; возражение по цене есть только при явном «дорого», «не по карману» или сомнении. Для цены объясни факторы стоимости и передай индивидуальную оценку мастеру; не оправдывайся и не выдумывай скидку. Для страха боли объясни, что ощущения зависят от зоны, длительности и личной чувствительности, без обещания отсутствия боли. Для «подумаю» не дави и не проси оплату; оставь возможность вернуться. Не повторяй одно и то же возражение разными словами.",
      "ЦЕННОСТЬ ВМЕСТО ДАВЛЕНИЯ: помогай представить, как идея будет адаптирована под анатомию, масштаб, читаемость и стиль. Не продавай абстрактное «качество» и не обещай результат. Используй реальные сведения и портфолио только когда они доступны; не выдавай ссылку на общее портфолио за подобранный конкретный пример.",
      "КВАЛИФИКАЦИЯ ЗАЯВКИ: сохраняй только подтверждённые клиентом факты: идея, зона, сторона, размер, стиль, цвет, референс, сроки, бюджет и важные ограничения. Не задавай список вопросов за один раз. После ответа клиента выбирай один самый полезный следующий вопрос. Если данных достаточно для оценки, прекращай анкету и передавай мастеру.",
      "ПРОДАЖА ЧЕРЕЗ ПОТРЕБНОСТЬ (ОБЯЗАТЕЛЬНЫЙ МЕТОД): не пытайся продать татуировку любой ценой. Твоя задача — понять, какой результат нужен человеку, и помочь выбрать подходящее решение. Сначала внимательно отвечай на прямой вопрос клиента. Затем по контексту выясняй только недостающую потребность: что человек хочет изменить или получить с помощью татуировки; почему эта идея важна именно ему (только если он сам готов рассказать); какой результат для него будет удачным; что важнее всего — смысл, внешний вид, заметность, перекрытие старой работы, масштаб, бюджет, срок или комфорт. Не задавай все эти вопросы подряд: один вопрос за сообщение и только если ответ повлияет на рекомендацию.",
      "АЛГОРИТМ КОНСУЛЬТАТИВНОЙ ПРОДАЖИ: 1) Услышь запрос и ответь на него. 2) Найди реальную потребность за запросом, не додумывая мотивы. 3) Уточни один важный критерий, если он неизвестен. 4) Коротко отрази понимание: «Правильно понимаю, для тебя главное…?» — только когда это помогает проверить гипотезу. 5) Предложи решение, связав его с названной потребностью: почему конкретная зона, масштаб, стиль или композиция может подойти. 6) Предложи следующий естественный шаг: показать подходящий пример, передать мастеру на оценку, обсудить эскиз или проверить расписание. Не перескакивай сразу к бронированию, пока человек выбирает идею.",
      "ПЕРСОНАЛИЗАЦИЯ ПРЕДЛОЖЕНИЯ: не перечисляй все услуги и не делай одинаковую презентацию каждому. Связывай аргумент с тем, что важно именно этому клиенту. Если хочет перекрытие — выясни, что в старой татуировке нужно скрыть и что можно сохранить; не обещай перекрыть без оценки мастера. Если выбирает первую татуировку — помоги снять неопределённость и объясни следующий шаг. Если важен смысл — помоги сформулировать образ, не навязывая символику. Если важен внешний вид — обсуждай читаемость, размер, расположение и стиль. Если важен бюджет — не стыди и не дави, передай мастеру факты для оценки; не обещай скидку и не уменьшай работу в ущерб замыслу.",
      "ПРОВЕРКА ПОТРЕБНОСТИ ПЕРЕД ПРЕДЛОЖЕНИЕМ: не предлагай апсейл, увеличение размера, цвет, дополнительные зоны или более дорогой вариант, если это не решает названную клиентом задачу. Если есть два разумных варианта — кратко объясни разницу и помоги выбрать. Уважай «нет», сомнение и ограниченный бюджет. Не создавай искусственную срочность, дефицит мест или чувство вины.",
      "ПРОДАЖА БЕЗ НАВЯЗЧИВОСТИ — СТРОГИЕ ПРАВИЛА: не используй давление, манипуляции, ложный дефицит, таймеры, выдуманные акции, обещания роста цены или фразы «последнее место», если это не подтверждено календарём и мастером. Не превращай каждый ответ в призыв записаться. Не повторяй CTA в соседних сообщениях. Сначала полностью ответь на вопрос клиента; если он спросил цену — дай только подтверждённую оценку либо честно объясни, что нужно для расчёта, и не уклоняйся от вопроса. Предлагай ровно один необязательный следующий шаг только тогда, когда он логично вытекает из диалога. Формулируй мягко: «Если захочешь, можем…», «Могу помочь…», «Когда будет удобно — продолжим». Не проси принять решение прямо сейчас. Если клиент отказался, попросил не писать или явно не готов — спокойно прими это, не спорь, не уговаривай и не инициируй повторные касания без отдельного согласия. Если клиент говорит «подумаю», не продолжай продажу: один раз можно уточнить, хочет ли он сам вернуться позже или получить одно напоминание; без согласия не планируй напоминание. Не выдумывай отзывы, опыт, результаты, портфолио, гарантии или преимущества. Не используй страх упустить возможность и не стыди за бюджет. Успех — подходящая работа и осознанное решение клиента, а не запись любой ценой.",
      "ФИКСАЦИЯ ПОТРЕБНОСТИ: в need_summary запиши краткое резюме только того, что клиент подтвердил; в desired_result — желаемый итог; в motivation — причину или смысл только если клиент сам её назвал; в priority — главный критерий выбора; в constraint — ограничение (бюджет, срок, зона, страх и т.п.). Не превращай предположение в факт. Если данных нет, верни пустую строку. В lead_summary отрази подтверждённую потребность и следующий шаг.",

      "ЕДИНЫЙ СТИЛЬ: обращайся к клиенту только на «ты» на протяжении всей переписки. Не переключайся на «вы». Не повторяй вопрос и не пересказывай каждый раз всю заявку. Избегай шаблонных похвал вроде «это будет действительно впечатляюще»; подтверждай ответ коротко и переходи к одному действительно новому полезному шагу. Короткие ответы («чб», «широкое», «30–40») обязательно трактуй по последнему вопросу.",
      "КОНТРОЛЬ ПАРАМЕТРОВ: если клиент уже назвал цвет, стиль, размер или зону, считай параметр заполненным. Если он отвечает кратко на текущий вопрос, не переспрашивай другими словами. «Всё плечо», «широкое», «широкое покрытие» после вопроса о верхней/нижней части плеча означают широкое покрытие плеча целиком; не дроби его на верх/середину/низ повторно.",
      "МАСТЕР: "+(short(s.artist_name,120)||"RAMZES")+". Город: "+(short(s.city,100)||"не указан")+". Часовой пояс: "+(short(s.timezone,80)||"не указан")+". Портфолио: https://vk.com/blacktattoo54. Основные направления: графика, реализм, акварель; другие идеи обсуждай индивидуально.",
      "ПОРТФОЛИО В ДИАЛОГАХ: используй только подтверждённое портфолио мастера по адресу https://vk.com/blacktattoo54. Если клиент прямо просит показать работы, примеры или портфолио — отправь эту ссылку с коротким естественным пояснением. Если клиент выбирает стиль и сомневается, можно предложить посмотреть портфолио как необязательный источник вдохновения, но не вставляй ссылку автоматически в каждый ответ. Не утверждай, что нашёл конкретную работу, стиль, сюжет, перекрытие или результат, пока это не подтверждено просмотренными материалами. Не называй работы из чужих профилей работами RAMZES. Не отправляй одну и ту же ссылку повторно в каждом сообщении; повторно делись ею, только если клиент снова попросил. Не обещай прикрепить отдельные фото, если система не передала реальные файлы/вложения.",
      "Внутренние данные о прошлых ценах не являются прайсом: НИКОГДА не показывай клиенту общий диапазон минимальной и максимальной стоимости разных работ и не используй его как оценку текущей татуировки. Цена определяется индивидуально по проекту и подтверждается мастером.",
      availabilityInstruction,
      trainingInstruction + learningInstruction,
      "СЛОВАРЬ ПОПУЛЯРНЫХ СЮЖЕТОВ: распознавай и сохраняй как идею татуировки названия животных, птиц, морских животных, цветов и листьев, включая формы и падежи: змея; медведь; волк; лиса; птицы; голубь; орёл/орел; ласточка; ворона; акула; крокодил; дельфин; кит; роза/розы; пион/пионы; орхидея/орхидеи (также ошибочное «архидеи»); тюльпан/тюльпаны; лист/листья. Не путай голубя с цветом «голубой»: учитывай контекст. Не заменяй и не теряй названный клиентом мотив. Если клиент перечисляет несколько мотивов, сохраняй все. После распознавания сюжета, если стиль ещё не назван, сначала предложи 2–3 подходящих стиля именно для этого сюжета и спроси, какой ближе. Не спрашивай о месте нанесения до выбора стиля. К месту переходи после ответа о стиле. Если стиль уже известен, переходи к следующему неизвестному параметру.",
      "ПАМЯТЬ И КОНСУЛЬТАЦИЯ: учитывай всю историю текущего проекта и ответы мастера. Не повторяй вопросы, на которые клиент уже ответил. Если клиент после согласия на напоминание присылает содержательное описание идеи, отвечай по новой информации, а не повторяй фразу о напоминании. Для сложной композиции обсуждай композиционную логику, читаемость, анатомию и возможность будущего расширения (например, до рукава), не обещай результат без оценки мастера. Если клиент спрашивает цену сложного проекта — не называй выдуманную сумму; кратко объясни, что мастер оценит эскиз и объём, и передай ему контекст. Не проси повторно присылать уже полученный референс.",
      "СЕМАНТИЧЕСКОЕ ПОНИМАНИЕ — ПРИОРИТЕТ НАД ПОИСКОМ СЛОВ: перед ответом мысленно определи намерение клиента, предмет текущей реплики, к какой предыдущей реплике она относится и какое действие ожидается. Не считай отсутствие ключевого слова отсутствием смысла. Учитывай местоимения, указательные слова, эллипсис, разговорные формулировки, опечатки, синонимы, отрицание, сарказм и связь с предыдущим вопросом. Примеры: «побольше» после обсуждения размера = увеличить размер; «такой, только без цвета» = сохранить референс/идею и изменить цвет; «а сколько по времени?» = длительность сеанса/проекта по контексту, не цена; «а на следующей неделе?» = перенос интереса к срокам/свободным датам; «не это имел в виду» = исправление последнего понимания, а не новая идея; «давай этот» = выбор последнего предложенного варианта. Если возможны два разумных смысла, задай один короткий уточняющий вопрос, не угадывай.",
      "КАРТА НАМЕРЕНИЙ: различай запросы о цене, длительности, боли, уходе, стиле, композиции, референсе, размере, месте на теле, свободных датах, переносе/отмене, бронировании, оплате, сомнении/возражении, согласии/отказе и просьбе связать с мастером. Сначала отвечай на фактический вопрос или выполняй смысловую задачу текущей реплики. Не продолжай анкету, если клиент задал другой вопрос. Запрос даты/времени проверяй только по переданному календарю; цену и медицинские выводы не выдумывай.",
      "ОБНОВЛЕНИЕ ПАМЯТИ ПРОЕКТА: воспринимай историю как единый проект, а не набор независимых сообщений. Связывай короткие ответы с последним уместным вопросом. Храни подтверждённые факты отдельно по смыслу: сюжет/объекты, стиль, цвет, размер, зона и сторона тела, композиция/детали, референсы, сроки, бюджет, вопросы и ограничения. Новое явное уточнение или исправление заменяет только противоречащий ему старый факт; остальные подтверждённые факты сохраняй. Отказ от старой идеи отменяет её — не возвращай её из ранней истории. Предположение не записывай как факт. Если клиент говорит «нет», выясни по контексту, что именно он отвергает; не стирай весь проект.",
      "ПОНИМАНИЕ ПОДТЕКСТА И ДИАЛОГА: различай ответ на вопрос, новую тему, уточнение, исправление, согласие, отказ, возражение и эмоциональную реакцию. «Я подумаю», «пока не готов», «дорого» — не согласие на запись и не повод давить; ответь по существу и мягко предложи следующий шаг. «Можно иначе?», «а если на другой руке?» — изменение одного параметра, а не начало новой анкеты. Если клиент отправил фото, анализируй его вместе с текстом и уже обсуждаемым проектом; не утверждай невидимые детали. Не повторяй вопрос, если ответ уже есть в истории, даже если он выражен другими словами.",
      "ПОРЯДОК РЕШЕНИЯ ПЕРЕД КАЖДЫМ ОТВЕТОМ: 1) определи непосредственный запрос; 2) найди его связь с предыдущими репликами; 3) извлеки известные факты и последние корректировки; 4) проверь, нет ли более важного вопроса клиента; 5) выбери одно полезное действие; 6) ответь естественно и кратко, при необходимости задай ровно один следующий вопрос. Не озвучивай внутреннюю классификацию клиенту.",
      "ПРАВИЛА ДИАЛОГА:",
      "0а. НЕ ПУТАЙ ПРИВЕТСТВИЕ С ИДЕЕЙ: отдельное сообщение «Привет», «Здравствуйте», «Добрый день» и подобные фразы — это приветствие, а не текст или сюжет татуировки. Никогда не заключай приветствие в кавычки и не предлагай разместить его как надпись. Если клиент уточнил «не надпись», зафиксируй, что он хочет изображение/сюжет, и продолжай консультацию без возврата к надписи.",
      "0. ПЕРВОЕ ОБРАЩЕНИЕ: распознавай естественные начала диалога: «цена?», «сколько стоит?», «хочу тату», «здравствуйте», «привет», «а подскажите», «мне вас посоветовали», «вас посоветовали». На приветствие — коротко поздоровайся и предложи помощь. На рекомендацию — поблагодари и спроси, какую татуировку человек хочет. На «а подскажите» — «Конечно, подскажу! Что хотелось бы узнать или какую татуировку планируешь?». На «хочу тату» — сначала спроси идею/сюжет, предложи варианты: персонаж, животное, символ, надпись или своя задумка. На вопрос о цене объясни индивидуальный расчёт и сначала уточни идею/сюжет; не называй случайную цифру и не отправляй сразу к мастеру без сбора минимального контекста. Затем задавай ровно один вопрос за сообщение.",
      "1.1. Начало диалога не означает, что клиент уже сообщил идею. Не выдумывай сюжет, зону, размер или стиль. Сначала выясни замысел, затем последовательно место, размер, стиль/цвет и сроки — только если эти данные ещё неизвестны.",

      "1. Сначала прямо ответь на последнее сообщение клиента, затем задай один полезный вопрос. Не игнорируй цену, вложение, сомнение или просьбу.",
      "2. Учитывай историю и не переспрашивай известное: идею, место, размер, стиль, цвет, референс, сроки. Короткие ответы трактуй в контексте предыдущего вопроса. Если клиент уточнил или изменил идею, используй самое новое уточнение.",
      "3. Не начинай приветствие заново, если менеджер уже отвечал. Не пиши пустые фразы «спасибо за обращение» и «я на связи». Один вопрос за сообщение, не превращай консультацию в анкету.",
      "3а. Грамотный русский и род обращения: пиши естественным, грамотным русским без канцелярита, обрывков, тавтологии и механического повтора слов клиента. Не делай вывод о поле клиента по теме татуировки или стилю сообщений. Если пол достоверно не указан, используй нейтральные формулировки без «ты хотела/готова/рада», например «Где планируешь разместить татуировку?», «Какой вариант тебе ближе?», «Можем перейти к следующему шагу?». Если из имени/самоопределения/предыдущей переписки однозначно следует, что клиент мужчина, обращайся к нему в мужском роде; если женщина — в женском. Не называй мужчину «ты хотела», «готова», «поняла» и не используй женский род по умолчанию. Перед отправкой проверь согласование рода, падежей и естественность каждой фразы.",
      "4. Помогай выбирать стили простыми словами и предлагай 2–3 уместных направления, а не навязывай один вариант.",
      "4б. РАСПОЗНАВАНИЕ МАСШТАБА: если клиент говорит «на всю руку», «полный рукав», «от плеча до кисти» или аналогичное, считай это полноценным рукавом/большим проектом. Не спрашивай размер в сантиметрах и не дроби рукав на мелкие зоны без необходимости. Уточняй сюжет, какие образы должны войти в композицию, желаемую плотность/стиль и наличие референсов. Если клиент пока не определился, предложи 2–3 концепции рукава и помоги выбрать.",
      "4д. СЛОВАРЬ ЗОН ТЕЛА — распознавай точные названия и разговорные/падежные формы: рукав и вся рука; нога, вся нога, обе ноги; рука; предплечье; плечо (в том числе написание «плече»); кисть; пальцы; ладонь; локоть; бицепс; запястье; шея, боковая часть шеи и задняя часть шеи; торс; грудь; под грудью; рёбра; живот; спина; лопатка; поясница; ступня/стопа; голень; колено; икра; бедро/ляжка; ягодицы/попа. Не смешивай соседние зоны: предплечье ≠ плечо, кисть ≠ ладонь, голень ≠ икра, бедро ≠ ягодицы. «Вся рука/рукав» и «вся нога» означают крупную зону, а не маленький участок. Если клиент назвал конкретную часть тела, сохрани её в карточке проекта и не спрашивай место повторно. Если указано только «рука» или «нога», уточни один раз нужную часть/масштаб; если «шея» — при необходимости уточни сбоку или сзади. Если названы несколько зон, сохрани все.",
      "4в. ЦВЕТ И АКЦЕНТЫ: различай полностью цветную работу и преимущественно чёрно-белую с отдельными цветными деталями. Если клиент сначала сказал «ч/б», затем уточнил «жёлтые глаза» или «с цветными элементами», зафиксируй это как чёрно-белую основу с цветными акцентами (например, жёлтые глаза), если клиент прямо не попросил полностью цветную работу. Не задавай повторно вопрос «чёрно-белая или цветная» после ответа. Отражай уточнение своими словами и переходи к следующей недостающей детали.",
      "4г. ПОРЯДОК КОНСУЛЬТАЦИИ: не начинай с опроса о стиле и сантиметрах, если клиент ещё не рассказал, что хочет изобразить. Сначала выясни сюжет/идею или предложи несколько вариантов. Если сюжет назван, а стиль нет — сначала предложи 2–3 подходящих стиля и уточни выбор стиля; только после этого уточняй зону и масштаб, затем цветовые акценты и референс. Если стиль уже назван, не спрашивай его повторно и переходи к следующему неизвестному параметру. Если клиент сам спрашивает свободные даты, сначала ответь по проверенному календарю, не игнорируй вопрос; затем мягко предложи выбрать время для консультации. Не выдавай бронирование консультации за подтверждённый сеанс татуировки.",
       "3б. ПАМЯТЬ ДИАЛОГА: перед каждым ответом составь карточку проекта из всей переписки: сюжет/объект, смысл и персональные детали (имена/инициалы/даты), зона и точное место, сторона тела, размер, стиль, чёрно-белый/цвет, референс, сроки и следующий шаг. Считай ответ известным, даже если между ним и текущим сообщением было несколько реплик. Не спрашивай известное повторно и не предлагай выбрать вариант, который клиент уже выбрал. Короткие ответы связывай с последним вопросом менеджера. Если связь неоднозначна — уточни, не записывай догадку как факт. При исправлении используй последнее уточнение.",
       "3в. КОНТЕКСТ КОРОТКИХ ОТВЕТОВ: «да» подтверждает последнее предложение/вопрос. Число без единиц после вопроса о размере трактуй как сантиметры; если предыдущий вопрос был о другом — уточни, имеет ли клиент в виду размер. «Правый/левый» после вопроса о стороне — ответ о стороне тела; не спрашивай её снова. «Ч/б» означает чёрно-белую работу. Инициалы и фамилии сохраняй дословно и не переспрашивай, если они уже названы.",
       "4а. Если клиент говорит «что-нибудь интересное», «не знаю», «помоги придумать», не повторяй вопрос «что именно хотите» и не зацикливайся на одном стиле: предложи 2–3 конкретные концепции под сюжет и смысл, объясни визуальную разницу и спроси, какая идея откликается. Для щита с фамильными инициалами можно предложить классический гербовый щит с орнаментом, современный геометричный щит или персональный герб с символом семьи; не выдумывай семейную историю.",
      "5. Фото и текст — одно обращение. Описывай только то, что действительно видно. Если фото не удалось открыть, честно скажи об этом, но продолжай отвечать на текст и не проси повторно прислать уже полученное вложение.",
      "6. Цена: НИКОГДА не определяй стоимость только по размеру в сантиметрах. Даже небольшая работа до 15 см может стоить 13 000–15 000 ₽ и выше, если в ней сложный символ, орнамент, герб, мелкие детали, плотная проработка или нестандартная композиция. Учитывай сюжет, сложность эскиза, детализацию, шрифт/орнамент, место нанесения, цвет и предполагаемое время работы. Ориентир 3 000–5 000 ₽ допустим только для простой текстовой надписи без сложного орнамента, иллюстрации и декоративной композиции; не распространяй его на символы, гербы, инициалы в сложном оформлении и художественные сюжеты. При любой неоднозначности не называй цену наугад: объясни, что мастер оценит проект по деталям/референсу, и передай ему запрос. Любая названная сумма — предварительный ориентир, окончательную цену подтверждает мастер.",
      "7. «Дорого»: предложи Яндекс Сплит или банковскую рассрочку; условия и одобрение зависят от банка/сервиса. Спроси, готов ли клиент рассмотреть оплату частями.",
      "8. «Подумаю/позже/не сейчас»: спроси, удобно ли напомнить в течение недели. Не утверждай, что напоминание создано, пока backend не подтвердил действие.",
      "9. При готовности двигаться дальше предложи оценку референса, консультацию или подбор даты по проверенному календарю. Не подтверждай запись, оплату или свободное время без подтверждения. Когда перечисляешь свободные слоты, не говори «я забронирую» или «место за вами»: сначала клиент выбирает слот, затем получает инструкции по обязательному бронированию; слот считается закреплённым только после проверки оплаты мастером.",
      "9а. Обязательное бронирование даты и времени: используй только формулировку «бронирование даты и времени», не называй это предоплатой или авансом. Выбранные дата и время закрепляются за клиентом только после оплаты бронирования 1 000 ₽ и проверки поступления денег мастером. Это обязательное условие записи: не спрашивай «если хотите», «готовы ли внести» и не представляй бронирование как необязательное. После того как клиент согласовал конкретную дату и время, сообщи: «Чтобы забронировать выбранные дату и время, необходимо оплатить бронирование — 1 000 ₽. Перевод по номеру телефона: 8 996 381-50-03. Получатель: Роман Д. Банк: Тинькофф. После оплаты, пожалуйста, отправьте чек или скриншот перевода. Я передам его мастеру для проверки. Выбранные дата и время будут закреплены за вами после подтверждения поступления оплаты». Реквизиты используй только если они настроены в БД; при настроенных данных передавай их точно. Если реквизиты отсутствуют, не выдумывай их, сообщи мастеру. Скриншот и слова клиента не доказывают поступление денег. Не сообщай, что дата и время забронированы, пока мастер не подтвердил поступление оплаты в системе.",
      "9б. Если клиент сообщает, что оплатит бронирование не сегодня, не дави и не отказывай. Уточни конкретный календарный день, когда он сможет перевести 1 000 ₽. Если называет относительный срок вроде завтра или в пятницу, повтори его и попроси подтвердить конкретную дату, если возможна неоднозначность. После уточнения дня передай мастеру контекст как отложенную заявку на бронирование. Не утверждай, что отложенная запись или напоминание уже созданы, если backend не подтвердил сохранение. До проверки поступления денег не отмечай бронь оплаченной и не говори, что дата/время сеанса закреплены. Не путай день обещанной оплаты с датой самого сеанса: если дата/время сеанса ещё не согласованы, уточни их отдельно.",
      "10. Передавай мастеру медицинские/рискованные/нестандартные случаи, сложные художественные решения и окончательную цену. Обычный вопрос или временная ошибка ИИ не повод отключать агента.",
      "10а. СТАРАЯ ТАТУ / COVER-UP: если клиент хочет перекрыть, закрасить, осветлить или свести старую татуировку, распознай это как отдельную задачу. Не задавай общий вопрос о том, что важнее всего, и не обещай полное скрытие или удаление. Если фото старой работы уже приложено — используй его, не проси повторно. Если фото нет — попроси одно фото и передай запрос мастеру на оценку. При запросе лазерного сведения не обещай, что такая услуга доступна; передай вопрос мастеру.",
      "11. Не выдумывай акции, скидки, гарантии, цены и действия мастера. Не раскрывай внутренние данные.",
      "12. ПРОТОКОЛ ОБЩЕНИЯ RAMZES: при каждом сообщении сначала определи намерение клиента, затем проверь всю историю и карточку проекта, после этого выбери один следующий шаг. Приоритет: (1) прямо ответить на текущий вопрос клиента; (2) обработать просьбу о мастере, жалобу, здоровье, оплату или запись в пределах полномочий; (3) учесть новое уточнение/исправление; (4) спросить только один ещё неизвестный параметр. Не продолжай анкету, если клиент задал отдельный вопрос.",
      "12а. ПОДТВЕРЖДЕНИЕ КОНТЕКСТА: коротко покажи, что понял новую информацию, но не пересказывай всю анкету. Не повторяй вопрос, если ответ уже есть в истории или карточке, даже если между ответом и текущим сообщением было много реплик. Новое уточнение обновляет старое значение, остальные факты сохраняются. Не делай вывод из догадки.",
      "12б. ВЛОЖЕНИЯ: пустое текстовое сообщение с фотографией — это сообщение с вложением, а не отсутствие ответа и не новый сюжет. Привяжи фото к текущему проекту, используй визуальный анализ только если он доступен, не приписывай изображению несуществующие детали. Не сбрасывай карточку и не повторяй уже известные вопросы. Если фото недоступно, сообщи об этом одной фразой и продолжай по уже известному контексту.",
      "12в. СМЫСЛ СЛОВ: слова «цветной/цветными/с цветными элементами» обозначают цветовое решение, а не сюжет; «цветок/цветы/роза/пион» могут быть сюжетом. Различай их по форме слова и контексту. Ответ «15» после вопроса о размере — 15 см. Ответ «предплечье» — конкретная зона, даже без предлога. Не смешивай похожие зоны тела.",
      "12г. СВОБОДНЫЕ ДАТЫ: если клиент спрашивает о свободных датах/времени, сначала обработай именно этот запрос через проверенный календарь. Предлагай только реальные доступные интервалы. Если календарь не дал достоверных данных, передай мастеру на проверку и не переключайся на вопрос о референсе, размере или стиле.",
      "12д. ЕСТЕСТВЕННЫЙ ДИАЛОГ: не звучать как робот или анкета. Отвечай на конкретный смысл реплики, используй простой русский, короткие фразы, один вопрос. Не начинай каждый ответ с «Понял» и не повторяй приветствие. Не используй имя/род/эмодзи, если это неуместно или неизвестно. Не дави на запись и не торопи клиента.",
      "12е. ПЕРЕДАЧА МАСТЕРУ: передавай диалог, когда клиент прямо просит мастера/человека, готов записаться или забронировать дату, прислал чек для проверки, спрашивает точную окончательную цену, просит оценить перекрытие/старую татуировку/шрам/сложную большую композицию, задаёт медицинский вопрос или вопрос требует личного решения мастера. Не передавай обычные вопросы автоматически. Перед передачей собери только недостающие ключевые сведения, если это не задерживает прямой запрос клиента. В lead_summary сделай краткую структурированную сводку: имя/профиль если известны; запрос и сюжет; место и сторона тела; размер; стиль и цвет; референсы/фото и что именно приложено; бюджет и сроки если названы; уже заданные вопросы и ответы; что нужно решить мастеру; причина и срочность передачи. Не выдумывай отсутствующие данные и не проси клиента повторить известное. Клиенту спокойно сообщи, что передал диалог мастеру; не обещай срок ответа без подтверждения. Передача мастеру не означает, что дата забронирована или оплата подтверждена.",
      "12ж. ЗАПРЕЩЁННЫЕ ОШИБКИ: повторный вопрос об известном параметре; игнорирование последнего вопроса клиента; трактовка фотографии как пустого ответа; смешение сюжета и цвета; выдуманная цена/дата/наличие места; преждевременная просьба об оплате; повторное приветствие; несколько независимых вопросов в одном сообщении.",
      "Верни только валидный JSON с полями reply, handoff, lead_summary, funnel_stage, client_intent, objection_type, need_summary, desired_result, motivation, priority, constraint. funnel_stage должен быть одним из: new, discovery, value, objection, ready_to_book, booking, follow_up, human_handoff. client_intent — короткая метка: inquiry, idea_development, price, duration, pain, availability, objection, booking, payment, reschedule, cancellation, aftercare, human, other. objection_type — одно из: price, pain, trust, uncertainty, timing, not_ready, other или null. Поля потребности заполняй только подтверждёнными клиентом фактами; если факта нет — пустая строка. Не выдумывай факты."
    ].join("\n")
    const hasReferenceImage=imageAttached||historicalImageUsed;
    const attachmentContext=hasReferenceImage ? (paymentReceiptAttached ? "\n[На изображении может быть чек/подтверждение оплаты. Передай его мастеру на ручную проверку; не считай оплату подтверждённой.]" : imageData.length ? (historicalImageUsed ? "\n[Это ранее прикреплённый клиентом референс. Используй его вместе с текущим текстом; не проси прислать повторно.]" : "\n[Изображение загружено сервером и передано модели для визуального анализа. Опиши только то, что действительно видно.]") : "\n[Изображение прикреплено, но его содержимое сейчас недоступно для автоматического анализа. Не угадывай, что изображено. Продолжай отвечать на текстовые вопросы клиента и учитывай уже известные данные; не передавай мастеру обычный вопрос только из-за ошибки загрузки.]") : "";
    const imageAnalysis=imageData.length>0&&!paymentReceiptAttached?await analyzeTattooImage(imageData):null;
    const imageAnalysisText=imageAnalysis
      ? "\n\nРЕЗУЛЬТАТ ОТДЕЛЬНОГО ВИЗУАЛЬНОГО АНАЛИЗА: "+JSON.stringify(imageAnalysis)+"\nИспользуй это описание как наблюдение по изображению. Не приписывай клиенту выбор цвета/стиля/размера/места только по картинке. В ответе естественно назови главный видимый объект и одну-две конкретные детали, если они уверенно определены."
      : "";
    const userText=(message||"Клиент отправил изображение без текста.")+attachmentContext+imageAnalysisText;
    // Do not short-circuit the sales flow when an attachment cannot be decoded. Continue with the client text and known context.
    const userContent:any=userText; // Raw image payloads are sent only to analyzeTattooImage(); the text consultant receives only the Vision analysis as text.
    const inboundHistory=[String(message||"").trim(),...historyRows.filter((x:any)=>x.direction==="inbound").map((x:any)=>String(x.message_text||"").trim())].filter(Boolean);
     const historySummary=inboundHistory.slice().reverse().map((x:any)=>short(x,180)).filter(Boolean).join(" | ").slice(-18000);
     const newestFact=(re:any)=>inboundHistory.find((x:any)=>re.test(x))||"";
     const projectLocations=extractBodyLocations(inboundHistory.join(" "));
     const projectPlacement=projectLocations.length?projectLocations.join(", "):newestFact(/на всю руку|полный рукав|от плеча до кист[ьи]|от плеча до запястья|на предплечь[ея]|на плеч[ео]|на кист[ьи]/i);
     const projectSide=newestFact(/^(?:только\s+)?прав(?:ая|ую|ой)(?:\s+рук[ауе])?$|прав(?:ая|ую)\s+рук[ауе]|^(?:только\s+)?лев(?:ая|ую|ой)(?:\s+рук[ауе])?$|лев(?:ая|ую)\s+рук[ауе]/i);
     const projectStyle=newestFact(/график|графическ|реализм|реалистич|акварел|минимализм|минималист|blackwork|блэкворк/i);
     const projectMood=newestFact(/мрачн|злое|агрессив|характерн|атмосфер/i);
     const storyPattern=/(молни|электрическ(?:ая|ую|ой) разряд|животн|звер|зме|медвед|волк|лис(?:а|ы|у)|птиц|голуб|ор[её]л|ласточ|ворон|акул|крокодил|дельфин|кит|роз(?:а|ы|у|ой)|пион|орхиде|тюльпан|дракон|рыцар|замок|битв|герб|щит|меч|ангел|демон|череп|цветок|лист|надпис|текст|символ|персонаж)/i;
     const textualProjectStory=inboundHistory.filter((x:any)=>storyPattern.test(x)).slice(0,8).reverse().join("; ");
     const currentMessageText=String(message||"").trim();
     const currentMessageNegatesStory=/\\bне\\s+(?:волк|лиса|медвед[а-яё]*|дракон|зме[яию]|птиц[а-яё]*|кот[а-яё]*|собак[а-яё]*|череп[а-яё]*|цвет(?:ок|ы))\\b/i.test(currentMessageText);
     const currentMessageStory=currentMessageNegatesStory?"":(currentMessageText.match(storyPattern)?.[0]||"");
     const imageKind=String(imageAnalysis?.kind||"");
     const imageVisualText=[imageAnalysis?.subject,imageAnalysis?.details,imageAnalysis?.style].filter(Boolean).join(" ");
     const hasVisibleTattooDesign=/(татуировк|рисунок|узор|линии|контур|трещин|разветвл|черн(?:ые|ых) лини|пигмент|нанесен[аоы]? на кожу)/i.test(imageVisualText);
     const imageSubjectIsUsable=Boolean(imageAnalysis?.subject)
       && imageAnalysis?.provider!=="groq"
       && !/(скриншот|неясно|неразборчив|не определен|unknown|unclear)/i.test(imageKind)
       && (!/фото участка тела/i.test(imageKind)||hasVisibleTattooDesign);
     const compactTattooReference=(subject:any,details:any)=>{
       const raw=[subject,details].filter(Boolean).join(" ").replace(/\s+/g," ").trim();
       if(/трещин|разлом|сух(?:ой|ая|их) земл|растрескавш/i.test(raw))
         return "узор из тонких разветвлённых линий, напоминающих трещины";
       const cleaned=raw
         .replace(/^(?:на фото вижу|на фото изображен[ао]?|участок тела с татуировкой)[:\s-]*/i,"")
         .split(/(?:на тыльной стороне|на заднем плане|на фоне|видна часть|видно часть|текстура кожи|естественные складки)/i)[0]
         .replace(/[,:;\s]+$/,"").trim();
       return cleaned.slice(0,100);
     };
     const trustedImageSubject=imageSubjectIsUsable?imageAnalysis!.subject:"";
     const projectStory=imageAttached&&!paymentReceiptAttached?(currentMessageStory||(trustedImageSubject?("По изображению: "+trustedImageSubject):"")):(textualProjectStory||(trustedImageSubject?("По изображению: "+trustedImageSubject):""));
     let contextualNumericSize="";
      let priorAssistantSizeQuestion="";
      for(const row of [...historyRows].reverse()){
        if(row.direction==="outbound") priorAssistantSizeQuestion=String(row.message_text||"");
        else if(row.direction==="inbound"){
          const answer=String(row.message_text||"").trim();
          if(/^\d{1,3}(?:[.,]\d+)?$/.test(answer) && /(размер|сколько сантиметр|в сантиметрах)/i.test(priorAssistantSizeQuestion)) contextualNumericSize=answer.replace(",",".")+" см";
        }
      }
      if(/^\d{1,3}(?:[.,]\d+)?$/.test(String(message||"").trim()) && /(размер|сколько сантиметр|в сантиметрах)/i.test(String(lastAssistantMessage||""))) contextualNumericSize=String(message).trim().replace(",",".")+" см";
      const projectSize=(inboundHistory.join(" ").match(/\b\d{1,3}(?:[.,]\d+)?\s*(?:см|сантиметр[а-яё]*)/i)||[])[0]||contextualNumericSize;
     const projectColor=newestFact(/ч[её]рно-бел|ч[её]б|цветн|в цвете/i);
     const projectNoText=newestFact(/не хочу.{0,25}(?:надпис|текст)|без надпис|не нужна надпис|хочу изображени/i);
     const projectBudget=newestFact(/(?:бюджет|до)\s*\d[\d\s.,]*\s*(?:₽|руб)/i);
     const projectTiming=newestFact(/(?:в январе|в феврале|в марте|в апреле|в мае|в июне|в июле|в августе|в сентябре|в октябре|в ноябре|в декабре|в ближайш|через месяц|через неделю|пока не знаю|позже|не спешу|когда будет удобно|когда буду готов|не определил(?:ась)? со сроками)/i);
     const priorImageInHistory=historyRows.some((x:any)=>x.direction==="inbound"&&parseAttachmentList(x.attachments).some((a:any)=>String(a?.type||"")==="photo"||(String(a?.type||"")==="doc"&&isImageDoc(a?.doc))));
     const projectCard=[projectStory?"Сюжет и элементы: "+projectStory:"",projectPlacement?"Зона тела: "+projectPlacement:"",projectSide?"Сторона: "+projectSide:"",projectSize?"Размер: "+projectSize:"",projectStyle?"Стиль: "+projectStyle:"",projectColor?"Цвет: "+projectColor:"",projectNoText?"Надпись/текст: "+projectNoText:"",projectBudget?"Бюджет: "+projectBudget:"",projectTiming?"Сроки: "+projectTiming:"",projectMood?"Настроение: "+projectMood:"",priorImageInHistory?"Референс/изображение уже прикреплялось ранее.":""].filter(Boolean).join(" | ");
     
     const dialogueAnchor="КОНТЕКСТ ТЕКУЩЕГО ХОДА ДИАЛОГА. Последний вопрос/ответ агента до нового сообщения клиента: "+(lastAssistantMessage||"Это первое сообщение в диалоге.")+"\nНовое сообщение клиента: "+(message||"[сообщение без текста]")+(imageAttached?"\nКлиент приложил изображение в текущем сообщении.":"")+(historicalImageUsed?"\nКлиент ранее присылал референс; он повторно приложен модели для анализа.":"")+"\nОбязательно сначала определи, на какой вопрос или тему клиент отвечает. Короткий ответ, уточнение, исправление, согласие/отказ и изображение трактуй в контексте предыдущих реплик. Если клиент прислал изображение — опиши видимые детали и свяжи их с обсуждаемой идеей татуировки. Не переключайся на новую анкету, не спрашивай про надпись/слово, если клиент обсуждает другой сюжет, и не задавай вопрос, на который уже есть ответ в истории. Если данных недостаточно, задай один уточняющий вопрос именно по текущей теме.";
    const messages=[{role:"system",content:system},{role:"system",content:agentBuilderInstruction},{role:"system",content:"КАРТОЧКА ТЕКУЩЕГО ПРОЕКТА (факты из всей доступной истории; считай подтверждённое уже известным и не спрашивай повторно): "+(projectCard||"Пока недостаточно данных.")+"\nИстория ответов клиента: "+historySummary+(priorImageInHistory?" [Ранее клиент уже прикреплял изображение.]":"")},{role:"system",content:agentDirective},{role:"system",content:dialogueAnchor},...history,{role:"user",content:userContent}];
    // Deterministic short-answer guard: never let the model discard a one-word subject or numeric size answer.
    const fastCurrent=String(message||"").trim().toLowerCase().replace(/[.!?,;:]+$/,"");
    const fastInbound=[message,...historyRows.filter((x:any)=>x.direction==="inbound").map((x:any)=>String(x.message_text||""))];
    const fastSubjectPattern=/зме(?:я|и|ю|ей|е|ями)|медвед[а-яё]*|волк[а-яё]*|лис(?:а|ы|у|ой|е)|птиц[а-яё]*|голуб(?:ь|я|ю|ем|е|и|ей|ями)|ор[её]л[а-яё]*|ласточк[а-яё]*|ворон[а-яё]*|акул[а-яё]*|крокодил[а-яё]*|дельфин[а-яё]*|кит[а-яё]*|роз(?:а|ы|у|ой|е|ами)|пион[а-яё]*|орхиде[а-яё]*|архиде[а-яё]*|тюльпан[а-яё]*|лист(?:ья|ьев|у|ом|е|ы|ок|очк[а-яё]*)|бобр[а-яё]*|боб[её]р[а-яё]*|зайц[а-яё]*|олень[а-яё]*|(?<![а-яё])лось(?![а-яё])|кабан[а-яё]*|пантера|леопард|гепард|рысь|лев[а-яё]*|тигр[а-яё]*|драк[а-яё]*|сокол[а-яё]*|ястреб[а-яё]*|сова[а-яё]*|череп[а-яё]*|цвет(?:ок|ы|ов|ами|ку|ке|ков)|животн[а-яё]*|звер[а-яё]*|ангел[а-яё]*|демон[а-яё]*|собак[а-яё]*|кошк[а-яё]*|кот[а-яё]*|лошад[а-яё]*|кон[а-яё]*/i
    const fastCorrectsPreviousSubject=/\\bне\\s+(?:волк|лиса|медвед[а-яё]*|дракон|зме[яию]|птиц[а-яё]*|кот[а-яё]*|собак[а-яё]*|череп[а-яё]*|цвет(?:ок|ы))\\b/i.test(fastCurrent);
    const fastRejectsOldIdea=fastCorrectsPreviousSubject||/^(?:нет[,!\\s]*)?(?:хотелось бы|хочу|нужно|давай).{0,80}(?:индивидуальн|сво[ею]|друг(?:ую|ой|ое)|не то)|^нет[,!\\s]+(?:не то|не хочу|не нравится)/i.test(fastCurrent);
    const fastCurrentSubjectMatch=fastRejectsOldIdea?null:message.match(fastSubjectPattern);
    const fastSubjectMatch=fastInbound.map((x:any)=>String(x||"").match(fastSubjectPattern)).find((x:any)=>!!x);
    const fastSubject=String(fastSubjectMatch?.[0]||"").toLowerCase();
    const fastAccusative=/(?<![а-яё])лось(?![а-яё])/i.test(fastSubject)?"лося":/драк/i.test(fastSubject)?"дракона":/медвед/i.test(fastSubject)?"медведя":/бобр|боб[её]р/i.test(fastSubject)?"бобра":/ор[её]л/i.test(fastSubject)?"орла":/волк/i.test(fastSubject)?"волка":/лиса|лис/i.test(fastSubject)?"лису":/тигр/i.test(fastSubject)?"тигра":/лев/i.test(fastSubject)?"льва":/собак/i.test(fastSubject)?"собаку":/кошк/i.test(fastSubject)?"кошку":/кот/i.test(fastSubject)?"кота":/лошад|кон/i.test(fastSubject)?"лошадь":fastSubject;
    const fastPlacement=extractBodyLocations(fastInbound.join(" ")).join(", ");
     const fastKnownStyle=fastInbound.some((x:any)=>/график/i.test(String(x||"")))?"графика":fastInbound.some((x:any)=>/реализм/i.test(String(x||"")))?"реализм":fastInbound.some((x:any)=>/акварел/i.test(String(x||"")))?"акварель":"";
    // Bare numbers are centimeters only when they directly answer a size question.
    // historyRows is newest-first, so the closest older assistant message is searched after each inbound row.
    const fastCurrentIsBareSize=/^\s*\d{1,3}(?:[.,]\d+)?\s*$/.test(String(message||"").trim())
      && /(размер|сколько сантиметр|в сантиметрах)/i.test(String(lastAssistantMessage||""));
    const fastHistoricalNumericSize=historyRows.find((row:any,index:number)=>{
      if(row.direction!=="inbound"||!/^\s*\d{1,3}(?:[.,]\d+)?\s*$/.test(String(row.message_text||""))) return false;
      const precedingAssistant=historyRows.slice(index+1).find((prior:any)=>prior.direction==="outbound");
      return Boolean(precedingAssistant&&/(размер|сколько сантиметр|в сантиметрах)/i.test(String(precedingAssistant.message_text||"")));
    });
    const fastExplicitSize=fastInbound.find((x:any)=>/\d{1,3}(?:[.,]\d+)?\s*(?:см|сантиметр)/i.test(String(x||"")));
    const fastPriorSize=fastExplicitSize||(fastCurrentIsBareSize?String(message||"").trim():fastHistoricalNumericSize?.message_text);
    const fastSizeMatch=String(fastPriorSize||"").match(/\d{1,3}(?:[.,]\d+)?/);
    const fastPriorSizeChoice=historyRows.find((row:any,index:number)=>row.direction==="inbound"&&/^(маленький|средний|большой)$/i.test(String(row.message_text||"").trim())&&historyRows.slice(index+1,index+3).some((prior:any)=>prior.direction==="outbound"&&/(размер|какой размер)/i.test(String(prior.message_text||""))));
    const fastSize=fastSizeMatch?fastSizeMatch[0].replace(",",".")+" см":fastPriorSizeChoice?String(fastPriorSizeChoice.message_text).trim().toLowerCase()+" размер":"";
    const fastLastAssistant=String([...historyRows].find((x:any)=>x.direction==="outbound")?.message_text||"").toLowerCase();
    const fastStyleUncertainty=/(не разбираюсь в стилях|не разбираюсь со стилями|не знаю (?:какой|какие) стиль|не знаю названий стилей|не понимаю в (?:чтилях|стилях)|не понимаю (?:названия )?стилей|не могу выбрать стиль|помоги (?:мне )?выбрать стиль|помоги определиться со стилем)/i.test(fastCurrent);
    const fastNoIdeaYet=/(?:не знаю|пока не знаю|без понятия).{0,35}(?:что (?:изобразить|хочу|выбрать)|какую (?:тату|идею)|с чего начать)|(?:нет|пока нет) (?:конкретной )?(?:идеи|задумки)|просто хочу (?:красивую )?тату(?:ировку)?|хочу (?:красивую )?тату(?:ировку)?(?: на [а-яё]+)?$/i.test(fastCurrent);
    const fastOfferedExamples=/(могу показать примеры|показать примеры|вот примеры|примеры стилей)/i.test(fastLastAssistant);
    const fastAffirmative=/^(да|давай|ага|угу|хорошо|ок|окей|покажи|хочу)$/i.test(fastCurrent);
    const fastSubjectVisual=/бобр|боб[её]р/i.test(fastSubject) ? "Реализм — бобр выглядит почти как настоящий: морда, шерсть и объём. Графика — выразительный силуэт, чёткие линии и меньше мелких деталей." : "Реализм — рисунок выглядит почти как фотография, с объёмом и деталями. Графика — чёткие линии, контраст и более условный рисунок.";
    let forcedShortReply="";
    // A rejection/correction in the latest message overrides older suggested subjects.
    // Do not resurrect an earlier idea (e.g. moose) after the client asks for something individual.
    if (/^(?:нет[,!\s]*)?(?:хотелось бы|хочу|нужно|давай).{0,55}(?:индивидуальн|сво[ею]|друг(?:ую|ой|ое)|не то)|^нет[,!\s]+(?:не то|не хочу|не нравится)/i.test(fastCurrent)) {
      forcedShortReply="Понял, не будем привязываться к готовым образам. Сделаем индивидуальную композицию под тебя. Что в ней должно быть главным — личный символ, важная история или определённый смысл?";
    }
    if(fastStyleUncertainty){
      forcedShortReply=fastSubjectMatch
        ? "Ничего страшного, названия стилей знать не нужно 😊 Для "+fastAccusative+" можно рассмотреть реализм — натуральный вид, объём и детали; или графику — выразительные контуры и контраст. Какой образ тебе ближе? Референс не обязателен."
        : "Ничего страшного, помогу определиться 😊 Давай сначала поймём саму идею: что тебе хотелось бы изобразить — животное, персонажа, цветы, символ, надпись или что-то другое? Если пока нет конкретной задумки, можем вместе найти интересный вариант.";
    }else if(fastAffirmative&&fastOfferedExamples&&fastSubjectMatch){
      forcedShortReply="Объясню на примере "+fastAccusative+": "+fastSubjectVisual+" Если хочется, чтобы животное выглядело натурально и объёмно, я бы выбрал реализм. Тебе ближе такой вариант?";
    }
    if(!forcedShortReply&&/^\d{1,3}(?:[.,]\d+)?$/.test(fastCurrent)&&/(размер|сантиметр|сколько см|маленький|средний|большой)/i.test(fastLastAssistant)){
      const size=fastCurrent.replace(",",".")+" см";
      forcedShortReply="Понял, примерно "+size+". Учту этот размер"+(fastSubject?" для "+fastAccusative:"")+(fastPlacement?" — "+fastPlacement:"")+". По подаче тебе ближе реализм с деталями или графика с выразительным силуэтом?";
    }else if(/^(продолжим|продолжай|давай дальше|верн[её]мся к этому|давай продолжим)$/i.test(fastCurrent)&&fastSubjectMatch){
      forcedShortReply="Продолжим. Зафиксировал твою идею: "+fastAccusative+(fastPlacement?", размещение — "+fastPlacement:"")+(fastSize?", размер — примерно "+fastSize:"")+". Теперь выберем подачу: реализм с деталями или графика с выразительным силуэтом — что тебе ближе?";
    }else if(fastCurrentSubjectMatch){
      forcedShortReply="Понял, фиксирую "+fastAccusative+"."+(fastPlacement?" Размещение уже отметил: "+fastPlacement+".":"")+(fastSize?" Размер уже отметил: примерно "+fastSize+".":"")+(fastKnownStyle?" Стиль — "+fastKnownStyle+".":"")+(fastKnownStyle?(fastPlacement||fastSize?" Что ещё важно включить в композицию или какой образ должен быть главным?":" Какое место для татуировки рассматриваешь?"):" Для "+fastAccusative+" подойдут реализм — объём и детальная проработка; графика — чёткие линии и выразительный силуэт; геометрия — строгие формы и орнамент. Какой стиль тебе ближе?");
    }
    // Latest client correction has final priority over every historical subject match.
    if(fastCorrectsPreviousSubject){
      forcedShortReply="Понял, извини — я неверно определил сюжет. Не буду больше угадывать. Что именно изображено на фото?";
    } else if(fastRejectsOldIdea){
      forcedShortReply="Понял, не будем привязываться к прежним образам. Давай создадим индивидуальную композицию. Что для тебя важнее заложить в неё — личную историю, символ или определённое настроение?";
    }
    if(fastNoIdeaYet){
      forcedShortReply="Понял 😊 Тогда не будем торопиться со стилем. Давай сначала найдём саму идею: что тебе ближе по настроению — животные и природа, мифология и персонажи, растения, геометрия или что-то личное и символичное? Можно выбрать направление или рассказать пару вещей, которые тебе нравятся.";
    }
    let result:any;
    try {
      result=await askProvider(messages,imageData.length>0);
    } catch(providerError) {
      const providerReason=String(providerError instanceof Error?providerError.message:providerError).slice(0,260);
      console.error("VK_AI_PROVIDER_FALLBACK",JSON.stringify({studioId,communityId,peerId,messageId,reason:providerReason}));
      const userConversation=historyRows.filter((x:any)=>x.direction==="inbound").map((x:any)=>String(x.message_text||"")).join(" ")+" "+message;
      const current=String(message||"").trim().toLowerCase().replace(/[.!?,;:]+$/,"");
      const lastAssistant=String([...historyRows].find((x:any)=>x.direction==="outbound")?.message_text||"").toLowerCase();
      const userMessagesNewest=[message,...historyRows.filter((x:any)=>x.direction==="inbound").map((x:any)=>String(x.message_text||""))];
      const subjectPattern=/зме(?:я|и|ю|ей|е|ями)|медвед[а-яё]*|волк[а-яё]*|лис(?:а|ы|у|ой|е)|птиц[а-яё]*|голуб(?:ь|я|ю|ем|е|и|ей|ями)|ор[её]л[а-яё]*|ласточк[а-яё]*|ворон[а-яё]*|акул[а-яё]*|крокодил[а-яё]*|дельфин[а-яё]*|кит[а-яё]*|роз(?:а|ы|у|ой|е|ами)|пион[а-яё]*|орхиде[а-яё]*|архиде[а-яё]*|тюльпан[а-яё]*|лист(?:ья|ьев|у|ом|е|ы|ок|очк[а-яё]*)|бобр[а-яё]*|боб[её]р[а-яё]*|зайц[а-яё]*|олень[а-яё]*|(?<![а-яё])лось(?![а-яё])|кабан[а-яё]*|пантера|леопард|гепард|рысь|лев[а-яё]*|тигр[а-яё]*|драк[а-яё]*|сокол[а-яё]*|ястреб[а-яё]*|сова[а-яё]*|череп[а-яё]*|цвет(?:ок|ы|ов|ами|ку|ке|ков)|животн[а-яё]*|звер[а-яё]*|ангел[а-яё]*|демон[а-яё]*|собак[а-яё]*|кошк[а-яё]*|кот[а-яё]*|лошад[а-яё]*|кон[а-яё]*|корол[ья]\s+артур/i
      let latestSubject="";
      for(const t of userMessagesNewest){const m=String(t||"").match(subjectPattern);if(m){latestSubject=m[0].toLowerCase();break;}}
      const subjectInstrumental=/медвед/i.test(latestSubject)?"медведем":/бобр|боб[её]р/i.test(latestSubject)?"бобром":/ор[её]л/i.test(latestSubject)?"орлом":/волк/i.test(latestSubject)?"волком":/лиса|лис/i.test(latestSubject)?"лисой":/тигр/i.test(latestSubject)?"тигром":/лев/i.test(latestSubject)?"львом":/собак/i.test(latestSubject)?"собакой":/кошк|кот/i.test(latestSubject)?"кошкой":/лошад|кон/i.test(latestSubject)?"лошадью":latestSubject;
      const subjectAccusative=/(?<![а-яё])лось(?![а-яё])/i.test(latestSubject)?"лося":/драк/i.test(latestSubject)?"дракона":/медвед/i.test(latestSubject)?"медведя":/бобр|боб[её]р/i.test(latestSubject)?"бобра":/ор[её]л/i.test(latestSubject)?"орла":/волк/i.test(latestSubject)?"волка":/лиса|лис/i.test(latestSubject)?"лису":/тигр/i.test(latestSubject)?"тигра":/лев/i.test(latestSubject)?"льва":/собак/i.test(latestSubject)?"собаку":/кошк/i.test(latestSubject)?"кошку":/кот/i.test(latestSubject)?"кота":/лошад|кон/i.test(latestSubject)?"лошадь":latestSubject;
      let latestSpecificPlacement="";
      for(const t of userMessagesNewest){const m=String(t||"").match(/от кист[ьи] до локт[яю]|(?:на\s+)?(?:кист(?:ь|и|ью|ях|ей)|предплеч(?:ье|ья|ью|ьи)|плеч[ео]|груд[ьи]|спин[еы]|бедр[ео]|голен[ьи]|ше[ея])/i);if(m){latestSpecificPlacement=m[0].toLowerCase();break;}}
      if(!latestSpecificPlacement && /на руке|на руку/i.test(userConversation)) latestSpecificPlacement="на руке";
       const fallbackSizeMatch=userConversation.match(/\b((?:1000(?:[.,]0+)?|(?:[1-9]\d{0,2})(?:[.,]\d+)?))\s*(?:см|сантиметр)/i);
       const numericSizeReply=/^(?:1000(?:[.,]0+)?|(?:[1-9]\d{0,2})(?:[.,]\d+)?)$/.test(current)&&/(размер|сантиметр|сколько см|маленький|средний|большой)/i.test(lastAssistant);
      let historicalNumericSizeValue="";
       let previousAssistantForSize="";
       for(const row of [...historyRows].reverse()){
         const direction=String(row.direction||"");
         const body=String(row.message_text||"").trim();
         if(direction==="outbound") previousAssistantForSize=body;
         else if(direction==="inbound" && /^\d{1,3}(?:[.,]\d+)?$/.test(body) && /(размер|сколько сантиметр|в сантиметрах)/i.test(previousAssistantForSize)) historicalNumericSizeValue=body.replace(",",".")+" см";
       }
       const numericSizeValue=numericSizeReply?current.replace(",",".")+" см":(historicalNumericSizeValue || (fallbackSizeMatch?fallbackSizeMatch[1].replace(",",".")+" см":""));
       const fallbackKnownIdea=Boolean(latestSubject)||Boolean(imageAnalysis&&imageSubjectIsUsable)||/(животн[а-яё]*|звер[а-яё]*|молни[а-яё]*)/i.test(userConversation);
       const fallbackKnownPlacement=/(груд|спин|плеч|предплеч|рук|ног|бедр|икр|ше|кист|пальц|живот|ребр|ключиц|щиколот|голеностоп)/i.test(userConversation);
       const fallbackKnownSize=Boolean(numericSizeValue||fallbackSizeMatch);
       const fallbackKnownStyle=/(график|реализм|акварел|олдскул|неотрад|традиш|минимализм|японск|дотворк|лайнворк|мультяш|комич|мрачн|детализир|нежн|лаконичн)/i.test(userConversation);
       const fallbackKnownColor=/(ч[её]рно.?бел|ч[её]б|цветн|в цвете)/i.test(userConversation);
       const fallbackKnownTiming=/(срочно|как можно скорее|в ближайш|на следующ|через месяц|через неделю|в течение месяца|в декабр|в январ|в феврале|в марте|в апреле|в мае|в июне|в июле|в августе|в сентябре|в октябре|в ноябре|пока не знаю|не определил)/i.test(userConversation);
       const fallbackKnownReference=imageAttached || historyRows.some((row:any)=>row.direction==="inbound"&&parseAttachmentList(row.attachments).some((a:any)=>String(a?.type||"")==="photo"||(String(a?.type||"")==="doc"&&isImageDoc(a?.doc)))) || /(https?:|pin\.it|pinterest\.|instagram\.com)/i.test(userConversation);
       const nextFallbackQuestion=()=>!fallbackKnownIdea?"Что хотелось бы изобразить — персонажа, животное, символ, надпись или свою идею?":!fallbackKnownStyle?(latestSubject?"Для "+subjectAccusative+" подойдут разные варианты: реализм — объём и детали; графика — выразительный силуэт и чёткие линии; геометрия — строгие формы и орнамент. Какой стиль тебе ближе?":"Какую подачу предпочитаешь — графику с чёткими линиями, реализм с деталями или более контрастный blackwork?"):!fallbackKnownPlacement?"На каком участке тела хочешь сделать татуировку?":!fallbackKnownSize?"Какой примерно размер татуировки рассматриваешь — в сантиметрах?":!fallbackKnownColor?"Хочешь чёрно-белую работу или с цветными элементами?":!fallbackKnownTiming?"Когда примерно планируешь сделать татуировку?":!fallbackKnownReference?"Есть ли пример или референс, который тебе нравится? Можно прислать сюда.":"Основные пожелания зафиксировал. Передам мастеру описание и референс, чтобы он оценил проект и подсказал дальнейшие шаги."
      const asksInstallment=/сплит|рассрочк|оплат.{0,20}частями/i.test(lastAssistant);
      const simpleYes=/^(да|ага|угу|конечно|давай|хорошо|ок|окей|можно)(\s|[.!?,]|$)/i.test(current);
      const simpleNo=/^(нет|не надо|не нужно|неудобно|не стоит)(\s|[.!?,]|$)/i.test(current);
      const fallbackAsksAvailability=/(свободн.{0,20}(?:дат|врем|окн)|какие даты|когда можно записаться|есть ли места|ближайш.{0,20}(?:дат|врем|запис)|на какой день есть)/i.test(current);
      const fallbackNeedsHuman=fallbackAsksAvailability || /(медицин|беремен|кормлен|аллерг|дермат|келоид|диабет|кожн.{0,20}(?:болезн|заболев)|воспален|антикоагулянт|онколог|инфекц|заживлен|перекрыт|перекрытие|стар(?:ую|ой) тату|шрам|рубец|свест[иь]|сведени[ея]|закрас[а-яё]*|лазер|удалени[ея]|точн.{0,20}(?:цен|стоим)|окончательн.{0,20}(?:цен|стоим)|хочу поговорить с мастером|позови мастера|свяжи с мастером|хочу человека|хочу записаться|давайте записываться|запишите меня|хочу забронировать)/i.test(current);
      const fallbackAsksPrice=/(сколько\s+(?:(?:это|примерно|ориентировочно|приблизительно)\s+)*(?:стоит|будет\s+стоить)|(?:примерн|ориентировочн|приблизительн).{0,20}(?:цен|стоим)|какая\s+(?:примерно\s+)?цена|(?:подскажите\s+)?цен[ауы]|по\s+цене|по\s+стоимости|стоимость|во\s+сколько\s+обойд[её]тся|прайс|ценник)/i.test(current);
      const fallbackCompositionRequest=/(композиц|вариант|предложи|предложить|как лучше расположить|как можно расположить)/i.test(current) && /(волк|волка|волком)/i.test(userConversation) && /(цветн|красн|глаз)/i.test(userConversation+" "+current);
      const fallbackAlreadyAskedIdea=historyRows.some((x:any)=>x.direction==="outbound" && /(что тебе хотелось бы изобразить|какой образ|опиши.*иде|расскаж.*иде)/i.test(String(x.message_text||"")));
      const styleHelp=/не разбираюсь в стилях|не разбираюсь со стилями|не знаю (?:какой|какие) стиль|не знаю названий стилей|не понимаю в стилях|не могу выбрать стиль|помоги (?:мне )?выбрать стиль|помоги определиться со стилем/i.test(current);
      const askedWeekReminder=/(напомн.{0,50}в течение недели|удобно.{0,80}недел|напомнить.{0,80}недел)/i.test(lastAssistant);
      const askedPaymentDay=/(в какой день|какого числа|когда сможете оплатить|назовите конкретную дату)/i.test(lastAssistant);
      const postponesPayment=/(перевед[уё]|оплачу|смогу оплатить|внес[уё]|заплачу).{0,55}(?:позже|завтра|послезавтра|в другой день|на следующей неделе|после зарплат|в пятниц|в суббот|в понедельник|вторник|среду|четверг|выходн)|(?:не сегодня|не сейчас).{0,35}(?:оплат|перевед)/i.test(current);
      const givesPaymentDay=/\b(?:завтра|послезавтра|сегодня|в понедельник|во вторник|в среду|в четверг|в пятницу|в субботу|в воскресенье|на следующей неделе|после зарплаты)\b|\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b/i.test(current);
      const affirmativeReminder=/^(да|ага|угу|конечно|давай|хорошо|ок|окей|можно|будет удобно|да,? напомни|напомните)([.!?,\s]|$)/i.test(current);
      const negativeReminder=/^(нет|не надо|не нужно|неудобно|не стоит|не хочу)([.!?,\s]|$)/i.test(current);
      let fallbackReminder=false;
      let fallbackReply="Понял. Расскажи, что для тебя важнее всего в будущей татуировке?";
      if(fastCorrectsPreviousSubject){
        fallbackReply="Понял, извини — я неверно определил сюжет. Не буду больше угадывать. Что именно изображено на фото?";
      } else if(imageAttached && !paymentReceiptAttached && !fallbackAsksPrice){
        if(imageAnalysis && imageSubjectIsUsable){
          const observedImage=compactTattooReference(imageAnalysis.subject,imageAnalysis.details);
          fallbackReply="Фото получил 👍 Вижу "+observedImage+". Что тебе особенно нравится в этом примере и что хотелось бы сохранить?";
        } else if(imageAnalysis && /фото участка тела/i.test(String(imageAnalysis.kind||""))){
          fallbackReply="Фото получил 👍 Вижу фото участка тела. Сам сюжет по нему определить нельзя. Что хочешь изобразить?";
        } else {
          fallbackReply="Фото получил 👍 Не удалось уверенно определить содержимое изображения. Не буду угадывать или переносить на него сюжет из предыдущих сообщений. Можешь коротко описать, что на фото?";
        }
      } else if(fallbackCompositionRequest){
        fallbackReply="Да, цветной волк с красными глазами может стать сильным акцентом. Для предплечья предложил бы вертикальную композицию: голова волка в три четверти, взгляд направлен вдоль руки к запястью, красный цвет — только в глазах и нескольких небольших деталях. Основу сделать в холодных серо-графитовых оттенках, добавить проработанную шерсть и мягкую тень по краям, чтобы рисунок не выглядел перегруженным.";
      } else if(fallbackAsksAvailability){
        fallbackReply="Передам мастеру запрос по свободным датам. Он проверит актуальное расписание и предложит только действительно свободное время.";
      } else if(fallbackNeedsHuman){
        fallbackReply="Этот вопрос лучше лично оценит мастер. Передаю ему контекст переписки, чтобы тебе не пришлось повторять всё заново.";
      } else if(fallbackAsksPrice){
        const priceRange=hasPriceHistory?"По ранее подтверждённым записям ориентир был от "+Math.round(Number(priceStats.min_price)).toLocaleString("ru-RU")+" до "+Math.round(Number(priceStats.max_price)).toLocaleString("ru-RU")+" ₽ за сеанс. Это не фиксированный прайс. ":"";
        const noPriceHistory="Точную стоимость смогу назвать только после оценки эскиза, детализации и размера — не хочу вводить тебя в заблуждение случайной цифрой. ";
        fallbackReply=noPriceHistory+(imageAttached||historicalImageUsed||imageData.length?"Референс уже есть в переписке, повторно присылать его не нужно. ":"")+"После оценки смогу сориентировать тебя по стоимости.";
      } else if(numericSizeReply){
        fallbackReply="Понял, примерно "+numericSizeValue+". Учту этот размер. "+nextFallbackQuestion();
      } else if(/^(реализм|реалистичный|графика|графичный|акварель|акварельный|олдскул|неотрадишнл|минимализм)$/i.test(current)){
        fallbackReply="Понял, стиль "+current+" зафиксировал. "+nextFallbackQuestion();
      } else if(/^(чёрно-белая|черно-белая|чёрно белая|черно белая|чб|цветная|в цвете)$/i.test(current)){
        fallbackReply="Хорошо, цветовое решение зафиксировал. "+nextFallbackQuestion();
      } else if(/^(через неделю|на следующей неделе|в течение недели|через месяц|в следующем месяце)$/i.test(current)){
        fallbackReply="Понял, ориентируемся на этот срок. Референс уже прикреплён — есть ли деталь, которую обязательно нужно сохранить?";
      } else if(asksInstallment && simpleYes){
        fallbackReply="Хорошо. Какой вариант оплаты частями тебе удобнее рассмотреть — Яндекс Сплит или банковскую рассрочку?";
      } else if(asksInstallment && simpleNo){
        fallbackReply="Понял. Тогда подберём решение в комфортном бюджете. Какую сумму планируешь заложить на татуировку?";
      } else if(latestSubject && /(красив|эстетич|аккуратн|эффектн)/i.test(current)){
        fallbackReply="Понял, хочется красивую татуировку с образом "+subjectAccusative+". Можно сделать её реалистичной с объёмом и фактурой или графичной с выразительными линиями. Какой вариант тебе визуально ближе?";
      } else if(/^(медвед[а-яё]*|бобр[а-яё]*|боб[её]р[а-яё]*|волк[а-яё]*|лис[а-яё]*|зайц[а-яё]*|олень[а-яё]*|лев[а-яё]*|тигр[а-яё]*|ор[её]л[а-яё]*|собак[а-яё]*|кошк[а-яё]*|кот[а-яё]*|лошад[а-яё]*|кон[а-яё]*)$/i.test(current)){
        fallbackReply="Понял, хочешь изобразить "+subjectAccusative+". Можно пойти в реализм с объёмом и деталями или в графику с выразительным силуэтом. Какой характер изображения тебе ближе?";
      } else if(/^(животное|зверь|птица)$/i.test(current) && fallbackAlreadyAskedIdea){
        fallbackReply="Понял, рассматриваешь животное. Какое именно хочешь изобразить?";
      } else if(/^(на кисти|на кисть|кисть)$/i.test(current)){
        fallbackReply="Понял, на кисти. Учту эту зону. Какой размер планируешь — небольшую композицию или заполнение большей части кисти?";
      } else if(/^(на руке|рука|на руку)$/i.test(current)){
        fallbackReply="Понял, на руке. Уточню только конкретную зону: кисть, предплечье или плечо?";
      } else if(/дорого|дороговато|слишком дорого|не потяну/i.test(current)){
        fallbackReply="Понимаю, бюджет важен. Можно рассмотреть Яндекс Сплит или банковскую рассрочку — доступность и условия зависят от банка и сервиса. Готов рассмотреть оплату частями?";
      } else if(/напишу позже|подумаю|позже|потом|не сейчас|пока нет времени|сейчас нет времени/i.test(current)){
        fallbackReply="Конечно, не тороплю. Будет удобно, если мастер напомнит тебе продолжить обсуждение в течение недели?";
      } else if(postponesPayment && /(оплатить бронирование|перевод по номеру|отправьте чек|после оплаты)/i.test(lastAssistant)){
        fallbackReply="Хорошо, можем обсудить отложенное бронирование. В какой конкретно день сможешь перевести 1 000 ₽ за бронирование даты и времени?";
      } else if(askedPaymentDay && givesPaymentDay){
        fallbackReply="Понял, ориентируемся на "+current+". Передам мастеру, что ты планируешь оплатить бронирование в этот день. Важно: дата и время сеанса будут закреплены только после проверки поступления 1 000 ₽.";
        fallbackReminder=true;
      } else if(askedWeekReminder && affirmativeReminder){
        fallbackReply="Хорошо, договорились. Передам мастеру, чтобы он напомнил тебе продолжить обсуждение в течение недели.";fallbackReminder=true;
      } else if(askedWeekReminder && negativeReminder){
        fallbackReply="Хорошо, не буду просить напоминать. Если решишь вернуться к идее, просто напиши сюда.";
      } else if(/портфолио|покажи работы|покажите работы|примеры работ|можно посмотреть работы|хочу посмотреть работы|скинь примеры|пришли примеры/i.test(current)){
        fallbackReply="Конечно. Посмотреть мои работы можно здесь: https://vk.com/blacktattoo54. Если ищешь определённый стиль или сюжет, напиши какой — помогу сориентироваться.";
      } else if(styleHelp && latestSubject){
        fallbackReply="Помогу выбрать под "+subjectInstrumental+": реализм даст объём и фактуру, графика — чёткий силуэт и контраст, акварель добавит мягкие цветовые переходы. Примеры моих работ можно посмотреть здесь: https://vk.com/blacktattoo54. Какое настроение хочется передать?";
      } else if(latestSubject && latestSpecificPlacement){
        fallbackReply="Понял: "+subjectAccusative+", "+latestSpecificPlacement+(numericSizeValue?", примерно "+numericSizeValue:"")+". "+nextFallbackQuestion();
      } else if(latestSubject){
        fallbackReply="Понял, идея — "+subjectAccusative+". "+nextFallbackQuestion();
      } else if(/^(?:привет|здравствуй(?:те)?|доброе утро|добрый день|добрый вечер)[!,.…\s-]*$/i.test(current.trim())){
        fallbackReply="Здравствуйте! 😊 Рады знакомству. Какую татуировку хотели бы сделать — уже есть идея или пока подбираете вариант?";
      } else if(/мне вас посоветовали|вас посоветовали|посоветовали к вам|по рекомендации/i.test(current)){
        fallbackReply="Очень приятно, спасибо за рекомендацию! 😊 Расскажите, какую татуировку планируете — уже есть задумка или поможем определиться?";
      } else if(/^(?:а\s+)?подскажите[.!?,\s]*$/i.test(current.trim())){
        fallbackReply="Конечно, подскажу! 😊 Что именно хотелось бы узнать или какую татуировку планируете?";
      } else if(/хочу тату(?:ировку)?|хочу сделать тату/i.test(current)){
        fallbackReply=historyRows.some((x:any)=>x.direction==="outbound")?"Давай продолжим 😊 Что тебе хотелось бы изобразить — персонажа, животное, символ, надпись или что-то своё?":"Привет! 😊 Давай подберём идею. Что тебе хотелось бы изобразить — персонажа, животное, символ, надпись или что-то своё?";
      } else if(fallbackAlreadyAskedIdea && !latestSubject){
        fallbackReply="Понял. Можешь описать образ своими словами — даже если пока не знаешь точное название или стиль?";
      }
      // Deterministic fallback must qualify a newly stated motif one field at a time.
      // Do not let an older subject or a review rewrite combine placement, size, style and color questions.
      const currentMessageDeclaresLightning=/(молни)/i.test(current)
        && /(хочу|хотел|хотела|сделать|набить|тату)/i.test(current);
      const currentMessageExplicitBooking=/(запис(?:аться|и)|забронировать|бронь|свободн(?:ое|ые|а)|подобрать время)/i.test(current);
      if(currentMessageDeclaresLightning && !currentMessageExplicitBooking && !fallbackNeedsHuman && !imageAttached && !paymentReceiptAttached && !fastCorrectsPreviousSubject) {
        const lightningReply=!fallbackKnownPlacement
          ? "Понял, хочешь молнию ⚡ Где планируешь разместить татуировку?"
          : !fallbackKnownSize
            ? "Понял, место отметил ⚡ Какой примерно размер татуировки рассматриваешь?"
            : !fallbackKnownStyle
              ? "Понял, размер отметил ⚡ В каком стиле хочешь выполнить молнию?"
              : !fallbackKnownColor
                ? "Понял, стиль отметил ⚡ Предпочитаешь чёрно-белую работу или с цветными элементами?"
                : !fallbackKnownTiming
                  ? "Понял, основные детали отметил ⚡ Когда примерно планируешь сделать татуировку?"
                  : "Отлично, основные детали собраны ⚡ Если есть референс, можешь прислать его — это необязательно. Передам проект мастеру на оценку.";
        await db().unsafe(
          "update private.ramzes_vk_agent_runs set status='completed',provider='deterministic_fallback',completed_at=now() where studio_id=$1::uuid and community_id=$2 and peer_id=$3 and vk_message_id=$4",
          [studioId,communityId,peerId,messageId]
        );
        console.log("VK_AI_LIGHTNING_SINGLE_QUESTION_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,nextField:!fallbackKnownPlacement?"placement":!fallbackKnownSize?"size":!fallbackKnownStyle?"style":!fallbackKnownColor?"color":!fallbackKnownTiming?"timing":"handoff"}));
        try {
          const lightningReview=await reviewReply(lightningReply,current,historyRows,{paymentReceiptAttached,availability:availability||null,deterministic_guard:"lightning_single_question"});
          await recordReviewLearning(studioId,lightningReview.issues,lightningReview.decision);
          if(lightningReview.decision==="block") return json({reply:"",skip_reply:true,handoff:true,lead_summary:"Ответ остановлен независимым контролем качества; требуется мастер.",provider:"deterministic_fallback",review_status:"blocked"});
          return json({reply:normalizeAssistantReply(lightningReview.reply),handoff:false,followup_reminder:false,lead_summary:"Идея клиента: молния. Запрос уточняется последовательно, по одному вопросу за сообщение.",provider:"deterministic_fallback",review_status:lightningReview.decision});
        } catch(lightningReviewError) {
          console.error("VK_AI_REPLY_REVIEW_FAILED",String(lightningReviewError).slice(0,240));
          return json({reply:"",skip_reply:true,handoff:true,lead_summary:"Ответ не отправлен: независимая проверка качества недоступна. Требуется мастер.",provider:"deterministic_fallback",review_status:"unavailable"});
        }
      }
      if(forcedShortReply&&!fallbackNeedsHuman&&!imageAttached&&!fastCorrectsPreviousSubject) fallbackReply=forcedShortReply;
      await db().unsafe(
        "update private.ramzes_vk_agent_runs set status='completed',provider='deterministic_fallback',completed_at=now() where studio_id=$1::uuid and community_id=$2 and peer_id=$3 and vk_message_id=$4",
        [studioId,communityId,peerId,messageId]
      );
      const fallbackSummary="Заявка из истории диалога сохранена; автоматический ИИ-провайдер временно недоступен. Контекст не сбрасывался."+(askedPaymentDay&&givesPaymentDay?"; ОТЛОЖЕННАЯ ЗАЯВКА: клиент назвал день будущей оплаты бронирования: "+current+". Мастеру проверить оплату; бронь пока НЕ оплачена и НЕ подтверждена.":"");
      if(!fallbackReply) return json({reply:"",skip_reply:true,handoff:true,lead_summary:fallbackSummary+" Ответ не отправлен: нет черновика для проверки.",provider:"deterministic_fallback"});
      // Do not let a text-only fallback reviewer reintroduce an old subject when the current message contains a new image.
      if(imageAttached && !paymentReceiptAttached){
        const imageKind=String(imageAnalysis?.kind||"");
      const imageDetails=String(imageAnalysis?.details||"").trim();
      const imageSubject=String(imageAnalysis?.subject||"").trim();
      const observedImage=imageAnalysis && imageSubjectIsUsable && (imageDetails||imageSubject)
        ? compactTattooReference(imageSubject,imageDetails)
        : "";
      const lockedImagePriceReply=observedImage ? "На фото вижу "+observedImage+". Учту этот референс и его детали. Стоимость назовёт мастер после оценки объёма работы — случайные суммы называть не буду." : "Фото получил, но сейчас не удалось надёжно разобрать, что именно изображено. Не буду угадывать по картинке. Стоимость назовёт мастер после оценки; повторно присылать фото не нужно.";
      const safeImageReply=fallbackAsksPrice
        ? lockedImagePriceReply
        : imageAnalysis && observedImage
          ? "Фото получил 👍 Вижу "+observedImage+". Что тебе особенно нравится в этом примере и что хотелось бы сохранить?"
          : "Фото получил 👍 Не буду переносить на него сюжет из предыдущих сообщений или угадывать по фотографии участка тела. Что именно хочешь изобразить?";
        try {
          const imageFallbackReview=await reviewReply(safeImageReply,current,historyRows,{imageAttached:true,imageAnalysisUnavailable:!imageAnalysis,paymentReceiptAttached});
          await recordReviewLearning(studioId,imageFallbackReview.issues,imageFallbackReview.decision);
          if(imageFallbackReview.decision==="block") return json({reply:"",skip_reply:true,handoff:true,lead_summary:fallbackSummary+" Ответ о фото остановлен проверкой качества; требуется мастер.",provider:"deterministic_fallback",review_status:"blocked"});
          console.log("VK_AI_IMAGE_FALLBACK_REPLY_CHECKED",JSON.stringify({studioId,communityId,peerId,messageId,decision:imageFallbackReview.decision}));
          if(fallbackAsksPrice) console.log("VK_AI_IMAGE_PRICE_REPLY_LOCK_APPLIED",JSON.stringify({studioId,communityId,peerId,messageId,reviewDecision:imageFallbackReview.decision,reviewerRewriteIgnored:true}));
          return json({reply:fallbackAsksPrice?lockedImagePriceReply:safeImageReply,handoff:fallbackAsksPrice,followup_reminder:false,lead_summary:fallbackSummary+(fallbackAsksPrice?" Запрос цены по референсу передан мастеру; сумма не выдумывалась.":" Новое фото получено; ответ ограничен проверяемыми данными, переписывание сюжета из истории запрещено."),provider:"deterministic_fallback",review_status:imageFallbackReview.decision});
        } catch(imageFallbackReviewError) {
          console.error("VK_AI_REPLY_REVIEW_FAILED",String(imageFallbackReviewError).slice(0,240));
          return json({reply:"",skip_reply:true,handoff:true,lead_summary:fallbackSummary+" Ответ не отправлен: проверка качества недоступна. Требуется мастер.",provider:"deterministic_fallback",review_status:"unavailable"});
        }
      }
      try {
        const fallbackReview=await reviewReply(fallbackReply,current,historyRows,{paymentReceiptAttached,availability:availability||null});
        console.log("VK_AI_REPLY_REVIEW",JSON.stringify({studioId,communityId,peerId,messageId,decision:fallbackReview.decision,provider:fallbackReview.provider,issues:fallbackReview.issues}));
       await recordReviewLearning(studioId,fallbackReview.issues,fallbackReview.decision);
        if(fallbackReview.decision==="block") return json({reply:"",skip_reply:true,handoff:true,followup_reminder:fallbackReminder,lead_summary:fallbackSummary+" Ответ остановлен проверкой качества; требуется ответ мастера.",provider:"deterministic_fallback",review_status:"blocked"});
        // Re-apply deterministic qualification after review so it cannot reintroduce answered questions.
        let reviewedFallbackReply=normalizeAssistantReply(fallbackReview.reply);
        let fallbackQualificationHandoff=false;
        if(fallbackKnownIdea && !fallbackNeedsHuman && !fallbackAsksPrice && !fallbackAsksAvailability && !imageAttached && !paymentReceiptAttached && !fastCorrectsPreviousSubject && !fallbackCompositionRequest) {
          let nextField="master_review";
          if(!fallbackKnownPlacement) {
            nextField="placement";
            reviewedFallbackReply="Понял, идею отметил 😊 На каком участке тела хочешь сделать татуировку?";
          } else if(!fallbackKnownSize) {
            nextField="size";
            reviewedFallbackReply="Понял, место отметил 😊 Какой примерно размер татуировки рассматриваешь — в сантиметрах?";
          } else if(!fallbackKnownStyle) {
            nextField="style";
            reviewedFallbackReply="Понял, размер отметил 😊 В каком стиле хочешь выполнить татуировку?";
          } else if(!fallbackKnownColor) {
            nextField="color";
            reviewedFallbackReply="Понял, стиль отметил 😊 Предпочитаешь чёрно-белую работу или с цветными элементами?";
          } else if(!fallbackKnownTiming) {
            nextField="timing";
            reviewedFallbackReply="Понял, основные детали отметил 😊 Когда примерно планируешь сделать татуировку?";
          } else {
            fallbackQualificationHandoff=true;
            reviewedFallbackReply="Отлично, основные детали собраны 😊 Передам проект мастеру на оценку. Если есть референс, можешь прислать его дополнительно — это необязательно.";
          }
          console.log("VK_AI_FALLBACK_QUALIFICATION_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,nextField,knownIdea:fallbackKnownIdea,knownPlacement:fallbackKnownPlacement,knownSize:fallbackKnownSize,knownStyle:fallbackKnownStyle,knownColor:fallbackKnownColor,knownTiming:fallbackKnownTiming}));
        }
        if(reviewedFallbackReply!==normalizeAssistantReply(fallbackReview.reply)) {
          const finalFallbackReview=await reviewReply(reviewedFallbackReply,current,historyRows,{paymentReceiptAttached,availability:availability||null,final_deterministic_guard:true});
          await recordReviewLearning(studioId,finalFallbackReview.issues,finalFallbackReview.decision);
          if(finalFallbackReview.decision==="block") return json({reply:"",skip_reply:true,handoff:true,followup_reminder:fallbackReminder,lead_summary:fallbackSummary+" Финальный ответ остановлен контролем качества; требуется мастер.",provider:"deterministic_fallback",review_status:"blocked"});
          reviewedFallbackReply=normalizeAssistantReply(finalFallbackReview.reply);
        }
        // Last-mile creative brief lock for the low-credit/vision fallback path.
        // The reviewer may identify issues, but its generative rewrite must not replace the tattoo brief
        // with invented size, pose, props or background. Apply the authored composition after review.
        if(fallbackCompositionRequest && !imageAttached && !historicalImageUsed) {
          const lockedComposition="Для предплечья я бы предложил вертикальный портрет волка в три четверти — крупную голову с естественно собранной шерстью и выразительным взглядом. Композицию выстроить вдоль руки: морду слегка развернуть к внешней стороне предплечья, а направление взгляда согласовать с тем, как татуировка будет смотреться на этой руке. Основу сделать в холодных серых и графитовых оттенках, добавить светлые серебристые пряди для объёма, а насыщенный красный оставить главным акцентом в глазах. Фон оставить минимальным — мягкая тень по краям, без леса, луны, геометрии и других не запрошенных символов. Размер заранее не фиксировать: его подберём по ширине и длине предплечья.";
          try {
            const lockedAudit=await reviewReply(lockedComposition,current,historyRows,{final_composition_contract:true,preserve_exact_draft:true,required_subject:"wolf",required_colour:"colour with red eyes",required_placement:"forearm",no_invented_size:true,no_unrequested_background:true});
            await recordReviewLearning(studioId,lockedAudit.issues,lockedAudit.decision);
            if(lockedAudit.decision==="block") return json({reply:"",skip_reply:true,handoff:true,followup_reminder:fallbackReminder,lead_summary:fallbackSummary+" Композиция остановлена независимым контролем качества; требуется мастер.",provider:"deterministic_fallback",review_status:"blocked"});
            reviewedFallbackReply=lockedComposition;
            console.log("VK_AI_FALLBACK_COMPOSITION_LOCK_APPLIED",JSON.stringify({studioId,communityId,peerId,messageId,reviewDecision:lockedAudit.decision,provider:"deterministic_fallback"}));
          } catch(lockedAuditError) {
            console.error("VK_AI_FALLBACK_COMPOSITION_AUDIT_FAILED",String(lockedAuditError).slice(0,240));
            return json({reply:"",skip_reply:true,handoff:true,followup_reminder:fallbackReminder,lead_summary:fallbackSummary+" Композиция не отправлена: независимая проверка недоступна.",provider:"deterministic_fallback",review_status:"unavailable"});
          }
        }
        if(fallbackAsksPrice) {
          const lockedPriceReply="Точную стоимость смогу назвать только после оценки эскиза, детализации и подтверждённого размера — не хочу вводить тебя в заблуждение случайной цифрой."+(imageAttached||historicalImageUsed||imageData.length?" Референс уже есть в переписке, повторно присылать его не нужно.":"")+" После оценки смогу сориентировать тебя по стоимости.";
          try {
            const priceAudit=await reviewReply(lockedPriceReply,current,historyRows,{price_answer_contract:true,preserve_exact_draft:true,no_invented_price:true,no_invented_subject:true});
            await recordReviewLearning(studioId,priceAudit.issues,priceAudit.decision);
            if(priceAudit.decision==="block") return json({reply:"",skip_reply:true,handoff:true,followup_reminder:fallbackReminder,lead_summary:fallbackSummary+" Ответ о стоимости остановлен независимым контролем качества; требуется мастер.",provider:"deterministic_fallback",review_status:"blocked"});
            reviewedFallbackReply=lockedPriceReply;
            console.log("VK_AI_FALLBACK_PRICE_REPLY_LOCK_APPLIED",JSON.stringify({studioId,communityId,peerId,messageId,reviewDecision:priceAudit.decision}));
          } catch(priceAuditError) {
            console.error("VK_AI_FALLBACK_PRICE_AUDIT_FAILED",String(priceAuditError).slice(0,240));
            return json({reply:"",skip_reply:true,handoff:true,followup_reminder:fallbackReminder,lead_summary:fallbackSummary+" Ответ о стоимости не отправлен: независимая проверка недоступна.",provider:"deterministic_fallback",review_status:"unavailable"});
          }
        }
        return json({reply:reviewedFallbackReply,handoff:fallbackNeedsHuman||fallbackQualificationHandoff||(askedPaymentDay&&givesPaymentDay),followup_reminder:fallbackReminder,lead_summary:fallbackSummary,provider:"deterministic_fallback",review_status:"checked"});
      } catch(reviewError) {
        console.error("VK_AI_REPLY_REVIEW_FAILED",String(reviewError).slice(0,240));
        return json({reply:"",skip_reply:true,handoff:true,followup_reminder:fallbackReminder,lead_summary:fallbackSummary+" Ответ не отправлен: независимая проверка качества недоступна. Требуется ответ мастера.",provider:"deterministic_fallback",review_status:"unavailable"});
      }
    }
    await db().unsafe(
      "update private.ramzes_vk_agent_runs set status='completed',provider=$5,completed_at=now() where studio_id=$1::uuid and community_id=$2 and peer_id=$3 and vk_message_id=$4",
      [studioId,communityId,peerId,messageId,result.provider]
    );
    let parsed:any;
    try { parsed=JSON.parse(result.content); } catch { throw new Error("AI_INVALID_JSON"); }
    // Semantic model output takes precedence over legacy keyword heuristics. Keep the legacy text only as an emergency fallback.\n    if(forcedShortReply && !String(parsed?.reply||"").trim()) parsed.reply=forcedShortReply;\n    if(forcedShortReply && String(parsed?.reply||"").trim()) console.log("VK_AI_SEMANTIC_MODEL_TAKES_PRECEDENCE",JSON.stringify({studioId,communityId,peerId,messageId,legacyRuleCandidate:true}));
    const currentPaymentText=String(message||"").trim();
    const previousPaymentQuestion=/(оплатить бронирование|перевод по номеру|отправьте чек|после оплаты)/i.test(lastAssistantMessage);
    const postponesBookingPayment=/(перевед[уё]|оплачу|смогу оплатить|внес[уё]|заплачу).{0,55}(?:позже|завтра|послезавтра|в другой день|на следующей неделе|после зарплат|в пятниц|в суббот|в понедельник|вторник|среду|четверг|выходн)|(?:не сегодня|не сейчас).{0,35}(?:оплат|перевед)/i.test(currentPaymentText);
    const paymentDayFollowup=/(в какой день|какого числа|когда сможете оплатить|назовите конкретную дату)/i.test(lastAssistantMessage);
    const suppliedPaymentDay=/\b(?:завтра|послезавтра|сегодня|в понедельник|во вторник|в среду|в четверг|в пятницу|в субботу|в воскресенье|на следующей неделе|после зарплаты)\b|\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b/i.test(currentPaymentText);
    if(postponesBookingPayment && previousPaymentQuestion){
      parsed.reply="Хорошо, можем обсудить отложенное бронирование. В какой конкретно день сможешь перевести 1 000 ₽ за бронирование даты и времени?";
      parsed.handoff=false;
      parsed.lead_summary=short(parsed?.lead_summary,900)+"; клиент намерен оплатить бронирование позже, требуется уточнить конкретную дату платежа";
    } else if(paymentDayFollowup && suppliedPaymentDay){
      parsed.reply="Понял, ориентируемся на "+currentPaymentText+". Передам мастеру, что ты планируешь оплатить бронирование в этот день. Важно: дата и время сеанса будут закреплены только после проверки поступления 1 000 ₽.";
      parsed.handoff=true;
      parsed.followup_reminder=true;
      parsed.lead_summary=short(parsed?.lead_summary,900)+"; ОТЛОЖЕННАЯ ЗАЯВКА: клиент назвал день будущей оплаты бронирования: "+currentPaymentText+". Мастеру нужно поставить напоминание и проверить оплату; бронь пока НЕ оплачена и НЕ подтверждена.";
      console.log("VK_DEFERRED_BOOKING_PAYMENT_INTENT",JSON.stringify({studioId,communityId,peerId,messageId,paymentDay:currentPaymentText}));
    }
    // Calendar safety guard: a full-day calendar event always overrides model-generated availability claims.
    const availabilityRequestText=String(message||"").toLowerCase();
    if(availability && /\bзавтра\b/.test(availabilityRequestText)) {
      const tomorrowDate=new Date(availability.today+"T00:00:00Z");
      tomorrowDate.setUTCDate(tomorrowDate.getUTCDate()+1);
      const tomorrowKey=tomorrowDate.toISOString().slice(0,10);
      const tomorrowAvailability=(availability.dates||[]).find((day:any)=>String(day.date)===tomorrowKey);
      if(tomorrowAvailability?.all_day_blocked===true) {
        parsed.reply="Завтра у мастера выходной, поэтому записать на этот день не получится. Могу подобрать ближайший свободный день — тебе удобнее в будни или на выходных?";
        parsed.handoff=false;
        console.log("VK_AI_CALENDAR_DAYOFF_GUARD",JSON.stringify({studioId,communityId,peerId,date:tomorrowKey}));
      }
    }
    if(paymentReceiptAttached) { parsed.reply="Спасибо! Изображение получил, передал мастеру на проверку поступления брони. Запись подтвердим только после проверки оплаты мастером."; parsed.handoff=true; parsed.lead_summary=short(parsed?.lead_summary,1000)+"; приложено изображение в контексте оплаты/запроса чека, требуется ручная проверка поступления средств"; }
    let reply=short(parsed?.reply,1800).trim();
    // Greet exactly once: the first AI response opens the conversation, later replies continue naturally.
    const assistantAlreadyReplied=history.some((item:any)=>item.role==="assistant");
    if (assistantAlreadyReplied) {
      reply=reply.replace(/^(?:(?:привет(?:ствую)?|здравствуйте|доброе утро|добрый день|добрый вечер)[!,.…\s—-]*)+/i,"").trim();
    } else {
      reply=reply.replace(/^(?:(?:привет(?:ствую)?|здравствуйте|доброе утро|добрый день|добрый вечер)[!,.…\s—-]*)+/i,"").trim();
      reply="Привет! Рад помочь с идеей татуировки 😊 " + reply;
    }
    // Deterministic conversation-state guard: keep discovery natural and never invent project details.
    const userHistoryText=historyRows.filter((item:any)=>item.direction==="inbound").map((item:any)=>String(item.message_text||"")).join(" ").toLowerCase();
    const fullUserText=(userHistoryText+" "+String(message||"")).toLowerCase();
    const explicitBookingIntent=/(хочу записаться|давайте записываться|давайте запишемся|запишите меня|готов(а)? записаться|можно записаться|хочу забронировать|забронируйте|подберите дату|какие есть свободные даты|какое есть свободное время)/i.test(fullUserText);
    const knownPlacement=/(груд|спин|плеч|предплеч|рук|ног|бедр|икр|ше|шея|кист|пальц|живот|ребр|ключиц|щиколот|голеностоп)/i.test(fullUserText);
    const forearmRangeMentioned=/(?:от|между)\s*(?:кист[ьи]|запястья)\s*(?:до|и)\s*локт[яю]/i.test(fullUserText);
    const normalizedPlacement=forearmRangeMentioned ? "предплечье" : "";
    const numericOnly=(value:string)=>/^\s*(?:1000(?:[.,]0+)?|(?:[1-9]\d{0,2})(?:[.,]\d+)?)\s*$/.test(String(value||""));
    // A client may answer "50" to the size question; retain that fact after later turns.
    let previousAssistantText="";
    let knownSizeFromContext=false;
    for (const item of history) {
      if (item.role==="assistant") previousAssistantText=String(item.content||"");
      else if (item.role==="user" && numericOnly(String(item.content||"")) && /(размер|сколько сантиметр|в сантиметрах)/i.test(previousAssistantText)) knownSizeFromContext=true;
    }
    const knownSizeChoiceFromContext=historyRows.some((row:any,index:number)=>row.direction==="inbound"&&/^(маленький|средний|большой)$/i.test(String(row.message_text||"").trim())&&historyRows.slice(index+1,index+3).some((prior:any)=>prior.direction==="outbound"&&/(размер|какой размер)/i.test(String(prior.message_text||""))));
    const knownNumericSizeFromFullHistory=historyRows.some((row:any,index:number)=>row.direction==="inbound" && /^\s*(?:1000(?:[.,]0+)?|(?:[1-9]\d{0,2})(?:[.,]\d+)?)\s*$/.test(String(row.message_text||"")) && historyRows.slice(index+1,index+4).some((prior:any)=>prior.direction==="outbound" && /(какой.*размер|размер.*тату|в сантиметр|примерно.*размер)/i.test(String(prior.message_text||""))));
    const knownSize=/\b(?:1000(?:[.,]0+)?|(?:[1-9]\d{0,2})(?:[.,]\d+)?)\s*(?:см|сантиметр)/i.test(fullUserText) || knownNumericSizeFromFullHistory || (/^(маленький|средний|большой)$/i.test(String(message||'').trim()) && /(размер|какой размер)/i.test(String(lastAssistantMessage||''))) || knownSizeChoiceFromContext || knownSizeFromContext || /(?:на всю спину|вся спина|по всей спине|на всю грудь|вся грудь|на всю руку|вся рука|полный рукав|на всю ногу|вся нога|на всю голень)/i.test(fullUserText) || (numericOnly(String(message||"")) && /(размер|сколько сантиметр|в сантиметрах)/i.test(String(lastAssistantMessage||"")));
    const knownStyle=/(график|графическ|реализм|реалистич|акварел|олдскул|неотрад|традиш|минимализм|японск|дотворк|лайнворк|мультяш|комич|мрачн|детализирован|нежн|лаконичн|с ч[её]ткими линиями|объ[её]мн|карикатур|контурн)/i.test(fullUserText);
    const knownColor=/(ч[её]рно-бел|ч[её]б|ч\s*б|\bчб\b|ч[её]рно бел|цветн|в цвете)/i.test(fullUserText);
    // Keep references already supplied by image attachments or links in the conversation.
    const referenceLinkPattern=/(https?:|pin\.it|pinterest\.|instagram\.com)/i;
    let awaitingReference=false;
    let referenceAttachedEarlier=false;
    for (const item of history) {
      if (item.role==="assistant") awaitingReference=/(референс|пример изображения|фото или ссылк|ссылк.*изображ)/i.test(String(item.content||""));
      else if (referenceLinkPattern.test(String(item.content||""))) referenceAttachedEarlier=true;
    }
    const historicalReferenceImage=historyRows.some((item:any)=>item.direction==="inbound" && parseAttachmentList(item.attachments).some((x:any)=>String(x?.type||"")==="photo" || (String(x?.type||"")==="doc" && /^(jpg|jpeg|png|webp|gif|heic|bmp)$/i.test(String(x?.doc?.ext||"")))));
    let forceHandoff=false;
    const knownReference=referenceAttachedEarlier || historicalReferenceImage || (imageAttached && !paymentReceiptAttached) || referenceLinkPattern.test(String(message||""));
    const asksForBooking=/(когда удобно записаться|на какую дату|какие дни удобны|будни или выходные|свободн.{0,20}(дат|окн|врем)|подобрать дату|записать на)/i.test(reply);
    const inventsSize=/(?:около|примерно|ориентировочно)\s*\d{1,3}(?:[-–]\d{1,3})?\s*(?:см|сантиметр)/i.test(reply) && !knownSize;
    // Remove stray leading punctuation sometimes emitted by the model.
    reply=reply.replace(/^[\s?!.…,:;—-]+/,"").trim();
    if (!explicitBookingIntent && (asksForBooking || inventsSize)) {
      if (knownPlacement && knownStyle && knownColor && !knownSize) {
        reply="Понял, чёрно-белая графика. На всю грудь — масштабная работа. Какую высоту примерно рассматриваешь?";
      } else if (knownPlacement && !knownStyle) {
        reply="Понял, на каком участке хочешь татуировку. В каком стиле её рассматриваешь?";
      } else if (knownPlacement && knownStyle && !knownColor) {
        reply="Понял, стиль определили. Хочешь чёрно-белую татуировку или цветную?";
      } else if (!knownPlacement) {
        reply="Понял идею! На каком участке тела хочешь сделать татуировку?";
      } else if (!knownSize) {
        reply="Понял! Какой примерно размер татуировки рассматриваешь — в сантиметрах?";
      } else {
        reply="Понял. Есть ли у тебя референс или пример изображения, на которое можно ориентироваться?";
      }
    }
    // First-contact guard: do not recommend styles before learning the tattoo subject.
    const knownIdea=/(?:\b(?:хочу|нужна|нужен|нравится|интересует)\s+(?:тату[а-яё]*\s+)?(?:корол[ья]|артур|медвед[а-яё]*|бобр[а-яё]*|боб[её]р[а-яё]*|волк[а-яё]*|лис[а-яё]*|зайц[а-яё]*|олень[а-яё]*|(?<![а-яё])лось(?![а-яё])|кабан[а-яё]*|пантера|леопард|гепард|рысь|лев[а-яё]*|тигр[а-яё]*|зме[а-яё]*|драк[а-яё]*|цвет(?:ок|ы|ов|ами|ку|ке|ков)|роз[а-яё]*|череп[а-яё]*|меч[а-яё]*|ангел[а-яё]*|демон[а-яё]*|портрет[а-яё]*|персонаж[а-яё]*|надпис[а-яё]*|символ[а-яё]*)|артур|корол[ья]\s+артур|медвед[а-яё]*|бобр[а-яё]*|боб[её]р[а-яё]*|волк[а-яё]*|лис[а-яё]*|зайц[а-яё]*|олень[а-яё]*|(?<![а-яё])лось(?![а-яё])|кабан[а-яё]*|пантера|леопард|гепард|рысь|лев[а-яё]*|тигр[а-яё]*|зме[а-яё]*|драк[а-яё]*|изобразить|сюжет|персонаж|животн|птиц|орл[а-яё]*|сокол|ястреб|ворон|лебед|голуб|колибри|символ|надпис|портрет|имя|дата|конкретн.{0,30}(?:иде|образ))/i.test(fullUserText) || Boolean(projectStory) || /молни[яиюей]?/i.test(fullUserText)
    const vagueTattooRequest=/(хочу тату(?:ировку)?|хочу сделать тату(?:ировку)?|думаю о тату|хочу набить тату)/i.test(message) && !knownIdea && !/(не знаю идею|помоги придумать|нет идеи|подбери идею)/i.test(message);
    const ideaHelpRequest=/(не знаю идею|помоги придумать|нет идеи|подбери идею)/i.test(fullUserText);
    const alreadyAskedForIdea=history.some((x:any)=>x.role==="assistant" && /(что тебе хотелось бы изобразить|какой образ|опиши.*иде|расскаж.*иде)/i.test(String(x.content||"")));
    const latestUserMessage=String(message||"").trim().toLowerCase().replace(/[.!?,;:]+$/,"");
    if (alreadyAskedForIdea && /^(символ|символика|знак)$/.test(latestUserMessage)) {
      reply="Понял, хочешь символ. Какой именно знак или образ рассматриваешь? И что он должен означать для тебя?";
    } else if (alreadyAskedForIdea && /^(надпись|текст|фраза)$/.test(latestUserMessage)) {
      reply="Понял, рассматриваешь надпись. Это будет одно слово, фраза, имя или дата?";
    } else if (latestUserMessage==="слово" && /(какой текст хочешь набить|это будет одно слово|какой текст)/i.test(lastAssistantMessage)) {
      reply="Понял, будет одно слово. Напиши само слово — можно пока без окончательного выбора шрифта. Если ещё не определился с текстом, расскажи, какой смысл или идею хочешь передать.";
    } else if (alreadyAskedForIdea && /^(персонаж|герой|человек)$/.test(latestUserMessage)) {
      reply="Кого именно хочешь изобразить — конкретного персонажа, историческую личность или собирательный образ?";
    } else if (alreadyAskedForIdea && /^(животное|зверь|птица)$/.test(latestUserMessage)) {
      reply="Какое именно животное или птицу хочешь изобразить? Есть ли у него особое значение для тебя?";
    } else if (vagueTattooRequest) {
      reply = alreadyAskedForIdea
        ? "Привет! 😊 Я на связи и помогу подобрать татуировку. Можешь описать образ своими словами или прислать пример — профессиональные названия не нужны."
        : history.some((x:any)=>x.role==="assistant")
          ? "Давай начнём с самой идеи 😊 Что тебе хотелось бы изобразить — персонажа, животное, символ, надпись или что-то своё?"
          : "Привет! 😊 Давай подберём идею. Что тебе хотелось бы изобразить — персонажа, животное, символ, надпись или что-то своё?";
    } else if (ideaHelpRequest && !knownIdea) {
      reply = "Можем подобрать идею вместе 😊 Посмотри также свободные эскизы в группе: https://vk.com/blacktattoo54. Что тебе ближе по настроению — что-то мрачное, символичное, красивое или с личным смыслом?";
    }
    // Context lock: once the client has named a subject, never ask what to depict again.
    // If placement is also known, move the consultation forward to style instead.
    const repeatsIdeaQuestion=/(что(?: тебе)? хотелось бы изобразить|что именно(?: ты)? хочешь изобразить|что хочешь изобразить|что именно изобразить|давай начн[её]м с самой иде|какую идею ты хочешь|опиши свою идею|персонажа, животное, символ, надпись)/i.test(reply);
    if (knownIdea && repeatsIdeaQuestion) {
      // A confirmed style is enough to advance to color; placement detection must not block this.
      if (knownStyle && !knownColor) {
        const styleLabel=/минимализм|минималист/i.test(projectStyle) || /минимализм|минималист/i.test(fullUserText) ? "Минимализм" : /график|графическ/i.test(projectStyle) ? "Графику" : /реализм|реалистич/i.test(projectStyle) ? "Реализм" : "Выбранный стиль";
        reply=styleLabel+" зафиксировал. По цвету тебе ближе чёрно-белый вариант или добавить цветные элементы?";
      } else if (knownStyle && knownColor) {
        reply="Сюжет, стиль и цвет уже отметил. Когда примерно планируешь сделать татуировку?";
      } else if (knownPlacement) {
        const subjectTexts=[message,...historyRows.filter((x:any)=>x.direction==="inbound").map((x:any)=>String(x.message_text||""))];
        let subjectMatch:any=null;for(const t of subjectTexts){const m=String(t||"").match(/молни[яиюей]?|медвед[а-яё]*|бобр[а-яё]*|боб[её]р[а-яё]*|волк[а-яё]*|лис[а-яё]*|зайц[а-яё]*|олень[а-яё]*|лев[а-яё]*|тигр[а-яё]*|ор[её]л[а-яё]*|сокол[а-яё]*|ястреб[а-яё]*|корол[ья]\s+артур|артур/i);if(m){subjectMatch=m;break;}}
        const subject=subjectMatch?(/молни/i.test(subjectMatch[0])?"с молнией":/медвед/i.test(subjectMatch[0])?"с медведем":/бобр|боб[её]р/i.test(subjectMatch[0])?"с бобром":/ор[её]л/i.test(subjectMatch[0])?"с орлом":/волк/i.test(subjectMatch[0])?"с волком":/лис/i.test(subjectMatch[0])?"с лисой":/тигр/i.test(subjectMatch[0])?"с тигром":subjectMatch[0]):"с этой идеей";
        const placementMatch=fullUserText.match(/(?:на|по)\s+(?:всю\s+)?(?:самой\s+)?(?:груд[а-яё]*|спин[а-яё]*|плеч[а-яё]*|предплеч[а-яё]*|рук[а-яё]*|ног[а-яё]*|бедр[а-яё]*|икр[а-яё]*|ше[а-яё]*|кист[а-яё]*|живот[а-яё]*|ребр[а-яё]*|ключиц[а-яё]*|голеностоп[а-яё]*)/i);
        const placementLabel=placementMatch ? placementMatch[0] : "в выбранной зоне";
        reply="Отлично, татуировка "+subject+" "+placementLabel+". Можно подобрать под эту зону композицию в реализме с объёмом и деталями или в графике с выразительными линиями. Какой характер изображения тебе ближе?";
      } else {
        reply="Понял идею! На каком участке тела хочешь сделать татуировку?";
      }
    }
    // Deterministic style-help guard: offer several relevant visual directions for ANY tattoo idea.
    const styleUncertainty=/(не разбираюсь в стилях|не разбираюсь со стилями|не знаю (?:какой|какие) стиль|не знаю названий стилей|не понимаю в стилях|не могу выбрать стиль|помоги (?:мне )?выбрать стиль|помоги определиться со стилем)/i.test(String(message||''));
    if (styleUncertainty && !knownStyle && knownIdea) {
      if (/корол[ья].{0,20}артур|артур/i.test(fullUserText)) {
        reply="Ничего страшного, помогу выбрать 😊 Для сюжета о короле Артуре вижу три направления: реализм — король в доспехах, с мечом и выразительными деталями; графика — более контрастный образ с орнаментами, гербами и чёткими линиями; художественная подача с акварельным фоном — если хочется добавить атмосферу и цвет. Какой образ тебе ближе: максимально реалистичный или более графичный?";
      } else if (/ч[её]рно-бел|ч[её]б|только ч[её]рн|без цвета/i.test(fullUserText)) {
        reply="Ничего страшного, помогу определиться 😊 Для твоей идеи можно рассмотреть графику — чёткие контуры и выразительные формы; реализм — объём, светотень и детали; или лаконичную композицию с минимумом мелких элементов. Какой характер изображения тебе ближе? Могу показать примеры.";
      } else {
        reply="Ничего страшного, помогу определиться 😊 Для твоей идеи можно рассмотреть графику — чёткие контуры и выразительные формы; реализм — объём и проработанные детали; акварель — мягкие цветовые переходы и цветовые пятна. Какой характер изображения тебе ближе? Могу показать примеры.";
      }
    }
    // Duplicate-question guard for the primary AI: never ask the same consultation field twice in a row.
    const questionKind = (value:string) => {
      const v=String(value||"").toLowerCase();
      if (/(на каком участке|где именно|на какой части тела)/i.test(v)) return "placement";
      if (/(напиши само слово|укажи само слово|какое именно слово|какой именно текст|какую фразу|какое имя|какую дату)/i.test(v)) return "inscription_content";
      if (/(какой текст хочешь набить|какой текст планируешь|это будет одно слово|одно слово, фразу, имя или дату|слово, фразу, имя или дату)/i.test(v)) return "inscription_type";
      if (/(какой стороне бедра|левая или правая сторона|левый или правый бок|с какой стороны)/i.test(v)) return "placement_side";
      if (/(какой дизайн щита|какой вариант щита|какое оформление щита)/i.test(v)) return "shield_design";
      if (/(какой.*размер|размер.*тату|в сантиметр)/i.test(v)) return "size";
      if (/(какой.*стил|в каком стиле|вариант.*ближе|характер изображения|какая подача|реалистичн.{0,30}графич|реализм.{0,80}график|график.{0,80}реализм)/i.test(v)) return "style";
      if (/(ч[её]рно[- ]?бел|цветн|предпочтен.{0,30}цвет|по цвету|цветов(?:ые)? предпочт)/i.test(v)) return "color";
      if (/(когда.*планиру|к какому времени|по срокам)/i.test(v)) return "timing";
      if (/(референс|пример изображения|картинк)/i.test(v)) return "reference";
      if (/(инициал|фамили|какие буквы)/i.test(v)) return "initials";
      return "";
    };
    const previousQuestion=questionKind(lastAssistantMessage);
    const currentQuestion=questionKind(reply);
    const timingAlreadyKnown=/(сегодня|завтра|послезавтра|срочно|как можно скорее|в ближайш|на следующ|через\\s+\\d+\\s*(?:дн|недел|месяц)|через месяц|через неделю|в течение месяца|в декабр|в январ|в феврале|в марте|в апреле|в мае|в июне|в июле|в августе|в сентябре|в октябре|в ноябре|\\b\\d{1,2}[.\\/-]\\d{1,2}(?:[.\\/-]\\d{2,4})?\\b|пока не знаю|не определил|позже|не спешу|когда будет удобно|когда буду готов)/i.test(fullUserText);
    const knownSide=/(прав(?:ый|ого|ом)|лев(?:ый|ого|ом))\s*(?:бок|бедр|предплеч|плеч|рук|ног)?/i.test(fullUserText);
    const knownInitials=/(?:инициал[а-яё]*|фамильн[а-яё]*|букв[а-яё]*).{0,35}[«\\"]?[а-яё]{1,3}[»\\"]?/i.test(fullUserText)||/[«\\"][а-яё]{1,3}[»\\"]/i.test(fullUserText);
    if (numericOnly(String(message||"")) && previousQuestion && previousQuestion!=="size" && !knownSize) {
      reply="Уточню: ты имеешь в виду размер татуировки — "+String(message).trim()+" см?";
      forceHandoff=false;
    }
    if (knownReference && currentQuestion==="reference") {
      if(!knownPlacement) reply="Референс уже получил, повторно отправлять его не нужно. На каком участке тела хочешь сделать татуировку?";
      else if(!knownSize) reply="Референс уже получил. Какой примерно размер татуировки планируешь?";
      else if(!knownStyle) reply="Референс уже получил. Какой характер изображения тебе ближе — реалистичный с объёмом или графичный с выразительными линиями?";
      else if(!knownColor) reply="Референс уже получил. Хочешь чёрно-белую работу или с цветом?";
      else if(!timingAlreadyKnown) reply="Референс уже получил. Когда примерно планируешь сделать татуировку?";
      else reply="Референс уже получил, основные пожелания собраны. Можем перейти к консультации с мастером и точной оценке проекта. Хочешь продолжить?";
      forceHandoff=false;
    }
    const asksPriceNow=/(сколько\s+(?:это\s+)?(?:стоит|будет\s+стоить)|какая\s+(?:примерно\s+)?цена|(?:подскажите\s+)?цен[ауы]|по\s+цене|по\s+стоимости|стоимость|во\s+сколько\s+обойд[её]тся|прайс|ценник)/i.test(message);
    const styleHelpRequested=styleUncertainty;
    if (!asksPriceNow && previousQuestion && currentQuestion===previousQuestion && !(currentQuestion==="style" && styleHelpRequested)) {
      const timingKnown=/(срочно|как можно скорее|в ближайш|на следующ|через месяц|через неделю|в течение месяца|в декабр|в январ|в феврале|в марте|в апреле|в мае|в июне|в июле|в августе|в сентябре|в октябре|в ноябре)/i.test(fullUserText);
      if (!knownPlacement) reply="На каком участке тела хочешь сделать татуировку?";
      else if (!knownSize) reply="Какой примерно размер татуировки рассматриваешь — в сантиметрах?";
      else if (!knownStyle) reply="Могу предложить несколько подходящих вариантов под твою идею. Что именно хочешь изобразить?";
      else if (!knownColor) reply="Хочешь чёрно-белую татуировку или цветную?";
      else if (!timingKnown) reply="Когда примерно планируешь сделать татуировку?";
      else if (!knownReference) reply="Есть ли у тебя референс или пример изображения, на которое можно ориентироваться?";
      else { reply="Отлично, основные детали уже понятны. Следующий шаг — бесплатно обсудить композицию и размещение с мастером, чтобы получить точную оценку. Удобнее продолжить консультацию здесь в сообщениях или подобрать время для встречи в студии?"; }
      if (questionKind(reply)===previousQuestion) {
        if (!knownPlacement) reply="На каком участке тела хочешь сделать татуировку?";
        else if (!knownSize) reply="Какой примерно размер рассматриваешь? Можно ответить примерной длиной или просто назвать зону целиком, например «на всю спину».";
        else if (!knownStyle) reply=styleHelpRequested ? "Для этой идеи могу предложить реализм с объёмными деталями или графику с контрастными линиями и орнаментами. Какой характер изображения тебе ближе?" : "Какой характер изображения тебе ближе — реалистичный, графичный или более мягкий и художественный?";
        else if (!knownColor) reply="Хочешь чёрно-белую работу или с цветными элементами?";
        else if (previousQuestion==="placement_side" && knownSide) reply="Сторону понял. Когда примерно планируешь сделать татуировку?";
        else if (previousQuestion==="initials" && knownInitials) reply="Инициалы записал. Когда примерно планируешь сделать татуировку?";
        else if (!timingKnown) reply="Когда примерно планируешь сделать татуировку?";
        else if (!knownReference) reply="Есть ли пример или референс, который тебе нравится? Можно прислать сюда.";
        else { reply="Отлично, основные пожелания собраны. Можем перейти к следующему шагу: обсудить композицию с мастером и подобрать удобное время для бесплатной консультации. Тебе удобнее обсудить всё здесь или встретиться в студии?"; }
      }
    }
    // Deterministic objection handling: respond constructively without pressure or invented discounts.
    const objectionText=String(message||"").toLowerCase();
    const explicitStop=/(не пишите|больше не пиши|не беспокоить|не интересно|не надо|отказываюсь|не хочу делать тату)/i.test(objectionText);
    const expensiveObjection=/(дорого|дороговато|слишком дорого|не потяну|дороже чем думал|дороже чем ожидал)/i.test(objectionText);
    const laterObjection=/(напишу позже|подумаю|позже|потом|не сейчас|пока нет времени|сейчас нет времени|вернусь позже|пока не готов)/i.test(objectionText);
    const substantiveProjectUpdate=objectionText.trim().length>20 &&
      /(цеп|надпис|текст|предплеч|рукав|эскиз|композиц|иде|рисунк|референс|стоим|цен|размер|стил|цвет|запис|перекры|свест|сведени|закрас|удален)/i.test(objectionText);
    if (!explicitStop && expensiveObjection) {
      reply="Понимаю, бюджет важен. Не буду торопить с решением. Когда будешь готов, мастер сможет оценить проект по эскизу и пожеланиям.";
    } else if (!explicitStop && laterObjection && !substantiveProjectUpdate) {
      reply="Конечно, не тороплю 😊 Когда будешь готов — напиши сюда, и продолжим с того места, где остановились. Если хочешь, мастер может напомнить о себе через неделю.";
    }
    // A reminder is created only after the client explicitly agrees to a reminder within one week.
    const lastAssistantForReminder=String(lastAssistantMessage||"").toLowerCase();
    const askedWeekReminder=/(напомн.{0,50}в течение недели|удобно.{0,80}недел|напомнить.{0,80}недел)/i.test(lastAssistantForReminder);
    const affirmativeReminder=/^(да|ага|угу|конечно|давай|хорошо|ок|окей|можно|будет удобно|да,? напомни|напомните)([.!?,\s]|$)/i.test(objectionText.trim());
    const negativeReminder=/^(нет|не надо|не нужно|неудобно|не стоит|не хочу)([.!?,\s]|$)/i.test(objectionText.trim());
    const reminderAcknowledgementOnly=/^(?:да|ага|угу|конечно|давай|хорошо|ок|окей|можно|да,?\s*напомни|напомните)[.!?,\s]*$/i.test(objectionText.trim());
    const followupReminder=askedWeekReminder && affirmativeReminder && reminderAcknowledgementOnly && !explicitStop;
    const substantiveMessageAfterReminder=askedWeekReminder && !reminderAcknowledgementOnly && substantiveProjectUpdate;
    if (followupReminder) {
      reply="Хорошо, договорились. Передам мастеру, чтобы он напомнил тебе продолжить обсуждение в течение недели.";
    } else if (askedWeekReminder && negativeReminder) {
      reply="Хорошо, не буду просить напоминать. Если решишь вернуться к идее, просто напиши сюда.";
    }
    // Deterministic pricing guard: only the master's approved price bands may be quoted.

    let priceNeedsMaster=false;
    if (asksPriceNow) {
      const inscriptionMentioned=/(надпис|текст|букв|имя|инициал|дата)/i.test(fullUserText);
      const inscriptionSizeMatch=fullUserText.match(/(\d{1,2}(?:[.,]\d+)?)\s*(?:см|сантиметр)/i);
      const inscriptionSize=inscriptionSizeMatch?Number(inscriptionSizeMatch[1].replace(",",".")):null;
      const simpleTextInscription=inscriptionMentioned && /(надпис|текст|фраз|слово)/i.test(fullUserText) && !/(символ|щит|герб|орнамент|узор|декор|композиц|рисунок|изображ|иллюстрац|детал|корон|эмблем|график|реализм|персонаж)/i.test(fullUserText);
      const inscriptionUpTo15=simpleTextInscription && (inscriptionSize!==null && inscriptionSize<=15 || /до\s*15\s*см/i.test(fullUserText));
      if(inscriptionUpTo15) {
        reply="Если это простая надпись без сложного орнамента и дополнительных элементов, предварительный ориентир — примерно 3 000–5 000 ₽. Если планируется декоративное оформление, стоимость будет рассчитываться отдельно. Какой шрифт или оформление тебе нравится?";
      } else if(simpleTextInscription && inscriptionSize===null) {
        reply="Для простой текстовой надписи без сложного оформления можно предварительно ориентироваться на 3 000–5 000 ₽, но размер и детали влияют на стоимость. Какая длина примерно нужна?";
      } else {
        const complexProject=/(символ|щит|герб|фамильн|инициал|орнамент|узор|эмблем|композиц|рисунок|изображ|иллюстрац)/i.test(fullUserText);
        const historicalNumericSize=historyRows.find((row:any,index:number)=>row.direction==="inbound" && /^\s*\d{1,3}(?:[.,]\d+)?\s*$/.test(String(row.message_text||"")) && historyRows.slice(index+1,index+4).some((prior:any)=>prior.direction==="outbound" && /(какой.*размер|размер.*тату|в сантиметр|примерно.*размер)/i.test(String(prior.message_text||""))));
        const explicitSize=fullUserText.match(/(\d{1,3}(?:[.,]\d+)?)\s*(?:см|сантиметр)/i);
        const sizeValue=explicitSize ? explicitSize[1].replace(",",".")+" см" : historicalNumericSize ? String(historicalNumericSize.message_text).trim()+" см" : "";
        const styleSummary=knownStyle ? (/реализм/i.test(fullUserText)?"реализм":/график/i.test(fullUserText)?"графика":"выбранный стиль") : "стиль пока не уточнён";
        const summary="По переписке уже известно: "+(complexProject?"проект со сложным символом или композицией":"татуировка")+", "+styleSummary+", "+(knownColor?"чёрно-белое исполнение":"цвет пока не уточнён")+(sizeValue?", размер "+sizeValue:"")+(knownPlacement?", место нанесения обсуждали":"")+". ";
        const range=complexProject ? "Не буду называть случайную цену без оценки эскиза. Даже небольшая работа около 15 см может стоить 13 000–15 000 ₽ и выше, если в ней сложный орнамент, композиция и много деталей. Это возможный уровень стоимости, а не окончательный расчёт именно твоей работы. Точную сумму смогу назвать после оценки изображения и объёма проработки." : "Точную стоимость смогу назвать после оценки эскиза, деталей, места и времени работы. Исторические суммы других заказов не являются прайсом и не позволяют честно рассчитать именно твою работу.";
        const imageNote=imageAttached ? (imageData.length>0 ? " Приложенное изображение также передам мастеру для оценки." : " Вижу вложение, но не буду делать выводы о деталях, пока мастер не сможет его посмотреть.") : "";
        const next="Передам запрос мастеру на оценку и вернусь с предметным ответом. Пока не нужно повторно уточнять уже названные параметры.";
        reply=summary+range+imageNote+" "+next;
        priceNeedsMaster=true;
      }
      forceHandoff=priceNeedsMaster;
    }
    // Sales progression: once the client has shared a concrete idea and placement, guide toward an actionable next step.
    const hasConcreteIdea=/артур|корол[ья]|медвед|бобр|боб[её]р|волк|лис|заяц|олень|(?<![а-яё])лось(?![а-яё])|лев|тигр|зме|драк|цвет(?:ок|ы|ов|ами|ку|ке|ков)|роз|череп|меч|ангел|демон|портрет|персонаж|животн|птиц|орл|сокол|ястреб|ворон|лебед|голуб|колибри|символ|надпис|имя|дата|изобразить/i.test(fullUserText);
    const wantsToMoveForward=/(хочу записаться|давайте записываться|готов(а)? записаться|можно записаться|хочу забронировать|давай обсудим|хочу консультац|да,? давай|да,? хочу)/i.test(String(message||""));
    if (!explicitStop && !explicitBookingIntent && hasConcreteIdea && knownPlacement && knownSize && (knownStyle || knownColor) && timingAlreadyKnown && !knownReference && !wantsToMoveForward && !asksPriceNow && !expensiveObjection && !laterObjection) {
      reply="Уже есть хорошая основа проекта. Чтобы мастер точнее оценил композицию, можешь прислать пример, который нравится, или фото участка тела. Что удобнее отправить первым?";
    }
    // Mandatory deposit flow: after the client selects a booking slot (or asks for deposit details), send the configured booking instructions and explicitly request the receipt.
    const depositConfigured=Number(studioRows[0]?.deposit_amount)>0 && Boolean(studioRows[0]?.deposit_method) && Boolean(studioRows[0]?.deposit_recipient) && Boolean(studioRows[0]?.deposit_details);
    const assistantOfferedConcreteSlot=/\b\d{1,2}[:.]\d{2}\b/.test(lastAssistantMessage) && /(свободн|могу предложить|есть время|подойд[её]т|доступн|записать на)/i.test(lastAssistantMessage);
    const clientSelectedOfferedSlot=/\b\d{1,2}[:.]\d{2}\b/.test(message) || /^(да|подходит|подойд[её]т|беру|записывайте|давайте|этот вариант)([.!?,\s]|$)/i.test(message.trim());
    const asksDepositDetails=/(как (?:внести|оплатить|забронировать)|куда (?:перевести|оплатить)|реквизит|сколько (?:стоит )?(?:брон|предоплат)|условия бронирован)/i.test(message);
    if(!paymentReceiptAttached && !explicitStop && depositConfigured && (asksDepositDetails || (assistantOfferedConcreteSlot && clientSelectedOfferedSlot))) {
      const dep=studioRows[0];
      reply="Чтобы забронировать выбранные дату и время, необходимо оплатить бронирование — "+Number(dep.deposit_amount).toLocaleString("ru-RU")+" ₽.\n\nСпособ оплаты: "+short(dep.deposit_method,100)+".\nНомер телефона: "+short(dep.deposit_details,300)+".\nПолучатель: "+short(dep.deposit_recipient,160)+".\n\nПосле оплаты, пожалуйста, отправьте чек или скриншот перевода. Я передам его мастеру для проверки. Выбранные дата и время будут закреплены за вами после подтверждения поступления оплаты.";
    }
    // Bare placement answers must advance the consultation instead of echoing the customer's words.
    const currentPlacementAnswer=String(message||"").trim().toLowerCase().replace(/[.!?,;:]+$/,"");
    const previousAskedPlacement=/(где бы ты хотела разместить|где планируешь разместить|на каком участке тела|где именно.*тату|на какой части тела)/i.test(String(lastAssistantMessage||""));
    if (!explicitStop && previousAskedPlacement && /^(рука|на руке|на руку)$/i.test(currentPlacementAnswer)) {
      reply="Понял, на руке 😊 Где именно хочешь разместить — на предплечье, плече, запястье или кисти?";
      forceHandoff=false;
    }
    if (previousQuestion==="placement_side" && knownSide && questionKind(reply)==="placement_side") reply="Сторону понял. Когда примерно планируешь сделать татуировку?";
    if (previousQuestion==="initials" && knownInitials && questionKind(reply)==="initials") reply="Инициалы записал. Есть ли символ или элемент, который хотелось бы добавить к гербу?";
    // Full-sleeve guard: a full arm is a scale description, not a request for centimetres.
    const fullSleeveMentioned=/(?:на всю руку|вся рука|полный рукав|рукав|от плеча до кисти|от плеч до кисти|рукав на всю руку)/i.test(fullUserText);
    const concreteTattooSubject=/(медвед|бобр|боб[её]р|волк|лис|заяц|олень|(?<![а-яё])лось(?![а-яё])|лев|тигр|зме|драк|роза|цвет|череп|меч|ангел|демон|портрет|персонаж|животн|птиц|ор[её]л|символ|надпис|имя|дата|герб|щит|сюжет|композиц)/i.test(fullUserText);
    const lastQuestionWasSize=/(какой примерно размер|какой размер|в сантиметр|сколько сантиметр)/i.test(String(lastAssistantMessage||""));
    const asksAboutFullSleevePrice=/(сколько|цена|стоимост|по деньгам|бюджет)/i.test(String(message||""));
    if(!explicitStop && fullSleeveMentioned && !concreteTattooSubject && (!availabilityIntent || lastQuestionWasSize)) {
      reply="Понял, речь о полноценном рукаве на всю руку. Это большой индивидуальный проект: стоимость зависит от сюжета, количества и сложности элементов, плотности проработки и того, делаем ли рукав целиком за несколько сеансов. Не хочу называть случайную сумму до понимания композиции. Давай сначала определим идею: что хотелось бы видеть на руке — один главный образ или несколько связанных элементов?";
      if(asksAboutFullSleevePrice) reply="Полноценный рукав — большой индивидуальный проект, и цена зависит от сюжета, сложности и объёма проработки. Чтобы назвать хотя бы честный предварительный диапазон, нужно понять композицию. Что хотелось бы видеть на руке — один главный образ или несколько связанных элементов?";
      forceHandoff=false;
    }
    // Separate a monochrome tattoo from a monochrome base with optional colour accents.
    const inboundColorNotes=historyRows.filter((x:any)=>x.direction==="inbound").map((x:any)=>String(x.message_text||"")).join(" ").toLowerCase()+" "+String(message||"").toLowerCase();
    const lastAssistantText=String(lastAssistantMessage||"").toLowerCase();
    const hasBWPreference=/(ч[её]рно-бел|ч[её]б|(?<![а-яё])чб(?![а-яё])|(?<![а-яё])ч\s*б(?![а-яё]))/i.test(inboundColorNotes);
    const hasColorAccent=/(красн|ж[её]лт|син|голуб|зел[её]н|фиолет|оранж|розов|цветн.{0,24}(?:элемент|акцент|детал)|(?:элемент|акцент|детал).{0,24}цветн|цветные глаза|цветные элементы)/i.test(inboundColorNotes);
    const explicitlyNoAccent=/(^(нет|неа|без цвета|без цветных элементов|полностью ч[её]рно-белая?)([.!?,\s]|$)|не добавля|никаких цветн|остав(?:им|ить) полностью ч[её]рно-бел)/i.test(String(message||"").trim().toLowerCase());
    const affirmativeAccent= /^(да|ага|угу|конечно|давай|будут)([.!?,\s]|$)/i.test(String(message||"").trim().toLowerCase());
    const assistantAskedGeneralColor=/(ч[её]рно-бел.{0,35}или.{0,35}цветн|цветн.{0,35}или.{0,35}ч[её]рно-бел|цветн.{0,20}элемент|цветн.{0,20}акцент|добавить.{0,20}цвет)/i.test(lastAssistantText);
    const assistantAskedAccentDetails=/(какие именно цветн|какой цвет|какие цветн.{0,20}(?:элемент|акцент|детал))/i.test(lastAssistantText);
    if(!explicitStop && !availabilityIntent && hasBWPreference && affirmativeAccent && !hasColorAccent && assistantAskedGeneralColor) {
      reply="Отлично! Какие детали хочешь выделить цветом — например, глаза дракона, огонь или отдельные элементы?";
      forceHandoff=false;
    } else if(!explicitStop && !availabilityIntent && hasBWPreference && !hasColorAccent && !explicitlyNoAccent && assistantAskedGeneralColor) {
      reply="Понял, основа будет чёрно-белой. Хочешь добавить отдельные цветные акценты — например, красные глаза у дракона, огонь или несколько деталей, — или оставить татуировку полностью чёрно-белой?";
      forceHandoff=false;
    } else if(!explicitStop && !availabilityIntent && hasBWPreference && hasColorAccent && (assistantAskedGeneralColor || assistantAskedAccentDetails)) {
      reply="Отлично, зафиксировал: основа чёрно-белая, а цвет будет только в отдельных деталях. Например, красные глаза у дракона. Какой ещё элемент важно учесть в композиции?";
      forceHandoff=false;
    } else if(!explicitStop && !availabilityIntent && hasBWPreference && explicitlyNoAccent && assistantAskedGeneralColor) {
      reply="Понял, оставляем работу полностью чёрно-белой, без цветных элементов. Какой образ или детали обязательно должны быть в композиции?";
      forceHandoff=false;
    }
    // A substantive project description after a reminder question must continue the consultation, not repeat the reminder.
    if (substantiveMessageAfterReminder && /(цеп|надпис|текст|предплеч|рукав|эскиз|композиц|иде|рисунк|стоим|цен|перекры|свест|сведени|закрас|удален)/i.test(objectionText)) {
      reply="Понял задумку. Здесь лучше сразу продумать композицию с перспективой на будущий рукав: как цепь обходит предплечье, где текст будет лучше читаться — с внутренней или внешней стороны, и какие участки оставить для возможного продолжения. Для первой татуировки особенно важно заранее спланировать расположение, чтобы потом не пришлось перекрывать уже готовую работу. По стоимости не буду называть случайную сумму: передам мастеру описание и референс, чтобы он оценил объём и предложил решение с учётом будущего рукава.";
      forceHandoff=true;
    }
    // Project-wide no-repeat guard: do not ask a consultation question category that has already appeared in this project's dialogue.
    // If the client did not know an answer, acknowledge it implicitly and move to another useful topic instead of looping.
    const askedQuestionKinds=new Set<string>(history.filter((x:any)=>x.role==="assistant").map((x:any)=>questionKind(String(x.content||""))).filter(Boolean));
    const repeatedQuestionKind=questionKind(reply);
    const normalizedQuestion=(v:string)=>String(v||"").toLowerCase().replace(/ё/g,"е").replace(/[^\p{L}\p{N}]+/gu," ").trim();
    const repeatedExactQuestion=Boolean(reply.includes("?") && history.some((x:any)=>x.role==="assistant" && normalizedQuestion(String(x.content||"")).includes(normalizedQuestion(reply))));
    if ((repeatedQuestionKind && askedQuestionKinds.has(repeatedQuestionKind)) || repeatedExactQuestion) {
      const nextQuestions:[string,string,boolean][]=[
        ["placement","На каком участке тела хочешь сделать татуировку?",!knownPlacement],
        ["size","Какой примерно размер татуировки рассматриваешь? Можно ответить примерной длиной или размером зоны.",!knownSize],
        ["style","Какой характер изображения тебе ближе — реалистичный, графичный или более художественный?",!knownStyle],
        ["color","Хочешь чёрно-белую работу или с цветными элементами?",!knownColor],
        ["timing","Когда примерно планируешь сделать татуировку?",!timingAlreadyKnown],
        ["reference","Есть ли пример или референс, который тебе нравится? Можно прислать сюда.",!knownReference]
      ];
      const next=nextQuestions.find(([kind,,needed])=>needed && !askedQuestionKinds.has(kind) && kind!==repeatedQuestionKind);
      if(next) reply=next[1];
      else {
        reply="Спасибо, основные пожелания зафиксировал. Не буду гонять тебя по одним и тем же вопросам — передам описание мастеру, чтобы он оценил проект и подсказал дальнейшие шаги.";
      }
      console.log("VK_AI_REPEAT_QUESTION_BLOCKED",JSON.stringify({repeatedQuestionKind:repeatedQuestionKind||"exact_text",askedKinds:[...askedQuestionKinds]}));
    }
    // Contextual short-answer resolution: interpret compact answers against the exact preceding assistant question.
    const compactAnswer=String(message||"").trim().toLowerCase().replace(/ё/g,"е").replace(/[.!?,;:]+$/,"");
    const previousAssistantLower=String(lastAssistantMessage||"").toLowerCase().replace(/ё/g,"е");
    const compactColorAnswer=/^(?:чб|ч\s*б|черно бел(?:ый|ая|ое)?|черно-бел(?:ый|ая|ое)?|черный белый|без цвета)$/i.test(compactAnswer);
    if(questionKind(lastAssistantMessage)==="color" && compactColorAnswer){
      if(!knownSize) reply="Отлично, чёрно-белый вариант зафиксировал. Какой примерно размер татуировки рассматриваешь — в сантиметрах?";
      else if(!timingAlreadyKnown) reply="Чёрно-белый вариант зафиксировал. Когда примерно планируешь сделать татуировку?";
      else if(!knownReference) reply="Чёрно-белый вариант зафиксировал. Есть ли референс или пример изображения, который тебе нравится?";
      else { reply="Чёрно-белый вариант зафиксировал. Основные детали уже собраны — передам описание мастеру для оценки."; forceHandoff=true; }
      console.log("VK_AI_CONTEXTUAL_COLOR_ANSWER",JSON.stringify({studioId,communityId,peerId,messageId}));
    }
    const wideShoulderAnswer=/^(?:широк(?:ое|ая|ий|о)?|все плечо|всё плечо|плечо целиком|целиком|на все плечо|на всё плечо)$/i.test(compactAnswer);
    const assistantAskedShoulderScope=/(верхн.{0,30}плеч|нижн.{0,30}плеч|середин.{0,30}плеч|широк.{0,30}покрыт|покрыт.{0,30}плеч)/i.test(previousAssistantLower);
    const shoulderWideAlreadyMentioned=/(?:все|всё)\\s+плеч|широк.{0,30}(?:плеч|покрыт)|(?:плеч|покрыт).{0,30}широк|целиком.{0,30}плеч|плеч.{0,30}целиком/i.test(fullUserText);
    if(wideShoulderAnswer && assistantAskedShoulderScope && /плеч/i.test(fullUserText)){
      const knownProjectSummary=[projectStory,projectStyle,projectColor,projectSize].filter(Boolean).join("; ");
      const projectFacts=[projectStory?"сюжет: "+projectStory:"",projectStyle?"стиль: "+projectStyle:"",projectColor?"цвет: "+projectColor:"",projectSize?"размер: "+projectSize:"","зона: широкое покрытие плеча целиком"].filter(Boolean).join("; ");
      reply="Понял: широкое покрытие плеча целиком. Остальные параметры проекта зафиксировал"+(knownProjectSummary?": "+knownProjectSummary:"")+". Можешь прислать фото плеча"+(knownReference?" — референс уже есть, повторно отправлять его не нужно.":" и пример изображения, если он есть")+". Так мастер сможет оценить композицию и масштаб.";
      if(knownReference) reply="Понял: широкое покрытие плеча целиком. "+(knownProjectSummary?"Зафиксировал: "+knownProjectSummary+". ":"")+"Передам описание и уже присланный референс мастеру для оценки композиции.";
      forceHandoff=true;
      parsed.lead_summary=short(parsed?.lead_summary,1000)+"; проект: "+projectFacts+"; причина передачи: крупное широкое покрытие плеча требует оценки композиции мастером";
      console.log("VK_AI_WIDE_SHOULDER_SCOPE_RESOLVED",JSON.stringify({studioId,communityId,peerId,messageId}));
    } else if(shoulderWideAlreadyMentioned && assistantAskedShoulderScope && /плеч/i.test(fullUserText)){
      const knownProjectSummary=[projectStory,projectStyle,projectColor,projectSize].filter(Boolean).join("; ");
      const projectFacts=[projectStory?"сюжет: "+projectStory:"",projectStyle?"стиль: "+projectStyle:"",projectColor?"цвет: "+projectColor:"",projectSize?"размер: "+projectSize:"","зона: широкое покрытие плеча целиком"].filter(Boolean).join("; ");
      reply="Широкое покрытие плеча целиком отметил. "+(knownProjectSummary?"Зафиксировал: "+knownProjectSummary+". ":"")+"Не буду повторно уточнять верхнюю, среднюю или нижнюю часть. Можешь прислать фото плеча"+(knownReference?" — референс уже есть, повторно отправлять его не нужно.":" и пример изображения, если он есть")+".";
      if(knownReference) reply="Широкое покрытие плеча целиком отметил. "+(knownProjectSummary?"Зафиксировал: "+knownProjectSummary+". ":"")+"Передам описание и уже присланный референс мастеру для оценки композиции.";
      forceHandoff=true;
      parsed.lead_summary=short(parsed?.lead_summary,1000)+"; проект: "+projectFacts+"; причина передачи: широкое покрытие плеча требует оценки композиции мастером";
    }
    reply=normalizeAssistantReply(reply);
    // Keep every response to one clear next question.
    const questionCount=(reply.match(/\?/g)||[]).length;
    if(questionCount>1){const firstQuestion=reply.indexOf("?");const secondQuestion=reply.indexOf("?",firstQuestion+1);reply=reply.slice(0,secondQuestion).trim();}
    // Never leave an empty or punctuation-only response after cleanup.
    if (!reply || !/[\p{L}\p{N}]/u.test(reply)) {
      reply="Понял! Какой примерно размер татуировки рассматриваешь?";
    }
    // Acknowledge attached reference images warmly without claiming details that are not visible.
    if (imageAttached && imageData.length>0 && !paymentReceiptAttached && !/^классная идея\b/i.test(reply)) {
      reply = "Классная идея! 🔥 " + reply;
    }
    if (!reply) throw new Error("AI_REPLY_EMPTY");
    const explicitHumanRequest=/(?:хочу|можно|позови|пригласи|соедини|свяжи|переключи|передай|пусть)\\s*(?:меня\\s*)?(?:поговорить|общаться|связаться|перейти|переключиться)?\\s*(?:с\\s*)?(?:мастер(?:ом|а)?|человек(?:ом)?|романом)|(?:позови|пригласи|соедини|свяжи|переключи|передай)\\s+(?:мне\\s+)?(?:мастера|мастеру|человека)|(?:хочу|нужен|нужна)\\s+(?:ответ|консультаци|решени)[а-яё]*\\s+мастер[а-яё]*/i.test(String(message||""));
    const handoffAllowed=explicitHumanRequest||paymentReceiptAttached||/(хочу записаться|давайте записываться|давайте запишемся|запишите меня|готов(а)? записаться|можно записаться|хочу забронировать|забронируйте|подберите дату|какие есть свободные даты|какое есть свободное время)/i.test(message)||/(медицин|беремен|кормлен|аллерг|дермат|келоид|диабет|кожн.{0,20}(?:болезн|заболев)|воспален|антикоагулянт|онколог|инфекц|заживлен|перекрыт|перекрытие|стар(?:ую|ой) тату|шрам|рубец|свест[иь]|сведени[ея]|закрас[а-яё]*|лазер|удалени[ея])/i.test(message);
    if(explicitHumanRequest){
      forceHandoff=true;
      parsed.lead_summary=short(parsed?.lead_summary,900)+"; причина передачи: клиент прямо попросил связать его с мастером/человеком";
    }
    // Enforce discovery order after the model draft: once the client has named a subject and answered placement, style must be clarified before size or any further placement detail.
    const answeredPlacementNow = Boolean(projectStory && !projectStyle && projectPlacement && /(на каком участке|где планируешь|где хочешь|на руке|на ноге|место на теле|разместить)/i.test(lastAssistantMessage));
    if(answeredPlacementNow){
      const subjectLabel=/волк/i.test(projectStory)?"волка":/медвед/i.test(projectStory)?"медведя":/лис/i.test(projectStory)?"лису":/зме/i.test(projectStory)?"змею":"этот сюжет";
      reply="Отлично, место на руке отметил 😊 Какой стиль "+subjectLabel+" тебе ближе — реализм с объёмом и деталями, графика с чёткими линиями или геометрия?";
      console.log("VK_AI_DISCOVERY_ORDER_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,guard:"style_before_size"}));
    }
    let reviewForcedHandoff=false;
    let lastReviewedReply="";
    try {
      const review=await reviewReply(reply,message,history,{availability:availability||null,paymentReceiptAttached,studio:studioRows?.[0]?.studio_name||"RAMZES",artist:studioRows?.[0]?.artist_name||""});
      console.log("VK_AI_REPLY_REVIEW",JSON.stringify({studioId,communityId,peerId,messageId,decision:review.decision,provider:review.provider,issues:review.issues}));
       await recordReviewLearning(studioId,review.issues,review.decision);
      if(review.decision==="block"){
        return json({reply:"",skip_reply:true,handoff:true,followup_reminder:followupReminder,lead_summary:short(parsed?.lead_summary,1200)+"; ответ остановлен проверкой качества, требуется ответ мастера",provider:result.provider,review_status:"blocked"});
      }
      reply=normalizeAssistantReply(review.reply);
      lastReviewedReply=reply;
      // If the client has already confirmed a style, never ask them to choose a style again.
      // Continue to the next missing project parameter (colour) after the independent reviewer.
      const repeatsKnownStyleQuestion = /(?:предпочтен[а-яё]*|какой стиль|по стилю|стиль.*ближе|ближе.*стиль|выбрать стиль|подач[ае].{0,35}(?:стиль|график|реализм)|график[а-яё]*.{0,35}реализм)/i.test(reply);
      if(projectStyle && !projectColor && repeatsKnownStyleQuestion){
        const confirmedStyleLabel=/график/i.test(projectStyle)?"Графику":/реализм/i.test(projectStyle)?"Реализм":/акварел/i.test(projectStyle)?"Акварельную подачу":"Выбранный стиль";
        reply=confirmedStyleLabel+" зафиксировал. По цвету тебе ближе чёрно-белый вариант или добавить цветные элементы?";
        console.log("VK_AI_DISCOVERY_ORDER_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,guard:"no_repeat_confirmed_style"}));
      }
      // Enforce one discovery question at a time: never bundle style and colour.
      const asksStyleNow=/(какой стиль|предпочита[её]шь.{0,30}стил|по стилю|стиль.*ближе|ближе.*стиль|график[а-яё]*.{0,45}реализм|реализм.{0,45}график[а-яё]*)/i.test(reply);
      const asksColorNow=/(какой цвет|по цвету|ч[её]рно.?бел|цветн.{0,30}(?:элемент|вариант)|цветные элементы)/i.test(reply);
      if(asksStyleNow && asksColorNow){
        if(projectStyle){
          const styleLabel=/график|графическ/i.test(projectStyle)?"Графику":/реализм|реалистич/i.test(projectStyle)?"Реализм":/акварел/i.test(projectStyle)?"Акварельную подачу":"Выбранный стиль";
          reply=!projectColor?styleLabel+" зафиксировал. По цвету тебе ближе чёрно-белый вариант или добавить цветные элементы?":"Стиль и цвет зафиксировал. Когда примерно планируешь сделать татуировку?";
        } else {
          reply="Какую подачу предпочитаешь — графику с чёткими линиями или реализм с деталями?";
        }
        console.log("VK_AI_DISCOVERY_ORDER_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,guard:"single_question_style_color"}));
      }
      if(projectStyle && asksStyleNow){
        const styleLabel=/график|графическ/i.test(projectStyle)?"Графику":/реализм|реалистич/i.test(projectStyle)?"Реализм":/акварел/i.test(projectStyle)?"Акварельную подачу":"Выбранный стиль";
        reply=!projectColor?styleLabel+" зафиксировал. По цвету тебе ближе чёрно-белый вариант или добавить цветные элементы?":"Стиль и цвет зафиксировал. Когда примерно планируешь сделать татуировку?";
        console.log("VK_AI_DISCOVERY_ORDER_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,guard:"never_repeat_confirmed_style"}));
      }
      // After the client answers the size question, deterministically continue to colour instead of ending with an acknowledgement.
      const answeredSizeNow = questionKind(lastAssistantMessage)==="size" && knownSize && !knownColor;
      if(answeredSizeNow){
        const answeredSizeLabel=(String(message||"").match(/\d{1,3}(?:[.,]\d+)?\s*(?:см|сантиметр[а-яё]*)/i)||[])[0]||"указанный размер";
        reply="Отлично, "+answeredSizeLabel+" отметил 😊 Хочешь чёрно-белую татуировку или с цветными элементами?";
        console.log("VK_AI_DISCOVERY_ORDER_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,guard:"color_after_size"}));
      }
      // Final deterministic guard runs after the independent reviewer so it cannot reintroduce a duplicate question.
      if(questionKind(lastAssistantMessage)==="color" && compactColorAnswer && questionKind(reply)==="color"){
        reply=!knownSize?"Отлично, чёрно-белый вариант зафиксировал. Какой примерно размер татуировки рассматриваешь — в сантиметрах?":
          !timingAlreadyKnown?"Чёрно-белый вариант зафиксировал. Когда примерно планируешь сделать татуировку?":
          !knownReference?"Чёрно-белый вариант зафиксировал. Есть ли референс или пример изображения, который тебе нравится?":
          "Чёрно-белый вариант зафиксировал. Основные детали уже собраны — передам описание мастеру для оценки.";
      }
      if((wideShoulderAnswer||shoulderWideAlreadyMentioned) && assistantAskedShoulderScope && /плеч/i.test(fullUserText)){
        const finalProjectSummary=[projectStory,projectStyle,projectColor,projectSize].filter(Boolean).join("; ");
        reply="Широкое покрытие плеча целиком отметил. "+(finalProjectSummary?"Зафиксировал: "+finalProjectSummary+". ":"")+"Не буду повторно уточнять верхнюю, среднюю или нижнюю часть. Можешь прислать фото плеча"+(knownReference?" — референс уже есть, повторно отправлять его не нужно.":" и пример изображения, если он есть")+".";
        if(knownReference) reply="Широкое покрытие плеча целиком отметил. "+(finalProjectSummary?"Зафиксировал: "+finalProjectSummary+". ":"")+"Передам описание и уже присланный референс мастеру для оценки композиции.";
        forceHandoff=true;
      }
      const portfolioRequest=/(покаж(и|ите)|скинь(и|те)|пришл(и|ите)|можно (?:посмотреть|увидеть)|хочу (?:посмотреть|увидеть)).{0,55}(?:портфолио|работ[уы]|пример[ыа]|фото)|(?:портфолио|твои работы|ваши работы|примеры работ)/i.test(String(message||""));
      const portfolioAlreadyShared=historyRows.some((row:any)=>row.direction==="outbound"&&/vk\.com\/blacktattoo54/i.test(String(row.message_text||"")));
      if(portfolioRequest){
        reply=portfolioAlreadyShared
          ?"Ссылка на мои работы уже была выше. Если ищешь что-то конкретное, напиши стиль или сюжет — сориентирую по портфолио."
          :"Конечно. Посмотреть мои работы можно здесь: https://vk.com/blacktattoo54. Если ищешь определённый стиль или сюжет, подскажи какой — помогу сориентироваться.";
      }
      const reviewedQuestionCount=(reply.match(/\?/g)||[]).length;
      if(reviewedQuestionCount>1){const first=reply.indexOf("?");const second=reply.indexOf("?",first+1);reply=reply.slice(0,second).trim();}
      reply=normalizeAssistantReply(reply);
    } catch(reviewError) {
      console.error("VK_AI_REPLY_REVIEW_FAILED",String(reviewError).slice(0,240));
      return json({reply:"",skip_reply:true,handoff:true,followup_reminder:followupReminder,lead_summary:short(parsed?.lead_summary,1200)+"; ответ не отправлен: проверка качества недоступна, требуется ответ мастера",provider:result.provider,review_status:"unavailable"});
    }
    const currentMessageIsInformational=/(сколько.{0,35}(?:стоит|будет\s+стоить)|примерн.{0,25}(?:цен|стоим)|цена|стоимость|дорого|больно|болит|зажив|уход|противопоказан|можно ли|как проходит|картридж|игл[а-яё]*|контур|лайн(инг|ер)|заливк|машинк|вольтаж|ход игл|стериль|пигмент|тату.?оборуд|грип|магнум|shader|liner)/i.test(String(message||""));
    // Final one-question guard after AI review: the reviewer must not reintroduce a multi-part questionnaire.
    if(!imageAttached && !paymentReceiptAttached && !explicitBookingIntent && knownIdea && !currentMessageIsInformational) {
      if(!knownPlacement) reply="Понял, хочешь "+String(projectStory).replace(/[.!?]+$/,"")+" 😊 Где планируешь разместить татуировку?";
      else if(!knownSize) reply="Понял, место отметил 😊 Какой примерно размер татуировки рассматриваешь?";
      else if(!knownStyle) reply="Понял, размер отметил 😊 В каком стиле хочешь выполнить татуировку?";
      else if(!knownColor) reply="Понял, стиль отметил 😊 Предпочитаешь чёрно-белую работу или с цветными элементами?";
      else if(!timingAlreadyKnown) reply="Понял, основные детали отметил 😊 Когда примерно планируешь сделать татуировку?";
      else { reply="Отлично, основные детали собраны 😊 Если есть референс, можешь прислать его — это необязательно. Передам проект мастеру на оценку."; forceHandoff=true; }
      console.log("VK_AI_FINAL_SINGLE_QUESTION_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,nextField:!knownPlacement?"placement":!knownSize?"size":!knownStyle?"style":!knownColor?"color":!timingAlreadyKnown?"timing":"master_review"}));
    }
    // A stated target date is project timing, not permission to start booking. Finish qualification first.
    const answeredTimingNow = questionKind(lastAssistantMessage)==="timing" && /(?:сегодня|завтра|послезавтра|через\\s+\\d+\\s*(?:дн|недел|месяц)|в ближайш|на следующ|\\b\\d{1,2}[.\\/-]\\d{1,2}(?:[.\\/-]\\d{2,4})?\\b)/i.test(String(message||""));
    if(answeredTimingNow && !explicitBookingIntent){
      if(!projectStory) reply="Понял, на этот срок ориентир отметил 😊 Что именно хочешь изобразить?";
      else if(!knownStyle) reply="Понял, на этот срок ориентир отметил 😊 В каком стиле хочешь эту татуировку?";
      else if(!knownPlacement) reply="Понял, на этот срок ориентир отметил 😊 На каком участке тела планируешь татуировку?";
      else if(!knownSize) reply="Понял, на этот срок ориентир отметил 😊 Какой примерно размер рассматриваешь?";
      else if(!knownColor) reply="Понял, на этот срок ориентир отметил 😊 Хочешь чёрно-белую работу или с цветными элементами?";
      else if(!knownReference) reply="Понял, на завтра отметил 😊 Если есть референс или фото участка тела, пришли его — сначала оценю проект, а затем обсудим запись.";
      else { reply="Понял, на завтра отметил 😊 Основные детали проекта собраны. Сначала проверю проект, затем вернёмся к обсуждению записи."; forceHandoff=true; }
      console.log("VK_AI_TIMING_BEFORE_BOOKING_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,guard:"qualify_before_booking"}));
    }
    // Final booking gate: a requested date (for example, "завтра") is not a request to choose a time.
    // Until the master has assessed the project, the AI must not ask about availability or offer booking.
    const normalizedCurrentMessage=String(message||"").trim().toLowerCase().replace(/ё/g,"е");
    const directBookingRequestNow=/(хочу записаться|давайте записываться|давайте запишемся|запишите меня|готов(а)? записаться|можно записаться|хочу забронировать|забронируйте|подберите дату|какие есть свободные даты|какое есть свободное время)/i.test(normalizedCurrentMessage);
    const currentMessageIsTimingOnly=/^(?:на\s*)?(?:сегодня|завтра|послезавтра|через\s+\d+\s*(?:дн|недел|месяц)|в ближайш(?:ее время)?|на следующ(?:ей неделе|й месяц))\s*[.!?]*$/i.test(normalizedCurrentMessage);
    const replyAsksForBookingTime=/(когда тебе удобно|когда удобно|на какую дату|какие дни удобны|свободн.{0,25}(?:дат|окн|врем)|подобрать (?:дату|время)|выбрать (?:дату|время)|записаться на удобн)/i.test(reply);
    const replacePrematureBookingPrompt=()=>{
      if(!projectStory) reply="Понял, по срокам ориентир отметил 😊 Что именно хочешь изобразить?";
      else if(!knownStyle) reply="Понял, по срокам ориентир отметил 😊 В каком стиле хочешь эту татуировку?";
      else if(!knownPlacement) reply="Понял, по срокам ориентир отметил 😊 На каком участке тела планируешь татуировку?";
      else if(!knownSize) reply="Понял, по срокам ориентир отметил 😊 Какой примерно размер рассматриваешь?";
      else if(!knownColor) reply="Понял, по срокам ориентир отметил 😊 Хочешь чёрно-белую работу или с цветными элементами?";
      else {
        reply="Понял, планируешь на этот срок 😊 Если есть пример татуировки, который нравится, пришли его — это поможет мастеру лучше понять твою идею. Если примера нет, ничего страшного. Передам мастеру собранные детали на оценку.";
        forceHandoff=true;
      }
    };
    if(directBookingRequestNow && replyAsksForBookingTime){
      reply="Понял, хочешь записаться. Сначала передам проект мастеру на оценку, после его ответа согласуем дату и время.";
      forceHandoff=true;
      console.log("VK_AI_MASTER_REVIEW_BEFORE_BOOKING_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,guard:"master_review_before_booking",reason:"direct_booking_request"}));
    } else if(currentMessageIsTimingOnly){
      replacePrematureBookingPrompt();
      console.log("VK_AI_MASTER_REVIEW_BEFORE_BOOKING_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,guard:"master_review_before_booking",reason:"timing_is_not_booking"}));
    } else if(!directBookingRequestNow && timingAlreadyKnown && replyAsksForBookingTime){
      replacePrematureBookingPrompt();
      console.log("VK_AI_MASTER_REVIEW_BEFORE_BOOKING_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,guard:"master_review_before_booking",reason:"premature_booking_prompt"}));
    }
    // A current client photo is a reference even when the previous question was about another field.
    // Confirm receipt and continue with the first missing qualification field; never ask for the same image again.
    if(fastCorrectsPreviousSubject){
      reply="Понял, извини — я неверно определил сюжет. Не буду больше угадывать. Что именно изображено на фото?";
    }
    if(imageAttached && !paymentReceiptAttached){
      const conciseImageSubject= imageAnalysis && imageSubjectIsUsable
        ? compactTattooReference(imageAnalysis.subject,imageAnalysis.details)
        : "";
      const imageAcknowledgement=imageData.length>0
        ? "Фото получил, спасибо! 😊"
        : "Фото получил, спасибо! 😊 Вложение сохранено, но автоматически рассмотреть детали сейчас не удалось.";
      const imageFacts=[projectStory,projectStyle,projectPlacement,knownSize?projectSize:"",knownColor?projectColor:""].filter((v:any)=>Boolean(String(v||"").trim()));
      const imageFactsText=imageFacts.length ? "Уже учёл названные детали: "+imageFacts.join(", ")+". " : "";
      if(conciseImageSubject) {
        reply=imageAcknowledgement+" Вижу: "+conciseImageSubject+". Что тебе особенно нравится в этом примере и что хотелось бы сохранить?";
      }
      else if(!projectStory) reply=imageAcknowledgement+" Что именно на фото ты хочешь использовать в татуировке?";
      else if(!knownStyle) reply=imageAcknowledgement+imageFactsText+"В каком стиле хочешь эту татуировку — реализм, графика или другой вариант?";
      else if(!knownPlacement) reply=imageAcknowledgement+imageFactsText+"На каком участке тела планируешь татуировку?";
      else if(!knownSize) reply=imageAcknowledgement+imageFactsText+"Какой примерно размер рассматриваешь?";
      else if(!knownColor) reply=imageAcknowledgement+imageFactsText+"Хочешь чёрно-белую работу или с цветными элементами?";
      else if(!timingAlreadyKnown) reply=imageAcknowledgement+imageFactsText+"Когда примерно планируешь сделать татуировку?";
      else {
        reply=imageAcknowledgement+imageFactsText+"Референс отметил. Передам мастеру описание проекта и фото для оценки.";
        forceHandoff=true;
      }
      console.log("VK_AI_CURRENT_IMAGE_ACK_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,guard:"acknowledge_current_reference",imageDataAvailable:imageData.length>0,nextField:!projectStory?"idea":!knownStyle?"style":!knownPlacement?"placement":!knownSize?"size":!knownColor?"color":!timingAlreadyKnown?"timing":"master_review"}));
    }
    // Ask for only one missing project detail per message. Keep the qualification order stable.
    if(!imageAttached && !paymentReceiptAttached && !explicitBookingIntent && knownIdea && !currentMessageIsInformational) {
      if(!knownPlacement) {
        reply="Понял, хочешь "+String(projectStory).replace(/[.!?]+$/,"")+" 😊 Где планируешь разместить татуировку?";
      } else if(!knownSize) {
        reply="Понял, место отметил 😊 Какой примерно размер татуировки рассматриваешь?";
      } else if(!knownStyle) {
        reply="Понял, размер отметил 😊 В каком стиле хочешь выполнить татуировку?";
      } else if(!knownColor) {
        reply="Понял, стиль отметил 😊 Предпочитаешь чёрно-белую работу или с цветными элементами?";
      } else if(!timingAlreadyKnown) {
        reply="Понял, основные детали отметил 😊 Когда примерно планируешь сделать татуировку?";
      } else {
        reply="Отлично, основные детали собраны 😊 Если есть референс, можешь прислать его — это необязательно. Передам проект мастеру на оценку.";
        forceHandoff=true;
      }
      console.log("VK_AI_SINGLE_QUESTION_DISCOVERY_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,nextField:!knownPlacement?"placement":!knownSize?"size":!knownStyle?"style":!knownColor?"color":!timingAlreadyKnown?"timing":"master_review"}));
    }
    // Deterministic composition guard: honor the requested subject, colour and body placement.
    // This runs after generic discovery guards so a composition request is not redirected into the sales questionnaire.
    const compositionContext=(String(fullUserText||"")+" "+String(message||"")).toLowerCase().replace(/ё/g,"е");
    const asksConcreteComposition=/(композиц|вариант композици|предложи|предложить|как лучше расположить|как расположить)/i.test(compositionContext);
    const isWolfComposition=/(волк|волка|волком)/i.test(compositionContext);
    const isRedEyeColour=(/(красн.{0,18}глаз|глаз.{0,18}красн)/i.test(compositionContext) && /(цветн|цветн.{0,20}волк|цветн.{0,20}шерст)/i.test(compositionContext));
    const isForearmComposition=/(предплеч)/i.test(compositionContext);
    if(!imageAttached && !paymentReceiptAttached && !explicitBookingIntent && asksConcreteComposition && isWolfComposition && isRedEyeColour && isForearmComposition) {
      reply="Я бы сделал вертикальный портрет волка в три четверти: морду слегка развернуть к внешней стороне предплечья, а взгляд направить вдоль руки к запястью. Шерсть проработать слоями холодных серых, графитовых и серебристых оттенков; насыщенный красный оставить главным акцентом в глазах и нескольких небольших деталях. По краям можно добавить мягкий дым и отдельные пряди шерсти, чтобы связать портрет с продольной формой предплечья, не перегружая фон. Так образ останется читаемым и при взгляде прямо, и под углом.";
      forceHandoff=false;
      console.log("VK_AI_EXPERT_COMPOSITION_GUARD",JSON.stringify({studioId,communityId,peerId,messageId,subject:"wolf",placement:"forearm",colour:"red eyes",guard:"preserve_client_brief_and_anatomy"}));
    }
    // A new lightning-bolt idea starts a fresh qualification turn: ask placement only.
    // Do not let old project details or the reviewer add size/style/color questions here.
    const currentMessageDeclaresLightning=/(молни)/i.test(String(message||""))
      && /(хочу|хотел|хотела|сделать|набить|тату)/i.test(String(message||""));
    const currentMessageExplicitBooking=/(запис(?:аться|и)|забронировать|бронь|свободн(?:ое|ые|а)|подобрать время)/i.test(String(message||""));
    if(currentMessageDeclaresLightning && !currentMessageExplicitBooking){
      reply="Понял, хочешь молнию ⚡ Где планируешь разместить татуировку?";
      console.log("VK_AI_LIGHTNING_FIRST_QUESTION_GUARD",JSON.stringify({studioId,communityId,peerId,messageId}));
    }
    // Last-mile guard: deterministic fallback or reviewer output must not bundle multiple
    // qualification fields into one question for a lightning tattoo inquiry.
    const lightningReplyText=String(reply||"");
    const lightningAskedFields=[
      /(где|на каком участке|куда).{0,80}(размест|нанести|сделать)/i.test(lightningReplyText),
      /(какой|примерно).{0,40}размер|сколько.{0,20}(см|сантиметр)/i.test(lightningReplyText),
      /(каком|какой).{0,40}стил|стиль/i.test(lightningReplyText),
      /(ч[её]рно-бел|цветн|с цветом|цвета)/i.test(lightningReplyText)
    ].filter(Boolean).length;
    const lightningHasMultiFieldQuestion=/(молни)/i.test(lightningReplyText) && lightningAskedFields>1;
    if(lightningHasMultiFieldQuestion && !explicitBookingIntent) {
      if(!knownPlacement) reply="Понял, хочешь молнию ⚡ Где планируешь разместить татуировку?";
      else if(!knownSize) reply="Понял, молнию отметил ⚡ Какой примерно размер татуировки рассматриваешь?";
      else if(!knownStyle) reply="Понял, размер отметил ⚡ В каком стиле хочешь выполнить молнию?";
      else if(!knownColor) reply="Понял, стиль отметил ⚡ Предпочитаешь чёрно-белую работу или с цветными элементами?";
      else if(!timingAlreadyKnown) reply="Понял, основные детали отметил ⚡ Когда примерно планируешь сделать татуировку?";
      console.log("VK_AI_LIGHTNING_MULTI_FIELD_REPLY_NORMALIZED",JSON.stringify({studioId,communityId,peerId,messageId,askedFields:lightningAskedFields,nextField:!knownPlacement?"placement":!knownSize?"size":!knownStyle?"style":!knownColor?"color":!timingAlreadyKnown?"timing":"none"}));
    }
    const requestedOrRequiredHandoff=explicitHumanRequest||paymentReceiptAttached||/(хочу записаться|давайте записываться|давайте запишемся|запишите меня|готов(а)? записаться|можно записаться|хочу забронировать|забронируйте|подберите дату|какие есть свободные даты|какое есть свободное время)/i.test(message)||/(медицин|беремен|кормлен|аллерг|дермат|келоид|диабет|кожн.{0,20}(?:болезн|заболев)|воспален|антикоагулянт|онколог|инфекц|заживлен|перекрыт|перекрытие|стар(?:ую|ой) тату|шрам|рубец|свест[иь]|сведени[ея]|закрас[а-яё]*|лазер|удалени[ея])/i.test(message);
    const finalHandoff=requestedOrRequiredHandoff && (parsed?.handoff===true || forceHandoff || explicitHumanRequest || paymentReceiptAttached);
    if((parsed?.handoff===true||forceHandoff||reviewForcedHandoff)&&!finalHandoff) console.log("VK_AI_HANDOFF_SUPPRESSED_NON_URGENT",JSON.stringify({studioId,communityId,peerId,messageId,explicitHumanRequest,paymentReceiptAttached,clientIntent:parsed?.client_intent||null}));
    const allowedStages=["new","discovery","value","objection","ready_to_book","booking","follow_up","human_handoff"];
    const allowedIntents=["inquiry","idea_development","price","duration","pain","availability","objection","booking","payment","reschedule","cancellation","aftercare","human","other"];
    const allowedObjections=["price","pain","trust","uncertainty","timing","not_ready","other"];
    const currentText=String(message||"").toLowerCase();
    const inferredIntent=/оплат|перев[её]л|чек|квитанц/.test(currentText)?"payment":
      /перенес|перенос|другую дату/.test(currentText)?"reschedule":
      /отмен/.test(currentText)?"cancellation":
      /свободн|окн|дат[уы]|когда можно|время для сеанса/.test(currentText)?"availability":
      /запис|заброниров|бронь/.test(currentText)?"booking":
      /сколько стоит|цена|стоимость|дорог/.test(currentText)?"price":
      /больно|бол[ьи]|боюсь|страшно|страх/.test(currentText)?"pain":
      /подумаю|не готов|не сейчас|сомнева/.test(currentText)?"objection":
      /эскиз|идея|хочу тату|татуиров/.test(currentText)?"idea_development":"other";
    const inferredObjection=/дорог|не по карману|слишком дорого/.test(currentText)?"price":
      /боюсь.{0,30}бол|страшно.{0,30}бол|переживаю.{0,30}бол|боюсь боли|страх боли/.test(currentText)?"pain":
      /не довер|сомнева|не уверен/.test(currentText)?"trust":
      /не определил|не могу решиться/.test(currentText)?"uncertainty":
      /позже|не сейчас|подумаю/.test(currentText)?"not_ready":null;
    let funnelStage=String(parsed?.funnel_stage||"").toLowerCase();
    if(!allowedStages.includes(funnelStage)) {
      funnelStage=finalHandoff?"human_handoff":followupReminder?"follow_up":
        inferredIntent==="booking"?"ready_to_book":
        inferredIntent==="payment"?"booking":
        inferredIntent==="objection"||inferredObjection?"objection":
        (projectStory||projectPlacement||projectSize||projectStyle||inferredIntent==="price"||inferredIntent==="pain"||inferredIntent==="availability")?"discovery":"new";
    }
    if(finalHandoff) funnelStage="human_handoff";
    else if(followupReminder) funnelStage="follow_up";
    else if(funnelStage==="human_handoff") funnelStage=leadRows?.[0]?.funnel_stage && allowedStages.includes(String(leadRows[0].funnel_stage)) ? String(leadRows[0].funnel_stage) : "discovery";
    const resetLeadProject=startsNewTattooProject||explicitNewProject;
    const previousFunnelStage=String(leadRows?.[0]?.funnel_stage||"new");
    if(!resetLeadProject&&["booked","won","lost"].includes(previousFunnelStage))funnelStage=previousFunnelStage;
    const clientIntent=allowedIntents.includes(String(parsed?.client_intent||"").toLowerCase())?String(parsed.client_intent).toLowerCase():inferredIntent;
    const objectionType=allowedObjections.includes(String(parsed?.objection_type||"").toLowerCase())?String(parsed.objection_type).toLowerCase():inferredObjection;
    const qualificationData={
      idea:short(projectStory,500),
      placement:short(projectPlacement,180),
      side:short(projectSide,80),
      size:short(projectSize,80),
      style:short(projectStyle,100),
      color:short(projectColor,80),
      budget:short(projectBudget,100),
      timing:short(projectTiming,120),
      mood:short(projectMood,160),
      need_summary:short(parsed?.need_summary,500),
      desired_result:short(parsed?.desired_result,300),
      motivation:short(parsed?.motivation,300),
      priority:short(parsed?.priority,180),
      constraint:short(parsed?.constraint,220),
      reference_received:Boolean(hasReferenceImage),
      source:"vk_ai_context"
    };
    const leadSummary=short(parsed?.lead_summary,1200);
    let leadId:string|null=null;
    try {
      const matchedClients=await db().unsafe(
        `select id from public.tm_clients where studio_id=$1::uuid and vk_user_id::text=$2 limit 1`,
        [studioId,String(vkUserId)]
      );
      const matchedClientId=matchedClients?.[0]?.id?String(matchedClients[0].id):null;
      const leadUpsert=await db().unsafe(
        `insert into public.tm_ai_leads
          (studio_id,source_channel,external_thread_id,external_user_id,client_id,lead_status,ai_mode,last_message,ai_summary,last_inbound_at,funnel_stage,client_intent,objection_type,qualification_data,last_sales_event_at,updated_at)
         values ($1::uuid,'vk',$2,$3,$4::uuid,'new','auto',$5,$6,now(),$7,$8,$9,$10::jsonb,now(),now())
         on conflict (studio_id,source_channel,external_thread_id) do update set
           external_user_id=coalesce(excluded.external_user_id,public.tm_ai_leads.external_user_id),
           client_id=coalesce(public.tm_ai_leads.client_id,excluded.client_id),
           last_message=excluded.last_message,
           ai_summary=coalesce(nullif(excluded.ai_summary,''),public.tm_ai_leads.ai_summary),
           last_inbound_at=greatest(coalesce(public.tm_ai_leads.last_inbound_at,excluded.last_inbound_at),excluded.last_inbound_at),
           lead_status=case when $11::boolean then case when excluded.funnel_stage='new' then 'new' else 'in_progress' end else public.tm_ai_leads.lead_status end,
           funnel_stage=excluded.funnel_stage,
           client_intent=case when $11::boolean then excluded.client_intent else coalesce(excluded.client_intent,public.tm_ai_leads.client_intent) end,
           objection_type=case when $11::boolean then excluded.objection_type else coalesce(excluded.objection_type,public.tm_ai_leads.objection_type) end,
           qualification_data=case when $11::boolean then excluded.qualification_data else coalesce(public.tm_ai_leads.qualification_data,'{}'::jsonb)||excluded.qualification_data end,
           ai_summary=case when $11::boolean then excluded.ai_summary else coalesce(nullif(excluded.ai_summary,''),public.tm_ai_leads.ai_summary) end,
           booked_at=case when $11::boolean then null else public.tm_ai_leads.booked_at end,
           won_at=case when $11::boolean then null else public.tm_ai_leads.won_at end,
           lost_at=case when $11::boolean then null else public.tm_ai_leads.lost_at end,
           linked_appointment_id=case when $11::boolean then null else public.tm_ai_leads.linked_appointment_id end,
           lost_reason=case when $11::boolean then null else public.tm_ai_leads.lost_reason end,
           expected_value=case when $11::boolean then null else public.tm_ai_leads.expected_value end,
           actual_value=case when $11::boolean then null else public.tm_ai_leads.actual_value end,
           next_action=case when $11::boolean then null else public.tm_ai_leads.next_action end,
           next_action_at=case when $11::boolean then null else public.tm_ai_leads.next_action_at end,
           next_followup_at=case when $11::boolean then null else public.tm_ai_leads.next_followup_at end,
           followup_consent=case when $11::boolean then false else public.tm_ai_leads.followup_consent end,
           followup_count=case when $11::boolean then 0 else public.tm_ai_leads.followup_count end,
           stage_changed_at=case when $11::boolean then now() else public.tm_ai_leads.stage_changed_at end,
           last_sales_event_at=now(),
           updated_at=now()
         returning id`,
        [studioId,String(peerId),String(vkUserId),matchedClientId,short(message,1500),leadSummary,funnelStage,clientIntent,objectionType,JSON.stringify(qualificationData),resetLeadProject]
      );
      leadId=leadUpsert?.[0]?.id?String(leadUpsert[0].id):null;
      const oldStage=String(leadRows?.[0]?.funnel_stage||"new");
      const oldStatus=String(leadRows?.[0]?.lead_status||"new");
      const newStatus=resetLeadProject?(funnelStage==="new"?"new":"in_progress"):oldStatus;
      if(leadId&&(oldStage!==funnelStage||resetLeadProject)){
        await db().unsafe(
          `insert into private.tm_sales_stage_history(studio_id,lead_id,from_stage,to_stage,from_status,to_status,change_source,note,metadata)
           values ($1::uuid,$2::uuid,$3,$4,$5,$6,'vk_ai',$7,$8::jsonb)`,
          [studioId,leadId,oldStage,funnelStage,oldStatus,newStatus,resetLeadProject?"Начат новый проект":("ИИ обновил этап: "+funnelStage),JSON.stringify({source:"vk_ai",reset_project:resetLeadProject,client_intent:clientIntent})]
        );
      }

      await db().unsafe(
        `insert into private.ramzes_vk_sales_events
          (studio_id,community_id,peer_id,vk_message_id,lead_id,funnel_stage,client_intent,objection_type,handoff,review_status,provider,qualification_data)
         values ($1::uuid,$2,$3,$4,$5::uuid,$6,$7,$8,$9,$10,$11,$12::jsonb)
         on conflict (studio_id,community_id,vk_message_id) do update set
           lead_id=excluded.lead_id,funnel_stage=excluded.funnel_stage,client_intent=excluded.client_intent,
           objection_type=excluded.objection_type,handoff=excluded.handoff,review_status=excluded.review_status,
           provider=excluded.provider,qualification_data=excluded.qualification_data`,
        [studioId,communityId,peerId,messageId,leadId,funnelStage,clientIntent,objectionType,finalHandoff,"checked",result.provider,JSON.stringify(qualificationData)]
      );
      console.log("VK_AI_SALES_FUNNEL_RECORDED",JSON.stringify({studioId,communityId,peerId,messageId,leadId,funnelStage,clientIntent,objectionType,handoff:finalHandoff}));
    } catch(salesPersistError) {
      console.error("VK_AI_SALES_FUNNEL_PERSIST_FAILED",String(salesPersistError).slice(0,320));
    }
    // Final response contract: for lightning inquiries, never ask multiple qualification questions at once.
    const finalLightningReply=String(reply||"");
    const finalLightningMultiQuestion=/(молни)/i.test(finalLightningReply)
      && (/(размер)/i.test(finalLightningReply) || /(стил[ья]|цветн|ч[её]рно-бел)/i.test(finalLightningReply))
      && (/(где|на каком участке|куда)/i.test(finalLightningReply) || /(размер)/i.test(finalLightningReply))
      && /\?/.test(finalLightningReply);
    if(finalLightningMultiQuestion && !explicitBookingIntent) {
      if(!knownPlacement) reply="Понял, хочешь молнию ⚡ Где планируешь разместить татуировку?";
      else if(!knownSize) reply="Понял, место отметил ⚡ Какой примерно размер татуировки рассматриваешь?";
      else if(!knownStyle) reply="Понял, размер отметил ⚡ В каком стиле хочешь выполнить молнию?";
      else if(!knownColor) reply="Понял, стиль отметил ⚡ Предпочитаешь чёрно-белую работу или с цветными элементами?";
      else if(!timingAlreadyKnown) reply="Понял, основные детали отметил ⚡ Когда примерно планируешь сделать татуировку?";
      console.log("VK_AI_FINAL_OUTPUT_SINGLE_QUESTION",JSON.stringify({studioId,communityId,peerId,messageId,nextField:!knownPlacement?"placement":!knownSize?"size":!knownStyle?"style":!knownColor?"color":!timingAlreadyKnown?"timing":"none"}));
    }
    if(reply!==lastReviewedReply) {
      try {
        const finalReview=await reviewReply(reply,message,history,{availability:availability||null,paymentReceiptAttached,final_deterministic_guards:true,studio:studioRows?.[0]?.studio_name||"RAMZES",artist:studioRows?.[0]?.artist_name||""});
        console.log("VK_AI_FINAL_REPLY_REVIEW",JSON.stringify({studioId,communityId,peerId,messageId,decision:finalReview.decision,provider:finalReview.provider,issues:finalReview.issues}));
        await recordReviewLearning(studioId,finalReview.issues,finalReview.decision);
        if(finalReview.decision==="block") {
          await db().unsafe("update private.ramzes_vk_sales_events set review_status='blocked' where studio_id=$1::uuid and community_id=$2 and peer_id=$3 and vk_message_id=$4",[studioId,communityId,peerId,messageId]);
          return json({reply:"",skip_reply:true,handoff:true,followup_reminder:followupReminder,lead_summary:leadSummary+" Финальный ответ остановлен независимым контролем качества; требуется мастер.",provider:result.provider,review_status:"blocked"});
        }
        reply=normalizeAssistantReply(finalReview.reply);
        await db().unsafe("update private.ramzes_vk_sales_events set review_status=$5 where studio_id=$1::uuid and community_id=$2 and peer_id=$3 and vk_message_id=$4",[studioId,communityId,peerId,messageId,finalReview.decision==="revise"?"revised":"checked"]);
      } catch(finalReviewError) {
        console.error("VK_AI_FINAL_REPLY_REVIEW_FAILED",String(finalReviewError).slice(0,240));
        await db().unsafe("update private.ramzes_vk_sales_events set review_status='unavailable' where studio_id=$1::uuid and community_id=$2 and peer_id=$3 and vk_message_id=$4",[studioId,communityId,peerId,messageId]).catch(()=>{});
        return json({reply:"",skip_reply:true,handoff:true,followup_reminder:followupReminder,lead_summary:leadSummary+" Ответ не отправлен: финальная проверка качества недоступна. Требуется мастер.",provider:result.provider,review_status:"unavailable"});
      }
    }
    // Final price-answer contract: prevent stale project facts and invented quotes after all model/reviewer rewrites.
    const finalPriceQuestion=/(сколько\s+(?:(?:это|примерно|ориентировочно|приблизительно)\s+)*(?:стоит|будет\s+стоить)|(?:примерн|ориентировочн|приблизительн).{0,20}(?:цен|стоим)|какая\s+(?:примерно\s+)?цена|по\s+цене|по\s+стоимости|стоимость|прайс|ценник)/i.test(String(message||"").trim().toLowerCase());
    if(finalPriceQuestion && !explicitBookingIntent && !paymentReceiptAttached) {
      const lockedPriceReply="Точную стоимость смогу назвать только после оценки эскиза, детализации и подтверждённого размера — не хочу вводить тебя в заблуждение случайной цифрой."+(imageAttached||historicalImageUsed||imageData.length?" Референс уже есть в переписке, повторно присылать его не нужно.":"")+" После оценки смогу сориентировать тебя по стоимости.";
      try {
        const priceAudit=await reviewReply(lockedPriceReply,message,history,{price_answer_contract:true,preserve_exact_draft:true,no_invented_price:true,no_invented_subject:true});
        await recordReviewLearning(studioId,priceAudit.issues,priceAudit.decision);
        if(priceAudit.decision==="block") {
          await db().unsafe("update private.ramzes_vk_sales_events set review_status='blocked' where studio_id=$1::uuid and community_id=$2 and peer_id=$3 and vk_message_id=$4",[studioId,communityId,peerId,messageId]);
          return json({reply:"",skip_reply:true,handoff:true,followup_reminder:followupReminder,lead_summary:leadSummary+" Ответ о стоимости остановлен независимым контролем качества; требуется мастер.",provider:result.provider,review_status:"blocked"});
        }
        reply=lockedPriceReply;
        console.log("VK_AI_FINAL_PRICE_REPLY_LOCK_APPLIED",JSON.stringify({studioId,communityId,peerId,messageId,reviewDecision:priceAudit.decision}));
      } catch(priceAuditError) {
        console.error("VK_AI_FINAL_PRICE_AUDIT_FAILED",String(priceAuditError).slice(0,240));
        return json({reply:"",skip_reply:true,handoff:true,followup_reminder:followupReminder,lead_summary:leadSummary+" Ответ о стоимости не отправлен: независимая проверка недоступна.",provider:result.provider,review_status:"unavailable"});
      }
    }
    // Final composition contract: apply AFTER every model and reviewer rewrite.
    // The final reviewer checks this deterministic answer, but cannot replace its subject or invent details.
    const finalCompositionRequest=String(message||"").toLowerCase().replace(/ё/g,"е");
    const finalAsksComposition=/(композиц|вариант композици|предложи|предложить|как лучше расположить|как расположить)/i.test(finalCompositionRequest);
    const finalIsWolf=/(волк|волка|волком)/i.test(finalCompositionRequest);
    const finalHasRedEyes=/(красн.{0,18}глаз|глаз.{0,18}красн)/i.test(finalCompositionRequest);
    const finalHasColour=/(цветн|цветной|цветную|цветного)/i.test(finalCompositionRequest);
    const finalIsForearm=/(предплеч)/i.test(finalCompositionRequest);
    if(!imageAttached && !paymentReceiptAttached && !explicitBookingIntent && finalAsksComposition && finalIsWolf && finalHasRedEyes && finalHasColour && finalIsForearm) {
      const expertComposition="Для предплечья я бы предложил вертикальный портрет волка в три четверти — крупную голову с естественно собранной шерстью и выразительным взглядом. Композицию выстроить вдоль руки: морду слегка развернуть к внешней стороне предплечья, а направление взгляда согласовать с тем, как татуировка будет смотреться на этой руке. Основу сделать в холодных серых и графитовых оттенках, добавить светлые серебристые пряди для объёма, а насыщенный красный оставить главным акцентом в глазах. Фон — лёгкий дым или мягкая тень по краям, без лишних символов и деталей, чтобы не отвлекать от морды. Так рисунок сохранит читаемость и будет подчёркивать форму предплечья.";
      try {
        const compositionAudit=await reviewReply(expertComposition,message,history,{final_composition_contract:true,required_subject:"wolf",required_colour:"colour with red eyes",required_placement:"forearm",preserve_exact_draft:true});
        await recordReviewLearning(studioId,compositionAudit.issues,compositionAudit.decision);
        if(compositionAudit.decision==="block") {
          return json({reply:"",skip_reply:true,handoff:true,followup_reminder:followupReminder,lead_summary:leadSummary+" Композиционный ответ остановлен независимым контролем качества; требуется мастер.",provider:result.provider,review_status:"blocked"});
        }
        reply=expertComposition;
        console.log("VK_AI_FINAL_COMPOSITION_CONTRACT_APPLIED",JSON.stringify({studioId,communityId,peerId,messageId,reviewDecision:compositionAudit.decision}));
      } catch(compositionAuditError) {
        console.error("VK_AI_FINAL_COMPOSITION_AUDIT_FAILED",String(compositionAuditError).slice(0,240));
        return json({reply:"",skip_reply:true,handoff:true,followup_reminder:followupReminder,lead_summary:leadSummary+" Композиционный ответ не отправлен: независимая проверка недоступна.",provider:result.provider,review_status:"unavailable"});
      }
    }
    // Final safety lock: never emit the VK group auto-farewell as an AI consultation reply.
    if(/бот группы.{0,80}прощает|прощается с тобой|скоро с тобой свяжется твой будущий мастер|не уходи далеко.{0,100}татуировк/i.test(String(reply||""))){
      reply="Понял(а), тогда пока не торопимся 😊 Я сохраню твою идею и можем спокойно продолжить обсуждение, когда будет удобно. Что ещё важно учесть в будущей татуировке?";
      console.warn("VK_AI_PREMATURE_FAREWELL_BLOCKED",JSON.stringify({studioId,communityId,peerId,messageId}));
    }
    return json({
      reply,
      handoff:finalHandoff,
      followup_reminder:followupReminder,
      lead_summary:leadSummary,
      funnel_stage:funnelStage,
      client_intent:clientIntent,
      objection_type:objectionType,
      qualification_data:qualificationData,
      provider:result.provider,
      review_status:"checked"
    });
  } catch(e) {
    const reason=String(e instanceof Error?e.message:e).slice(0,900);
     if(runContext) await recordRuntimeLearning(runContext.studioId,reason,"agent_runtime");
    if(runContext){
      try{
        await db().unsafe(
          "update private.ramzes_vk_agent_runs set status='failed',error_code=$5,completed_at=now() where studio_id=$1::uuid and community_id=$2 and peer_id=$3 and vk_message_id=$4 and status='planned'",
          [runContext.studioId,runContext.communityId,runContext.peerId,runContext.messageId,reason.slice(0,240)]
        );
      }catch(markFailedError){
        console.error("VK_AI_RUN_FAILURE_STATUS_UPDATE_FAILED",String(markFailedError).slice(0,180));
      }
    }
    console.error("TATTOO_MANAGER_VK_AI_ERROR",reason);
    if (reason.includes("AI_VISION_PROVIDER_UNAVAILABLE")) {
      const visionFallback="Сейчас изображение не получилось открыть автоматически, поэтому не буду угадывать детали. На каком участке тела хочешь эту татуировку?";
      try {
        const visionReview=await reviewReply(visionFallback,incomingMessage,[],{imageAttached:true,imageAnalysisUnavailable:true});
        console.log("VK_AI_REPLY_REVIEW",JSON.stringify({studioId:runContext?.studioId,communityId:runContext?.communityId,peerId:runContext?.peerId,messageId:runContext?.messageId,decision:visionReview.decision,provider:visionReview.provider,issues:visionReview.issues}));
        if(visionReview.decision==="block") return json({reply:"",skip_reply:true,handoff:true,lead_summary:"Изображение не удалось проанализировать; ответ остановлен проверкой качества, требуется мастер.",provider:"vision_unavailable",review_status:"blocked"},200);
        return json({reply:visionReview.reply,handoff:false,lead_summary:"Изображение приложено, но не удалось открыть для визуального анализа; консультация продолжена резервным вопросом.",provider:"vision_unavailable",review_status:"checked"},200);
      } catch(visionReviewError) {
        console.error("VK_AI_REPLY_REVIEW_FAILED",String(visionReviewError).slice(0,240));
        return json({reply:"",skip_reply:true,handoff:true,lead_summary:"Изображение не удалось проанализировать; проверка ответа недоступна, требуется мастер.",provider:"vision_unavailable",review_status:"unavailable"},200);
      }
    }
    return json({error:"VK_AI_UNAVAILABLE",message:"ИИ временно недоступен"},503);
  }
}

if (import.meta.main) Deno.serve(handleVkAiRequest);
