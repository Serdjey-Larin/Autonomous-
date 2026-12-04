import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const docs=readFileSync(new URL('../SHORTCUTS_SETUP.html',import.meta.url),'utf8');
test('PWA has no direct SMS or phone deep links',()=>{
  assert.equal(/\bsmsHref\s*\(/.test(app),false);
  assert.equal(/\bshortcutUrl\s*\(/.test(app),false);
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
