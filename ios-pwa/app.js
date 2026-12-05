import {actionToken,shortcutActionUrl,MAX_LOCAL_SLOT,parseReply} from './protocol.mjs';

const $=id=>document.getElementById(id);
const STORE='larin_gsm_ios_pwa_v1';
const SHORTCUT_NAME='Larin GSM';
let data={version:2,cars:[],selected:null,history:[]};
let queued=null;
const PENDING_KEY='larin_gsm_ios_pending_v1';
let toastTimer;
const durations=[15,30,45,60,75,90,105,120];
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
   requested:!oldHasRecipient&&typeof item.requested==='string'?item.requested:null,
   requestedAt:!oldHasRecipient&&Number.isFinite(item.requestedAt)?item.requestedAt:null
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
function closeModal(){$('modalBackdrop').hidden=true;document.body.style.overflow='';}
function ask(title,body,yesLabel,yesAction){openModal(`<h2>${esc(title)}</h2><p>${esc(body)}</p><div class="dialog-actions"><button class="modalbtn" id="askNo">Отмена</button><button class="modalbtn danger" id="askYes">${esc(yesLabel)}</button></div>`);$('askNo').onclick=closeModal;$('askYes').onclick=()=>{closeModal();yesAction()};}
function requireCar(){const c=activeCar();if(!c){nav('Cars');toast('Добавь автомобиль и настрой номер модуля в Apple «Командах»');return null;}if(!c.paired){nav('Cars');toast('Сначала закрепи номер этого слота в Apple «Командах»');return null;}return c;}
// Command actions bypass the full-screen web prompt. The trusted local Shortcut
// independently validates slot, recipient and message, and shows confirmation.
function hidePending(){
 queued=null;
 try{sessionStorage.removeItem(PENDING_KEY)}catch(_){}
 $('pendingBar').hidden=true;
}
function renderPending(){
 const bar=$('pendingBar');
 if(!queued){bar.hidden=true;return;}
 const c=data.cars.find(x=>x.id===queued.carId);
 if(!c||!c.paired||c.slot!==queued.slot){hidePending();return;}
 $('pendingTitle').textContent=c.name+' · '+queued.cmd;
 $('pendingInfo').textContent='Отправка не подтверждена. Проверь номер и действие в Apple «Командах».';
 $('pendingConfirm').textContent=queued.cmd==='CALL'?'Отметить звонок':'Отметить отправку SMS';
 bar.hidden=false;
}
function restorePending(){
 try{
  const saved=JSON.parse(sessionStorage.getItem(PENDING_KEY)||'null');
  if(saved&&typeof saved.cmd==='string'&&typeof saved.carId==='string'&&Number.isInteger(saved.slot)&&Number.isFinite(saved.at)&&Date.now()-saved.at>=0&&Date.now()-saved.at<30*60*1000){queued=saved;}
  else sessionStorage.removeItem(PENDING_KEY);
 }catch(_){}
 renderPending();
}
function prepareCommand(cmd){
 const c=requireCar();if(!c)return;
 const action=cmd.startsWith('TIME:')?'TIME':cmd;
 const minutes=action==='TIME'?Number(cmd.slice(5)):null;
 let goUrl;
 try{
  actionToken(action,c.slot,minutes);
  goUrl=shortcutActionUrl(action,c.slot,minutes,SHORTCUT_NAME);
 }catch(e){toast(e.message||'Запрещённое действие');return;}
 queued={cmd,carId:c.id,slot:c.slot,at:Date.now()};
 try{sessionStorage.setItem(PENDING_KEY,JSON.stringify(queued))}catch(_){}
 renderPending();
 log('Открыта локальная команда',`Слот ${c.slot}; действие ${action}; отправка не подтверждена`,c);
 // Keep navigation within the user tap so iOS can handle the shortcuts:// scheme.
 window.location.href=goUrl;
}
function confirmSent(){const item=queued;if(!item)return;const c=data.cars.find(x=>x.id===item.carId);if(!c){hidePending();return;}
 c.requested=item.cmd;c.requestedAt=Date.now();
 // Start is only a prediction, never confirmed output state.
 if(item.cmd==='START')c.estimateUntil=Date.now()+c.duration*60000;
 if(item.cmd==='STOP')c.estimateUntil=null;
 log(`Пользователь отметил ${item.cmd==='CALL'?'звонок':'SMS'} ${item.cmd}`,'Не подтверждено модулем',c);
 persist();hidePending();renderHome();toast(item.cmd==='CALL'?'Звонок отмечен. Запроси STATUS для проверки состояния.':'Записано как отправленное. Проверь ответ модуля.');
}
function renderHome(){const c=activeCar();$('homeCarName').textContent=c?.name||'Добавьте автомобиль';$('homeCarNumber').textContent=c?'Слот '+c.slot+' · получатель сохранён в iPhone':'У каждого владельца свои локальные настройки';$('durationLabel').textContent=(c?.duration||60)+' минут';$('syncDuration').textContent='Отправить время в модуль · TIME:'+(c?.duration||60);
 for(const b of document.querySelectorAll('[data-action]'))b.disabled=!c;
 for(const x of ['minusDuration','plusDuration','syncDuration'])$(x).disabled=!c;
 updateCountdown();
}
function updateCountdown(){const c=activeCar();const d=c?.duration||60;const elapsed=Number.isFinite(c?.estimateUntil)?Math.max(0,Math.ceil((c.estimateUntil-Date.now())/1000)):0;
 const sec=elapsed||(!c?.requested&&c?.lastStatus?.on?Math.max(0,Math.ceil((c.lastStatus.at+c.lastStatus.leftMinutes*60000-Date.now())/1000)):0);
 const defaultSeconds=d*60;
 const shown=sec||(!c?.requested?defaultSeconds:0);
 $('timeRemaining').textContent=`${String(Math.floor(shown/60)).padStart(2,'0')}:${String(shown%60).padStart(2,'0')}`;
 const percent=sec?Math.min(100,Math.max(0,(sec/(d*60))*100)):0;
 $('progressRing').style.setProperty('--progress',percent.toFixed(2));
 const fresh=c?.lastStatus&&Date.now()-c.lastStatus.at < 5*60*60*1000;
 const state=$('currentState');state.className='state';
 let text='Нет данных от модуля';let warning='Ожидаемое время не означает подтверждение работы отопителя.';
 if(c&&!c.paired){text='Слот ещё не привязан на iPhone';warning='Закрепи номер модуля в Apple «Командах», прежде чем отправлять SMS.';}
 if(fresh&&c?.paired){
   const s=c.lastStatus;
   const isAfterAction=c.requestedAt&&c.requestedAt>s.at;
   if(!isAfterAction){state.classList.add(s.on?'on':'off');text=s.on?'STATUS: выход включён':'STATUS: выход выключен';warning='Ответ STATUS вставлен вручную и не проверен по номеру отправителя.';}
   else{text=`Запрошена команда ${c.requested} · нет нового STATUS`;warning='Последнее введённое состояние устарело после новой команды.';}
 }else if(c?.requested&&c?.paired){text=`${c.requested} · ${c.requested==='CALL'?'звонок':'SMS'} отмечено пользователем`;warning='Новый STATUS ещё не введён. Действие не подтверждает выполнение.';}
 if(c?.lastStatus&&!fresh&&!c.requested&&c?.paired){text='STATUS устарел · проверь состояние';}
 if(!c){text='Добавьте автомобиль';warning='Сначала настрой локальный слот GSM START.';}
 $('stateText').textContent=text;$('warningText').textContent=warning;
 $('lastConfirmed').textContent=c?.lastStatus?`${c.lastStatus.on?'Выход ON':'Выход OFF'} · ${dateLabel(c.lastStatus.at)}`:'Нет STATUS';
 $('batteryValue').textContent='Напряжение: '+(c?.lastStatus?.battery===null||c?.lastStatus?.battery===undefined?'—':`${c.lastStatus.battery.toFixed(1)} В`);
}
function changeDuration(diff){const c=requireCar();if(!c)return;const next=Math.min(120,Math.max(15,c.duration+diff));if(next===c.duration)return;c.duration=next;persist();renderHome();toast('Изменено локально. Для модуля отправь TIME:'+next);}
function renderCars(){const list=$('carList');if(!data.cars.length){list.innerHTML='<div class="empty card">Нет автомобилей. Добавь первый автомобиль и закрепи номер его модуля в Apple «Командах».</div>';return;}
 list.innerHTML=data.cars.map(c=>`<div class="card caritem ${c.id===data.selected?'active':''}"><button class="carselect" data-select="${esc(c.id)}"><strong>${esc(c.name)}</strong><small>Слот №${c.slot} · ${c.paired?'Настроен на iPhone':'Нужна привязка'} · ${c.duration} минут${c.id===data.selected?' · ✓ Выбран':''}</small></button><button class="editbtn" data-edit="${esc(c.id)}">Изменить</button></div>`).join('');
 list.querySelectorAll('[data-select]').forEach(b=>b.onclick=()=>{data.selected=b.dataset.select;persist();nav('Home')});
 list.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editCar(b.dataset.edit));}
