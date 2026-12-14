(() => {
  'use strict';

  const canvas = document.getElementById('sea');
  const ctx = canvas.getContext('2d');
  const action = document.getElementById('action');
  const jump = document.getElementById('jump');
  const dive = document.getElementById('dive');
  const left = document.getElementById('left');
  const right = document.getElementById('right');
  const pause = document.getElementById('pause');
  const status = document.getElementById('game-status');
  const count = document.getElementById('shark-count');
  const countLabel = document.getElementById('count-label');
  const seaHints = document.querySelectorAll('.sea-hint');
  const landHints = document.querySelectorAll('.land-hint');

  const width = 720;
  const playerX = 116;
  const speed = 205;
  const jumpSpeed = 435;
  const gravity = 650;
  const warningDistance = 205;
  // Seconds when each shark reaches the runner, followed by time to reach the island.
  // A swimming shark comes along the surface: jump over it. A leaping shark jumps out of the water
  // right over the runner: dive under it. The first three only swim, so the jump comes first.
  const sharkTimes = [2.9, 5.1, 7.3, 9.5, 11.7, 13.9, 16, 18.1, 20.2, 22.3];
  const sharkKinds = ['swim', 'swim', 'swim', 'leap', 'swim', 'leap', 'leap', 'swim', 'leap', 'swim'];
  // A leaping shark is out of the water this far either side of the runner, highest over it.
  const leapReach = 120;
  const leapPeak = 80;
  // A dive goes under for a moment and comes back up by itself. It stays down long enough that
  // diving 0.25-0.8 s before a leaping shark passes gets under it, about as forgiving as a jump.
  const diveTime = 1.1;
  const diveDepth = 92;
  // The runner steps onto the island's shore and keeps running until the banana tree is overhead.
  const shoreAt = sharkTimes.at(-1) + 2.6;
  const stopAt = shoreAt + 3;
  // One banana tree stands in the middle once the ground stops moving. It has three floors of
  // branches, shorter towards the top; the runner stays under the lowest, widest one.
  const treeX = 360;
  const floorReach = [250, 190, 130];
  // Monkeys sit on the branches, none above another: [floor, across from the trunk].
  const monkeys = [
    [0, -170], [0, -90], [0, 70], [0, 150],
    [1, -130], [1, -50], [1, 110],
    [2, -90], [2, -10], [2, 70]
  ];
  // Bananas fall in rounds, and the rounds get harder in three steps: [how many, of them bunches].
  // First single bananas with time to spare, then a big bunch joins in, then three at once with
  // less rest. The first round is always one banana; the order within each step, which floor each
  // falls from and where they fall change every time. A round starts only after the last one has
  // landed, and counts once all of it has.
  const roundSteps = [
    { rounds: [[1, 0], [1, 0], [2, 0]], rest: .6 },
    { rounds: [[2, 1], [2, 0], [3, 0], [2, 1]], rest: .35 },
    { rounds: [[3, 1], [3, 1], [3, 0]], rest: .1 }
  ];
  const roundCount = roundSteps.reduce((sum, step) => sum + step.rounds.length, 0);
  // How far from its middle a banana or a bunch hits the runner. Things that fall together leave
  // at least this much room between them, so there is always somewhere to stand.
  const reachOf = item => (item.bunch ? 40 : 26);
  const room = 68;
  // A monkey shakes a little longer before a heavy bunch comes down.
  const shakeTime = .8;
  const bunchShakeTime = 1.05;
  const longestFall = .85;

  const walkSpeed = 230;
  // On land the runner moves only under the monkeys, so every banana falls near one of them.
  const minX = treeX - 190;
  const maxX = treeX + 190;
  const T = (ko, en) => (window.ModuData?.lang?.() === 'en' ? en : ko);
  const messages = {
    ready: [T('출발!', 'Go!'), ''],
    playing: ['', ''],
    paused: [T('계속 건너기', 'Keep crossing'), T('잠깐 쉬는 중', 'Taking a break')],
    splash: [T('다시 해 보기', 'Try again'), T('첨벙!', 'Splash!')],
    bonk: [T('다시 해 보기', 'Try again'), T('콩!', 'Bonk!')],
    finished: [T('한 번 더', 'Play again'), T('다 피했다!', 'You dodged them all!')]
  };

  let mode = 'ready';
  let elapsed = 0;
  let elevation = 0;
  let velocity = 0;
  let diveStart = null;
  let passed = 0;
  let roundsPassed = 0;
  let runnerX = playerX;
  let walked = 0;
  let hitBanana = null;
  let shownLand = null;
  let pointerTarget = null;
  const holds = new Map();
  let bananas = [];
  let finishAt = Infinity;
  let frame = 0;
  let previousTime = null;
  let reducedMotion = window.ModuData.reducedMotion();
  let height, waterline, horizon, sky, sea;

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const onLand = () => elapsed >= shoreAt;
  // How far the ground has moved: it moves with the runner until the banana tree is overhead.
  const travelled = () => Math.min(elapsed, stopAt);
  // How far under the water the surfer is: down quickly, a moment below, then back up.
  function depth() {
    if (diveStart === null) return 0;
    const time = elapsed - diveStart;
    if (time < .15) return diveDepth * time / .15;
    if (time < .85) return diveDepth;
    return diveDepth * Math.max(0, 1 - (time - .85) / (diveTime - .85));
  }
  // Height of a floor's branch, which droops a little towards its end. The top floor stays on screen.
  function branchY(floor, dx = 0) {
    const low = waterline - 128;
    const top = Math.max(48, waterline - 230);
    return low + (top - low) * floor / 2 + 10 * (dx / floorReach[floor]) ** 2;
  }
  const hangY = banana => branchY(banana.floor, banana.x - treeX) + 22;

  function showStatus(message) {
    if (status.textContent !== message) status.textContent = message;
  }

  function showCount() {
    count.textContent = onLand()
      ? `${roundsPassed} / ${roundCount}`
      : `${passed} / ${sharkTimes.length}`;
  }

  // Sea: jump over or dive under the sharks. Land: move left and right away from the bananas.
  function syncPhase(moveFocus) {
    const land = onLand();
    const playing = mode === 'playing';
    const jumpHadFocus = document.activeElement === jump || document.activeElement === dive;
    shownLand = land;
    jump.hidden = dive.hidden = !playing || land;
    left.hidden = right.hidden = !playing || !land;
    // After the last banana, ‘Play again’ starts at sea, so the sea hints come back.
    const landHint = land && mode !== 'finished';
    for (const hint of seaHints) hint.hidden = landHint;
    for (const hint of landHints) hint.hidden = !landHint;
    canvas.classList.toggle('on-land', playing && land);
    countLabel.textContent = land ? T('피한 바나나', 'Bananas dodged') : T('피한 상어', 'Sharks dodged');
    showCount();
    if (playing && land) showStatus(T('바나나를 피해!', 'Dodge the bananas!'));
    if (moveFocus || (jumpHadFocus && land)) {
      (playing ? (land ? right : jump) : action).focus({ preventScroll: true });
    }
  }

  function setMode(next, moveFocus = true) {
    cancelAnimationFrame(frame);
    previousTime = null;
    mode = next;
    holds.clear();
    pointerTarget = null;
    const playing = mode === 'playing';
    action.hidden = playing;
    pause.hidden = !playing;
    action.textContent = messages[mode][0];
    showStatus(messages[mode][1]);
    syncPhase(moveFocus);
    draw();
    if (playing) frame = requestAnimationFrame(tick);
  }

  function start() {
    if (mode !== 'paused') {
      // A banana sends the runner back under the trees, not across the sea again.
      const underTrees = mode === 'bonk';
      elapsed = underTrees ? stopAt : 0;
      passed = underTrees ? sharkTimes.length : 0;
      elevation = velocity = roundsPassed = walked = 0;
      diveStart = null;
      runnerX = underTrees ? minX : playerX;
      hitBanana = null;
      bananas = makeBananas();
    }
    setMode('playing');
  }

  // One move at a time: no jumping while under the water, no diving in the air.
  const onSurface = () => mode === 'playing' && !onLand() && elevation === 0 && velocity === 0 && diveStart === null;

  function leap() {
    if (onSurface()) velocity = jumpSpeed;
  }

  function sink() {
    if (onSurface()) diveStart = elapsed;
  }

  function step(direction) {
    if (mode !== 'playing' || !onLand()) return;
    runnerX = clamp(runnerX + direction * 40, Math.min(minX, runnerX), maxX);
    draw();
  }

  function moveDirection() {
    if (pointerTarget !== null) {
      const gap = pointerTarget - runnerX;
      return Math.abs(gap) < 4 ? 0 : Math.sign(gap);
    }
    let direction = 0;
    for (const held of holds.values()) direction += held;
    return Math.sign(direction);
  }

  function sharkOffset(time) {
    return (time - elapsed) * speed;
  }

  function sharkHeight(offset) {
    return 67 * Math.max(0, Math.min(1, (155 - offset) / 78, (offset + 88) / 54));
  }

  function leapHeight(offset) {
    return leapPeak * (1 - (offset / leapReach) ** 2);
  }

  function shuffle(items) {
    for (let index = items.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [items[index], items[other]] = [items[other], items[index]];
    }
    return items;
  }

  function makeBananas() {
    const plan = roundSteps.flatMap((step, index) => {
      const rounds = index ? shuffle(step.rounds.slice()) : [step.rounds[0], ...shuffle(step.rounds.slice(1))];
      return rounds.map(([size, bunches]) => ({ size, bunches, rest: step.rest }));
    });
    let drop = stopAt + 1.4;
    let last = drop;
    const made = plan.flatMap(({ size, bunches, rest }, round) => {
      const shake = bunches ? bunchShakeTime : shakeTime;
      if (round) drop = last + longestFall + shake + rest + Math.random() * .4;
      // Which of the round are bunches changes every time, the one aimed at the runner included.
      const kinds = shuffle(Array.from({ length: size }, (_, index) => index < bunches));
      // Bananas of one round let go a little apart; the one aimed at the runner goes first.
      return kinds.map((bunch, index) => {
        const at = drop + (index ? Math.random() * .3 : 0);
        last = Math.max(last, at);
        return { drop: at, shake, fall: longestFall, round, bunch, lead: index === 0, x: 0, floor: 0, monkey: 0, aimed: false, down: false };
      });
    });
    finishAt = last + longestFall + 1.2;
    return made;
  }

  // One banana of every round falls where the runner stands; the others fall at random places.
  // Each comes from a floor whose branch reaches over that place, and from its nearest monkey.
  function aimRound(round) {
    const taken = [];
    for (const banana of bananas.filter(item => item.round === round)) {
      let x = clamp(runnerX, minX, maxX);
      if (!banana.lead) {
        // Any place far enough from the others, picked at random; failing that, the farthest one.
        const spare = place => Math.min(...taken.map(other => Math.abs(other.x - place) - reachOf(other) - reachOf(banana) - room));
        const places = [];
        for (let place = minX; place <= maxX; place += 4) places.push(place);
        const free = places.filter(place => spare(place) >= 0);
        x = free.length ? free[Math.floor(Math.random() * free.length)]
          : places.reduce((best, place) => (spare(place) > spare(best) ? place : best));
      }
      taken.push({ x, bunch: banana.bunch });
      const dx = x - treeX;
      // A bunch hangs too low from the lowest floor, down to the runner's head, so it comes from
      // the floors above; the middle one reaches over the whole walking range.
      const floors = [...floorReach.keys()].filter(floor => floorReach[floor] >= Math.abs(dx) && !(banana.bunch && floor === 0));
      banana.x = x;
      banana.floor = floors[Math.floor(Math.random() * floors.length)];
      banana.monkey = monkeys.reduce((best, [floor, monkeyX], index) => (
        floor === banana.floor && (best < 0 || Math.abs(monkeyX - dx) < Math.abs(monkeys[best][1] - dx)) ? index : best
      ), -1);
      // A banana from higher up takes longer to fall.
      banana.fall = clamp(.3 * Math.sqrt((groundY(banana) - holdY(banana)) / 40), .45, longestFall);
      banana.aimed = true;
    }
  }

  function bananaFall(banana) {
    return clamp((elapsed - banana.drop) / banana.fall, 0, 1);
  }

  // Where a banana hangs and where it lands; a bunch hangs lower and sits on the ground taller.
  const holdY = banana => hangY(banana) + (banana.bunch ? 20 : 0);
  const groundY = banana => waterline - (banana.bunch ? 32 : 6);

  function bananaY(banana) {
    const top = holdY(banana);
    const ground = groundY(banana);
    return top + (ground - top) * bananaFall(banana) ** 2;
  }

  function tick(now) {
    const dt = previousTime === null ? 0 : Math.min((now - previousTime) / 1000, 0.04);
    previousTime = now;
    elapsed += dt;
    if (elevation > 0 || velocity > 0) {
      elevation += velocity * dt - gravity * dt * dt / 2;
      velocity -= gravity * dt;
      if (elevation <= 0 && velocity < 0) elevation = velocity = 0;
    }

    const direction = onLand() ? moveDirection() : 0;
    if (direction) {
      let next = runnerX + direction * walkSpeed * dt;
      if (pointerTarget !== null) next = direction > 0 ? Math.min(next, pointerTarget) : Math.max(next, pointerTarget);
      runnerX = clamp(next, Math.min(minX, runnerX), maxX);
    }
    // Coming ashore, the runner runs on until it stands under the monkeys.
    if (onLand() && runnerX < minX) runnerX = Math.min(minX, runnerX + walkSpeed * .25 * dt);
    if (elevation === 0 && (elapsed < stopAt || direction)) walked += dt;

    if (diveStart !== null && elapsed - diveStart >= diveTime) diveStart = null;

    // A swimming shark hits a surfer who is not above it, under the water included.
    // A leaping shark hits anyone who is not deep under the water.
    const offset = sharkOffset(sharkTimes[passed] ?? Infinity);
    const leaping = sharkKinds[passed] === 'leap';
    const reach = leaping ? 34 : 29;
    const hit = leaping ? depth() < 40 : elevation < sharkHeight(offset) - 16 || depth() > 20;
    if (Math.abs(offset) < reach && hit) {
      setMode('splash');
      return;
    }
    if (offset <= -reach) {
      passed++;
      showCount();
    }

    for (const banana of bananas) {
      if (!banana.aimed && elapsed >= banana.drop - banana.shake) aimRound(banana.round);
      if (!banana.aimed || banana.down || elapsed < banana.drop) continue;
      if (elapsed >= banana.drop + banana.fall) {
        banana.down = true;
        if (bananas.every(item => item.round !== banana.round || item.down)) {
          roundsPassed++;
          showCount();
        }
        continue;
      }
      const y = bananaY(banana);
      const head = waterline - elevation - 74;
      const below = banana.bunch ? 30 : 8;
      const above = banana.bunch ? 18 : 8;
      if (Math.abs(banana.x - runnerX) < reachOf(banana) && y + below > head && y - above < waterline - elevation) {
        hitBanana = banana;
        setMode('bonk');
        return;
      }
    }

    if (onLand() !== shownLand) syncPhase(false);
    if (elapsed >= finishAt) {
      setMode('finished');
      return;
    }

    draw();
    frame = requestAnimationFrame(tick);
  }

  function ellipse(x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function fill(shape, color) {
    ctx.fillStyle = color;
    ctx.fill(shape);
  }

  const sharkBody = new Path2D('M-43 33 Q-42 8 -18 6 Q2 1 23 12 L41 3 L36 20 L46 32 L25 30 Q6 47 -25 44 Q-42 42 -43 33Z');
  const sharkFin = new Path2D('M-17 12 Q-6 -4 9 -7 Q5 1 14 15Z');
  const sharkBelly = new Path2D('M-41 33 Q-24 39 10 29 Q4 44 -23 45 Q-39 43 -41 33Z');
  const smile = new Path2D('M-39 29 Q-32 35 -23 30');
  const hair = new Path2D('M-18 -51 Q-22 -73 -1 -74 Q21 -76 22 -55 Q10 -57 5 -65 Q-4 -52 -18 -51Z');
  const shirt = new Path2D('M-8 -38 Q3 -42 13 -35 L11 -19 L-9 -19Z');
  const palm = new Path2D('M0 -38 Q-22 -61 -42 -41 Q-25 -46 -9 -31 Q-33 -44 -38 -21 Q-21 -31 -4 -25 Q-9 -49 10 -61 Q8 -50 5 -33 Q25 -53 39 -30 Q25 -38 10 -25 Q35 -33 37 -10 Q25 -23 4 -21Z');
  const bananaLeaf = new Path2D('M0 0 Q56 -20 112 4 Q56 14 0 0Z');
  const leafAngles = [-172, -140, -108, -74, -40, -8, 172].map(degrees => degrees * Math.PI / 180);
  const banana = new Path2D('M-15 -3 Q0 13 15 -4 L13 -8 Q0 3 -13 -7Z');

  function drawShark(x, rise) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, waterline + 7);
    ctx.clip();
    ctx.translate(x, waterline - rise + 6);
    fill(sharkFin, '#37688c');
    fill(sharkBody, '#5388ac');
    fill(sharkBelly, '#dfedf2');
    ellipse(-26, 21, 4, 4, '#143449');
    ctx.strokeStyle = '#244f66';
    ctx.lineWidth = 2;
    ctx.stroke(smile);
    ctx.restore();
    ellipse(x, waterline + 4, 38, 3, '#c5f5f3');
  }

  // A leaping shark follows its arc, nose first.
  function drawLeapingShark(x, offset) {
    const tilt = Math.atan(2 * leapPeak * offset / leapReach ** 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, waterline + 7);
    ctx.clip();
    ctx.translate(x, waterline - leapHeight(offset));
    ctx.rotate(tilt);
    ctx.translate(0, -25);
    fill(sharkFin, '#37688c');
    fill(sharkBody, '#5388ac');
    fill(sharkBelly, '#dfedf2');
    ellipse(-26, 21, 4, 4, '#143449');
    ctx.strokeStyle = '#244f66';
    ctx.lineWidth = 2;
    ctx.stroke(smile);
    ctx.restore();
  }

  // Before a shark leaps, rings spread on the water over its dark shape.
  function drawRipples(x) {
    ellipse(x, waterline + 5, 46, 8, 'rgba(18, 58, 88, .45)');
    ellipse(x - 6, waterline + 4, 26, 4, 'rgba(18, 58, 88, .35)');
    ctx.strokeStyle = '#f7fff8';
    ctx.lineWidth = 3.5;
    const spread = reducedMotion ? .5 : (elapsed * 1.6) % 1;
    for (const ring of [spread, (spread + .5) % 1]) {
      ctx.globalAlpha = .4 + .6 * (1 - ring);
      ctx.beginPath();
      ctx.ellipse(x, waterline + 2, 18 + ring * 44, 4 + ring * 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawBoard(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-.04);
    ellipse(0, 0, 41, 5.5, '#ff9e4a');
    ellipse(-2, -.5, 33, 1.6, '#fff3db');
    ctx.restore();
  }

  function drawDroplets(x) {
    ellipse(x, waterline + 3, 28, 4, '#d8fcf1');
    ellipse(x - 14, waterline - 10, 4, 7, '#f7fff8');
    ellipse(x + 2, waterline - 21, 4, 8, '#f7fff8');
    ellipse(x + 16, waterline - 9, 3, 6, '#f7fff8');
  }

  function drawIsland(x) {
    ellipse(x, waterline + 15, 92, 12, '#287f99');
    ellipse(x, waterline + 4, 88, 16, '#f5c677');
    ellipse(x + 1, waterline - 4, 71, 11, '#ffe2a1');
    ctx.save();
    ctx.translate(x + 16, waterline - 10);
    ctx.strokeStyle = '#99643d';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-8, -20, 0, -36);
    ctx.stroke();
    fill(palm, '#33886d');
    ctx.restore();
  }

  // The island's shore: sand meets the sea at shoreX, grass begins a little further on.
  function drawLand(shoreX) {
    if (shoreX - 52 > width) return;
    ctx.beginPath();
    ctx.moveTo(shoreX - 52, height);
    ctx.quadraticCurveTo(shoreX - 30, horizon + 6, shoreX + 18, horizon);
    ctx.lineTo(width, horizon);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = '#ffe2a1';
    ctx.fill();
    // The surfboard stays on the beach.
    if (onLand()) drawBoard(shoreX + 2, waterline + 2);
    ctx.beginPath();
    ctx.moveTo(shoreX - 52, height);
    ctx.quadraticCurveTo(shoreX - 30, horizon + 6, shoreX + 18, horizon);
    ctx.strokeStyle = '#f7fff8';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(shoreX + 40, height);
    ctx.quadraticCurveTo(shoreX + 58, horizon + 6, shoreX + 100, horizon);
    ctx.lineTo(width, horizon);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = '#a9d985';
    ctx.fill();
    ctx.fillStyle = '#c4ea9f';
    ctx.fillRect(Math.max(0, shoreX + 100), horizon, width, 5);
    ctx.strokeStyle = '#86c46a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let x = shoreX + 170, row = 0; x < width + 20; x += 140, row++) {
      if (x < -20) continue;
      const y = row % 2 ? horizon + 22 : waterline + 26;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 8);
      ctx.lineTo(x - 3, y);
      ctx.lineTo(x, y - 10);
      ctx.lineTo(x + 3, y);
      ctx.lineTo(x + 7, y - 8);
      ctx.stroke();
    }
  }

  function drawBanana(x, y, turn) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    fill(banana, '#ffd84a');
    ctx.strokeStyle = '#c99a1c';
    ctx.lineWidth = 1.5;
    ctx.stroke(banana);
    ellipse(14, -6, 1.8, 1.8, '#6d4c2a');
    ctx.restore();
  }

  // A big bunch: two rows of bananas hanging from one stem, about twice as wide as a banana.
  // Its middle is at (x, y); the stem reaches 45 up and the bananas 33 down.
  function drawBunch(x, y, turn) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.scale(1.5, 1.5);
    ctx.strokeStyle = '#7a5a2c';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(0, -8);
    ctx.stroke();
    for (const k of [-2, -1, 0, 1, 2]) drawBanana(k * 8, 0, Math.PI / 2 + k * .25);
    for (const k of [-1, 0, 1]) drawBanana(k * 9, 7, Math.PI / 2 + k * .3);
    ctx.restore();
  }

  const drawFallen = (item, x, y, turn) => (item.bunch ? drawBunch : drawBanana)(x, y, turn);

  function drawMonkey(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7a4c2e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-7, 14);
    ctx.quadraticCurveTo(-24, 20, -18, 34);
    ctx.quadraticCurveTo(-14, 40, -10, 34);
    ctx.stroke();
    ellipse(0, 9, 11, 13, '#8a5a3a');
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(6, 3);
    ctx.lineTo(21, -2);
    ctx.stroke();
    ellipse(-11, -11, 5, 5, '#8a5a3a');
    ellipse(11, -11, 5, 5, '#8a5a3a');
    ellipse(-11, -11, 2.5, 2.5, '#f0c99c');
    ellipse(11, -11, 2.5, 2.5, '#f0c99c');
    ellipse(0, -9, 11, 10, '#8a5a3a');
    ellipse(1, -6, 7.5, 6, '#f3d2a8');
    ellipse(-2, -10, 1.4, 1.8, '#252631');
    ellipse(4, -10, 1.4, 1.8, '#252631');
    ctx.strokeStyle = '#7a4c2e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-1, -4);
    ctx.quadraticCurveTo(1, -2, 4, -4);
    ctx.stroke();
    ctx.restore();
  }

  function drawTuft(x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    leafAngles.forEach((angle, index) => {
      ctx.save();
      ctx.rotate(angle);
      if (Math.cos(angle) < 0) ctx.scale(1, -1);
      fill(bananaLeaf, index % 2 ? '#3f9a5c' : '#58b46c');
      ctx.restore();
    });
    ctx.restore();
  }

  // shakes: how far each monkey moves right now; the whole tree sways while any of them shakes it.
  function drawTree(x, shakes) {
    const sway = shakes.find(Boolean) ?? 0;
    const top = branchY(2);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#a0703f';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(x, waterline + 4);
    ctx.quadraticCurveTo(x - 10, (waterline + top) / 2, x + sway * .5, top - 6);
    ctx.stroke();
    floorReach.forEach((reach, floor) => {
      ctx.lineWidth = 11 - floor * 2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + sway * .5, branchY(floor));
        ctx.quadraticCurveTo(x + side * reach * .5 + sway, branchY(floor) - 8, x + side * reach + sway, branchY(floor, reach));
        ctx.stroke();
      }
    });
    // Leaves from the top floor down, so lower leaves sit in front.
    drawTuft(x + sway * .5, top - 8, 1);
    for (let floor = 2; floor >= 0; floor--) {
      for (const side of [-1, 1]) {
        const reach = floorReach[floor];
        drawTuft(x + side * reach + sway, branchY(floor, reach) - 2, .72);
      }
    }
    for (const [index, [floor, dx]] of monkeys.entries()) {
      const y = branchY(floor, dx);
      ellipse(x + dx + 17 + sway, y + 8, 4, 8, '#ffd84a');
      ellipse(x + dx + 24 + sway, y + 10, 4, 8, '#f5c93a');
      drawMonkey(x + dx + sway + shakes[index], y - 16);
    }
  }

  function drawRunner() {
    const landing = mode === 'finished';
    const splash = mode === 'splash';
    const land = onLand();
    // On the sea the runner rides a surfboard, bobbing on the waves; on land it runs.
    const surfing = !land;
    const under = depth();
    const bob = surfing && !reducedMotion && mode === 'playing' && elevation === 0 && !under ? Math.sin(elapsed * 5) * 2 : 0;
    const stride = !surfing && !reducedMotion && mode === 'playing' && elevation === 0 &&
      (elapsed < stopAt || moveDirection()) ? Math.sin(walked * 24) * 7 : 0;
    const armsUp = elevation > 0 || landing;
    if (!landing && !under) ellipse(runnerX, waterline + 5, surfing ? 36 : 20, 4, land ? 'rgba(46, 84, 40, .22)' : '#b8f1ef');
    if (surfing && mode === 'playing' && elevation === 0 && !under && !reducedMotion) {
      // Spray behind the board.
      const puff = (elapsed * 6) % 1;
      ellipse(runnerX - 44 - puff * 14, waterline - 3 - puff * 6, 4 - puff * 2, 3 - puff * 1.5, '#f7fff8');
      ellipse(runnerX - 50 - puff * 10, waterline + 1, 6, 2.5, '#e6fffb');
    }

    const figure = () => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#19475c';
      ctx.beginPath();
      if (surfing) {
        // Knees bent, feet wide apart on the board.
        ctx.moveTo(-5, -21);
        ctx.lineTo(-12, -12);
        ctx.lineTo(-13, -4);
        ctx.moveTo(4, -21);
        ctx.lineTo(12, -12);
        ctx.lineTo(13, -4);
      } else {
        ctx.moveTo(-5, -21);
        ctx.lineTo(-9 + stride, -9);
        ctx.lineTo(-9 + stride, -3);
        ctx.moveTo(4, -21);
        ctx.lineTo(10 - stride, -11);
        ctx.lineTo(9 - stride, elevation > 0 ? -9 : -3);
      }
      ctx.stroke();
      if (surfing) {
        drawBoard(1, 2);
        ellipse(-14, -3, 7, 4, '#ffe47d');
        ellipse(16, -3, 7, 4, '#ffe47d');
      } else {
        ellipse(-6 + stride, -3, 7, 4, '#ffe47d');
        ellipse(12 - stride, elevation > 0 ? -9 : -3, 7, 4, '#ffe47d');
      }
      ctx.strokeStyle = '#a45e39';
      ctx.beginPath();
      ctx.moveTo(-5, -32);
      ctx.lineTo(surfing && !armsUp ? -24 : -17, armsUp ? -43 : surfing ? -30 : -25);
      ctx.moveTo(9, -32);
      ctx.lineTo(surfing && !armsUp ? 27 : 21, armsUp ? -46 : surfing ? -36 : -24);
      ctx.stroke();
      fill(shirt, '#f67959');
      ellipse(2, -54, 18, 18, '#bd794d');
      fill(hair, '#3b2d33');
      ellipse(9, -52, 2.1, 2.6, '#252631');
      ellipse(17, -51, 1.7, 2.3, '#252631');
      ellipse(13, -45, 3, 1.7, '#fff3db');
    };

    const y = waterline - elevation + under + bob + (splash ? 9 : 0);
    ctx.save();
    if (under) {
      // Above the water as usual; below it, seen faintly through the water.
      ctx.beginPath();
      ctx.rect(0, 0, width, waterline + 2);
      ctx.clip();
    }
    ctx.translate(runnerX, y);
    figure();
    ctx.restore();
    if (under) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, waterline + 2, width, height);
      ctx.clip();
      ctx.globalAlpha = .35;
      ctx.translate(runnerX, y);
      figure();
      ctx.restore();
      // Bubbles rise where the surfer went under.
      const rise = reducedMotion ? .5 : (elapsed * 2.2) % 1;
      for (const [dx, phase, size] of [[-8, 0, 4], [6, .35, 3], [-1, .7, 2.5]]) {
        const lift = (rise + phase) % 1;
        ctx.strokeStyle = '#f7fff8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(runnerX + dx, waterline - lift * 16, size, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (splash) drawDroplets(runnerX);
    if (mode === 'bonk' && hitBanana) drawFallen(hitBanana, runnerX + 3, waterline - (hitBanana.bunch ? 104 : 80), hitBanana.bunch ? 0 : -.3);
  }

  function drawBananas(front) {
    for (const item of bananas) {
      if (!item.aimed || item === hitBanana && mode === 'bonk') continue;
      if (item.down) {
        if (!front) drawFallen(item, item.x, item.bunch ? groundY(item) : waterline - 4, 0);
        continue;
      }
      const falling = elapsed >= item.drop;
      if (!front) {
        const growth = clamp((elapsed - (item.drop - item.shake)) / (item.shake + item.fall), 0, 1);
        const wide = item.bunch ? 2 : 1;
        ellipse(item.x, waterline + 3, (6 + 12 * growth) * wide, 2.5 + 1.5 * growth * wide, 'rgba(46, 84, 40, .28)');
      } else if (falling) {
        drawFallen(item, item.x, bananaY(item), item.bunch ? (reducedMotion ? 0 : Math.sin(bananaFall(item) * 6) * .25) : (reducedMotion ? 1.2 : 1.2 + bananaFall(item) * 2.4));
      } else {
        if (item.bunch) drawBunch(item.x, holdY(item), reducedMotion ? 0 : Math.sin(elapsed * 24) * .12);
        else drawBanana(item.x, hangY(item), 1.3 + (reducedMotion ? 0 : Math.sin(elapsed * 30) * .25));
      }
    }
  }

  function draw() {
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    ellipse(575, horizon * .3, 38, 38, '#ffe789');
    for (const [x, skyPosition, size] of [[153, .3, 1], [384, .5, .7], [652, .61, .58]]) {
      const y = horizon * skyPosition;
      ellipse(x, y, 44 * size, 12 * size, '#f5ffff');
      ellipse(x - 12 * size, y - 9 * size, 17 * size, 15 * size, '#f5ffff');
      ellipse(x + 11 * size, y - 5 * size, 16 * size, 13 * size, '#f5ffff');
    }
    ctx.fillStyle = sea;
    ctx.fillRect(0, horizon, width, height - horizon);
    ctx.fillStyle = '#b5f1ed';
    ctx.fillRect(0, horizon, width, 4);
    const drift = reducedMotion ? 0 : elapsed * 50;
    for (let row = 0, y = horizon + 17; y < height; row++, y += 38) {
      for (let x = -120; x <= width + 120; x += 120) {
        ellipse(x + (row * 25) % 120 - drift % 120, y, 12 + row * 5, 1.5 + row * .25, '#a8e8e5');
      }
    }

    if (mode === 'ready' || elapsed < 1.1) drawIsland(playerX - elapsed * speed);
    if (mode === 'ready') {
      drawIsland(622);
      drawShark(422, 45);
    } else {
      drawLand(playerX + (shoreAt - travelled()) * speed);
      const x = treeX + (stopAt - travelled()) * speed;
      if (x - floorReach[0] - 110 < width) {
        const wobble = reducedMotion || mode !== 'playing' ? 0 : Math.sin(elapsed * 42) * 3;
        const shaking = bananas.filter(item => item.aimed && !item.down && elapsed < item.drop);
        drawTree(x, monkeys.map((monkey, index) => (shaking.some(item => item.monkey === index) ? wobble : 0)));
      }
    }
    sharkTimes.forEach((time, index) => {
      const offset = sharkOffset(time);
      const x = playerX + offset;
      if (mode === 'ready') return;
      if (sharkKinds[index] === 'leap') {
        if (offset > leapReach + warningDistance || offset < -leapReach - 40) return;
        if (Math.abs(offset) < leapReach) drawLeapingShark(x, offset);
        else if (offset > 0) drawRipples(x);
        // A splash where it leaves the water and where it goes back in.
        if (Math.abs(Math.abs(offset) - leapReach) < 40) drawDroplets(x);
        return;
      }
      if (offset > warningDistance || offset < -88) return;
      const rise = sharkHeight(offset);
      if (rise > 0) drawShark(x, rise);
      if (offset > 36) drawDroplets(x);
    });
    if (mode !== 'ready') drawBananas(false);
    drawRunner();
    if (mode !== 'ready') drawBananas(true);
  }

  function fitSea() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(bounds.width * pixelRatio);
    canvas.height = Math.round(bounds.height * pixelRatio);

    // Match the visible shape while keeping the course and jump distances in the same units.
    height = width * bounds.height / bounds.width;
    waterline = Math.round(height * .82);
    horizon = waterline - 43;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#a6e5fb');
    sky.addColorStop(1, '#dbf8ed');
    sea = ctx.createLinearGradient(0, horizon, 0, height);
    sea.addColorStop(0, '#68d8d3');
    sea.addColorStop(1, '#2a9db9');
    draw();
  }

  const ideaForm = document.getElementById('idea-form');
  const ideaNote = document.getElementById('idea-note');
  const ideaStatus = document.getElementById('idea-status');
  const ideaKey = 'modu-kids:denis-summer-idea';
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
  syncPhase(false);
  fitSea();

  const gameX = event => {
    const bounds = canvas.getBoundingClientRect();
    return (event.clientX - bounds.left) / bounds.width * width;
  };

  // Keep receiving the finger's release even when it slides off; a pointer that already ended cannot be captured.
  const capture = (element, event) => {
    try { element.setPointerCapture(event.pointerId); } catch { /* The press still counts. */ }
  };

  window.addEventListener('resize', fitSea);
  action.addEventListener('click', start);
  jump.addEventListener('click', leap);
  dive.addEventListener('click', sink);
  // Hold an arrow button to keep moving. A keyboard press on the button moves one step.
  for (const [button, direction] of [[left, -1], [right, 1]]) {
    const key = `button${direction}`;
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0 || mode !== 'playing') return;
      capture(button, event);
      holds.set(key, direction);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, () => holds.delete(key));
    }
    button.addEventListener('click', event => { if (event.detail === 0) step(direction); });
    button.addEventListener('contextmenu', event => event.preventDefault());
  }
  // On the sea a tap on the top half jumps and on the bottom half dives.
  // On land, holding a finger on the ground walks there.
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    if (!onLand()) {
      const bounds = canvas.getBoundingClientRect();
      if (event.clientY - bounds.top < bounds.height / 2) leap();
      else sink();
      return;
    }
    if (mode !== 'playing') return;
    capture(canvas, event);
    pointerTarget = gameX(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (pointerTarget !== null) pointerTarget = gameX(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, () => { pointerTarget = null; });
  }
  pause.addEventListener('click', () => setMode('paused'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'playing') {
      setMode('paused', [jump, dive, left, right, pause].includes(document.activeElement));
    }
  });
  window.addEventListener('blur', () => holds.clear());
  window.addEventListener('modu:settings', () => {
    reducedMotion = window.ModuData.reducedMotion();
    draw();
  });
  const arrows = { ArrowLeft: -1, ArrowRight: 1 };
  window.addEventListener('keydown', event => {
    if (mode !== 'playing' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      setMode('paused');
    } else if (onLand()) {
      if (arrows[event.key] && !event.target.closest('input, textarea, [contenteditable]')) {
        event.preventDefault();
        holds.set(event.key, arrows[event.key]);
      }
    } else if ((event.code === 'Space' || event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
        (event.target === jump || event.target === dive || !event.target.closest('button, a, input, textarea, [contenteditable]'))) {
      event.preventDefault();
      // Space presses the focused button: it dives on the dive button and jumps everywhere else.
      const down = event.key === 'ArrowDown' || (event.code === 'Space' && event.target === dive);
      if (!event.repeat) (down ? sink : leap)();
    }
  });
  window.addEventListener('keyup', event => { holds.delete(event.key); });
})();
