// 피헨's 바닷속 모험: plays the game frame by frame on a stand-in canvas and checks the rules.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../pihen/sea.js'), 'utf8');

// The same planks, balloons, flowers, crocodiles and caves the game lays out, and the same rule for
// where 피헨 tries again after a fall or a crocodile.
const levelSource = source.match(/\/\/ LEVEL START([\s\S]*?)\/\/ LEVEL END/)[1];
const { level, retryPlace } = vm.runInNewContext(`${levelSource}; ({ level: buildLevel(), retryPlace });`);
const [cave1] = level.caves;

class Element extends EventTarget {
  hidden = false; disabled = false; textContent = ''; value = ''; dataset = {};
  classList = { toggle() {} };
  focus() { document.activeElement = this; }
  click() { this.dispatchEvent(new Event('click')); }
  closest() { return null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 720, height: 345 }; }
}
// A stand-in for Web Audio that notes each sound as it starts: a note (with its frequency, and
// whether it goes through the music's own volume) or a rush of noise.
let played = [];
const hops = node => { let count = 0; while (node.out) { node = node.out; count++; } return count; };
class AudioNode { connect(next) { this.out = next; return next; } }
class AudioParam {
  constructor(owner) { this.owner = owner; }
  setValueAtTime(value) { if (this.owner && this.owner.f === undefined) this.owner.f = value; }
  exponentialRampToValueAtTime() {}
  setTargetAtTime() {}
}
class FakeAudio {
  state = 'running'; sampleRate = 8000; destination = new AudioNode();
  get currentTime() { return now / 1000; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  createOscillator() {
    const o = new AudioNode();
    o.frequency = new AudioParam(o);
    // An effect's note goes through its own volume to the speakers; a music note also through the music's.
    o.start = () => played.push({ kind: 'note', f: Math.round(o.f), music: hops(o) === 3 });
    o.stop = () => {};
    return o;
  }
  createGain() { const g = new AudioNode(); g.gain = new AudioParam(); return g; }
  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  createBufferSource() { const b = new AudioNode(); b.start = () => played.push({ kind: 'rush' }); b.stop = () => {}; return b; }
  createBiquadFilter() { const f = new AudioNode(); f.frequency = new AudioParam(); return f; }
}
const effects = () => played.filter(sound => !sound.music);
const music = () => played.filter(sound => sound.music);
const elements = new Map();
const $ = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
for (const id of ['jump', 'pause']) $(id).hidden = true;
// Every drawing call does nothing. The game notes on the canvas whether a jump now gets her over
// (nothing shows for it on the screen) and where she is.
let arrowShown = false;
const ctx = new Proxy({ measureText: text => ({ width: text.length * 7 }) }, {
  get: (target, key) => key in target ? target[key]
    : key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {},
  set: (target, key, value) => { target[key] = value; return true; }
});
$('sea').getContext = () => ctx;
$('sea').parentElement = new Element();
const document = Object.assign(new EventTarget(), {
  hidden: false, activeElement: null, getElementById: $, querySelectorAll: () => []
});
let frame = null;
let switches = { effects: true, music: true };
const window = Object.assign(new EventTarget(), {
  devicePixelRatio: 1,
  AudioContext: FakeAudio,
  // Balloons stay still, so a tap at a balloon's place lands on it.
  ModuData: { lang: () => 'ko', reducedMotion: () => true, allowed: key => switches[key] !== false }
});
const stored = new Map();
const context = vm.createContext({
  window, document, Path2D: class {}, Event, EventTarget, Math,
  localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) },
  requestAnimationFrame: callback => { frame = callback; return 1; },
  cancelAnimationFrame: () => { frame = null; }
});
vm.runInContext(source, context);

// The sea is 345 high here: the water at 286, a low plank's top 20 above it.
const lowTop = 286 - 20;
// Game time: each frame is 1/60 s. `x` is 피헨's middle along the sea, as the game notes it.
let now = 0, fresh = true, x = 170;
function step() {
  const callback = frame;
  if (!callback) return false;
  frame = null;
  now += 1000 / 60;
  fresh = false;
  callback(now);
  x = Number($('sea').dataset.place);
  arrowShown = $('sea').dataset.jumpNow === '1';
  return true;
}
const playing = () => $('action').hidden;
function press(key = ' ') {
  const event = new Event('keydown');
  Object.assign(event, { key, code: key === ' ' ? 'Space' : key, repeat: false });
  window.dispatchEvent(event);
}
function tap(pointX, pointY) {
  $('sea').dispatchEvent(Object.assign(new Event('pointerdown'), { button: 0, clientX: pointX, clientY: pointY }));
}
// Starts the sea over from the beginning (after a fall the button first tries again, then a second
// press while running starts over).
function start(from = 170) {
  if ($('action').textContent === '다시 해 보기') $('action').click();
  $('action').click(); x = from; fresh = true;
}
// After a fall or a crocodile: tries again from a little way back.
// `at` is where it happened when that is not where the test thinks she is: running into the side of
// a higher plank stops her there.
function retry(at = x) {
  assert.equal($('action').textContent, '다시 해 보기');
  $('action').click(); x = retryPlace(level, at, 170); fresh = true;
}

