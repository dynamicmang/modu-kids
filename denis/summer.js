(() => {
  'use strict';

  const canvas = document.getElementById('sea');
  const ctx = canvas.getContext('2d');
  const action = document.getElementById('action');
  const jump = document.getElementById('jump');
  const pause = document.getElementById('pause');
  const status = document.getElementById('game-status');
  const count = document.getElementById('shark-count');

  const width = 720;
  const playerX = 116;
  const speed = 205;
  const jumpSpeed = 435;
  const gravity = 650;
  const warningDistance = 205;
  // Seconds when each shark reaches the runner, followed by time to reach the island.
  const sharkTimes = [2.9, 5.2, 7.5, 9.7, 11.9, 14];
  const finishAt = sharkTimes.at(-1) + 2.6;
  const T = (ko, en) => (window.ModuData?.lang?.() === 'en' ? en : ko);
  const messages = {
    ready: [T('출발!', 'Go!'), ''],
    playing: ['', ''],
    paused: [T('계속 건너기', 'Keep crossing'), T('잠깐 쉬는 중', 'Taking a break')],
    splash: [T('다시 해 보기', 'Try again'), T('첨벙!', 'Splash!')],
    finished: [T('한 번 더', 'Play again'), T('도착!', 'You made it!')]
  };

  let mode = 'ready';
  let elapsed = 0;
  let elevation = 0;
  let velocity = 0;
  let passed = 0;
  let frame = 0;
  let previousTime = null;
  let reducedMotion = window.ModuData.reducedMotion();
  let height, waterline, horizon, sky, sea;

  function showStatus(message) {
    if (status.textContent !== message) status.textContent = message;
  }

  function showCount() {
    count.textContent = `${passed} / ${sharkTimes.length}`;
  }

  function setMode(next, moveFocus = true) {
    cancelAnimationFrame(frame);
    previousTime = null;
    mode = next;
    const playing = mode === 'playing';
    action.hidden = playing;
    jump.hidden = !playing;
    pause.hidden = !playing;
    action.textContent = messages[mode][0];
    showStatus(messages[mode][1]);
    if (moveFocus) (playing ? jump : action).focus({ preventScroll: true });
    draw();
    if (playing) frame = requestAnimationFrame(tick);
  }

  function start() {
    if (mode !== 'paused') {
      elapsed = elevation = velocity = passed = 0;
      showCount();
    }
    setMode('playing');
  }

  function leap() {
    if (mode === 'playing' && elevation === 0 && velocity === 0) velocity = jumpSpeed;
  }

  function sharkOffset(time) {
    return (time - elapsed) * speed;
  }

  function sharkHeight(offset) {
    return 67 * Math.max(0, Math.min(1, (155 - offset) / 78, (offset + 88) / 54));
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

    const offset = sharkOffset(sharkTimes[passed] ?? Infinity);
    if (Math.abs(offset) < 29 && elevation < sharkHeight(offset) - 16) {
      setMode('splash');
      return;
    }
    if (offset <= -29) {
      passed++;
      showCount();
    }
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

  function drawRunner() {
    const landing = mode === 'finished';
    const splash = mode === 'splash';
    const stride = !reducedMotion && mode === 'playing' && elevation === 0 ? Math.sin(elapsed * 24) * 7 : 0;
    if (!landing) ellipse(playerX, waterline + 5, 20, 4, '#b8f1ef');
    ctx.save();
    ctx.translate(playerX, waterline - elevation + (splash ? 9 : 0));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#19475c';
    ctx.beginPath();
    ctx.moveTo(-5, -21);
    ctx.lineTo(-9 + stride, -9);
    ctx.lineTo(-9 + stride, -3);
    ctx.moveTo(4, -21);
    ctx.lineTo(10 - stride, -11);
    ctx.lineTo(9 - stride, elevation > 0 ? -9 : -3);
    ctx.stroke();
    ellipse(-6 + stride, -3, 7, 4, '#ffe47d');
    ellipse(12 - stride, elevation > 0 ? -9 : -3, 7, 4, '#ffe47d');
    ctx.strokeStyle = '#a45e39';
    ctx.beginPath();
    ctx.moveTo(-5, -32);
    ctx.lineTo(-17, elevation > 0 || landing ? -43 : -25);
    ctx.moveTo(9, -32);
    ctx.lineTo(21, elevation > 0 || landing ? -46 : -24);
    ctx.stroke();
    fill(shirt, '#f67959');
    ellipse(2, -54, 18, 18, '#bd794d');
    fill(hair, '#3b2d33');
    ellipse(9, -52, 2.1, 2.6, '#252631');
    ellipse(17, -51, 1.7, 2.3, '#252631');
    ellipse(13, -45, 3, 1.7, '#fff3db');
    ctx.restore();
    if (splash) drawDroplets(playerX);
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
    } else if (elapsed >= finishAt - 2) {
      drawIsland(playerX + 18 + (finishAt - elapsed) * speed);
    }
    for (const time of sharkTimes) {
      const offset = sharkOffset(time);
      if (offset > warningDistance || offset < -88 || mode === 'ready') continue;
      const x = playerX + offset;
      const rise = sharkHeight(offset);
      if (rise > 0) drawShark(x, rise);
      if (offset > 36) drawDroplets(x);
    }
    drawRunner();
  }

  function fitSea() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(bounds.width * pixelRatio);
    canvas.height = Math.round(bounds.height * pixelRatio);

    // Match the visible shape while keeping the course and jump distances in the same units.
    height = width * bounds.height / bounds.width;
    waterline = Math.round(height * .69);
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
  showCount();
  fitSea();

  window.addEventListener('resize', fitSea);
  action.addEventListener('click', start);
  jump.addEventListener('click', leap);
  canvas.addEventListener('pointerdown', event => { if (event.button === 0) leap(); });
  pause.addEventListener('click', () => setMode('paused'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'playing') setMode('paused', document.activeElement === jump || document.activeElement === pause);
  });
  window.addEventListener('modu:settings', () => {
    reducedMotion = window.ModuData.reducedMotion();
    draw();
  });
  window.addEventListener('keydown', event => {
    if (mode !== 'playing' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      setMode('paused');
    } else if ((event.code === 'Space' || event.key === 'ArrowUp') &&
        (event.target === jump || !event.target.closest('button, a, input, textarea, [contenteditable]'))) {
      event.preventDefault();
      if (!event.repeat) leap();
    }
  });
})();
