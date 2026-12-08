/* Ported from Autonomous-/gsm_updates/lib/protocol.dart and reply_parser.dart.
   Keep exact wire strings; firmware behaviour must still be verified on hardware. */
export const COMMANDS = Object.freeze({
  START:'START', STOP:'STOP', STATUS:'STATUS', BALANCE:'BALANCE',
  BALCODE_QUERY:'BALCODE?', BALCODE_OFF:'BALCODE:OFF', USERS:'ACCLIMLIST', IMEI:'IMEI'
});
export function normalizePhone(raw='') { return String(raw).replace(/[\s()\-]/g,''); }
export function validPhone(raw='') { return /^\+[0-9]{10,15}$/.test(normalizePhone(raw)); }
// Match the sender of a Message automation against the SIM stored on this iPhone.
// A missing, non-numeric or ambiguous sender must never select a vehicle.
export function canonicalStatusSender(raw='') {
 if(typeof raw!=='string'||raw.length>80)return null;
 const p=raw.trim().replace(/[\s()\-]/g,'');
 if(/^8[0-9]{10}$/.test(p))return '+7'+p.slice(1);
 if(/^\+?[1-9][0-9]{9,14}$/.test(p))return p.startsWith('+')?p:'+'+p;
 return null;
}
export function carForStatusSender(sender,cars,savedNumbers) {
 const phone=canonicalStatusSender(sender);
 if(!phone||!Array.isArray(cars)||!savedNumbers||typeof savedNumbers!=='object')return null;
 const matches=cars.filter(c=>c&&Number.isInteger(c.slot)&&
   canonicalStatusSender(savedNumbers[c.slot])===phone);
 return matches.length===1?matches[0]:null;
}
export function commandTime(n) { const m = Number(n); if (!Number.isInteger(m) || m<15 || m>120) throw Error('Время от 15 до 120 минут'); return `TIME:${m}`; }
export function commandMaster(phone) { const p=normalizePhone(phone);if(!validPhone(p))throw Error('Номер должен быть в формате +7…');return `ACCLIM:${p}`; }
export function commandAdd(phone) { const p=normalizePhone(phone);if(!validPhone(p))throw Error('Неверный номер');return `ACCLIMADD:${p}`; }
export function commandDel(phone) { const p=normalizePhone(phone);if(!validPhone(p))throw Error('Неверный номер');return `ACCLIMDEL:${p}`; }
export function commandBalanceCode(code) { if (!/^\*[0-9*#]{1,14}#$/.test(code) || code.length>16)throw Error('Неверный USSD-код');return `BALCODE:${code}`; }
export const ALLOWED_SMS = /^(?:START|STOP|STATUS|BALANCE|BALCODE\?|BALCODE:OFF|ACCLIMLIST|IMEI|TIME:(?:1[5-9]|[2-9]\d|1[01]\d|120)|ACCLIM(?:ADD|DEL)?:\+[0-9]{10,15}|BALCODE:\*[0-9*#]{1,14}#)$/;
export function isAllowedSms(command) { return typeof command==='string' && command.length<=50 && ALLOWED_SMS.test(command); }
// SAFE V2 BRIDGE: this PWA never sends the SMS body or recipient to Shortcuts.
// Only a constrained action code and a local vehicle slot are passed.
// IMPORTANT: Shortcuts independently owns and verifies its fixed numbers and
// fixed SMS text. PWA-side validation is UX only, not a security boundary.
export const ACTION_CODES=Object.freeze({
 START:'S',STOP:'O',STATUS:'Q',BALANCE:'B',CALL:'C',IMEI:'I',ACCLIMLIST:'L',TIME:'T'
});
export const MAX_LOCAL_SLOT=50;
export function actionToken(action,slot,minutes=null) {
 const n=Number(slot);
 if(!Number.isInteger(n)||n<1||n>MAX_LOCAL_SLOT)throw Error('Номер локального слота 1–50');
 const code=ACTION_CODES[action];
 if(!code)throw Error('Действие не разрешено локальным контроллером');
 if(action==='TIME'){
   const m=Number(minutes);
   if(!Number.isInteger(m)||m<15||m>120)throw Error('Время 15–120 минут');
   return `${n}|T|${m}`;
 }
 if(minutes!==null)throw Error('Для этого действия время не допускается');
 return `${n}|${code}`;
}
export function shortcutActionUrl(action,slot,minutes=null,name='Larin GSM'){
 const payload=actionToken(action,slot,minutes);
 if(typeof name!=='string'||!name.trim()||name.length>60)throw Error('Неверное имя локальной команды');
 return `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(payload)}`;
}
// Link content never contains phone numbers, master numbers, or literal SMS bodies.
// CALL is the cellular voice call action: only Apple Shortcuts knows the fixed destination.
// Caller must confirm since the module toggles heater state on authorized calls.
export function parseReply(body='') {
  const t=String(body).replace(/\r/g,'').trim();
  if(t.toUpperCase()==='OK') return {kind:'ok'};
  const errors={'DENIED':'Команда доступна только мастер-номеру','ERROR PHONE':'Неверный номер','ERROR MAX 3':'Уже добавлены три номера','UNKNOWN COMMAND':'Неизвестная команда','NOT FOUND':'Номер не найден','ALREADY EXISTS':'Номер уже добавлен','NO GSM NETWORK':'Нет сети GSM'};
  const key=t.toUpperCase();
  if(errors[key])return {kind:'error',reason:errors[key]};
  if(key.startsWith('ERROR TIME'))return {kind:'error',reason:'Время от 15 до 120 минут'};
  const h=/Heater\s*:\s*(ON|OFF)\b/i.exec(t);
  if (!h) {
    const m=/(-?\d+(?:[.,]\d{1,2})?)\s*(?:rub|rur|руб|₽)/i.exec(t);
    if (/^USSD\s*:|balans|баланс|balance/i.test(t))return {kind:'balance',rub:m?Number(m[1].replace(',','.')):null};
    return {kind:'other'};
  }
  const left=/Left\s*:\s*(\d{1,3})\s*min/i.exec(t);
  const tm=/Time\s*:\s*(\d{1,3})\s*min/i.exec(t);
  if(!left||!tm)return {kind:'invalid',reason:'Нет Left или Time'};
  const on=h[1].toUpperCase()==='ON',mins=Number(tm[1]),remaining=Number(left[1]);
  if(mins<1||mins>240||remaining>240||(on&&remaining>mins))return {kind:'invalid',reason:'Некорректное время'};
  const b=/Battery\s*:\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*V/i.exec(t);
  const voltage=b?Number(b[1].replace(',','.')):null;
  if(voltage!==null&&(voltage<5||voltage>18))return {kind:'invalid',reason:'Некорректное напряжение'};
  return {kind:'status',on,leftMinutes:on?remaining:0,timeMinutes:mins,battery:voltage,already:/already|уже/i.test(t),ignored:/old command ignored/i.test(t)};
}

// Optional direct-iOS mode: website code can read locally stored recipient.
// Sending still requires confirmation in native Messages or Phone. The SMS
// body query is commonly supported but not guaranteed by Apple's URL docs.
export function nativeSmsUrl(command,phone){
 const recipient=normalizePhone(phone);
 if(!validPhone(recipient))throw Error('Номер GSM START должен быть в формате +7...');
 const allowed=/^(?:START|STOP|STATUS|BALANCE|IMEI|ACCLIMLIST|TIME:(?:1[5-9]|[2-9]\d|1[01]\d|120))$/;
 if(typeof command!=='string'||!allowed.test(command))throw Error('Недопустимая SMS-команда');
 return 'sms:'+recipient+'&body='+encodeURIComponent(command);
}
// Officially documented iOS SMS URL supports recipient only, not a message body.
export function nativeSmsRecipientUrl(phone){
 const recipient=normalizePhone(phone);
 if(!validPhone(recipient))throw Error('Номер GSM START должен быть в формате +7...');
 return 'sms:'+recipient;
}
// Privileged commands use a separate exact whitelist. This only PREPARES
// a Messages draft; iOS still requires a user to review and send the SMS.
export function nativeAdminSmsUrl(command,phone){
 const recipient=normalizePhone(phone);
 if(!validPhone(recipient))throw Error('Номер GSM START должен быть в формате +7...');
 const allowed=/^(?:ACCLIM(?:ADD|DEL)?:\+[0-9]{10,15}|BALCODE:\*[0-9*#]{1,14}#|BALCODE\?|BALCODE:OFF)$/;
 if(typeof command!=='string'||command.length>50||!allowed.test(command))throw Error('Недопустимая административная SMS-команда');
 return 'sms:'+recipient+'&body='+encodeURIComponent(command);
}
export function nativeCallUrl(phone){
 const recipient=normalizePhone(phone);
 if(!validPhone(recipient))throw Error('Номер GSM START должен быть в формате +7...');
 return 'tel:'+recipient;
}
