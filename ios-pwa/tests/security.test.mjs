import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const docs=readFileSync(new URL('../SHORTCUTS_SETUP.html',import.meta.url),'utf8');
test('Fresh install prefers direct SMS with explicit phone consent; protected Shortcuts remains optional',()=>{
  assert.equal(/\bsmsHref\s*\(/.test(app),false);
  assert.equal(/\bshortcutUrl\s*\(/.test(app),false);
  assert.match(app,/directSettings\.mode==='direct'/);
  assert.match(index,/id="directConsent"/);
  assert.ok(app.includes("$('directConsent').checked"));
  assert.ok(app.includes('nativeSmsUrl(cmd,selectedDirectNumber(car))'));
  assert.equal(/sms:\+|tel:\+/.test(app),false);
  assert.match(index,/data-action="CALL"/);
  assert.match(app,/prepareCommand\('TIME:'\+c\.duration\)/);
  assert.equal(/sendMethod|shortcutName|copyCmd/.test(index),false);
});
test('PWA never stores recipient in current car objects',()=>{
  assert.match(app,/paired:!oldHasRecipient&&item\.paired===true/);
  assert.match(app,/slot/);
  assert.match(app,/Shortcut/);
  assert.equal(/c\.number|c\.owner|deviceNumber|fNumber|fOwner/.test(app),false);
});
test('Native Shortcut requires fixed local dictionary and confirmation',()=>{
  assert.match(docs,/Словарь/);
  assert.match(docs,/подтвер/);
  assert.match(docs,/значение локального словаря/);
  assert.match(docs,/Shortcut Input как текст SMS/);
});

test('Shortcuts still opens directly and direct mode previews each SMS before opening Messages',()=>{
 const action=app.split('function prepareCommand(cmd){')[1].split('function rejectRepeatedStatus(')[0];
 assert.ok(action);
 assert.equal(action.includes('openModal('),false); // SMS composer lives in showSmsComposer()
 assert.ok(action.includes('window.location.href=goUrl;'));
 assert.ok(action.includes("directSettings.mode==='direct'"));
 assert.doesNotMatch(index,/id="pendingBar"/);
 assert.doesNotMatch(index,/Отметить отправку SMS/);
 assert.doesNotMatch(app,/function confirmSent\(/);
 assert.doesNotMatch(app,/function renderPending\(/);
 assert.doesNotMatch(app,/sessionStorage\.setItem\(PENDING_KEY,/);
 assert.match(app,/отправка не подтверждена/);
});

test('In-app update checks fresh release metadata without resetting cars',()=>{
 assert.match(index,/id="checkUpdate"/);
 assert.match(index,/id="appVersion"/);
 assert.ok(app.includes("fetch('./version.json?check='"));
 assert.ok(app.includes('reg.update()'));
 assert.ok(app.includes('location.replace(u.href)'));
 assert.ok(app.includes("const DIRECT_STORE='larin_gsm_ios_direct_v1'"));
 assert.ok(app.includes('localStorage.removeItem(DIRECT_STORE)'));
});

test('Status-from-clipboard reads only via explicit user tap and marks source unverified',()=>{
 assert.match(index,/id="statusEntryUpdate"/);
 assert.match(app,/function readStatusClipboard\(\)/);
 assert.match(app,/navigator\.clipboard\.readText\(\)/);
 assert.match(app,/source:'clipboard_manual'/);
 assert.match(app,/Отправитель не проверен/);
 assert.match(app,/\$\('statusEntryUpdate'\)\.onclick=statusEntryUpdateClick/);
});

test('Shortcuts deep link imports STATUS from URL fragment only, not request query',()=>{
 assert.match(app,/function importStatusFromLink\(trigger='open'\)/);
 assert.match(app,/location\.hash/);
 assert.match(app,/new URLSearchParams\(hash\.slice\(1\)\)/);
 assert.match(app,/source:'shortcut_link_unverified'/);
 assert.match(app,/carForStatusSender\(from,data\.cars,directSettings\.numbers\)/);
 assert.match(app,/!hash\.startsWith\('#gsm-from='\)/);
 assert.match(app,/history\.replaceState\(null,''/);
 assert.match(app,/window\.addEventListener\('hashchange',importStatusFromLink\)/);
 assert.match(app,/!\/\^\(\?:\[1-9\]/);
});

test('Auto STATUS only accepts a response while the same car has a recent local SMS request',()=>{
 const incoming=app.split("function importStatusFromLink(trigger='open'){")[1].split('// Inline fallback')[0];
 assert.ok(incoming);
 assert.match(app,/const SMS_RESPONSE_WINDOW_MS=5\*60\*1000/);
 assert.match(incoming,/const pending=getSmsResponseExpected\(\)/);
 assert.match(incoming,/!pending\|\|pending\.carId!==car\.id\|\|pending\.slot!==car\.slot/);
 assert.ok(incoming.indexOf('const pending=getSmsResponseExpected()')<incoming.indexOf('car.lastStatus={...parsed'));
 assert.match(incoming,/hideStatusEntryGate\(\)/);
 assert.match(incoming,/Отклонено: нет недавнего запроса/);
});

test('automatic STATUS saves parsed battery alongside heater time and renders it on the home screen',()=>{
 const imported=app.split("function importStatusFromLink(trigger='open'){")[1].split('// Inline fallback')[0];
 assert.ok(imported,'STATUS link importer is present');
 assert.match(imported,/const parsed=parseReply\(body\)/);
 assert.match(imported,/car\.lastStatus=\{\.\.\.parsed,at:Date\.now\(\),source:'shortcut_link_unverified'\}/);
 assert.match(imported,/car\.estimateUntil=parsed\.on\?Date\.now\(\)\+parsed\.leftMinutes\*60000:null/);
 assert.match(imported,/if\(data\.selected===car\.id\)renderHome\(\)/);
 assert.match(app,/\$\('batteryValue'\)\.textContent=c\?\.lastStatus\?\.battery==null\?'— В':c\.lastStatus\.battery\.toFixed\(1\)/);
 assert.match(index,/id="batteryValue"/);
});

test('Shortcut launch diagnostics distinguish stripped link payload from parsed STATUS without storing SMS data',()=>{
 assert.match(index,/id="linkDiagnostic"/);
 assert.match(app,/const LINK_DIAG_STORE=/);
 assert.match(app,/recordLinkDiagnostic\('opened','Параметры STATUS в адресе отсутствуют'\)/);
 assert.match(app,/recordLinkDiagnostic\('result','Успешно: STATUS для автомобиля '/);
 assert.match(app,/window\.addEventListener\('pageshow',/);
 assert.match(app,/window\.addEventListener\('focus',/);
 assert.match(app,/document\.addEventListener\('visibilitychange',/);
 assert.match(app,/function importStatusFromLink\(trigger='open'\)/);
 assert.doesNotMatch(app,/localStorage\.setItem\(LINK_DIAG_STORE,[^)]*body/);
 assert.match(app,/navigator\.clipboard\.readText\(\)/);
});

test('Single STATUS action locks all controls on launch but unlocks for emergency STOP after tap',()=>{
 assert.match(index,/id="statusEntryGate"/);
 assert.match(index,/aria-modal="true"/);
 assert.match(index,/id="statusEntryUpdate"/);
 const screen=index.split('id="statusEntryGate"')[1].split('</div>\n<script type="module"')[0];
 assert.equal((screen.match(/<button\b/g)||[]).length,1);
 assert.match(screen,/Обновить статус/);
 assert.doesNotMatch(screen,/data-action="(?:START|STOP)"/);
 assert.match(app,/function showStatusEntryGate\(\)/);
 assert.match(app,/\$\('app'\)\.inert=true/);
 assert.match(app,/\$\('app'\)\.inert=false/);
 assert.match(app,/\$\('statusEntryUpdate'\)\.onclick=statusEntryUpdateClick/);
 const tap=app.split('function statusEntryUpdateClick(){')[1].split('function renderLinkDiagnostics(){')[0];
 assert.ok(tap.indexOf('hideStatusEntryGate()')>=0);
 assert.ok(tap.indexOf('hideStatusEntryGate()')<tap.indexOf('readStatusClipboard().then'));
 assert.match(app,/if\(getSmsResponseExpected\(\)\)showStatusEntryGate\(\);setInterval\(updateCountdown,1000\)/);
 assert.match(app,/document\.addEventListener\('visibilitychange',/);
 assert.match(index,/type="button" id="statusEntryUpdate"/);
 assert.match(app,/navigator\.clipboard\.readText\(\)/);
});

test('STATUS overlay appears only following outbound SMS request, not on normal app opening',()=>{
 assert.match(app,/const SMS_RESPONSE_WINDOW_MS=5\*60\*1000/);
 assert.match(app,/function markSmsResponseExpected\(car,cmd\)/);
 assert.match(app,/if\(cmd==='CALL'\)return/);
 assert.match(app,/markSmsResponseExpected\(c,cmd\)/);
 assert.match(app,/function getSmsResponseExpected\(\)/);
 assert.match(app,/const pending=getSmsResponseExpected\(\);\s*if\(!pending\)return/);
 assert.match(app,/if\(getSmsResponseExpected\(\)\)showStatusEntryGate\(\);setInterval\(updateCountdown,1000\)/);
 assert.match(app,/if\(appBackgroundSince&&getSmsResponseExpected\(\)\)showStatusEntryGate\(\)/);
 assert.match(app,/function statusEntryUpdateClick\(\)\{\s*\/\/ Restore the flow proven on the iPhone in v0\.3\.9/);
 assert.match(app,/clearSmsResponseExpected\(\);\s*log\('STATUS вставлен из буфера обмена'/);
 assert.match(index,/После отправки SMS дождись ответного сообщения GSM START/);
 assert.match(index,/id="statusEntryUpdate"/);
});

test('Repeated STATUS never resets received-at date or heater estimate; stale state is explicit',()=>{
 assert.match(app,/import \{statusAlreadyProcessed,rememberStatusSignature,statusIsRecent\} from '\.\/status-freshness\.mjs'/);
 assert.match(app,/const fresh=statusIsRecent\(c\?\.lastStatus\)/);
 assert.match(app,/if\(rejectRepeatedStatus\(c,parsed\)\)return true/);
 assert.match(app,/if\(rejectRepeatedStatus\(car,parsed\)\)/);
 assert.match(app,/rememberStatusSignature\(c,parsed\)/);
 assert.match(app,/rememberStatusSignature\(car,parsed\)/);
 assert.match(app,/Данные от .* устарели · обновите состояние/);
 assert.match(app,/Совпадающие показания сами по себе не считаются повтором/);
 assert.match(index,/id="lastConfirmed"/);
 assert.match(app,/lastDuplicateAttemptAt/);
 assert.match(app,/recentStatusSignatures/);
});

test('Manual STATUS form is removed while single-tap clipboard import and errors stay available',()=>{
 assert.doesNotMatch(index,/id="showPaste"|id="replyText"|id="checkReply"/);
 assert.doesNotMatch(app,/function pasteStatus\(/);
 assert.doesNotMatch(app,/openModal\([^\n]*ПРОВЕРКА SMS-ОТВЕТА/);
 assert.doesNotMatch(app,/\$\('showPaste'\)\.onclick/);
 assert.match(index,/id="statusEntryUpdate"/);
 assert.match(index,/id="statusEntryUpdate"/);
 assert.match(app,/navigator\.clipboard\.readText\(\)/);
 assert.match(app,/iOS не разрешила автоматическую вставку/);
 assert.match(app,/iOS не поддерживает чтение буфера/);
 assert.match(app,/source:'clipboard_manual'/);
});

test('Single green STATUS button restores v0.3.9 gesture order and retains the inline fallback',()=>{
 const tap=app.split('function statusEntryUpdateClick(){')[1].split('function renderLinkDiagnostics(){')[0];
 assert.ok(tap.indexOf('readStatusClipboard().then')>=0);
 assert.ok(tap.indexOf('hideStatusEntryGate()')<tap.indexOf('readStatusClipboard().then'));
 assert.ok(tap.indexOf("nav('Home')")<tap.indexOf('readStatusClipboard().then'));
 assert.ok(tap.indexOf('clearSmsResponseExpected()')<tap.indexOf('readStatusClipboard().then'));
 assert.match(app,/if\(!handled\)showStatusPasteFallback\(\)/);
 assert.match(app,/function showStatusPasteFallback\(\)/);
 assert.match(app,/function onStatusPasteInput\(\)/);
 assert.match(app,/\$\('statusPasteInput'\)\.addEventListener\('input',onStatusPasteInput\)/);
 assert.match(index,/id="statusPasteFallback"/);
 assert.match(index,/id="statusPasteInput"/);
 assert.match(index,/id="statusPasteHint"/);
 assert.doesNotMatch(index,/id="checkReply"|id="showPaste"/);
 assert.doesNotMatch(app,/function pasteStatus\(/);
 assert.match(app,/navigator\.clipboard\.readText\(\)/);
 assert.match(app,/return false;/);
 assert.match(app,/return true;/);
});

test('0.4.4 migration removes stale duplicate-warning state without deleting actual STATUS',()=>{
 assert.match(app,/lastDuplicateAttemptAt:null, \/\/ Clear obsolete 0\.4\.0/);
 assert.match(app,/lastStatus:!oldHasRecipient&&item\.lastStatus/);
 assert.match(app,/const pending=getSmsResponseExpected\(\);\s*clearSmsResponseExpected\(\);\s*hideStatusEntryGate\(\)/);
 assert.doesNotMatch(app,/const handled=await readStatusClipboard\(\)/);
 assert.match(index,/id="statusEntryUpdate"/);
});

test('Repeated STATUS requests are never blocked by the old 30-second gate',()=>{
 assert.doesNotMatch(app,/lastStatusGateClick/);
 assert.match(app,/if\(appBackgroundSince&&getSmsResponseExpected\(\)\)showStatusEntryGate\(\)/);
 assert.match(app,/clearSmsResponseExpected\(\);\s*hideStatusEntryGate\(\)/);
});

test('Android-style home keeps all safety-critical SMS actions and old clipboard update',()=>{
 assert.match(index,/id="progressRing"/);
 assert.match(index,/id="timeRemaining"/);
 assert.match(index,/id="currentState"[^>]+data-action="STATUS"/);
 assert.match(index,/data-action="START"/);
 assert.match(index,/data-action="STOP"/);
 assert.match(index,/data-action="CALL"/);
 assert.match(index,/data-action="BALANCE"/);
 assert.match(index,/id="batteryValue"/);
 assert.match(index,/id="lastConfirmed"/);
 assert.match(index,/id="balanceValue"/);
 assert.match(index,/id="statusEntryUpdate"/);
 assert.match(index,/id="statusEntryUpdate"/);
 assert.match(index,/id="statusPasteFallback"/);
 assert.match(index,/id="switchCar"/);
 assert.match(index,/id="homeCarName"/);
 assert.match(index,/id="ringStatusLabel"/);
 assert.match(index,/id="ringTotal"/);
 assert.match(index,/data-duration="15"/);
 assert.match(index,/data-duration="30"/);
 assert.match(index,/data-duration="45"/);
 assert.match(index,/data-duration="60"/);
 assert.match(index,/data-duration="90"/);
 assert.match(index,/data-duration="120"/);
 assert.match(index,/id="openHistoryFromSettings"/);
 const tabs=[...index.matchAll(/class="navitem(?: active)?" data-page="([^"]+)"/g)].map(x=>x[1]);
 assert.deepEqual(tabs,['Home','Settings']);
 assert.match(app,/function selectDurationAndSend\(minutes\)/);
 assert.match(app,/prepareCommand\('TIME:'\+minutes\)/);
 assert.match(app,/window\.location\.href=goUrl/);
 assert.match(app,/readStatusClipboard\(\)\.then/);
 const tap=app.split('function statusEntryUpdateClick(){')[1].split('function renderLinkDiagnostics(){')[0];
 assert.ok(tap.indexOf('hideStatusEntryGate()')<tap.indexOf('readStatusClipboard().then'));
});
test('Android-theme home uses true local values, never a fabricated balance',()=>{
 const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
 assert.match(css,/#f3f9ff/i);
 assert.match(css,/#0b57c4/i);
 assert.match(css,/#1fa54a/i);
 assert.match(css,/#c8323c/i);
 assert.match(css,/@font-face\{font-family:Exo2/);
 assert.match(app,/\$\('balanceValue'\)\.textContent=Number\.isFinite\(c\?\.balanceRub\)/);
 assert.match(app,/\$\('batteryValue'\)\.textContent=c\?\.lastStatus\?\.battery/);
 assert.match(index,/Выбор времени откроет SMS для подтверждения/);
});

test('Round green Android-style countdown ring tracks actual remaining duration without modifying SMS flow',()=>{
 const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
 assert.match(index,/class="timer-ring-svg"/);
 assert.match(index,/class="timer-ring-track"/);
 assert.match(index,/id="progressArc"/);
 assert.match(index,/id="progressArcShine"/);
 assert.match(index,/pathLength="100"/);
 assert.match(css,/\.timer-ring-arc\{[^}]*stroke:#1fa54a/);
 assert.match(css,/stroke-linecap:round/);
 assert.match(css,/\.timer-ring-track\{stroke:#e2f1ff/);
 assert.match(app,/shown>0\?'ОСТАЛОСЬ':'ВЫКЛЮЧЕН'/);
 assert.match(app,/const percent=sec\?Math\.min\(100,Math\.max\(0,\(sec\/\(d\*60\)\)\*100\)\):0/);
 assert.match(app,/for\(const id of \['progressArc','progressArcShine'\]\)/);
 assert.match(app,/segment\.style\.strokeDasharray=dash/);
 assert.match(app,/segment\.style\.opacity=percent>0\?'1':'0'/);
 assert.match(index,/id="statusEntryUpdate"/);
 assert.match(app,/readStatusClipboard\(\)\.then/);
 assert.match(app,/window\.location\.href=goUrl/);
});

test('Dynamic SVG arc inline style wins over static CSS stroke-dasharray default',()=>{
 const js=app.split("for(const id of ['progressArc','progressArcShine'])")[1];
 assert.match(js,/segment\.style\.strokeDasharray=dash/);
 assert.doesNotMatch(js,/segment\.setAttribute\('stroke-dasharray'/);
});

test('Warm-up duration choices display only numbers, while SMS duration and ring units remain unchanged',()=>{
 const block=index.split('id="durationChoices"')[1].split('</div>')[0];
 const labels=[...block.matchAll(/data-duration="(\d+)">([^<]+)<\/button>/g)];
 assert.deepEqual(labels.map(x=>[x[1],x[2]]),[['15','15'],['30','30'],['45','45'],['60','60'],['90','90'],['120','120']]);
 assert.match(index,/id="ringTotal">из 30 мин/);
 assert.match(app,/prepareCommand\('TIME:'\+minutes\)/);
 assert.match(app,/readStatusClipboard\(\)\.then/);
});

test('Android original rounded call and chat icons are inlined and offline-safe',()=>{
 const home=index.split('<section id="pageHome"')[1].split('<section id="pageCars"')[0];
 assert.match(home,/class="android-call-icon"[^>]*><svg class="android-material-icon"/);
 assert.match(home,/id="androidMessages"[\s\S]*class="android-quick-icon"[\s\S]*<svg class="android-material-icon"/);
 assert.doesNotMatch(home,/>☎</);
 assert.doesNotMatch(home,/>♧</);
 assert.doesNotMatch(home,/>▢</);
 assert.match(home,/data-action="CALL"/);
});
test('Icon refresh preserves existing outgoing calls and no-internet clipboard STATUS',()=>{
 assert.match(app,/window\.location\.href=goUrl/);
 assert.match(app,/readStatusClipboard\(\)\.then/);
 assert.match(index,/id="statusEntryUpdate"/);
 assert.match(index,/id="statusEntryUpdate"/);
 assert.match(index,/data-action="START"/);
 assert.match(index,/data-action="STOP"/);
});

test('Home-screen logo is dot-free in new apple-touch-icon and PWA manifest',()=>{
 const source=readFileSync(new URL('../app-icon.svg',import.meta.url),'utf8');
 const manifest=JSON.parse(readFileSync(new URL('../manifest.webmanifest',import.meta.url),'utf8'));
 assert.match(source,/<circle cx="255" cy="256" r="220"/);
 assert.match(source,/fill="#ffffff"/);
 assert.match(source,/fill="#11d10e"/);
 assert.equal((source.match(/<circle /g)||[]).length,1);
 assert.match(index,/rel="apple-touch-icon" sizes="180x180" href="\.\/app-icon-v049-180\.png"/);
 assert.match(index,/href="\.\/app-icon-v049-192\.png"/);
 assert.equal(manifest.icons[0].src,'./app-icon-v049-192.png');
 assert.equal(manifest.icons[1].src,'./app-icon-v049-512.png');
 assert.match(app,/readStatusClipboard\(\)\.then/);
 assert.match(app,/window\.location\.href=goUrl/);
});

test('Android-style Settings renders core cards and keeps all previous operational IDs',()=>{
 for(const id of ['pageSettings','settingsCarName','settingsSimNumber','settingsEditCar','settingsChooseCar','settingsAddCar','settingsDeleteCar','settingsUsersList','settingsUsersAdd','settingsUsersRemove','settingsChangeMaster','settingsImportReply','settingsBalanceValue','settingsSetUssd','settingsQueryUssd','settingsCheckBalance','settingsDeleteUssd','settingsPrivacy','settingsRegisterMaster','settingsAdvanced','checkUpdate','appVersion','modeDirect','modeShortcuts','directConsent','saveDirect','exportData','importData','clearAllData']){
  assert.match(index,new RegExp('id="'+id+'"'),'Missing '+id);
 }
 for(const heading of ['Автомобиль и SIM-карта','Разрешённые номера','Баланс SIM-карты','Оформление','Информация']){
  assert.ok(index.includes(heading),'Missing section '+heading);
 }
 const tabs=[...index.matchAll(/class="navitem(?: active)?" data-page="([^"]+)"/g)].map(x=>x[1]);
 assert.deepEqual(tabs,['Home','Settings']);
});
test('Settings car sheet and admin SMS commands are attached safely',()=>{
 assert.match(app,/function openCarsSheet\(\)/);
 assert.match(app,/\$\('switchCar'\)\.onclick=openCarsSheet/);
 assert.match(app,/\$\('settingsChooseCar'\)\.onclick=openCarsSheet/);
 assert.match(app,/function removeSettingsCar\(\)/);
 assert.match(app,/ask\('Удалить автомобиль\?'/);
 assert.match(app,/\$\('settingsUsersList'\)\.onclick=openAllowedNumbersList/);
 assert.match(app,/commandAdd,commandDel,commandMaster,commandBalanceCode/);
 assert.match(app,/function showAdminCopyModal\(/);
 assert.match(app,/navigator\.clipboard\.writeText\(command\)/);
 assert.match(app,/Этот экран SMS не отправляет/);
 assert.match(app,/\$\('settingsCheckBalance'\)\.onclick=\(\)=>showAdminCopyModal\('Проверить баланс'/);
 assert.match(app,/\$\('settingsQueryUssd'\)\.onclick=/);
 assert.match(app,/commandBalanceCode,true,'ussd'/);
 assert.match(app,/data\.cars=data\.cars\.filter/);
});
test('Settings cannot fake Android SMS permissions, balance or notification support',()=>{
 assert.doesNotMatch(index,/Ответы модуля и уведомления|id="settingsNotifications"|id="settingsBatteryInfo"|id="settingsSound"/);
 assert.doesNotMatch(index,/id="settingsReceiveMode"|id="settingsLastStatus"|id="settingsLastStatusTime"|id="readStatusClipboard"/);
 assert.match(index,/id="settingsImportReply"/);
 assert.match(index,/id="statusEntryUpdate"/);
 assert.match(app,/\$\('settingsBalanceValue'\)\.textContent=Number\.isFinite\(c\?\.balanceRub\)/);
 assert.doesNotMatch(index,/id="settingsMyNumber"|<span>Ваш номер<\/span>/);
 assert.doesNotMatch(app,/\$\('settingsMyNumber'\)/);
 assert.doesNotMatch(index,/3 из 3/);
 assert.doesNotMatch(app,/\$\('settingsLastStatus'\)\.textContent/);
 assert.match(app,/function showReplyImportModal\(\)/);
 assert.match(app,/function statusEntryUpdateClick\(\)/);
 assert.match(app,/renderSettingsAndroid\(\)/);
});
test('Theme choices persist locally and follow iPhone appearance without disturbing SMS',()=>{
 for(const theme of ['light','dark','system']){
  assert.match(index,new RegExp('data-ui-choice="'+theme+'"'));
 }
 assert.match(app,/const UI_THEME_STORE='larin_gsm_ios_theme_v1'/);
 assert.match(app,/function loadUiTheme\(\)/);
 assert.match(app,/function chooseUiTheme\(choice\)/);
 assert.match(app,/localStorage\.setItem\(UI_THEME_STORE,choice\)/);
 assert.match(app,/window\.matchMedia\('\(prefers-color-scheme: dark\)'\)/);
 assert.match(app,/loadDirectSettings\(\);loadUiTheme\(\)/);
 assert.match(app,/readStatusClipboard\(\)\.then/);
 assert.match(app,/function statusEntryUpdateClick\(\)/);
 assert.match(index,/id="statusEntryUpdate"/);
});




test('Startup reminders are absent from the PWA interface and runtime',()=>{
 assert.doesNotMatch(index,/androidReminder|Напомнить о запуске/);
 assert.doesNotMatch(app,/openHeaterReminder|renderReminderHomeLabel|readReminderMarkers|reminder\.mjs/);
 const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 assert.doesNotMatch(sw,/reminder\.mjs/);
});


test('QR onboarding does not embed phone numbers or pretend automations install silently',()=>{
 const page=readFileSync(new URL('../setup.html',import.meta.url),'utf8');
 const config=JSON.parse(readFileSync(new URL('../setup-config.json',import.meta.url),'utf8'));
 assert.match(page,/Открыть GSM START/);
 assert.match(page,/На экран Домой/);
 assert.match(page,/Добавить автомобиль/);
 assert.match(page,/Apple «Команды» устанавливать и собирать не нужно/);
 assert.match(page,/STATUS/);
 assert.doesNotMatch(page,/Напомнить о запуске/);
 assert.equal(config.shortcutIcloudUrl,null);
 assert.ok(app.includes("let directSettings={mode:'direct',numbers:{}};"));
 assert.match(app,/id="fModuleNumber"/);
 assert.match(app,/id="fModuleConsent"/);
 assert.ok(app.includes("directSettings.numbers[slot]=moduleNumber;"));
 assert.match(index,/href="\.\/setup\.html"/);
 assert.match(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),/'\.\/setup\.html'/);
});


test('Android parity: outgoing SMS reviewed, copy fallback, module conversation and safe call',()=>{
 assert.match(app,/function showSmsComposer\(car,cmd\)/);
 for(const id of ['smsDraftBody','smsOpenPrefilled','smsCopyText','smsRecipientOpen'])assert.ok(app.includes(id));
 assert.match(app,/nativeSmsRecipientUrl\(selectedDirectNumber\(car\)\)/);
 assert.match(app,/navigator\.clipboard\.writeText\(cmd\)/);
 assert.match(app,/ask\('Подтвердить звонок'/);
 assert.match(app,/звонок ПЕРЕКЛЮЧАЕТ/i);
 assert.match(app,/const c=requireCar\(\);if\(!c\)return;window\.location\.href=directSettings\.mode==='direct'/);
 assert.doesNotMatch(app,/SMS успешно отправлено|Отопитель гарантированно включён/);
});

test('Android parity: user-pasted balance and reply information is local and never faked',()=>{
 assert.match(index,/id="settingsImportReply"/);
 assert.match(app,/function acceptManualReply\(car,raw\)/);
 assert.match(app,/function showReplyImportModal\(\)/);
 assert.match(app,/parsed\.kind==='balance'/);
 assert.match(app,/car\.balanceRub=/);
 assert.match(app,/balanceRub:!oldHasRecipient/);
 assert.match(app,/Вставить ответ GSM START/);
 assert.match(app,/Отправитель SMS и время его получения не проверяются/);
});


test('Android parity: administrative commands only ask for a phone and Prepare SMS in the first dialog',()=>{
 const compact=app.split('function showAdminCopyModal(')[1].split('function adminUserCommand(')[0];
 assert.ok(compact);
 for(const id of ['adminTargetPhone','adminBuildSms','adminCancelSms'])assert.ok(compact.includes(id));
 assert.match(compact,/admin-compact-open/);
 assert.match(compact,/Подготовить SMS/);
 assert.match(compact,/Отмена/);
 assert.doesNotMatch(compact,/adminSmsText|adminCopySms|adminOpenSms|id="adminFallbackText"/);
 for(const title of ['Добавить пользователя','Удалить пользователя','Передать мастер-номер','Код проверки баланса','Проверить баланс'])assert.ok(app.includes(title));
 const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
 assert.match(css,/body\.admin-compact-open \.overlay\{align-items:center/);
 assert.match(css,/admin-compact-field input/);
 assert.match(css,/admin-compact-title/);
 assert.match(app,/nativeAdminSmsUrl\(cmd,selectedDirectNumber\(car\)\)/);
 assert.match(app,/function showAdminFallback\(car,command\)/);
 assert.match(app,/Этот экран SMS не отправляет/);
});


test('Android parity: BALANCE and IMEI drafts do not invalidate a previously received heater STATUS',()=>{
 assert.match(app,/const affectsHeater=cmd==='START'\|\|cmd==='STOP'\|\|cmd==='CALL'\|\|cmd\.startsWith\('TIME:'\)/);
 assert.match(app,/if\(affectsHeater\)\{/);
 assert.match(app,/c\.requested\?'ЖДЁМ STATUS'/);
 assert.match(app,/Команда \$\{c\.requested\} подготовлена/);
});

test('Administrative SMS and BALANCE never create a STATUS-only entry overlay',()=>{
 assert.match(app,/if\(!\/\^\(\?:START\|STOP\|STATUS\|TIME:/);
 assert.match(app,/if\(cmd==='CALL'\)return/);
 assert.match(app,/function markSmsResponseExpected\(car,cmd\)/);
});

test('Single tap on Home Balance opens Messages directly with BALANCE and selected module',()=>{
 assert.match(index,/class="android-info-card android-balance" id="homeBalance" type="button" data-action="BALANCE"/);
 assert.match(app,/\$\('homeBalance'\)\.onclick=openHomeBalanceSms/);
 const action=app.split('function openHomeBalanceSms(){')[1].split('function prepareCommand(cmd){')[0];
 assert.ok(action);
 assert.match(action,/nativeSmsUrl\('BALANCE',phone\)/);
 assert.match(action,/window\.location\.href=goUrl/);
 assert.match(action,/selectedDirectNumber\(car\)/);
 assert.match(action,/validPhone\(phone\)/);
 assert.match(action,/directSettings\.mode!=='direct'/);
 assert.doesNotMatch(action,/openModal\(|showSmsComposer\(|showAdminCopyModal\(|shortcutActionUrl\(/);
 assert.match(app,/\$\('settingsCheckBalance'\)\.onclick=\(\)=>showAdminCopyModal/);
});

test('Home duration selection goes directly to native Messages with TIME:XX and no dialog in direct mode',()=>{
 assert.match(index,/id="durationChoices"/);
 for(const m of [15,30,45,60,90,120])assert.match(index,new RegExp('data-duration="'+m+'"'));
 const fn=app.split('function selectDurationAndSend(minutes){')[1].split('function renderCars(){')[0];
 assert.ok(fn);
 assert.match(fn,/const command='TIME:'\+minutes/);
 assert.match(fn,/nativeSmsUrl\(command,phone\)/);
 assert.match(fn,/actionToken\('TIME',c.slot,minutes\)/);
 assert.match(fn,/directSettings\.mode==='direct'/);
 assert.match(fn,/window\.location\.href=goUrl/);
 assert.doesNotMatch(fn,/showSmsComposer\(|openModal\(|showAdminCopyModal\(/);
 assert.match(fn,/prepareCommand\('TIME:'\+minutes\)/); // protected mode is retained
 assert.match(app,/\$\('homeBalance'\)\.onclick=openHomeBalanceSms/);
});

test('Home STATUS launches Messages immediately with selected GSM module, no PWA popup',()=>{
 assert.match(index,/id="currentState" type="button" data-action="STATUS"/);
 assert.match(app,/\$\('currentState'\)\.onclick=openHomeStatusSms/);
 const action=app.split('function openHomeStatusSms(){')[1].split('function prepareCommand(cmd){')[0];
 assert.ok(action);
 assert.match(action,/nativeSmsUrl\('STATUS',phone\)/);
 assert.match(action,/selectedDirectNumber\(car\)/);
 assert.match(action,/validPhone\(phone\)/);
 assert.match(action,/markSmsResponseExpected\(car,'STATUS'\)/);
 assert.match(action,/window\.location\.href=goUrl/);
 assert.doesNotMatch(action,/openModal\(|showSmsComposer\(|showAdminCopyModal\(/);
 assert.doesNotMatch(action,/^\s*await\s/m);
 assert.match(action,/prepareCommand\('STATUS'\)/); // protected transport fallback
 assert.match(app,/\$\('homeBalance'\)\.onclick=openHomeBalanceSms/);
 assert.match(app,/function selectDurationAndSend\(minutes\)/);
});

test('iPhone Settings omits nonfunctional replies and notifications panel but keeps STATUS import',()=>{
 assert.doesNotMatch(index,/Ответы модуля и уведомления|as-responses-title/);
 for(const id of ['settingsNotifications','settingsBatteryInfo','settingsSound','settingsReceiveMode','settingsLastStatus','settingsLastStatusTime','readStatusClipboard']){
  assert.equal(index.includes('id="'+id+'"'),false,'Removed '+id);
  assert.equal(app.includes("$('"+id+"')"),false,'Stale JS binding '+id);
 }
 assert.match(index,/id="settingsImportReply"/);
 assert.match(app,/\$\('settingsImportReply'\)\.onclick=showReplyImportModal/);
 assert.match(index,/id="statusEntryUpdate"/);
 assert.match(app,/readStatusClipboard\(\)\.then/);
 assert.match(app,/function acceptManualReply\(car,raw\)/);
});

test('Home START and STOP open iPhone Messages directly, without SMS preview popup',()=>{
 const prepare=app.split('function prepareCommand(cmd){')[1].split('function rejectRepeatedStatus(')[0];
 assert.ok(prepare);
 assert.match(index,/data-action="START"/);
 assert.match(index,/data-action="STOP"/);
 assert.match(prepare,/if\(action==='START'\|\|action==='STOP'\)\{/);
 assert.match(prepare,/nativeSmsUrl\(action,selectedDirectNumber\(c\)\)/);
 assert.match(prepare,/markSmsResponseExpected\(c,action\)/);
 assert.match(prepare,/recordPreparedAction\(c,action\)/);
 assert.match(prepare,/window\.location\.href=smsUrl/);
 const start=prepare.indexOf("if(action==='START'||action==='STOP')");
 const fallback=prepare.indexOf('showSmsComposer(c,cmd)');
 assert.ok(start>=0&&fallback>start,'Direct control must precede modal composer fallback');
 const branch=prepare.slice(start,fallback);
 assert.doesNotMatch(branch,/showSmsComposer\(|openModal\(|await /);
 assert.match(prepare,/shortcutActionUrl\(action,c.slot,minutes,SHORTCUT_NAME\)/);
 assert.match(app,/function markSmsResponseExpected\(car,cmd\)/);
 assert.match(app,/function showStatusEntryGate\(\)/);
});

test('STATUS entry screen visually matches the Android Home while keeping one safe action',()=>{
 const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
 const gate=index.split('id="statusEntryGate"')[1].split('</div>\n<script type="module"')[0];
 assert.match(index,/class="status-entry-header"/);
 assert.match(index,/class="status-entry-logo" src="\.\/larin-cold-logo\.png"/);
 assert.match(index,/class="status-entry-sticker">START/);
 assert.match(index,/class="status-entry-ring"/);
 assert.match(index,/class="status-entry-description"/);
 assert.match(index,/После отправки SMS дождись ответного сообщения GSM START/);
 assert.match(index,/Время получения и отправитель не проверяются/);
 assert.match(index,/id="statusEntryUpdate"/);
 assert.equal((gate.match(/<button\b/g)||[]).length,1);
 assert.match(css,/\.status-entry-gate\{/);
 assert.match(css,/background:#f3f9ff;color:#08306e/);
 assert.match(css,/\.status-entry-panel\{/);
 assert.match(css,/border:2px solid #cfe7fb;border-radius:29px;background:#fff/);
 assert.match(css,/\.status-entry-update\{/);
 assert.match(css,/background:#1fa54a;color:#fff/);
 assert.match(css,/body\[data-ui-mode="dark"\] \.status-entry-gate/);
 assert.match(css,/@media\(max-width:350px\)/);
 assert.match(app,/\$\('statusEntryUpdate'\)\.onclick=statusEntryUpdateClick/);
 assert.match(app,/function showStatusEntryGate\(\)/);
});

test('Vehicle form auto-allocates a stable internal slot without asking the iPhone user',()=>{
 const edit=app.split('function editCar(carId){')[1].split('function renderHistory(){')[0];
 assert.ok(edit);
 assert.doesNotMatch(edit,/id="fSlot"|\$\('fSlot'\)|Номер слота автомобиля|Газель NEXT/);
 assert.match(edit,/const assigned=new Set\(data\.cars\.map\(x=>x\.slot\)\)/);
 assert.match(edit,/const slot=c\?\.slot\|\|Array\.from\(\{length:MAX_LOCAL_SLOT\}/);
 assert.match(edit,/if\(!slot\)\{toast\('Достигнут лимит автомобилей \(50\)'\)/);
 assert.match(edit,/placeholder="Введите название автомобиля"/);
 assert.match(edit,/const name=\$\('fName'\)\.value\.trim\(\),paired=/);
 assert.match(edit,/directSettings\.numbers\[slot\]=moduleNumber/);
 assert.doesNotMatch(edit,/c\.slot=slot/);
 // Deleting an automobile MUST still clear its per-slot SIM recipient; editing must not.
 const saveOnly=edit.split("$('saveCar').onclick=()=>{")[1].split("if(c)$('removeCar').onclick")[0];
 assert.ok(saveOnly);
 assert.doesNotMatch(saveOnly,/delete directSettings\.numbers\[c\.slot\]/);
 assert.match(edit,/if\(c\)\$\('removeCar'\)\.onclick=/);
 assert.match(edit,/if\(c\)\{const unpaired=c\.paired&&!paired;c\.name=name;c\.paired=paired/);
 assert.match(app,/function normalizedData\(raw\)/);
 assert.match(app,/const requestedSlot=Number\(item\.slot\)/);
 assert.doesNotMatch(index,/id="fSlot"|Газель NEXT/);
 assert.doesNotMatch(readFileSync(new URL('../setup.html',import.meta.url),'utf8'),/Газель NEXT/);
 assert.match(app,/:'Слот №'\+c\.slot\+' · '/); // Shortcuts-only slot label preserved in Garage
});

test('Garage matches home design and car editor no longer changes heater duration',()=>{
 const edit=app.split('function editCar(carId){')[1].split('function renderHistory(){')[0];
 const garage=app.split('function renderCars(){')[1].split('function editCar(carId){')[0];
 const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
 assert.doesNotMatch(edit,/id="fDuration"|\$\('fDuration'\)|<label for="fDuration">|c\.duration=duration/);
 assert.match(edit,/const newCar=\{id:id\(\),name,slot,paired,duration:30,/);
 assert.match(app,/function selectDurationAndSend\(minutes\)/);
 assert.match(app,/nativeSmsUrl\(command,phone\)/);
 assert.match(garage,/data-select=/);
 assert.match(garage,/data-edit=/);
 assert.match(garage,/selectedDirectNumber\(c\)/);
 assert.match(garage,/class="garage-car-status/);
 assert.match(garage,/c\.id===data\.selected/);
 assert.match(index,/id="garageBack"/);
 assert.match(index,/class="garage-logo" src="\.\/larin-cold-logo\.png"/);
 assert.match(index,/id="pageCars" class="page garage-page"/);
 assert.match(app,/\$\('garageBack'\)\.onclick=\(\)=>nav\('Home'\)/);
 assert.match(css,/body:has\(#pageCars\.active\)\{background:#f3f9ff/);
 assert.match(css,/#pageCars \.caritem\{/);
 assert.match(css,/body\.garage-editor-open \.dialog\{/);
 assert.match(css,/body\[data-ui-mode="dark"\]:has\(#pageCars\.active\)/);
});

test('Car and SIM Settings shows only selected car and module SIM number',()=>{
 const card=index.split('aria-labelledby="as-car-title"')[1].split('</section>')[0];
 assert.ok(card);
 assert.match(card,/id="settingsCarName"/);
 assert.match(card,/id="settingsSimNumber"/);
 assert.doesNotMatch(card,/Ваш номер|settingsMyNumber|Не сохраняется/);
 assert.match(app,/\$\('settingsCarName'\)\.textContent=/);
 assert.match(app,/\$\('settingsSimNumber'\)\.textContent=/);
 assert.doesNotMatch(app,/\$\('settingsMyNumber'\)/);
});

test('Simplified Settings keeps useful data tools and isolates service diagnostics',()=>{
 const settings=index.split('id="pageSettings"')[1].split('</main>')[0];
 assert.match(settings,/id="as-first-setup-title"/);
 assert.match(settings,/id="settingsRegisterMaster"/);
 assert.match(settings,/id="as-data-title"/);
 for(const id of ['exportData','importData','fileImport','clearAllData','openHistoryFromSettings','modeShortcuts','modeDirect','directConsent','saveDirect','removeDirect','linkDiagnostic','settingsAdvanced'])assert.match(settings,new RegExp('id="'+id+'"'));
 assert.doesNotMatch(settings,/Дополнительно · SMS, диагностика и резервные копии/);
 assert.doesNotMatch(settings,/webapp:\/\/jovial-bubblegum/);
 assert.doesNotMatch(settings,/id="openCarsFromSettings"/);
 assert.match(settings,/Резервная копия не содержит номера SIM-карт/);
 assert.match(settings,/Сервисные настройки · для поддержки/);
});
test('Initial master registration opens user-confirmed native SMS without storing their number',()=>{
 const fn=app.split('function registerFirstMaster(){')[1].split('function showSettingsInfo(')[0];
 assert.ok(fn);
 assert.match(fn,/const car=activeCar\(\)/);
 assert.match(fn,/validPhone\(selectedDirectNumber\(car\)\)/);
 assert.match(fn,/id="firstMasterPhone"/);
 assert.match(fn,/id="firstMasterConfirm"/);
 assert.match(fn,/\$\('firstMasterConfirm'\)\.checked/);
 assert.match(fn,/commandMaster\(number\)/);
 assert.match(fn,/isAllowedSms\(command\)/);
 assert.match(fn,/nativeAdminSmsUrl\(command,selectedDirectNumber\(car\)\)/);
 assert.match(fn,/window\.location\.href=goUrl/);
 assert.doesNotMatch(fn,/localStorage\.setItem|directSettings\.numbers\[.*\]=number|fetch\(/);
 assert.match(app,/\$\('settingsRegisterMaster'\)\.onclick=registerFirstMaster/);
 assert.match(app,/data=parsed;directSettings=\{mode:'direct',numbers:\{\}\}/);
});
