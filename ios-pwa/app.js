import {actionToken,shortcutActionUrl,MAX_LOCAL_SLOT,parseReply,normalizePhone,validPhone,carForStatusSender,nativeSmsUrl,nativeAdminSmsUrl,nativeSmsRecipientUrl,nativeCallUrl,commandAdd,commandDel,commandMaster,commandBalanceCode,isAllowedSms} from './protocol.mjs';
import {statusAlreadyProcessed,rememberStatusSignature,statusIsRecent} from './status-freshness.mjs';

const $=id=>document.getElementById(id);
const STORE='larin_gsm_ios_pwa_v1';
const SHORTCUT_NAME='Larin GSM';
const APP_VERSION='0.5.30';
const UI_THEME_STORE='larin_gsm_ios_theme_v1';
let uiThemeChoice='system';
function resolveUiTheme(choice){
 if(choice==='dark'||choice==='light')return choice;
 return window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
}
function applyUiTheme(){
 document.body.dataset.uiMode=resolveUiTheme(uiThemeChoice);
 document.body.dataset.uiTheme=uiThemeChoice;
 document.querySelectorAll('[data-ui-choice]').forEach(button=>{
  const selected=button.dataset.uiChoice===uiThemeChoice;
  button.setAttribute('aria-pressed',selected?'true':'false');
 });
}
function loadUiTheme(){
 try{
  const saved=localStorage.getItem(UI_THEME_STORE);
  if(['light','dark','system'].includes(saved))uiThemeChoice=saved;
 }catch(_){}
 applyUiTheme();
}
function chooseUiTheme(choice){
 if(!['light','dark','system'].includes(choice))return;
 uiThemeChoice=choice;
 try{localStorage.setItem(UI_THEME_STORE,choice)}catch(_){toast('Не удалось сохранить тему на iPhone.');}
 applyUiTheme();
}
const RELAY_SETTINGS_KEY='larin_gsm_relay_pilot_v1';
const RELAY_LAST_ID_KEY='larin_gsm_relay_pilot_last_id_v1';
let relayPilot={enabled:false,url:'',readKey:'',carId:''};
let relayBusy=false;
function validRelayUrl(text){
 try{
  const u=new URL(String(text||''));
  return u.protocol==='https:'&&(/^[a-z0-9-]+\.netlify\.app$/i.test(u.hostname)||
    /^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/i.test(u.hostname))&&
    u.pathname==='/api/status'&&!u.search&&!u.hash?u.href:null;
 }catch(_){return null}
}
function loadRelayPilot(){
 try{
  const v=JSON.parse(localStorage.getItem(RELAY_SETTINGS_KEY)||'null');
  if(v&&v.enabled===true&&validRelayUrl(v.url)&&/^[A-Za-z0-9._~+\/-]{32,160}$/.test(v.readKey||'')&&
     data.cars.some(c=>c.id===v.carId))relayPilot={enabled:true,url:v.url,readKey:v.readKey,carId:v.carId};
 }catch(_){}
}
function relayIndicator(msg){
 const el=$('relayPilotStatus');
 if(el)el.textContent=msg;
}
function renderRelayPilotSettings(){
 const url=$('relayPilotUrl'),key=$('relayPilotReadKey'),notice=$('relayPilotStatus');
 if(!url||!key||!notice)return;
 url.value=relayPilot.url||'';
 key.value=relayPilot.readKey||'';
 relayIndicator(relayPilot.enabled?'Включён для текущего тестового автомобиля. Следующая проверка — после STATUS.':'Отключено. Настройки не используются.');
}
function saveRelayPilot(){
 const car=activeCar();if(!car){relayIndicator('Сначала выбери автомобиль.');return;}
 const url=validRelayUrl($('relayPilotUrl').value);
 const key=$('relayPilotReadKey').value.trim();
 if(!url||!(/^[A-Za-z0-9._~+\/-]{32,160}$/.test(key))){
  relayIndicator('Укажи HTTPS-адрес /api/status на Cloudflare Workers или Netlify и ключ чтения не короче 32 символов.');
  return;
 }
 relayPilot={enabled:true,url,readKey:key,carId:car.id};
 try{localStorage.setItem(RELAY_SETTINGS_KEY,JSON.stringify(relayPilot))}catch(_){relayIndicator('Не удалось сохранить тестовые настройки');return;}
 relayIndicator('Сохранено. Отправь STATUS из приложения, затем дождись ответного SMS.');
}
function disableRelayPilot(){
 relayPilot={enabled:false,url:'',readKey:'',carId:''};
 try{localStorage.removeItem(RELAY_SETTINGS_KEY);localStorage.removeItem(RELAY_LAST_ID_KEY)}catch(_){}
 $('relayPilotUrl').value='';$('relayPilotReadKey').value='';
 relayIndicator('Серверный тест отключён. Обычные SMS продолжают работать.');
}
async function pollRelayPilot(){
 if(!relayPilot.enabled||relayBusy||document.hidden)return;
 const pending=getSmsResponseExpected();
 if(!pending||pending.carId!==relayPilot.carId)return;
 const car=data.cars.find(c=>c.id===pending.carId&&c.slot===pending.slot);
 if(!car)return;
 relayBusy=true;
 try{
  const res=await fetch(relayPilot.url,{method:'GET',headers:{Authorization:'Bearer '+relayPilot.readKey},cache:'no-store',mode:'cors'});
  if(res.status===204)return;
  if(!res.ok){relayIndicator('Сервер не ответил: HTTP '+res.status);return;}
  const item=await res.json();
  if(!item||typeof item.id!=='string'||!/^[0-9a-f-]{36}$/i.test(item.id)||
     typeof item.on!=='boolean'||!Number.isInteger(item.leftMinutes)||item.leftMinutes<0||item.leftMinutes>120||
     !Number.isFinite(item.battery)||item.battery<5||item.battery>30||
     !Number.isInteger(item.timeMinutes)||item.timeMinutes<15||item.timeMinutes>120||
     !Number.isFinite(item.receivedAt)){relayIndicator('Сервер вернул неверный формат STATUS.');return;}
  const lastId=localStorage.getItem(RELAY_LAST_ID_KEY);
  if(lastId===item.id)return;
  const now=Date.now();
  // Only process a new server receipt corresponding to a local outgoing SMS request.
  if(item.receivedAt<pending.at-5000||item.receivedAt>now+30000||now-item.receivedAt>5*60*1000)return;
  const parsed={kind:'status',on:item.on,leftMinutes:item.leftMinutes,timeMinutes:item.timeMinutes,battery:item.battery,receiptId:item.id};
  if(rejectRepeatedStatus(car,parsed))return;
  rememberStatusSignature(car,parsed);
  car.lastDuplicateAttemptAt=null;
  car.lastStatus={...parsed,at:now,source:'server_relay_unverified'};
  car.estimateUntil=parsed.on?now+parsed.leftMinutes*60000:null;
  car.requested=null;car.requestedAt=null;
  clearSmsResponseExpected();
  try{localStorage.setItem(RELAY_LAST_ID_KEY,item.id)}catch(_){}
  log('STATUS получен через тестовый сервер','Текст SMS на сервере не хранится; отправка SMS и источник не подтверждены криптографически.',car);
  persist();
  if(data.selected===car.id)renderHome();
  relayIndicator('Получен новый STATUS: '+dateLabel(now)+'.');
  toast('STATUS обновлён через сервер: '+item.battery.toFixed(1)+' В');
 }catch(_){relayIndicator('Нет связи с сервером. SMS-управление продолжает работать.');}
 finally{relayBusy=false;}
}
const DIRECT_STORE='larin_gsm_ios_direct_v1';
let directSettings={mode:'direct',numbers:{}};
let directEditorOpen=false;
let latestVersion=null;
let updateBusy=false;
let data={version:2,cars:[],selected:null,history:[]};
let toastTimer;
const LINK_DIAG_STORE='larin_gsm_ios_linkdiag_v1';
let linkDiag={opened:'Ещё не проверено',openedAt:null,result:'Ответ по ссылке пока не получен',resultAt:null};
let lastLinkSeenAt=0;
const SMS_RESPONSE_PENDING_KEY='larin_gsm_ios_sms_response_pending_v1';
const SMS_RESPONSE_WINDOW_MS=5*60*1000;

// iOS does not tell the PWA whether a prepared SMS was actually sent.
// Only record a recent response request initiated by this installation.
function markSmsResponseExpected(car,cmd){
 if(cmd==='CALL')return;
 // Only heater-control commands and STATUS can produce a heater STATUS gate.
 // BALANCE, IMEI, ACCLIM*, BALCODE* reply differently.
 if(!/^(?:START|STOP|STATUS|TIME:(?:1[5-9]|[2-9]\d|1[01]\d|120))$/.test(cmd))return;
 try{localStorage.setItem(SMS_RESPONSE_PENDING_KEY,JSON.stringify({
  carId:car.id,slot:car.slot,at:Date.now(),cmd
 }))}catch(_){}
}
function clearSmsResponseExpected(){
 try{localStorage.removeItem(SMS_RESPONSE_PENDING_KEY)}catch(_){}
}
function getSmsResponseExpected(){
 try{
  const v=JSON.parse(localStorage.getItem(SMS_RESPONSE_PENDING_KEY)||'null');
  const elapsed=Date.now()-v?.at;
  if(!v||!Number.isFinite(elapsed)||elapsed<0||elapsed>SMS_RESPONSE_WINDOW_MS||
     !Number.isInteger(v.slot)||typeof v.carId!=='string'||
     !data.cars.some(c=>c.id===v.carId&&c.slot===v.slot)){
   clearSmsResponseExpected();return null;
  }
  return v;
 }catch(_){clearSmsResponseExpected();return null;}
}

