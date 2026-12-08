import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePhone,validPhone,commandTime,commandMaster,commandAdd,commandDel,commandBalanceCode,isAllowedSms,actionToken,shortcutActionUrl,nativeSmsUrl,nativeAdminSmsUrl,nativeSmsRecipientUrl,nativeCallUrl,parseReply,canonicalStatusSender,carForStatusSender} from '../protocol.mjs';
test('phone validation matches Android reference',()=>{assert.equal(normalizePhone('+7 (999) 123-45-67'),'+79991234567');assert.equal(validPhone('+79991234567'),true);assert.equal(validPhone('89991234567'),false);});
test('exact GSM firmware commands remain referenced only for protocol and local Shortcut setup',()=>{assert.equal(commandTime(30),'TIME:30');assert.equal(commandAdd('+79991234567'),'ACCLIMADD:+79991234567');assert.equal(commandDel('+79991234567'),'ACCLIMDEL:+79991234567');assert.equal(commandMaster('+79991234567'),'ACCLIM:+79991234567');assert.equal(commandBalanceCode('*100#'),'BALCODE:*100#');assert.throws(()=>commandTime(14));assert.throws(()=>commandTime(121));});
test('PWA deep links never include recipient or literal SMS',()=>{for(const [action,token] of [['START','7|S'],['STOP','7|O'],['STATUS','7|Q'],['BALANCE','7|B'],['CALL','7|C'],['IMEI','7|I'],['ACCLIMLIST','7|L']]){assert.equal(actionToken(action,7),token);const url=shortcutActionUrl(action,7);assert.equal(new URL(url).searchParams.get('text'),token);assert.equal(new URL(url).searchParams.get('name'),'Larin GSM');assert.equal(url.includes('7999'),false);assert.equal(url.includes('START'),false);}
 assert.equal(actionToken('TIME',2,45),'2|T|45');
 assert.equal(new URL(shortcutActionUrl('CALL',1)).searchParams.get('text'),'1|C');
 assert.equal(new URL(shortcutActionUrl('TIME',2,45)).searchParams.get('text'),'2|T|45');
 assert.throws(()=>actionToken('START',0));
 assert.throws(()=>actionToken('STOP',51));
 assert.throws(()=>actionToken('PAIR',1));
 assert.throws(()=>actionToken('ACCLIM:+79991234567',1));
 assert.throws(()=>actionToken('TIME',1,14));
 assert.throws(()=>actionToken('TIME',1,121));
 assert.throws(()=>actionToken('START',1,60));
 assert.equal(isAllowedSms('START\nSTOP'),false);
});
test('STATUS parses firmware reply',()=>{assert.deepEqual(parseReply('LARIN COLD\nHeater: ON\nLeft: 14 min\nBattery: 14.6 V\nTime: 30 min'),{kind:'status',on:true,leftMinutes:14,timeMinutes:30,battery:14.6,already:false,ignored:false});assert.equal(parseReply('OK').kind,'ok');assert.equal(parseReply('Heater: ON').kind,'invalid');assert.equal(parseReply('DENIED').kind,'error');});

test('automatic STATUS updates both heater timer and battery voltage from the same SMS',()=>{
 const first=parseReply('LARIN COLD\nHeater: ON\nLeft: 28 min\nTime: 30 min\nBattery: 12.6 V');
 const next=parseReply('LARIN COLD\nHeater: ON\nLeft: 25 min\nTime: 30 min\nBattery: 13.8 V');
 const off=parseReply('LARIN COLD\nHeater: OFF\nLeft: 0 min\nTime: 30 min\nBattery: 12,4 V');
 assert.equal(first.kind,'status');
 assert.deepEqual([first.leftMinutes,first.battery],[28,12.6]);
 assert.deepEqual([next.leftMinutes,next.battery],[25,13.8]);
 assert.deepEqual([off.on,off.leftMinutes,off.battery],[false,0,12.4]);
 assert.equal(parseReply('Heater: ON\nLeft: 10 min\nTime: 30 min\nBattery: 40.0 V').kind,'invalid');
});

test('optional direct iOS links validate recipients and allow only user SMS commands',()=>{
 assert.equal(nativeSmsUrl('STATUS','+7 (999) 123-45-67'),'sms:+79991234567&body=STATUS');
 assert.equal(nativeSmsUrl('TIME:30','+79991234567'),'sms:+79991234567&body=TIME%3A30');
 assert.equal(nativeCallUrl('+79991234567'),'tel:+79991234567');
 assert.equal(nativeSmsRecipientUrl('+7 (999) 123-45-67'),'sms:+79991234567');
 assert.throws(()=>nativeSmsRecipientUrl('89991234567'));
 for(const command of ['ACCLIM:+79991234567','START\nSTOP','TIME:121','TEST',''])assert.throws(()=>nativeSmsUrl(command,'+79991234567'));
 for(const number of ['+7999&body=START','89991234567','+7abc',''])assert.throws(()=>nativeSmsUrl('STATUS',number));
});

test('privileged iPhone SMS drafts allow only validated GSM START admin protocol',()=>{
 assert.equal(nativeAdminSmsUrl('ACCLIMADD:+79991234567','+79991234567'),'sms:+79991234567&body=ACCLIMADD%3A%2B79991234567');
 assert.equal(nativeAdminSmsUrl('ACCLIMDEL:+79991234567','+79991234567'),'sms:+79991234567&body=ACCLIMDEL%3A%2B79991234567');
 assert.equal(nativeAdminSmsUrl('ACCLIM:+79991234567','+79991234567'),'sms:+79991234567&body=ACCLIM%3A%2B79991234567');
 assert.equal(nativeAdminSmsUrl('BALCODE:*100#','+79991234567'),'sms:+79991234567&body=BALCODE%3A*100%23');
 assert.equal(nativeAdminSmsUrl('BALCODE?','+79991234567'),'sms:+79991234567&body=BALCODE%3F');
 assert.equal(nativeAdminSmsUrl('BALCODE:OFF','+79991234567'),'sms:+79991234567&body=BALCODE%3AOFF');
 for(const command of ['START','BALANCE','ACCLIMADD:79991234567','ACCLIMADD:+7999&body=STOP','BALCODE:*100#\nSTOP',''])assert.throws(()=>nativeAdminSmsUrl(command,'+79991234567'));
 for(const phone of ['+7&body=STOP','89991234567',''])assert.throws(()=>nativeAdminSmsUrl('BALCODE?',phone));
});

test('receive-only status sender routes by saved SIM without manual slot',()=>{
 const cars=[{slot:1,name:'Газель'},{slot:2,name:'Ford'}], numbers={1:'+79991234567',2:'+79997654321'};
 assert.equal(canonicalStatusSender('+7 (999) 123-45-67'),'+79991234567');
 assert.equal(canonicalStatusSender('89991234567'),'+79991234567');
 assert.equal(canonicalStatusSender('79991234567'),'+79991234567');
 assert.equal(canonicalStatusSender('Contact name'),null);
 assert.equal(canonicalStatusSender('https://example.com'),null);
 assert.equal(carForStatusSender('89991234567',cars,numbers),cars[0]);
 assert.equal(carForStatusSender('+79997654321',cars,numbers),cars[1]);
 assert.equal(carForStatusSender('+79990000000',cars,numbers),null);
 assert.equal(carForStatusSender('Contact name',cars,numbers),null);
 assert.equal(carForStatusSender('+79991234567',cars,{1:'+79991234567',2:'+79991234567'}),null);
 assert.equal(carForStatusSender('+79991234567',cars,{}),null);
});
