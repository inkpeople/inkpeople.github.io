const corsHeaders = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:corsHeaders});
 if(req.method!=="POST")return json({ok:false,error:"METHOD_NOT_ALLOWED"},405);
 const authorization=req.headers.get("Authorization");
 const supabaseUrl=Deno.env.get("SUPABASE_URL");
 const anonKey=Deno.env.get("SUPABASE_ANON_KEY");
 if(!authorization?.startsWith("Bearer ")||!supabaseUrl||!anonKey)return json({ok:false,error:"AUTH_OR_SERVER_CONFIGURATION_ERROR"},401);
 let body:Record<string,unknown>;try{body=await req.json();}catch{return json({ok:false,error:"INVALID_JSON"},400);}
 const aiResponse=await fetch(supabaseUrl+"/functions/v1/ai-sdk-prototype",{
  method:"POST",
  headers:{"Authorization":authorization,"apikey":anonKey,"Content-Type":"application/json"},
  body:JSON.stringify({...body,task:"analyze_intent"})
 });
 const aiPayload=await aiResponse.json().catch(()=>({ok:false,error:"INVALID_AI_RESPONSE"}));
 if(!aiResponse.ok||aiPayload.ok!==true||!aiPayload.result)return json({ok:false,task:"analyze_and_check_availability",stage:"analyze_intent",analysis_error:aiPayload},aiResponse.status||502);
 const analysis=aiPayload.result;
 if(analysis.availability_check_ready!==true){
  return json({ok:true,task:"analyze_and_check_availability",analysis,availability:{checked:false,reason:"missing_or_invalid_booking_details"}});
 }
 if(typeof body.studio_id!=="string"||!Number.isInteger(body.duration_minutes)){
  return json({ok:true,task:"analyze_and_check_availability",analysis,availability:{checked:false,reason:"studio_id_and_duration_minutes_required",required_fields:["studio_id","duration_minutes"]}});
 }
 const availabilityResponse=await fetch(supabaseUrl+"/functions/v1/tm-ai-calendar-availability",{
  method:"POST",
  headers:{"Authorization":authorization,"apikey":anonKey,"Content-Type":"application/json"},
  body:JSON.stringify({studio_id:body.studio_id,duration_minutes:body.duration_minutes,analysis})
 });
 const availability=await availabilityResponse.json().catch(()=>({ok:false,error:"INVALID_AVAILABILITY_RESPONSE"}));
 return json({
  ok:true,
  task:"analyze_and_check_availability",
  analysis,
  availability,
  provider:aiPayload.provider,
  model:aiPayload.model
 },availabilityResponse.ok?200:502);
});