try{
 const saved=JSON.parse(localStorage.getItem(LINK_DIAG_STORE)||'null');
 if(saved&&typeof saved.opened==='string'&&typeof saved.result==='string'){
  linkDiag={
   opened:saved.opened.slice(0,120),openedAt:Number.isFinite(saved.openedAt)?saved.openedAt:null,
   result:saved.result.slice(0,120),resultAt:Number.isFinite(saved.resultAt)?saved.resultAt:null
  };
 }
}catch(_){}
// No full-screen STATUS gate: launch the regular Home screen after an SMS.
// A deep-link reply is imported only when its parameters arrive and match a recent request.
function renderLinkDiagnostics(){
 const field=$('linkDiagnostic');if(!field)return;
 const stamp=at=>Number.isFinite(at)?dateLabel(at):'—';
 field.textContent='Открытие ('+stamp(linkDiag.openedAt)+'): '+linkDiag.opened+'\nОбработка ('+stamp(linkDiag.resultAt)+'): '+linkDiag.result;
}
function recordLinkDiagnostic(kind,message){
 // Store only fixed, non-sensitive observations. Never persist URLs, sender or SMS text.
 if(kind!=='opened'&&kind!=='result')return;
 linkDiag[kind]=message;
 linkDiag[kind+'At']=Date.now();
 try{localStorage.setItem(LINK_DIAG_STORE,JSON.stringify(linkDiag))}catch(_){}
 renderLinkDiagnostics();
}
const dateLabel=at=>new Date(at).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const id=()=>globalThis.crypto?.randomUUID?.()||('car-'+Date.now()+'-'+Math.random().toString(36).slice(2,8));
const activeCar=()=>data.cars.find(c=>c.id===data.selected)||null;

// Independent per-installed-web-app database. Safari and home-screen app can use separate storage.
let dbPromise;
function openDb(){
 if(!('indexedDB' in window))return Promise.reject(Error('IndexedDB недоступна'));
 if(dbPromise)return dbPromise;
 dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open('larin-gsm-ios',1);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('settings'))req.result.createObjectStore('settings')};
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
 return dbPromise;
}
async function dbRead(){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction('settings','readonly');const req=tx.objectStore('settings').get(STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});}
async function dbWrite(value){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction('settings','readwrite');tx.objectStore('settings').put(value,STORE);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)});}
function normalizedData(raw){
 if(!raw||typeof raw!=='object')return null;
 const cars=[],slots=new Set();
 const rawCars=Array.isArray(raw.cars)?raw.cars.slice(0,50):[];
 for(const item of rawCars){
  if(!item||typeof item.name!=='string'||!item.name.trim()||item.name.length>80)continue;
  const requestedSlot=Number(item.slot);
  let slot=Number.isInteger(requestedSlot)&&requestedSlot>=1&&requestedSlot<=MAX_LOCAL_SLOT?requestedSlot:0;
  if(!slot||slots.has(slot))slot=Array.from({length:MAX_LOCAL_SLOT},(_,i)=>i+1).find(n=>!slots.has(n));
  if(!slot)continue;
  slots.add(slot);
  const oldHasRecipient=Object.hasOwn(item,'number')||Object.hasOwn(item,'owner');
  cars.push({
   id:typeof item.id==='string'&&item.id.length<100?item.id:id(),
   name:item.name.trim(),slot,
   // A previous PWA version stored phone numbers in its database.
   // Migrated cars are NEVER automatically paired; fixed numbers must be set
   // independently in Apple Shortcuts first.
   paired:!oldHasRecipient&&item.paired===true,
   duration:Number.isInteger(Number(item.duration))&&Number(item.duration)>=15&&Number(item.duration)<=120?Number(item.duration):30,
   estimateUntil:!oldHasRecipient&&Number.isFinite(item.estimateUntil)?item.estimateUntil:null,
   lastStatus:!oldHasRecipient&&item.lastStatus&&typeof item.lastStatus==='object'&&item.lastStatus.kind==='status'?item.lastStatus:null,
   recentStatusSignatures:!oldHasRecipient&&Array.isArray(item.recentStatusSignatures)?item.recentStatusSignatures.filter(x=>typeof x==='string'&&x.length<=80).slice(-24):[],
   lastDuplicateAttemptAt:null, // Clear obsolete 0.4.0–0.4.2 duplicate warning on upgrade.
   requested:!oldHasRecipient&&typeof item.requested==='string'?item.requested:null,
   requestedAt:!oldHasRecipient&&Number.isFinite(item.requestedAt)?item.requestedAt:null,
   balanceRub:!oldHasRecipient&&Number.isFinite(item.balanceRub)&&item.balanceRub>=0&&item.balanceRub<1000000?item.balanceRub:null,
   balanceText:!oldHasRecipient&&typeof item.balanceText==='string'?item.balanceText.slice(0,180):null,
   balanceAt:!oldHasRecipient&&Number.isFinite(item.balanceAt)?item.balanceAt:null
  });
 }
 const selected=cars.find(c=>c.id===raw.selected)?.id||cars[0]?.id||null;
 const history=Array.isArray(raw.history)?raw.history.slice(0,150).filter(h=>h&&typeof h.action==='string'&&Number.isFinite(h.at)).map(h=>({at:h.at,car:String(h.car||'').slice(0,90),action:h.action.slice(0,70),note:String(h.note||'').slice(0,170)})):[];
 return {version:2,cars,selected,history};
}
async function loadData(){try{const v=await dbRead();const s=normalizedData(v);if(s){data=s;return;}}catch(e){console.info('iOS PWA DB fallback');}
 try{const v=JSON.parse(localStorage.getItem(STORE)||'null');const s=normalizedData(v);if(s)data=s;}catch(e){console.info('No local cache');}}
let pendingSave=Promise.resolve();
function persist(){const snapshot=JSON.parse(JSON.stringify(data));pendingSave=pendingSave.catch(()=>{}).then(async()=>{try{await dbWrite(snapshot);try{localStorage.removeItem(STORE)}catch(_){}}catch(e){try{localStorage.setItem(STORE,JSON.stringify(snapshot))}catch(err){toast('Память устройства недоступна. Сделай экспорт настроек.')}}});return pendingSave;}
function toast(message){const t=$('toast');t.textContent=message;t.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('visible'),3600);}
function log(action,note='',car=activeCar()){data.history.unshift({at:Date.now(),car:car?.name||'Не выбран',action,note});data.history=data.history.slice(0,150);persist();}
function nav(page){for(const p of document.querySelectorAll('.page'))p.classList.toggle('active',p.id==='page'+page);for(const b of document.querySelectorAll('.navitem'))b.classList.toggle('active',b.dataset.page===page);window.scrollTo(0,0);if(page==='Cars')renderCars();if(page==='History')renderHistory();if(page==='Settings')renderSettings();if(page==='Home')renderHome();}
function openModal(html){$('dialogBody').innerHTML=html;$('modalBackdrop').hidden=false;document.body.style.overflow='hidden';}
function closeModal(){$('modalBackdrop').hidden=true;document.body.style.overflow='';document.body.classList.remove('as-sheet-open','admin-compact-open','garage-editor-open','first-master-open');}
function ask(title,body,yesLabel,yesAction){openModal(`<h2>${esc(title)}</h2><p>${esc(body)}</p><div class="dialog-actions"><button class="modalbtn" id="askNo">Отмена</button><button class="modalbtn danger" id="askYes">${esc(yesLabel)}</button></div>`);$('askNo').onclick=closeModal;$('askYes').onclick=()=>{closeModal();yesAction()};}

function loadDirectSettings(){
 try{
  const v=JSON.parse(localStorage.getItem(DIRECT_STORE)||'null');
  if(!v||typeof v!=='object')return;
  const numbers={};
  if(v.numbers&&typeof v.numbers==='object'&&!Array.isArray(v.numbers)){
   for(const [slot,phone] of Object.entries(v.numbers)){
    const n=Number(slot),p=normalizePhone(phone);
    if(Number.isInteger(n)&&n>=1&&n<=MAX_LOCAL_SLOT&&validPhone(p))numbers[n]=p;
   }
  }
  directSettings={mode:v.mode==='direct'?'direct':'shortcuts',numbers};
 }catch(_){}
}
function saveDirectSettings(){
 try{localStorage.setItem(DIRECT_STORE,JSON.stringify(directSettings));return true;}
 catch(_){toast('Не удалось сохранить прямой номер. Проверь доступность памяти.');return false;}
}
function selectedDirectNumber(c=activeCar()){
 return c ? String(directSettings.numbers[c.slot]||'') : '';
}

