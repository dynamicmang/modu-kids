const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../yogijogi/yogijogi.html'), 'utf8');
function section(from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start + from.length);
  assert(start >= 0 && end > start, 'game code can be isolated for a regression check');
  return source.slice(start, end);
}

const fixture = {
  bunny: { f: { 3: '#ff4d4d' }, s: [{ r: 5, k: 'l', p: '#3d6bff', d: '161,70 176,76', w: 13 }] },
  robotLab: { f: { 23: 'wv' }, s: [{ r: 20, k: 't', p: 'cf', n: 'star', x: 169, y: 159, a: 0 }] }
};
const colors = vm.createContext({
  localStorage: { getItem: () => JSON.stringify(fixture) },
  addEventListener() {},
  document: { addEventListener() {} },
  starPts: () => '0,0 1,0 1,1'
});
vm.runInContext(section("const INK = ", 'const TICON =') +
  '\nthis.painting = { pages: PAGES, loadArt, pageSvg };', colors);
const { pages, loadArt, pageSvg } = colors.painting;
const detailed = Object.keys(pages).filter(key => pages[key].detail);
assert.equal(Object.keys(pages).length, 37);
assert.equal(detailed.length, 16);
for (const key of Object.keys(pages)) {
  if (pages[key].detail) assert(pages[key].sh.filter(region => !region.det).length >= 20, key);
  assert.match(pageSvg(key, null, key), /viewBox="0 0 400 300"/);
  assert.doesNotMatch(pageSvg(key, null, key), /NaN|undefined/);
}
assert.equal(loadArt('bunny').f[3], '#ff4d4d');
assert.equal(loadArt('bunny').s[0].p, '#3d6bff');
assert.equal(loadArt('robotLab').f[23], 'wv');
const restored = pageSvg('robotLab', loadArt('robotLab'), 'saved-');
assert.match(restored, /fill="url\(#saved-wv\)"/);
assert.match(restored, /fill="url\(#saved-cf\)"/);

const claw = vm.createContext({ X3: [-2.6, 2.6], Z3: [-1.5, 1.62] });
vm.runInContext(section('function setTarget3(', 'function led3(') +
  section('function wearsGrip3(', 'function release3(') +
  '\nthis.machine = { aim3, setTarget3, wearsGrip3 };', claw);
const { aim3, setTarget3, wearsGrip3 } = claw.machine;
const low = { px: 0, py: .45, pz: .3, gr: .42, top: .68, gy: .31 };
const high = { ...low, px: .1, py: 1.05 };
const machine = { bodies: [low, high] };
assert.equal(aim3(machine, 0, .3).item, high, 'a prize on top is reachable first');
assert.equal(aim3(machine, 0, .3, 1.8), null, 'fingers must reach the prize');
assert.equal(aim3(machine, 0, 1.2), null, 'aiming away from the pile must miss');
setTarget3(machine, 5, -4);
assert.deepEqual([machine.tx, machine.tz], [2.6, -1.5]);

const firm = { slip: 0, strength: .84, load: .27 };
const edge = { slip: 0, strength: .45, load: .52 };
let slipped = false;
for (let i = 0; i < 120; i++) {
  assert.equal(wearsGrip3(firm, 14, 1, 1 / 60), false);
  slipped ||= wearsGrip3(edge, 14, 1, 1 / 60);
}
assert.equal(slipped, true, 'a loose grip gives way under sustained motion');

const practice = vm.createContext({
  G: { mode: 'claw', key: 'plush', practice: true, seed: 4 },
  readyClaw: player => { player.phase = 'move'; },
  refillFlat: player => { player.pile.push('toy'); },
  fill3: player => { player.bodies.push('toy'); },
  ledDraw() {},
  led3() {}
});
vm.runInContext(section('async function startTry(', '// a toy that slipped:') +
  section('async function try3(', '// something dropped through the hole:') +
  '\nthis.ready = { startTry, try3 };', practice);
const flat = { pile: [], tries: 5 };
const spatial = { bodies: [], caught: [], tries: 5 };
Promise.all([practice.ready.startTry(flat), practice.ready.try3(spatial)]).then(() => {
  assert.deepEqual(flat, { pile: ['toy'], tries: 5, phase: 'move' });
  assert.deepEqual(spatial, { bodies: ['toy'], caught: [], tries: 5, phase: 'move' });
  console.log('PASS yogijogi: 37 sheets, artwork restore, claw aim and grip, and free practice refills in both machines.');
}).catch(error => { console.error(error); process.exitCode = 1; });
