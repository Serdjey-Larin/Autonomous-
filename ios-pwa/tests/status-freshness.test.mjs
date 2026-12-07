import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReply} from '../protocol.mjs';
import {statusSignature,statusAlreadyProcessed,rememberStatusSignature,statusIsRecent,STATUS_FRESH_MS} from '../status-freshness.mjs';
const a=parseReply('LARIN COLD\nHeater: ON\nLeft: 15 min\nBattery: 12.4 V\nTime: 30 min');
const same=parseReply('Heater: on\nLeft: 15 min\nBattery: 12,40 V\nTime: 30 min');
const b=parseReply('Heater: ON\nLeft: 14 min\nBattery: 12.4 V\nTime: 30 min');

test('Identical telemetry with different whitespace or battery formatting is a duplicate',()=>{
 assert.equal(statusSignature(a),statusSignature(same));
 const car={lastStatus:{...a,at:1000}};
 assert.equal(statusAlreadyProcessed(car,same),true);
 assert.equal(statusAlreadyProcessed(car,b),false);
});
test('Previously seen replies remain blocked when a newer different reply has been received',()=>{
 const car={lastStatus:null,recentStatusSignatures:[]};
 assert.equal(statusAlreadyProcessed(car,a),false);
 rememberStatusSignature(car,a);car.lastStatus={...a,at:1000};
 rememberStatusSignature(car,b);car.lastStatus={...b,at:2000};
 assert.equal(statusAlreadyProcessed(car,a),true);
 assert.equal(statusAlreadyProcessed(car,b),true);
});
test('Freshness expires at 10 minutes and cannot be extended just by re-reading identical SMS',()=>{
 const item={...a,at:10000};
 assert.equal(statusIsRecent(item,10000+STATUS_FRESH_MS-1),true);
 assert.equal(statusIsRecent(item,10000+STATUS_FRESH_MS),false);
 assert.equal(statusIsRecent(item,9999),false);
 assert.equal(statusIsRecent(null,10000),false);
 assert.equal(statusAlreadyProcessed({lastStatus:item},same),true);
 assert.equal(item.at,10000);
});
test('Invalid data cannot establish a valid processed signature',()=>{
 assert.equal(statusSignature(parseReply('OK')),null);
 assert.equal(statusSignature(null),null);
 assert.equal(statusAlreadyProcessed({lastStatus:null},parseReply('OK')),false);
});
