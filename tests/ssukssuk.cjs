const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const context = vm.createContext({ window: {}, document: { addEventListener() {} } });
vm.runInContext(read('ssukssuk/story.js'), context);
vm.runInContext(read('ssukssuk/world.js'), context);
const S = context.window.SsukStory, W = context.window.SsukWorld;

// 조사와 높임말
assert.equal(S.josa('하늘', '아'), '아');
assert.equal(S.josa('민수', '아'), '야');
assert.equal(S.josa('부엌', '로'), '으로');
assert.equal(S.josa('화장실', '로'), '로');
assert.equal(S.josa('동생', '가'), '이');
assert.equal(S.josa('Leo', '가'), '이(가)');
const grand = S.cast({ nick: '하늘', age: 5, adults: ['grandpa'], sib: 'none' });
assert.equal(S.fill('{adult:가} {h1:웃었어요|웃으셨어요}. {adult}{h1:에게|께}', grand), '할아버지가 웃으셨어요. 할아버지께');
assert.equal(grand.sib, '사촌 동생');
assert.equal(S.cast({ nick: '<b>"콩"</b>', adults: [], sib: 'older', sibName: '' }).me, 'b콩/b', 'markup characters are removed from names');

// 장소와 길: every place the story names exists and can be reached from every other place.
const spots = Object.keys(W.SPOTS);
for (const a of spots) {
  assert(W.open(...W.SPOTS[a]), `spot ${a} is on the floor`);
  for (const b of spots) if (a !== b) assert(W.findPath(W.SPOTS[a], W.SPOTS[b]).length, `${a} → ${b}`);
}

const families = [
  { nick: '하늘', age: 4, reads: false, adults: ['mom', 'dad'], sib: 'younger', sibName: '콩이' },
  { nick: '도윤', age: 8, reads: true, adults: ['grandma'], sib: 'older', sibName: '누나' },
  { nick: '서진', age: 6, reads: true, adults: ['dad', 'grandpa'], sib: 'none' },
  { nick: '민', age: 9, reads: false, adults: ['mom'], sib: 'younger', sibName: '' }
];
const ids = new Set();
for (const moment of S.MOMENTS) {
  assert(W.SPOTS[moment.spot], `${moment.id} spot`);
  assert(moment.auto || moment.go, `${moment.id} tells the child where to go`);
  for (const spot of Object.values(moment.cast || {})) assert(W.SPOTS[spot], `${moment.id} cast ${spot}`);
  for (const step of moment.steps) {
    assert(!ids.has(step.id), `step id ${step.id} is unique`); ids.add(step.id);
    assert(S.KINDS[step.kind], `${step.id} kind`);
    assert(step.tip, `${step.id} has a tip for the parent`);
    for (const level of ['little', 'big']) {
      const choices = S.choicesFor(step, level);
      assert(choices.length >= 2 && choices.length <= 4, `${step.id} ${level} has 2-4 choices`);
      if (step.kind === 'feeling') assert(choices.every(c => c.feel), 'every feeling is accepted');
      else assert(choices.some(c => c.good), `${step.id} ${level} has a good choice`);
    }
    if (step.kind !== 'feeling') assert(step.why, `${step.id} explains why`);
    for (const choice of [...step.choices, ...(step.repair?.choices || [])]) {
      assert(choice.say, `${step.id}/${choice.id} has a result`);
      if (choice.move) assert(W.SPOTS[choice.move]);
      if (choice.come) assert(W.SPOTS[choice.come.to]);
      // A relationship mistake must lead somewhere: a repair now, or a later scene that repairs it.
      if (step.mode === 'carry' && !choice.good && !choice.feel) assert(step.repair || step.repairedBy, `${step.id}/${choice.id} can be repaired`);
    }
    if (step.repair) assert(step.repair.choices.every(c => c.good), `${step.id} repair choices are kind`);
  }
}

// 모든 문장에 이름이 빠짐없이 들어간다
for (const profile of families) {
  const ctx = S.cast(profile), run = { flags: { hurt: true, helped: true } };
  const texts = [];
  for (const m of S.MOMENTS) {
    texts.push(m.go, m.arriveShort, ...(Array.isArray(m.arrive) ? m.arrive.map(a => a.text) : [m.arrive]), m.after);
    for (const step of m.steps) {
      texts.push(S.pick(step.ask, run, 'big'), S.pick(step.ask, run, 'little'), step.why, step.tip, step.repair?.ask);
      for (const c of [...step.choices, ...(step.repair?.choices || [])]) texts.push(c.short, c.text, c.say);
    }
  }
  for (const text of texts.filter(Boolean)) assert.doesNotMatch(S.fill(text, ctx), /[{}|]/, text);
}