function requireCar(){
 const c=activeCar();
 if(!c){nav('Cars');toast('Сначала добавь автомобиль');return null;}
 if(directSettings.mode==='direct'){
  if(!validPhone(selectedDirectNumber(c))){editCar(c.id);toast('Сохрани номер SIM-карты модуля для этого автомобиля');return null;}
 }else if(!c.paired){nav('Cars');toast('Закрепи номер слота в Apple «Командах»');return null;}
 return c;
}
// Command actions bypass the full-screen web prompt. The trusted local Shortcut
// independently validates slot, recipient and message, and shows confirmation.
// Android parity: built-in commands and recipients, but iOS must ask the user to
// send the SMS in Messages. Never represent a draft or an outgoing call as success.
function recordPreparedAction(car,cmd){
 // Balance, STATUS and diagnostics do not change heater output or invalidate
 // the last available heater state. Only heater-affecting drafts need a fresh STATUS.
 const affectsHeater=cmd==='START'||cmd==='STOP'||cmd==='CALL'||cmd.startsWith('TIME:');
 if(affectsHeater){
  car.requested=cmd;
  car.requestedAt=Date.now();
  car.estimateUntil=null;
 }
 persist();renderHome();
}
function showSmsComposer(car,cmd){
 const phone=selectedDirectNumber(car);
 if(!validPhone(phone)){editCar(car.id);return;}
 // All phone numbers and SMS commands are HTML escaped before insertion.
 openModal('<div class="eyebrow">SMS · GSM START</div>'+
  '<h2>Подготовить SMS</h2>'+
  '<p>Автомобиль: <strong>'+esc(car.name)+'</strong></p>'+
  '<p>Получатель: <strong>'+esc(phone)+'</strong></p>'+
  '<label for="smsDraftBody">Готовая команда</label>'+
  '<textarea id="smsDraftBody" rows="2" readonly spellcheck="false">'+esc(cmd)+'</textarea>'+
  '<p class="hint">iOS может не вставить текст автоматически. Проверь номер, команду и самостоятельно нажми «Отправить».</p>'+
  '<button class="modalbtn strong full" type="button" id="smsOpenPrefilled">Открыть SMS с готовым текстом</button>'+
  '<button class="modalbtn full" type="button" id="smsCopyText">1. Скопировать команду</button>'+
  '<button class="modalbtn full" type="button" id="smsRecipientOpen">2. Открыть переписку с модулем</button>'+
  '<p class="hint">Если первое открытие показывает пустое SMS, нажми «Скопировать команду», затем «Открыть переписку» и вставь текст. Этот способ работает без Apple «Команд».</p>');
 $('smsOpenPrefilled').onclick=()=>{
  const goUrl=/^(?:ACCLIM|BALCODE)/.test(cmd)?nativeAdminSmsUrl(cmd,selectedDirectNumber(car)):nativeSmsUrl(cmd,selectedDirectNumber(car));
  markSmsResponseExpected(car,cmd);
  recordPreparedAction(car,cmd);
  log('SMS подготовлено', 'Слот '+car.slot+' · '+cmd+' · отправка не подтверждена',car);
  closeModal();
  window.location.href=goUrl;
 };
 $('smsCopyText').onclick=async()=>{
  const input=$('smsDraftBody');
  try{
   if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
   await navigator.clipboard.writeText(cmd);
   toast('Команда скопирована. Теперь открой переписку и вставь её.');
  }catch(_){
   input.focus();input.select();
   toast('Выделен текст. Используй системное меню «Копировать».');
  }
 };
 $('smsRecipientOpen').onclick=()=>{
  const goUrl=nativeSmsRecipientUrl(selectedDirectNumber(car));
  markSmsResponseExpected(car,cmd);
  recordPreparedAction(car,cmd);
  log('Открыта переписка', 'Слот '+car.slot+' · команда '+cmd+' подготовлена, отправка не подтверждена',car);
  closeModal();
  window.location.href=goUrl;
 };
}
// Home-screen BALANCE: exactly one tap opens native Messages with the selected
// module as recipient and BALANCE as the draft. No intermediate PWA dialog.
// Safari/iOS may ignore the SMS body parameter; actual sending is always manual.
function openHomeBalanceSms(){
 const car=activeCar();
 if(!car){nav('Cars');toast('Сначала добавь автомобиль');return;}
 if(directSettings.mode!=='direct'){
  nav('Settings');
  toast('Для открытия SMS напрямую включи «Сразу в Сообщения» и сохрани номер модуля.');
  return;
 }
 const phone=selectedDirectNumber(car);
 if(!validPhone(phone)){
  editCar(car.id);
  toast('Укажи номер SIM-карты GSM START для этого автомобиля.');
  return;
 }
 try{
  const goUrl=nativeSmsUrl('BALANCE',phone);
  log('Запрос баланса подготовлен','Слот '+car.slot+' · BALANCE · отправка не подтверждена',car);
  // Stay inside the original tap so iOS will honor the sms: URL handoff.
  window.location.href=goUrl;
 }catch(error){toast(error.message||'Не удалось открыть «Сообщения».');}
}
// The Home STATUS tile behaves exactly like BALANCE and TIME: one tap opens
// Messages with the selected module and STATUS already requested as SMS body.
// Native iOS may omit the body; user must verify and tap Send themselves.
function openHomeStatusSms(){
 const car=activeCar();
 if(!car){nav('Cars');toast('Сначала добавь автомобиль');return;}
 if(directSettings.mode!=='direct'){
  // Preserve the explicitly selected advanced Apple Shortcuts transport.
  prepareCommand('STATUS');
  return;
 }
 const phone=selectedDirectNumber(car);
 if(!validPhone(phone)){
  editCar(car.id);
  toast('Укажи номер SIM-карты GSM START для этого автомобиля.');
  return;
 }
 try{
  const goUrl=nativeSmsUrl('STATUS',phone);
  // Remember the outgoing STATUS request so a valid deep-link reply may update this car.
  markSmsResponseExpected(car,'STATUS');
  log('STATUS подготовлен','Слот '+car.slot+' · STATUS · отправка не подтверждена',car);
  // No await or intermediate modal: iOS navigation stays in the user tap.
  window.location.href=goUrl;
 }catch(error){toast(error.message||'Не удалось открыть «Сообщения».');}
}
function prepareCommand(cmd){
 const c=requireCar();if(!c)return;
 const action=cmd.startsWith('TIME:')?'TIME':cmd;
 const minutes=action==='TIME'?Number(cmd.slice(5)):null;
 let goUrl;
 try{
  actionToken(action,c.slot,minutes);
  if(directSettings.mode==='direct'){
   if(action==='CALL'){
    const phone=selectedDirectNumber(c);
    // A GSM call TOGGLES heater state and cannot replace a known START.
    ask('Подтвердить звонок','Модуль '+phone+'. Звонок ПЕРЕКЛЮЧАЕТ состояние отопителя: включённый выключится, выключенный включится. Проверь STATUS перед звонком.','Позвонить',()=>{
     recordPreparedAction(c,'CALL');
     log('Открыт телефон','Вызов '+phone+' · соединение и переключение не подтверждены',c);
     window.location.href=nativeCallUrl(phone);
    });
    return;
   }
   if(action==='START'||action==='STOP'){
    // Same one-tap native SMS flow as Home STATUS / Balance / duration.
    // The device recipient is validated by requireCar() and nativeSmsUrl().
    // A prepared draft is not proof of sending or heater-state change.
    const smsUrl=nativeSmsUrl(action,selectedDirectNumber(c));
    markSmsResponseExpected(c,action);
    recordPreparedAction(c,action);
    log('Управление отопителем подготовлено','Слот '+c.slot+' · '+action+' · отправка не подтверждена',c);
    // Keep this inside the trusted tap: do not show a PWA modal or await.
    window.location.href=smsUrl;
    return;
   }
   showSmsComposer(c,cmd);
   return;
  }
  goUrl=shortcutActionUrl(action,c.slot,minutes,SHORTCUT_NAME);
 }catch(e){toast(e.message||'Запрещённое действие');return;}
 markSmsResponseExpected(c,cmd);
 recordPreparedAction(c,cmd);
 log('Открыта локальная команда',`Слот ${c.slot}; действие ${action}; отправка не подтверждена`,c);
 // Shortcut mode remains a direct native URL on the original user gesture.
 window.location.href=goUrl;
}
function rejectRepeatedStatus(car,parsed){
 if(!statusAlreadyProcessed(car,parsed))return false;
 car.lastDuplicateAttemptAt=Date.now();
 clearSmsResponseExpected();
 log('Повтор STATUS отклонён','Содержимое совпало с обработанным ранее ответом. Время статуса не обновлено.',car);
 renderHome();
 toast('Этот STATUS уже обработан. Дата обновления не изменилась.');
 return true;
}