// Runs until `place`, jumping each time the bubble with the arrow comes up (once per bubble) unless
// `skip` says not to there, and tapping balloons and flowers as they come by if told to.
function runTo(place, { follow = true, taps = false, skip = () => false } = {}) {
  let wasShown = false;
  while (x < place && step()) {
    if (follow && arrowShown && !wasShown && !skip(x)) press();
    wasShown = arrowShown;
    if (!taps) continue;
    const camera = x - 170;
    for (const balloon of level.balloons) {
      const bx = balloon.x - camera;
      if (!balloon.tapped && bx > 400 && bx < 500) { balloon.tapped = true; tap(bx, Math.max(30, lowTop - balloon.lift)); }
    }
  }
  return playing();
}
const inStage = (list, stage) => list.filter(item => item.stage === stage);
// Runs on without jumping until the flowers she has picked up are all used saving her.
function useUpFlowers() {
  for (let guard = 0; $('flower-count').textContent !== '0' && guard < 20000; guard++) {
    assert(step() && playing(), 'flowers save her while she has them');
  }
  assert.equal($('flower-count').textContent, '0');
}

// Doing nothing: 피헨 runs off the end of the first plank into the sea.
start();
runTo(level.planks[0].end + 100, { follow: false });
assert.equal(playing(), false);
assert.equal($('action').textContent, '다시 해 보기');
assert.match($('game-status').textContent, /바다에 빠졌어/);
assert(x > level.planks[0].end && x < level.planks[1].start + 20, `fell into the first gap, at ${x.toFixed(0)}`);

// A tap on the sea jumps her over the gap.
start();
runTo(level.planks[0].end - 60, { follow: false });
tap(600, 100);
runTo(level.planks[1].start + 60, { follow: false });
assert.equal(playing(), true, 'a tap on the sea jumps');

// Sounds: a start, a jump, a balloon popping and a fall each make their sound, and the stage's tune
// plays while she runs and stops when she stops.
played = [];
start();
assert(effects().some(sound => sound.f === 660), 'a sound when she sets off');
runTo(level.planks[0].end - 60, { follow: false });
assert(music().length > 5, `the stage 1 tune plays while she runs (${music().length} notes)`);
assert(!music().some(sound => sound.f === 440), 'stage 1 has its own tune');
played = [];
press();
assert.deepEqual(effects().map(sound => sound.f), [420], 'a jump');
runTo(level.planks[1].start + 60, { follow: false });
played = [];
const aheadBalloon = level.balloons.find(b => b.x > x + 100);
tap(aheadBalloon.x - (x - 170), Math.max(30, lowTop - aheadBalloon.lift));
assert.equal(effects().filter(sound => sound.kind === 'rush').length, 1, 'a balloon pops');
assert(effects().some(sound => sound.f === 900));
runTo(level.planks[1].end + 100, { follow: false });
assert.equal(playing(), false);
const afterFall = played.length;
assert(effects().some(sound => sound.f === 330), 'a splash when she falls in');
played = [];
// No frames while she is in the sea, so no more of the tune.
assert.equal(step(), false);
assert.equal(music().length, 0);
assert(afterFall > 0);

// With 효과음 off on the main page there are no effects, and with 배경 음악 off no tune.
switches = { effects: false, music: true };
played = [];
start();
runTo(level.planks[0].end - 60, { follow: false });
press();
assert.equal(effects().length, 0, 'effects off: silent jumps');
assert(music().length > 0, 'but the tune still plays');
switches = { effects: true, music: false };
played = [];
runTo(level.planks[1].start + 60, { follow: false });
assert.equal(music().length, 0, 'music off: no tune');
switches = { effects: true, music: true };

