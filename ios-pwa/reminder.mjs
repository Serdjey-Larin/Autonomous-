/* Offline reminder proposal for iPhone Reminders.
 * The PWA CANNOT silently create/cancel native reminders, or verify
 * whether a notification was scheduled. Confirmation must be user-driven.
 * Heater START is never sent as part of this feature.
 */
// v2 deliberately invalidates v0.5.1 indicators that were shown without a native reminder.
export const LOCAL_REMINDER_KEY='larin_gsm_ios_reminders_v3';
export const ALARM_SHORTCUT_NAME='LARIN Alarm';
export const ALARM_LABEL='LARIN COLD · ЗАПУСК';
export function isReminderTime(time){
 return typeof time==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
}
export function displayReminderTime(time){
 if(!isReminderTime(time))throw Error('Время должно быть в формате ЧЧ:ММ');
 return time;
}
export function createReminderText(carName,time){
 displayReminderTime(time);
 const name=String(carName||'Автомобиль').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,80)||'Автомобиль';
 return {
   title:'LARIN COLD · Пора запустить отопитель · '+name,
   text:'Ежедневно в '+time+' — пора запустить автономный отопитель ('+name+').\nОткрой GSM START и нажми «ЗАПУСК», если это безопасно.\nЭто напоминание НЕ запускает отопитель автоматически.'
 };
}
export function safeReminderMarkers(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 const markers=Object.create(null);
 let count=0;
 for(const [id,entry] of Object.entries(value)){
  if(++count>50)break;
  if(!/^[a-zA-Z0-9_-]{1,90}$/.test(id))continue;
  if(!entry||typeof entry!=='object'||!isReminderTime(entry.time))continue;
  if(entry.confirmed!==true)continue;
  markers[id]={time:entry.time,confirmed:true};
 }
 return markers;
}

/** Deep-link runs a preinstalled user-created Shortcut, with only a local time.
 * It cannot signal whether the Shortcut exists or whether Clock created an alarm.
 */
export function dailyAlarmShortcutUrl(time){
 displayReminderTime(time);
 return 'shortcuts://run-shortcut?name='+encodeURIComponent(ALARM_SHORTCUT_NAME)+'&input=text&text='+encodeURIComponent(time);
}
export function dailyAlarmShortcutEditUrl(){
 return 'shortcuts://open-shortcut?name='+encodeURIComponent(ALARM_SHORTCUT_NAME);
}