function editCar(carId){
 const c=data.cars.find(x=>x.id===carId)||null;
 const assigned=new Set(data.cars.filter(x=>x.id!==carId).map(x=>x.slot));
 const slots=Array.from({length:MAX_LOCAL_SLOT},(_,i)=>i+1).filter(n=>!assigned.has(n));
 if(!c&&slots.length===0){toast('Все слоты заняты');return;}
 const chosen=c?.slot||slots[0];
 openModal(`<div class="eyebrow">${c?'НАСТРОЙКИ АВТО':'НОВОЕ УСТРОЙСТВО'}</div>
 <h2>${c?'Изменить автомобиль':'Добавить автомобиль'}</h2>
 <label for="fName">Название</label><input id="fName" maxlength="80" placeholder="Газель NEXT" value="${esc(c?.name||'')}">
 <label for="fSlot">Слот автомобиля в Apple «Командах»</label>
 <select id="fSlot">${slots.concat(c?[c.slot]:[]).sort((a,b)=>a-b).map(n=>`<option value="${n}" ${n===chosen?'selected':''}>№${n}</option>`).join('')}</select>
 <label for="fDuration">Таймер</label>
 <select id="fDuration">${durations.map(m=>`<option value="${m}" ${m===(c?.duration||30)?'selected':''}>${m} минут</option>`).join('')}</select>
 <div class="notice">Номер SIM-карты модуля сохраняется только в Apple «Командах», НЕ в веб-приложении. Сначала закрепи номер за выбранным слотом и убедись, что он верный.</div>
 <label><input id="fPaired" type="checkbox" ${c?.paired?'checked':''} style="width:auto;display:inline;margin-right:8px">Я самостоятельно закрепил номер слота в Apple «Командах» и проверил его</label>
 <button class="modalbtn strong full" id="saveCar">Сохранить локально</button>
 ${c?'<button id="removeCar" class="text-danger">Удалить автомобиль</button>':''}
 <p>Регистрацию мастера и изменение разрешённых номеров выполняй отдельно в штатных «Сообщениях», по инструкции к прошивке. Сайт не формирует административные SMS.</p>`);
 $('saveCar').onclick=()=>{
  const name=$('fName').value.trim(),slot=Number($('fSlot').value),duration=Number($('fDuration').value),paired=$('fPaired').checked;
  if(!name||name.length>80){toast('Укажи название автомобиля');return;}
  if(!Number.isInteger(slot)||slot<1||slot>MAX_LOCAL_SLOT||data.cars.some(x=>x.id!==carId&&x.slot===slot)){toast('Этот слот уже занят');return;}
  if(!Number.isInteger(duration)||duration<15||duration>120){toast('Время 15–120 мин');return;}
  if(c){const changed=c.slot!==slot,unpaired=c.paired&&!paired;c.name=name;c.slot=slot;c.duration=duration;c.paired=paired&&!changed;
   if(changed||unpaired){c.estimateUntil=null;c.lastStatus=null;c.requested=null;c.requestedAt=null;}
  }else{
   const newCar={id:id(),name,slot,paired,duration,estimateUntil:null,lastStatus:null,requested:null,requestedAt:null};
   data.cars.push(newCar);data.selected=newCar.id;
  }
  persist();closeModal();nav('Cars');toast(paired?'Настройки сохранены. Проверь STATUS.':'Сначала настрой номер в Apple «Командах».');
 };
 if(c)$('removeCar').onclick=()=>ask('Удалить автомобиль?',`Удалятся только данные ${c.name} на этом iPhone. Сам GSM-модуль не изменится.`,'Удалить',()=>{data.cars=data.cars.filter(x=>x.id!==c.id);if(data.selected===c.id)data.selected=data.cars[0]?.id||null;persist();renderCars();});
}
function renderHistory(){const box=$('historyList');box.innerHTML=data.history.length?data.history.map(h=>`<div class="history-item card"><time>${esc(dateLabel(h.at))}</time><p><strong>${esc(h.action)}</strong></p><p>${esc(h.car)} · ${esc(h.note)}</p></div>`).join(''):'<div class="empty card">Пока нет записей. История сохраняется только на этом iPhone.</div>'}
function renderSettings() {
 // All SMS destinations and command bodies are controlled by the local iPhone shortcut.
 // The PWA intentionally has no SMS transport settings.
}
function pasteStatus(){const c=requireCar();if(!c)return;openModal(`<div class="eyebrow">ПРОВЕРКА SMS-ОТВЕТА</div><h2>Вставить STATUS</h2><p>Скопируй ответ из «Сообщений», сверь отправителя с номером, закреплённым за этим слотом в Apple «Командах», и вставь сюда.</p><textarea id="replyText" placeholder="LARIN COLD\nHeater: ON\nLeft: 14 min\nBattery: 14.6 V\nTime: 30 min" maxlength="1500"></textarea><div class="notice">Приложение не умеет доказать, что вставленный текст действительно получен от нужного номера. Введённый STATUS помечается как ручной.</div><button class="modalbtn strong full" id="checkReply">Прочитать ответ</button>`);
 $('checkReply').onclick=()=>{const parsed=parseReply($('replyText').value);if(parsed.kind==='invalid'||parsed.kind==='other'){toast(parsed.reason||'Не найден корректный ответ STATUS');return;}
 if(parsed.kind==='status'){c.lastStatus={...parsed,at:Date.now(),source:'manual'};c.estimateUntil=parsed.on?Date.now()+parsed.leftMinutes*60000:null;c.requested=null;c.requestedAt=null;log('Введён STATUS вручную',parsed.on?'Heater: ON':'Heater: OFF',c);}
 else if(parsed.kind==='ok'){log('Введён ответ OK','OK не подтверждает состояние выхода',c);}
 else if(parsed.kind==='error'){log('Введён отказ модуля',parsed.reason,c);}
 else if(parsed.kind==='balance'){log('Введён баланс',String(parsed.rub??'сумма не распознана'),c);}
 persist();closeModal();renderHome();toast(parsed.kind==='status'?'STATUS разобран. Источник введён вручную.':'Ответ записан в историю');};
}
async function exportData(){const output=JSON.stringify(data,null,2);const blob=new Blob([output],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='LARIN-GSM-START-backup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Сохрани резервную копию в «Файлы»');}
async function importData(file){if(file.size>200000){toast('Файл слишком большой');return;}try{const content=await file.text();const parsed=normalizedData(JSON.parse(content));if(!parsed||!Array.isArray(parsed.cars)){toast('Неподдерживаемый файл');return;}ask('Восстановить настройки?','Все текущие автомобили и история на этом iPhone будут заменены данными из файла.', 'Восстановить',()=>{data=parsed;persist();renderSettings();renderHome();toast('Данные восстановлены');});}catch(e){toast('Не удалось прочитать файл JSON');}}
function registerEvents(){$('pendingDismiss').onclick=hidePending;$('pendingConfirm').onclick=confirmSent;document.querySelectorAll('.navitem').forEach(x=>x.onclick=()=>nav(x.dataset.page));$('menuSettings').onclick=()=>nav('Settings');$('switchCar').onclick=()=>nav('Cars');$('addCar').onclick=()=>editCar(null);$('minusDuration').onclick=()=>changeDuration(-15);$('plusDuration').onclick=()=>changeDuration(15);$('syncDuration').onclick=()=>{const c=requireCar();if(c)prepareCommand('TIME:'+c.duration)};document.querySelectorAll('[data-action]').forEach(x=>x.onclick=()=>prepareCommand(x.dataset.action));$('showPaste').onclick=pasteStatus;$('closeDialog').onclick=closeModal;$('modalBackdrop').addEventListener('click',e=>{if(e.target===$('modalBackdrop'))closeModal()});$('clearHistory').onclick=()=>ask('Удалить историю?','Локальные записи исчезнут. Это не влияет на модуль.', 'Очистить',()=>{data.history=[];persist();renderHistory()});$('exportData').onclick=exportData;$('importData').onclick=()=>$('fileImport').click();$('fileImport').addEventListener('change',e=>{if(e.target.files[0])importData(e.target.files[0]);e.target.value='';});$('clearAllData').onclick=()=>ask('Удалить ВСЕ локальные данные?','Автомобили, слоты, таймеры и история исчезнут из PWA. Номера в Apple «Командах» останутся. Это не изменит настройки SIM800L.', 'Удалить всё',()=>{hidePending();data={version:2,cars:[],selected:null,history:[]};persist();nav('Home')});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateCountdown()});
}
async function boot(){await loadData();await persist();registerEvents();restorePending();renderHome();renderCars();renderSettings();renderHistory();setInterval(updateCountdown,1000);if('serviceWorker' in navigator&&location.protocol==='https:'){navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Offline cache not registered',e));}
 if(!data.cars.length){setTimeout(()=>toast('Для начала добавь свой GSM-модуль в разделе «Авто»'),800);}}
boot();