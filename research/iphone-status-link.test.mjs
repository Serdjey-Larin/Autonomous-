import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as protocol from '../ios-pwa/protocol.mjs';
import * as freshness from '../ios-pwa/status-freshness.mjs';

// Run the actual importer and pending-request checks with synthetic browser state.
const script = readFileSync(new URL('../ios-pwa/app.js', import.meta.url), 'utf8')
  .replace(/^import .*;\r?$/gm, '').replace(/^boot\(\);\s*$/m, '');
const phone = '+70000000001';
const sms = 'LARIN COLD\nHeater: ON\nLeft: 20 min\nBattery: 12.9 V\nTime: 60 min';
const params = new URLSearchParams([['gsm-from', phone], ['gsm-status', sms]]).toString();

function fixture(suffix) {
  const store = new Map();
  const context = vm.createContext({
    ...protocol, ...freshness, URLSearchParams, phone,
    location: new URL('https://example.invalid/index.html' + suffix),
    localStorage: {
      getItem: key => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: key => store.delete(key),
    },
    document: {getElementById: () => null},
  });
  context.history = {replaceState: (_state, _title, path) => {
    context.location = new URL(path, context.location);
  }};
  const run = code => vm.runInContext(code, context);
  run(script);
  run(`data.cars = [{id:'A', slot:1, name:'Test A'}, {id:'B', slot:2, name:'Test B'}];
    directSettings.numbers = {1:phone, 2:'+70000000002'};
    toast = renderHome = log = persist = () => {};
    markSmsResponseExpected(data.cars[0], 'STATUS');`);
  return run;
}

for (const [label, suffix] of [
  ['empty URL fragment', ''], ['query only', '?' + params],
  ['unrecognized first key', '#probe=1&' + params],
]) {
  test(label, () => {
    const run = fixture(suffix);
    run('importStatusFromLink()');
    assert.match(run('linkDiag.opened'), /Параметры STATUS в адресе отсутствуют/);
    assert.equal(run('data.cars[0].lastStatus'), undefined);
  });
}

test('delivered fragment applies telemetry once and consumes pending request', () => {
  const run = fixture('#' + params);
  run('importStatusFromLink()');
  assert.equal(run('data.cars[0].lastStatus.on'), true);
  assert.equal(run('data.cars[0].lastStatus.battery'), 12.9);
  assert.equal(run('data.cars[0].lastStatus.leftMinutes'), 20);
  assert.ok(Math.abs(run('data.cars[0].estimateUntil - data.cars[0].lastStatus.at') - 1200000) < 1000);
  assert.equal(run('data.cars[1].lastStatus'), undefined);
  assert.equal(run('location.hash'), '');
  assert.equal(run('getSmsResponseExpected()'), null);
});

for (const [label, setup] of [
  ['other car pending', "markSmsResponseExpected(data.cars[1], 'STATUS')"],
  ['ambiguous sender', 'directSettings.numbers[2] = phone'],
  ['expired request', `let pending = getSmsResponseExpected();
    pending.at -= SMS_RESPONSE_WINDOW_MS + 1;
    localStorage.setItem(SMS_RESPONSE_PENDING_KEY, JSON.stringify(pending))`],
]) {
  test(label, () => {
    const run = fixture('#' + params);
    run(setup);
    run('importStatusFromLink()');
    assert.equal(run('data.cars.some(car => car.lastStatus)'), false);
  });
}
