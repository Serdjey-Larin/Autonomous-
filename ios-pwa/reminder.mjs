/* Offline reminder proposal for iPhone Reminders.
 * The PWA CANNOT silently create/cancel native reminders, or verify
 * whether a notification was scheduled. Confirmation must be user-driven.
 * Heater START is never sent as part of this feature.
 */
// v2 deliberately invalidates v0.5.1 indicators that were shown without a native reminder.
// v4 resets alarm flags; a Clock alarm is not a Shortcuts Show Notification.
export const LOCAL_REMINDER_KEY='larin_gsm_ios_reminders_v4';
export const NOTIFICATION_TEXT='LARIN COLD · Пора запустить отопитель';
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

/* Native iOS Shortcuts Time of Day automations must be created/edited in the Shortcuts app.
 * A web app cannot change their trigger or attest they were created.
 * This link opens Shortcuts to configure or test the automation.
 */
export function shortcutsAppUrl(){return 'shortcuts://';}
