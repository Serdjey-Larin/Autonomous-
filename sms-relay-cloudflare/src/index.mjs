// LARIN COLD GSM START Cloudflare Workers + KV single-owner pilot.
// Deploy from an owner's Cloudflare account with binding STATUS_KV.
// Never include secrets or actual phone numbers in git or source code.
const RECORD_KEY='pilot-status';
const RETENTION_MS=10*60*1000;
const json=(value,status,headers={})=>new Response(JSON.stringify(value),{
 status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}
});
const empty=(status,headers={})=>new Response(null,{status,headers:{'Cache-Control':'no-store',...headers}});
const phone=value=>{
 const v=String(value??'').replace(/[\s()\-]/g,'');
 return /^\+\d{10,15}$/.test(v)?v:null;
};
const secretOk=secret=>typeof secret==='string'&&/^[A-Za-z0-9._~+\/-]{32,160}$/.test(secret);
const envOk=env=>Boolean(
 secretOk(env?.LARIN_RELAY_UPLOAD_KEY)&&secretOk(env?.LARIN_RELAY_READ_KEY)&&
 env.LARIN_RELAY_UPLOAD_KEY!==env.LARIN_RELAY_READ_KEY&&phone(env.LARIN_RELAY_ALLOWED_SENDER)&&
 /^https:\/\/[a-z0-9.-]+$/.test(env.LARIN_RELAY_ALLOWED_ORIGIN||'')&&
 env.STATUS_KV&&typeof env.STATUS_KV.get==='function'&&typeof env.STATUS_KV.put==='function'
);
function cors(request,env){
 const origin=request.headers.get('Origin');
 if(!origin)return {'Vary':'Origin'};
 if(origin!==env?.LARIN_RELAY_ALLOWED_ORIGIN)return null;
 return {'Vary':'Origin','Access-Control-Allow-Origin':origin,
 'Access-Control-Allow-Methods':'GET,POST,OPTIONS',
 'Access-Control-Allow-Headers':'authorization,content-type',
 'Access-Control-Max-Age':'600'};
}
async function matchesToken(header,secret){
 if(!secretOk(secret))return false;
 const match=/^Bearer ([A-Za-z0-9._~+\/-]{32,160})$/.exec(header||'');
 if(!match)return false;
 const enc=new TextEncoder();
 const [a,b]=await Promise.all([
  crypto.subtle.digest('SHA-256',enc.encode(match[1])),
  crypto.subtle.digest('SHA-256',enc.encode(secret))
 ]);
 const x=new Uint8Array(a),y=new Uint8Array(b);
 let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
 return diff===0;
}
function parseSms(message){
 if(typeof message!=='string'||message.length>1500||message.length<25||
    !/^LARIN COLD(?:\r?\n)/i.test(message.trim()))return null;
 const heater=/^Heater:\s*(ON|OFF)\s*$/im.exec(message);
 const left=/^Left:\s*(\d{1,3})\s*min\s*$/im.exec(message);
 const battery=/^Battery:\s*(\d{1,2}(?:\.\d)?)\s*V\s*$/im.exec(message);
 const time=/^Time:\s*(\d{1,3})\s*min\s*$/im.exec(message);
 if(!heater||!left||!battery||!time)return null;
 const leftMinutes=Number(left[1]),batteryV=Number(battery[1]),timeMinutes=Number(time[1]);
 if(!Number.isInteger(leftMinutes)||leftMinutes>120||!Number.isFinite(batteryV)||batteryV<5||batteryV>30||
    !Number.isInteger(timeMinutes)||timeMinutes<15||timeMinutes>120)return null;
 return {on:heater[1].toUpperCase()==='ON',leftMinutes,battery:batteryV,timeMinutes};
}
export async function handle(request,env,now=()=>Date.now()){
 try{
  const path=new URL(request.url).pathname;
  if(path==='/api/health'&&request.method==='GET'){
   return json({service:'larin-gsm-relay-cloudflare-pilot',configured:envOk(env)},200);
  }
  if(path!=='/api/status')return json({error:'Not found'},404);
  const headers=cors(request,env);
  if(headers===null)return json({error:'Origin not allowed'},403,{'Vary':'Origin'});
  if(request.method==='OPTIONS')return empty(204,headers);
  if(!['GET','POST'].includes(request.method))return json({error:'Method not allowed'},405,{...headers,'Allow':'GET, POST, OPTIONS'});
  if(!envOk(env))return json({error:'Service not configured'},503,headers);
  if(!await matchesToken(request.headers.get('Authorization'),request.method==='POST'?env.LARIN_RELAY_UPLOAD_KEY:env.LARIN_RELAY_READ_KEY)){
   return json({error:'Unauthorized'},401,headers);
  }
  if(request.method==='GET'){
   const item=await env.STATUS_KV.get(RECORD_KEY,{type:'json',cacheTtl:30});
   if(!item||!Number.isFinite(item.receivedAt)||now()<item.receivedAt||now()-item.receivedAt>RETENTION_MS)return empty(204,headers);
   return json({id:item.id,receivedAt:item.receivedAt,on:item.on,leftMinutes:item.leftMinutes,
     battery:item.battery,timeMinutes:item.timeMinutes},200,headers);
  }
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return json({error:'Expected JSON'},415,headers);
  if(Number(request.headers.get('Content-Length')||0)>2000)return json({error:'Too large'},413,headers);
  const raw=await request.text();
  if(raw.length>1700)return json({error:'Too large'},413,headers);
  let data;try{data=JSON.parse(raw)}catch{return json({error:'Bad JSON'},400,headers)}
  if(!data||typeof data!=='object'||phone(data.sender)!==phone(env.LARIN_RELAY_ALLOWED_SENDER))
   return json({error:'Invalid sender'},422,headers);
  const result=parseSms(data.message);
  if(!result)return json({error:'Invalid STATUS message'},422,headers);
  await env.STATUS_KV.put(RECORD_KEY,JSON.stringify({...result,id:crypto.randomUUID(),receivedAt:now()}),
    {expirationTtl:600});
  return json({accepted:true},202,headers);
 }catch(_){
  return json({error:'Temporary service error'},503,{'Cache-Control':'no-store'});
 }
}
export default {fetch:handle};