function renderHome(){const c=activeCar();$('homeCarName').textContent=c?.name||'Добавьте автомобиль';$('homeCarNumber').textContent=c?(directSettings.mode==='direct'?'Прямое SMS (локально)':'Слот '+c.slot+' · номер в Apple «Командах»'):'У каждого владельца свои локальные настройки';$('durationLabel').textContent=(c?.duration||60)+' минут';$('syncDuration').textContent='Отправить время в модуль · TIME:'+(c?.duration||60);
 for(const b of document.querySelectorAll('[data-action]'))b.disabled=!c;
 for(const x of ['minusDuration','plusDuration','syncDuration'])$(x).disabled=!c;
 document.querySelectorAll('[data-duration]').forEach(button=>{
  const selected=!!c&&Number(button.dataset.duration)===c.duration;
  button.classList.toggle('active',selected);
  button.setAttribute('aria-pressed',selected?'true':'false');
  button.disabled=!c;
 });
 $('balanceValue').textContent=Number.isFinite(c?.balanceRub)?c.balanceRub.toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽':'— ₽';
 $('balanceSubtext').textContent=c?.balanceAt?'Введено '+dateLabel(c.balanceAt)+' · из SMS':'Нет данных · запросить SMS';
 updateCountdown();
}
function updateCountdown(){const c=activeCar();const d=c?.duration||60;const elapsed=Number.isFinite(c?.estimateUntil)?Math.max(0,Math.ceil((c.estimateUntil-Date.now())/1000)):0;
 const sec=elapsed||(!c?.requested&&c?.lastStatus?.on?Math.max(0,Math.ceil((c.lastStatus.at+c.lastStatus.leftMinutes*60000-Date.now())/1000)):0);
 // Android control shows 00:00 when stopped/expired. Never present
 // the configured runtime as if it were a confirmed remaining time.
 const shown=sec>0?sec:0;
 $('timeRemaining').textContent=`${String(Math.floor(shown/60)).padStart(2,'0')}:${String(shown%60).padStart(2,'0')}`;
 $('ringTotal').textContent='из '+d+' мин';
 const timedOut=!!c?.lastStatus?.on&&shown===0;
 $('ringStatusLabel').textContent=!c?'НЕТ АВТО':c.requested?'ЖДЁМ STATUS':!c.lastStatus?'НЕТ ДАННЫХ':timedOut?'ВРЕМЯ ИСТЕКЛО':shown>0?'ОСТАЛОСЬ':'ВЫКЛЮЧЕН';
 const percent=sec?Math.min(100,Math.max(0,(sec/(d*60))*100)):0;
 $('progressRing').style.setProperty('--progress',percent.toFixed(2));
 // Identical progress for the emerald rounded arc and its subtle inner shine.
 // SVG normalized pathLength=100 means 31 of 60 minutes paints ~51.7% of the ring.
 const dash=percent.toFixed(2)+' 100';
 for(const id of ['progressArc','progressArcShine']){
  const segment=$(id);
  segment.style.strokeDasharray=dash;
  segment.style.opacity=percent>0?'1':'0';
 }
 const linked=directSettings.mode==='direct'?validPhone(selectedDirectNumber(c)):!!c?.paired;
 const fresh=statusIsRecent(c?.lastStatus);
 const state=$('currentState');state.className='state';
 let text='Нет данных от модуля';let warning='Ожидаемое время не означает подтверждение работы отопителя.';
 if(c&&!linked){text='Номер модуля не настроен';warning=directSettings.mode==='direct'?'Открой настройки автомобиля и введи номер SIM-карты.':'Закрепи номер в Apple «Командах».';}
 if(fresh&&linked){
   const s=c.lastStatus;
   const isAfterAction=c.requestedAt&&c.requestedAt>s.at;
   if(!isAfterAction){state.classList.add(s.on?'on':'off');text=s.on?'STATUS: выход включён':'STATUS: выход выключен';warning=s.source==='server_relay_unverified'?'STATUS передан через тестовый сервер. Отправитель проверен сервером по настроенному номеру, но подлинность SMS криптографически не доказана.':s.source==='shortcut_link_unverified'?'STATUS передан из Apple «Команд». Отправитель не проверен.':'Данные вставлены из SMS. Время получения и отправитель не проверены приложением; для актуальной проверки запрашивай новый STATUS.';}
   else{text=`Команда ${c.requested} подготовлена · нет нового STATUS`;warning='Последнее введённое состояние устарело после новой команды.';}
 }else if(c?.requested&&linked){text=`${c.requested} · ${c.requested==='CALL'?'звонок':'SMS'} подготовлено`;warning='Факт отправки и выполнение не проверены. Запроси новый STATUS.';}
 if(c?.lastStatus&&!fresh&&!c.requested&&linked){
   text='Данные от '+dateLabel(c.lastStatus.at)+' устарели · обновите состояние';
   warning='Дата показывает время ввода STATUS, а не подтверждённое время получения SMS.';
 }
 if(c?.lastDuplicateAttemptAt&&(!c?.lastStatus||c.lastDuplicateAttemptAt>c.lastStatus.at)&&linked){
   state.className='state';
   text='Повтор STATUS · проверь SMS';
   warning='Метка получения SMS уже использовалась. Совпадающие показания сами по себе не считаются повтором.';
 }
 if(!c){text='Добавьте автомобиль';warning='Сначала добавь автомобиль и укажи номер SIM-карты GSM START.';}
 $('stateText').textContent=text;$('warningText').textContent=warning;
 $('lastConfirmed').textContent=c?.lastStatus?'Введено '+dateLabel(c.lastStatus.at)+(fresh?'':' · устарело'):'Нет данных SMS';
 $('batteryValue').textContent=c?.lastStatus?.battery==null?'— В':c.lastStatus.battery.toFixed(1).replace('.',',')+' В';
}
function changeDuration(diff){const c=requireCar();if(!c)return;const next=Math.min(120,Math.max(15,c.duration+diff));if(next===c.duration)return;c.duration=next;persist();renderHome();toast('Изменено локально. Для модуля отправь TIME:'+next);}
function selectDurationAndSend(minutes){
 const c=requireCar();if(!c)return;
 if(![15,30,45,60,90,120].includes(minutes))return;
 const command='TIME:'+minutes;
 // Each duration tile should act like Home > Balance: directly open Messages.
 // In protected Shortcuts mode retain the existing command flow.
 if(directSettings.mode==='direct'){
  const phone=selectedDirectNumber(c);
  if(!validPhone(phone)){editCar(c.id);toast('Укажи номер SIM-карты модуля.');return;}
  try{
   actionToken('TIME',c.slot,minutes);
   const goUrl=nativeSmsUrl(command,phone);
   c.duration=minutes;
   markSmsResponseExpected(c,command);
   recordPreparedAction(c,command);
   log('Время прогрева подготовлено','Слот '+c.slot+' · '+command+' · отправка не подтверждена',c);
   // Do not await before iOS SMS handoff; sends are user-confirmed in Messages.
   window.location.href=goUrl;
  }catch(error){toast(error.message||'Не удалось открыть «Сообщения».');}
  return;
 }
 c.duration=minutes;persist();renderHome();
 prepareCommand('TIME:'+minutes);
}
function renderCars(){
 const list=$('carList');
 if(!data.cars.length){
  list.innerHTML='<div class="garage-empty card">'+
   '<div class="garage-empty-symbol" aria-hidden="true">🚙</div>'+
   '<strong>Автомобилей пока нет</strong>'+
   '<p>Добавь автомобиль и номер SIM-карты своего GSM START, чтобы управлять отопителем.</p>'+
   '</div>';
  return;
 }
 list.innerHTML=data.cars.map(c=>{
  const selected=c.id===data.selected;
  const configured=directSettings.mode==='direct'?validPhone(selectedDirectNumber(c)):!!c.paired;
  const detail=directSettings.mode==='direct'?(configured?esc(selectedDirectNumber(c)):'Номер SIM не задан'):'Слот №'+c.slot+' · '+(configured?'Команды настроены':'Не настроено');
  return `<article class="card caritem ${selected?'active':''}">
   <span class="garage-car-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14l1-8-2-5H6L4 9l1 8ZM4 9h16M8 14h.01M16 14h.01M6 17v2M18 17v2"/></svg></span>
   <button class="carselect" data-select="${esc(c.id)}" type="button" aria-label="Выбрать автомобиль ${esc(c.name)}">
    <strong>${esc(c.name)}</strong>
    <small>${detail}</small>
    <span class="garage-car-status ${configured?'ready':'not-ready'}">${selected?'✓ Выбранный автомобиль':configured?'Готов к управлению':'Нужна настройка'}</span>
   </button>
   <button class="editbtn" data-edit="${esc(c.id)}" type="button">Изменить</button>
  </article>`;
 }).join('');
 list.querySelectorAll('[data-select]').forEach(b=>b.onclick=()=>{data.selected=b.dataset.select;persist();nav('Home')});
 list.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editCar(b.dataset.edit));
}
function editCar(carId){
 const c=data.cars.find(x=>x.id===carId)||null;
 // Slots are internal IDs: retain existing slots to preserve saved recipient
 // and legacy Apple Shortcuts mappings; auto-assign the first free one for new cars.
 const assigned=new Set(data.cars.map(x=>x.slot));
 const slot=c?.slot||Array.from({length:MAX_LOCAL_SLOT},(_,i)=>i+1).find(n=>!assigned.has(n));
 if(!slot){toast('Достигнут лимит автомобилей (50)');return;}
 openModal(`<div class="eyebrow">${c?'НАСТРОЙКИ АВТО':'НОВОЕ УСТРОЙСТВО'}</div>
 <h2>${c?'Изменить автомобиль':'Добавить автомобиль'}</h2>
 <label for="fName">Название автомобиля</label><input id="fName" maxlength="80" placeholder="Введите название автомобиля" value="${esc(c?.name||'')}">
 ${directSettings.mode==='direct'
 ? '<label for="fModuleNumber">Номер SIM-карты GSM START</label><input id="fModuleNumber" type="tel" inputmode="tel" autocomplete="off" placeholder="+79991234567" value="'+esc(selectedDirectNumber(c))+'"><div class="notice">Номер сохраняется только в памяти этого iPhone. Код сайта может прочитать его при обновлении. SMS открывается в «Сообщениях»; перед отправкой проверь получателя и текст. В некоторых версиях iOS текст SMS может не подставиться автоматически.</div><label><input id="fModuleConsent" type="checkbox" style="width:auto;display:inline;margin-right:8px">Понимаю риск локального хранения номера и буду проверять SMS перед отправкой</label>'
 : '<div class="notice">В режиме Apple «Команды» номер SIM задаётся в личном словаре команды на iPhone.</div><label><input id="fPaired" type="checkbox" '+(c?.paired?'checked':'')+' style="width:auto;display:inline;margin-right:8px">Я самостоятельно закрепил номер слота в Apple «Командах» и проверил его</label>'}
 <button class="modalbtn strong full" id="saveCar">Сохранить локально</button>
 ${c?'<button id="removeCar" class="text-danger">Удалить автомобиль</button>':''}
 <p class="garage-editor-note">Время прогрева выбирается на главном экране. Регистрацию мастера и разрешённых номеров выполняй отдельно в настройках GSM START.</p>`);
 document.body.classList.add('garage-editor-open');
 $('saveCar').onclick=()=>{
  const name=$('fName').value.trim(),paired=directSettings.mode==='shortcuts'&&$('fPaired').checked;
  const moduleNumber=directSettings.mode==='direct'?normalizePhone($('fModuleNumber').value):'';
  if(!name||name.length>80){toast('Укажи название автомобиля');return;}
  if(!Number.isInteger(slot)||slot<1||slot>MAX_LOCAL_SLOT||data.cars.some(x=>x.id!==carId&&x.slot===slot)){toast('Не удалось назначить внутренний номер. Повтори попытку.');return;}
  if(directSettings.mode==='direct'){
   if(!validPhone(moduleNumber)){toast('Номер должен быть в формате +79991234567');return;}
   if(!$('fModuleConsent').checked){toast('Подтверди предупреждение о хранении номера.');return;}
   const prior=JSON.parse(JSON.stringify(directSettings));
   directSettings.numbers[slot]=moduleNumber;
   if(!saveDirectSettings()){directSettings=prior;return;}
  }
  if(c){const unpaired=c.paired&&!paired;c.name=name;c.paired=paired;
   if(unpaired){c.estimateUntil=null;c.lastStatus=null;c.recentStatusSignatures=[];c.lastDuplicateAttemptAt=null;c.requested=null;c.requestedAt=null;}
  }else{
   const newCar={id:id(),name,slot,paired,duration:30,estimateUntil:null,lastStatus:null,recentStatusSignatures:[],lastDuplicateAttemptAt:null,requested:null,requestedAt:null,balanceRub:null,balanceText:null,balanceAt:null};
   data.cars.push(newCar);data.selected=newCar.id;
  }
  persist();closeModal();nav('Cars');toast(directSettings.mode==='direct'?'Номер модуля сохранён. Проверь STATUS.':(paired?'Настройки сохранены. Проверь STATUS.':'Сначала настрой номер в Apple «Командах».'));
 };
 if(c)$('removeCar').onclick=()=>ask('Удалить автомобиль?',`Удалятся только данные ${c.name} на этом iPhone. Сам GSM-модуль не изменится.`,'Удалить',()=>{data.cars=data.cars.filter(x=>x.id!==c.id);delete directSettings.numbers[c.slot];saveDirectSettings();if(data.selected===c.id)data.selected=data.cars[0]?.id||null;persist();renderCars();});
}
function renderHistory(){const box=$('historyList');box.innerHTML=data.history.length?data.history.map(h=>`<div class="history-item card"><time>${esc(dateLabel(h.at))}</time><p><strong>${esc(h.action)}</strong></p><p>${esc(h.car)} · ${esc(h.note)}</p></div>`).join(''):'<div class="empty card">Пока нет записей. История сохраняется только на этом iPhone.</div>'}

