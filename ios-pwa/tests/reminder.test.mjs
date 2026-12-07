import test from 'node:test';
import assert from 'node:assert/strict';
import {LOCAL_REMINDER_KEY,isReminderTime,displayReminderTime,createReminderText,safeReminderMarkers,ALARM_SHORTCUT_NAME,ALARM_LABEL,dailyAlarmShortcutUrl,dailyAlarmShortcutEditUrl} from '../reminder.mjs';
test('Daily reminder time strictly accepts HH:MM',()=>{
 for(const t of ['00:00','07:00','19:59','23:59'])assert.equal(isReminderTime(t),true);
 for(const t of ['24:00','7:00','12:60','12:2','-1:00','08:00\nSTART','','START','12:00|S'])assert.equal(isReminderTime(t),false);
 assert.equal(displayReminderTime('07:05'),'07:05');
 assert.throws(()=>displayReminderTime('99:99'));
});
test('Reminder payload is a safe description, never an SMS or auto-start',()=>{
 const payload=createReminderText('Порше\nДанные','07:30');
 assert.match(payload.title,/LARIN COLD · Пора запустить отопитель · Порше Данные/);
 assert.match(payload.text,/Ежедневно в 07:30/);
 assert.match(payload.text,/НЕ запускает отопитель автоматически/);
 assert.match(payload.text,/GSM START/);
 assert.match(payload.text,/НЕ запускает отопитель автоматически/);
 assert.throws(()=>createReminderText('Авто','24:00'));
});
test('Markers contain only user-confirmed valid local times, no phone numbers',()=>{
 const v=safeReminderMarkers({'car-good':{time:'07:30',confirmed:true},'car-no':{time:'09:45',confirmed:false},'car-bad':{time:'99:50',confirmed:true},'bad / key':{time:'09:00',confirmed:true}});
 assert.equal(v['car-good'].time,'07:30');
 assert.equal(v['car-no'],undefined);
 assert.equal(v['car-bad'],undefined);
 assert.equal(v['bad / key'],undefined);
 assert.equal(Object.keys(v).length,1);
});

test('Stale 0.5.1 false-positive reminder markers are never used as current ones',()=>{
 assert.equal(LOCAL_REMINDER_KEY,'larin_gsm_ios_reminders_v3');
});

test('Alarm shortcut safely passes only the selected time through local Shortcuts scheme',()=>{
 assert.equal(ALARM_SHORTCUT_NAME,'LARIN Alarm');
 assert.equal(ALARM_LABEL,'LARIN COLD · ЗАПУСК');
 assert.equal(dailyAlarmShortcutUrl('07:05'),'shortcuts://run-shortcut?name=LARIN%20Alarm&input=text&text=07%3A05');
 assert.equal(dailyAlarmShortcutEditUrl(),'shortcuts://open-shortcut?name=LARIN%20Alarm');
 for(const bad of ['START','07:00&input=clipboard','24:01','07:00\nSTART'])assert.throws(()=>dailyAlarmShortcutUrl(bad));
});
