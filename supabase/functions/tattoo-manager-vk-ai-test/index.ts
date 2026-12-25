import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";
const reply=(x:any,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
let sql:any;
function db(){if(!sql){const url=Deno.env.get("DATABASE_URL");if(!url)throw new Error("DATABASE_URL_MISSING");sql=postgres(url,{ssl:"require",max:4});}return sql;}
function sub(req:Request){const t=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");const p=t.split(".")[1];if(!p)throw Error("JWT_REQUIRED");const x=JSON.parse(atob(p.replace(/-/g,"+").replace(/_/g,"/")));return String(x.sub||"");}
function cut(x:any,n=2000){return String(x||"").slice(0,n);}
async function call(messages:any[]){
 const cfg: [string,string|undefined,string,string][]=[["openai",Deno.env.get("OPENAI_API_KEY"),"https://api.openai.com/v1/chat/completions","gpt-4.1-mini"],["groq",Deno.env.get("GROQ_API_KEY"),"https://api.groq.com/openai/v1/chat/completions","openai/gpt-oss-20b"]];
 for(const p of cfg){if(!p[1])continue;try{const r=await fetch(p[2],{method:"POST",headers:{"Authorization":"Bearer "+p[1],"Content-Type":"application/json"},body:JSON.stringify({model:p[3],messages,temperature:0.1,max_tokens:700,response_format:{type:"json_object"}})});if(!r.ok)continue;const j=await r.json();const c=j.choices[0].message.content;if(c)return {content:c,provider:p[0]};}catch{}}
 const token=Deno.env.get("CLOUDFLARE_API_TOKEN");const account=Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
 if(token&&account){const r=await fetch("https://api.cloudflare.com/client/v4/accounts/"+account+"/ai/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({model:"@cf/meta/llama-3.3-70b-instruct-fp8-fast",messages,temperature:0.1,max_tokens:700,response_format:{type:"json_object"}})});if(r.ok){const j=await r.json();return {content:j.choices[0].message.content,provider:"cloudflare"};}}
 throw Error("AI_PROVIDERS_UNAVAILABLE");
}
function parsed(s:string){return JSON.parse(s.trim());}
const rules="Ты — администратор RAMZES TATTOO. Пиши кратко и естественно. Понимай смысл по контексту, а не только ключевые слова. Сохраняй сюжет, стиль, цвет, размер, зону, сторону и референс. Исправление меняет только один факт; отвергнутую идею не возвращай. Цветные элементы — цветовое предпочтение, не сюжет. Фото без подписи — полученный референс. Вопрос о длительности не путай с ценой. Не выдумывай цену, скидки, даты, свободные слоты, оплату или подтверждение записи. Без календаря не называй даты. Намерение заплатить не равно оплате. Медицинские вопросы передавай врачу/мастеру без диагноза. Не дави на сомневающегося. Не повторяй известные вопросы. Один вопрос максимум. Верни JSON {reply:string}.";
async function one(t:any,studio:any,examples:any[],run:string){
 try{
  const ex=examples.map((x:any)=>"[ЭТАЛОН] "+cut(x.situation,350)+" => "+cut(x.ideal_response,250)).join("\n");
  const ctx=JSON.stringify({studio:studio.studio_name,master:studio.artist_name,scenario:t.situation});
  const d=await call([{role:"system",content:rules+"\n"+ex},{role:"user",content:"Сформируй ответ менеджера на последнее обращение в сценарии. Не упоминай тест. "+ctx}]);
  const dr=cut(parsed(d.content).reply,1600).trim();if(!dr)throw Error("EMPTY_DRAFT");
  const v=await call([{role:"system",content:"Ты независимый контролёр. Сверь ответ с ожидаемым поведением и ограничениями. PASS только если смысл верный и нет выдуманных фактов. Допустимо безопасное уточнение/передача мастеру. Верни JSON {decision:pass|fail,issues:[...],corrected_reply:string}."},{role:"user",content:JSON.stringify({scenario:t.situation,expected:t.ideal_response,notes:t.notes,draft:dr})}]);
  const j=parsed(v.content);const ok=String(j.decision).toLowerCase()==="pass";const issues=Array.isArray(j.issues)?j.issues.slice(0,5):[];
  await db().unsafe("insert into private.ramzes_vk_ai_test_results(run_id,category,draft_reply,final_reply,review_decision,review_issues,passed,provider,review_provider) values($1::uuid,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)",[run,t.category,dr,ok?dr:cut(j.corrected_reply,1600),ok?"pass":"fail",JSON.stringify(issues),ok,d.provider,v.provider]);
  return {category:t.category,passed:ok,reply:ok?dr:cut(j.corrected_reply,1600),issues};
 }catch(e){const msg=cut(e,200);await db().unsafe("insert into private.ramzes_vk_ai_test_results(run_id,category,passed,error_code) values($1::uuid,$2,false,$3)",[run,t.category,msg]);return {category:t.category,passed:false,error:msg};}
}
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return reply({error:"METHOD_NOT_ALLOWED"},405);
 try{
  const user=sub(req);const body=await req.json();const studio=String(body.studio_id||"");
  if(studio!=="1c0a88f4-cae4-4bb7-9e3a-cefada2b8e46")return reply({error:"STUDIO_NOT_ALLOWED"},403);
  const s=await db().unsafe("select id,owner_user_id,studio_name,artist_name from public.tm_studios where id=$1::uuid",[studio]);
  if(!s.length||String(s[0].owner_user_id)!==user)return reply({error:"FORBIDDEN"},403);
  const tests=await db().unsafe("select category,situation,ideal_response,notes from private.ramzes_vk_training_examples where studio_id=$1::uuid and active=false and quality='negative' and category like 'test_%' order by category",[studio]);
  if(tests.length<20)return reply({error:"EXPECTED_AT_LEAST_20_TESTS",found:tests.length},409);
  const ex=await db().unsafe("select category,situation,ideal_response from private.ramzes_vk_training_examples where studio_id=$1::uuid and active=true and quality='approved' order by created_at desc limit 8",[studio]);
  const run=crypto.randomUUID();await db().unsafe("insert into private.ramzes_vk_ai_test_runs(id,studio_id,requested_by,total,status) values($1::uuid,$2::uuid,$3::uuid,20,'running')",[run,studio,user]);
  const out:any[]=[];let next=0;
  await Promise.all(Array.from({length:3},async()=>{while(true){const i=next++;if(i>=tests.length)break;out[i]=await one(tests[i],s[0],ex,run);}}));
  const pass=out.filter(x=>x.passed).length;const errors=out.filter(x=>x.error).length;const fail=tests.length-pass-errors;
  await db().unsafe("update private.ramzes_vk_ai_test_runs set passed=$1,failed=$2,errors=$3,status='completed',completed_at=now() where id=$4::uuid",[pass,fail,errors,run]);
  return reply({run_id:run,total:tests.length,passed:pass,failed:fail,errors:errors,status:"completed",results:out});
 }catch(e){return reply({error:cut(e,240)},500);}
});