function openCarsSheet(){
 openModal('<h2>Мои автомобили</h2><div id="asCarsSheetList" class="as-sheet-list"></div>');
 document.body.classList.add('as-sheet-open');
 const list=$('asCarsSheetList');
 list.innerHTML=data.cars.map(c=>'<button type="button" data-as-select="'+esc(c.id)+'">'+
  '<svg class="as-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17h14l1-8-2-5H6L4 9l1 8ZM4 9h16M8 14h.01M16 14h.01M6 17v2M18 17v2"/></svg>'+
  '<span><b>'+esc(c.name)+'</b><small>'+(directSettings.mode==='direct'?(validPhone(selectedDirectNumber(c))?esc(selectedDirectNumber(c)):'номер не задан'):'Слот '+c.slot+' · номер в Apple «Командах»')+'</small></span>'+
  (c.id===data.selected?'<span class="as-sheet-selected">✓</span>':'')+'</button>').join('')+
  '<button type="button" id="asSheetAddCar"><span style="font-size:28px;color:#0b57c4;width:24px">+</span><span><b>Добавить автомобиль</b></span></button>';
 list.querySelectorAll('[data-as-select]').forEach(button=>button.onclick=()=>{
  data.selected=button.dataset.asSelect;
  persist();closeModal();renderHome();renderSettings();toast('Автомобиль выбран');
 });
 $('asSheetAddCar').onclick=()=>{closeModal();editCar(null);};
}
function removeSettingsCar(){
 const car=activeCar();
 if(!car)return;
 ask('Удалить автомобиль?','Удалятся только данные «'+car.name+'» на этом iPhone. Настройки GSM-модуля останутся прежними.','Удалить',()=>{
  data.cars=data.cars.filter(x=>x.id!==car.id);
  delete directSettings.numbers[car.slot];
  saveDirectSettings();
  if(data.selected===car.id)data.selected=data.cars[0]?.id||null;
  persist();renderHome();renderSettings();
 });
}
// The first administrative dialog mirrors the Android AlertDialog.
// On iPhone the follow-up draft offers a copy fallback when iOS ignores SMS body.
function showAdminFallback(car,command){
 openModal('<h2>SMS подготовлено</h2>'+
  '<label for="adminFallbackText">Текст команды</label>'+
  '<textarea id="adminFallbackText" rows="2" readonly spellcheck="false">'+esc(command)+'</textarea>'+
  '<button class="modalbtn strong full" type="button" id="adminFallbackCopy">Скопировать SMS</button>'+
  '<button class="modalbtn full" type="button" id="adminFallbackOpen">Открыть «Сообщения»</button>'+
  '<p class="hint">В режиме Apple «Команды» номер SIM не хранится в приложении. Выбери получателя сам. Этот экран SMS не отправляет.</p>');
 $('adminFallbackCopy').onclick=async()=>{
  const text=$('adminFallbackText');
  try{
   if(!navigator.clipboard?.writeText)throw Error('Clipboard not available');
   await navigator.clipboard.writeText(command);
   toast('SMS скопировано. Проверь номер получателя.');
  }catch(_){
   text.focus();text.select();
   toast('Выделен текст. Нажми «Копировать» в меню iOS.');
  }
 };
 $('adminFallbackOpen').onclick=()=>{
  log('Административная SMS подготовлена','Слот '+car.slot+' · отправка не подтверждена',car);
  closeModal();
  window.location.href='sms:';
 };
}
function showAdminCopyModal(title,instruction,factory,needsPhone=true,inputKind='phone',directOnPrepare=false){
 const car=activeCar();
 if(!car){toast('Сначала добавь автомобиль');return;}
 // No long description, SMS text field or multi-step action buttons in this dialog.
 const hasInput=!!needsPhone;
 const input=hasInput?'<div class="admin-compact-field">'+
  '<label for="adminTargetPhone">'+(inputKind==='ussd'?'USSD-код оператора':'Номер телефона')+'</label>'+
  '<input id="adminTargetPhone" type="tel" inputmode="tel" autocomplete="off" spellcheck="false" placeholder="'+
  (inputKind==='ussd'?'*100#':'+79991234567')+'" maxlength="24"></div>':'';
 openModal('<div class="admin-compact-content">'+
  '<h2 class="admin-compact-title">'+esc(title)+'</h2>'+input+
  '<div class="admin-compact-actions">'+
  '<button type="button" class="admin-compact-cancel" id="adminCancelSms">Отмена</button>'+
  '<button type="button" class="admin-compact-prepare" id="adminBuildSms">Подготовить SMS</button>'+
  '</div></div>');
 document.body.classList.add('admin-compact-open');
 $('adminCancelSms').onclick=closeModal;
 const submit=()=>{
  try{
   const command=factory(hasInput?$('adminTargetPhone').value:undefined);
   if(!isAllowedSms(command))throw Error('Недопустимая команда');
   // Direct mode always verifies the local module's recipient before preparing.
   if(directSettings.mode==='direct'){
    if(!validPhone(selectedDirectNumber(car))){
     closeModal();editCar(car.id);toast('Сначала укажи SIM-карту модуля');return;
    }
    if(directOnPrepare){
     // Recipient and privileged command must both be validated before navigation.
     // Do not await: native Messages must be opened in the actual button gesture.
     const goUrl=nativeAdminSmsUrl(command,selectedDirectNumber(car));
     log('SMS разрешённых номеров подготовлена','Слот '+car.slot+' · отправка не подтверждена',car);
     closeModal();
     window.location.href=goUrl;
     return;
    }
    closeModal();
    showSmsComposer(car,command);
   }else{
    closeModal();
    showAdminFallback(car,command);
   }
  }catch(err){
   toast(err.message||'Проверь введённый номер или USSD-код.');
  }
 };
 $('adminBuildSms').onclick=submit;
 if(hasInput){
  const field=$('adminTargetPhone');
  field.addEventListener('keydown',evt=>{if(evt.key==='Enter'){evt.preventDefault();submit();}});
  field.focus();
 }
}
// A list request has no user-entered phone: open Messages in one tap.
function openAllowedNumbersList(){
 const car=activeCar();
 if(!car){nav('Cars');toast('Сначала добавь автомобиль');return;}
 if(directSettings.mode!=='direct'){
  prepareCommand('ACCLIMLIST');
  return;
 }
 const phone=selectedDirectNumber(car);
 if(!validPhone(phone)){
  editCar(car.id);
  toast('Укажи номер SIM-карты GSM START для этого автомобиля.');
  return;
 }
 try{
  const goUrl=nativeSmsUrl('ACCLIMLIST',phone);
  log('Список пользователей подготовлен','Слот '+car.slot+' · отправка не подтверждена',car);
  window.location.href=goUrl;
 }catch(error){toast(error.message||'Не удалось открыть «Сообщения».');}
}
function adminUserCommand(type){
 if(!activeCar()){toast('Сначала добавь автомобиль');return;}
 if(type==='add')showAdminCopyModal('Добавить пользователя','До трёх дополнительных пользователей. Требуются права мастера.',commandAdd,true,'phone',true);
 if(type==='delete')showAdminCopyModal('Удалить пользователя','Укажи номер, который нужно исключить. Требуются права мастера.',commandDel,true,'phone',true);
 if(type==='master')showAdminCopyModal('Передать мастер-номер','Внимание: команда меняет основной управляющий номер. Сверь инструкцию к установленной прошивке перед отправкой.',commandMaster,true,'phone',true);
}
function registerFirstMaster(){
 const car=activeCar();
 if(!car){editCar(null);toast('Сначала добавь автомобиль и SIM-карту модуля.');return;}
 if(directSettings.mode!=='direct'){
  toast('Для первого подключения выбери обычные SMS в сервисных настройках.');return;
 }
 if(!validPhone(selectedDirectNumber(car))){
  editCar(car.id);toast('Сначала введи номер SIM-карты модуля.');return;
 }
 openModal('<h2>Регистрация мастер-номера</h2>'+
  '<p>Только для нового GSM START, в котором ещё нет мастер-номера. Номер ниже должен совпадать с номером SIM, с которой iPhone отправит SMS.</p>'+
  '<label for="firstMasterPhone">Твой номер телефона</label>'+
  '<input id="firstMasterPhone" type="tel" inputmode="tel" autocomplete="off" spellcheck="false" maxlength="24" placeholder="+79991234567">'+
  '<label class="first-master-check"><input id="firstMasterConfirm" type="checkbox"> Подтверждаю, что мастер-номер в этом модуле ещё не зарегистрирован.</label>'+
  '<button id="firstMasterPrepare" class="modalbtn strong full" type="button">Открыть SMS для регистрации</button>'+
  '<p class="first-master-hint">iPhone откроет «Сообщения» с командой ACCLIM. Проверь номер SIM модуля и отправь SMS самостоятельно. Приложение не подтверждает регистрацию — дождись ответа модуля.</p>');
 document.body.classList.add('first-master-open');
 $('firstMasterPrepare').onclick=()=>{
  const number=normalizePhone($('firstMasterPhone').value);
  if(!validPhone(number)){toast('Укажи свой номер в формате +79991234567');return;}
  if(!$('firstMasterConfirm').checked){toast('Подтверди, что мастер-номер ещё не зарегистрирован.');return;}
  if(activeCar()?.id!==car.id||!validPhone(selectedDirectNumber(car))){toast('Проверь выбранный автомобиль и номер модуля.');return;}
  try{
   const command=commandMaster(number);
   if(!isAllowedSms(command))throw Error('Недопустимая SMS-команда');
   const goUrl=nativeAdminSmsUrl(command,selectedDirectNumber(car));
   log('Первичная регистрация: SMS подготовлена','Слот '+car.slot+' · отправка не подтверждена',car);
   closeModal();
   window.location.href=goUrl;
  }catch(error){toast(error.message||'Не удалось открыть «Сообщения».');}
 };
}
function showSettingsInfo(title,description){
 openModal('<h2>'+esc(title)+'</h2><p>'+esc(description)+'</p><button class="modalbtn full" type="button" id="asDismissInfo">Закрыть</button>');
 $('asDismissInfo').onclick=closeModal;
}
function renderSettingsAndroid(){
 const c=activeCar();
 $('settingsCarName').textContent=c?.name||'Не выбран';
 $('settingsSimNumber').textContent=!c?'Нет автомобиля':directSettings.mode==='direct'?(validPhone(selectedDirectNumber(c))?selectedDirectNumber(c):'Номер не задан'):'Номер в Apple «Командах»';
 for(const id of ['settingsEditCar','settingsDeleteCar','settingsUsersList','settingsUsersAdd','settingsUsersRemove','settingsChangeMaster','settingsSetUssd','settingsQueryUssd','settingsCheckBalance','settingsDeleteUssd'])$(id).disabled=!c;
 $('settingsBalanceValue').textContent=Number.isFinite(c?.balanceRub)?c.balanceRub.toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽':(c?.balanceAt?'Ответ без суммы':'Нет данных');
 applyUiTheme();
}

