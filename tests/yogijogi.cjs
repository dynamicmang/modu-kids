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
  bunny: { f: { 3: '#ff4d4d', 5: '#7fd0ff' }, s: [
    { r: 3, k: 'l', p: '#39c998', d: '161,70 176,76', w: 13 },
    { r: 5, k: 'l', p: '#3d6bff', d: '161,70 176,76', w: 13 },
    { r: 5, k: 'l', p: '#ffffff', d: '170,65 170,82', w: 26 },
    { r: 5, k: 'l', p: '#ffffff', d: '176,77 179,82', w: 13 },
    { r: null, k: 'l', p: '#fca444', d: '161,70 176,76', w: 13 }
  ] },
  robotLab: { authors: ['fox', 'unknown', 'fox', 'bunny', 'bear'], mix: '#9d62d8', f: { 23: 'wv' }, s: [
    { r: 20, k: 't', p: 'cf', n: 'star', x: 169, y: 159, a: 0 },
    { r: null, k: 'l', p: '#39c998', d: '40,145 330,145', w: 13 },
    { r: null, k: 'e', d: '180,120 180,170', w: 26 },
    { r: null, k: 'l', p: '#fca444', d: '170,145 190,145', w: 6 },
    { r: null, k: 'l', p: '#9d62d8', d: '60,130 90,170', w: 13, m: true },
    { r: null, k: 't', p: '#9d62d8', n: 'paw', x: 25, y: 245, a: 0, trail: '56,245 87,245' },
    { r: null, k: 'splash', p: '#66af5e', x: 290, y: 215, a: 42, z: 1 },
    { r: null, k: 'splash', p: '#ff4d4d', x: 150, y: 200, a: 12, z: 7 }
  ] },
  muralRailStation: { f: { 0: '#7fd0ff' }, authors: ['sprout'], mix: '#66af5e' },
  muralRailBridge: { f: { 0: '#ffd93d' }, authors: ['cloud'], s: [
    { r: null, k: 'l', p: '#39c998', d: '30,100 80,100', w: 13 },
    { r: null, k: 'e', d: '60,95 60,106', w: 26 },
    { r: null, k: 't', p: '#9d62d8', n: 'paw', x: 15, y: 90, trail: '46,90', a: 0 }
  ] },
  muralRailBeach: { authors: ['sunshine'], s: [{ r: null, k: 'splash', p: '#66af5e', x: 200, y: 260, a: 42, z: 1 }] }
};
let storedArt;
const colors = vm.createContext({
  localStorage: { getItem: () => JSON.stringify(fixture), setItem: (_, data) => { storedArt = JSON.parse(data); } },
  setTimeout() {}, clearTimeout() {},
  addEventListener() {},
  document: { addEventListener() {} },
  starPts: () => '0,0 1,0 1,1',
  tt: ko => ko
});
vm.runInContext(section("const INK = ", 'const TICON =') +
  '\nthis.painting = { pages: PAGES, loadArt, pageSvg, connectedRegions, saveArtSoon, flushArt, mixPaints, extendStickerTrail, themes: COLOR_THEMES, pageTheme: PAGE_THEME, sounds: PAGE_SOUNDS, pageSound };', colors);
const { pages, loadArt, pageSvg, connectedRegions, mixPaints, extendStickerTrail, themes, pageTheme, sounds, pageSound } = colors.painting;
// every picture sits in exactly one theme chip, and every sound belongs to a real picture
const themed = Object.values(themes).flatMap(([, , keys]) => keys.split(' '));
assert.equal(new Set(themed).size, themed.length, 'no picture is in two themes');
assert.deepEqual([...themed].sort(), Object.keys(pages).filter(key => !pages[key].mural && !pages[key].width).sort());
for (const key of Object.keys(sounds)) assert(pages[key], `${key} has a sound and a picture`);
assert.equal(pageSound('flowerHat'), '멍멍!');
assert.equal(pageSound('gimbap'), '냠냠!', 'food without a sound of its own says yum');
assert.equal(pageSound('rainbow'), '');
// English: every picture has an English name, and picture ideas and paint names switch to English
const english = vm.createContext({ localStorage: { getItem: () => null, setItem() {} }, setTimeout() {}, clearTimeout() {}, addEventListener() {},
  document: { addEventListener() {} }, starPts: () => '0,0 1,0 1,1', tt: (ko, en) => en });
