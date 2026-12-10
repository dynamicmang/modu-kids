/* 쑥쑥 마을 화면 흐름: 프로필, 보호자 확인, 지도 위 하루 진행, 상황 카드, 하루 마무리, 보호자 기록. */
(() => {
  'use strict';
  const S = window.SsukStory, Wd = window.SsukWorld, data = window.ModuData;
  const $ = id => document.getElementById(id);
  const KEY = 'ssukssuk';
  const SCREENS = ['start', 'setup', 'parent', 'play', 'summary'];

  /* ---------- 저장 ---------- */
  const clone = value => JSON.parse(JSON.stringify(value));
  const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  function normalizeRun(run) {
    if (!plain(run) || run.v !== 1 || !Number.isInteger(run.m) || run.m < 0 || run.m >= S.MOMENTS.length) return null;
    if (![run.flags, run.rel, run.props, run.log, run.leaves].every(plain)) return null;
    return run;
  }
  function normalizeProfile(p) {
    if (!plain(p) || typeof p.id !== 'string') return null;
    const age = Number(p.age);
    return {
      id: p.id.slice(0, 40), nick: S.cleanName(p.nick, '친구'),
      age: Number.isInteger(age) && age >= 4 && age <= 9 ? age : 6, reads: p.reads === true,
      look: Number.isInteger(p.look) && Wd.LOOKS[p.look] ? p.look : 0,
      adults: Array.isArray(p.adults) ? S.ADULT_ORDER.filter(id => p.adults.includes(id)) : ['mom'],
      sib: ['none', 'younger', 'older'].includes(p.sib) ? p.sib : 'none',
      sibName: S.cleanName(p.sibName, '', 6),
      run: normalizeRun(p.run), history: Array.isArray(p.history) ? p.history.filter(plain).slice(-20) : []
    };
  }
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (plain(saved) && saved.schema === 1 && Array.isArray(saved.profiles))
        return { schema: 1, voice: saved.voice !== false, profiles: saved.profiles.map(normalizeProfile).filter(Boolean).slice(0, 8) };
    } catch { /* Start fresh below. */ }
    return { schema: 1, voice: true, profiles: [] };
  }
  let store = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); return true; }
    catch { data?.announce?.('기록을 저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.'); return false; }
  }
  window.addEventListener('storage', event => {
    if (event.key === KEY || event.key === null) { store = load(); if (!$('screen-play').hidden) return; renderStart(); }
  });

  /* ---------- 화면 ---------- */
  function show(name) {
    for (const screen of SCREENS) $('screen-' + screen).hidden = screen !== name;
    document.body.dataset.screen = name;
    if (name !== 'play') { hush(); stopBreath(); world?.stop(); }
    window.scrollTo(0, 0);
  }

  /* ---------- 목소리 ---------- */
  let speechToken = 0, lastSpoken = '';
  const voice = () => data?.localVoice?.('ko-KR', /^(yuna|유나)$/i) || null;
  const canSpeak = () => store.voice !== false && data?.allowed?.('voice') !== false && !!voice();
  function hush() { speechToken++; try { window.speechSynthesis?.cancel(); } catch { /* Optional API. */ } }
  function speak(text, remember = true) {
    if (remember) lastSpoken = text;
    hush();
    const token = speechToken;
    if (!text || !canSpeak()) return Promise.resolve();
    return new Promise(resolve => {
      let timer;
      const done = () => { clearTimeout(timer); resolve(token === speechToken); };
      try {
        const u = new SpeechSynthesisUtterance(String(text).replace(/["“”‘’…]/g, ' '));
        u.lang = 'ko-KR'; u.voice = voice(); u.rate = .92; u.pitch = 1.05;
        u.onend = u.onerror = done;
        timer = setTimeout(done, Math.min(20000, 2000 + text.length * 170));
        window.speechSynthesis.speak(u);
      } catch { done(); }
    });
  }
  function voiceStatus() {
    const v = voice();
    if (data?.allowed?.('voice') === false) return '모두키즈 보호자 메뉴에서 읽어 주는 목소리가 꺼져 있어요. 켜면 이야기를 읽어 줘요.';
    if (v) return `기기에 설치된 ‘${v.name}’ 목소리로 이야기를 읽어 줘요.`;
    return '기기에 설치된 한국어 목소리를 찾지 못했어요. 설치하면 이야기를 읽어 주고, 설치 전에는 그림과 글자로 진행해요.';
  }
  function refreshVoiceUI() {
    $('voice-status').textContent = voiceStatus();
    const on = store.voice !== false;
    $('voice-toggle').textContent = on ? '🔊' : '🔇';
    $('voice-toggle').setAttribute('aria-pressed', String(on));
  }
  window.speechSynthesis?.addEventListener?.('voiceschanged', refreshVoiceUI);
  window.addEventListener('modu:settings', refreshVoiceUI);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); else refreshVoiceUI(); });

  /* ---------- 보호자 확인 ---------- */
  let gateNext = null, gateAnswer = 0;
  function gate(next) {
    const a = 12 + Math.floor(Math.random() * 28), b = 3 + Math.floor(Math.random() * 7);
    gateAnswer = a * b; gateNext = next;
    $('gate-question').textContent = `${a} × ${b} = ?`;
    $('gate-answer').value = ''; $('gate-error').textContent = '';
    $('gate').showModal(); $('gate-answer').focus();
  }
  $('gate-form').addEventListener('submit', event => {
    event.preventDefault();
    if (Number($('gate-answer').value.trim()) !== gateAnswer) {
      $('gate-error').textContent = '답이 맞지 않아요. 다시 확인해 주세요.'; $('gate-answer').select(); return;
    }
    const next = gateNext; gateNext = null; $('gate').close(); next?.();
  });
  $('gate-cancel').addEventListener('click', () => { gateNext = null; $('gate').close(); });

  /* ---------- 시작 화면 ---------- */
  function avatarCanvas(look, size) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    Wd.avatar(canvas, look, size);
    return canvas;
  }
  function renderStart() {
    const has = store.profiles.length > 0;
    $('start-new').hidden = has; $('start-pick').hidden = !has;
    const list = $('profiles'); list.replaceChildren();
    for (const p of store.profiles) {
      const item = document.createElement('div'); item.className = 'profile';
      const main = document.createElement('button'); main.type = 'button'; main.className = 'profile-main';
      const moment = p.run && S.MOMENTS[p.run.m];
      const name = document.createElement('b'); name.textContent = p.nick;
      const status = document.createElement('span');
      status.textContent = moment ? `이어 하기 · ${moment.place}` : p.history.length ? '새 하루 시작' : '첫 이야기 시작';
      main.append(avatarCanvas(p.look, 72), name, status);
      main.addEventListener('click', () => startPlay(p, true));
      item.append(main);
      if (moment) {
        const again = document.createElement('button'); again.type = 'button'; again.className = 'text-link';
        again.textContent = '처음부터'; again.setAttribute('aria-label', `${p.nick} 처음부터 하기`);
        again.addEventListener('click', () => startPlay(p, false));
        item.append(again);
      }
      list.append(item);
    }
  }
  $('first-start').addEventListener('click', () => gate(() => openSetup(null, 'start')));
  $('parent-open').addEventListener('click', () => gate(openParent));

  /* ---------- 아이 소개 ---------- */
  let editing = null, setupFrom = 'start';
  const form = $('setup-form');
  const looks = $('looks');
  Wd.LOOKS.forEach((_, i) => {
    const label = document.createElement('label');
    const input = document.createElement('input'); input.type = 'radio'; input.name = 'look'; input.value = String(i);
    input.setAttribute('aria-label', `캐릭터 ${i + 1}`);
    label.append(input, avatarCanvas(i, 64));
    looks.append(label);
  });
  for (const title of S.OLDER_TITLES) {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = title;
    button.addEventListener('click', () => { $('sib-name').value = title; });
    $('older-titles').append(button);
  }
  function syncSib() {
    const sib = form.elements.sib.value;
    $('sib-detail').hidden = !['younger', 'older'].includes(sib);
    $('older-titles').hidden = sib !== 'older';
    $('sib-name-label').textContent = sib === 'older' ? '부르는 이름 (예: 형, 민준 오빠)' : '동생 이름 (예: 동생, 콩이)';
    $('sib-name').placeholder = sib === 'older' ? '형' : '동생';
  }
  form.addEventListener('change', event => { if (event.target.name === 'sib') syncSib(); });
  function setRadio(name, value) { for (const input of form.elements[name] ? [...form.querySelectorAll(`[name="${name}"]`)] : []) input.checked = input.value === String(value); }
  function openSetup(profile, from) {
    editing = profile; setupFrom = from;
    form.reset();
    $('setup-title').textContent = profile ? `${profile.nick} 정보 바꾸기` : '우리 아이 소개';
    $('nick').value = profile?.nick || '';
    if (profile) {
      setRadio('age', profile.age); setRadio('reads', profile.reads ? 'yes' : 'no'); setRadio('sib', profile.sib);
      for (const input of form.querySelectorAll('[name="adults"]')) input.checked = profile.adults.includes(input.value);
      $('sib-name').value = profile.sibName;
    }
    setRadio('look', profile?.look ?? 0);
    syncSib(); refreshVoiceUI(); $('setup-error').textContent = '';
    show('setup'); $('nick').focus();
  }
  $('setup-cancel').addEventListener('click', () => (setupFrom === 'parent' ? openParent() : backToStart()));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const nick = S.cleanName($('nick').value, '');
    const age = Number(form.elements.age.value), reads = form.elements.reads.value, sib = form.elements.sib.value;
    const adults = [...form.querySelectorAll('[name="adults"]:checked')].map(input => input.value);
    const problems = [
      [!nick, '아이를 부를 이름을 적어 주세요.', $('nick')],
      [!age, '나이를 골라 주세요.', form.querySelector('[name="age"]')],
      [!reads, '글자를 읽을 수 있는지 골라 주세요.', form.querySelector('[name="reads"]')],
      [!adults.length, '함께 사는 어른을 한 명 이상 골라 주세요.', form.querySelector('[name="adults"]')],
      [!sib, '형제자매를 골라 주세요.', form.querySelector('[name="sib"]')]
    ].find(([bad]) => bad);
    if (problems) { $('setup-error').textContent = problems[1]; problems[2].focus(); return; }
    const values = { nick, age, reads: reads === 'yes', look: Number(form.elements.look.value) || 0, adults, sib,
      sibName: sib === 'none' ? '' : S.cleanName($('sib-name').value, '', 6) };
    let profile;
    if (editing) {
      profile = Object.assign(editing, values);
    } else {
      if (store.profiles.length >= 8) { $('setup-error').textContent = '아이는 8명까지 등록할 수 있어요.'; return; }
      profile = { id: 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...values, run: null, history: [] };
      store.profiles.push(profile);
    }
    if (!save()) { $('setup-error').textContent = '저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.'; return; }
    if (setupFrom === 'parent') openParent();
    else startPlay(profile, false);
  });

  /* ---------- 보호자 메뉴 ---------- */
  function describe(p) {
    const adults = p.adults.map(id => S.ADULTS[id]).join('·');
    const sib = p.sib === 'none' ? '외동' : p.sib === 'younger' ? `동생(${p.sibName || '동생'})` : (p.sibName || '형제');
    return `${p.age}살 · ${p.reads ? '글자 읽음' : '글자 아직'} · ${adults} · ${sib}`;
  }
  function openParent() {
    show('parent'); renderParent(); $('report').hidden = true; $('parent-title').focus?.();
  }
  function renderParent() {
    const box = $('parent-kids'); box.replaceChildren();
    if (!store.profiles.length) {
      const empty = document.createElement('p'); empty.className = 'help'; empty.textContent = '아직 등록한 아이가 없어요.';
      box.append(empty);
    }
    for (const p of store.profiles) {
      const row = document.createElement('div'); row.className = 'kid-row';
      const info = document.createElement('div');
      const name = document.createElement('b'); name.textContent = p.nick;
      const line = document.createElement('span'); line.textContent = describe(p);
      info.append(name, line);
      const actions = document.createElement('div'); actions.className = 'kid-actions';
      const button = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary'; b.textContent = text; b.addEventListener('click', () => fn(b)); actions.append(b); return b; };
      button('기록 보기', () => renderReport(p));
      button('정보 바꾸기', () => openSetup(p, 'parent'));
      button('삭제', b => {
        if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = '정말 삭제할까요?'; b.classList.add('danger'); return; }
        store.profiles = store.profiles.filter(item => item !== p); save(); renderParent(); $('report').hidden = true;
      });
      row.append(avatarCanvas(p.look, 52), info, actions);
      box.append(row);
    }
  }
  function renderReport(p) {
    const body = $('report-body'); body.replaceChildren();
    $('report-title').textContent = `${p.nick}의 이야기 기록`;
    if (p.run) {
      const note = document.createElement('p'); note.className = 'help';
      note.textContent = `지금 ‘${S.MOMENTS[p.run.m].title}’ 장면까지 진행했어요. 하루를 마치면 기록이 정리돼요.`;
      body.append(note);
    }
    if (!p.history.length) {
      const none = document.createElement('p'); none.className = 'help'; none.textContent = '아직 마친 하루가 없어요.';
      body.append(none);
    }
    [...p.history].reverse().slice(0, 5).forEach((entry, index) => {
      const details = document.createElement('details'); details.className = 'day'; details.open = index === 0;
      const summary = document.createElement('summary');
      const date = new Date(entry.at);
      const leaves = Object.values(entry.leaves || {}).reduce((a, b) => a + (Number(b) || 0), 0);
      summary.textContent = `${Number.isFinite(date.getTime()) ? date.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }) : ''} · 토요일 아침 · 잎 ${leaves}장 · 처음부터 좋은 선택 ${entry.stars || 0}번`;
      details.append(summary);
      const list = document.createElement('ol'); list.className = 'report-list';
      for (const line of S.report(entry, p)) {
        const li = document.createElement('li'); li.className = line.good ? 'good' : 'learn';
        const head = document.createElement('p'); head.className = 'report-head';
        const kind = document.createElement('span'); kind.className = 'kind'; kind.dataset.kind = line.kindId; kind.textContent = line.kind;
        head.append(kind, ` ${line.place} · ${line.title}`);
        const first = document.createElement('p'); first.textContent = `처음 고른 것: ${line.first}`;
        const result = document.createElement('p'); result.className = 'report-result'; result.textContent = line.result;
        const tip = document.createElement('p'); tip.className = 'tip'; tip.textContent = `💬 ${line.tip}`;
        li.append(head, first, result, tip); list.append(li);
      }
      details.append(list); body.append(details);
    });
    $('report').hidden = false; $('report').scrollIntoView({ behavior: data?.reducedMotion?.() ? 'auto' : 'smooth', block: 'start' });
  }
  $('parent-close').addEventListener('click', backToStart);
  $('add-kid').addEventListener('click', () => openSetup(null, 'parent'));

  /* ---------- 놀이 ---------- */
  let P = null, run = null, level = 'little', ctx = null, world = null, M = null;
  let stepIdx = -1, curStep = null, inRepair = false, picked = null, tried = new Set(), sceneText = '', sceneShown = false;
  let resultNext = null, guideTimer = 0, goText = '', playToken = 0;
  const simple = () => level === 'little' || !P.reads;
  const roleId = role => role === 'adult' ? ctx.adultId : role === 'adult2' ? ctx.adult2Id : role;

  function startPlay(profile, resume) {
    P = profile; playToken++;
    if (!resume || !P.run) P.run = S.newRun();
    run = clone(P.run); level = S.band(P); ctx = S.cast(P);
    show('play'); refreshVoiceUI();
    $('stage').classList.toggle('reader', !!P.reads);
    // Simple screen for young children and non-readers: one short line, big pictures; the voice tells the rest.
    $('stage').classList.toggle('simple', simple());
    if (!world) world = Wd.create($('map'), { onArrive, onObject, onPerson });
    const look = Wd.LOOKS[P.look] || Wd.LOOKS[0];
    const people = [{ id: 'me', me: true, look: P.look, label: ctx.me }];
    for (const id of new Set([ctx.adultId, ctx.adult2Id])) people.push({ id, kind: id, label: S.ADULTS[id], skin: look.skin });
    people.push({ id: 'sib', kind: ctx.sibKind, label: ctx.sib, skin: look.skin });
    world.setCast(people);
    if (/[?&]debug\b/.test(location.search)) window.__ssuk = { world, run: () => run };
    world.start(); syncInsets();
    beginMoment(true);
  }

  // A young child may simply stop: after a quiet while, say the one line again and wiggle what to press.
  let idleTimer = 0;
  function nudgeLater(nudge, ms = 15000) {
    clearTimeout(idleTimer);
    const token = playToken, moment = M;
    idleTimer = setTimeout(() => {
      if (token !== playToken || moment !== M || $('screen-play').hidden) return;
      nudge(); nudgeLater(nudge, ms * 1.6);
    }, ms);
  }
  function wiggle(el) { if (!el) return; el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); }

  function setGuide(text, hint = '') {
    $('guide-text').textContent = text;
    $('guide').hidden = !text;
    $('guide-text').dataset.hint = hint;
  }
  function updateLeaves(pop) {
    $('leaf-count').textContent = String(Object.values(run.leaves).reduce((a, b) => a + b, 0));
    if (pop) { const el = $('leaf-count').parentElement; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  }
  function refreshMoods() { world.mood('sib', run.flags.hurt && !run.flags.apologized ? 'sad' : null); }

  function beginMoment(initial) {
    M = S.MOMENTS[run.m];
    P.run = clone(run); save(); // a checkpoint: leaving mid-scene resumes from the start of this scene
    $('clock-time').textContent = M.time; $('clock-place').textContent = M.place;
    updateLeaves(false);
    world.setProps(S.propsAt(run));
    for (const [id, spot] of Object.entries(S.castAt(run.m, ctx))) initial ? world.place(id, spot) : world.walk(id, spot);
    if (initial) world.place('me', run.m ? S.MOMENTS[run.m - 1].spot : M.spot);
    world.setFocus(null); world.setGoal(null); hideSheet(); refreshMoods();
    if (M.auto) {
      world.lock(true); $('go-next').hidden = true; setGuide('');
      const token = playToken;
      setTimeout(() => { if (token === playToken && !$('screen-play').hidden) arrive(); }, initial ? 900 : 500);
      return;
    }
    goText = S.fill(M.go, ctx);
    world.lock(false);
    setGuide(goText, '반짝이는 곳을 누르면 걸어가요');
    $('go-next').textContent = `👣 ${M.place}${S.josa(M.place, '로')} 가기`;
    $('go-next').hidden = false;
    speak(goText);
    world.setGoal(M.spot);
    nudgeLater(() => { if (!$('go-next').hidden) { speak(goText, false); wiggle($('go-next')); } });
  }
  $('go-next').addEventListener('click', () => { if (M && !M.auto) world.walkMe(M.spot); });

  function onArrive(spot) {
    if (!M || spot !== M.spot || !$('sheet').hidden || M.auto) return;
    arrive();
  }
  function onObject(id) {
    if (!$('sheet').hidden || !S.OBJECT_LINES[id]) return;
    const line = S.OBJECT_LINES[id];
    setGuide(line); speak(line, false);
    clearTimeout(guideTimer);
    guideTimer = setTimeout(() => { if ($('sheet').hidden && goText) setGuide(goText, '반짝이는 곳을 누르면 걸어가요'); }, 6000);
  }
  function onPerson(id) {
    if (!$('sheet').hidden) return;
    const line = S.fill(S.PERSON_LINES[id === 'sib' ? 'sib' : 'adult'], ctx);
    world.emote(id, id === 'sib' && run.flags.hurt && !run.flags.apologized ? '😞' : '😊', 1.8);
    setGuide(line); speak(line, false);
    clearTimeout(guideTimer);
    guideTimer = setTimeout(() => { if ($('sheet').hidden && goText) setGuide(goText, '반짝이는 곳을 누르면 걸어가요'); }, 5000);
  }

  function arrive() {
    clearTimeout(guideTimer);
    world.setGoal(null); world.lock(true); $('go-next').hidden = true; setGuide('');
    world.setFocus(M.spot);
    sceneText = S.fill(S.pick(M.arrive, run, level), ctx); sceneShown = false;
    if (M.onArrive) {
      const token = playToken, moment = M, effect = M.onArrive;
      setTimeout(() => {
        // Skip it if play stopped or the child already moved on to the next scene.
        if (token !== playToken || M !== moment) return;
        if (effect.prop) { Object.assign(run.props, effect.prop); world.setProps(S.propsAt(run)); }
        if (effect.emote) world.emote(roleId(effect.emote.who), effect.emote.e, 3);
      }, 1100);
    }
    stepIdx = -1;
    $('sheet').hidden = false; syncInsets();
    nextStep();
  }

  function nextStep() {
    stepIdx = S.nextStepIndex(M, run, level, stepIdx);
    if (stepIdx < 0) { endMoment(); return; }
    tried = new Set();
    showStep(M.steps[stepIdx], false);
  }

  function showStep(step, repair) {
    curStep = step; inRepair = repair; picked = null;
    $('sheet-kind').textContent = S.KINDS[step.kind].label; $('sheet-kind').dataset.kind = step.kind;
    $('sheet-title').textContent = repair ? '다시 해 볼까?' : step.title;
    const ask = S.fill(repair ? step.repair.ask : S.pick(step.ask, run, level), ctx);
    const shortAsk = S.fill((repair ? step.repair.askShort : step.askShort) || '', ctx);
    const showScene = !sceneShown;
    sceneShown = true;
    // The scene is always read aloud; on the simple screen the picture and the voice carry it instead of a paragraph.
    $('sheet-scene').textContent = showScene ? sceneText : '';
    $('sheet-scene').hidden = !showScene || simple();
    $('sheet-ask').textContent = simple() && shortAsk ? shortAsk : ask;
    renderChoices(repair ? step.repair.choices : S.choicesFor(step, level));
    $('ask-box').hidden = false; $('result').hidden = true; $('confirm').hidden = true;
    $('sheet').dataset.state = 'ask';
    syncInsets();
    $('sheet-title').focus({ preventScroll: true });
    nudgeLater(() => { if ($('sheet').dataset.state !== 'ask') return;
      if (picked) wiggle($('confirm')); // chose a picture but has not pressed "이걸로 할래요"
      else { speak(simple() && shortAsk ? shortAsk : ask, false); wiggle($('choices')); }
    });
    // Simple screen: one sentence of scene, then the short question. Readers hear the whole story.
    const sceneVoice = simple() ? (M.arriveShort ? S.fill(M.arriveShort, ctx) : S.brief(sceneText)) : sceneText;
    speak([showScene ? sceneVoice : '', simple() && shortAsk ? shortAsk : ask].filter(Boolean).join(' '));
  }

  function renderChoices(list) {
    const box = $('choices'); box.replaceChildren();
    box.dataset.count = String(list.length);
    for (const choice of list) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'choice';
      button.dataset.id = choice.id;
      const pic = document.createElement('span'); pic.className = 'pic'; pic.setAttribute('aria-hidden', 'true'); pic.textContent = choice.icon;
      const label = document.createElement('span'); label.className = 'label';
      label.textContent = S.fill(!simple() && choice.text ? choice.text : choice.short, ctx);
      button.append(pic, label);
      if (tried.has(choice.id)) {
        button.classList.add('tried');
        const note = document.createElement('span'); note.className = 'tried-note'; note.textContent = '아까 골랐어요';
        button.append(note);
      }
      button.addEventListener('click', () => onPick(choice, button));
      box.append(button);
    }
  }

  function onPick(choice, button) {
    if (!P.reads && picked !== choice) {
      picked = choice;
      for (const b of $('choices').children) b.classList.toggle('picked', b === button);
      $('confirm').hidden = false;
      speak(S.fill(simple() ? choice.short : choice.text || choice.short, ctx), false);
      return;
    }
    commit(choice);
  }
  $('confirm').addEventListener('click', () => { if (picked) commit(picked); });

  function commit(choice) {
    hush(); $('confirm').hidden = true;
    const out = S.choose(run, curStep, choice, { repair: inRepair });
    const say = S.fill(choice.say, ctx);
    if (choice.emote) world.emote(roleId(choice.emote.who), choice.emote.e, 3.2);
    world.setProps(S.propsAt(run));
    refreshMoods();
    if (out.type === 'feel') {
      world.emote('me', choice.icon, 3); updateLeaves(true);
      showResult(say, '', 'feel', nextStep, choice);
    } else if (out.type === 'good') {
      world.pose('me', 'hop'); updateLeaves(true);
      if (choice.move) world.walk('me', choice.move);
      if (choice.come) world.walk(roleId(choice.come.who), choice.come.to);
      const why = curStep.why || '';
      if (choice.breath) breathe(() => showResult(say, why, 'good', nextStep, choice));
      else showResult(say, why, 'good', nextStep, choice);
    } else if (out.type === 'stop') {
      tried.add(choice.id);
      world.pose('me', 'wobble', 1); world.emote('me', '⚠️', 3);
      $('freeze').hidden = false; $('map').classList.add('frozen');
      showResult(say, '', 'stop', () => {
        $('freeze').hidden = true; $('map').classList.remove('frozen');
        showStep(curStep, inRepair);
      }, choice);
    } else {
      showResult(say, '', 'carry', () => (out.repair ? showStep(curStep, true) : nextStep()), choice);
    }
  }

  const FACE = { good: '⭐', stop: '✋', carry: '💭', feel: '💗' };
  function showResult(text, why, type, next, choice) {
    nudgeLater(() => { if (!$('result-next').hidden) wiggle($('result-next')); }, 12000);
    $('ask-box').hidden = true; $('result').hidden = false; $('breath').hidden = true;
    $('sheet').dataset.state = type;
    const easy = simple();
    // Simple screen: a big picture of what happened and one sentence; the voice adds the one-line reason.
    $('result-face').textContent = type === 'stop' ? FACE.stop : `${choice?.icon || ''} ${FACE[type] || ''}`.trim();
    if (easy) { text = S.brief(text); why = S.brief(why); }
    $('result-text').textContent = text;
    $('result-why').hidden = !why || easy; $('result-why').textContent = why ? '💡 ' + why : '';
    const button = $('result-next');
    button.hidden = false;
    button.textContent = type === 'stop' ? '다시 골라 볼까?' : '다음';
    resultNext = next;
    syncInsets();
    button.focus({ preventScroll: true });
    speak([easy && type === 'stop' ? '잠깐 멈춤!' : '', text, why].filter(Boolean).join(' '));
  }
  $('result-next').addEventListener('click', () => { const next = resultNext; resultNext = null; hush(); next?.(); });
  $('replay').addEventListener('click', () => speak(lastSpoken, false));

  /* 화가 났을 때 몸으로 진정하는 연습: 꽃 냄새 맡기(들이쉬기) → 촛불 끄기(내쉬기) × 3 */
  let breathTimer = 0, breathToken = 0;
  function stopBreath() { breathToken++; clearTimeout(breathTimer); $('breath').hidden = true; }
  function breathe(done) {
    const token = ++breathToken;
    $('ask-box').hidden = true; $('result').hidden = false; $('sheet').dataset.state = 'breath';
    $('result-face').textContent = '🌸';
    $('result-text').textContent = simple() ? '숨을 크게 쉬어 봐요.' : '먼저 숨을 크게 쉬어 볼까? 동그라미를 따라 해 봐요.';
    $('result-why').hidden = true; $('result-next').hidden = true; $('breath').hidden = false;
    syncInsets();
    const ball = $('breath-ball');
    let count = 0, phase = 'in';
    const tick = () => {
      if (token !== breathToken) return;
      if (phase === 'in') {
        count++;
        ball.dataset.phase = 'in'; $('breath-icon').textContent = '🌸'; $('breath-label').textContent = '꽃 냄새 맡기';
        $('breath-count').textContent = `${count} / 3`;
        speak(count === 1 && !simple() ? '먼저 숨을 크게 쉬어 볼까? 꽃 냄새를 맡듯이 코로 들이쉬어요.' : '꽃 냄새 맡기', false);
        phase = 'out';
      } else {
        ball.dataset.phase = 'out'; $('breath-icon').textContent = '🕯️'; $('breath-label').textContent = '촛불 끄기, 후~';
        speak(simple() ? '후~' : '촛불을 끄듯이 후 하고 내쉬어요', false);
        phase = 'in';
        if (count >= 3) { breathTimer = setTimeout(() => { if (token === breathToken) { $('breath').hidden = true; done(); } }, 3200); return; }
      }
      breathTimer = setTimeout(tick, count === 1 && phase === 'out' ? 4200 : 3200);
    };
    ball.onclick = () => { clearTimeout(breathTimer); tick(); };
    tick();
  }

  function hideSheet() {
    clearTimeout(idleTimer);
    $('sheet').hidden = true; $('freeze').hidden = true; $('map').classList.remove('frozen');
    stopBreath(); syncInsets();
  }

  function endMoment() {
    hideSheet(); world.setFocus(null);
    const after = M.after ? S.fill(M.after, ctx) : '';
    run.m++;
    if (run.m >= S.MOMENTS.length) { finishDay(after); return; }
    beginMoment(false);
  }

  function finishDay(after) {
    const entry = S.finish(run, P);
    P.history = [...P.history, entry].slice(-20);
    P.run = null; save();
    const token = playToken;
    setGuide(after || '오늘 아침 이야기가 모두 끝났어요!');
    world.lock(true); world.emote('me', '🎉', 3); world.pose('me', 'hop', 1.2);
    speak(after).then(() => setTimeout(() => { if (token === playToken) renderSummary(entry); }, 600));
  }

  function renderSummary(entry) {
    show('summary');
    $('summary-lead').textContent = `${ctx.me}${S.josa(ctx.me, '아')}, 오늘 아침을 멋지게 보냈어요! 쑥쑥 잎이 ${Object.values(entry.leaves).reduce((a, b) => a + b, 0)}장 자랐어요.`;
    const row = $('leaf-row'); row.replaceChildren();
    for (const [key, label] of Object.entries(S.LEAVES)) {
      const item = document.createElement('div'); item.className = 'leaf-item'; item.dataset.kind = key;
      const count = document.createElement('b'); count.textContent = String(entry.leaves[key] || 0);
      const name = document.createElement('span'); name.textContent = label;
      item.append('🌿', count, name); row.append(item);
    }
    const star = document.createElement('div'); star.className = 'leaf-item star';
    const count = document.createElement('b'); count.textContent = String(entry.stars);
    const name = document.createElement('span'); name.textContent = '처음부터 척척';
    star.append('⭐', count, name); row.append(star);
    const list = $('done-list'); list.replaceChildren();
    for (const item of S.summary(run, P)) {
      const li = document.createElement('li');
      const icon = document.createElement('span'); icon.setAttribute('aria-hidden', 'true'); icon.textContent = item.icon;
      const kind = document.createElement('span'); kind.className = 'kind'; kind.dataset.kind = item.kindId; kind.textContent = item.kind;
      li.append(icon, kind, ' ', item.text); list.append(li);
    }
    $('summary-title').focus();
    speak(simple() ? `${ctx.me}${S.josa(ctx.me, '아')}, 잘했어요! 잎이 ${Object.values(entry.leaves).reduce((a, b) => a + b, 0)}장 자랐어요.`
      : `${$('summary-lead').textContent} 다음에는 현관 밖 아파트 단지 이야기가 열려요.`);
  }
  $('again').addEventListener('click', () => startPlay(P, false));
  $('to-start').addEventListener('click', backToStart);

  function backToStart() { playToken++; renderStart(); show('start'); }
  $('pause').addEventListener('click', () => {
    playToken++; hush(); stopBreath();
    data?.announce?.(`${M?.place || ''} 장면부터 이어서 할 수 있어요.`);
    backToStart();
  });
  $('voice-toggle').addEventListener('click', () => {
    store.voice = store.voice === false; save(); refreshVoiceUI();
    if (store.voice === false) hush();
    else if (!voice()) data?.announce?.('기기에 설치된 한국어 목소리를 찾지 못했어요.');
  });

  /* The map keeps the current place visible beside or above the scene card. */
  function syncInsets() {
    if (!world) return;
    const stage = $('stage').getBoundingClientRect(), sheet = $('sheet');
    let right = 0, bottom = 0;
    if (!sheet.hidden) {
      const r = sheet.getBoundingClientRect();
      if (r.left > stage.left + stage.width * .35) right = stage.right - r.left + 8;
      else bottom = stage.bottom - r.top + 8;
    }
    world.setInsets({ right, bottom });
  }
  if ('ResizeObserver' in window) new ResizeObserver(syncInsets).observe($('sheet'));
  window.addEventListener('resize', syncInsets);

  window.addEventListener('keydown', event => {
    if ($('screen-play').hidden || event.defaultPrevented) return;
    if (event.key === 'Escape' && !$('gate').open) $('pause').click();
  });

  renderStart(); refreshVoiceUI(); show('start');
})();
