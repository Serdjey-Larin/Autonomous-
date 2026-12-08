import {createHash,randomUUID,timingSafeEqual} from 'node:crypto';
import {normalizeNumber,parseStatusSms} from './status.mjs';

const KEY='pilot-status';
const RETENTION_WINDOW=10*60*1000;
const json=(value,code,headers)=>new Response(JSON.stringify(value),{status:code,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const blank=(code,headers)=>new Response(null,{status:code,headers:{'Cache-Control':'no-store',...headers}});
const compareSecret=(presented,expected)=>{
 if(typeof expected!=='string'||expected.length<32||typeof presented!=='string')return false;
 const a=createHash('sha256').update(presented).digest();
 const b=createHash('sha256').update(expected).digest();
 return timingSafeEqual(a,b);
};
const tokenFrom=req=>{const h=req.headers.get('authorization')||'';return /^Bearer [A-Za-z0-9._~+\/-]{32,160}$/.test(h)?h.slice(7):'';};
function cors(req,config){
 const origin=req.headers.get('origin')||'';
 const headers={'Vary':'Origin'};
 if(origin&&origin===config.allowedOrigin){
  headers['Access-Control-Allow-Origin']=origin;
  headers['Access-Control-Allow-Methods']='GET, POST, OPTIONS';
  headers['Access-Control-Allow-Headers']='authorization, content-type';
  headers['Access-Control-Max-Age']='600';
 }
 return headers;
}
export async function handleStatus(req,store,config,now=()=>Date.now()){
 const origin=req.headers.get('origin');
 const h=cors(req,config);
 if(origin && origin!==config.allowedOrigin)return json({error:'Origin not allowed'},403,h);
 if(req.method==='OPTIONS')return blank(204,h);
 if(req.method!=='GET'&&req.method!=='POST')return json({error:'Method not allowed'},405,{...h,'Allow':'GET, POST, OPTIONS'});
 if(!normalizeNumber(config.allowedSender)||!config.allowedOrigin||!config.uploadKey||!config.readKey||config.uploadKey===config.readKey||
    config.uploadKey.length<32||config.readKey.length<32)return json({error:'Service not configured'},503,h);
 const presented=tokenFrom(req);
 if(!compareSecret(presented,req.method==='POST'?config.uploadKey:config.readKey))return json({error:'Unauthorized'},401,h);
 if(req.method==='GET'){
  const item=await store.get(KEY,{type:'json',consistency:'strong'});
  if(!item||!Number.isFinite(item.receivedAt)||now()-item.receivedAt<0||now()-item.receivedAt>RETENTION_WINDOW){
   if(item)await store.delete(KEY).catch(()=>{});
   return blank(204,h);
  }
  return json({id:item.id,receivedAt:item.receivedAt,on:item.on,leftMinutes:item.leftMinutes,battery:item.battery,timeMinutes:item.timeMinutes},200,h);
 }
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return json({error:'Expected JSON'},415,h);
 const raw=await req.text();
 if(raw.length>1700)return json({error:'Too large'},413,h);
 let data;try{data=JSON.parse(raw)}catch{return json({error:'Bad JSON'},400,h)}
 if(!data||typeof data!=='object'||!normalizeNumber(data.sender)||normalizeNumber(data.sender)!==normalizeNumber(config.allowedSender))
  return json({error:'Invalid sender'},422,h);
 const parsed=parseStatusSms(data.message);
 if(!parsed)return json({error:'Invalid STATUS message'},422,h);
 await store.setJSON(KEY,{...parsed,id:randomUUID(),receivedAt:now()});
 return json({accepted:true},202,h);
}