function renderSettings(){
 $('appVersion').textContent=APP_VERSION;
 renderLinkDiagnostics();
 const c=activeCar();
 const directOn=directSettings.mode==='direct';
 $('modeShortcuts').classList.toggle('chosen',!directOn);
 $('modeDirect').classList.toggle('chosen',directOn);
 $('modeStatus').textContent=directOn?'Прямой переход в «Сообщения». Отправку подтверждаешь на iPhone.':'Используется Apple «Команда» Larin GSM.';
 $('directConfig').hidden=!(directOn||directEditorOpen);
 $('directNumberCar').textContent=c?('Выбран: '+c.name):'Сначала добавь автомобиль в разделе «Авто».';
 $('directNumber').value=selectedDirectNumber(c);
 $('saveDirect').disabled=!c;
 $('removeDirect').disabled=!c||!validPhone(selectedDirectNumber(c));
 $('directConsent').checked=false;
 renderSettingsAndroid();
}
function compareVersions(a,b){
 const pa=String(a).split('.').map(Number),pb=String(b).split('.').map(Number);
 if(pa.length!==3||pb.length!==3||[...pa,...pb].some(n=>!Number.isInteger(n)||n<0))return 0;
 for(let i=0;i<3;i++){if(pa[i]!==pb[i])return pa[i]>pb[i]?1:-1;}
 return 0;
}
function updateStatus(message){$('updateStatus').textContent=message;}
async function checkUpdates(quiet=false){
 if(updateBusy)return;
 updateBusy=true;
 $('checkUpdate').disabled=true;
 if(!quiet)updateStatus('Проверяем обновления…');
 try{
  const response=await fetch('./version.json?check='+Date.now(),{cache:'no-store'});
  if(!response.ok)throw Error('Сервер недоступен');
  const data=await response.json();
  if(!data||typeof data.version!=='string'||!/^\d+\.\d+\.\d+$/.test(data.version))throw Error('Некорректная версия');
  if(compareVersions(data.version,APP_VERSION)>0){
   latestVersion=data.version;
   updateStatus('Доступна версия '+latestVersion+'. Настройки и автомобили сохранятся.');
   $('checkUpdate').textContent='Установить '+latestVersion;
  }else{
   latestVersion=null;
   $('checkUpdate').textContent='Проверить обновления';
   if(!quiet)updateStatus('Установлена последняя версия '+APP_VERSION);
  }
  if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.getRegistration();if(reg)reg.update().catch(()=>{});}
 }catch(_){
  latestVersion=null;
  $('checkUpdate').textContent='Проверить обновления';
  if(!quiet)updateStatus('Не удалось проверить обновления. Подключись к интернету.');
 }finally{$('checkUpdate').disabled=false;updateBusy=false;}
}
async function installUpdate(){
 if(!latestVersion)return;
 updateStatus('Открываем версию '+latestVersion+'…');
 $('checkUpdate').disabled=true;
 try{
  if('serviceWorker' in navigator){
   const reg=await navigator.serviceWorker.getRegistration();
   if(reg)await reg.update();
  }
 }catch(_){}
 const u=new URL('./',location.href);
 u.searchParams.set('v',latestVersion);
 u.searchParams.set('reload',Date.now().toString());
 location.replace(u.href);
}


