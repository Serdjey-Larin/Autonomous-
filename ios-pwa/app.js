import {
 COMMANDS,normalizePhone,validPhone,commandTime,commandMaster,commandAdd,commandDel,
 isAllowedSms,shortcutUrl,smsHref,parseReply
} from './protocol.mjs';

const $=id=>document.getElementById(id);
const STORE='larin_gsm_ios_pwa_v1';
const theme={start:'START',stop:'STOP'};
let data={version:1,cars:[],selected:null,history:[],settings:{shortcut:'LARIN GSM',method:'shortcuts'}};
let queued=null;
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
 const cars=Array.isArray(raw.cars)?raw.cars.slice(0,50).filter(c=>c&&validPhone(c.number)&&typeof c.name==='string'&&c.name.trim()&&c.name.length<=80).map(c=>({
   id:typeof c.id==='string'?c.id:id(),name:c.name.trim(),number:normalizePhone(c.number),owner:validPhone(c.owner||'')?normalizePhone(c.owner):'',duration:Number(c.duration)>=15&&Number(c.duration)<=120?Number(c.duration):30,
   estimateUntil:Number.isFinite(c.estimateUntil)?c.estimateUntil:null,lastStatus:c.lastStatus&&typeof c.lastStatus==='object'&&c.lastStatus.kind==='status'?c.lastStatus:null,requested:typeof c.requested==='string'?c.requested:null,requestedAt:Number.isFinite(c.requestedAt)?c.requestedAt:null
 })) : [];
 const selected=cars.find(c=>c.id===raw.selected)?.id||cars[0]?.id||null;
 const history=Array.isArray(raw.history)?raw.history.slice(0,150).filter(h=>h&&typeof h.action==='string'&&Number.isFinite(h.at)).map(h=>({at:h.at,car:String(h.car||'').slice(0,90),action:h.action.slice(0,70),note:String(h.note||'').slice(0,170)})):[];
 const settings={shortcut:typeof raw.settings?.shortcut==='string'&&raw.settings.shortcut.trim()?raw.settings.shortcut.trim().slice(0,60):'LARIN GSM',method:raw.settings?.method==='manual'?'manual':'shortcuts'};
 return {version:1,cars,selected,history,settings};
}
async function loadData(){try{const v=await dbRead();const s=normalizedData(v);if(s){data=s;return;}}catch(e){console.info('iOS PWA DB fallback');}
 try{const v=JSON.parse(localStorage.getItem(STORE)||'null');const s=normalizedData(v);if(s)data=s;}catch(e){console.info('No local cache');}}
