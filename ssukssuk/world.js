/* 쑥쑥 마을 지도: 우리 집 평면도, 길 찾기, 사람 그리기, 카메라.
 * 화면은 world3d.js의 쿼터뷰 3D가 그리고, WebGL을 못 쓰는 기기에서만 아래 2D 평면 지도를 쓴다.
 * 지도 단위는 한 칸 40px, 30 × 19칸(1200 × 760). 화면 크기에 맞춰 늘이고 줄인다. */
(() => {
  'use strict';

  const CELL = 40, COLS = 30, ROWS = 19, W = COLS * CELL, H = ROWS * CELL;
  const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  const FONT = '"Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif';

  const ROOMS = {
    bedroom: { x: 1, y: 1, w: 9, h: 8, floor: '#f5e2c3', line: '#ead2ab', name: '내 방', icon: '🛏️' },
    bathroom: { x: 11, y: 1, w: 6, h: 8, floor: '#dcf0f6', line: '#c3e2ec', tile: true, name: '화장실', icon: '🛁' },
    kitchen: { x: 18, y: 1, w: 11, h: 8, floor: '#f4ecda', line: '#e6dbc3', tile: true, name: '부엌', icon: '🍳' },
    living: { x: 1, y: 10, w: 22, h: 8, floor: '#ecdcc1', line: '#e0cba9', name: '거실', icon: '🛋️' },
    entrance: { x: 24, y: 10, w: 5, h: 8, floor: '#ddd8cf', line: '#cdc6ba', tile: true, name: '현관', icon: '👟' }
  };
  const DOORS = [[8, 9], [9, 9], [13, 9], [14, 9], [19, 9], [20, 9], [21, 9], [22, 9], [23, 12], [23, 13], [23, 14]];
  // Blocking furniture. Objects without `block` can still be tapped.
  const OBJECTS = [
    { id: 'bed', x: 1, y: 1, w: 3, h: 4, block: true },
    { id: 'desk', x: 7, y: 1, w: 3, h: 2, block: true },
    { id: 'toybox', x: 1, y: 7, w: 2, h: 2, block: true },
    { id: 'tub', x: 11, y: 1, w: 3, h: 3, block: true },
    { id: 'toilet', x: 16, y: 1, w: 1, h: 2, block: true },
    { id: 'sink', x: 16, y: 4, w: 1, h: 2, block: true },
    { id: 'stove', x: 21, y: 1, w: 2, h: 1, block: true },
    { id: 'ksink', x: 24, y: 1, w: 2, h: 1, block: true },
    { id: 'counter', x: 18, y: 1, w: 9, h: 1, block: true },
    { id: 'fridge', x: 27, y: 1, w: 2, h: 2, block: true },
    { id: 'table', x: 21, y: 5, w: 5, h: 2, block: true },
    { id: 'tv', x: 2, y: 10, w: 6, h: 1, block: true },
    { id: 'sofa', x: 2, y: 16, w: 6, h: 2, block: true },
    { id: 'plant', x: 21, y: 16, w: 2, h: 2, block: true },
    { id: 'shoes', x: 27, y: 10, w: 2, h: 2, block: true },
    { id: 'window', x: 10, y: 17.6, w: 5, h: 1.4 },
    { id: 'outlet', x: 0.6, y: 12.6, w: 0.8, h: 0.8 },
    { id: 'door', x: 28.6, y: 13, w: 1.4, h: 2 }
  ];
  const SPOTS = {
    bed: [4, 3], bedroomDoor: [6, 7], bathDoor: [13, 8], sinkFront: [15, 5],
    stove: [22, 2], kitchenIn: [19, 7], seat: [23, 7], tableSide: [23, 4], kitchenSink: [25, 2], kitchenBack: [27, 4],
    livingPlay: [18, 15], blocks: [13, 13], livingNear: [15, 13], sofa: [5, 15], sofaSide: [9, 15], tvSide: [9, 12],
    entry: [26, 13], bathHelp: [14, 8], blocksAdult: [12, 14], doorSide: [25, 14]
  };
  const TOWER = [14, 12];

  const LOOKS = [
    { skin: '#f6d3b6', hair: '#3b2a24', style: 'short', shirt: '#f47c5c', pants: '#3f5f8f' },
    { skin: '#f3cfae', hair: '#5b3a26', style: 'pig', shirt: '#6db3e8', pants: '#7a5aa6' },
    { skin: '#dca97f', hair: '#1f1f2b', style: 'bob', shirt: '#71c47b', pants: '#4f6b7a' },
    { skin: '#b97c55', hair: '#2b1d17', style: 'curly', shirt: '#f4c44e', pants: '#3c4f7a' }
  ];
  const FAMILY = {
    mom: { hair: '#4a2f24', style: 'long', shirt: '#e98aa6', pants: '#5a6aa0', scale: 1.3 },
    dad: { hair: '#2a2220', style: 'short', shirt: '#5b8fd6', pants: '#45505f', scale: 1.36 },
    grandma: { hair: '#cfcac5', style: 'bun', shirt: '#a98bd0', pants: '#6b5b7a', scale: 1.24 },
    grandpa: { hair: '#dcd8d2', style: 'bald', shirt: '#7fae7a', pants: '#5c5446', scale: 1.3, glasses: true },
    younger: { hair: '#4b3326', style: 'tuft', shirt: '#ffa94d', pants: '#5a7fb5', scale: .82 },
    older: { hair: '#33241d', style: 'short', shirt: '#9b8cf0', pants: '#3f4d6b', scale: 1.1 },
    visitor: { hair: '#5a3b28', style: 'pig', shirt: '#ff8fb1', pants: '#4d6f9c', scale: .85 }
  };

  /* ---------- 칸과 길 찾기 ---------- */
  const blocked = new Uint8Array(COLS * ROWS);
  const at = (x, y) => y * COLS + x;
  for (let x = 0; x < COLS; x++) { blocked[at(x, 0)] = blocked[at(x, ROWS - 1)] = blocked[at(x, 9)] = 1; }
  for (let y = 0; y < ROWS; y++) { blocked[at(0, y)] = blocked[at(COLS - 1, y)] = 1; }
  for (let y = 0; y <= 9; y++) blocked[at(10, y)] = blocked[at(17, y)] = 1;
  for (let y = 9; y < ROWS; y++) blocked[at(23, y)] = 1;
  for (const [x, y] of DOORS) blocked[at(x, y)] = 0;
  const walls = blocked.slice(); // structure only, before furniture
  const wallAt = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !!walls[at(x, y)];
  for (const item of OBJECTS) if (item.block)
    for (let y = item.y; y < item.y + item.h; y++) for (let x = item.x; x < item.x + item.w; x++) blocked[at(x, y)] = 1;
  const open = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !blocked[at(x, y)];

  function nearestOpen(cx, cy) {
    if (open(cx, cy)) return [cx, cy];
    let best = null, bestD = Infinity;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (!open(x, y)) continue;
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < bestD) { bestD = d; best = [x, y]; }
    }
    return best;
  }
  function findPath(from, to) {
    const [sx, sy] = nearestOpen(...from), [gx, gy] = nearestOpen(...to);
    const prev = new Int32Array(COLS * ROWS).fill(-1);
    const queue = [at(sx, sy)];
    prev[queue[0]] = queue[0];
    const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let head = 0; head < queue.length; head++) {
      const cur = queue[head], x = cur % COLS, y = (cur - x) / COLS;
      if (x === gx && y === gy) break;
      for (const [dx, dy] of steps) {
        const nx = x + dx, ny = y + dy;
        if (!open(nx, ny) || prev[at(nx, ny)] !== -1) continue;
        if (dx && dy && (!open(x + dx, y) || !open(x, y + dy))) continue; // no corner cutting through walls
        prev[at(nx, ny)] = cur; queue.push(at(nx, ny));
      }
    }
    if (prev[at(gx, gy)] === -1) return [];
    const path = [];
    for (let cur = at(gx, gy); cur !== at(sx, sy); cur = prev[cur]) path.push([cur % COLS, Math.floor(cur / COLS)]);
    return path.reverse();
  }
  const center = ([x, y]) => [(x + .5) * CELL, (y + .5) * CELL];

  /* ---------- 그리기 도구 ---------- */
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
  }
  function box(ctx, x, y, w, h, r, fill, stroke) {
    rr(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  }
  function circle(ctx, x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
  function emoji(ctx, text, x, y, size) {
    ctx.font = `${size}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y);
  }
  const px = v => v * CELL;

  function drawFurniture(ctx, t, props) {
    // 내 방
    box(ctx, px(4), px(4), px(4), px(3), 18, '#f4c9c4');
    box(ctx, px(4.2), px(4.2), px(3.6), px(2.6), 14, '#f8d9d4');
    box(ctx, px(1) + 4, px(1) + 4, px(3) - 8, px(4) - 8, 10, '#b98b62');
    box(ctx, px(1) + 8, px(1) + 8, px(3) - 16, px(1) - 4, 8, '#ffffff');
    box(ctx, px(1) + 8, px(2) + 6, px(3) - 16, px(3) - 22, 8, '#8fc1ea');
    ctx.strokeStyle = '#7aaedc'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(px(1) + 14, px(2.6) + i * 26); ctx.lineTo(px(4) - 14, px(2.6) + i * 26); ctx.stroke(); }
    box(ctx, px(7) + 3, px(1) + 3, px(3) - 6, px(2) - 6, 6, '#c99a6b');
    box(ctx, px(7.5), px(1.4), px(1.2), px(.8), 3, '#fffbe8');
    emoji(ctx, '✏️', px(9.1), px(1.8), 20);
    box(ctx, px(1) + 3, px(7) + 3, px(2) - 6, px(2) - 6, 6, '#e9a64f', '#c9873a');
    emoji(ctx, '🧸', px(2), px(8), 30);
    // 화장실
    box(ctx, px(11) + 4, px(1) + 4, px(3) - 8, px(3) - 8, 22, '#ffffff', '#cfe3ea');
    box(ctx, px(11) + 12, px(1) + 12, px(3) - 24, px(3) - 24, 16, '#a9dcf0');
    box(ctx, px(16) + 4, px(1) + 2, px(1) - 8, px(2) - 4, 14, '#ffffff', '#cfe3ea');
    circle(ctx, px(16.5), px(2.2), 12, '#e8f5fa');
    box(ctx, px(16) + 2, px(4) + 4, px(1) - 4, px(2) - 8, 10, '#ffffff', '#cfe3ea');
    circle(ctx, px(16.5), px(5), 11, '#bfe3f1');
    circle(ctx, px(16.25), px(4.35), 4, '#ef6b5b'); circle(ctx, px(16.75), px(4.35), 4, '#4f8fe8');
    box(ctx, px(12), px(7.2), px(2.5), px(1.3), 10, '#b7e0c9');
    // 부엌
    box(ctx, px(18), px(1), px(9), px(1), 4, '#d5d9df', '#bfc5cd');
    box(ctx, px(21) + 3, px(1) + 3, px(2) - 6, px(1) - 6, 4, '#3c3f47');
    for (const x of [21.5, 22.5]) { ctx.strokeStyle = '#7d828c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px(x), px(1.5), 9, 0, Math.PI * 2); ctx.stroke(); }
    box(ctx, px(21.6) - 12, px(1.5) - 13, 26, 20, 6, '#c85f4a');
    box(ctx, px(24) + 4, px(1) + 5, px(2) - 8, px(1) - 10, 6, '#aab6c2');
    circle(ctx, px(25), px(1.5), 6, '#8fa0b2');
    box(ctx, px(27) + 3, px(1) + 2, px(2) - 6, px(2) - 4, 8, '#f4f7fb', '#cdd6e0');
    ctx.strokeStyle = '#cdd6e0'; ctx.beginPath(); ctx.moveTo(px(27) + 4, px(2)); ctx.lineTo(px(29) - 4, px(2)); ctx.stroke();
    box(ctx, px(28.3), px(1.3), 4, 14, 2, '#9aa7b5'); box(ctx, px(28.3), px(2.2), 4, 14, 2, '#9aa7b5');
    for (const [x, y] of [[22, 4], [23, 4], [24, 4], [22, 7], [23, 7], [24, 7]]) box(ctx, px(x) + 9, px(y) + 9, px(1) - 18, px(1) - 18, 6, '#d4a574');
    box(ctx, px(21) + 3, px(5) + 3, px(5) - 6, px(2) - 6, 10, '#c48b57', '#a8733f');
    if (props.meal) {
      for (const [x, y, c] of [[22.5, 6.2, '#ffffff'], [23.5, 6.25, '#ffffff'], [24.4, 5.8, '#f2b15a']]) circle(ctx, px(x), px(y), 12, c);
      circle(ctx, px(22.5), px(6.2), 8, '#fffdf3');
      circle(ctx, px(23.5), px(6.25), 8, '#e8924c');
      emoji(ctx, '🥦', px(23.1), px(5.55), 20);
    }
    // 거실
    box(ctx, px(9), px(12), px(9), px(5), 26, '#d3e6d0');
    box(ctx, px(9.3), px(12.3), px(8.4), px(4.4), 22, '#e0eedd');
    box(ctx, px(2) + 4, px(10) + 6, px(6) - 8, px(1) - 10, 6, '#8a6a4f');
    box(ctx, px(2.6), px(10) + 2, px(4.8), 16, 4, props.tv ? '#5aa9e6' : '#2b2f3a');
    if (props.tv) {
      const hue = (t * 40) % 360;
      ctx.fillStyle = `hsla(${hue},80%,70%,.9)`; ctx.fillRect(px(2.8), px(10) + 4, px(4.4), 12);
      const glow = ctx.createLinearGradient(0, px(10.7), 0, px(13.5));
      glow.addColorStop(0, 'rgba(160,210,255,.35)'); glow.addColorStop(1, 'rgba(160,210,255,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.moveTo(px(2.8), px(10.7)); ctx.lineTo(px(7.2), px(10.7)); ctx.lineTo(px(8), px(13.5)); ctx.lineTo(px(2), px(13.5)); ctx.fill();
    }
    box(ctx, px(2) + 2, px(16) + 2, px(6) - 4, px(2) - 6, 16, '#e27d6a');
    box(ctx, px(2) + 8, px(16) + 4, px(6) - 16, px(1) - 4, 12, '#f09a87');
    for (const x of [3, 5, 7]) box(ctx, px(x) - 22, px(16.5) + 2, 40, 26, 10, '#f6b3a3');
    box(ctx, px(21) + 10, px(16) + 18, px(2) - 20, px(2) - 22, 8, '#c4794d');
    circle(ctx, px(22), px(16.6), 26, '#5fae6a'); circle(ctx, px(21.6), px(16.3), 15, '#77c582'); circle(ctx, px(22.4), px(16.4), 13, '#77c582');
    box(ctx, px(10), px(18) - 6, px(5), 12, 4, '#bfe6fb', '#93c9e6');
    box(ctx, px(.6), px(12.7), 14, 22, 4, '#ffffff', '#c9c2b5');
    circle(ctx, px(.6) + 7, px(12.7) + 7, 2, '#7a7368'); circle(ctx, px(.6) + 7, px(12.7) + 15, 2, '#7a7368');
    // 현관
    box(ctx, px(26), px(13), px(2.6), px(2), 10, '#b9a58b');
    box(ctx, px(27) + 3, px(10) + 3, px(2) - 6, px(2) - 6, 6, '#a98463', '#8e6a4b');
    emoji(ctx, '👟', px(27.6), px(10.8), 20); emoji(ctx, '👞', px(28.4), px(11.3), 18);
    box(ctx, px(29) - 6, px(13) + 2, 14, px(2) - 4, 4, '#9b6b45');
    circle(ctx, px(29) - 1, px(14), 3, '#f3cf6b');
  }

  function drawProps(ctx, t, props, still) {
    if (props.puddle) {
      ctx.save(); ctx.globalAlpha = .7;
      for (const [x, y, rx, ry] of [[13, 6.3, 38, 18], [14.4, 6.9, 26, 13], [12.4, 5.5, 18, 9]]) {
        ctx.beginPath(); ctx.ellipse(px(x), px(y), rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = '#8fd0ee'; ctx.fill();
      }
      ctx.globalAlpha = .9; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      const s = still ? 0 : Math.sin(t * 3) * 3;
      ctx.beginPath(); ctx.moveTo(px(12.6) + s, px(6.1)); ctx.lineTo(px(13.1) + s, px(6)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px(14.2) - s, px(6.8)); ctx.lineTo(px(14.5) - s, px(6.75)); ctx.stroke();
      ctx.restore();
    }
    if (props.steam) {
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const p = still ? i / 3 : (t * .6 + i / 3) % 1;
        ctx.globalAlpha = .75 * (1 - p);
        circle(ctx, px(21.6) + Math.sin(p * 6 + i) * 6, px(1.3) - p * 46, 7 + p * 9, '#ffffff');
      }
      ctx.restore();
    }
    if (props.tower) {
      const [tx, ty] = center(TOWER), colors = ['#ef6b5b', '#f4c44e', '#6db3e8', '#71c47b', '#a98bd0', '#ffa94d', '#ef6b5b', '#6db3e8', '#f4c44e'];
      if (props.tower === 'down') {
        const spots = [[-22, 6, .4], [-6, 14, -.3], [12, 4, .9], [24, 16, .2], [2, -6, -.6], [-18, -8, .2]];
        spots.forEach(([dx, dy, r], i) => {
          ctx.save(); ctx.translate(tx + dx, ty + dy); ctx.rotate(r);
          box(ctx, -9, -7, 18, 14, 3, colors[i]); ctx.restore();
        });
      } else {
        const n = props.tower === 'big' ? 9 : 5;
        for (let i = 0; i < n; i++) box(ctx, tx - 10 + (i % 2 ? 2 : -2), ty + 10 - i * 12, 20, 12, 3, colors[i]);
        if (props.tower === 'big') emoji(ctx, '🚩', tx + 6, ty + 10 - n * 12 - 8, 18);
      }
    }
    if (props.ring) {
      ctx.save(); ctx.strokeStyle = '#f2b544'; ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const p = still ? i / 3 : (t * .9 + i / 3) % 1;
        ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.arc(px(29) - 2, px(14), 16 + p * 34, Math.PI * .55, Math.PI * 1.45); ctx.stroke();
      }
      ctx.restore();
      emoji(ctx, '🔔', px(28.4), px(12.6) + (still ? 0 : Math.sin(t * 14) * 2), 22);
    }
  }

  function drawPerson(ctx, p, t, still) {
    const k = p.scale, look = p.look;
    const moving = p.path.length > 0 && !still;
    const bob = moving ? Math.abs(Math.sin(t * 12)) * 2.5 : 0;
    const swing = moving ? Math.sin(t * 12) * 3.5 : 0;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.me) { ctx.beginPath(); ctx.ellipse(0, 0, 19 * k, 7 * k, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,214,92,.55)'; ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(0, 0, 13 * k, 4.5 * k, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(60,40,20,.18)'; ctx.fill();
    let lift = 0;
    if (p.pose && p.pose.until > t) {
      const q = (p.pose.until - t) / p.pose.length;
      if (p.pose.type === 'wobble' && !still) ctx.rotate(Math.sin(q * 20) * .22 * q);
      if (p.pose.type === 'hop' && !still) lift = Math.abs(Math.sin(q * Math.PI * 2)) * 10;
    }
    ctx.translate(0, -bob - lift);
    ctx.scale(k, k);
    box(ctx, -8 - swing / 2, -13, 7, 13, 3, look.pants); box(ctx, 1 + swing / 2, -13, 7, 13, 3, look.pants);
    if (['long', 'bob'].includes(look.style)) box(ctx, -15, -54, 30, look.style === 'long' ? 34 : 24, 12, look.hair);
    if (look.style === 'pig') { circle(ctx, -15, -42, 6, look.hair); circle(ctx, 15, -42, 6, look.hair); }
    ctx.beginPath(); ctx.ellipse(-12, -22 + swing / 3, 4, 7, .2, 0, Math.PI * 2); ctx.fillStyle = look.skin; ctx.fill();
    ctx.beginPath(); ctx.ellipse(12, -22 - swing / 3, 4, 7, -.2, 0, Math.PI * 2); ctx.fill();
    box(ctx, -11, -31, 22, 21, 8, look.shirt);
    circle(ctx, 0, -42, 13, look.skin);
    ctx.fillStyle = look.hair;
    if (look.style === 'curly') for (const [x, y, r] of [[-9, -50, 6], [0, -54, 7], [9, -50, 6], [-12, -44, 4], [12, -44, 4]]) circle(ctx, x, y, r, look.hair);
    else if (look.style === 'bald') { circle(ctx, -12, -44, 4, look.hair); circle(ctx, 12, -44, 4, look.hair); }
    else if (look.style === 'tuft') { ctx.beginPath(); ctx.arc(0, -43, 13.5, Math.PI * 1.1, Math.PI * 1.9); ctx.fill(); circle(ctx, 2, -57, 3.5, look.hair); }
    else { ctx.beginPath(); ctx.arc(0, -43, 13.8, Math.PI, Math.PI * 2); ctx.fill(); box(ctx, -13, -48, 26, 6, 3, look.hair); }
    if (look.style === 'bun') circle(ctx, 0, -58, 6, look.hair);
    const sad = p.mood === 'sad';
    circle(ctx, -4.5, -40, 1.8, '#2b2730'); circle(ctx, 4.5, -40, 1.8, '#2b2730');
    ctx.beginPath(); ctx.ellipse(-8, -36, 3, 2, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,120,120,.45)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(8, -36, 3, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a3f3a'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath();
    sad ? ctx.arc(0, -32, 3, Math.PI * 1.15, Math.PI * 1.85) : ctx.arc(0, -36, 3, Math.PI * .15, Math.PI * .85);
    ctx.stroke();
    if (look.glasses) { ctx.strokeStyle = '#4a4a55'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(-5, -40, 4, 0, 7); ctx.moveTo(9, -40); ctx.arc(5, -40, 4, 0, 7); ctx.stroke(); }
    ctx.restore();
    if (p.label) {
      ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(p.label).width + 14;
      box(ctx, p.x - w / 2, p.y + 8, w, 20, 10, p.me ? '#ffd65c' : 'rgba(255,255,255,.92)');
      ctx.fillStyle = '#3a3350'; ctx.fillText(p.label, p.x, p.y + 18.5);
    }
  }

  function drawEmote(ctx, p, t, still) {
    if (!p.emote || p.emote.until < t) return;
    const age = t - p.emote.from, pop = still ? 1 : Math.min(1, age / .18);
    const y = p.y - 62 * p.scale - 16;
    ctx.save(); ctx.translate(p.x + 10, y); ctx.scale(pop, pop);
    ctx.beginPath(); ctx.moveTo(-6, 14); ctx.lineTo(-12, 24); ctx.lineTo(2, 16); ctx.fillStyle = '#ffffff'; ctx.fill();
    circle(ctx, 0, 0, 19, '#ffffff'); ctx.strokeStyle = 'rgba(60,50,90,.15)'; ctx.lineWidth = 2; ctx.stroke();
    emoji(ctx, p.emote.e, 0, 1, 22);
    ctx.restore();
  }

  function create(canvas, handlers = {}) {
    const ctx = canvas.getContext('2d');
    const people = new Map();
    let goal = null, focus = null, props = {}, locked = false, still = false, frame = 0, last = 0, clock = 0;
    let insets = { right: 0, bottom: 0 }, view = { w: 1, h: 1 }, cam = { x: W / 2, y: H / 2, s: 1 }, aim = { ...cam };
    const reduced = () => !!window.ModuData?.reducedMotion?.();

    function layout() {
      const availW = Math.max(1, view.w - insets.right), availH = Math.max(1, view.h - insets.bottom);
      const fit = Math.min(availW / W, availH / H) * .97;
      const me = people.get('me');
      let s, fx, fy;
      if (focus) {
        // Close enough to see faces, never so close that the room disappears.
        s = Math.min(Math.max(fit * 1.75, Math.min(availW, availH) / (CELL * 14)), Math.max(availW, availH) / (CELL * 7));
        [fx, fy] = center(focus); fy -= 20;
      } else if (availH > availW * 1.15 && me) {
        // Portrait phones: a whole-house view would be tiny, so fill the height and follow the child.
        s = Math.min(availH / H * .97, availW / (CELL * 12));
        // Aim between the child and the glowing goal so both stay in view when they fit.
        const [gx, gy] = goal ? center(SPOTS[goal]) : [me.x, me.y];
        fx = (me.x + gx) / 2; fy = (me.y + gy) / 2;
      } else return { x: W / 2, y: H / 2, s: fit, availW, availH };
      const half = (size, span) => size / s / 2 < span / 2 ? size / s / 2 : span / 2;
      const hx = half(availW, W), hy = half(availH, H);
      return { x: Math.min(W - hx, Math.max(hx, fx)), y: Math.min(H - hy, Math.max(hy, fy)), s, availW, availH };
    }
    function toScreen() {
      const { availW, availH } = layout();
      return { ox: availW / 2 - cam.x * cam.s, oy: availH / 2 - cam.y * cam.s };
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr);
      view = { w: rect.width, h: rect.height, dpr };
      Object.assign(aim, layout());
      if (!last) Object.assign(cam, aim);
    }

    function draw() {
      const { dpr = 1 } = view;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#cfe8c6'; ctx.fillRect(0, 0, view.w, view.h);
      const { ox, oy } = toScreen();
      ctx.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, dpr * ox, dpr * oy);
      ctx.fillStyle = 'rgba(70,90,60,.18)'; ctx.fillRect(10, 14, W, H);
      ctx.fillStyle = '#7d6b5d'; ctx.fillRect(0, 0, W, H);
      for (const room of Object.values(ROOMS)) {
        ctx.fillStyle = room.floor; ctx.fillRect(px(room.x), px(room.y), px(room.w), px(room.h));
        ctx.strokeStyle = room.line; ctx.lineWidth = 1;
        for (let i = 1; i < (room.tile ? room.w : room.w * 2); i++) {
          const x = px(room.x) + i * (room.tile ? CELL : CELL / 2);
          ctx.beginPath(); ctx.moveTo(x, px(room.y)); ctx.lineTo(x, px(room.y + room.h)); ctx.stroke();
        }
        if (room.tile) for (let j = 1; j < room.h; j++) {
          ctx.beginPath(); ctx.moveTo(px(room.x), px(room.y + j)); ctx.lineTo(px(room.x + room.w), px(room.y + j)); ctx.stroke();
        }
      }
      for (const [x, y] of DOORS) { ctx.fillStyle = '#e4d1b2'; ctx.fillRect(px(x), px(y), CELL, CELL); }
      drawFurniture(ctx, clock, props);
      drawProps(ctx, clock, props, still);
      for (const room of Object.values(ROOMS)) {
        const label = `${room.icon} ${room.name}`;
        ctx.font = `700 15px ${FONT}`;
        const w = ctx.measureText(label).width + 20, x = px(room.x + room.w) - w - 6, y = px(room.y + room.h) - 32;
        box(ctx, x, y, w, 26, 13, 'rgba(255,255,255,.75)');
        ctx.fillStyle = '#5b4a3c'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, x + 10, y + 13.5);
      }
      if (goal) {
        const [gx, gy] = center(SPOTS[goal]), pulse = still ? .5 : (Math.sin(clock * 4) + 1) / 2;
        ctx.save(); ctx.globalAlpha = .55 + pulse * .35;
        ctx.beginPath(); ctx.ellipse(gx, gy + 6, 22 + pulse * 6, 10 + pulse * 3, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,212,74,.5)'; ctx.fill(); ctx.strokeStyle = '#f2a91d'; ctx.lineWidth = 3; ctx.stroke();
        ctx.restore();
        emoji(ctx, '✨', gx - 22, gy - 20 - pulse * 4, 18); emoji(ctx, '✨', gx + 24, gy - 8 + pulse * 4, 14);
        const bounce = still ? 0 : Math.abs(Math.sin(clock * 3.2)) * 8;
        ctx.fillStyle = '#f2a91d'; ctx.beginPath();
        ctx.moveTo(gx, gy - 30 - bounce); ctx.lineTo(gx - 13, gy - 50 - bounce); ctx.lineTo(gx + 13, gy - 50 - bounce); ctx.fill();
      }
      const list = [...people.values()].filter(p => p.visible).sort((a, b) => a.y - b.y);
      for (const p of list) drawPerson(ctx, p, clock, still);
      for (const p of list) drawEmote(ctx, p, clock, still);
    }

    function step(now) {
      // Slow or throttled devices still walk at the same speed; long pauses are reset by visibilitychange.
      const dt = last ? Math.min(.25, (now - last) / 1000) : 0;
      last = now; clock += dt; still = reduced();
      for (const p of people.values()) {
        let move = p.speed * dt;
        while (move > 0 && p.path.length) {
          const [tx, ty] = p.path[0], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
          if (d <= move) { p.x = tx; p.y = ty; p.path.shift(); move -= d; }
          else { p.x += dx / d * move; p.y += dy / d * move; move = 0; }
        }
        if (!p.path.length && p.done) { const done = p.done; p.done = null; done(); }
      }
      Object.assign(aim, layout());
      const ease = still ? 1 : 1 - Math.exp(-dt * 4.5);
      cam.x += (aim.x - cam.x) * ease; cam.y += (aim.y - cam.y) * ease; cam.s += (aim.s - cam.s) * ease;
      draw();
      frame = requestAnimationFrame(step);
    }

    function walk(id, target) {
      const p = people.get(id);
      if (!p) return Promise.resolve();
      const cell = Array.isArray(target) ? target : SPOTS[target];
      const path = findPath([Math.floor(p.x / CELL), Math.floor(p.y / CELL)], cell).map(center);
      if (path.length) path[path.length - 1] = center(nearestOpen(...cell));
      p.done?.();
      return new Promise(resolve => {
        p.path = path;
        p.done = resolve;
        if (!path.length) { p.done = null; resolve(); }
      });
    }
    function place(id, spot) {
      const p = people.get(id);
      if (!p) return;
      [p.x, p.y] = center(nearestOpen(...SPOTS[spot]));
      p.path = []; const done = p.done; p.done = null; done?.();
    }
    const nearGoal = () => {
      const me = people.get('me');
      if (!goal || !me) return false;
      const [gx, gy] = center(SPOTS[goal]);
      return Math.hypot(me.x - gx, me.y - gy) <= CELL * 1.3;
    };
    async function walkMe(target) {
      await walk('me', target);
      if (nearGoal()) handlers.onArrive?.(goal);
    }

    function pointToMap(event) {
      const rect = canvas.getBoundingClientRect();
      const { ox, oy } = toScreen();
      return [(event.clientX - rect.left - ox) / cam.s, (event.clientY - rect.top - oy) / cam.s];
    }
    canvas.addEventListener('pointerdown', event => {
      if (event.button > 0) return;
      tap(...pointToMap(event));
    });
    function tap(mx, my) {
      if (locked) return;
      for (const p of [...people.values()].sort((a, b) => b.y - a.y)) {
        if (p.me || !p.visible) continue;
        if (Math.abs(mx - p.x) < 16 * p.scale && my < p.y + 10 && my > p.y - 60 * p.scale) { handlers.onPerson?.(p.id); return; }
      }
      const object = OBJECTS.find(o => mx >= px(o.x) && mx <= px(o.x + o.w) && my >= px(o.y) && my <= px(o.y + o.h));
      const cell = [Math.floor(mx / CELL), Math.floor(my / CELL)];
      if (object) {
        const target = nearestOpen(Math.round(object.x + object.w / 2 - .5), Math.round(object.y + object.h / 2 - .5));
        walkMe(target).then(() => handlers.onObject?.(object.id));
        return;
      }
      if (mx < 0 || my < 0 || mx > W || my > H) return;
      if (goal && Math.hypot(mx - center(SPOTS[goal])[0], my - center(SPOTS[goal])[1]) < CELL * 1.4) { walkMe(goal); return; }
      walkMe(cell);
    }

    function onVisibility() {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; last = 0; }
      else if (!frame) frame = requestAnimationFrame(step);
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', resize);

    return {
      setCast(list) {
        people.clear();
        for (const item of list) {
          const base = item.me ? LOOKS[item.look] || LOOKS[0] : FAMILY[item.kind];
          const look = { ...base, skin: item.skin || base.skin };
          people.set(item.id, { id: item.id, me: !!item.me, label: item.label, look, scale: item.me ? 1 : base.scale,
            x: W / 2, y: H / 2, path: [], speed: (item.me ? 4.4 : 3.6) * CELL, visible: true, emote: null, pose: null, mood: null, done: null });
        }
      },
      place, walk, walkMe,
      setGoal(name) { goal = name && SPOTS[name] ? name : null; if (nearGoal()) handlers.onArrive?.(goal); },
      setFocus(name) { focus = name ? SPOTS[name] : null; },
      setInsets(next) { insets = { right: 0, bottom: 0, ...next }; },
      setProps(next) { props = { ...next }; },
      lock(value) { locked = !!value; },
      emote(id, e, seconds = 2.6) { const p = people.get(id); if (p) p.emote = { e, from: clock, until: clock + seconds }; },
      clearEmotes() { for (const p of people.values()) p.emote = null; },
      pose(id, type, length = .9) { const p = people.get(id); if (p) p.pose = { type, until: clock + length, length }; },
      mood(id, value) { const p = people.get(id); if (p) p.mood = value; },
      nearGoal, resize,
      where(id) { const p = people.get(id); return p ? { x: p.x / CELL - .5, y: p.y / CELL - .5, walking: p.path.length > 0 } : null; },
      tapAt(mx, my) { tap(mx, my); },
      toClient(mx, my) { const rect = canvas.getBoundingClientRect(), { ox, oy } = toScreen(); return [rect.left + ox + mx * cam.s, rect.top + oy + my * cam.s]; },
      start() { resize(); if (!frame) frame = requestAnimationFrame(step); },
      stop() { cancelAnimationFrame(frame); frame = 0; last = 0; }
    };
  }

  // A still portrait for profile buttons, drawn with the same character art as the map.
  function avatar(canvas, lookIndex, size = 64) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr; canvas.height = size * dpr;
    canvas.style.width = canvas.style.height = size + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    circle(ctx, size / 2, size / 2, size / 2, '#fff7df');
    ctx.save(); ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); ctx.clip();
    drawPerson(ctx, { x: size / 2, y: size * 1.02, scale: size / 52, look: LOOKS[lookIndex] || LOOKS[0], path: [], me: false, label: null }, 0, true);
    ctx.restore();
  }

  window.SsukWorld = { create, avatar, SPOTS, LOOKS, FAMILY, ROOMS, OBJECTS, DOORS, TOWER, findPath, nearestOpen, open, wallAt, W, H, CELL, COLS, ROWS };
})();
