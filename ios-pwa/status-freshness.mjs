// Conservative local STATUS freshness checks. No network, SMS body, or sender stored.
// Exact same telemetry can also come from a genuinely new reply; reject it rather
// than treating recycled clipboard text as independently confirmed fresh evidence.
export const STATUS_FRESH_MS=10*60*1000;
export const STATUS_HISTORY_LIMIT=24;
export function statusSignature(status){
 if(!status||status.kind!=='status'||typeof status.on!=='boolean'||
    !Number.isInteger(status.leftMinutes)||!Number.isInteger(status.timeMinutes))return null;
 const battery=status.battery===null?'—':Number.isFinite(status.battery)?status.battery.toFixed(2):'invalid';
 return [status.on?'ON':'OFF',status.leftMinutes,status.timeMinutes,battery].join('|');
}
function cleanHistory(car){
 return Array.isArray(car?.recentStatusSignatures)?
  [...new Set(car.recentStatusSignatures.filter(x=>typeof x==='string'&&x.length<=80))].slice(-STATUS_HISTORY_LIMIT):[];
}
export function statusAlreadyProcessed(car,status){
 const sig=statusSignature(status);
 if(!sig)return false;
 return statusSignature(car?.lastStatus)===sig||cleanHistory(car).includes(sig);
}
export function rememberStatusSignature(car,status){
 const entries=cleanHistory(car);
 const old=statusSignature(car?.lastStatus);
 const current=statusSignature(status);
 if(old&&!entries.includes(old))entries.push(old);
 if(current&&!entries.includes(current))entries.push(current);
 car.recentStatusSignatures=entries.slice(-STATUS_HISTORY_LIMIT);
}
export function statusIsRecent(status,now=Date.now()){
 return !!status&&status.kind==='status'&&Number.isFinite(status.at)&&Number.isFinite(now)&&
  now>=status.at&&now-status.at<STATUS_FRESH_MS;
}