let pendingSave=Promise.resolve();
function persist(){const snapshot=JSON.parse(JSON.stringify(data));pendingSave=pendingSave.catch(()=>{}).then(async()=>{try{await dbWrite(snapshot)}catch(e){try{localStorage.setItem(STORE,JSON.stringify(snapshot))}catch(err){toast('Память устройства недоступна. Сделай экспорт настроек.')}}});return pendingSave;}
function toast(message){const t=$('toast');t.textContent=message;t.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('visible'),3600);}
function log(action,note='',car=activeCar()){data.history.unshift({at:Date.now(),car:car?.name||'Не выбран',action,note});data.history=data.history.slice(0,150);persist();}
function nav(page){for(const p of document.querySelectorAll('.page'))p.classList.toggle('active',p.id==='page'+page);for(const b of document.querySelectorAll('.navitem'))b.classList.toggle('active',b.dataset.page===page);window.scrollTo(0,0);if(page==='Cars')renderCars();if(page==='History')renderHistory();if(page==='Settings')renderSettings();if(page==='Home')renderHome();}
function openModal(html){$('dialogBody').innerHTML=html;$('modalBackdrop').hidden=false;document.body.style.overflow='hidden';}
function closeModal(){$('modalBackdrop').hidden=true;document.body.style.overflow='';queued=null;}
function ask(title,body,yesLabel,yesAction){openModal(`<h2>${esc(title)}</h2><p>${esc(body)}</p><div class="dialog-actions"><button class="modalbtn" id="askNo">Отмена</button><button class="modalbtn danger" id="askYes">${esc(yesLabel)}</button></div>`);$('askNo').onclick=closeModal;$('askYes').onclick=()=>{closeModal();yesAction()};}
function requireCar(){const c=activeCar();if(!c){nav('Cars');toast('Добавь автомобиль и номер модуля');return null;}if(!validPhone(c.number)){toast('Номер модуля не задан');return null;}return c;}
function prepareCommand(cmd){const c=requireCar();if(!c)return;if(!isAllowedSms(cmd)){toast('Команда не разрешена протоколом');return;}
 queued={cmd,carId:c.id,number:c.number};
 const isShortcuts=data.settings.method==='shortcuts';
 const actionTitle={START:'Запуск отопителя',STOP:'Остановка отопителя',STATUS:'Запрос состояния',BALANCE:'Запрос баланса'}[cmd]||'SMS-команда';
 const dest=esc(c.number);
 const goUrl=isShortcuts?shortcutUrl(cmd,c.number,data.settings.shortcut):smsHref(c.number);
 openModal(`<div class="eyebrow">ПРОВЕРЬ ПЕРЕД ОТПРАВКОЙ</div><h2>${esc(actionTitle)}</h2><p>Автомобиль: <b>${esc(c.name)}</b><br>Получатель: <b>${dest}</b></p><code id="commandText">${esc(cmd)}</code><div class="notice">${isShortcuts?'Запуск Apple «Команды» не гарантирует отправку SMS. В первый раз iPhone может запросить подтверждение.':'В ручном режиме сначала скопируй текст и вставь его в «Сообщения».'} После возврата отметь результат только если действительно отправил SMS.</div><div class="dialog-actions"><button id="copyCmd" class="modalbtn">Копировать текст</button><a id="runCmd" class="modalbtn strong" href="${esc(goUrl)}">${isShortcuts?'Открыть «Команды»':'Открыть SMS'}</a></div><button id="confirmActuallySent" class="modalbtn full">✓ Я действительно отправил SMS</button><button id="cancelSend" class="modalbtn full">Не отправлял · закрыть</button>`);
 $('copyCmd').onclick=()=>copy(cmd);
 $('runCmd').addEventListener('click',async event=>{
   if(!isShortcuts) {
     event.preventDefault();
     await copy(cmd);
     log('Открыт интерфейс отправки',`${cmd}: это не доказательство отправки`,c);
     window.location.href=goUrl;
     return;
   }
   log('Открыт интерфейс отправки',`${cmd}: это не доказательство отправки`,c);
 });
 $('confirmActuallySent').onclick=()=>confirmSent();
 $('cancelSend').onclick=closeModal;
}
async function copy(text){try{await navigator.clipboard.writeText(text);toast('Команда скопирована')}catch(e){const textEl=$('commandText');if(textEl){const r=document.createRange();r.selectNodeContents(textEl);window.getSelection().removeAllRanges();window.getSelection().addRange(r);}toast('Выдели и скопируй команду вручную')}}
function confirmSent(){const item=queued;if(!item)return;const c=data.cars.find(x=>x.id===item.carId);if(!c){closeModal();return;}
 c.requested=item.cmd;c.requestedAt=Date.now();
 // Start is only a prediction, never confirmed output state.
 if(item.cmd==='START')c.estimateUntil=Date.now()+c.duration*60000;
 if(item.cmd==='STOP')c.estimateUntil=null;
 log(`Пользователь отметил SMS ${item.cmd}`,'Не подтверждено модулем',c);
 persist();closeModal();renderHome();toast('Записано как отправленное. Проверь ответ модуля.');
}
function renderHome(){const c=activeCar();$('homeCarName').textContent=c?.name||'Добавьте автомобиль';$('homeCarNumber').textContent=c?c.number:'Настройки каждого владельца сохраняются отдельно';$('durationLabel').textContent=(c?.duration||60)+' минут';$('syncDuration').textContent='Отправить время в модуль · TIME:'+(c?.duration||60);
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
 if(fresh){
   const s=c.lastStatus;
   const isAfterAction=c.requestedAt&&c.requestedAt>s.at;
   if(!isAfterAction){state.classList.add(s.on?'on':'off');text=s.on?'STATUS: выход включён':'STATUS: выход выключен';warning='Ответ STATUS вставлен вручную и не проверен по номеру отправителя.';}
   else{text=`Запрошена команда ${c.requested} · нет нового STATUS`;warning='Последнее введённое состояние устарело после новой команды.';}
 }else if(c?.requested){text=`${c.requested} · SMS отмечено пользователем`;warning='Новый STATUS ещё не введён. Отправка не подтверждает выполнение.';}
 if(c?.lastStatus&&!fresh&&!c.requested){text='STATUS устарел · проверь состояние';}
 if(!c){text='Добавьте автомобиль';warning='Сначала укажи номер SIM-карты GSM START.';}
 $('stateText').textContent=text;$('warningText').textContent=warning;
 $('lastConfirmed').textContent=c?.lastStatus?`${c.lastStatus.on?'Выход ON':'Выход OFF'} · ${dateLabel(c.lastStatus.at)}`:'Нет STATUS';
 $('batteryValue').textContent='Напряжение: '+(c?.lastStatus?.battery===null||c?.lastStatus?.battery===undefined?'—':`${c.lastStatus.battery.toFixed(1)} В`);
}
function changeDuration(diff){const c=requireCar();if(!c)return;const next=Math.min(120,Math.max(15,c.duration+diff));if(next===c.duration)return;c.duration=next;persist();renderHome();toast('Изменено локально. Для модуля отправь TIME:'+next);}
function renderCars(){const list=$('carList');if(!data.cars.length){list.innerHTML='<div class="empty card">Нет автомобилей. Добавь номер SIM-карты первого GSM START.</div>';return;}
 list.innerHTML=data.cars.map(c=>`<div class="card caritem ${c.id===data.selected?'active':''}"><button class="carselect" data-select="${esc(c.id)}"><strong>${esc(c.name)}</strong><small>${esc(c.number)} · ${c.duration} минут${c.id===data.selected?' · ✓ Выбран':''}</small></button><button class="editbtn" data-edit="${esc(c.id)}">Изменить</button></div>`).join('');
 list.querySelectorAll('[data-select]').forEach(b=>b.onclick=()=>{data.selected=b.dataset.select;persist();nav('Home')});
 list.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editCar(b.dataset.edit));}
