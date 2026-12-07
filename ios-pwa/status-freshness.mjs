// Conservative local STATUS freshness checks. No network, SMS body, or sender stored.
// Exact same telemetry can also come from a genuinely new SMS. Accept matching
// values, but never claim the clipboard proves the message was newly received.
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
 // Two newly received SMS may have identical Heater/Left/Battery data.
 // Reject only a genuinely repeated receipt ID, if one is ever supplied.
 // The current unmarked Shortcuts clipboard workflow cannot verify recency.
 const receiptId=typeof status?.receiptId==='string'&&/^[a-z0-9_.:-]{8,80}$/i.test(status.receiptId)?status.receiptId:null;
 if(!receiptId)return false;
 return car?.lastStatus?.receiptId===receiptId||
  (Array.isArray(car?.recentReceiptIds)&&car.recentReceiptIds.includes(receiptId));
}
export function rememberStatusSignature(car,status){
 const entries=cleanHistory(car);
 const old=statusSignature(car?.lastStatus);
 const current=statusSignature(status);
 if(old&&!entries.includes(old))entries.push(old);
 if(current&&!entries.includes(current))entries.push(current);
 car.recentStatusSignatures=entries.slice(-STATUS_HISTORY_LIMIT);
 const receiptIds=Array.isArray(car.recentReceiptIds)?car.recentReceiptIds.slice(-STATUS_HISTORY_LIMIT):[];
 const oldReceiptId=car.lastStatus?.receiptId, id=status?.receiptId;
 for(const token of [oldReceiptId,id])if(typeof token==='string'&&/^[a-z0-9_.:-]{8,80}$/i.test(token)&&!receiptIds.includes(token))receiptIds.push(token);
 car.recentReceiptIds=receiptIds.slice(-STATUS_HISTORY_LIMIT);
}
export function statusIsRecent(status,now=Date.now()){
 return !!status&&status.kind==='status'&&Number.isFinite(status.at)&&Number.isFinite(now)&&
  now>=status.at&&now-status.at<STATUS_FRESH_MS;
}