// Process the Shortcuts STATUS fragment locally. Some iOS versions open the PWA
// via webapp:// but omit the fragment. Diagnostics never store an SMS body.
function importStatusFromLink(trigger='open'){
 const hash=location.hash;
 if(!hash.startsWith('#gsm-slot=')&&!hash.startsWith('#gsm-from=')){
  if(trigger!=='hashchange'&&Date.now()-lastLinkSeenAt>2500){
   recordLinkDiagnostic('opened','Параметры STATUS в адресе отсутствуют');
  }
  return;
 }
 lastLinkSeenAt=Date.now();
 recordLinkDiagnostic('opened','Приложение получило параметры STATUS');
 // Clear the SMS text from URL/history before parsing or rendering.
 try{history.replaceState(null,'',location.pathname+location.search)}catch(_){}
 if(hash.length>2500){
  recordLinkDiagnostic('result','Отклонено: превышен размер ответа');
  toast('Ответ слишком большой');return;
 }
 try{
  const args=new URLSearchParams(hash.slice(1));
  const rawSlot=args.get('gsm-slot');
  const from=args.get('gsm-from');
  const body=args.get('gsm-status');
  const senderMode=from!==null;
  // New shared Shortcut supplies sender. Older local automations may supply slot.
  if((senderMode&&rawSlot!==null)||(!senderMode&&rawSlot===null)||
     !body||body.length>1500||
     (!senderMode&&!/^(?:[1-9]|[1-4]\d|50)$/.test(rawSlot||''))){
   recordLinkDiagnostic('result','Отклонено: неверные параметры STATUS');
   toast('Некорректный ответ из автоматизации');return;
  }
  const slot=Number(rawSlot);
  const car=senderMode
   ?carForStatusSender(from,data.cars,directSettings.numbers)
   :data.cars.find(c=>c.slot===slot);
  if(!car){
   recordLinkDiagnostic('result',senderMode?'Отправитель SMS не соответствует сохранённым SIM':'Нет автомобиля для слота '+slot);
   toast(senderMode?'Номер отправителя не найден в автомобилях. Проверь номер SIM.':'Нет автомобиля для слота №'+slot);
   return;
  }
  const parsed=parseReply(body);
  if(parsed.kind!=='status'){
   recordLinkDiagnostic('result','Отклонено: не распознан STATUS');
   toast('Автоматизация передала не STATUS');return;
  }
  // Message automations may deliver delayed telemetry. Require a recent local
  // request for this exact vehicle before updating its timer or battery.
  // This timestamp marks opening the SMS draft, not confirmed sending.
  const pending=getSmsResponseExpected();
  if(!pending||pending.carId!==car.id||pending.slot!==car.slot){
   recordLinkDiagnostic('result','Отклонено: нет недавнего запроса для этого автомобиля');
   toast('Нет свежего запроса STATUS для этого автомобиля');return;
  }
  if(rejectRepeatedStatus(car,parsed)){recordLinkDiagnostic('result','Повтор совпадающего STATUS');return;}
  rememberStatusSignature(car,parsed);
  car.lastDuplicateAttemptAt=null;
  car.lastStatus={...parsed,at:Date.now(),source:'shortcut_link_unverified'};
  car.estimateUntil=parsed.on?Date.now()+parsed.leftMinutes*60000:null;
  car.requested=null;car.requestedAt=null;
  log('STATUS импортирован из Apple «Команд»','Автоматизация SMS; номер отправителя не проверен приложением.',car);
  clearSmsResponseExpected();
  persist();
  if(data.selected===car.id)renderHome();
  recordLinkDiagnostic('result','Успешно: STATUS для автомобиля '+car.name);
  toast('Получен STATUS для '+car.name+' (источник не проверен).');
 }catch(_){
  recordLinkDiagnostic('result','Ошибка разбора параметров ссылки');
  toast('Не удалось прочитать STATUS из ссылки');
 }
}

// Inline fallback stays hidden during normal operation. It appears ONLY if iOS
// blocked Clipboard.readText or the clipboard contained no recognized STATUS.
// Native long-press Paste into the field works without a second submit button.
function showStatusPasteFallback(){
 const pane=$('statusPasteFallback');if(!pane)return;
 pane.hidden=false;
 const input=$('statusPasteInput');input.value='';
 $('statusPasteHint').textContent='Нажми и удерживай поле, затем выбери «Вставить». Ответ обработается сразу, без дополнительной кнопки.';
 input.focus({preventScroll:true});
}
function hideStatusPasteFallback(){
 const pane=$('statusPasteFallback');if(!pane)return;
 pane.hidden=true;
 $('statusPasteInput').value='';
}
function onStatusPasteInput(){
 const text=$('statusPasteInput').value;
 if(!text.trim())return;
 const c=requireCar();if(!c)return;
 const parsed=parseReply(text);
 if(parsed.kind!=='status'){
  if(text.length>60&&/Heater\s*:/i.test(text))
   $('statusPasteHint').textContent=parsed.reason||'Не удалось распознать STATUS. Проверь текст SMS.';
  return;
 }
 if(rejectRepeatedStatus(c,parsed)){
  hideStatusPasteFallback();
  return;
 }
 rememberStatusSignature(c,parsed);
 c.lastDuplicateAttemptAt=null;
 c.lastStatus={...parsed,at:Date.now(),source:'clipboard_manual'};
 c.estimateUntil=parsed.on?Date.now()+parsed.leftMinutes*60000:null;
 c.requested=null;c.requestedAt=null;
 clearSmsResponseExpected();
 log('STATUS вставлен через системное меню iOS','SMS введён пользователем. Отправитель не проверен.',c);
 persist();renderHome();
 hideStatusPasteFallback();
 toast('STATUS обновлён. Получение SMS и отправитель приложением не проверены.');
}

async function readStatusClipboard(){
 const c=requireCar();if(!c)return false;
 if(!navigator.clipboard||typeof navigator.clipboard.readText!=='function'){
  toast('iOS не поддерживает чтение буфера. Используй поле вставки ниже.');
  return false;
 }
 try{
  // Must run in a direct user tap for iOS Safari clipboard permission.
  const text=await navigator.clipboard.readText();
  if(!text.trim()){toast('Буфер обмена пустой. Скопируй ответ STATUS из SMS.');return false;}
  const parsed=parseReply(text);
  if(parsed.kind!=='status'){
   toast(parsed.kind==='invalid'?(parsed.reason||'Неверный STATUS'):'В буфере нет ответа STATUS от GSM START.');
   return false;
  }
  if(rejectRepeatedStatus(c,parsed))return true;
  rememberStatusSignature(c,parsed);
  c.lastDuplicateAttemptAt=null;
  c.lastStatus={...parsed,at:Date.now(),source:'clipboard_manual'};
  c.estimateUntil=parsed.on?Date.now()+parsed.leftMinutes*60000:null;
  c.requested=null;c.requestedAt=null;
  clearSmsResponseExpected();
  log('STATUS вставлен из буфера обмена','Введён пользователем. Отправитель не проверен.',c);
  persist();renderHome();
  hideStatusPasteFallback();
  toast('STATUS принят из буфера SMS. Время получения не проверено.');
  return true;
 }catch(_){
  toast('iOS не разрешила автоматическую вставку. Используй поле ниже.');
  return false;
 }
}
// Apple does not grant a PWA READ_SMS. Import only when the owner pastes
// a reply or explicitly chooses clipboard access; sender is not verified.
function acceptManualReply(car,raw){
 const content=String(raw||'').trim();
 if(!content||content.length>1200){toast('Ответ пустой или слишком длинный.');return false;}
 const parsed=parseReply(content);
 if(parsed.kind==='status'){
  if(rejectRepeatedStatus(car,parsed))return true;
  rememberStatusSignature(car,parsed);
  car.lastDuplicateAttemptAt=null;
  car.lastStatus={...parsed,at:Date.now(),source:'clipboard_manual'};
  car.estimateUntil=parsed.on?Date.now()+parsed.leftMinutes*60000:null;
  car.requested=null;car.requestedAt=null;
  clearSmsResponseExpected();
  log('STATUS вставлен вручную','Получатель и время SMS не проверены.',car);
  persist();renderHome();renderSettings();
  toast('STATUS обновлён из SMS. Отправитель не проверен.');
  return true;
 }
 if(parsed.kind==='balance'){
  car.balanceRub=Number.isFinite(parsed.rub)&&parsed.rub>=0&&parsed.rub<1000000?parsed.rub:null;
  car.balanceText=content.slice(0,180);
  car.balanceAt=Date.now();
  log('Баланс из SMS','Ручной ввод ответа оператора. Отправитель не проверен.',car);
  persist();renderHome();renderSettings();
  toast(car.balanceRub===null?'Ответ о балансе сохранён без распознанной суммы.':'Баланс обновлён из SMS.');
  return true;
 }
 if(parsed.kind==='error'){
  log('Ответ GSM START: ошибка',(parsed.reason||'Неизвестная ошибка').slice(0,160)+' · отправитель не проверен',car);
  toast(parsed.reason||'GSM START сообщил об ошибке');
  return true;
 }
 if(parsed.kind==='ok'){
  log('Ответ GSM START: OK','Вставлен вручную. Не доказывает, к какой команде относится.',car);
  toast('Получен текст OK. Отправитель и команда не проверены.');
  return true;
 }
 toast(parsed.kind==='invalid'?(parsed.reason||'Некорректный ответ'):'Ответ GSM START не распознан. Проверь SMS.');
 return false;
}
function showReplyImportModal(){
 const c=requireCar();if(!c)return;
 openModal('<h2>Вставить ответ GSM START</h2>'+
  '<p>Скопируй ответное SMS в «Сообщениях». Здесь можно обработать STATUS, BALANCE и OK/ERROR, как в Android, но с ручной вставкой.</p>'+
  '<label for="moduleReplyInput">Текст ответа</label>'+
  '<textarea id="moduleReplyInput" rows="5" spellcheck="false" maxlength="1200" placeholder="LARIN COLD&#10;Heater: ON&#10;Left: 20 min"></textarea>'+
  '<button class="modalbtn strong full" type="button" id="moduleReplyPaste">Вставить из буфера обмена</button>'+
  '<button class="modalbtn full" type="button" id="moduleReplyApply">Обработать ответ</button>'+
  '<p class="hint">Отправитель SMS и время его получения не проверяются. Вставляй ответ только из переписки с собственным модулем.</p>');
 $('moduleReplyPaste').onclick=async()=>{
  try{
   if(!navigator.clipboard?.readText)throw Error('Clipboard unavailable');
   $('moduleReplyInput').value=(await navigator.clipboard.readText()).slice(0,1200);
   toast('Текст вставлен. Нажми «Обработать ответ».');
  }catch(_){
   $('moduleReplyInput').focus();
   toast('Вставь SMS долгим нажатием на поле.');
  }
 };
 $('moduleReplyApply').onclick=()=>{
  const text=$('moduleReplyInput').value;
  if(acceptManualReply(c,text))closeModal();
 };
}

