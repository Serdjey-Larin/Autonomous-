import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReply} from '../protocol.mjs';
import {statusSignature,statusAlreadyProcessed,rememberStatusSignature,statusIsRecent,STATUS_FRESH_MS} from '../status-freshness.mjs';
const a=parseReply('LARIN COLD\nHeater: ON\nLeft: 15 min\nBattery: 12.4 V\nTime: 30 min');
const same=parseReply('Heater: on\nLeft: 15 min\nBattery: 12,40 V\nTime: 30 min');
const b=parseReply('Heater: ON\nLeft: 14 min\nBattery: 12.4 V\nTime: 30 min');

test('Identical telemetry with different formatting is not proof of duplicate SMS',()=>{
 assert.equal(statusSignature(a),statusSignature(same));
 const car={lastStatus:{...a,at:1000}};
 assert.equal(statusAlreadyProcessed(car,same),false);
 assert.equal(statusAlreadyProcessed(car,b),false);
});
test('Previously seen telemetry may appear in a new SMS and must not be rejected',()=>{
 const car={lastStatus:null,recentStatusSignatures:[]};
 assert.equal(statusAlreadyProcessed(car,a),false);
 rememberStatusSignature(car,a);car.lastStatus={...a,at:1000};
 rememberStatusSignature(car,b);car.lastStatus={...b,at:2000};
 assert.equal(statusAlreadyProcessed(car,a),false);
 assert.equal(statusAlreadyProcessed(car,b),false);
});
test('Freshness time still expires at 10 minutes after the last import',()=>{
 const item={...a,at:10000};
 assert.equal(statusIsRecent(item,10000+STATUS_FRESH_MS-1),true);
 assert.equal(statusIsRecent(item,10000+STATUS_FRESH_MS),false);
 assert.equal(statusIsRecent(item,9999),false);
 assert.equal(statusIsRecent(null,10000),false);
 assert.equal(statusAlreadyProcessed({lastStatus:item},same),false);
 assert.equal(item.at,10000);
});
test('Invalid data cannot establish a valid processed signature',()=>{
 assert.equal(statusSignature(parseReply('OK')),null);
 assert.equal(statusSignature(null),null);
 assert.equal(statusAlreadyProcessed({lastStatus:null},parseReply('OK')),false);
});

test('Actual repeated receipt IDs are rejected, but identical measurements with different IDs are accepted',()=>{
 const first={...a,receiptId:'7c3f91c1-3a4b-4ccd-a5a2-f9d2bc001234'};
 const second={...a,receiptId:'b12f1284-4886-434c-b57e-7d4860ba3421'};
 const car={lastStatus:{...first,at:1000},recentReceiptIds:[]};
 assert.equal(statusAlreadyProcessed(car,first),true);
 assert.equal(statusAlreadyProcessed(car,second),false);
 rememberStatusSignature(car,second);
 car.lastStatus={...second,at:2000};
 assert.equal(statusAlreadyProcessed(car,first),true);
 assert.equal(statusAlreadyProcessed(car,second),true);
});
