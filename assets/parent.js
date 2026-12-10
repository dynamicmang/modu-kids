(() => {
  'use strict';
  const data = window.ModuData;
  const T = data.t;
  const $ = id => document.getElementById(id);
  const inputs = document.querySelectorAll('[data-setting]');
  function syncSettings() { for (const input of inputs) input.checked = data.settings()[input.dataset.setting]; }
  syncSettings();
  window.addEventListener('modu:settings', syncSettings);
  for (const input of inputs) input.addEventListener('change', () => {
    try { data.setSetting(input.dataset.setting, input.checked); $('settings-status').textContent = T('저장했어요. 모든 놀이에 적용돼요.', 'Saved. This applies to every game.'); }
    catch { syncSettings(); $('settings-status').textContent = T('설정을 저장하지 못했어요. 기기의 저장 공간과 브라우저 설정을 확인해 주세요.', 'Couldn\'t save the setting. Please check the device\'s storage and browser settings.'); }
  });
  // Language: the globe button in the header and the select in the grown-ups menu.
  // Switching reloads the page, then puts focus back where the choice was made.
  const REOPEN = 'modu-kids:reopen-language';
  function switchLanguage(value, from) {
    if (value === data.languageChoice()) return true;
    try { data.setLanguage(value); } catch { return false; }
    try { sessionStorage.setItem(REOPEN, from); } catch { /* Focus return is optional. */ }
    location.reload();
    return true;
  }
  const language = $('language-select');
  if (language) {
    language.value = data.languageChoice();
    language.addEventListener('change', () => {
      if (!switchLanguage(language.value, 'parent')) {
        language.value = data.languageChoice();
        $('settings-status').textContent = T('설정을 저장하지 못했어요. 기기의 저장 공간과 브라우저 설정을 확인해 주세요.', "Couldn't save the setting. Please check the device's storage and browser settings.");
      }
    });
  }
  const langOpen = $('lang-open'), langMenu = $('lang-menu');
  if (langOpen && langMenu) {
    const items = [...langMenu.querySelectorAll('[data-lang]')];
    for (const item of items) item.setAttribute('aria-pressed', String(item.dataset.lang === data.languageChoice()));
    const setOpen = (open, focusButton) => {
      langMenu.hidden = !open; langOpen.setAttribute('aria-expanded', String(open));
      if (open) (items.find(item => item.getAttribute('aria-pressed') === 'true') || items[0]).focus();
      else if (focusButton) langOpen.focus();
    };
    langOpen.addEventListener('click', () => setOpen(langMenu.hidden));
    langMenu.addEventListener('click', event => {
      const item = event.target.closest('[data-lang]');
      if (!item) return;
      if (item.dataset.lang === data.languageChoice()) { setOpen(false, true); return; }
      if (!switchLanguage(item.dataset.lang, 'header')) { setOpen(false, true); }
    });
    langMenu.addEventListener('keydown', event => {
      const at = items.indexOf(document.activeElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !langMenu.hidden) setOpen(false, true); });
    document.addEventListener('pointerdown', event => { if (!langMenu.hidden && !event.target.closest('.lang-switch')) setOpen(false); });
    langMenu.addEventListener('focusout', event => { if (!langMenu.hidden && !event.relatedTarget?.closest?.('.lang-switch')) setOpen(false); });
  }
  // After a switch the page reloads; bring back the place the language was chosen.
  try {
    const from = sessionStorage.getItem(REOPEN);
    sessionStorage.removeItem(REOPEN);
    if (from === 'parent') { $('parent-guide')?.showModal(); language?.focus(); }
    else if (from === 'header') langOpen?.focus();
  } catch { /* Optional. */ }
  let pending = null;
  let reading = 0;
  function cancelRestore() {
    reading++; pending = null; $('restore-preview').hidden = true; $('import-records').value = '';
  }
  function download(file) {
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url;
    link.download = T('모두키즈-놀이기록-', 'modu-kids-records-') + file.createdAt.slice(0, 10) + '.json';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  $('export-records').addEventListener('click', () => {
    try {
      const file = data.snapshot();
      if (!Object.keys(file.records).length) { $('records-status').textContent = T('아직 저장된 놀이 기록이 없어요. 놀이를 한 뒤 다시 저장해 주세요.', 'There are no play records yet. Play a game, then save again.'); return; }
      download(file);
      $('records-status').textContent = T('기록 파일 저장을 요청했어요. 기기의 다운로드 또는 파일 앱에서 확인해 주세요. 이름과 그림이 포함될 수 있으니 보호자가 보관해 주세요.', 'The record file is downloading. Look in Downloads or the Files app. It may include names and drawings, so a grown-up should keep it safe.');
    } catch { $('records-status').textContent = T('기록 파일을 만들지 못했어요. 브라우저의 저장 권한을 확인해 주세요.', 'Couldn\'t make the record file. Please check the browser\'s download permission.'); }
  });
  $('choose-records').addEventListener('click', () => { cancelRestore(); $('records-status').textContent = ''; $('import-records').click(); });
  $('import-records').addEventListener('change', async event => {
    const file = event.target.files?.[0]; const token = ++reading;
    pending = null; $('restore-preview').hidden = true;
    if (!file) return;
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error(T('기록 파일이 너무 커요.', 'The record file is too large.'));
      const content = await file.text();
      if (token !== reading) return;
      pending = data.validate(content);
      const names = [];
      if (pending.records['banjjak-tree-v1']) names.push(T('반짝반짝 트리', 'Twinkle Tree'));
      if (pending.records.yogijogi || pending.records['yogijogi-art']) names.push(T('요기조기', 'Peekaboo Spots'));
      if (Object.keys(pending.records).some(key => key.startsWith('gj-'))) names.push(T('글자 놀이터', 'Letter Playground'));
      $('restore-description').textContent = T('', 'Saved ') + new Date(pending.createdAt).toLocaleString(T('ko-KR', 'en-US')) + T('에 저장한 기록 · ', ' · ') + (names.join(', ') || T('화면 설정', 'Display setting'));
      $('restore-preview').hidden = false;
      $('records-status').textContent = T('파일을 확인했어요. 내용을 확인한 뒤 복원해 주세요.', 'File checked. Look it over, then restore.');
      $('confirm-restore').focus();
    } catch (error) {
      if (token !== reading) return;
      pending = null; $('records-status').textContent = error.message || T('기록 파일을 읽지 못했어요.', 'Couldn\'t read the record file.');
    }
  });
  $('cancel-restore').addEventListener('click', () => { cancelRestore(); $('records-status').textContent = T('복원을 취소했어요. 현재 기록은 그대로예요.', 'Restore canceled. Your current records are unchanged.'); $('choose-records').focus(); });
  $('parent-guide').addEventListener('close', cancelRestore);
  $('confirm-restore').addEventListener('click', async () => {
    if (!pending) return;
    const file = pending;
    $('confirm-restore').disabled = true;
    try {
      // Prevent an open game from saving its old in-memory state over restored records.
      if (navigator.serviceWorker?.controller) {
        const result = await window.ModuUpdates.message(navigator.serviceWorker.controller, 'CHECK_PLAYING');
        if (result.playing) throw new Error(T('다른 창에 열린 놀이를 닫은 뒤 다시 복원해 주세요.', 'Close games open in other windows, then restore again.'));
      }
      if (pending !== file) return;
      data.restore(file); cancelRestore();
      $('records-status').textContent = T('복원했어요. 놀이를 열면 가져온 기록을 만날 수 있어요.', 'Restored! Open a game to find the records.');
      $('choose-records').focus();
    } catch (error) { $('records-status').textContent = error.message || T('복원하지 못했어요. 잠시 후 다시 시도해 주세요.', 'Couldn\'t restore. Please try again in a moment.'); }
    finally { $('confirm-restore').disabled = false; }
  });
})();