// A rainbow of three balloons over a plank: one jump from 40 in pops all three, and she lands back
// on the same plank.
const rainbow = level.balloons.filter(b => b.over === 'row').slice(0, 3);
const itsPlank = level.planks.find(p => rainbow[0].x > p.start && rainbow[0].x < p.end);
start();
runTo(itsPlank.start + 40);
assert.equal(playing(), true, 'got onto the plank with the rainbow over it');
const counted = Number($('balloon-count').textContent);
press();
runTo(rainbow[2].x + 40, { follow: false });
assert.equal(Number($('balloon-count').textContent), counted + 3, 'one jump pops the whole rainbow');
runTo(itsPlank.end - 30, { follow: false });
assert.equal(playing(), true, 'and she lands back on the plank');

// Running past a flower picks it up (a tap on it does nothing), and she says what it is for.
const firstFlower = level.flowers[0];
start();
runTo(firstFlower.x - 250);
tap(firstFlower.x - (x - 170), lowTop - firstFlower.high - 16);
assert.equal($('flower-count').textContent, '0', 'a tap on a flower does nothing');
runTo(firstFlower.x + 30);
assert.equal($('flower-count').textContent, '1', 'running past picks it up');
assert.match($('game-status').textContent, /꽃을 주웠어! 한 번 구해 줄 거야/);

// While the bubble shows, a tap that lands on a balloon collects it and jumps too: the balloon over
// the first gap is tapped at the start of the bubble, and she gets over the gap.
start();
runTo(level.planks[1].start - 160, { follow: false });
const overGap = level.balloons[0];
tap(overGap.x - (x - 170), lowTop - overGap.lift);
assert.equal($('balloon-count').textContent, '1', 'the tap collected the balloon');
runTo(level.planks[1].start + 60, { follow: false });
assert.equal(playing(), true, 'and jumped over the gap');

// A jump asked for just before landing happens on landing (its sound plays then); asked too early,
// it is forgotten. A jump from the first plank up 30 onto the second comes down 156 along
// (170 a second for (400 + √(400² − 2·800·30)) / 800 s). Asked .1 s (17) before landing it happens;
// asked .4 s (68) before, it is forgotten.
const upLanding = 170 * (400 + Math.sqrt(400 ** 2 - 2 * 800 * (level.planks[1].high - level.planks[0].high))) / 800;
for (const [before, happens] of [[17, true], [68, false]]) {
  start();
  runTo(level.planks[0].end - 55, { follow: false });
  const from = x;
  press();
  runTo(from + upLanding - before, { follow: false });
  played = [];
  press();
  assert.equal(effects().length, 0, 'no jump in the air');
  runTo(from + upLanding + 8, { follow: false });
  assert.equal(effects().some(sound => sound.f === 420), happens, `jump asked for ${before} before landing`);
}

// Jumping whenever a jump gets her over and tapping every balloon gets through both stages with all
// the balloons and flowers.
start();
assert.equal(runTo(level.finishAt + 50, { taps: true }), false);
assert.equal($('action').textContent, '한 번 더', `reached the end: stopped at ${x.toFixed(0)} with ${$('game-status').textContent}`);
assert.equal($('game-status').textContent, `동굴을 빠져나왔어! 풍선 ${level.balloons.length}개, 꽃 ${level.flowers.length}개`);
assert.equal($('balloon-count').textContent, String(level.balloons.length));
assert.equal($('flower-count').textContent, String(level.flowers.length));
assert.equal($('stage').textContent, '2단계 · 악어 바다');

// ‘Play again’ starts at the beginning with nothing collected; Escape pauses and time stands still
// until ‘Keep going’.
start();
assert.equal($('stage').textContent, '1단계 · 바다');
assert.equal($('balloon-count').textContent, '0');
assert.equal($('flower-count').textContent, '0');
runTo(400); press('Escape');
assert.equal($('action').textContent, '계속하기');
assert.equal(step(), false, 'no frames while paused');
$('action').click(); fresh = true;

// Jumping whenever a jump gets her over, with no taps, crosses all of stage 1, pops every balloon
// over a gap (single ones and arcs) and picks up every flower on the way.
assert.equal(runTo(cave1.start), true, `every gap in stage 1 crossed: fell at ${x.toFixed(0)}`);
const overGaps = level.balloons.filter(b => (b.over === 'gap' || b.over === 'arc') && b.x < cave1.start).length;
assert(Number($('balloon-count').textContent) >= overGaps, `every balloon over a gap, arcs too, popped by jumping (${$('balloon-count').textContent} of ${overGaps})`);
assert.equal($('flower-count').textContent, String(level.flowers.filter(f => f.x < cave1.start).length), 'every flower picked up running past');
assert.match($('game-status').textContent, /동굴/);
assert.equal($('stage').textContent, '1단계 · 바다');
assert.equal(runTo(cave1.end + 10), true, 'through the cave');
assert.equal($('stage').textContent, '2단계 · 악어 바다');