async function exportData(){const output=JSON.stringify(data,null,2);const blob=new Blob([output],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='LARIN-GSM-START-backup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Сохрани резервную копию в «Файлы»');}
async function importData(file){if(file.size>200000){toast('Файл слишком большой');return;}try{const content=await file.text();const parsed=normalizedData(JSON.parse(content));if(!parsed||!Array.isArray(parsed.cars)){toast('Неподдерживаемый файл');return;}ask('Восстановить настройки?','Все текущие автомобили и история на этом iPhone будут заменены данными из файла.', 'Восстановить',()=>{data=parsed;directSettings={mode:'direct',numbers:{}};saveDirectSettings();persist();renderSettings();renderHome();toast('Данные восстановлены. Номера SIM-карт необходимо ввести заново.');});}catch(e){toast('Не удалось прочитать файл JSON');}}
function registerEvents(){
 $('relayPilotSave').onclick=saveRelayPilot;
 $('relayPilotDisable').onclick=disableRelayPilot;
 $('relayPilotCheck').onclick=()=>{relayIndicator('Проверяю новый ответ STATUS, если есть свежий запрос…');pollRelayPilot();};
 $('checkUpdate').onclick=()=>latestVersion?installUpdate():checkUpdates(false);
 $('modeDirect').onclick=()=>{directEditorOpen=true;renderSettings();$('directNumber').focus();};
 $('modeShortcuts').onclick=()=>{
  const prev=directSettings.mode;
  directSettings.mode='shortcuts';
  if(!saveDirectSettings()){directSettings.mode=prev;return;}
  directEditorOpen=false;renderSettings();renderHome();
  toast('Включён режим Apple «Команды».');
 };
 $('saveDirect').onclick=()=>{
  const c=activeCar();
  if(!c){toast('Добавь автомобиль');return;}
  const number=normalizePhone($('directNumber').value);
  if(!validPhone(number)){toast('Номер должен быть в формате +7XXXXXXXXXX');return;}
  if(!$('directConsent').checked){toast('Подтверди предупреждение о хранении номера.');return;}
  const old=JSON.parse(JSON.stringify(directSettings));
  directSettings.numbers[c.slot]=number;
  directSettings.mode='direct';
  if(!saveDirectSettings()){directSettings=old;return;}
  renderSettings();renderHome();toast('Прямое SMS включено. Проверь STATUS без отправки.');
 };
 $('removeDirect').onclick=()=>{
  const c=activeCar();if(!c)return;
  const old=JSON.parse(JSON.stringify(directSettings));
  delete directSettings.numbers[c.slot];
  // Removing the local SIM number does not silently switch to Apple Shortcuts.
  if(!saveDirectSettings()){directSettings=old;return;}
  directEditorOpen=false;renderSettings();renderHome();toast('Номер прямого SMS удалён.');
 };
 document.querySelectorAll('.navitem').forEach(x=>x.onclick=()=>nav(x.dataset.page));
 $('menuSettings').onclick=()=>nav('Settings');$('garageBack').onclick=()=>nav('Home');
 $('openHistoryFromSettings').onclick=()=>nav('History');
 $('settingsRegisterMaster').onclick=registerFirstMaster;
 $('settingsEditCar').onclick=()=>{const c=activeCar();if(c)editCar(c.id);else editCar(null);};
 $('settingsChooseCar').onclick=openCarsSheet;
 $('settingsAddCar').onclick=()=>editCar(null);
 $('settingsDeleteCar').onclick=removeSettingsCar;
 $('settingsUsersList').onclick=openAllowedNumbersList;
 $('settingsUsersAdd').onclick=()=>adminUserCommand('add');
 $('settingsUsersRemove').onclick=()=>adminUserCommand('delete');
 $('settingsChangeMaster').onclick=()=>adminUserCommand('master');
 $('settingsSetUssd').onclick=()=>showAdminCopyModal('Код проверки баланса','Сформируем BALCODE для SIM GSM START. Сначала проверь USSD-код своего оператора.',commandBalanceCode,true,'ussd');
 $('settingsQueryUssd').onclick=()=>showAdminCopyModal('Узнать USSD-код','BALCODE? запрашивает сохранённый USSD-код. Поддержка зависит от прошивки.',()=> 'BALCODE?',false);
 $('settingsCheckBalance').onclick=()=>showAdminCopyModal('Проверить баланс','Запросить остаток средств на SIM-карте модуля.',()=> 'BALANCE',false);
 $('settingsImportReply').onclick=showReplyImportModal;
 $('settingsDeleteUssd').onclick=()=>showAdminCopyModal('Удалить USSD-код','Эта команда удаляет код USSD из модуля. Отправляй только при необходимости.',()=> 'BALCODE:OFF',false);
 $('settingsPrivacy').onclick=()=>showSettingsInfo('Конфиденциальность','Автомобили, ответы STATUS и параметры сохраняются на этом iPhone. В режиме прямых SMS номер SIM хранится локально и доступен коду сайта. Сервер не участвует в отправке команд. Пожалуйста, проверяй получателя и текст SMS.');
 document.querySelectorAll('[data-ui-choice]').forEach(btn=>btn.onclick=()=>chooseUiTheme(btn.dataset.uiChoice));

 document.querySelectorAll('[data-duration]').forEach(b=>b.onclick=()=>selectDurationAndSend(Number(b.dataset.duration)));
 $('androidMessages').onclick=()=>{const c=requireCar();if(!c)return;window.location.href=directSettings.mode==='direct'?nativeSmsRecipientUrl(selectedDirectNumber(c)):'sms:';};$('switchCar').onclick=openCarsSheet;$('addCar').onclick=()=>editCar(null);$('minusDuration').onclick=()=>changeDuration(-15);$('plusDuration').onclick=()=>changeDuration(15);$('syncDuration').onclick=()=>{const c=requireCar();if(c)prepareCommand('TIME:'+c.duration)};document.querySelectorAll('[data-action]').forEach(x=>x.onclick=()=>prepareCommand(x.dataset.action));$('currentState').onclick=openHomeStatusSms;$('homeBalance').onclick=openHomeBalanceSms;$('statusPasteInput').addEventListener('input',onStatusPasteInput);$('closeDialog').onclick=closeModal;$('modalBackdrop').addEventListener('click',e=>{if(e.target===$('modalBackdrop'))closeModal()});$('clearHistory').onclick=()=>ask('Удалить историю?','Локальные записи исчезнут. Это не влияет на модуль.', 'Очистить',()=>{data.history=[];persist();renderHistory()});$('exportData').onclick=exportData;$('importData').onclick=()=>$('fileImport').click();$('fileImport').addEventListener('change',e=>{if(e.target.files[0])importData(e.target.files[0]);e.target.value='';});$('clearAllData').onclick=()=>ask('Удалить ВСЕ локальные данные?','Автомобили, слоты, таймеры и история исчезнут из PWA. Номера в Apple «Командах» останутся. Это не изменит настройки SIM800L.', 'Удалить всё',()=>{clearSmsResponseExpected();data={version:2,cars:[],selected:null,history:[]};directSettings={mode:'direct',numbers:{}};try{localStorage.removeItem(DIRECT_STORE)}catch(_){}persist();nav('Home')});
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden)return;
   updateCountdown();importStatusFromLink('foreground');pollRelayPilot();
 });
}
// Installed iOS home-screen PWA: suppress WebKit pinch gesture when supported.
// Leave Safari browser zoom alone and never intercept input or scrolling taps.
function protectInstalledAppGestures(){
 const installed=window.navigator.standalone===true||
   (window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches);
 if(!installed)return;
 const stopPinch=event=>{if(event.cancelable)event.preventDefault();};
 document.addEventListener('gesturestart',stopPinch,{passive:false});
 document.addEventListener('gesturechange',stopPinch,{passive:false});
}
async function boot(){protectInstalledAppGestures();await loadData();loadDirectSettings();loadUiTheme();
 if(window.matchMedia){
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  if(media.addEventListener)media.addEventListener('change',()=>{if(uiThemeChoice==='system')applyUiTheme();});
 }
 await persist();loadRelayPilot();registerEvents();importStatusFromLink('boot');window.addEventListener('hashchange',importStatusFromLink);window.addEventListener('pageshow',()=>{importStatusFromLink('pageshow');pollRelayPilot();});window.addEventListener('focus',()=>{importStatusFromLink('focus');pollRelayPilot();});renderHome();renderCars();renderSettings();renderHistory();renderRelayPilotSettings();setInterval(updateCountdown,1000);setInterval(()=>{if(!document.hidden)pollRelayPilot()},15000);pollRelayPilot();setTimeout(()=>checkUpdates(true),1600);if('serviceWorker' in navigator&&location.protocol==='https:'){navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Offline cache not registered',e));}
 if(!data.cars.length){setTimeout(()=>toast('Для начала добавь свой GSM-модуль в разделе «Авто»'),800);}}
boot();