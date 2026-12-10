(() => {
  'use strict';
  const SETTINGS = 'modu-kids:settings';
  const defaults = { music: true, effects: true, voice: true, reducedMotion: false };
  // GitHub Pages projects share an origin: never export unrelated localStorage keys.
  const recordKeys = ['banjjak-tree-v1', 'banjjak-lite', 'yogijogi', 'yogijogi-art',
    'gj-set', 'gj-mode', 'gj-seen', 'gj-stars', 'gj-soundok', 'ssukssuk'];
  const objectKeys = new Set(['banjjak-tree-v1', 'yogijogi', 'yogijogi-art', 'ssukssuk']);
  const read = (key, fallback) => {
    try { const raw = localStorage.getItem(key); return raw === null ? fallback : JSON.parse(raw); }
    catch { return fallback; }
  };
  function settings() {
    const saved = read(SETTINGS, {});
    return Object.fromEntries(Object.entries(defaults).map(([key, value]) =>
      [key, typeof saved?.[key] === 'boolean' ? saved[key] : value]));
  }
  function applySettings() {
    document.documentElement.dataset.moduReducedMotion = String(reducedMotion());
    if (!allowed('voice')) try { window.speechSynthesis?.cancel(); } catch { /* Optional API. */ }
    window.dispatchEvent(new CustomEvent('modu:settings'));
  }
  function allowed(key) { return settings()[key] !== false; }
  function localVoice(lang, preferredName) {
    if (typeof window.SpeechSynthesisUtterance !== 'function' || !window.speechSynthesis) return null;
    const locale = tag => (tag || '').replaceAll('_', '-').toLowerCase();
    const exactTag = locale(lang), language = exactTag.split('-')[0];
    try {
      const voices = window.speechSynthesis.getVoices().filter(voice =>
        voice.localService === true && locale(voice.lang).split('-')[0] === language);
      const exact = voices.filter(voice => locale(voice.lang) === exactTag);
      return exact.find(voice => voice.default) || exact.find(voice => preferredName?.test(voice.name)) || exact[0]
        || voices.find(voice => voice.default) || voices[0] || null;
    } catch { return null; }
  }
  function reducedMotion() {
    return settings().reducedMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  }
  function setSetting(key, value) {
    if (!Object.hasOwn(defaults, key) || typeof value !== 'boolean') throw new Error('설정을 확인해 주세요.');
    localStorage.setItem(SETTINGS, JSON.stringify({ ...settings(), [key]: value }));
    applySettings();
  }
  let messageTimer;
  let leaveDialog, leaveAction;
  function confirmLeave(action) {
    if (!leaveDialog) {
      leaveDialog = document.createElement('dialog'); leaveDialog.className = 'modu-leave';
      leaveDialog.setAttribute('aria-labelledby', 'modu-leave-title');
      leaveDialog.innerHTML = '<h2 id="modu-leave-title">처음으로 갈까요?</h2><p>지금 하던 놀이는 끝나요.</p><div><button type="button" data-leave="cancel" autofocus>계속 놀기</button><button type="button" data-leave="confirm">처음으로 가기</button></div>';
      document.body.append(leaveDialog);
      leaveDialog.querySelector('[data-leave="cancel"]').addEventListener('click', () => leaveDialog.close());
      leaveDialog.querySelector('[data-leave="confirm"]').addEventListener('click', () => {
        const next = leaveAction; leaveAction = null; leaveDialog.close(); next?.();
      });
      leaveDialog.addEventListener('close', () => {
        leaveAction = null;
        window.dispatchEvent(new CustomEvent('modu:leavechange', { detail: { open: false } }));
      });
    }
    if (leaveDialog.open) return;
    leaveAction = action; leaveDialog.showModal();
    window.dispatchEvent(new CustomEvent('modu:leavechange', { detail: { open: true } }));
  }
  function announce(text) {
    let message = document.getElementById('modu-message');
    if (!message) {
      message = document.createElement('div'); message.id = 'modu-message';
      message.className = 'modu-message'; message.setAttribute('role', 'status');
      document.body.append(message);
    }
    clearTimeout(messageTimer); message.hidden = false; message.textContent = text;
    messageTimer = setTimeout(() => { message.hidden = true; }, 3000);
  }
  function snapshot() {
    const records = {};
    for (const key of recordKeys) {
      const raw = localStorage.getItem(key);
      if (raw !== null) records[key] = raw;
    }
    return { format: 'modu-kids-records', schema: 1, createdAt: new Date().toISOString(), records };
  }
  const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  function safeValues(value, depth = 0) {
    if (depth > 32) throw new Error('파일의 기록 구조를 확인할 수 없어요.');
    if (typeof value === 'string') {
      // Records contain text and bitmap images, never executable markup.
      if (/<\/?[a-z][^>]*>|\bon\w+\s*=|(?:javascript:|data:(?!image\/(?:png|jpeg|webp);base64,))/i.test(value))
        throw new Error('지원하지 않는 내용이 들어 있는 파일이에요.');
    } else if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) {
        if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error('기록 파일을 확인해 주세요.');
        safeValues(item, depth + 1);
      }
    }
  }
  function validate(text) {
    if (typeof text !== 'string' || text.length > 16 * 1024 * 1024) throw new Error('기록 파일이 너무 커요.');
    let file;
    try { file = JSON.parse(text); } catch { throw new Error('모두키즈에서 저장한 JSON 기록 파일을 골라 주세요.'); }
    if (!plain(file) || file.format !== 'modu-kids-records' || file.schema !== 1 || !plain(file.records))
      throw new Error('지원하는 모두키즈 기록 파일이 아니에요.');
    if (typeof file.createdAt !== 'string' || !Number.isFinite(Date.parse(file.createdAt)))
      throw new Error('기록 파일의 날짜를 확인할 수 없어요.');
    const records = {};
    for (const [key, raw] of Object.entries(file.records)) {
      if (!recordKeys.includes(key) || typeof raw !== 'string') throw new Error('기록 파일에 알 수 없는 항목이 있어요.');
      let value;
      try { value = JSON.parse(raw); } catch { throw new Error('파일 안의 놀이 기록을 읽을 수 없어요.'); }
      safeValues(value);
      if (objectKeys.has(key) && !plain(value)) throw new Error('놀이 기록의 형식이 올바르지 않아요.');
      if (key === 'banjjak-tree-v1') {
        const kinds = {
          string: ['name', 'shape', 'color', 'topper', 'giftWish', 'bg', 'vday'],
          boolean: ['snow', 'garland', 'music', 'duo', 'rainbow'],
          number: ['giftMiss', 'giftReady', 'vxp', 'vdayN'],
          array: ['orns', 'unlocked', 'adventOpened', 'newKeys', 'friends', 'myFriends', 'props', 'album', 'rewardsSeen', 'wishes', 'stickers'],
          object: ['drawings', 'paint', 'game', 'fight', 'outfits', 'playDay', 'skill']
        };
        for (const [kind, keys] of Object.entries(kinds)) for (const field of keys) {
          if (!Object.hasOwn(value, field)) continue;
          const valid = kind === 'array' ? Array.isArray(value[field]) : kind === 'object' ? plain(value[field]) : typeof value[field] === kind;
          if (!valid) throw new Error('트리 기록의 형식이 올바르지 않아요.');
        }
        if (value.drawings && Object.values(value.drawings).some(image => typeof image !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/i.test(image)))
          throw new Error('트리 그림을 읽을 수 없어요.');
      }
      if (key === 'banjjak-lite' && value !== 0 && value !== 1) throw new Error('화면 설정을 읽을 수 없어요.');
      if (key === 'gj-seen' && (!Array.isArray(value) || value.length > 5000 || value.some(v => typeof v !== 'string')))
        throw new Error('학습 기록의 형식이 올바르지 않아요.');
      if (key === 'gj-stars' && (!Number.isSafeInteger(value) || value < 0)) throw new Error('별 기록의 형식이 올바르지 않아요.');
      if (key === 'gj-soundok' && typeof value !== 'boolean') throw new Error('음성 설정을 읽을 수 없어요.');
      if (key === 'gj-set' && !['con', 'vow', 'bat', 'abc', 'word', 'kword', 'bword'].includes(value))
        throw new Error('글자 설정을 읽을 수 없어요.');
      if (key === 'gj-mode' && !['card', 'quiz', 'trace'].includes(value)) throw new Error('놀이 설정을 읽을 수 없어요.');
      // 쑥쑥 마을 keeps child profiles; the game re-checks every field when it loads them.
      if (key === 'ssukssuk' && (value.schema !== 1 || !Array.isArray(value.profiles) || value.profiles.length > 8
        || value.profiles.some(profile => !plain(profile) || typeof profile.id !== 'string')))
        throw new Error('쑥쑥 마을 기록의 형식이 올바르지 않아요.');
      records[key] = raw;
    }
    if (!Object.keys(records).length) throw new Error('이 파일에는 복원할 놀이 기록이 없어요.');
    return { format: file.format, schema: file.schema, createdAt: file.createdAt, records };
  }
  function restore(file) {
    const verified = validate(JSON.stringify(file));
    const before = snapshot();
    try {
      // Remove only our own records, freeing space before restoring bitmap albums.
      for (const key of recordKeys) localStorage.removeItem(key);
      for (const [key, raw] of Object.entries(verified.records)) localStorage.setItem(key, raw);
    } catch (cause) {
      try {
        for (const key of recordKeys) localStorage.removeItem(key);
        for (const [key, raw] of Object.entries(before.records)) localStorage.setItem(key, raw);
      } catch { throw new Error('복원을 마치지 못했어요. 저장해 둔 현재 기록 파일을 보관하고 저장 공간을 확인해 주세요.'); }
      throw new Error('저장 공간이 부족하거나 저장할 수 없어 복원을 취소했어요. 기존 기록은 유지했어요.', { cause });
    }
    return verified;
  }
  window.ModuData = { settings, setSetting, allowed, localVoice, reducedMotion, announce, confirmLeave, snapshot, validate, restore };
  window.addEventListener('storage', event => { if (event.key === SETTINGS || event.key === null) applySettings(); });
  window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', applySettings);
  applySettings();
})();
