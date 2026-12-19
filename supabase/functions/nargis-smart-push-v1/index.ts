import webpush from "npm:web-push@3.6.7";
const url=Deno.env.get("SUPABASE_URL");
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const headers={"Content-Type":"application/json","Cache-Control":"no-store"};
function response(value:unknown,status=200){return new Response(JSON.stringify(value),{status,headers})}
async function rpc(name:string,body:Record<string,unknown>){
 if(!url||!serviceKey)throw Error("environment unavailable");
 const rpcHeaders:Record<string,string>={apikey:serviceKey,"Content-Type":"application/json"};
 // Supabase sb_secret keys authenticate through apikey and are not JWTs.
 // Keep the Bearer header only for legacy JWT-based service_role keys.
 if(!serviceKey.startsWith("sb_secret_"))rpcHeaders.Authorization="Bearer "+serviceKey;
 const result=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:rpcHeaders,body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 if(!result.ok)throw Error("worker rpc failed");
 return await result.json();
}
function approvedEndpoint(value:unknown){
 if(typeof value!=="string"||value.length>2048)return false;
 try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&(u.hostname==="fcm.googleapis.com"||u.hostname==="updates.push.services.mozilla.com"||/^[a-z0-9-]+\.push\.apple\.com$/.test(u.hostname)||/^[a-z0-9-]+\.notify\.windows\.com$/.test(u.hostname));}catch{return false}
}
function safeDestination(value:unknown):string{
 if(typeof value!=="string")return "#notices";
 if(["#notices","#home","#offers-ui","#mine","#growth"].includes(value))return value;
 return /^#(?:listing\/(?:offer|product)|store|post)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)?value:"#notices";
}
Deno.serve(async req=>{
 if(req.method!=="POST")return response({error:"method"},405);
 const token=req.headers.get("X-Nargis-Worker")||"";
 if(!/^[0-9a-f]{64}$/.test(token))return response({error:"unauthorized"},401);
 let config;
 try{config=await rpc("push_worker_config_v1",{p_token:token});}catch{return response({error:"unauthorized"},401)}
 try{
  if(!config?.publicKey){
   const keys=webpush.generateVAPIDKeys();
   config=await rpc("push_worker_config_v1",{p_token:token,p_public:keys.publicKey,p_private:keys.privateKey});
  }
  if(!config?.publicKey||!config?.privateKey)return response({error:"configuration unavailable"},503);
  const jobs=await rpc("push_worker_claim_v1",{p_limit:30});
  if(!Array.isArray(jobs))throw Error("invalid jobs");
  let accepted=0,retryOrFailed=0;
  for(let i=0;i<jobs.length;i+=6){
   await Promise.all(jobs.slice(i,i+6).map(async job=>{
    let code=400;
    if(approvedEndpoint(job.endpoint)&&/^[A-Za-z0-9_-]{87}$/.test(job.p256dh)&&/^[A-Za-z0-9_-]{22}$/.test(job.auth_key)&&typeof job.payload?.title==="string"&&typeof job.payload?.body==="string"){
     try{
      const safe={id:String(job.payload.id||job.job_id).slice(0,80),title:job.payload.title.slice(0,80),body:job.payload.body.slice(0,240),destination:safeDestination(job.payload.destination),sound:job.payload.sound!==false,...(typeof job.payload.image_path==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i.test(job.payload.image_path)?{image:url+"/storage/v1/object/public/nargis-notice-images-v2/"+job.payload.image_path}:{})};
      const result=await webpush.sendNotification({endpoint:job.endpoint,keys:{p256dh:job.p256dh,auth:job.auth_key}},JSON.stringify(safe),{vapidDetails:{subject:"https://elnargis.pages.dev",publicKey:config.publicKey,privateKey:config.privateKey},TTL:86400,urgency:"normal",contentEncoding:"aes128gcm",timeout:8000});
      code=result.statusCode;
     }catch(error){const e=error as {statusCode?:number};code=Number.isInteger(e.statusCode)?Number(e.statusCode):503;}
    }
    if(code>=200&&code<300)accepted++;else retryOrFailed++;
    await rpc("push_worker_finish_v1",{p_id:job.job_id,p_lease:job.lease_token,p_code:code});
   }));
  }
  return response({initialized:true,claimed:jobs.length,accepted,retryOrFailed});
 }catch{return response({error:"delivery worker failed"},500)}
});
