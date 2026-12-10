/* 쑥쑥 마을 3D: world.js의 같은 집 데이터(방, 가구, 길, 자리)를 쿼터뷰로 그린다.
 * 게임(game.js)이 쓰는 기능은 2D 지도와 똑같다. 한 칸 = 3D 1단위, 지도의 x → X, y → Z.
 * WebGL이 없거나 주소에 ?flat이 있으면 2D 평면 지도를 그대로 쓴다. */
(() => {
  'use strict';
  const SW = window.SsukWorld, T = window.THREE;
  if (!SW || !T) return;
  const { SPOTS, LOOKS, FAMILY, ROOMS, OBJECTS, DOORS, TOWER, findPath, nearestOpen, wallAt, CELL, COLS, ROWS } = SW;
  const create2d = SW.create;
  const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  const FONT = '"Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif';
  const YAW = .42, PITCH = .95; // camera looks from the front-right, about 54° down
  const TALL = 2.5, MID = 1.05, LOW = .4;

  /* ---------- 작은 도구 ---------- */
  // Cartoon shading: three flat tones instead of a smooth gradient, plus soft brown outlines.
  const toonRamp = new T.DataTexture(new Uint8Array([176, 176, 176, 222, 222, 222, 255, 255, 255]), 3, 1, T.RGBFormat);
  toonRamp.minFilter = toonRamp.magFilter = T.NearestFilter; toonRamp.generateMipmaps = false; toonRamp.needsUpdate = true;
  const mats = new Map();
  const mat = (color, extra) => {
    const key = color + (extra ? JSON.stringify(extra) : '');
    if (!mats.has(key)) mats.set(key, new T.MeshToonMaterial({ color, gradientMap: toonRamp, ...extra }));
    return mats.get(key);
  };
  const outlineMats = new Map();
  function outlineMaterial(thickness) {
    const key = thickness.toFixed(4);
    if (!outlineMats.has(key)) outlineMats.set(key, new T.ShaderMaterial({
      uniforms: { t: { value: thickness }, c: { value: new T.Color('#6b5546') } },
      vertexShader: 'uniform float t; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * t, 1.0); }',
      fragmentShader: 'uniform vec3 c; void main() { gl_FragColor = vec4(c, 1.0); }',
      side: T.BackSide
    }));
    return outlineMats.get(key);
  }
  // A slightly larger back-facing copy of each solid part draws the outline; it never casts shadows or takes taps.
  function outline(root, thickness = .022) {
    root.updateMatrixWorld(true);
    const parts = [], scale = new T.Vector3();
    root.traverse(o => {
      if (!o.isMesh || o.userData.noOutline || o.userData.outline || !o.material.isMeshToonMaterial || o.material.transparent) return;
      if (['PlaneGeometry', 'CircleGeometry', 'TorusGeometry'].includes(o.geometry.type)) return;
      parts.push(o);
    });
    for (const o of parts) {
      o.getWorldScale(scale);
      const line = new T.Mesh(o.geometry, outlineMaterial(thickness / ((scale.x + scale.y + scale.z) / 3)));
      line.userData = { outline: true }; line.raycast = () => {};
      o.add(line);
    }
    return root;
  }
  const flat = (color, opacity = 1) => new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  const geos = new Map();
  function roundedBox(w, h, d, r) {
    const key = [w, h, d, r].join();
    if (geos.has(key)) return geos.get(key);
    const bev = Math.min(.05, h / 4, w / 4, d / 4);
    const iw = w - bev * 2, id = d - bev * 2, rr = Math.max(.001, Math.min(r, iw / 2 - .001, id / 2 - .001));
    const s = new T.Shape(), x = -iw / 2, y = -id / 2;
    s.moveTo(x + rr, y); s.lineTo(x + iw - rr, y); s.quadraticCurveTo(x + iw, y, x + iw, y + rr);
    s.lineTo(x + iw, y + id - rr); s.quadraticCurveTo(x + iw, y + id, x + iw - rr, y + id);
    s.lineTo(x + rr, y + id); s.quadraticCurveTo(x, y + id, x, y + id - rr); s.lineTo(x, y + rr); s.quadraticCurveTo(x, y, x + rr, y);
    const g = new T.ExtrudeGeometry(s, { depth: Math.max(.001, h - bev * 2), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6 });
    g.rotateX(-Math.PI / 2); g.translate(0, bev, 0);
    geos.set(key, g); return g;
  }
  function mesh(geo, material, x = 0, y = 0, z = 0, parent) {
    const m = new T.Mesh(geo, typeof material === 'string' ? mat(material) : material);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
    parent?.add(m); return m;
  }
  // Boxes are placed by their bottom-centre; furniture uses map cells (x, y, w, h) like the 2D map.
  const rbox = (w, h, d, color, x, y, z, parent, r = .12) => mesh(roundedBox(w, h, d, r), color, x, y, z, parent);
  const cyl = (rt, rb, h, color, x, y, z, parent, seg = 24) => { const m = mesh(new T.CylinderGeometry(rt, rb, h, seg), color, x, y + h / 2, z, parent); return m; };
  const ball = (r, color, x, y, z, parent, seg = 20) => mesh(new T.SphereGeometry(r, seg, Math.round(seg * .7)), color, x, y, z, parent);
  function disc(rx, rz, material, x, y, z, parent) {
    const m = new T.Mesh(new T.CircleGeometry(1, 40), material);
    m.rotation.x = -Math.PI / 2; m.scale.set(rx, rz, 1); m.position.set(x, y, z); m.receiveShadow = true;
    parent?.add(m); return m;
  }
  function textCanvas(draw, w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.minFilter = T.LinearFilter; return t;
  }
  function pill(g, x, y, w, h, fill) {
    g.beginPath(); g.moveTo(x + h / 2, y); g.arcTo(x + w, y, x + w, y + h, h / 2); g.arcTo(x + w, y + h, x, y + h, h / 2);
    g.arcTo(x, y + h, x, y, h / 2); g.arcTo(x, y, x + w, y, h / 2); g.closePath(); g.fillStyle = fill; g.fill();
  }
  function labelSprite(text, fill, height = .42) {
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = `700 30px ${FONT}`;
    const w = Math.ceil(probe.measureText(text).width) + 34;
    const tex = textCanvas((g, cw, ch) => {
      pill(g, 1, 1, cw - 2, ch - 2, fill);
      g.font = `700 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#3a3350';
      g.fillText(text, cw / 2, ch / 2 + 1);
    }, w, 48);
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false }));
    s.scale.set(height * w / 48, height, 1); s.renderOrder = 20;
    return s;
  }
  const emojiTex = new Map();
  function bubbleTexture(e) {
    if (!emojiTex.has(e)) emojiTex.set(e, textCanvas((g) => {
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(34, 104); g.lineTo(22, 126); g.lineTo(56, 108); g.fill();
      g.beginPath(); g.arc(64, 60, 52, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(60,50,90,.15)'; g.lineWidth = 4; g.stroke();
      g.font = `60px ${EMOJI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 64, 64);
    }, 128, 128));
    return emojiTex.get(e);
  }
  function emojiSprite(e, size) {
    const tex = textCanvas(g => { g.font = `96px ${EMOJI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 64, 70); }, 128, 128);
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false }));
    s.scale.set(size, size, 1); s.renderOrder = 18; return s;
  }
  function floorTexture(room) {
    const tex = textCanvas((g) => {
      g.fillStyle = room.floor; g.fillRect(0, 0, 128, 128); g.strokeStyle = room.line;
      if (room.tile) { g.lineWidth = 6; g.strokeRect(0, 0, 128, 128); return; }
      g.lineWidth = 4; g.beginPath(); g.moveTo(1, 0); g.lineTo(1, 128); g.moveTo(64, 0); g.lineTo(64, 128); g.stroke();
      g.lineWidth = 3; g.beginPath(); g.moveTo(0, 38); g.lineTo(64, 38); g.moveTo(64, 98); g.lineTo(128, 98); g.stroke();
    }, 128, 128);
    tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(room.w, room.h); tex.anisotropy = 4;
    return tex;
  }

  /* ---------- 집 짓기 ---------- */
  function buildHouse(scene) {
    const house = new T.Group(); scene.add(house);
    const ground = new T.Mesh(new T.PlaneGeometry(140, 140), mat('#cfe8c6'));
    ground.rotation.x = -Math.PI / 2; ground.position.set(15, -.3, 9.5); ground.receiveShadow = true; ground.userData.pick = 'floor';
    house.add(ground);
    const slab = rbox(30.6, .3, 19.6, '#8a7462', 15, -.4, 9.5, house, .3); slab.userData.pick = 'floor';
    for (const room of Object.values(ROOMS)) {
      const f = mesh(new T.BoxGeometry(room.w, .06, room.h), new T.MeshLambertMaterial({ map: floorTexture(room) }),
        room.x + room.w / 2, -.03, room.y + room.h / 2, house);
      f.castShadow = false; f.userData.pick = 'floor';
    }
    for (const [x, y] of DOORS) { const d = mesh(new T.BoxGeometry(1, .07, 1), '#e4d1b2', x + .5, -.035, y + .5, house); d.castShadow = false; d.userData.pick = 'floor'; }

    // Walls: tall at the back and left, waist-high inside, low at the front so the camera sees in.
    const wallColor = '#fbf4ea', capColor = '#eccaa6';
    function wall(x1, z1, x2, z2, h) {
      const w = x2 - x1, d = z2 - z1;
      const m = mesh(new T.BoxGeometry(w, h, d), wallColor, x1 + w / 2, h / 2, z1 + d / 2, house); m.userData.pick = 'wall';
      mesh(new T.BoxGeometry(w + .02, .08, d + .02), capColor, x1 + w / 2, h, z1 + d / 2, house).userData.pick = 'wall';
    }
    const runs = (fixed, along, horizontal, cb) => {
      let start = null;
      for (let i = 0; i <= along; i++) {
        const isWall = i < along && (horizontal ? wallAt(i, fixed) : wallAt(fixed, i));
        if (isWall && start === null) start = i;
        if (!isWall && start !== null) { cb(start, i); start = null; }
      }
    };
    for (const [row, h, z1, z2] of [[0, TALL, .3, 1], [9, MID, 9.25, 9.75], [18, LOW, 18, 18.7]])
      runs(row, COLS, true, (a, b) => wall(a === 0 ? .3 : a, z1, b === COLS ? 29.7 : b, z2, h));
    for (const [col, h, x1, x2] of [[0, TALL, .3, 1], [10, MID, 10.25, 10.75], [17, MID, 17.25, 17.75], [23, MID, 23.25, 23.75], [29, LOW, 29, 29.7]])
      runs(col, ROWS, false, (a, b) => { const z1 = Math.max(a, col === 0 || col === 29 ? .3 : 1), z2 = Math.min(b, col === 0 || col === 29 ? 18.7 : 18); if (z2 > z1) wall(x1, z1, x2, z2, h); });

    // Wallpaper on the tall walls, with a window and a picture so rooms feel lived in.
    const paper = (w, h, color, x, y, z, ry = 0) => { const p = new T.Mesh(new T.PlaneGeometry(w, h), mat(color)); p.position.set(x, y, z); p.rotation.y = ry; p.receiveShadow = true; house.add(p); return p; };
    paper(9, TALL - .1, '#fbe1d6', 5.5, TALL / 2, 1.005); paper(6, TALL - .1, '#e1f2f7', 14, TALL / 2, 1.005); paper(11, TALL - .1, '#fbf1db', 23.5, TALL / 2, 1.005);
    paper(8, TALL - .1, '#fbe1d6', 1.005, TALL / 2, 5, Math.PI / 2); paper(8, TALL - .1, '#f3e7d2', 1.005, TALL / 2, 14, Math.PI / 2);
    for (const x of [5.5, 23.5]) { paper(2.2, 1.1, '#ffffff', x, 1.65, 1.01); paper(1.95, .9, '#bfe6fb', x, 1.65, 1.015); paper(.08, .9, '#ffffff', x, 1.65, 1.02); }
    paper(1, .75, '#c48b57', 1.01, 1.6, 4, Math.PI / 2); paper(.8, .55, '#ffd36e', 1.015, 1.6, 4, Math.PI / 2);
    paper(.9, .9, '#ffffff', 1.01, 1.7, 15, Math.PI / 2);

    /* 가구 */
    const tag = (m, id) => { m.traverse(o => { o.userData.pick = 'object'; o.userData.object = id; }); return m; };
    const groups = [];
    const group = (id) => { const g = new T.Group(); g.userData.object = id; house.add(g); groups.push(g); return g; };
    // 내 방
    cyl(1.65, 1.65, .04, '#f3a3b5', 6, 0, 5.5, house, 40).userData.pick = 'floor';
    cyl(1.25, 1.25, .045, '#f8c2ce', 6, 0, 5.5, house, 40).userData.pick = 'floor';
    let g = group('bed');
    rbox(2.8, .45, 3.8, '#d6a374', 2.5, 0, 3, g, .2); rbox(2.9, 1.15, .25, '#c58f62', 2.5, 0, 1.2, g, .12);
    rbox(2.5, .22, 3.4, '#ffffff', 2.5, .45, 3.05, g, .2); rbox(1.6, .2, .7, '#ffffff', 2.5, .65, 1.75, g, .2);
    rbox(2.6, .16, 2.2, '#a8d4f5', 2.5, .62, 3.6, g, .25);
    g = group('desk');
    rbox(2.6, .1, 1.6, '#c99a6b', 8.5, .85, 2, g, .08);
    for (const [dx, dz] of [[-1.15, -.65], [1.15, -.65], [-1.15, .65], [1.15, .65]]) cyl(.06, .06, .85, '#a77a52', 8.5 + dx, 0, 2 + dz, g, 8);
    rbox(.9, .03, .6, '#fffbe8', 8.2, .95, 2, g, .02); cyl(.035, .035, .6, '#f4c44e', 9.2, .97, 2, g, 6).rotation.z = Math.PI / 2;
    g = group('toybox');
    rbox(1.7, .75, 1.6, '#e9a64f', 2, 0, 8, g, .1); rbox(1.75, .1, 1.65, '#c9873a', 2, .75, 8, g, .1);
    ball(.32, '#b07a4f', 2, 1.15, 8, g); ball(.24, '#b07a4f', 2, 1.6, 8.05, g); ball(.09, '#b07a4f', 1.83, 1.8, 8, g); ball(.09, '#b07a4f', 2.17, 1.8, 8, g);
    ball(.08, '#e9c9a5', 2, 1.56, 8.27, g);
    // 화장실
    g = group('tub');
    rbox(2.8, .8, 2.8, '#ffffff', 12.5, 0, 2.5, g, .6); rbox(2.3, .03, 2.3, '#8fd0ee', 12.5, .8, 2.5, g, .5);
    g = group('toilet');
    rbox(.8, .9, .45, '#ffffff', 16.5, 0, 1.35, g, .12); cyl(.3, .24, .5, '#ffffff', 16.5, 0, 2.05, g); cyl(.32, .32, .06, '#e8f5fa', 16.5, .5, 2.05, g);
    g = group('sink');
    cyl(.13, .18, .75, '#ffffff', 16.55, 0, 5, g); rbox(.75, .2, 1.2, '#ffffff', 16.5, .75, 5, g, .25); rbox(.5, .04, .9, '#bfe3f1', 16.5, .92, 5, g, .2);
    ball(.07, '#ef6b5b', 16.75, 1.02, 4.7, g); ball(.07, '#4f8fe8', 16.75, 1.02, 5.3, g);
    rbox(2.5, .03, 1.3, '#b7e0c9', 13.25, 0, 7.85, house, .3).userData.pick = 'floor';
    // 부엌
    g = group('counter');
    rbox(9, 1, .95, '#e9dfcf', 22.5, 0, 1.5, g, .05); rbox(9.05, .08, 1, '#c9bba6', 22.5, 1, 1.5, g, .04);
    for (const x of [19.3, 25.6]) rbox(2.2, .65, .5, '#f3eadb', x, 1.75, 1.3, g, .06);
    g = group('stove'); rbox(1.8, .03, .8, '#3c3f47', 22, 1.08, 1.5, g, .08);
    for (const x of [21.5, 22.5]) cyl(.27, .27, .02, '#7d828c', x, 1.1, 1.5, g);
    cyl(.3, .27, .38, '#d9604c', 21.6, 1.12, 1.5, g); cyl(.33, .33, .05, '#c85f4a', 21.6, 1.5, 1.5, g); ball(.05, '#3c3f47', 21.6, 1.58, 1.5, g);
    g = group('ksink'); rbox(1.5, .03, .65, '#aab6c2', 25, 1.08, 1.5, g, .15); cyl(.03, .03, .4, '#8fa0b2', 25, 1.08, 1.15, g, 8);
    g = group('fridge'); rbox(1.8, 2.3, 1.7, '#f4f7fb', 28, 0, 2, g, .15);
    rbox(.06, .5, .08, '#9aa7b5', 28.6, 1.5, 2.86, g, .02); rbox(.06, .5, .08, '#9aa7b5', 28.6, .7, 2.86, g, .02);
    mesh(new T.BoxGeometry(1.7, .02, .02), '#cdd6e0', 28, 1.3, 2.86, g);
    g = group('table');
    rbox(4.6, .12, 1.8, '#dca06a', 23.5, .5, 6, g, .25);
    for (const [dx, dz] of [[-2, -.7], [2, -.7], [-2, .7], [2, .7]]) cyl(.08, .08, .5, '#a8733f', 23.5 + dx, 0, 6 + dz, g, 8);
    for (const [x, y] of [[22, 4], [23, 4], [24, 4], [22, 7], [23, 7], [24, 7]]) rbox(.8, .12, .8, '#f6b38c', x + .5, 0, y + .5, house, .3).userData.pick = 'floor';
    // 거실
    rbox(9, .04, 5, '#b9dcb2', 13.5, 0, 14.5, house, 1.2).userData.pick = 'floor';
    rbox(8.4, .02, 4.4, '#cde7c6', 13.5, .04, 14.5, house, 1).userData.pick = 'floor';
    g = group('tv');
    rbox(5.8, .55, .8, '#8a6a4f', 5, 0, 10.5, g, .08);
    rbox(4.6, 1.35, .12, '#2b2f3a', 5, .65, 10.45, g, .06); cyl(.1, .2, .1, '#2b2f3a', 5, .55, 10.45, g);
    const screen = new T.Mesh(new T.PlaneGeometry(4.35, 1.12), new T.MeshBasicMaterial({ color: '#2b2f3a' }));
    screen.position.set(5, 1.33, 10.52); tag(screen, 'tv'); g.add(screen);
    g = group('sofa');
    rbox(5.6, .5, 1.6, '#e27d6a', 5, 0, 17, g, .25); rbox(5.6, .65, .5, '#d06a58', 5, .45, 17.6, g, .2);
    for (const x of [2.3, 7.7]) rbox(.5, .75, 1.6, '#d06a58', x, 0, 17, g, .2);
    for (const x of [3.6, 5, 6.4]) rbox(1.2, .2, 1.1, '#f6b3a3', x, .5, 16.85, g, .3);
    g = group('plant');
    cyl(.45, .35, .7, '#c4794d', 22, 0, 17, g); ball(.7, '#5fae6a', 22, 1.35, 17, g); ball(.45, '#77c582', 21.6, 1.75, 16.9, g); ball(.4, '#77c582', 22.4, 1.65, 17.1, g);
    g = group('window'); rbox(5, .14, .5, '#bfe6fb', 12.5, LOW, 18.35, g, .05);
    g = group('outlet'); rbox(.06, .35, .25, '#ffffff', 1.03, .35, 13, g, .03); ball(.03, '#7a7368', 1.07, .48, 13, g); ball(.03, '#7a7368', 1.07, .4, 13, g);
    // 현관
    rbox(2.6, .03, 2, '#b9a58b', 27.3, 0, 14, house, .2).userData.pick = 'floor';
    g = group('shoes');
    rbox(1.7, .55, 1.6, '#a98463', 28, 0, 11, g, .08);
    rbox(.5, .2, .25, '#5b8fd6', 27.6, .55, 10.8, g, .1); rbox(.5, .2, .25, '#e27d6a', 28.35, .55, 11.2, g, .1);
    g = group('door');
    rbox(.16, 2.3, 1.9, '#9b6b45', 29.35, 0, 14, g, .05); ball(.08, '#f3cf6b', 29.25, 1.1, 14.6, g);
    // 귀여운 소품 (누르면 바닥을 누른 것처럼 지나간다)
    const deco = new T.Group(); house.add(deco);
    // 침대 위 토끼 인형
    ball(.2, '#fff0f4', 3.25, .95, 2.3, deco, 16); ball(.16, '#fff0f4', 3.25, 1.27, 2.32, deco, 16);
    for (const s of [-1, 1]) { const ear = rbox(.08, .3, .05, '#fff0f4', 3.25 + s * .07, 1.35, 2.3, deco, .03); ear.rotation.z = -s * .15; ball(.025, '#2b2730', 3.25 + s * .06, 1.3, 2.47, deco, 6).userData.noOutline = true; }
    ball(.03, '#ff8fb1', 3.25, 1.25, 2.48, deco, 6).userData.noOutline = true;
    // 책상: 책, 스탠드
    [['#ef6b5b', .07], ['#6db3e8', .06], ['#f4c44e', .08]].reduce((y, [c, h]) => (rbox(.55, h, .4, c, 9.4, y, 1.55, deco, .02), y + h), .95);
    cyl(.12, .14, .05, '#7a9be0', 7.55, .95, 1.5, deco, 16); cyl(.025, .025, .45, '#7a9be0', 7.55, 1, 1.5, deco, 8); cyl(.08, .2, .2, '#ffe08a', 7.55, 1.4, 1.5, deco, 20);
    // 창문 커튼
    for (const x of [5.5, 23.5]) for (const s of [-1, 1]) rbox(.42, 1.3, .1, x === 5.5 ? '#f7a8b8' : '#9fd3c7', x + s * 1.25, 1.05, 1.1, deco, .05);
    // 욕조 오리, 수건, 칫솔 컵
    const duck = new T.Group(); duck.position.set(12.9, .83, 2.3); duck.rotation.y = .6; deco.add(duck);
    ball(.17, '#ffd84a', 0, .08, 0, duck, 16).scale.set(1.25, .8, 1); ball(.11, '#ffd84a', .1, .26, 0, duck, 14);
    const beak = mesh(new T.ConeGeometry(.04, .1, 10), '#ff9a3c', .22, .24, 0, duck); beak.rotation.z = -Math.PI / 2;
    ball(.018, '#2b2730', .16, .3, .06, duck, 6).userData.noOutline = true; ball(.018, '#2b2730', .16, .3, -.06, duck, 6).userData.noOutline = true;
    rbox(1, .06, .08, '#d0d6dc', 15, 1.55, 1.08, deco, .03); rbox(.8, .6, .07, '#9fd3c7', 15, .98, 1.1, deco, .05);
    cyl(.07, .06, .16, '#ffb3c6', 16.3, .95, 5.38, deco, 12); cyl(.012, .012, .22, '#6db3e8', 16.31, 1.05, 5.38, deco, 6);
    // 부엌: 과일 그릇, 시계
    cyl(.32, .2, .15, '#ffffff', 19.6, 1.08, 1.5, deco, 20);
    for (const [dx, dz, c] of [[-.1, -.05, '#ef4b4b'], [.12, .02, '#7ed37e'], [0, .14, '#ffb84d']]) ball(.12, c, 19.6 + dx, 1.3, 1.5 + dz, deco, 12);
    const clock = cyl(.38, .38, .08, '#ffffff', 26.6, 0, 1.04, deco, 32); clock.rotation.x = Math.PI / 2; clock.position.y = 2;
    const rim = new T.Mesh(new T.TorusGeometry(.38, .04, 8, 32), mat('#f4c44e')); rim.position.set(26.6, 2, 1.09); deco.add(rim);
    for (const [len, rot] of [[.22, 0], [.16, 1.9]]) { const hand = mesh(new T.BoxGeometry(.03, len, .02), '#3c3f47', 0, 0, 0); hand.geometry = hand.geometry.clone().translate(0, len / 2, 0); hand.position.set(26.6, 2, 1.1); hand.rotation.z = rot; hand.userData.noOutline = true; deco.add(hand); }
    // 거실: 공, 스탠드 조명, 쿠션
    const toyBall = ball(.28, '#ff8a8a', 17.2, .28, 16.4, deco, 20); ball(.285, '#ffffff', 17.2, .28, 16.4, deco, 20).scale.set(1, .35, 1);
    toyBall.userData.noOutline = false;
    cyl(.22, .26, .05, '#8a6a4f', 9.3, 0, 17.2, deco, 16); cyl(.03, .03, 1.7, '#8a6a4f', 9.3, 0, 17.2, deco, 8); cyl(.22, .38, .4, '#ffe9b0', 9.3, 1.6, 17.2, deco, 24);
    // 현관: 우산꽂이
    cyl(.22, .2, .5, '#7a9be0', 26.3, 0, 11.4, deco, 16); cyl(.02, .02, .55, '#3c3f47', 26.3, .4, 11.4, deco, 6);
    const umbrella = mesh(new T.ConeGeometry(.12, .55, 12), '#ffd84a', 26.3, .75, 11.4, deco); umbrella.rotation.x = Math.PI;

    // 집 밖 정원
    for (const [x, z, r] of [[-1.6, 4, .9], [-1.4, 15, .7], [31.4, 6, .8], [31.6, 17, 1], [6, 20.6, .7], [19, 20.8, .9], [27, 20.5, .6]]) {
      ball(r, '#7ccc84', x, r * .7, z, house); ball(r * .6, '#93d99a', x + r * .5, r * 1.05, z + .2, house);
    }
    for (const g of groups) tag(g, g.userData.object); // after their parts are added
    outline(house, .024);
    return { screen };
  }

  /* ---------- 사람 ---------- */
  // Chibi proportions: a big round head, a small bell-shaped body, shiny eyes that blink.
  function buildPerson(look, scale, me) {
    const root = new T.Group(), body = new T.Group();
    root.add(body);
    const shadow = disc(.4, .32, flat('#3c2814', .18), 0, .03, 0, root);
    if (me) disc(.62, .52, flat('#ffd65c', .55), 0, .025, 0, root);
    const legs = [-1, 1].map(s => {
      const leg = new T.Group(); leg.position.set(s * .11, .34, 0); body.add(leg);
      cyl(.085, .08, .26, look.pants, 0, -.3, 0, leg, 12);
      const shoe = ball(.115, look.shoes || '#ffffff', 0, -.31, .045, leg, 14); shoe.scale.set(1, .62, 1.35);
      return leg;
    });
    mesh(new T.CylinderGeometry(.2, .3, .42, 28), look.shirt, 0, .5, 0, body);
    ball(.2, look.shirt, 0, .7, 0, body).scale.set(1, .6, 1);
    const arms = [-1, 1].map(s => {
      const arm = new T.Group(); arm.position.set(s * .25, .66, 0); body.add(arm);
      cyl(.06, .055, .26, look.shirt, 0, -.27, 0, arm, 10); ball(.078, look.skin, 0, -.3, 0, arm, 12);
      arm.rotation.z = s * .22; return arm;
    });
    const head = new T.Group(); head.position.y = 1.08; body.add(head);
    ball(.42, look.skin, 0, 0, 0, head, 32);
    for (const s of [-1, 1]) ball(.08, look.skin, s * .41, -.04, 0, head, 12);
    const st = look.style;
    if (st !== 'bald') {
      const cap = mesh(new T.SphereGeometry(.445, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), look.hair, 0, .01, -.02, head);
      cap.rotation.x = -.3;
      for (const [x, y, z] of [[-.18, .22, .3], [0, .26, .32], [.18, .22, .3]]) ball(.15, look.hair, x, y, z, head, 14).scale.set(1, .7, .6);
    }
    if (st === 'bald') for (const s of [-1, 1]) ball(.12, look.hair, s * .39, .02, -.1, head, 12);
    if (st === 'pig') for (const s of [-1, 1]) { ball(.16, look.hair, s * .47, -.1, -.05, head, 14); ball(.05, '#ff8fb1', s * .4, .02, -.02, head, 8); }
    if (st === 'bob') rbox(.96, .55, .5, look.hair, 0, -.42, -.14, head, .22);
    if (st === 'long') rbox(.92, 1, .36, look.hair, 0, -.85, -.2, head, .16);
    if (st === 'curly') for (const [x, y, z] of [[-.24, .34, .08], [0, .42, 0], [.24, .34, .08], [-.36, .16, -.12], [.36, .16, -.12], [0, .3, -.3], [-.2, .2, -.32], [.2, .2, -.32]]) ball(.17, look.hair, x, y, z, head, 12);
    if (st === 'tuft') { const t = ball(.09, look.hair, 0, .5, .06, head, 10); t.scale.set(.8, 1.4, .8); }
    if (st === 'bun') ball(.18, look.hair, 0, .42, -.2, head, 14);
    const eyes = new T.Group(); eyes.position.y = -.04; head.add(eyes); // pivot on the eyes so blinking closes them in place
    for (const s of [-1, 1]) {
      const eye = ball(.085, '#2b2730', s * .155, 0, .385, eyes, 16); eye.scale.set(.85, 1.15, .55); eye.userData.noOutline = true;
      const shine = new T.Mesh(new T.SphereGeometry(.027, 10, 8), flat('#ffffff')); shine.position.set(s * .155 + .028, .05, .43); eyes.add(shine);
      const dot = new T.Mesh(new T.SphereGeometry(.013, 8, 6), flat('#ffffff')); dot.position.set(s * .155 - .022, -.035, .43); eyes.add(dot);
      const cheek = new T.Mesh(new T.CircleGeometry(.085, 20), flat('#ff8a8a', .4));
      cheek.position.set(s * .25, -.15, .305); cheek.rotation.y = s * .6; head.add(cheek);
      if (look.glasses) { const ring = new T.Mesh(new T.TorusGeometry(.1, .014, 6, 24), mat('#4a4a55')); ring.position.set(s * .15, -.04, .44); head.add(ring); }
    }
    const mouth = new T.Mesh(new T.TorusGeometry(.065, .017, 6, 16, Math.PI), mat('#8a3f3a'));
    mouth.position.set(0, -.19, .375); mouth.rotation.z = Math.PI; head.add(mouth);
    root.scale.setScalar(scale);
    outline(root, .02);
    return { root, body, legs, arms, head, eyes, mouth, shadow };
  }

  function create3d(canvas, handlers = {}) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(); scene.background = new T.Color('#cfe8c6');
    const hemi = new T.HemisphereLight('#ffffff', '#a8977c', .62); scene.add(hemi);
    const sun = new T.DirectionalLight('#fff1da', .6);
    sun.position.set(24, 26, 22); sun.target.position.set(15, 0, 9.5); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0008;
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 18, bottom: -18, near: 1, far: 90 });
    scene.add(sun, sun.target);
    const { screen } = buildHouse(scene);
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 400);
    const dir = new T.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)).normalize();
    const right = new T.Vector3().crossVectors(dir.clone().negate(), new T.Vector3(0, 1, 0)).normalize();
    const up = new T.Vector3().crossVectors(right, dir.clone().negate()).normalize();
    const uv = (x, y, z) => { const p = new T.Vector3(x, y, z); return [p.dot(right), p.dot(up)]; };
    const corners = [];
    for (const x of [-.4, 30.4]) for (const y of [-.3, TALL]) for (const z of [-.4, 19.4]) corners.push(uv(x, y, z));
    const box = { u0: Math.min(...corners.map(c => c[0])), u1: Math.max(...corners.map(c => c[0])), v0: Math.min(...corners.map(c => c[1])), v1: Math.max(...corners.map(c => c[1])) };

    const people = new Map();
    let goal = null, focus = null, props = {}, locked = false, still = false, frame = 0, last = 0, clock = 0;
    let insets = { right: 0, bottom: 0 }, view = { w: 1, h: 1 }, cam = null;
    const reduced = () => !!window.ModuData?.reducedMotion?.();
    const center = ([x, y]) => [(x + .5) * CELL, (y + .5) * CELL];

    /* 효과: 목표 표시, 물웅덩이, 김, 블록 탑, TV, 초인종 */
    const goalMark = new T.Group(); scene.add(goalMark);
    const goalRing = new T.Mesh(new T.TorusGeometry(.62, .07, 10, 40), new T.MeshBasicMaterial({ color: '#f2a91d' }));
    goalRing.rotation.x = -Math.PI / 2; goalRing.position.y = .06; goalMark.add(goalRing);
    disc(.6, .6, flat('#ffd44a', .4), 0, .05, 0, goalMark);
    const arrow = new T.Mesh(new T.ConeGeometry(.34, .7, 24), new T.MeshLambertMaterial({ color: '#f2a91d', emissive: '#6b3d00' }));
    arrow.rotation.x = Math.PI; goalMark.add(arrow);
    const sparkles = [emojiSprite('✨', .5), emojiSprite('✨', .38)]; sparkles.forEach(s => goalMark.add(s));

    const puddle = new T.Group(); scene.add(puddle);
    for (const [x, z, rx, rz] of [[13, 6.3, .95, .45], [14.4, 6.9, .65, .33], [12.4, 5.5, .45, .22]]) disc(rx, rz, flat('#8fd0ee', .75), x, .045, z, puddle);
    const glints = [[12.8, 6.1], [14.3, 6.8]].map(([x, z]) => { const m = new T.Mesh(new T.PlaneGeometry(.35, .06), flat('#ffffff', .9)); m.rotation.x = -Math.PI / 2; m.position.set(x, .05, z); puddle.add(m); return m; });
    const steam = [0, 1, 2].map(() => { const m = new T.Mesh(new T.SphereGeometry(.14, 12, 8), flat('#ffffff', .8)); scene.add(m); return m; });
    const blockColors = ['#ef6b5b', '#f4c44e', '#6db3e8', '#71c47b', '#a98bd0', '#ffa94d', '#ef6b5b', '#6db3e8', '#f4c44e'];
    const blocks = blockColors.map(c => { const b = rbox(.46, .3, .46, c, 0, 0, 0, scene, .05); b.userData.pick = 'floor'; return b; });
    const flag = new T.Group(); scene.add(flag);
    cyl(.02, .02, .5, '#7a5a42', 0, 0, 0, flag, 6);
    const cloth = new T.Mesh(new T.PlaneGeometry(.3, .2), new T.MeshLambertMaterial({ color: '#ef4b4b', side: T.DoubleSide })); cloth.position.set(.15, .4, 0); flag.add(cloth);
    const tvGlow = new T.Mesh(new T.PlaneGeometry(5, 3.2), flat('#a0d2ff', .22)); tvGlow.rotation.x = -Math.PI / 2; tvGlow.position.set(5, .06, 12.6); scene.add(tvGlow);
    const meal = new T.Group(); scene.add(meal);
    for (const [x, z, c, f] of [[22.5, 6.2, '#ffffff', '#fffdf3'], [23.5, 6.25, '#ffffff', '#e8924c'], [24.4, 5.8, '#f2b15a', '#f2b15a']]) { cyl(.28, .2, .18, c, x, .62, z, meal); cyl(.24, .24, .01, f, x, .79, z, meal); }
    ball(.16, '#5fae6a', 23.1, .82, 5.55, meal, 12); ball(.12, '#77c582', 23.25, .86, 5.5, meal, 12);
    blocks.forEach(b => outline(b, .02)); outline(meal, .018); outline(flag, .015);
    const rings = [0, 1, 2].map(() => { const m = new T.Mesh(new T.TorusGeometry(1, .05, 6, 30, Math.PI * .9), flat('#f2b544', .8)); m.rotation.y = Math.PI / 2; m.position.set(29.3, 1.3, 14); scene.add(m); return m; });
    const bell = emojiSprite('🔔', .6); bell.position.set(28.8, 2.6, 13.4); scene.add(bell);

    for (const room of Object.values(ROOMS)) {
      const s = labelSprite(`${room.icon} ${room.name}`, 'rgba(255,255,255,.85)', .8);
      s.center.set(1, 0); s.renderOrder = 2; // above walls, below people's names and bubbles
      s.position.set(room.x + room.w - .25, .1, room.y + room.h - .3); scene.add(s);
    }

    function layout() {
      const availW = Math.max(1, view.w - insets.right), availH = Math.max(1, view.h - insets.bottom);
      const du = box.u1 - box.u0, dv = box.v1 - box.v0;
      const fit = Math.min(availW / du, availH / dv) * .97;
      const me = people.get('me');
      let s, fu, fv;
      if (focus) {
        s = Math.min(Math.max(fit * 1.75, Math.min(availW, availH) / 13), Math.max(availW, availH) / 7.5);
        [fu, fv] = uv(focus[0] + .5, .9, focus[1] + .5);
      } else if (availH > availW * 1.15 && me) {
        s = Math.min(availH / dv * .97, availW / 11);
        const [gx, gy] = goal ? center(SPOTS[goal]) : [me.x, me.y];
        [fu, fv] = uv((me.x + gx) / 2 / CELL, .6, (me.y + gy) / 2 / CELL);
      } else return { u: (box.u0 + box.u1) / 2, v: (box.v0 + box.v1) / 2, s: fit, availW, availH };
      // Close-ups may look a little past the house edge so a child by the back wall is never cut off.
      const pad = focus ? 1.6 : 0, u0 = box.u0 - pad, u1 = box.u1 + pad, v0 = box.v0 - pad, v1 = box.v1 + pad;
      const hu = availW / s / 2, hv = availH / s / 2;
      const u = hu * 2 >= u1 - u0 ? (u0 + u1) / 2 : Math.min(u1 - hu, Math.max(u0 + hu, fu));
      const v = hv * 2 >= v1 - v0 ? (v0 + v1) / 2 : Math.min(v1 - hv, Math.max(v0 + hv, fv));
      return { u, v, s, availW, availH };
    }
    function applyCamera() {
      const { u, v, s } = cam, { availW, availH } = layout();
      camera.left = -(availW / 2) / s; camera.right = (view.w - availW / 2) / s;
      camera.top = (availH / 2) / s; camera.bottom = -(view.h - availH / 2) / s;
      camera.position.copy(right.clone().multiplyScalar(u).add(up.clone().multiplyScalar(v)).add(dir.clone().multiplyScalar(120)));
      camera.lookAt(camera.position.clone().sub(dir));
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    }
    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      view = { w: rect.width, h: rect.height };
      renderer.setSize(rect.width, rect.height, false);
      if (!cam || !last) cam = layout();
      renderNow();
    }
    // Draw at once (start, resize) so the map never shows an empty frame while waiting for the next animation frame.
    function renderNow(snap) { if (snap || !cam) cam = layout(); update(0); applyCamera(); renderer.render(scene, camera); }

    function angleTo(cur, want) { const d = Math.atan2(Math.sin(want - cur), Math.cos(want - cur)); return d; }
    function update(dt) {
      const t = clock;
      for (const p of people.values()) {
        const v = p.view, moving = p.path.length > 0 && !still;
        let lift = 0, tilt = 0;
        if (p.pose && p.pose.until > t && !still) {
          const q = (p.pose.until - t) / p.pose.length;
          if (p.pose.type === 'wobble') tilt = Math.sin(q * 20) * .22 * q;
          if (p.pose.type === 'hop') lift = Math.abs(Math.sin(q * Math.PI * 2)) * .35;
        }
        const bob = moving ? Math.abs(Math.sin(t * 12)) * .06 : (still ? 0 : Math.sin(t * 2 + p.seed) * .012);
        v.root.position.set(p.x / CELL, 0, p.y / CELL);
        v.body.position.y = bob + lift; v.body.rotation.z = tilt;
        const swing = moving ? Math.sin(t * 12) * .6 : 0;
        v.legs[0].rotation.x = swing; v.legs[1].rotation.x = -swing;
        v.arms[0].rotation.x = -swing * .8; v.arms[1].rotation.x = swing * .8;
        let want = YAW;
        if (moving) { const [tx, ty] = p.path[0]; if (Math.hypot(tx - p.x, ty - p.y) > 1) want = Math.atan2(tx - p.x, ty - p.y); }
        v.root.rotation.y += still ? angleTo(v.root.rotation.y, want) : angleTo(v.root.rotation.y, want) * Math.min(1, dt * 10);
        const sad = p.mood === 'sad';
        v.mouth.rotation.z = sad ? 0 : Math.PI; v.mouth.position.y = sad ? -.23 : -.19;
        // Heads lean back a little so faces turn up toward the camera above; a sad face looks down.
        v.head.rotation.x = sad ? .05 : -.34;
        // Blink every few seconds and breathe a little while standing.
        if (!p.blink) p.blink = t + 1 + Math.random() * 3;
        const b = t - p.blink;
        v.eyes.scale.y = !still && b > 0 && b < .13 ? .12 : 1;
        if (b >= .13) p.blink = t + 2.2 + Math.random() * 3;
        v.body.scale.y = moving || still ? 1 : 1 + Math.sin(t * 2.4 + p.seed) * .018;
        v.head.rotation.z = moving || still ? 0 : Math.sin(t * 1.3 + p.seed) * .05;
        p.label.position.set(p.x / CELL, 0, p.y / CELL + .1);
        const e = p.emoteSprite;
        if (p.emote && p.emote.until >= t) {
          const pop = still ? 1 : Math.min(1, (t - p.emote.from) / .18);
          if (e.material.map !== bubbleTexture(p.emote.e)) { e.material.map = bubbleTexture(p.emote.e); e.material.needsUpdate = true; }
          e.visible = true; e.scale.set(.85 * pop, .85 * pop, 1);
          e.position.set(p.x / CELL + .25, 1.62 * p.scale + .45 + lift * p.scale, p.y / CELL);
        } else e.visible = false;
      }
      // Goal marker
      goalMark.visible = !!goal;
      if (goal) {
        const [gx, gy] = SPOTS[goal], pulse = still ? .5 : (Math.sin(t * 4) + 1) / 2;
        goalMark.position.set(gx + .5, 0, gy + .5);
        goalRing.scale.setScalar(1 + pulse * .18); goalRing.material.color.set(pulse > .5 ? '#f2a91d' : '#f7c04a');
        arrow.position.y = 2.1 + (still ? 0 : Math.abs(Math.sin(t * 3.2)) * .3);
        sparkles[0].position.set(-.7, 1 + pulse * .2, 0); sparkles[1].position.set(.75, .6 - pulse * .15, .2);
      }
      puddle.visible = !!props.puddle;
      glints.forEach((m, i) => { m.position.x = [12.8, 14.3][i] + (still ? 0 : Math.sin(t * 3) * .08 * (i ? -1 : 1)); });
      steam.forEach((m, i) => {
        m.visible = !!props.steam; const k = still ? i / 3 : (t * .6 + i / 3) % 1;
        m.position.set(21.6 + Math.sin(k * 6 + i) * .12, 1.65 + k * 1.1, 1.5); m.scale.setScalar(.8 + k * 1.3); m.material.opacity = .8 * (1 - k);
      });
      const [tx, ty] = TOWER, tower = props.tower;
      blocks.forEach((b, i) => {
        b.visible = !!tower && (tower !== 'up' || i < 5) && (tower !== 'down' || i < 6);
        if (tower === 'down') {
          const [dx, dz, r] = [[-.55, .15, .4], [-.15, .35, -.3], [.3, .1, .9], [.6, .4, .2], [.05, -.15, -.6], [-.45, -.2, .2]][i] || [0, 0, 0];
          b.position.set(tx + .5 + dx, 0, ty + .5 + dz); b.rotation.set(0, r, i % 2 ? Math.PI / 2 : 0);
        } else { b.position.set(tx + .5 + (i % 2 ? .05 : -.05), i * .3, ty + .5); b.rotation.set(0, i * .12, 0); }
      });
      flag.visible = tower === 'big'; flag.position.set(tx + .5, 9 * .3, ty + .5);
      cloth.rotation.y = still ? 0 : Math.sin(t * 5) * .3;
      screen.material.color.setHSL(props.tv ? ((t * .11) % 1) : 0, props.tv ? .7 : 0, props.tv ? .72 : .18);
      tvGlow.visible = !!props.tv;
      meal.visible = !!props.meal;
      rings.forEach((m, i) => { m.visible = !!props.ring; const k = still ? i / 3 : (t * .9 + i / 3) % 1; m.scale.setScalar(.4 + k * 1.1); m.material.opacity = .9 * (1 - k); });
      bell.visible = !!props.ring; bell.position.x = 28.8 + (still ? 0 : Math.sin(t * 14) * .05);
    }

    function step(now, manual) {
      const dt = last ? Math.max(0, Math.min(.25, (now - last) / 1000)) : 0;
      last = Math.max(now, last); clock += dt; still = reduced();
      for (const p of people.values()) {
        let move = p.speed * dt;
        while (move > 0 && p.path.length) {
          const [tx, ty] = p.path[0], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
          if (d <= move) { p.x = tx; p.y = ty; p.path.shift(); move -= d; }
          else { p.x += dx / d * move; p.y += dy / d * move; move = 0; }
        }
        if (!p.path.length && p.done) { const done = p.done; p.done = null; done(); }
      }
      const aim = layout();
      if (!cam) cam = aim;
      const ease = still ? 1 : 1 - Math.exp(-dt * 4.5);
      cam = { u: cam.u + (aim.u - cam.u) * ease, v: cam.v + (aim.v - cam.v) * ease, s: cam.s + (aim.s - cam.s) * ease };
      update(dt); applyCamera();
      renderer.render(scene, camera);
      if (!manual) frame = requestAnimationFrame(step);
    }

    function walk(id, target) {
      const p = people.get(id);
      if (!p) return Promise.resolve();
      const cell = Array.isArray(target) ? target : SPOTS[target];
      const path = findPath([Math.floor(p.x / CELL), Math.floor(p.y / CELL)], cell).map(center);
      if (path.length) path[path.length - 1] = center(nearestOpen(...cell));
      p.done?.();
      return new Promise(resolve => {
        p.path = path; p.done = resolve;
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
    async function walkMe(target) { await walk('me', target); if (nearGoal()) handlers.onArrive?.(goal); }

    function objectFlow(object) {
      const target = nearestOpen(Math.round(object.x + object.w / 2 - .5), Math.round(object.y + object.h / 2 - .5));
      walkMe(target).then(() => handlers.onObject?.(object.id));
    }
    // Map coordinates in pixels (like the 2D map), used by taps on the floor and by tests.
    function tap(mx, my) {
      if (locked) return;
      for (const p of people.values()) if (!p.me && Math.hypot(mx - p.x, my - p.y) < CELL * .55 * p.scale) { handlers.onPerson?.(p.id); return; }
      const object = OBJECTS.find(o => mx >= o.x * CELL && mx <= (o.x + o.w) * CELL && my >= o.y * CELL && my <= (o.y + o.h) * CELL);
      if (object) { objectFlow(object); return; }
      if (mx < 0 || my < 0 || mx > COLS * CELL || my > ROWS * CELL) return;
      if (goal && Math.hypot(mx - center(SPOTS[goal])[0], my - center(SPOTS[goal])[1]) < CELL * 1.4) { walkMe(goal); return; }
      walkMe([Math.floor(mx / CELL), Math.floor(my / CELL)]);
    }
    const ray = new T.Raycaster(), ndc = new T.Vector2(), floorPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    canvas.addEventListener('pointerdown', event => {
      if (event.button > 0 || locked) return;
      const rect = canvas.getBoundingClientRect();
      ndc.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      for (const hit of ray.intersectObjects(scene.children, true)) {
        const d = hit.object.userData;
        if (!hit.object.visible || hit.object.isSprite) continue;
        if (d.person) { if (d.person !== 'me') { handlers.onPerson?.(d.person); return; } continue; }
        if (d.pick === 'object') { const o = OBJECTS.find(x => x.id === d.object); if (o) { objectFlow(o); return; } }
        if (d.pick === 'floor' || d.pick === 'wall') { tap(hit.point.x * CELL, hit.point.z * CELL); return; }
      }
      const point = new T.Vector3();
      if (ray.ray.intersectPlane(floorPlane, point)) tap(point.x * CELL, point.z * CELL);
    });

    function onVisibility() {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; last = 0; }
      else if (!frame) frame = requestAnimationFrame(step);
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', resize);

    return {
      mode: '3d',
      setCast(list) {
        for (const p of people.values()) { scene.remove(p.view.root, p.label, p.emoteSprite); }
        people.clear();
        list.forEach((item, n) => {
          const base = item.me ? LOOKS[item.look] || LOOKS[0] : FAMILY[item.kind];
          const look = { ...base, skin: item.skin || base.skin || '#f6d3b6' };
          const scale = (item.me ? 1 : base.scale) * 1.3; // chunky, readable characters in the quarter view
          const view3 = buildPerson(look, scale, item.me);
          view3.root.traverse(o => { o.userData.person = item.id; });
          scene.add(view3.root);
          const label = labelSprite(item.label || '', item.me ? '#ffd65c' : 'rgba(255,255,255,.92)', .56);
          label.center.set(.5, 1.25); scene.add(label);
          const emoteSprite = new T.Sprite(new T.SpriteMaterial({ map: bubbleTexture('😊'), depthTest: false }));
          emoteSprite.center.set(.3, 0); emoteSprite.renderOrder = 30; emoteSprite.visible = false; scene.add(emoteSprite);
          people.set(item.id, { id: item.id, me: !!item.me, scale, x: COLS * CELL / 2, y: ROWS * CELL / 2, path: [], speed: (item.me ? 4.4 : 3.6) * CELL,
            visible: true, emote: null, pose: null, mood: null, done: null, view: view3, label, emoteSprite, seed: n * 1.7 });
        });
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
      nearGoal, resize, renderNow,
      debugState() { return { cam, aim: layout(), view, insets, focus, frustum: [camera.left, camera.right, camera.top, camera.bottom] }; },
      // Tests only: move time forward without waiting for animation frames (hidden tabs get none).
      advance(seconds) { let now = last || performance.now(); for (let i = 0; i < seconds * 30; i++) { now += 1000 / 30; step(now, true); } },
      where(id) { const p = people.get(id); return p ? { x: p.x / CELL - .5, y: p.y / CELL - .5, walking: p.path.length > 0 } : null; },
      tapAt(mx, my) { tap(mx, my); },
      toClient(mx, my) {
        const rect = canvas.getBoundingClientRect(), v = new T.Vector3(mx / CELL, 0, my / CELL).project(camera);
        return [rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height];
      },
      start() { resize(); if (!frame) frame = requestAnimationFrame(step); },
      stop() { cancelAnimationFrame(frame); frame = 0; last = 0; }
    };
  }

  function webgl() {
    if (/[?&]flat\b/.test(location.search)) return false;
    try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); }
    catch { return false; }
  }
  // Profile portraits use the same 3D character, rendered once per look and copied into small 2D canvases.
  const avatar2d = SW.avatar;
  let portrait = null;
  function portraitImage(lookIndex) {
    if (!portrait) {
      const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1); renderer.setSize(256, 256, false);
      const scene = new T.Scene();
      scene.add(new T.HemisphereLight('#ffffff', '#b9a98f', .7));
      const light = new T.DirectionalLight('#fff1da', .55); light.position.set(2, 3, 4); scene.add(light);
      const camera = new T.OrthographicCamera(-.64, .64, .64, -.64, .1, 20);
      camera.position.set(0, 1.2, 5); camera.lookAt(0, 1.05, 0);
      portrait = { renderer, scene, camera, images: new Map() };
    }
    if (!portrait.images.has(lookIndex)) {
      const person = buildPerson(LOOKS[lookIndex] || LOOKS[0], 1, false);
      person.root.rotation.y = -.3; person.shadow.visible = false; person.head.rotation.x = -.08;
      portrait.scene.add(person.root);
      portrait.renderer.render(portrait.scene, portrait.camera);
      const copy = document.createElement('canvas'); copy.width = copy.height = 256;
      copy.getContext('2d').drawImage(portrait.renderer.domElement, 0, 0);
      portrait.scene.remove(person.root);
      portrait.images.set(lookIndex, copy);
    }
    return portrait.images.get(lookIndex);
  }
  function avatar3d(canvas, lookIndex, size = 64) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = size * dpr; canvas.style.width = canvas.style.height = size + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); ctx.fillStyle = '#fff7df'; ctx.fill();
    ctx.save(); ctx.clip(); ctx.drawImage(portraitImage(lookIndex), 0, size * .04, size, size); ctx.restore();
  }
  SW.avatar = (canvas, lookIndex, size) => {
    if (webgl()) {
      try { return avatar3d(canvas, lookIndex, size); }
      catch (error) { console.warn('프로필 그림을 3D로 만들지 못했어요.', error); }
    }
    return avatar2d(canvas, lookIndex, size);
  };
  SW.create = (canvas, handlers) => {
    if (webgl()) {
      try { return create3d(canvas, handlers); }
      catch (error) { console.warn('3D 화면을 만들지 못해 평면 지도로 보여 줘요.', error); }
    }
    return create2d(canvas, handlers);
  };
})();