// The stage 2 tune is another one.
played = [];
runTo(level.stage2At + 300);
assert(music().some(sound => sound.f === 440), 'stage 2 has its own tune');

// Running past a crocodile without jumping, with no flower left: it gets her. Trying again starts a
// little way back, still in stage 2, with what she picked up before there.
// The next crocodile of a kind, reached with no flower left (she may pick one up on the way).
function nextWithNoFlower(kind) {
  let croc;
  do {
    useUpFlowers();
    croc = level.crocs.find(item => item.kind === kind && item.x > x + 400);
    runTo(croc.x - 400);
  } while ($('flower-count').textContent !== '0');
  return croc;
}
const firstCroc = nextWithNoFlower('front');
played = [];
runTo(firstCroc.x + 60, { skip: place => place > firstCroc.x - 200 });
assert.equal(playing(), false);
assert(x > firstCroc.x - 40 && x < firstCroc.x, `caught at the crocodile, at ${x.toFixed(0)}`);
assert(effects().some(sound => sound.f === 196), 'a snap');
assert.equal($('action').textContent, '다시 해 보기');
assert.match($('game-status').textContent, /악어/);
retry();
assert(x >= level.stage2At && x <= firstCroc.x - 240, `tries again just before the crocodile, at ${x.toFixed(0)}`);
assert.equal($('stage').textContent, '2단계 · 악어 바다');
const balloonsThen = Number($('balloon-count').textContent);
assert(balloonsThen > 0 && balloonsThen <= level.balloons.filter(b => b.x < x).length, 'what she had before there is kept');
assert.equal(runTo(firstCroc.x + 60), true, 'and with a jump she gets past it');

// Running off a plank into a leaping crocodile's gap: it gets her. Trying again from a little way
// back, the crocodile leaps in time as before and a jump at the bubble gets her over.
const leaper = nextWithNoFlower('leap');
runTo(leaper.x + 60, { skip: place => place > leaper.x - 200 });
assert.equal(playing(), false);
assert.match($('game-status').textContent, /악어/);
retry();
assert(x < leaper.x - 200, `tries again before the leaping crocodile, at ${x.toFixed(0)}`);
assert.equal(runTo(leaper.x + 200), true, 'and jumps over it');

// Falling in the middle of stage 1 tries again from a little way back, not from the beginning.
start();
// (A gap down to a lower plank, before the first flower: running off without a jump doesn't get her
// down onto it, and no flower saves her.)
const midGap = level.planks.find((plank, i) => i > 1 && level.planks[i + 1].high < plank.high);
assert(midGap.end < level.flowers[0].x);
runTo(midGap.end + 200, { skip: place => place > midGap.start + 10 });
assert.equal(playing(), false, 'fell into the gap');
const fellAt = x, poppedThen = Number($('balloon-count').textContent);
retry();
assert(x > level.planks[1].end && x <= midGap.end - 150, `tries again a little way back, at ${x.toFixed(0)}`);
assert.equal($('stage').textContent, '1단계 · 바다');
// Balloons before there are kept; only those between there and the fall come back.
const poppedNow = Number($('balloon-count').textContent);
assert(poppedNow > 0 && poppedNow <= poppedThen && poppedNow >= poppedThen - level.balloons.filter(b => b.x >= x && b.x <= fellAt).length,
  `balloons before there are kept (${poppedNow} of ${poppedThen})`);
assert.equal(runTo(midGap.end + 300), true, 'and crosses the gap this time');

// A flower she picked up saves her once: missing the next gap, a big flower bounces her out of the
// sea onto the next plank and she goes on. Without a flower left, the next miss is a fall.
const saver = level.flowers[0];
const saverPlank = level.planks.find(p => saver.x > p.start && saver.x < p.end);
const afterSaver = level.planks[level.planks.indexOf(saverPlank) + 1];
start();
runTo(saver.x + 30, { skip: place => place > saver.x - 150 });
assert.equal($('flower-count').textContent, '1');
played = [];
runTo(afterSaver.start + 80, { skip: () => true });
assert.equal(playing(), true, 'the flower saved her from the sea');
assert.equal($('flower-count').textContent, '0', 'and is used up');
assert.match($('game-status').textContent, /꽃이 피헨을 구해 줬어/);
assert(effects().some(sound => sound.f === 300), 'with its own sound');
const nextGap = level.planks[level.planks.indexOf(afterSaver) + 1];
runTo(nextGap.start + 120, { skip: () => true });
assert.equal(playing(), false, 'no flower left: the next miss is a fall');

