const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
class Element extends EventTarget {
  hidden = true; disabled = false; textContent = ''; value = ''; dataset = {}; checked = false;
  click() { if (!this.disabled) this.dispatchEvent(new Event('click')); }
  focus() { this.focused = true; }
  setAttribute(name, value) { (this.attrs ??= {})[name] = String(value); }
  getAttribute(name) { return this.attrs?.[name] ?? null; }
  querySelectorAll() { return []; }
  remove() {}
}
const elements = new Map();
const $ = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
// The globe menu in the header: the only place the language changes.
const langItems = ['ko', 'en', 'auto'].map(lang => Object.assign(new Element(), { dataset: { lang } }));
$('lang-menu').querySelectorAll = () => langItems;
const settings = ['music', 'effects', 'voice', 'reducedMotion'].map(key => Object.assign(new Element(), { dataset: { setting: key } }));
const entries = new Map([['gj-stars', '42'], ['other-app', 'untouched']]);
const localStorage = { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) };
const window = new EventTarget(); window.matchMedia = () => ({ matches: false });
let playing = true, downloads = 0;
window.ModuUpdates = { message: async () => ({ playing }) };
const document = {
  documentElement: { dataset: {} }, getElementById: $, addEventListener: () => {}, querySelectorAll: () => settings,
  body: { append: () => {} }, createElement: () => { const link = new Element(); link.click = () => downloads++; return link; }
};
const context = vm.createContext({
  window, document, localStorage, navigator: { serviceWorker: { controller: {} } }, location: { pathname: '/modu-kids/index.html' },
  URL, Blob, CustomEvent, setTimeout: (...args) => setTimeout(...args).unref(), clearTimeout
});
for (const name of ['data.js', 'parent.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets', name), 'utf8'), context);
const flush = () => new Promise(resolve => setTimeout(resolve, 10));
async function choose(file) {
  $('import-records').files = [file]; $('import-records').dispatchEvent(new Event('change')); await flush();
}
(async () => {
  // The language lives only in the globe menu; the settings have no language row.
  const home = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.doesNotMatch(home, /language-row|language-change/, 'no second language control in the settings');
  assert.equal((home.match(/id="lang-open"/g) || []).length, 1);
  $('lang-open').click();
  assert.equal($('lang-menu').hidden, false);
  assert.equal($('lang-open').getAttribute('aria-expanded'), 'true');
  assert.equal(langItems[2].focused, true, 'focus lands on the current choice');
  const voice = settings.find(element => element.dataset.setting === 'voice');
  voice.checked = false; voice.dispatchEvent(new Event('change'));
  assert.equal(window.ModuData.allowed('voice'), false);
  $('export-records').click(); assert.equal(downloads, 1);
  assert.match($('records-status').textContent, /다운로드/);
  const file = window.ModuData.snapshot(); file.records['gj-stars'] = '7';
  await choose({ size: 100, text: async () => JSON.stringify(file) });
  assert.equal($('restore-preview').hidden, false);
  assert.doesNotMatch($('restore-description').textContent, /쑥쑥 마을/);
  assert.equal(entries.get('gj-stars'), '42', 'selecting a file does not restore it');
  $('confirm-restore').click(); await flush();
  assert.equal(entries.get('gj-stars'), '42'); assert.match($('records-status').textContent, /다른 창/);
  playing = false; $('confirm-restore').click(); await flush();
  assert.equal(entries.get('gj-stars'), '7'); assert.equal(entries.get('other-app'), 'untouched');
  assert.equal($('restore-preview').hidden, true);
  await choose({ size: 100, text: async () => 'invalid' });
  assert.equal(entries.get('gj-stars'), '7'); assert.equal($('restore-preview').hidden, true);
  await choose({ size: 100, text: async () => JSON.stringify(file) });
  // Every game whose records are in the file is named in the preview, 쑥쑥 마을 included.
  await choose({ size: 100, text: async () => JSON.stringify({ ...file, records: { ...file.records, ssukssuk: JSON.stringify({ schema: 1, profiles: [{ id: 'a' }] }) } }) });
  assert.match($('restore-description').textContent, /글자 놀이터, 쑥쑥 마을$/);
    $('cancel-restore').click(); $('confirm-restore').click(); await flush();
  assert.equal(entries.get('gj-stars'), '7'); assert.equal($('restore-preview').hidden, true);
  let finishRead;
  const delayed = new Promise(resolve => { finishRead = resolve; });
  $('import-records').files = [{ size: 100, text: () => delayed }];
  $('import-records').dispatchEvent(new Event('change'));
  $('parent-guide').dispatchEvent(new Event('close'));
  finishRead(JSON.stringify(file)); await flush();
  assert.equal($('restore-preview').hidden, true, 'closing the menu cancels stale asynchronous file reads');
  console.log('PASS parent: language row opens the globe menu, settings save, backup download, preview before restore, open-game block, confirmation, cancellation, invalid/stale file handling.');
})().catch(error => { console.error(error); process.exitCode = 1; });
