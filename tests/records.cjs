const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../assets/data.js'), 'utf8');
function load(initial = {}, pathname = '/modu-kids/index.html') {
  const entries = new Map(Object.entries(initial));
  let failKey = null;
  const localStorage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => { if (key === failKey) { failKey = null; throw new Error('QuotaExceededError'); } entries.set(key, String(value)); },
    removeItem: key => entries.delete(key)
  };
  const window = new EventTarget();
  window.matchMedia = () => ({ matches: false });
  let canceled = 0;
  window.speechSynthesis = { cancel: () => canceled++ };
  const document = { documentElement: { dataset: {} } };
  vm.runInNewContext(source, { window, document, localStorage, location: { pathname }, CustomEvent, setTimeout, clearTimeout });
  return { api: window.ModuData, entries, window, document, failOnce: key => { failKey = key; }, canceled: () => canceled };
}
const raw = value => JSON.stringify(value);
const records = {
  'banjjak-tree-v1': raw({ name: '별이 <3', shape: 'classic', drawings: { a: 'data:image/png;base64,AAAA' }, orns: [], album: [] }),
  'banjjak-lite': '1',
  yogijogi: raw({ players: 1, sound: true, stickers: { cat: 3 } }),
  'yogijogi-art': raw({ page1: { fills: ['#ff0000'] } }),
  'gj-set': raw('kword'), 'gj-mode': raw('trace'), 'gj-seen': raw(['conㄱ', 'abcA']), 'gj-stars': '12', 'gj-soundok': 'true'
};
const a = load({ ...records, 'another-project:secret': 'unrelated' });
assert.deepEqual(JSON.parse(JSON.stringify(a.api.settings())), { music: true, effects: true, voice: true, reducedMotion: false });
const file = a.api.snapshot();
assert.deepEqual(JSON.parse(JSON.stringify(file.records)), records);
const verified = a.api.validate(JSON.stringify(file));
const b = load({ 'another-project:secret': 'preserve', 'modu-kids:settings': raw({ voice: false }), 'gj-stars': '99' });
b.api.restore(verified);
assert.equal(b.entries.get('gj-stars'), '12');
assert.equal(b.entries.get('another-project:secret'), 'preserve');
assert.equal(b.api.allowed('voice'), false);
for (const broken of [
  'not json', raw({ ...file, schema: 2 }), raw({ ...file, createdAt: 'invalid' }),
  raw({ ...file, records: { foreign: '1' } }), raw({ ...file, records: { 'gj-stars': '-1' } }),
  raw({ ...file, records: { 'gj-seen': '{}' } }), raw({ ...file, records: { 'gj-mode': raw('broken') } }),
  raw({ ...file, records: { 'banjjak-tree-v1': raw({ name: {} }) } }),
  raw({ ...file, records: { 'banjjak-tree-v1': '{"__proto__":{"polluted":true}}' } }),
  raw({ ...file, records: { 'banjjak-tree-v1': raw({ name: '<img src=x onerror=alert(1)>' }) } }),
  raw({ ...file, records: { 'banjjak-tree-v1': raw({ drawings: { x: 'data:image/svg+xml,<svg></svg>' } }) } }),
  raw({ ...file, records: {} })
]) {
  const before = [...b.entries];
  assert.throws(() => b.api.validate(broken));
  assert.deepEqual([...b.entries], before, 'validation must never write');
}
const before = [...b.entries].sort();
b.failOnce('yogijogi');
assert.throws(() => b.api.restore(file), /기존 기록은 유지/);
assert.deepEqual([...b.entries].sort(), before, 'quota error rolls back the whole record set');
a.api.setSetting('voice', false); assert.equal(a.api.allowed('voice'), false); assert.equal(a.canceled(), 1);
a.api.setSetting('effects', false); assert.equal(a.api.allowed('music'), true);
a.api.setSetting('reducedMotion', true); assert.equal(a.document.documentElement.dataset.moduReducedMotion, 'true');
assert.throws(() => a.api.setSetting('__proto__', false));
const c = load({ 'modu-kids:settings': '{invalid' }); assert.equal(c.api.allowed('voice'), true);
const d = load({}, '/modu-kids/yogijogi/yogijogi.html');
assert.equal(d.api.recent().name, '요기조기');
const e = load({ 'modu-kids:recent': raw('https://malicious.example') }); assert.equal(e.api.recent(), null);
console.log('PASS records: bitmap/text round trip, per-project keys, validation without mutation, quota rollback, preferences, recent game whitelist.');
