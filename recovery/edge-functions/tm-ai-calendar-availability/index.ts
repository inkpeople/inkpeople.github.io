import { createClient } from "npm:@supabase/supabase-js@2.117.1";
const corsHeaders = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_RE=/^\d{4}-\d{2}-\d{2}$/;
const TIME_RE=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
function minutes(value:string):number{const [h,m]=value.slice(0,5).split(":").map(Number);return h*60+m;}
function clock(value:number):string{return String(Math.floor(value/60)).padStart(2,"0")+":"+String(value%60).padStart(2,"0");}
function validDate(value:string):boolean{if(!DATE_RE.test(value))return false;const d=new Date(value+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;}
function localDate(timeZone:string):string{const parts=new Intl.DateTimeFormat("en-CA",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const get=(type:string)=>parts.find(p=>p.type===type)?.value??"";return get("year")+"-"+get("month")+"-"+get("day");}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:corsHeaders});
 if(req.method!=="POST")return json({ok:false,error:"METHOD_NOT_ALLOWED"},405);
 let body:Record<string,unknown>;try{body=await req.json();}catch{return json({ok:false,error:"INVALID_JSON"},400);}
 const analysis=(body.analysis&&typeof body.analysis==="object")?body.analysis as Record<string,unknown>:body;
 const entities=(analysis.entities&&typeof analysis.entities==="object")?analysis.entities as Record<string,unknown>:{};
 const studioId=body.studio_id,date=analysis.date_iso,duration=body.duration_minutes;
 const operator=analysis.time_operator??"unspecified";
 const requestedTime=analysis.time??entities.time;
 const endTime=analysis.time_end;
 if(typeof studioId!=="string"||!UUID_RE.test(studioId))return json({ok:false,error:"INVALID_STUDIO_ID"},400);
 if(typeof date!=="string"||!validDate(date))return json({ok:false,error:"INVALID_OR_MISSING_DATE_ISO"},400);
 if(!Number.isInteger(duration)||(duration as number)<15||(duration as number)>720)return json({ok:false,error:"DURATION_MINUTES_REQUIRED",details:"Укажите длительность сеанса в минутах (15–720)."},400);
 if(!["exact","after","before","between","unspecified"].includes(String(operator)))return json({ok:false,error:"INVALID_TIME_OPERATOR"},400);
 if(operator!=="unspecified"&&(typeof requestedTime!=="string"||!TIME_RE.test(requestedTime)))return json({ok:false,error:"INVALID_REQUESTED_TIME"},400);
 if(operator==="between"&&(typeof endTime!=="string"||!TIME_RE.test(endTime)||minutes(endTime)<=minutes(requestedTime as string)))return json({ok:false,error:"INVALID_TIME_RANGE"},400);
 const authorization=req.headers.get("Authorization"),supabaseUrl=Deno.env.get("SUPABASE_URL"),anonKey=Deno.env.get("SUPABASE_ANON_KEY"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!authorization?.startsWith("Bearer ")||!supabaseUrl||!anonKey||!serviceKey)return json({ok:false,error:"AUTH_OR_SERVER_CONFIGURATION_ERROR"},401);
 const userClient=createClient(supabaseUrl,anonKey,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:authData,error:authError}=await userClient.auth.getUser();
 if(authError||!authData.user)return json({ok:false,error:"UNAUTHORIZED"},401);
 const {data:studio,error:studioError}=await userClient.from("tm_studios").select("id,timezone").eq("id",studioId).maybeSingle();
 if(studioError)return json({ok:false,error:"STUDIO_ACCESS_CHECK_FAILED"},500);
 if(!studio)return json({ok:false,error:"STUDIO_NOT_FOUND_OR_FORBIDDEN"},403);
 const timezone=studio.timezone||"Asia/Novosibirsk";
 if(date<localDate(timezone))return json({ok:false,error:"DATE_IN_PAST",date,timezone},400);
 const admin=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const [appointmentsResult,eventsResult]=await Promise.all([
  admin.from("tm_appointments").select("requested_time,duration_minutes,status").eq("studio_id",studioId).eq("requested_date",date).in("status",["pending","confirmed"]),
  admin.from("tm_calendar_events").select("event_time,duration_minutes,event_type").eq("studio_id",studioId).eq("event_date",date)
 ]);
 if(appointmentsResult.error||eventsResult.error)return json({ok:false,error:"CALENDAR_READ_FAILED"},500);
 const conflicts:Array<{start:number;end:number}>=[];
 for(const a of appointmentsResult.data??[]){const start=minutes(a.requested_time);const length=Math.max(15,Number(a.duration_minutes)||60);conflicts.push({start,end:start+length});}
 for(const e of eventsResult.data??[]){const start=e.event_time?minutes(e.event_time):0;const length=e.event_time&&e.duration_minutes?Number(e.duration_minutes):24*60;conflicts.push({start,end:start+length});}
 const workStart=11*60,workEnd=19*60,sessionLength=duration as number,candidates:number[]=[]; // Evening starts at 19:00 and 20:00 are held back until the studio defines the maximum duration for a small tattoo.
 if(operator==="exact")candidates.push(minutes(requestedTime as string));else for(let t=workStart;t+sessionLength<=workEnd;t+=30)candidates.push(t);
 const filtered=candidates.filter(start=>{
  const finish=start+sessionLength;if(start<workStart||finish>workEnd)return false;
  if(operator==="after"&&start<minutes(requestedTime as string))return false;
  if(operator==="before"&&start>minutes(requestedTime as string))return false;
  if(operator==="between"&&(start<minutes(requestedTime as string)||finish>minutes(endTime as string)))return false;
  return !conflicts.some(c=>start<c.end&&finish>c.start);
 });
 const slots=filtered.slice(0,8).map(start=>({start:clock(start),end:clock(start+sessionLength)}));
 return json({ok:true,task:"check_calendar_availability",studio_id:studioId,date,timezone,duration_minutes:sessionLength,time_operator:operator,checked:true,availability_checked:true,available:slots.length>0,available_slots:slots,returned_slots:slots.length,calendar_sources:["tm_appointments","tm_calendar_events"],evening_slots_policy:"temporarily_excluded_pending_small_work_duration",booking_created:false,read_only:true});
});