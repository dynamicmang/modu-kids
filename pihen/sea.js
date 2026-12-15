(() => {
  'use strict';

  // 바닷속 모험 (Under the Sea Adventure), 피헨's game.
  // 피헨 runs by herself along planks on the sea, some on the water and some higher up on posts,
  // with clouds in the sky. A tap jumps to the next plank; missing one drops her into the sea and
  // she tries again from a plank a little way back. Balloons are popped by jumping into them or
  // tapping them. Flowers on the planks she picks up as she runs past, and each one saves her once:
  // when she falls in the sea or a crocodile gets her, a big flower springs up under her and bounces
  // her on. Each stage ends by going through a cave and out the other side.
  // Stage 1, the sea: planks and gaps. Stage 2, the crocodile sea: the same, and crocodiles swim up
  // and rear out of the water in front of a plank, or leap across a gap again and again: jump over them.

  const $ = id => document.getElementById(id);
  const canvas = $('sea');
  const ctx = canvas.getContext('2d');
  const action = $('action');
  const jump = $('jump');
  const pause = $('pause');
  const status = $('game-status');
  const stageBadge = $('stage');
  const balloonCount = $('balloon-count');
  const flowerCount = $('flower-count');
  const T = (ko, en) => (window.ModuData?.lang?.() === 'en' ? en : ko);

  // Sounds, made on the spot with Web Audio so there are no sound files to download. They stay
  // soft (a splash, not a crash) and follow the 효과음 and 배경 음악 switches on the main page.
  // The music is a short tune for each stage, played only while 피헨 is running.
  const sound = (() => {
    let audio = null;
    const allowed = key => window.ModuData?.allowed?.(key) !== false;
    function context() {
      if ((!allowed('effects') && !allowed('music')) || document.hidden) return null;
      try {
        audio ||= new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === 'suspended') audio.resume().catch(() => {});
        return audio;
      } catch { return null; }
    }
    // One note: frequency, optional frequency to slide to, delay, length, loudness, wave.
    function note(a, { f, to, at = 0, len = .18, vol = .1, type = 'triangle' }, out, when) {
      const t = (when ?? a.currentTime + .01) + at;
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.03, len / 3));
      g.gain.exponentialRampToValueAtTime(.0001, t + len);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + len + .05);
    }
    // A rush of noise through a closing filter: water, or the pop of a balloon.
    function rush(a, { at = 0, len = .3, vol = .1, from = 2000, to = 300 }, out) {
      const t = a.currentTime + .01 + at;
      const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * len), a.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const source = a.createBufferSource();
      source.buffer = buffer;
      const filter = a.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(from, t);
      filter.frequency.exponentialRampToValueAtTime(to, t + len);
      const g = a.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(.0001, t + len);
      source.connect(filter).connect(g).connect(out);
      source.start(t);
      source.stop(t + len + .05);
    }
    const SOUNDS = {
      go: [{ f: 660, len: .08, vol: .09, type: 'sine' }, { f: 880, at: .08, len: .12, vol: .09, type: 'sine' }],
      jump: [{ f: 420, to: 760, len: .14, vol: .08, type: 'sine' }],
      pop: [{ rush: true, len: .07, vol: .12, from: 5000, to: 1500 }, { f: 900, to: 1500, len: .09, vol: .07, type: 'sine' }],
      bloom: [{ f: 784, len: .18, vol: .07, type: 'sine' }, { f: 988, at: .07, len: .18, vol: .07, type: 'sine' },
        { f: 1319, at: .14, len: .4, vol: .06, type: 'sine' }],
      splash: [{ rush: true, len: .6, vol: .16, from: 1800, to: 250 }, { f: 330, to: 140, len: .45, vol: .07, type: 'sine' }],
      snap: [{ rush: true, len: .3, vol: .1, from: 1200, to: 300 }, { f: 196, len: .1, vol: .1 }, { f: 147, at: .1, len: .22, vol: .1 }],
      cave: [{ f: 523, len: .4, vol: .07, type: 'sine' }, { f: 523, at: .22, len: .4, vol: .035, type: 'sine' },
        { f: 523, at: .44, len: .5, vol: .015, type: 'sine' }],
      stage: [{ f: 523, len: .14 }, { f: 659, at: .12, len: .14 }, { f: 784, at: .24, len: .3 }],
      rescue: [{ rush: true, len: .25, vol: .08, from: 1500, to: 400 }, { f: 300, to: 900, len: .3, vol: .09, type: 'sine' },
        { f: 1047, at: .26, len: .2, vol: .06, type: 'sine' }, { f: 1319, at: .36, len: .35, vol: .05, type: 'sine' }],
      finish: [{ f: 523, len: .14 }, { f: 659, at: .13, len: .14 }, { f: 784, at: .26, len: .14 }, { f: 1047, at: .39, len: .5 },
        { f: 1568, at: .5, len: .5, vol: .04, type: 'sine' }]
    };

    // The tunes: 16 steps of melody and a bass note every 4 steps (MIDI note numbers; 0 is a rest).
    // Stage 1 is bright; stage 2, with the crocodiles, a little more mysterious.
    const tunes = [
      { melody: [76, 79, 81, 79, 76, 74, 72, 74, 76, 79, 84, 81, 79, 76, 74, 0], bass: [48, 45, 41, 43] },
      { melody: [69, 72, 76, 72, 74, 76, 79, 76, 69, 72, 74, 72, 76, 74, 69, 0], bass: [45, 41, 48, 40] }
    ];
    const step = .25;
    const hz = n => 440 * 2 ** ((n - 69) / 12);
    let bus = null;
    let nextBeat = 0;
    let beat = 0;
    function stopMusic() {
      if (!bus) return;
      try { bus.gain.setTargetAtTime(0, audio.currentTime, .05); } catch { /* Already gone. */ }
      bus = null;
    }
    return {
      play(name) {
        if (!allowed('effects')) return;
        const a = context();
        if (!a) return;
        for (const part of SOUNDS[name]) {
          if (part.rush) rush(a, part, a.destination);
          else note(a, part, a.destination);
        }
      },
      // Called every frame while 피헨 runs: puts the next few notes of the stage's tune in place.
      music(stageNow) {
        if (!allowed('music')) { stopMusic(); return; }
        const a = context();
        if (!a) return;
        if (!bus) {
          bus = a.createGain();
          bus.gain.value = 1;
          bus.connect(a.destination);
          beat = 0;
          nextBeat = a.currentTime + .1;
        }
        // After a long frame, carry on from now rather than playing the missed notes all at once.
        if (nextBeat < a.currentTime) nextBeat = a.currentTime + .05;
        const tune = tunes[stageNow - 1];
        while (nextBeat < a.currentTime + .3) {
          const i = beat % 16;
          if (tune.melody[i]) note(a, { f: hz(tune.melody[i]), len: .22, vol: .045 }, bus, nextBeat);
          if (i % 4 === 0) note(a, { f: hz(tune.bass[i / 4]), len: .6, vol: .06, type: 'sine' }, bus, nextBeat);
          beat++;
          nextBeat += step;
        }
      },
      stopMusic,
      // Browsers let a page make sound only after a tap; on a hidden page it waits.
      wake() { if (audio && audio.state === 'suspended' && !document.hidden) audio.resume().catch(() => {}); },
      sleep() { stopMusic(); if (audio && audio.state === 'running') audio.suspend().catch(() => {}); },
      unlock() { context(); }
    };
  })();

  // How wide a stretch of sea shows: less on a narrow screen, so everything there is bigger.
  let width = 720;
  // Where 피헨 is on the screen, and how fast she runs.
  const playerScreenX = 170;
  const speed = 170;
  // A jump goes 100 up, lasts one second and carries her 170 along.
  const jumpSpeed = 400;
  const gravity = 800;
  // A jump still works just after running off a plank, and one asked for a moment before landing
  // happens on landing.
  const coyoteTime = .1;
  const earlyTime = .15;
  // How far her feet reach either side: she stands on a plank while any of them is over it.
  const footHalf = 10;
  // Feet this much under a plank's top still step up onto it.
  const stepSlack = 12;

  // ---------- Level (tests/pihen.cjs reads this block too) ----------
  // LEVEL START
  // Each plank: [gap before it, length, height, what is there]. Height 0 floats on the water;
  // 1 and 2 stand on posts, 30 and 60 higher. What is there:
  // b: a balloon above the gap before it (a jump over the gap pops it),
  // a: three balloons in an arc over the gap before it (a jump over the gap pops most or all),
  // r: three balloons in a rainbow over its first part (one jump from near its start pops all three),
  // B: a balloon above its first part (a jump from right under it pops it),
  // f: a flower on it (she picks it up running past; one a stage, so a flower saves her rarely), c: a crocodile swims up and rears out of the water in front of it,
  // l: a crocodile leaps across the gap before it, again and again,
  // in: the cave starts near its end, out: the cave ends near its start.
  const heights = [0, 30, 60];
  // Short planks, so there are many gaps to jump and the sea is never far.
  const stage1 = [
    [0, 560, 0, ''], [60, 220, 1, 'a'], [60, 200, 2, 'b'], [70, 280, 1, 'r'], [70, 200, 0, 'a'],
    [60, 180, 1, 'b'], [60, 220, 2, 'f'], [80, 260, 0, 'a'], [70, 200, 1, 'b'], [60, 180, 2, 'b'],
    [70, 280, 1, 'r'], [70, 200, 0, 'a'], [60, 180, 0, 'b'], [70, 200, 1, 'a'], [70, 420, 0, 'b in'],
    [70, 200, 0, 'a'], [70, 200, 0, 'b'], [80, 560, 0, 'out']
  ];
  const stage2 = [
    [80, 460, 0, 'c'], [80, 220, 1, 'l a'], [70, 200, 0, 'b'], [80, 460, 0, 'c'], [80, 200, 1, 'l b'],
    [70, 220, 2, 'a'], [80, 200, 0, 'b'], [80, 460, 1, 'c f'], [90, 220, 0, 'l a'], [80, 280, 0, 'r'],
    [80, 200, 1, 'l b'], [70, 200, 0, 'a'], [80, 460, 0, 'c in'], [80, 200, 0, 'l a'], [80, 200, 0, 'b'],
    [80, 640, 0, 'out']
  ];

  // Running off a plank without jumping, 피헨 drops and keeps going 170 a second, so down onto a lower
  // plank she could get across a narrow gap without a jump. A gap down to a lower plank is at least as
  // wide as that drop carries her (to 12 below the lower plank's top, where she can still step up),
  // plus her width and 15 to spare: every gap needs a jump. (Falling: 800 a second each second.)
  const dropGap = drop => (drop > 0 ? Math.ceil(35 + 170 * Math.sqrt((drop + 12) / 400)) : 0);

  // Lays the planks end to end from the start of the sea, and puts each thing in its place.
  // Places are where 피헨's middle is along the sea; heights are how far above a plank on the water.
  function buildLevel() {
    const planks = [];
    const balloons = [];
    const flowers = [];
    const crocs = [];
    const caves = [];
    let at = 0;
    for (const [stage, pieces] of [[1, stage1], [2, stage2]]) {
      for (const [given, length, step, marks] of pieces) {
        const before = planks.at(-1);
        const gap = Math.max(given, dropGap((before?.high ?? 0) - heights[step]));
        const start = at + gap;
        const plank = { start, end: start + length, high: heights[step], stage };
        const has = mark => marks.split(' ').includes(mark);
        planks.push(plank);
        if (has('b')) balloons.push({ x: start - gap / 2, lift: Math.max(before.high, plank.high) + 115, over: 'gap', stage });
        if (has('B')) balloons.push({ x: start + length * .35, lift: plank.high + 140, over: 'plank', stage });
        const low = Math.max(before?.high ?? 0, plank.high);
        if (has('a')) for (const [dx, up] of [[-55, 100], [0, 125], [55, 100]]) balloons.push({ x: start - gap / 2 + dx, lift: low + up, over: 'arc', stage });
        // Along a jump from 40 in: 72 up at 80, 99 at 130, 59 at 180; she lands at 210.
        if (has('r')) for (const [dx, up] of [[80, 100], [130, 125], [180, 100]]) balloons.push({ x: start + dx, lift: plank.high + up, over: 'row', stage });
        if (has('c')) crocs.push({ kind: 'front', x: start + length * .45, high: plank.high, stage });
        // A leaping crocodile goes from one side of the gap to the other, as high as the lower plank and a bit.
        if (has('l')) crocs.push({ kind: 'leap', x: start - gap / 2, from: start - 8, to: at + 8, top: Math.min(before.high, plank.high) + 24, stage });
        if (has('f')) flowers.push({ x: start + length * (has('c') ? .15 : has('B') ? .8 : .6), high: plank.high, stage });
        if (has('in')) caves.push({ start: plank.end - 180, stage });
        if (has('out')) caves.at(-1).end = start + 160;
        at = plank.end;
      }
    }
    const [cave1, cave2] = caves;
    // Stage 2 starts just out of the first cave; the game ends a little after the second.
    return { planks, balloons, flowers, crocs, caves, stage2At: cave1.end + 60, finishAt: cave2.end + 260 };
  }

  // After a fall or a crocodile, 피헨 tries again from a plank a little way back: the last one that
  // starts at least 250 before where it happened, so she has a run-up to it. Once in stage 2 she
  // stays in it. `first` is where the very first plank is started from.
  function retryPlace(level, at, first) {
    const plank = level.planks.findLast(item => item.start <= at - 250) ?? level.planks[0];
    let place = Math.max(plank.start + 30, first);
    if (at >= level.caves[0].end) place = Math.max(place, level.stage2At);
    return place;
  }
  // LEVEL END

  const level = buildLevel();
  const firstOf = (list, stage) => list.find(item => item.stage === stage);

  // A tip in the status line while 피헨 is in each stretch of the sea; the first that fits shows.
  const tipZones = (() => {
    const { planks, balloons, flowers, crocs, caves, stage2At } = level;
    const balloon = firstOf(balloons, 1);
    const flower = firstOf(flowers, 1);
    const front = firstOf(crocs.filter(croc => croc.kind === 'front'), 2);
    const leaping = firstOf(crocs.filter(croc => croc.kind === 'leap'), 2);
    return [
      [0, planks[0].end - 40, T('발판 끝에서 점프!', 'Jump at the edge!')],
      [balloon.x - 360, balloon.x + 40, T('점프해서 풍선을 터뜨려!', 'Jump into the balloon!')],
      [flower.x - 560, flower.x - 150, T('꽃을 주우면 한 번 구해 줘!', 'Pick up flowers: each saves you once!')],
      [caves[0].start - 460, caves[0].start + 60, T('동굴이다! 들어가 보자', 'A cave! In we go')],
      [stage2At, stage2At + 420, T('2단계! 바다에 악어가 있어', 'Stage 2! Crocs in the sea')],
      [front.x - 640, front.x - 30, T('악어다! 올라오면 점프!', 'A croc! Jump when it rises!')],
      [leaping.x - 460, leaping.x, T('악어가 뛰어올라! 넘어가!', 'A leaping croc! Jump!')],
      [caves[1].start - 460, caves[1].start + 60, T('마지막 동굴이다!', 'The last cave!')]
    ];
  })();

  const messages = {
    ready: [T('출발!', 'Go!'), ''],
    playing: ['', ''],
    paused: [T('계속하기', 'Keep going'), T('잠깐 쉬는 중', 'Taking a break')],
    fell: [T('다시 해 보기', 'Try again'), T('풍덩! 바다에 빠졌어', 'Splash! You fell in the sea')],
    caught: [T('다시 해 보기', 'Try again'), T('덥석! 악어한테 잡혔어', 'Snap! A crocodile got you')],
    finished: [T('한 번 더', 'Play again'), '']
  };

  let mode = 'ready';
  let elapsed = 0;
  // 피헨's middle along the sea, how far her feet are above a low plank (below one is negative),
  // and how fast she is going up.
  let x = playerScreenX;
  let feet = 0;
  let rising = 0;
  let grounded = true;
  let leftGroundAt = -1;
  let jumped = false;
  let early = null;
  let balloons = 0;
  let flowers = 0;
  // How far each crocodile in front of a plank has come up (0 to 1), and when each leaping one started.
  let crocRise = new Map();
  let leapStart = new Map();
  // How far the view has moved up to keep a high jump on the screen.
  let viewLift = 0;
  let pops = [];
  // A message for a moment (a flower saved her...), over the tips; and until when she is safe after it.
  let notice = null;
  let safeUntil = -1;
  let shownStage = null;
  let tip = '';
  let frame = 0;
  let previousTime = null;
  let reducedMotion = window.ModuData.reducedMotion();
  let hitRadius = 40;
  // Game units per CSS pixel, so the speech bubble's words are the same size on every screen.
  let unitsPerPixel = 1;
  // Screen heights with the view down at the sea; the drawing moves them by viewLift.
  let height, baseWater, baseLow, baseCave, waterline, lowTop, caveTop, sky, sunset, sea, crocSea, caveInside;

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const playing = () => mode === 'playing';
  const stage = () => (x >= level.caves[0].end ? 2 : 1);
  // What is on the screen: world places minus this.
  const camera = () => x - playerScreenX;
  // Screen heights: the top of a plank on the water is lowTop; things are `lift` above that.
  const screenY = lift => lowTop - lift;
  function placeView() {
    waterline = baseWater + viewLift;
    lowTop = baseLow + viewLift;
    caveTop = baseCave + viewLift;
  }

  function plankAt(place) {
    return level.planks.find(plank => place + footHalf > plank.start && place - footHalf < plank.end);
  }

  function showStatus(message) {
    if (status.textContent !== message) status.textContent = message;
  }


  function showTip(next) {
    if (next === tip) return;
    tip = next;
    showStatus(next);
  }

  function showCounts() {
    balloonCount.textContent = String(balloons);
    flowerCount.textContent = String(flowers);
  }

  function syncStage(moveFocus) {
    const now = mode === 'finished' ? 2 : stage();
    shownStage = now;
    jump.hidden = !playing();
    stageBadge.textContent = now === 2 ? T('2단계 · 악어 바다', 'Stage 2 · Croc sea') : T('1단계 · 바다', 'Stage 1 · Sea');
    showCounts();
    const focused = document.activeElement;
    if (moveFocus || (focused === jump && jump.hidden)) (playing() ? jump : action).focus({ preventScroll: true });
  }

  function setMode(next, moveFocus = true) {
    cancelAnimationFrame(frame);
    previousTime = null;
    mode = next;
    tip = '';
    notice = null;
    early = null;
    if (!playing()) sound.stopMusic();
    if (next === 'fell') sound.play('splash');
    else if (next === 'caught') sound.play('snap');
    else if (next === 'finished') sound.play('finish');
    action.hidden = playing();
    pause.hidden = !playing();
    canvas.parentElement.classList.toggle('is-playing', playing());
    action.textContent = messages[mode][0];
    showStatus(mode === 'finished'
      ? T(`동굴을 빠져나왔어! 풍선 ${balloons}개, 꽃 ${opened()}개`, `Out of the cave! ${balloons} balloons, ${opened()} flowers`)
      : messages[mode][1]);
    syncStage(moveFocus);
    draw();
    if (playing()) frame = requestAnimationFrame(tick);
  }

  // Everything from `from` on is back where it was: balloons and flowers to pick up again.
  function resetFrom(from) {
    for (const item of [...level.balloons, ...level.flowers]) if (item.x >= from) item.taken = item.used = false;
    crocRise = new Map();
    leapStart = new Map();
  }

  function start() {
    if (mode !== 'paused') {
      // After a fall or a crocodile she goes on from a little way back and keeps what she picked up
      // before there; otherwise the sea starts over.
      const again = mode === 'fell' || mode === 'caught';
      x = again ? retryPlace(level, x, playerScreenX) : playerScreenX;
      resetFrom(again ? x : -Infinity);
      balloons = level.balloons.filter(item => item.taken).length;
      flowers = level.flowers.filter(item => item.taken && !item.used).length;
      notice = null;
      safeUntil = -1;
      feet = plankAt(x).high;
      rising = 0;
      grounded = true;
      jumped = false;
      pops = [];
      elapsed = 0;
      viewLift = viewTarget();
      // A leaping crocodile that is already close leaps in time as if she had run up to it.
      for (const croc of level.crocs) {
        const ahead = croc.x - x;
        if (croc.kind === 'leap' && ahead > 0 && ahead < 330) leapStart.set(croc, -(330 - ahead) / speed);
      }
    }
    sound.play('go');
    setMode('playing');
  }

  function leap() {
    if (!playing()) return;
    const justLeft = !grounded && !jumped && elapsed - leftGroundAt <= coyoteTime;
    if (grounded || justLeft) {
      sound.play('jump');
      rising = jumpSpeed;
      grounded = false;
      jumped = true;
    } else early = elapsed;
  }

  // A tap on a balloon pops it.
  function balloonPlace(balloon) {
    const bob = reducedMotion ? 0 : Math.sin(elapsed * 2 + balloon.x) * 5;
    return { x: balloon.x - camera(), y: Math.max(30, screenY(balloon.lift)) + bob };
  }
  const flowerPlace = flower => ({ x: flower.x - camera(), y: screenY(flower.high) - 16 });

  const opened = () => level.flowers.filter(item => item.taken).length;
  function say(text, time = 1.8) { notice = { text, until: elapsed + time }; showStatus(text); tip = text; }

  // A balloon pops; a flower is picked up, and 피헨 has it to save her once.
  function collect(item, kind, place) {
    item.taken = true;
    item.at = elapsed;
    if (kind === 'balloon') balloons++;
    else {
      flowers++;
      if (opened() === 1) say(T('꽃을 주웠어! 한 번 구해 줄 거야', 'Got a flower! It saves you once'), 2.4);
    }
    sound.play(kind === 'balloon' ? 'pop' : 'bloom');
    pops.push({ x: place.x, y: place.y, at: elapsed, kind });
    showCounts();
  }

  function tapAt(point) {
    let best = null;
    for (const [kind, list, placeOf] of [['balloon', level.balloons, balloonPlace]]) {
      for (const item of list) {
        if (item.taken) continue;
        const place = placeOf(item);
        const far = Math.hypot(place.x - point.x, place.y - point.y);
        if (far < hitRadius && (!best || far < best.far)) best = { item, kind, place, far };
      }
    }
    if (best) collect(best.item, best.kind, best.place);
    return Boolean(best);
  }

  // A leaping crocodile jumps out of the water on the far side of its gap, over to the near side and
  // back in: .8 s in the air, then .8 s under the water, again and again once 피헨 is near.
  const leapTime = .8;
  const leapCycle = 1.6;
  function leapAt(croc) {
    const began = leapStart.get(croc);
    if (began === undefined) return null;
    const u = ((elapsed - began) % leapCycle) / leapTime;
    if (u > 1) return null;
    // From under the water (40 below a plank on the water) up to its top and back down.
    const low = -40;
    return {
      u,
      x: croc.from + (croc.to - croc.from) * u,
      lift: low + (croc.top - low) * Math.sin(u * Math.PI),
      // How steeply it is going: up at first, down at the end.
      slope: (croc.top - low) * Math.PI * Math.cos(u * Math.PI) / Math.abs(croc.to - croc.from)
    };
  }

  // On a short screen the view moves up while 피헨 is on a high plank, so a whole jump from it shows.
  function viewTarget() {
    const here = plankAt(x) ?? { high: 0 };
    return Math.max(0, here.high + 194 - baseLow);
  }

  function fall() {
    setMode(stage() === 2 ? 'caught' : 'fell');
  }

  // When she falls in or a crocodile gets her and she has a flower, the flower saves her: a big
  // flower springs up out of the water under her and bounces her on, up over the gap or the
  // crocodile. Out of the sea it is a big bounce; over a crocodile, a jump's worth.
  function rescue(fromSea) {
    const flower = level.flowers.find(item => item.taken && !item.used);
    if (!flower) return false;
    flower.used = true;
    flowers--;
    showCounts();
    feet = Math.max(feet, -26);
    rising = fromSea ? 520 : jumpSpeed;
    grounded = false;
    jumped = true;
    early = null;
    safeUntil = elapsed + 1.2;
    pops.push({ x: playerScreenX, wx: x, y: waterline, at: elapsed, kind: 'rescue' });
    sound.play('rescue');
    say(T('꽃이 피헨을 구해 줬어!', 'A flower saved you!'));
    return true;
  }

  function tick(now) {
    const dt = previousTime === null ? 0 : Math.min((now - previousTime) / 1000, 0.04);
    previousTime = now;
    elapsed += dt;
    const before = x;
    x += speed * dt;

    if (grounded) {
      const under = plankAt(x);
      if (!under || under.high !== feet) {
        // Ran off the end of the plank.
        grounded = false;
        jumped = false;
        leftGroundAt = elapsed;
        rising = 0;
      }
    }
    if (!grounded) {
      const was = feet;
      feet += rising * dt - gravity * dt * dt / 2;
      rising -= gravity * dt;
      // Coming down onto the side of a higher plank, she steps up if her feet are nearly at its top;
      // otherwise it stops her there and she drops into the sea.
      const ahead = level.planks.find(plank => before + footHalf <= plank.start && x + footHalf > plank.start);
      const stepsUp = ahead && rising < 0 && feet < ahead.high && feet >= ahead.high - stepSlack;
      if (ahead && feet < ahead.high - stepSlack) x = ahead.start - footHalf;
      const under = plankAt(x);
      if (rising < 0 && under && ((was >= under.high - .5 && feet <= under.high) || (stepsUp && under === ahead))) {
        feet = under.high;
        rising = 0;
        grounded = true;
        jumped = false;
        if (early !== null && elapsed - early <= earlyTime) leap();
        early = null;
      }
    }
    if (feet < -26 && !rescue(true)) {
      fall();
      return;
    }
    const safe = elapsed < safeUntil;

    for (const croc of level.crocs) {
      const ahead = croc.x - x;
      if (croc.kind === 'front') {
        // It swims up, rears out of the water as 피헨 gets near and goes back down once she is past.
        // Its jaws come 30 above the plank.
        const near = ahead < 230 && ahead > -90;
        const rise = clamp((crocRise.get(croc) ?? 0) + (near ? 1 : -1) * dt * 4, 0, 1);
        crocRise.set(croc, rise);
        if (!safe && rise >= .5 && Math.abs(ahead) < 24 && feet < croc.high + 30 && !rescue(false)) {
          setMode('caught');
          return;
        }
      } else {
        // It starts leaping once 피헨 is close, and its snout catches her if it is above her feet.
        if (ahead < 330 && !leapStart.has(croc)) leapStart.set(croc, elapsed);
        const leap = leapAt(croc);
        if (!safe && leap && Math.abs(leap.x - x) < 18 && leap.lift > feet - 4 && leap.lift < feet + 70 && !rescue(false)) {
          setMode('caught');
          return;
        }
      }
    }

    // Running past a flower picks it up: anything but going over it at the top of a jump.
    for (const flower of level.flowers) {
      if (!flower.taken && Math.abs(flower.x - x) < 24 && feet < flower.high + 80 && feet > flower.high - 20) {
        collect(flower, 'flower', flowerPlace(flower));
      }
    }
    // Jumping into a balloon also collects it.
    for (const balloon of level.balloons) {
      if (balloon.taken) continue;
      const place = balloonPlace(balloon);
      const middle = screenY(feet) - 36;
      if (Math.abs(place.x - playerScreenX) < 32 && Math.abs(place.y - middle) < 60) collect(balloon, 'balloon', place);
    }
    viewLift += (viewTarget() - viewLift) * Math.min(1, dt * 3);
    placeView();

    if (x >= level.finishAt) {
      setMode('finished');
      return;
    }
    if (notice && elapsed >= notice.until) notice = null;
    if (!notice) showTip(tipZones.find(([from, to]) => x >= from && x < to)?.[2] ?? '');
    pops = pops.filter(pop => elapsed - pop.at < (pop.kind === 'rescue' ? 1 : .6));
    for (const cave of level.caves) if (before < cave.start && x >= cave.start) sound.play('cave');
    if (stage() !== shownStage) {
      if (stage() === 2) sound.play('stage');
      syncStage(false);
    }
    sound.music(stage());
    draw();
    frame = requestAnimationFrame(tick);
  }

  // ---------- Drawing ----------

  function ellipse(cx, cy, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function fill(shape, color) {
    ctx.fillStyle = color;
    ctx.fill(shape);
  }

  function roundRect(left, top, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(left, top, w, h, r);
    else ctx.rect(left, top, w, h);
  }

  // A crocodile seen from the side, snout to the left: middle of its body at (0, 0).
  const crocBody = new Path2D('M-30 -10 Q0 -18 40 -10 Q70 -6 104 4 Q70 6 40 12 Q0 18 -30 10Z');
  const crocUpperJaw = new Path2D('M-30 -10 L-84 -4 Q-90 -1 -84 1 L-30 2Z');
  const crocLowerJaw = new Path2D('M-30 2 L-82 3 Q-88 6 -82 9 L-30 10Z');

  function drawCroc(cx, cy, turn, open, size = 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(turn);
    ctx.scale(size, size);
    for (const lx of [-14, 46]) ellipse(lx, 13, 9, 5, '#4f7a3e');
    fill(crocBody, '#6a9a4f');
    ctx.save();
    ctx.translate(-30, 2);
    ctx.rotate(-open * .5);
    ctx.translate(30, -2);
    fill(crocUpperJaw, '#6a9a4f');
    ctx.restore();
    ctx.save();
    ctx.translate(-30, 2);
    ctx.rotate(open * .4);
    ctx.translate(30, -2);
    fill(crocLowerJaw, '#cfe0a8');
    if (open > .2) {
      ctx.fillStyle = '#ffffff';
      for (let tx = -78; tx < -34; tx += 8) {
        ctx.beginPath();
        ctx.moveTo(tx, 3);
        ctx.lineTo(tx + 3, -1);
        ctx.lineTo(tx + 6, 3);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.fillStyle = '#517f3c';
    for (let bx = -20; bx < 96; bx += 13) {
      ctx.beginPath();
      ctx.moveTo(bx, -12 + bx * .1);
      ctx.lineTo(bx + 5, -19 + bx * .12);
      ctx.lineTo(bx + 10, -11 + bx * .1);
      ctx.fill();
    }
    ellipse(-32, -14, 7, 6, '#6a9a4f');
    ellipse(-33, -15, 4, 3.6, '#ffe46b');
    ellipse(-34, -15, 1.4, 3, '#1f2a1a');
    ellipse(-80, -7, 1.6, 1.2, '#2e4724');
    ctx.restore();
  }

  // Just the eyes above the water, with bubbles: a crocodile waiting under there.
  function drawEyes(cx) {
    const bob = reducedMotion ? 0 : Math.sin(elapsed * 6 + cx) * 1.5;
    for (const side of [-1, 1]) {
      ellipse(cx + side * 10, waterline - 2 + bob, 7, 5.5, '#6a9a4f');
      ellipse(cx + side * 10, waterline - 4 + bob, 4.2, 3.4, '#ffe46b');
      ellipse(cx + side * 10, waterline - 4 + bob, 1.5, 3, '#1f2a1a');
    }
    ctx.strokeStyle = '#effff2';
    ctx.lineWidth = 2;
    const up = reducedMotion ? .5 : (elapsed * 1.8) % 1;
    for (const [dx, phase, size] of [[-22, 0, 3.5], [20, .45, 3]]) {
      const lift = (up + phase) % 1;
      ctx.beginPath();
      ctx.arc(cx + dx, waterline + 22 - lift * 22, size, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Draws a crocodile with what is under the water only as a faint shadow.
  function drawInWater(draw) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-200, -200, width + 400, waterline + 203);
    ctx.clip();
    draw();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(-200, waterline + 3, width + 400, height);
    ctx.clip();
    ctx.globalAlpha = .3;
    draw();
    ctx.restore();
  }

  // A crocodile rearing straight up out of the water, jaws snapping, leaning toward 피헨 (`lean`
  // below 0 is toward her on the left) and swaying a little.
  function drawRisingCroc(cx, tipY, lean = 0) {
    const open = reducedMotion ? .7 : .45 + .4 * Math.abs(Math.sin(elapsed * 7));
    const size = .9;
    const sway = reducedMotion ? 0 : Math.sin(elapsed * 5) * .06;
    const turn = Math.PI / 2 + lean + sway;
    const cy = tipY + 84 * size;
    drawInWater(() => drawCroc(cx + 5, cy, turn, open, size));
    drawSplash(cx, waterline);
  }

  // A crocodile swimming along the top of the water toward 피헨: its back, eyes and a wake.
  function drawSwimmingCroc(cx, size = .8, alpha = 1) {
    const wag = reducedMotion ? 0 : Math.sin(elapsed * 8 + cx * .05) * .05;
    ctx.globalAlpha = alpha;
    // Riding high and bobbing: back, eyes and snout above the water.
    const bob = reducedMotion ? 0 : Math.sin(elapsed * 4 + cx * .03) * 2;
    drawInWater(() => drawCroc(cx, waterline - 3 * size + bob, wag, .1, size));
    ctx.strokeStyle = 'rgba(240, 255, 250, .8)';
    ctx.lineWidth = 2;
    const ring = reducedMotion ? .5 : (elapsed * 2.5) % 1;
    for (const behind of [0, .5]) {
      const r = (ring + behind) % 1;
      ctx.globalAlpha = alpha * (1 - r);
      ctx.beginPath();
      ctx.ellipse(cx + (90 + r * 60) * size, waterline + 2, (10 + r * 18) * size, 3 + r * 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawSplash(cx, cy) {
    ellipse(cx, cy + 2, 24, 4, '#e9fbff');
    ellipse(cx - 13, cy - 9, 3.6, 6.5, '#f7fff8');
    ellipse(cx + 2, cy - 17, 3.6, 7, '#f7fff8');
    ellipse(cx + 15, cy - 8, 3, 5.5, '#f7fff8');
  }

  function drawBalloon(cx, cy, hue) {
    const color = ['#ff6f9f', '#ffcf4a', '#6fc3ff', '#9be07f', '#c79bff'][hue % 5];
    ctx.strokeStyle = 'rgba(80, 80, 110, .6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 22);
    ctx.quadraticCurveTo(cx - 6, cy + 34, cx + 1, cy + 46);
    ctx.stroke();
    ellipse(cx, cy, 18, 22, color);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy + 24);
    ctx.lineTo(cx + 4, cy + 24);
    ctx.lineTo(cx, cy + 20);
    ctx.fill();
    ellipse(cx - 6, cy - 8, 4, 7, 'rgba(255, 255, 255, .55)');
  }

  // A flower bud, or (`open` from 0 to 1) the flower it opens into: taller, with big petals, swaying.
  function drawFlower(cx, base, hue, glow, open) {
    const petal = ['#ff8fc0', '#ffd56b', '#c79bff', '#ff9f7a'][hue % 4];
    const tall = 16 + open * 14;
    const sway = reducedMotion || !open ? 0 : Math.sin(elapsed * 2.4 + cx * .1) * 3;
    const headX = cx + sway;
    const headY = base - tall - 4;
    if (glow || open) {
      ctx.globalAlpha = glow ? .35 : .18 * open;
      ellipse(headX, headY, 22 + open * 6, 22 + open * 6, '#fff6b0');
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = '#3f9a52';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, base);
    ctx.quadraticCurveTo(cx, base - tall * .6, headX, base - tall);
    ctx.stroke();
    ellipse(cx + 5, base - 6, 5 + open * 2, 2.5 + open, '#58b56a');
    ellipse(cx - 5, base - 10, 4 * open, 2 * open + .01, '#58b56a');
    if (!open) {
      // A closed bud: green cup and the petal colour peeking out at the top.
      ellipse(cx, base - 21, 5, 7, petal);
      ellipse(cx, base - 17, 6, 4.5, '#58b56a');
      return;
    }
    const size = 4 + open * 4;
    const far = 4 + open * 5;
    for (let index = 0; index < 6; index++) {
      const angle = index * Math.PI / 3 + open;
      ellipse(headX + Math.cos(angle) * far, headY + Math.sin(angle) * far, size, size, petal);
    }
    ellipse(headX, headY, 3 + open * 2.5, 3 + open * 2.5, '#fff3a6');
  }

  function drawPops() {
    for (const pop of pops) {
      if (pop.kind === 'rescue') {
        const time = (elapsed - pop.at) / 1;
        const cx = pop.wx - camera();
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - time) * 2.5);
        ctx.translate(cx, waterline + 4);
        ctx.scale(2.6, 2.6);
        drawFlower(0, 0, 0, true, Math.min(1, time * 4));
        ctx.restore();
        drawSplash(cx, waterline);
        continue;
      }
      const time = (elapsed - pop.at) / .6;
      ctx.globalAlpha = 1 - time;
      for (let ray = 0; ray < 6; ray++) {
        const angle = ray * Math.PI / 3;
        const far = 12 + time * 24;
        const colors = pop.kind === 'balloon' ? ['#ffd56b', '#ff8fc0'] : ['#ffd56b', '#9be07f'];
        ellipse(pop.x + Math.cos(angle) * far, pop.y + Math.sin(angle) * far, 3.4, 3.4, colors[ray % 2]);
      }
      ctx.globalAlpha = 1;
    }
  }

  // 피헨: two pigtails with pink ribbons, a pink swimsuit. Her middle is at (0, 0), her feet 36 below.
  function drawPihen(cx, cy, pose) {
    const kick = pose.kick;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(pose.tilt);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#f2c09c';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-5, 14);
    ctx.lineTo(-7 + kick, pose.up ? 34 : 36);
    ctx.moveTo(5, 14);
    ctx.lineTo(7 - kick, pose.up ? 34 : 36);
    ctx.stroke();
    ctx.beginPath();
    if (pose.up) {
      ctx.moveTo(-9, -4); ctx.lineTo(-15, -30);
      ctx.moveTo(9, -4); ctx.lineTo(15, -30);
    } else {
      ctx.moveTo(-9, -3); ctx.lineTo(-16 - kick * .6, 12);
      ctx.moveTo(9, -3); ctx.lineTo(16 - kick * .6, 12);
    }
    ctx.stroke();
    ctx.fillStyle = '#ff6f9f';
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.quadraticCurveTo(0, -12, 10, -8);
    ctx.lineTo(12, 12);
    ctx.lineTo(15, 18);
    ctx.lineTo(-15, 18);
    ctx.lineTo(-12, 12);
    ctx.closePath();
    ctx.fill();
    ellipse(0, 2, 3, 3, '#ffe0ec');
    ellipse(-15, -27, 6.5, 8, '#5b3a2e');
    ellipse(15, -27, 6.5, 8, '#5b3a2e');
    ctx.fillStyle = '#ff8fc0';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 12, -34);
      ctx.lineTo(side * 19, -40);
      ctx.lineTo(side * 20, -31);
      ctx.closePath();
      ctx.fill();
    }
    ellipse(0, -24, 13, 13, '#f6cfae');
    ctx.fillStyle = '#5b3a2e';
    ctx.beginPath();
    ctx.moveTo(-13, -25);
    ctx.quadraticCurveTo(-13, -39, 0, -39);
    ctx.quadraticCurveTo(13, -39, 13, -25);
    ctx.quadraticCurveTo(7, -32, -2, -31);
    ctx.quadraticCurveTo(-9, -31, -13, -25);
    ctx.fill();
    if (pose.eyesShut) {
      ctx.strokeStyle = '#2b2230';
      ctx.lineWidth = 1.6;
      for (const ex of [2, 9]) {
        ctx.beginPath();
        ctx.moveTo(ex - 2, -24);
        ctx.lineTo(ex + 2, -24);
        ctx.stroke();
      }
    } else {
      ellipse(2, -24, 1.7, 2.2, '#2b2230');
      ellipse(9, -24, 1.7, 2.2, '#2b2230');
    }
    ellipse(-2, -19, 2.6, 1.8, '#ffb3c8');
    ellipse(11, -19, 2.2, 1.6, '#ffb3c8');
    ctx.strokeStyle = '#b4515f';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (pose.oh) ctx.arc(6, -17, 2.2, 0, Math.PI * 2);
    else { ctx.moveTo(3, -18); ctx.quadraticCurveTo(6, -15, 9, -18); }
    ctx.stroke();
    ctx.restore();
  }

  // How far along a jump carries her before she comes down to `rise` above where she jumped from.
  function reach(rise) {
    const drop = Math.max(0, rise - stepSlack);
    return speed * (jumpSpeed + Math.sqrt(jumpSpeed ** 2 - 2 * gravity * drop)) / gravity;
  }

  // Whether a jump now gets her over the next gap or crocodile, keeping clear of both ends of that
  // stretch. Nothing shows for it on the screen; a tap that lands on a balloon then jumps too.
  function hintNow() {
    const here = plankAt(x);
    if (!grounded || !here) return false;
    const next = level.planks[level.planks.indexOf(here) + 1];
    if (next) {
      const earliest = next.start - footHalf - reach(next.high - here.high);
      if (x > earliest + 10 && x < here.end + footHalf - 5) return true;
    }
    // Over a crocodile her feet must stay 30 up while she is within 24 of it: from 13 to 156 along a jump.
    return level.crocs.some(croc => croc.kind === 'front' && x > croc.x - 122 && x < croc.x - 48);
  }

  const clouds = [[60, .16, 1], [330, .3, .7], [560, .1, .85], [820, .24, .6], [1050, .14, 1.1], [1290, .34, .75]];
  function drawClouds() {
    const top = Math.max(lowTop - 260, 0);
    for (const [cx, at, size] of clouds) {
      const sx = ((cx - camera() * .3 - (reducedMotion ? 0 : elapsed * 6)) % 1400 + 1400) % 1400 - 100;
      const cy = top + (lowTop - 120 - top) * at * 2.4;
      ellipse(sx, cy, 44 * size, 13 * size, '#ffffff');
      ellipse(sx - 14 * size, cy - 9 * size, 19 * size, 16 * size, '#ffffff');
      ellipse(sx + 12 * size, cy - 6 * size, 17 * size, 13 * size, '#ffffff');
    }
  }

  // Where stage 2 starts on the screen (off it, either side, most of the time): stage 1's colors
  // to the left, stage 2's to the right.
  const splitAt = () => level.caves[0].end - 40 - camera();

  function drawSkyAndSea() {
    const edge = splitAt();
    const split = clamp(edge, 0, width);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, split, waterline);
    ctx.fillStyle = sunset;
    ctx.fillRect(split, 0, width - split, waterline);
    // The day sky turns to evening over a stretch, so no line shows above the cave.
    for (let band = 0; band < 10; band++) {
      ctx.globalAlpha = (band + 1) / 11;
      ctx.fillRect(edge - 240 + band * 24, 0, 24, waterline);
    }
    ctx.globalAlpha = 1;
    ellipse(width - 120, Math.max(40, lowTop - 230), 28, 28, split < width - 120 ? '#ffb86b' : '#ffe789');
    drawClouds();
    ctx.fillStyle = sea;
    ctx.fillRect(0, waterline, split, height - waterline);
    ctx.fillStyle = crocSea;
    ctx.fillRect(split, waterline, width - split, height - waterline);
  }

  function drawSurface() {
    const drift = reducedMotion ? 0 : (elapsed * 30 + camera()) % 60;
    ctx.fillStyle = 'rgba(220, 250, 255, .45)';
    ctx.fillRect(0, waterline - 2, width, 4);
    ctx.strokeStyle = '#f3feff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let wx = -60 - drift; wx < width + 60; wx += 60) {
      ctx.moveTo(wx, waterline);
      ctx.quadraticCurveTo(wx + 15, waterline - 5, wx + 30, waterline);
    }
    ctx.stroke();
  }

  const inCave = place => level.caves.some(cave => place > cave.start && place < cave.end);

  function drawPlanks() {
    for (const plank of level.planks) {
      const left = plank.start - camera();
      const right = plank.end - camera();
      if (right < -10 || left > width + 10) continue;
      const top = screenY(plank.high);
      const stone = inCave((plank.start + plank.end) / 2);
      ellipse((left + right) / 2, waterline + 3, (right - left) / 2, 4, 'rgba(20, 70, 100, .18)');
      if (plank.high) {
        // A higher plank stands on wooden posts down into the sea, with a cross brace.
        ctx.strokeStyle = stone ? '#5e5570' : '#9a6a3c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(left + 22, top + 14);
        ctx.lineTo(right - 22, waterline - 4);
        ctx.moveTo(right - 22, top + 14);
        ctx.lineTo(left + 22, waterline - 4);
        ctx.stroke();
        for (const px of [left + 22, right - 22]) {
          ctx.fillStyle = stone ? '#6d6480' : '#b07a45';
          ctx.fillRect(px - 6, top + 8, 12, waterline - top);
          ctx.fillStyle = stone ? '#8a7f99' : '#c99560';
          ctx.fillRect(px - 6, top + 8, 4, waterline - top);
        }
      } else {
        // Two little floats under a plank on the water.
        for (const fx of [left + 18, right - 18]) {
          ctx.fillStyle = stone ? '#6d6480' : '#ff9f7a';
          roundRect(fx - 7, top + 10, 14, waterline - top - 8, 5);
          ctx.fill();
        }
      }
      ctx.fillStyle = stone ? '#8a7f99' : '#d9a066';
      roundRect(left, top, right - left, 14, 6);
      ctx.fill();
      ctx.fillStyle = stone ? '#a79cb8' : '#f0c58a';
      roundRect(left + 3, top + 1, right - left - 6, 4, 2);
      ctx.fill();
      ctx.strokeStyle = stone ? '#6d6480' : '#b07a45';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let sx = left + 50; sx < right - 20; sx += 50) {
        ctx.moveTo(sx, top + 6);
        ctx.lineTo(sx, top + 13);
      }
      ctx.stroke();
    }
  }

  function drawFlowers(glowOnly) {
    level.flowers.forEach((flower, index) => {
      const place = flowerPlace(flower);
      if (place.x < -30 || place.x > width + 30) return;
      const glow = inCave(flower.x);
      if (glowOnly && !glow) return;
      if (flower.taken) return;
      drawFlower(place.x, screenY(flower.high), index, glow, 1);
    });
  }

  function drawBalloons() {
    level.balloons.forEach((balloon, index) => {
      if (balloon.taken) return;
      const place = balloonPlace(balloon);
      if (place.x < -30 || place.x > width + 30) return;
      drawBalloon(place.x, place.y, index);
    });
  }

  // Crocodiles that only swim by in the crocodile sea, far out, back and forth: nothing to fear.
  const swimmers = [[0, 46, 1], [520, 38, -1], [1100, 52, 1]];
  function drawSwimmers() {
    const from = level.stage2At - 300 - camera();
    if (from > width) return;
    for (const [start, pace, way] of swimmers) {
      const drift = reducedMotion ? 0 : elapsed * pace * way;
      const sx = ((start + drift - camera() * .6) % 1500 + 1500) % 1500 - 200;
      if (sx < Math.max(from, level.caves[0].end - camera()) || sx > width + 100) continue;
      ctx.save();
      if (way > 0) {
        // Swimming the other way: drawn turned around.
        ctx.translate(sx * 2, 0);
        ctx.scale(-1, 1);
      }
      drawSwimmingCroc(sx, .5, .6);
      ctx.restore();
    }
  }

  function drawCrocs() {
    for (const croc of level.crocs) {
      const ahead = croc.x - x;
      const cx = croc.x - camera();
      if (croc.kind === 'leap') {
        if (cx < -120 || cx > width + 120) continue;
        const leap = leapAt(croc);
        if (!leap) {
          // Under the water between leaps: eyes and bubbles where it will come out.
          drawEyes(croc.from - camera());
          continue;
        }
        // Snout first, along its arc toward 피헨.
        const hx = leap.x - camera();
        const hy = screenY(leap.lift);
        const turn = Math.atan(leap.slope);
        const open = reducedMotion ? .5 : .3 + .5 * Math.abs(Math.sin(elapsed * 9));
        const size = .62;
        drawInWater(() => drawCroc(hx + Math.cos(turn) * 70 * size, hy + Math.sin(turn) * 70 * size, turn, open, size));
        if (leap.u < .18) drawSplash(croc.from - camera(), waterline);
        if (leap.u > .82) drawSplash(croc.to - camera(), waterline);
        continue;
      }
      const rise = crocRise.get(croc) ?? 0;
      if (rise < .05) {
        // It surfaces in front of 피헨 and swims on ahead of her along the water until it gets to
        // its place, then waits there with its eyes out.
        if (ahead > 230 && ahead < 640) {
          const sx = cx - (ahead - 230);
          ctx.save();
          ctx.translate(sx * 2, 0);
          ctx.scale(-1, 1);
          drawSwimmingCroc(sx, .95, clamp((640 - ahead) / 80, 0, 1));
          ctx.restore();
        } else if (cx > -80 && cx < width + 80) drawEyes(cx);
        continue;
      }
      if (cx < -80 || cx > width + 80) continue;
      // Up out of the water to above the plank, leaning toward 피헨 while she comes.
      const highest = screenY(croc.high + 34);
      const lean = -clamp(ahead / 300, -.35, .35);
      drawRisingCroc(cx, waterline + 24 + (highest - waterline - 24) * rise, lean);
    }
  }

  // The cave: a hill of rock with a dark way through. Its inside goes behind everything, its walls
  // and roof in front, so 피헨 goes in behind the rock and comes out the other side.
  function drawCaveInside() {
    for (const cave of level.caves) {
      const left = cave.start - camera();
      const right = cave.end - camera();
      if (right < -80 || left > width + 80) continue;
      ctx.fillStyle = caveInside;
      ctx.fillRect(left, caveTop, right - left, height - caveTop);
      // Glowing crystals on the back wall.
      for (let gx = left + 50; gx < right - 30; gx += 90) {
        const gy = caveTop + 30 + ((gx - left) * 37 % 60);
        ctx.globalAlpha = .35;
        ellipse(gx, gy, 9, 9, '#9fe8ff');
        ctx.globalAlpha = 1;
        ellipse(gx, gy, 3, 3, '#e8fbff');
      }
    }
  }

  function drawCaveRock() {
    for (const cave of level.caves) {
      const left = cave.start - camera();
      const right = cave.end - camera();
      if (right < -80 || left > width + 80) continue;
      const hillTop = Math.max(0, caveTop - 90);
      ctx.fillStyle = '#7d6f8f';
      ctx.beginPath();
      // The outside of the hill, then the arch of the way in and the way out.
      ctx.moveTo(left - 60, waterline + 2);
      ctx.quadraticCurveTo(left - 60, hillTop, left + 40, hillTop);
      ctx.lineTo(right - 40, hillTop);
      ctx.quadraticCurveTo(right + 60, hillTop, right + 60, waterline + 2);
      ctx.lineTo(right, waterline + 2);
      ctx.quadraticCurveTo(right, caveTop, right - 50, caveTop);
      ctx.lineTo(left + 50, caveTop);
      ctx.quadraticCurveTo(left, caveTop, left, waterline + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#93859f';
      for (let rx = left - 20; rx < right + 30; rx += 70) ellipse(rx, hillTop + 22 + (rx * 13 % 30), 16, 8, '#93859f');
      // Pointed rocks hanging from the roof.
      ctx.fillStyle = '#6a5d7a';
      for (let sx = left + 70; sx < right - 50; sx += 55) {
        ctx.beginPath();
        ctx.moveTo(sx - 9, caveTop);
        ctx.lineTo(sx, caveTop + 16 + (sx * 7 % 10));
        ctx.lineTo(sx + 9, caveTop);
        ctx.fill();
      }
      // It is darker inside.
      ctx.fillStyle = 'rgba(30, 20, 50, .32)';
      ctx.fillRect(left, caveTop, right - left, height - caveTop);
    }
  }

  // What 피헨 has to say (a tip, a splash, the end) in a small bubble just above her head, so it
  // stays out of the way of the sea ahead. The words are 14 CSS pixels on every screen.
  function wrapWords(text, room) {
    const lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > room) { lines.push(line); line = word; }
      else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }
  function drawSpeech() {
    const text = status.textContent;
    if (!text) return;
    const size = 14 * unitsPerPixel;
    ctx.font = `700 ${size}px 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapWords(text, 210 * unitsPerPixel);
    const lineHeight = size * 1.3;
    const boxW = Math.max(...lines.map(line => ctx.measureText(line).width)) + size * 1.4;
    const boxH = lines.length * lineHeight + size * .7;
    const head = (mode === 'fell' || mode === 'caught' ? waterline : screenY(feet)) - 76;
    // Above her head and a little ahead of her, kept on the screen.
    const cx = clamp(playerScreenX + boxW * .25, boxW / 2 + 6, width - boxW / 2 - 6);
    const bottom = Math.max(head - 10, boxH + 6);
    const top = bottom - boxH;
    ctx.fillStyle = 'rgba(255, 255, 255, .93)';
    roundRect(cx - boxW / 2, top, boxW, boxH, Math.min(12 * unitsPerPixel, boxH / 2));
    ctx.fill();
    // The tail points down at her.
    const tailX = clamp(playerScreenX + 6, cx - boxW / 2 + 12, cx + boxW / 2 - 12);
    ctx.beginPath();
    ctx.moveTo(tailX - 7 * unitsPerPixel, bottom - 1);
    ctx.lineTo(playerScreenX + 2, Math.min(bottom + 9 * unitsPerPixel, head + 4));
    ctx.lineTo(tailX + 7 * unitsPerPixel, bottom - 1);
    ctx.fill();
    ctx.fillStyle = '#24516d';
    lines.forEach((line, index) => ctx.fillText(line, cx, top + size * .35 + lineHeight * (index + .5)));
  }

  function drawPlayer() {
    const up = !grounded || mode === 'finished';
    const pose = {
      up,
      kick: reducedMotion || !playing() || up ? 0 : Math.sin(elapsed * 16) * 6,
      tilt: 0,
      eyesShut: mode === 'fell' || mode === 'caught',
      oh: !grounded && feet < -4
    };
    const y = screenY(feet) - 36;
    drawPihen(playerScreenX, y, pose);
    // While she has a flower to save her, she wears one by her pigtail.
    if (flowers > 0) {
      for (let index = 0; index < 5; index++) {
        const angle = index * Math.PI * 2 / 5;
        ellipse(playerScreenX + 13 + Math.cos(angle) * 4, y - 29 + Math.sin(angle) * 4, 3.4, 3.4, '#ff8fc0');
      }
      ellipse(playerScreenX + 13, y - 29, 2.4, 2.4, '#fff3a6');
    }
    if (mode === 'fell' || mode === 'caught') drawSplash(playerScreenX, waterline);
    if (mode === 'caught') drawRisingCroc(playerScreenX + 30, screenY(10));
  }

  function draw() {
    if (!height) return;
    drawSkyAndSea();
    drawCaveInside();
    drawPlanks();
    drawFlowers(false);
    drawBalloons();
    drawSwimmers();
    drawCrocs();
    drawPlayer();
    drawCaveRock();
    drawFlowers(true);
    drawSurface();
    drawPops();
    drawSpeech();
    // For tests and tools that play the game: whether a jump now would get her over, and where she is.
    canvas.dataset.jumpNow = playing() && hintNow() ? '1' : '';
    canvas.dataset.place = String(x);
  }

  function fitSea() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(bounds.width * pixelRatio);
    canvas.height = Math.round(bounds.height * pixelRatio);
    // Match the visible shape while keeping distances in the same units. The sea is a band at the
    // bottom; above it there is always room for a whole jump from a higher plank.
    width = bounds.width / bounds.height < 1.6 ? 560 : 720;
    height = width * bounds.height / bounds.width;
    baseWater = Math.round(height - Math.max(56, height * .17));
    baseLow = baseWater - 20;
    baseCave = Math.max(24, baseLow - 185);
    viewLift = mode === 'ready' ? 0 : viewTarget();
    placeView();
    // A tap counts on a balloon or flower within about a fingertip of it.
    hitRadius = Math.max(40, 28 * width / bounds.width);
    unitsPerPixel = width / bounds.width;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    sky = ctx.createLinearGradient(0, 0, 0, waterline);
    sky.addColorStop(0, '#8fd8ff');
    sky.addColorStop(1, '#e8f9ff');
    sunset = ctx.createLinearGradient(0, 0, 0, waterline);
    sunset.addColorStop(0, '#ffb98f');
    sunset.addColorStop(1, '#fff0d6');
    sea = ctx.createLinearGradient(0, waterline, 0, height);
    sea.addColorStop(0, '#5fcfe4');
    sea.addColorStop(1, '#1f7fae');
    crocSea = ctx.createLinearGradient(0, waterline, 0, height);
    crocSea.addColorStop(0, '#5fb9a8');
    crocSea.addColorStop(1, '#22616a');
    caveInside = ctx.createLinearGradient(0, caveTop, 0, height);
    caveInside.addColorStop(0, '#3b3350');
    caveInside.addColorStop(1, '#1f1a2e');
    draw();
  }

  // ---------- Idea notebook ----------

  const ideaForm = $('idea-form');
  const ideaNote = $('idea-note');
  const ideaStatus = $('idea-status');
  const ideaKey = 'modu-kids:pihen-sea-idea';
  try { ideaNote.value = localStorage.getItem(ideaKey) || ''; } catch { /* The game can still be played. */ }
  ideaNote.addEventListener('input', () => { ideaStatus.textContent = ''; });
  ideaForm.addEventListener('submit', event => {
    event.preventDefault();
    try {
      localStorage.setItem(ideaKey, ideaNote.value);
      ideaStatus.textContent = T('저장했어! 다음에 여기서 다시 볼 수 있어.', 'Saved! You can see it here next time.');
    } catch {
      ideaStatus.textContent = T('생각을 저장할 수 없었어.', "Couldn't save your idea.");
    }
  });

  if (!ctx) {
    action.disabled = true;
    showStatus(T('이 브라우저에서는 바다 화면을 열 수 없어.', "This browser can't open the sea screen."));
    return;
  }
  syncStage(false);
  fitSea();

  // ---------- Input ----------

  const gamePoint = event => {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) / bounds.width * width,
      y: (event.clientY - bounds.top) / bounds.height * height
    };
  };

  window.addEventListener('resize', fitSea);
  action.addEventListener('click', start);
  jump.addEventListener('click', leap);
  // A tap on a balloon or a flower collects it; anywhere else on the sea it jumps. While the jump
  // bubble shows, a jump is needed now, so a tap that lands on a balloon jumps too.
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !playing()) return;
    const jumpNow = hintNow();
    if (!tapAt(gamePoint(event)) || jumpNow) leap();
  });
  pause.addEventListener('click', () => setMode('paused'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing()) setMode('paused', [jump, pause].includes(document.activeElement));
    if (document.hidden) sound.sleep();
  });
  window.addEventListener('pointerdown', () => sound.unlock(), { once: true, capture: true });
  // iOS Safari sometimes lets sound start only on a click or the end of a touch.
  for (const type of ['touchend', 'click']) document.addEventListener(type, () => sound.wake(), { passive: true });
  window.addEventListener('modu:settings', () => {
    reducedMotion = window.ModuData.reducedMotion();
    if (window.ModuData.allowed?.('music') === false) sound.stopMusic();
    draw();
  });
  window.addEventListener('keydown', event => {
    if (!playing() || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') { setMode('paused'); return; }
    if (event.target.closest?.('input, textarea, [contenteditable]')) return;
    if (event.target !== jump && event.target.closest?.('button, a')) return;
    if (event.code === 'Space' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!event.repeat) leap();
    }
  });
})();
