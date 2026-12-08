import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {handle} from '../src/index.mjs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const UP='U'.repeat(48),READ='R'.repeat(48);
const base={LARIN_RELAY_UPLOAD_KEY:UP,LARIN_RELAY_READ_KEY:READ,LARIN_RELAY_ALLOWED_SENDER:'+79999999999',LARIN_RELAY_ALLOWED_ORIGIN:'https://serdjey-larin.github.io'};
function store(){
 let item=null;
 return {
 async get(){return item?JSON.parse(item):null;},
 async put(k,v){item=v;},
 inspect(){return item;}
 };
}
const msg='LARIN COLD\nHeater: ON\nLeft: 20 min\nBattery: 12.9 V\nTime: 60 min';
const req=(method,key,data,origin)=>new Request('https://larin-test.workers.dev/api/status',{method,headers:{
 ...(key?{Authorization:'Bearer '+key}:{}),...(data?{'Content-Type':'application/json'}:{}),
 ...(origin?{Origin:origin}:{})},...(data?{body:JSON.stringify(data)}:{})});
test('POST accepted, GET shows only parsed telemetry; SMS is not stored',async()=>{
 const kv=store(),env={...base,STATUS_KV:kv},t=1730000000000;
 const r=await handle(req('POST',UP,{sender:base.LARIN_RELAY_ALLOWED_SENDER,message:msg}),env,()=>t);
 assert.equal(r.status,202);
 const got=await handle(req('GET',READ),env,()=>t+500);
 assert.equal(got.status,200);
 const data=await got.json();
 assert.equal(data.leftMinutes,20);assert.equal(data.battery,12.9);assert.equal(data.on,true);
 assert.equal(data.receivedAt,t);assert.equal(typeof data.id,'string');
 assert.equal(kv.inspect().includes('LARIN COLD'),false);
 assert.equal(kv.inspect().includes('+79999999999'),false);
});
test('deny wrong tokens, sender, origin, methods and missing KV',async()=>{
 const kv=store(),env={...base,STATUS_KV:kv};
 assert.equal((await handle(req('POST',READ,{sender:base.LARIN_RELAY_ALLOWED_SENDER,message:msg}),env)).status,401);
 assert.equal((await handle(req('GET',UP),env)).status,401);
 assert.equal((await handle(req('POST',UP,{sender:'+78888888888',message:msg}),env)).status,422);
 assert.equal((await handle(req('POST',UP,{sender:base.LARIN_RELAY_ALLOWED_SENDER,message:msg},'https://evil.example'),env)).status,403);
 assert.equal((await handle(req('POST',UP,{sender:base.LARIN_RELAY_ALLOWED_SENDER,message:'hello'}),env)).status,422);
 assert.equal((await handle(req('GET',READ),base)).status,503);
 assert.equal(kv.inspect(),null);
});
test('CORS, health, TTL, source reply OFF',async()=>{
 const kv=store(),env={...base,STATUS_KV:kv},t=1730000000000;
 const pre=await handle(req('OPTIONS',null,null,base.LARIN_RELAY_ALLOWED_ORIGIN),env);
 assert.equal(pre.status,204);assert.equal(pre.headers.get('Access-Control-Allow-Origin'),base.LARIN_RELAY_ALLOWED_ORIGIN);
 assert.equal((await handle(new Request('https://abc.workers.dev/api/health'),env)).status,200);
 const r=await handle(req('POST',UP,{sender:base.LARIN_RELAY_ALLOWED_SENDER,message:msg.replace('ON','OFF')}),env,()=>t);
 assert.equal(r.status,202);
 const status=await (await handle(req('GET',READ),env,()=>t+10)).json();
 assert.equal(status.on,false);
 assert.equal((await handle(req('GET',READ),env,()=>t+11*60*1000)).status,204);
});
