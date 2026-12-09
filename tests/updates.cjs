const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
class Element extends EventTarget {
  hidden = true; disabled = false; textContent = '';
  click() { if (!this.disabled) this.dispatchEvent(new Event('click')); }
}
const elements = Object.fromEntries(['update-note', 'update-message', 'update-status', 'app-version', 'check-update', 'apply-update'].map(key => [key, new Element()]));
const sw = new EventTarget();
const window = new EventTarget();
let reloads = 0, checks = 0, deny = true, fail = false;
const waiting = new EventTarget();
waiting.postMessage = (message, ports) => { ports[0].postMessage({ accepted: !deny, playing: deny }); ports[0].close(); };
const reg = new EventTarget();
Object.assign(reg, { waiting, installing: null, update: async () => { checks++; if (fail) throw new Error('network'); } });
const navigator = { serviceWorker: sw, onLine: true };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/updates.js'), 'utf8'), {
  window, document: { getElementById: id => elements[id] }, navigator,
  location: { reload: () => reloads++ }, MessageChannel, setTimeout, clearTimeout
});
const flush = () => new Promise(resolve => setTimeout(resolve, 20));
(async () => {
  assert.equal(elements['check-update'].disabled, true, 'unsupported/unready update is not a dead button');
  window.ModuUpdates.setup(reg);
  assert.equal(elements['update-note'].hidden, false);
  sw.dispatchEvent(new Event('controllerchange')); assert.equal(reloads, 0, 'never reload without a user request');
  elements['apply-update'].click(); await flush();
  assert.equal(reloads, 0); assert.match(elements['update-message'].textContent, /다른 창/);
  assert.equal(elements['apply-update'].disabled, false, 'blocked updates can be retried');
  assert.equal(elements['apply-update'].textContent, '업데이트 적용');
  deny = false; elements['apply-update'].click(); await flush();
  assert.equal(elements['apply-update'].disabled, true);
  sw.dispatchEvent(new Event('controllerchange')); assert.equal(reloads, 1);
  reg.waiting = null;
  navigator.onLine = false; const before = checks;
  elements['check-update'].click(); await flush();
  assert.equal(checks, before); assert.match(elements['update-status'].textContent, /인터넷/);
  navigator.onLine = true; fail = true; elements['check-update'].click(); await flush();
  assert.match(elements['update-status'].textContent, /다시 시도/); assert.equal(elements['check-update'].disabled, false);
  fail = false; elements['check-update'].click(); await flush();
  assert.match(elements['update-status'].textContent, /확인을 마쳤/);
  console.log('PASS updates: no forced reload, explicit activation, other-game warning, offline/error retry and version text.');
})().catch(error => { console.error(error); process.exitCode = 1; });