vm.runInContext(section("const INK = ", 'const TICON =') + '\nthis.english = { pages: PAGES, paintName, artistName };', english);
for (const [key, page] of Object.entries(english.english.pages)) {
  assert(page.en && !/[가-힣]/.test(page.en), `${key} has an English name`);
  assert(!/[가-힣]/.test((page.ideas || []).join('')), `${key} ideas are in English`);
}
assert.equal(english.english.paintName('#ff4d4d'), 'Red');
assert.equal(english.english.paintName('#123456'), 'Mixed color');
assert.equal(english.english.artistName('sunshine'), 'Sunshine');
assert.equal(pages.bunny.name, '토끼', 'Korean names stay the default');
assert.equal(mixPaints('#ff4d4d', '#3d6bff'), '#9d62d8', 'red and blue make purple');
assert.equal(mixPaints('#ffd93d', '#3d6bff'), '#66af5e', 'yellow and blue make green');
assert.equal(mixPaints('#3d6bff', '#ffd93d'), '#66af5e', 'selection order does not affect a mix');
assert.equal(mixPaints('#33354a', '#ffffff'), '#999aa5');
const draggedStamp = { x: 20, y: 80, trail: [] };
assert.equal(extendStickerTrail(draggedStamp, 27, 80).length, 0);
assert.equal(extendStickerTrail(draggedStamp, 117, 80).length, 3);
assert.equal(JSON.stringify(draggedStamp.trail), '[[51,80],[82,80],[113,80]]');
const detailed = Object.keys(pages).filter(key => pages[key].detail);
assert.equal(Object.values(pages).filter(page => !page.mural && !page.width).length, 190);
assert.equal(Object.values(pages).filter(page => page.mural).length, 3);
assert.equal(detailed.length, 75);
const smallMurals = Object.keys(pages).filter(key => pages[key].sections?.length === 2);
assert.deepEqual(smallMurals, ['flowerMural', 'picnicMural', 'roofMural', 'shellMural']);
for (const key of smallMurals) {
  const page = pages[key];
  assert.equal(page.width, 800);
  assert.equal(page.sections[1].x, 400);
  assert(page.sections.every(({ first, last }) => page.sh.slice(first, last).filter(shape => !shape.det).length >= 10), key);
  assert.deepEqual([...connectedRegions(key, 0)], [0, page.sections[1].first]);
  assert(page.ideas.length >= 2 && page.ideas.every(idea => idea.length));
}
const liveKinds = new Set(['hop', 'bounce', 'float', 'drift', 'pulse', 'spin', 'wiggle', 'sway', 'swing', 'drive', 'fly', 'puff', 'flag', 'flap', 'launch', 'swim', 'boing']);
for (const key of Object.keys(pages)) {
  if (pages[key].detail) assert(pages[key].sh.filter(region => !region.det).length >= 20, key);
  // a finished picture's moves: known kinds, real shapes, groups that never overlap, never the background
  let end = 0;
  for (const { kind, a, b } of pages[key].lv || []) {
    assert(liveKinds.has(kind) && a >= 1 && a <= b && b < pages[key].sh.length && a >= end, `${key} ${kind} ${a}-${b}`);
    end = b + 1;
  }
  const svg = pageSvg(key, null, key);
  // each moving group appears twice: once with its colors and once in the line art drawn above the brush paint
  assert.equal((svg.match(/<g class="lv /g) || []).length, pages[key].sections ? 0 : (pages[key].lv || []).length * 2, key);
  assert.match(svg, /<g class="free-ink">[^]*<g class="line-top" pointer-events="none" style="mix-blend-mode:multiply">[^]*<g class="sticker-top">/, key);
  assert.match(pageSvg(key, null, key), new RegExp(`viewBox="0 0 ${pages[key].width || 400} 300"`));
  assert.doesNotMatch(pageSvg(key, null, key), /NaN|undefined/);
}
const rail = loadArt('railMural');
const sky = [...connectedRegions('railMural', 0)];
assert.equal(sky.length, 3);
assert.deepEqual([...connectedRegions('railMural', sky[2])], sky);
assert.deepEqual(sky.map(r => rail.f[r]), ['#7fd0ff', '#ffd93d', undefined], 'saved sky colors survive until the sky is repainted');
assert.deepEqual([...rail.authors], ['sprout', 'cloud', 'sunshine']);
assert.equal(rail.mix, '#66af5e');
assert.equal(JSON.stringify(rail.s[0].d), '[[430,100],[480,100]]');
assert.equal(JSON.stringify(rail.s[2].trail), '[[446,90]]');
assert.equal(rail.s[3].x, 1000);
const mural = pageSvg('railMural', rail, 'joined-');
assert.match(mural, /viewBox="0 0 1200 336"/);
assert.match(mural, /id="joined-part1"><rect x="400" width="400"/);
assert.match(mural, /id="joined-part2"><rect x="800" width="400"/);
assert.match(mural, /clip-path="url\(#joined-part1\)" d="M460 95L460 106"/);
assert.match(mural, /maskUnits="userSpaceOnUse" x="0" y="0" width="1200"/);
assert.match(mural, /data-artist="sprout"[\s\S]+data-artist="sunshine"/);
assert.doesNotMatch(mural, /width="396"|NaN|undefined/, 'joined panels have square edges and valid SVG');
assert.match(pageSvg('railMural', rail, 'thumb-', { artists: false }), /viewBox="0 0 1200 300"/);
colors.G = { mode: 'color', key: 'railMural', st: rail };
colors.painting.saveArtSoon(); colors.painting.flushArt();
assert.equal(storedArt.railMural.s[0].sheet, 1);
assert.equal(storedArt.railMural.s[0].d, '430,100 480,100');
assert.equal(JSON.stringify(loadArt('railMural')), JSON.stringify(rail), 'migrated positions and signatures round-trip');
colors.G.st = { f: {}, s: [], authors: [], mix: null };
colors.painting.saveArtSoon(); colors.painting.flushArt();
assert.deepEqual(storedArt.railMural, { f: {}, s: [] }, 'cleared mural stays blank instead of loading legacy art again');
assert.equal(loadArt('railMural').s.length, 0);
const flower = loadArt('flowerMural');
const flowerSky = [...connectedRegions('flowerMural', 0)];
for (const region of flowerSky) flower.f[region] = '#7fd0ff';
colors.G = { mode: 'color', key: 'flowerMural', st: flower };
colors.painting.saveArtSoon(); colors.painting.flushArt();
assert.deepEqual(flowerSky.map(region => storedArt.flowerMural.f[region]), ['#7fd0ff', '#7fd0ff']);
assert.equal(Object.keys(loadArt('picnicMural').f).length, 0, 'painting a new mural does not change the others');
// a fill over brush paint saves a part-shaped eraser: it hides the paint inside that part but never the stickers
const groundPart = pages.playground.sh.findIndex(region => !region.det);
colors.G = { mode: 'color', key: 'playground', st: { f: { [groundPart]: '#3d6bff' }, authors: [], mix: null, s: [
  { r: null, k: 'l', p: '#ff4d4d', w: 13, d: [[10, 10], [200, 10]] },
  { r: null, k: 't', p: '#ffd93d', n: 'star', x: 40, y: 40, a: 0, trail: [] },
  { r: null, k: 'e', g: groundPart, sm: pages.playground.sh[groundPart].m }] } };
colors.painting.saveArtSoon(); colors.painting.flushArt();
assert.deepEqual(storedArt.playground.s[2], { r: null, k: 'e', g: groundPart }, 'the fill eraser saves only its part');
const wiped = loadArt('playground');
assert.equal(wiped.s[2].sm, pages.playground.sh[groundPart].m, 'the fill eraser gets its shape back when loaded');
const wipedSvg = pageSvg('playground', wiped, 'wipe-');
assert.match(wipedSvg, /<g class="free-ink"><g mask="url\(#wipe-mask0\)"><path[^>]*stroke="#ff4d4d"/, 'brush paint under the fill is masked');
assert.match(wipedSvg, /<g class="sticker-top"><g>/, 'the sticker is not masked and sits above the lines');
// the wipe leaves the parts drawn on top of its part alone (filling the sky keeps the paint on the sea)
const laterParts = pages.playground.sh.map((region, i) => i > groundPart && region.det === 0 ? i : -1).filter(i => i >= 0);
assert.ok(laterParts.length, 'playground has parts drawn over its first part');
assert.match(wipedSvg, /<mask id="wipe-wv0"[^>]*><rect[^>]*fill="#fff"\/>[^]*fill="#000"\/><\/mask><g id="wipe-erase0"><g mask="url\(#wipe-wv0\)">/, 'the wipe skips the parts drawn over it');
// a new eraser also rubs out fill color: it saves its flag and draws a white line that only a later fill covers
colors.G = { mode: 'color', key: 'playground', st: { f: { [groundPart]: '#3d6bff' }, authors: [], mix: null, s: [
  { r: null, k: 'e', w: 26, d: [[10, 10], [200, 10]], wo: true }] } };
colors.painting.saveArtSoon(); colors.painting.flushArt();
assert.equal(storedArt.playground.s[0].wo, true, 'the eraser keeps its white-out flag');
const rubbed = loadArt('playground');
assert.equal(rubbed.s[0].wo, true, 'the white-out flag loads back');
assert.match(pageSvg('playground', rubbed, 'rub-'), /<g class="free-ink"><path data-white="[^"]*" d="M10 10[^"]*" fill="none" stroke="#ffffff"/, 'the eraser shows as a white line over the fill');
rubbed.s.push({ r: null, k: 'e', g: groundPart, ...{ sm: pages.playground.sh[groundPart].m, cv: '' } });
assert.match(pageSvg('playground', rubbed, 'rub-'), /<g class="free-ink"><g mask="url\(#rub-mask0\)"><path data-white=/, 'a later fill covers the white line');
const legacy = loadArt('bunny');
assert.equal(legacy.f[3], '#ff4d4d');
assert.equal(legacy.s[1].p, '#3d6bff');
assert.equal(legacy.s[2].k, 'e', 'a legacy eraser no longer paints a white line over fills');
assert.equal(legacy.s[2].r, 5, 'the legacy eraser only applies to its original region');
assert.equal(legacy.s[3].k, 'l', 'an intentional white brush stroke stays white');
assert.equal(legacy.authors.length, 0, 'drawings saved before artist stamps still open');
const recolored = pageSvg('bunny', legacy, 'legacy-');
assert.match(recolored, /class="rf" data-r="5" fill="#7fd0ff"/);
assert.match(recolored, /class="rs"><g mask="url\(#legacy-mask0\)"><path[^>]*stroke="#3d6bff"[^>]*\/><\/g><path[^>]*stroke="#ffffff"/);
assert.match(recolored, /class="rs"><path[^>]*stroke="#39c998"/, 'a stroke in another region stays intact');
assert.match(recolored, /class="free-ink"><path[^>]*stroke="#fca444"/, 'new brush strokes show on top of the erased area');
const signed = loadArt('robotLab');
assert.equal(signed.f[23], 'wv');
assert.deepEqual([...signed.authors], ['fox', 'bunny']);
const restored = pageSvg('robotLab', signed, 'saved-');
assert.match(restored, /fill="url\(#saved-wv\)"/);
assert.match(restored, /fill="url\(#saved-cf\)"/);
assert.match(restored, /<mask id="saved-mask0"[^>]*><rect[^>]*><use href="#saved-erase0"\/>/);
assert.match(restored, /<g class="free-ink"><g mask="url\(#saved-mask0\)"><path[^>]*stroke="#39c998"[^>]*\/><\/g><path[^>]*stroke="#fca444"/);
assert.equal(signed.s[2].k, 'e');
assert.match(restored, /viewBox="0 0 400 336"/);
assert.match(restored, /class="artist-marks"><rect y="300"[^>]+>[\s\S]*data-artist="fox"[\s\S]*data-artist="bunny"/);
assert.match(restored, /transform="translate\(400\) scale\(-1 1\)" d="M60 130L90 170"[^>]+stroke="#9d62d8"/);
assert.match(restored, /translate\(56 245\) rotate\(0\) scale\(0\.68\)/);
assert.match(restored, /data-splash="true" transform="translate\(290 215\) rotate\(42\) scale\(0\.8\)" fill="#66af5e"/);
assert.equal(signed.s.filter(mark => mark.k === 'splash').length, 1, 'unsupported splash sizes are ignored');
assert.equal(signed.mix, '#9d62d8');
assert.doesNotMatch(pageSvg('robotLab', signed, 'live-', { artists: false }), /artist-marks/, 'seals stay out of the editor surface');
assert.match(pageSvg('robotLab', { ...signed, authors: ['sunshine', 'sprout'] }, 'new-'), /data-artist="sunshine".*data-artist="sprout"/);
for (const key of ['robotLab', 'railMural']) {
  const state = { f: { 0: '#7fd0ff' }, s: [], authors: [] };
  const unsigned = pageSvg(key, state, 'preview-', { reserveArtistStrip: true });
  const withMark = pageSvg(key, { ...state, authors: ['sunshine'] }, 'preview-', { reserveArtistStrip: true });
  assert.equal(unsigned.match(/viewBox="[^"]*"/)[0], withMark.match(/viewBox="[^"]*"/)[0]);
  assert.match(unsigned, /class="artist-ink"><\/g>/);
  assert.match(withMark, /class="artist-ink">[\s\S]*data-artist="sunshine"/);
  assert.doesNotMatch(pageSvg(key, state, 'export-'), /artist-marks/);
}
colors.G = { mode: 'color', key: 'robotLab', st: signed };
colors.painting.saveArtSoon(); colors.painting.flushArt();
assert.deepEqual(storedArt.robotLab.authors, ['fox', 'bunny'], 'both authors are saved with the picture');
assert.equal(storedArt.robotLab.f[23], 'wv');
assert.equal(storedArt.robotLab.mix, '#9d62d8');
assert.equal(storedArt.robotLab.s[4].m, true);
assert.equal(storedArt.robotLab.s[5].trail, '56,245 87,245');
assert.deepEqual(storedArt.robotLab.s[6], { r: null, k: 'splash', p: '#66af5e', x: 290, y: 215, a: 42, z: 1 });

let refreshOrientation, attention, refits = 0, savedOnRotate = 0;
const heading = { focus: () => { attention = 'rotate'; } };
const editor = { hidden: false, querySelector: () => ({ focus: () => { attention = 'editor'; } }) };
const rotatePrompt = { hidden: true, contains: () => attention === 'rotate', querySelector: () => heading };
const portrait = { matches: true, addEventListener: (_, sync) => { refreshOrientation = sync; } };
const paintGame = { mode: 'color', root: editor, rotate: rotatePrompt, live: new Map(), st: signed };
const device = { maxTouchPoints: 5 };
const orientation = vm.createContext({
  G: paintGame,
  navigator: device,
  matchMedia: query => query === '(orientation: portrait)' ? portrait : { matches: false },
  document: { activeElement: null },
  $: () => ({ hidden: true }),
  fitPaint: () => { refits++; },
  saveArtSoon: () => { savedOnRotate++; }
});
vm.runInContext(section('const paintPortrait =', 'let markN ='), orientation);
refreshOrientation();
assert.equal(editor.hidden, true);
assert.equal(rotatePrompt.hidden, false);
portrait.matches = false;
refreshOrientation();
assert.equal(editor.hidden, false);
assert.equal(rotatePrompt.hidden, true);
assert.equal(attention, 'editor');
assert.equal(refits, 1);
paintGame.live.set(1, {});
portrait.matches = true;
refreshOrientation();
assert.equal(paintGame.live.size, 0);
assert.equal(savedOnRotate, 1);
assert.equal(paintGame.st, signed, 'rotation keeps the same painting and author stamps');
paintGame.allowPortrait = true;
refreshOrientation();
assert.equal(editor.hidden, false, 'a child can keep coloring in portrait when the device cannot be turned');
device.maxTouchPoints = 0;
paintGame.allowPortrait = false;
refreshOrientation();
assert.equal(editor.hidden, false, 'a narrow desktop window can still open the editor');
orientation.G = { mode: 'claw' };
refreshOrientation();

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
  console.log('PASS yogijogi: 190 sheets that come alive when finished, 5 panoramic murals, linked regions and migration, color mixing, paint splashes, legacy mirror strokes, sticker trails, artist marks, rotation, eraser order and claw practice.');
}).catch(error => { console.error(error); process.exitCode = 1; });
