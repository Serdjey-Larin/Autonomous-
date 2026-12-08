import test from 'node:test';
import assert from 'node:assert/strict';
import {handleStatus} from '../lib/api.mjs';
import {parseStatusSms} from '../lib/status.mjs';

const UP='U'.repeat(48),READ='R'.repeat(48);
const config={uploadKey:UP,readKey:READ,allowedSender:'+79999999999',allowedOrigin:'https://serdjey-larin.github.io'};
const sms='LARIN COLD\nHeater: ON\nLeft: 20 min\nBattery: 12.9 V\nTime: 60 min';
const mem=()=>{
 let value=null;
 return {get:async()=>value,setJSON:async(k,v)=>{value=JSON.parse(JSON.stringify(v))},delete:async()=>{value=null},inspect:()=>value};
};
const req=(method,token,body,origin)=>new Request('https://test.netlify.app/api/status',{method,headers:{
 ...(token?{'Authorization':'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),
 ...(origin?{'Origin':origin}:{})
},...(body?{body:JSON.stringify(body)}:{})});
test('parser accepts actual firmware STATUS including voltage',()=>{
 assert.deepEqual(parseStatusSms(sms),{on:true,leftMinutes:20,battery:12.9,timeMinutes:60});
 assert.deepEqual(parseStatusSms(sms.replace('ON','OFF')),{on:false,leftMinutes:20,battery:12.9,timeMinutes:60});
 assert.equal(parseStatusSms('hello'),null);
 assert.equal(parseStatusSms(sms.replace('12.9','120.9')),null);
});
test('POST accepts authenticated right module; GET returns redacted status only',async()=>{
 const store=mem(),at=1730000000000;
 assert.equal((await handleStatus(req('POST',UP,{sender:config.allowedSender,message:sms}),store,config,()=>at)).status,202);
 const data=await (await handleStatus(req('GET',READ),store,config,()=>at+1000)).json();
 assert.equal(data.battery,12.9);assert.equal(data.leftMinutes,20);assert.equal(data.receivedAt,at);assert.equal(typeof data.id,'string');
 assert.equal(JSON.stringify(data).includes('79999999999'),false);
 assert.equal(JSON.stringify(store.inspect()).includes('LARIN COLD'),false);
});
test('wrong tokens, sender and origin are denied',async()=>{
 const store=mem();
 assert.equal((await handleStatus(req('POST',READ,{sender:config.allowedSender,message:sms}),store,config)).status,401);
 assert.equal((await handleStatus(req('GET',UP),store,config)).status,401);
 assert.equal((await handleStatus(req('POST',UP,{sender:'+78888888888',message:sms}),store,config)).status,422);
 assert.equal((await handleStatus(req('POST',UP,{sender:config.allowedSender,message:sms},'https://attacker.example'),store,config)).status,403);
 assert.equal(store.inspect(),null);
});
test('CORS authorizes only the installed PWA origin',async()=>{
 const store=mem();
 const ok=await handleStatus(req('OPTIONS',null,null,config.allowedOrigin),store,config);
 assert.equal(ok.status,204);assert.equal(ok.headers.get('access-control-allow-origin'),config.allowedOrigin);
 const denied=await handleStatus(req('OPTIONS',null,null,'https://evil.example'),store,config);
 assert.equal(denied.status,403);
});
test('stale status expires; missing configuration fails closed',async()=>{
 const store=mem(),at=1730000000000;
 await handleStatus(req('POST',UP,{sender:config.allowedSender,message:sms}),store,config,()=>at);
 assert.equal((await handleStatus(req('GET',READ),store,config,()=>at+11*60*1000)).status,204);
 assert.equal((await handleStatus(req('GET',READ),store,{...config,readKey:undefined})).status,503);
});