function editCar(carId){const c=data.cars.find(x=>x.id===carId)||null;
 openModal(`<div class="eyebrow">${c?'НАСТРОЙКИ УСТРОЙСТВА':'НОВОЕ УСТРОЙСТВО'}</div><h2>${c?'Изменить автомобиль':'Добавить автомобиль'}</h2><label for="fName">Название</label><input id="fName" maxlength="80" placeholder="Газель NEXT" value="${esc(c?.name||'')}"><label for="fNumber">Номер SIM модуля</label><input id="fNumber" type="tel" inputmode="tel" placeholder="+79991234567" value="${esc(c?.number||'')}"><label for="fOwner">Мой номер (необязательно)</label><input id="fOwner" type="tel" inputmode="tel" placeholder="+79991234567" value="${esc(c?.owner||'')}"><label for="fDuration">Таймер</label><select id="fDuration">${durations.map(m=>`<option value="${m}" ${m===(c?.duration||30)?'selected':''}>${m} минут</option>`).join('')}</select><div class="notice">Номер модуля — это номер SIM800L. Настройка здесь не регистрирует твой номер в самом модуле. Привязку мастера нужно выполнять по инструкции к прошивке.</div><button class="modalbtn strong full" id="saveCar">Сохранить локально</button>${c?'<div class="button-row"><button class="pill" id="addUserBtn">Добавить разрешённый номер</button><button class="pill" id="changeMasterBtn">Регистрация мастера</button></div><button id="removeCar" class="text-danger">Удалить автомобиль</button>':''}`);
 $('saveCar').onclick=()=>{const name=$('fName').value.trim(),number=normalizePhone($('fNumber').value),owner=normalizePhone($('fOwner').value.trim()),duration=Number($('fDuration').value);
  if(!name||name.length>80){toast('Укажи название автомобиля');return;}
  if(!validPhone(number)){toast('Номер модуля нужен в формате +7…');return;}
  if(owner&&!validPhone(owner)){toast('Номер владельца нужен в формате +7…');return;}
  if(data.cars.some(x=>x.id!==carId&&x.number===number)){toast('Этот GSM-модуль уже добавлен');return;}
  if(c){const changed=c.number!==number;c.name=name;c.number=number;c.owner=owner;c.duration=duration;if(changed){c.estimateUntil=null;c.lastStatus=null;c.requested=null;c.requestedAt=null;}}
  else{const newCar={id:id(),name,number,owner,duration,estimateUntil:null,lastStatus:null,requested:null,requestedAt:null};data.cars.push(newCar);data.selected=newCar.id;}
  persist();closeModal();nav('Cars');toast('Сохранено на этом iPhone');};
 if(c){$('removeCar').onclick=()=>ask('Удалить автомобиль?',`Удалятся только данные ${c.name} на этом iPhone. На сам GSM-модуль это не влияет.`, 'Удалить',()=>{data.cars=data.cars.filter(x=>x.id!==c.id);if(data.selected===c.id)data.selected=data.cars[0]?.id||null;persist();renderCars();});
 $('changeMasterBtn').onclick=()=>{if(!c.owner){toast('Сначала введи свой номер телефона');return;}const cmd=commandMaster(c.owner);closeModal();ask('Мастер-номер', 'Команда '+cmd+' меняет или регистрирует мастер-номер. Используй только по инструкции и при физическом владении модулем.', 'Продолжить',()=>prepareCommand(cmd));};
 $('addUserBtn').onclick=()=>{if(!c.owner){toast('Сначала введи свой номер в настройках');return;}const cmd=commandAdd(c.owner);closeModal();ask('Разрешённый номер', 'Команда '+cmd+' добавляет номер в память модуля. Требуются полномочия мастера.', 'Продолжить',()=>prepareCommand(cmd));};
 }
}
function renderHistory(){const box=$('historyList');box.innerHTML=data.history.length?data.history.map(h=>`<div class="history-item card"><time>${esc(dateLabel(h.at))}</time><p><strong>${esc(h.action)}</strong></p><p>${esc(h.car)} · ${esc(h.note)}</p></div>`).join(''):'<div class="empty card">Пока нет записей. История сохраняется только на этом iPhone.</div>'}
function renderSettings(){$('shortcutName').value=data.settings.shortcut;$('sendMethod').value=data.settings.method;}
function pasteStatus(){const c=requireCar();if(!c)return;openModal(`<div class="eyebrow">ПРОВЕРКА SMS-ОТВЕТА</div><h2>Вставить STATUS</h2><p>Скопируй ответ из «Сообщений», проверь, что отправитель — SIM-карта твоего модуля, и вставь сюда.</p><textarea id="replyText" placeholder="LARIN COLD\nHeater: ON\nLeft: 14 min\nBattery: 14.6 V\nTime: 30 min" maxlength="1500"></textarea><div class="notice">Приложение не умеет доказать, что вставленный текст действительно получен от нужного номера. Введённый STATUS помечается как ручной.</div><button class="modalbtn strong full" id="checkReply">Прочитать ответ</button>`);
 $('checkReply').onclick=()=>{const parsed=parseReply($('replyText').value);if(parsed.kind==='invalid'||parsed.kind==='other'){toast(parsed.reason||'Не найден корректный ответ STATUS');return;}
 if(parsed.kind==='status'){c.lastStatus={...parsed,at:Date.now(),source:'manual'};c.estimateUntil=parsed.on?Date.now()+parsed.leftMinutes*60000:null;c.requested=null;c.requestedAt=null;log('Введён STATUS вручную',parsed.on?'Heater: ON':'Heater: OFF',c);}
 else if(parsed.kind==='ok'){log('Введён ответ OK','OK не подтверждает состояние выхода',c);}
 else if(parsed.kind==='error'){log('Введён отказ модуля',parsed.reason,c);}
 else if(parsed.kind==='balance'){log('Введён баланс',String(parsed.rub??'сумма не распознана'),c);}
 persist();closeModal();renderHome();toast(parsed.kind==='status'?'STATUS разобран. Источник введён вручную.':'Ответ записан в историю');};
}
async function exportData(){const output=JSON.stringify(data,null,2);const blob=new Blob([output],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='LARIN-GSM-START-backup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Сохрани резервную копию в «Файлы»');}
async function importData(file){if(file.size>200000){toast('Файл слишком большой');return;}try{const content=await file.text();const parsed=normalizedData(JSON.parse(content));if(!parsed||!Array.isArray(parsed.cars)){toast('Неподдерживаемый файл');return;}ask('Восстановить настройки?','Все текущие автомобили и история на этом iPhone будут заменены данными из файла.', 'Восстановить',()=>{data=parsed;persist();renderSettings();renderHome();toast('Данные восстановлены');});}catch(e){toast('Не удалось прочитать файл JSON');}}
function registerEvents(){document.querySelectorAll('.navitem').forEach(x=>x.onclick=()=>nav(x.dataset.page));$('menuSettings').onclick=()=>nav('Settings');$('switchCar').onclick=()=>nav('Cars');$('addCar').onclick=()=>editCar(null);$('minusDuration').onclick=()=>changeDuration(-15);$('plusDuration').onclick=()=>changeDuration(15);$('syncDuration').onclick=()=>{const c=requireCar();if(c)prepareCommand(commandTime(c.duration))};document.querySelectorAll('[data-action]').forEach(x=>x.onclick=()=>prepareCommand(x.dataset.action));$('showPaste').onclick=pasteStatus;$('closeDialog').onclick=closeModal;$('modalBackdrop').addEventListener('click',e=>{if(e.target===$('modalBackdrop'))closeModal()});$('clearHistory').onclick=()=>ask('Удалить историю?','Локальные записи исчезнут. Это не влияет на модуль.', 'Очистить',()=>{data.history=[];persist();renderHistory()});$('shortcutName').addEventListener('change',e=>{data.settings.shortcut=e.target.value.trim()||'LARIN GSM';persist()});$('sendMethod').addEventListener('change',e=>{data.settings.method=e.target.value;persist()});$('exportData').onclick=exportData;$('importData').onclick=()=>$('fileImport').click();$('fileImport').addEventListener('change',e=>{if(e.target.files[0])importData(e.target.files[0]);e.target.value='';});$('clearAllData').onclick=()=>ask('Удалить ВСЕ локальные данные?','Автомобили, номера, таймеры и история исчезнут на этом iPhone. Это не изменит настройки SIM800L.', 'Удалить всё',()=>{data={version:1,cars:[],selected:null,history:[],settings:{shortcut:'LARIN GSM',method:'shortcuts'}};persist();nav('Home')});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateCountdown()});
}
async function boot(){await loadData();registerEvents();renderHome();renderCars();renderSettings();renderHistory();setInterval(updateCountdown,1000);if('serviceWorker' in navigator&&location.protocol==='https:'){navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Offline cache not registered',e));}
 if(!data.cars.length){setTimeout(()=>toast('Для начала добавь свой GSM-модуль в разделе «Авто»'),800);}}
boot();