// 하루를 끝까지: 먼저 실수하고 다시 고르는 아이, 처음부터 잘 고르는 아이
function play(profile, policy) {
  const run = S.newRun(), level = S.band(profile), seen = [];
  for (run.m = 0; run.m < S.MOMENTS.length; run.m++) {
    const moment = S.MOMENTS[run.m];
    for (let i = S.nextStepIndex(moment, run, level); i >= 0; i = S.nextStepIndex(moment, run, level, i)) {
      const step = moment.steps[i];
      seen.push(step.id);
      const choices = S.choicesFor(step, level);
      let choice = policy === 'oops' ? choices.find(c => !c.good && !c.feel) || choices[0] : choices.find(c => c.good || c.feel);
      let out = S.choose(run, step, choice);
      let guard = 0;
      while (out.type === 'stop') {
        assert(++guard < 5);
        choice = choices.find(c => c.good);
        out = S.choose(run, step, choice);
      }
      if (out.type === 'carry' && out.repair) out = S.choose(run, step, out.repair.choices[0], { repair: true });
    }
  }
  return { run, seen };
}
for (const profile of families) {
  const careful = play(profile, 'good'), learner = play(profile, 'oops');
  assert(!careful.seen.includes('sorry'), 'no apology scene without a mistake');
  assert(learner.seen.includes('sorry'), 'pushing leads to an apology scene');
  assert.equal(careful.run.stars, careful.seen.length - 1, 'every first-try choice earns a star (feelings excluded)');
  assert.equal(learner.run.stars, 0);
  const leaves = Object.values(learner.run.leaves).reduce((a, b) => a + b, 0);
  assert.equal(leaves, learner.seen.length - 1, 'every scene except the unrepaired push ends in a leaf');
  const report = S.report(S.finish(learner.run, profile), profile);
  assert.equal(report.length, learner.seen.length);
  assert.match(report.find(line => line.id === 'act').result, /사과/);
  assert.match(report.find(line => line.id === 'floor').result, /잠깐 멈춤/);
  assert(report.every(line => line.tip && line.first));
  assert.equal(S.summary(careful.run, profile).length, careful.seen.length - 1);
}
// Older children meet more nuanced choices.
assert(S.choicesFor(S.MOMENTS.find(m => m.id === 'door').steps[0], 'big').length > S.choicesFor(S.MOMENTS.find(m => m.id === 'door').steps[0], 'little').length);
// 꼬마 화면: 질문은 한 줄, 결과는 한 문장. 길게 쓰면 이 검사가 알려 준다.
assert.equal(S.brief('잠깐 멈춤! 젖은 바닥에서 뛰면 미끄러져 넘어질 수 있어요. 머리를 부딪칠 수도 있어요.'), '젖은 바닥에서 뛰면 미끄러져 넘어질 수 있어요.');
assert.equal(S.brief('조심조심! 넘어지지 않고 세면대까지 왔어요.'), '넘어지지 않고 세면대까지 왔어요.');
assert.equal(S.brief('엄마가 "약속을 지켜 줘서 고마워!" 하고 안아 줬어요.'), '엄마가 "약속을 지켜 줘서 고마워!" 하고 안아 줬어요.');
assert.equal(S.brief('갑자기 무너져서 깜짝 놀랐구나. 마음에는 잘못이 없어요.'), '갑자기 무너져서 깜짝 놀랐구나.');
{
  const letters = text => text.replace(/[\s"“”.,!?…]/g, '').length;
  const ctx = S.cast(families[0]), run = { flags: { hurt: true } };
  for (const m of S.MOMENTS) {
    // What a young child hears when a scene starts: one short sentence.
    for (const text of m.arriveShort ? [m.arriveShort] : (Array.isArray(m.arrive) ? m.arrive.map(a => a.text) : [m.arrive]).map(S.brief))
      assert(letters(S.fill(text, ctx)) <= 26, `short scene voice for ${m.id}: ${S.fill(text, ctx)}`);
  }
  for (const m of S.MOMENTS) for (const step of m.steps) {
    const shown = S.fill(step.askShort || S.pick(step.ask, run, 'little'), ctx);
    assert(letters(shown) <= 14, `short question for ${step.id}: ${shown}`);
    if (step.repair) assert(letters(S.fill(step.repair.askShort || step.repair.ask, ctx)) <= 14, `short repair question for ${step.id}`);
    for (const c of [...step.choices, ...(step.repair?.choices || [])]) {
      assert(letters(S.fill(c.short, ctx)) <= 10, `short label ${step.id}/${c.id}`);
      const line = S.brief(S.fill(c.say, ctx));
      assert(line && letters(line) <= 34, `one-line result ${step.id}/${c.id}: ${line}`);
    }
    if (step.why) assert(letters(S.brief(S.fill(step.why, ctx))) <= 34, `one-line reason for ${step.id}`);
  }
}

// 3D 화면: WebGL이 없는 기기는 같은 기능의 2D 평면 지도를 받는다.
{
  const page = vm.createContext({ console, location: { search: '' }, document: { addEventListener() {}, createElement: () => ({ getContext: () => null }) } });
  page.window = page; page.globalThis = page;
  vm.runInContext(read('ssukssuk/world.js'), page);
  const flatCreate = page.SsukWorld.create;
  let flatCalls = 0;
  page.SsukWorld.create = () => (flatCalls++, { mode: 'flat' });
  vm.runInContext(read('ssukssuk/vendor/three.min.js'), page);
  assert.equal(typeof page.THREE.WebGLRenderer, 'function', 'three.js is bundled for offline play');
  vm.runInContext(read('ssukssuk/world3d.js'), page);
  assert.equal(page.SsukWorld.create({}, {}).mode, 'flat');
  assert.equal(flatCalls, 1);
  assert.equal(typeof flatCreate, 'function');
}
console.log('PASS ssukssuk: names and particles, reachable house, complete scene data, repairable mistakes, full day for four families, parent report, 2D fallback without WebGL.');
