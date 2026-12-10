const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../assets/data.js'), 'utf8');
function load(languages, saved) {
  const entries = new Map(saved ? [['modu-kids:language', JSON.stringify(saved)]] : []);
  const localStorage = { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) };
  const window = new EventTarget(); window.matchMedia = () => ({ matches: false });
  const document = { documentElement: { dataset: {} }, readyState: 'complete' };
  const context = vm.createContext({ window, document, localStorage, navigator: { languages, language: languages[0] }, CustomEvent });
  vm.runInContext(source, context);
  return { api: window.ModuData, document, entries };
}
// The browser's preferred languages decide, Korean or English; anything else is English.
assert.equal(load(['ko-KR', 'en-US']).api.lang(), 'ko');
assert.equal(load(['en-US', 'ko']).api.lang(), 'en');
assert.equal(load(['ja-JP', 'ko-KR']).api.lang(), 'ko');
assert.equal(load(['fr-FR']).api.lang(), 'en');
assert.equal(load([]).api.lang(), 'ko');
const english = load(['en-GB']);
assert.equal(english.document.documentElement.lang, 'en');
assert.equal(english.api.t('안녕', 'Hello'), 'Hello');
assert.equal(english.api.speechLang(), 'en-US');
// A grown-up's choice overrides the browser, and 'auto' goes back to following it.
const chosen = load(['en-US'], 'ko');
assert.equal(chosen.api.lang(), 'ko'); assert.equal(chosen.api.languageChoice(), 'ko');
chosen.api.setLanguage('auto'); assert.equal(chosen.entries.has('modu-kids:language'), false); assert.equal(chosen.api.lang(), 'en');
assert.throws(() => chosen.api.setLanguage('ja'));
assert.equal(load(['ko'], 'xx').api.languageChoice(), 'auto');
console.log('PASS language: browser default, override, fallback');
