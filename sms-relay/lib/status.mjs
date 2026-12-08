// Strictly parse the known GSM START reply. No SMS bodies are persisted.
export function normalizeNumber(value){
  const n=String(value??'').replace(/[\s()\-]/g,'');
  return /^\+\d{10,15}$/.test(n)?n:null;
}
export function parseStatusSms(message){
  if(typeof message!=='string'||message.length>1500||message.length<25)return null;
  if(!/^LARIN COLD(?:\r?\n)/i.test(message.trim()))return null;
  const heater=/^Heater:\s*(ON|OFF)\s*$/im.exec(message);
  const left=/^Left:\s*(\d{1,3})\s*min\s*$/im.exec(message);
  const battery=/^Battery:\s*(\d{1,2}(?:\.\d)?)\s*V\s*$/im.exec(message);
  const time=/^Time:\s*(\d{1,3})\s*min\s*$/im.exec(message);
  if(!heater||!left||!battery||!time)return null;
  const leftMinutes=Number(left[1]),batteryV=Number(battery[1]),timeMinutes=Number(time[1]);
  if(!Number.isInteger(leftMinutes)||leftMinutes>120||!(batteryV>=5&&batteryV<=30)||!Number.isInteger(timeMinutes)||timeMinutes<15||timeMinutes>120)return null;
  return {on:heater[1].toUpperCase()==='ON',leftMinutes,battery:batteryV,timeMinutes};
}
