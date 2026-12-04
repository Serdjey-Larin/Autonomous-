/* Ported from Autonomous-/gsm_updates/lib/protocol.dart and reply_parser.dart.
   Keep exact wire strings; firmware behaviour must still be verified on hardware. */
export const COMMANDS = Object.freeze({
  START:'START', STOP:'STOP', STATUS:'STATUS', BALANCE:'BALANCE',
  BALCODE_QUERY:'BALCODE?', BALCODE_OFF:'BALCODE:OFF', USERS:'ACCLIMLIST', IMEI:'IMEI'
});
export function normalizePhone(raw='') { return String(raw).replace(/[\s()\-]/g,''); }
export function validPhone(raw='') { return /^\+[0-9]{10,15}$/.test(normalizePhone(raw)); }
export function commandTime(n) { const m = Number(n); if (!Number.isInteger(m) || m<15 || m>120) throw Error('Время от 15 до 120 минут'); return `TIME:${m}`; }
export function commandMaster(phone) { const p=normalizePhone(phone);if(!validPhone(p))throw Error('Номер должен быть в формате +7…');return `ACCLIM:${p}`; }
export function commandAdd(phone) { const p=normalizePhone(phone);if(!validPhone(p))throw Error('Неверный номер');return `ACCLIMADD:${p}`; }
export function commandDel(phone) { const p=normalizePhone(phone);if(!validPhone(p))throw Error('Неверный номер');return `ACCLIMDEL:${p}`; }
export function commandBalanceCode(code) { if (!/^\*[0-9*#]{1,14}#$/.test(code) || code.length>16)throw Error('Неверный USSD-код');return `BALCODE:${code}`; }
export const ALLOWED_SMS = /^(?:START|STOP|STATUS|BALANCE|BALCODE\?|BALCODE:OFF|ACCLIMLIST|IMEI|TIME:(?:1[5-9]|[2-9]\d|1[01]\d|120)|ACCLIM(?:ADD|DEL)?:\+[0-9]{10,15}|BALCODE:\*[0-9*#]{1,14}#)$/;
export function isAllowedSms(command) { return typeof command==='string' && command.length<=50 && ALLOWED_SMS.test(command); }
export function shortcutUrl(command, phone, name='LARIN GSM') {
  const p=normalizePhone(phone);
  if (!isAllowedSms(command) || !validPhone(p))throw Error('Недопустимая команда или номер');
  const data=`${command}|${p}`;
  return `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(data)}`;
}
export function smsHref(phone) { const p=normalizePhone(phone);if(!validPhone(p))throw Error('Неверный номер');return `sms:${p}`; }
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