// A flower saves her from a crocodile too: she bounces up over it.
start();
const croc1 = level.crocs.find(croc => croc.kind === 'front');
assert.equal(runTo(croc1.x - 200), true);
const held = level.flowers.filter(f => f.x < croc1.x - 200).length;
assert.equal($('flower-count').textContent, String(held), 'she has the flowers she picked up');
assert.equal(runTo(croc1.x + 120, { skip: place => place > croc1.x - 200 }), true, 'a flower saved her from the crocodile');
assert.equal($('flower-count').textContent, String(held - 1));

// Every gap and every crocodile, one after another in one go: she misses it on purpose and either a
// flower she picked up saves her, or she tries again and gets past it. No place to try again from
// is one she can't get on from.
start();
let misses = 0, saves = 0;
const savedOrFell = () => {
  if (playing()) { assert.match($('game-status').textContent, /구해 줬어/); saves++; return true; }
  misses++;
  return false;
};
for (let i = 0; i < level.planks.length - 1; i++) {
  const here = level.planks[i], next = level.planks[i + 1];
  for (const croc of level.crocs.filter(c => c.kind === 'front' && c.x > here.start && c.x < here.end)) {
    assert.equal(runTo(croc.x - 200), true, `got to the crocodile at ${croc.x}`);
    runTo(croc.x + 40, { skip: () => true });
    if (savedOrFell()) continue;
    assert.match($('game-status').textContent, /악어/, `the crocodile at ${croc.x} gets her if she doesn't jump`);
    retry();
    assert.equal(runTo(croc.x + 40), true, `past the crocodile at ${croc.x} after trying again`);
  }
  assert.equal(runTo(Math.max(x, here.start + 15)), true, `got onto plank ${i + 1}`);
  runTo(next.start + 40, { skip: () => true });
  // Every gap needs a jump, down onto a lower plank too.
  if (savedOrFell()) continue;
  retry();
  assert.equal(runTo(next.start + 40), true, `over the gap after plank ${i + 1} after trying again from ${x.toFixed(0)}`);
}
runTo(level.finishAt + 10);
assert.match($('game-status').textContent, /동굴을 빠져나왔어/);
assert.equal(misses + saves, level.planks.length - 1 + level.crocs.filter(c => c.kind === 'front').length, `missed on purpose ${misses + saves} times`);
assert(saves > 0 && misses > saves, `${saves} saved by a flower, ${misses} tried again`);

// A jump that only just gets over a leaping crocodile's gap, from late at the edge, still lands
// across it: the crocodile's arc stays below a jump over the gap.
start();
runTo(level.stage2At);
const leapGap = level.planks.find(p => p.start > leaper.x);
const leapFrom = level.planks[level.planks.indexOf(leapGap) - 1];
runTo(leapFrom.end - 8, { skip: place => place > leapFrom.end - 200 });
press();
assert.equal(runTo(leapGap.start + 80, { follow: false }), true, 'a late jump over the leaping crocodile');

// The idea notebook keeps what was written.
$('idea-note').value = '문어가 나왔으면 좋겠어';
$('idea-form').dispatchEvent(Object.assign(new Event('submit'), { preventDefault() {} }));
assert.equal(stored.get('modu-kids:pihen-sea-idea'), '문어가 나왔으면 좋겠어');

console.log(`PASS pihen: ${level.planks.length} planks crossed by jumping when a jump gets her over (nothing shows for it on the screen), a fall into the sea, an early jump on landing, ${level.balloons.length} balloons bumped or tapped and ${level.flowers.length} flowers picked up running past, two caves, balloons over planks popped from under them, flowers picked up running past that each save her once (from the sea or a crocodile), stage 2 crocodiles rearing up in front of planks and leaping across gaps, a late jump over a leaping one, rainbows of balloons popped in one jump, trying again from a little way back after a fall or a crocodile (missing every gap and crocodile once and getting on each time; every gap, down to a lower plank too, needs a jump), sounds and stage tunes that follow the main page's switches, pause, idea notebook.`);
