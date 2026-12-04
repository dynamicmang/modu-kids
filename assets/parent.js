(() => {
  'use strict';
  const data = window.ModuData;
  const $ = id => document.getElementById(id);
  const inputs = document.querySelectorAll('[data-setting]');
  function syncSettings() { for (const input of inputs) input.checked = data.settings()[input.dataset.setting]; }
  syncSettings();
  window.addEventListener('modu:settings', syncSettings);
  for (const input of inputs) input.addEventListener('change', () => {
    try { data.setSetting(input.dataset.setting, input.checked); $('settings-status').textContent = '저장했어요. 모든 놀이에 적용돼요.'; }
    catch { syncSettings(); $('settings-status').textContent = '설정을 저장하지 못했어요. 기기의 저장 공간과 브라우저 설정을 확인해 주세요.'; }
  });
  const recent = data.recent();
  if (recent) {
    $('recent-name').textContent = recent.name;
    $('recent-link').href = './' + recent.path;
    $('recent-play').hidden = false;
  }
  let pending = null;
  let reading = 0;
  function cancelRestore() {
    reading++; pending = null; $('restore-preview').hidden = true; $('import-records').value = '';
  }
  function download(file) {
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url;
    link.download = '모두키즈-놀이기록-' + file.createdAt.slice(0, 10) + '.json';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  $('export-records').addEventListener('click', () => {
    try {
      const file = data.snapshot();
      if (!Object.keys(file.records).length) { $('records-status').textContent = '아직 저장된 놀이 기록이 없어요. 놀이를 한 뒤 다시 저장해 주세요.'; return; }
      download(file);
      $('records-status').textContent = '기록 파일 저장을 요청했어요. 기기의 다운로드 또는 파일 앱에서 확인해 주세요. 이름과 그림이 포함될 수 있으니 보호자가 보관해 주세요.';
    } catch { $('records-status').textContent = '기록 파일을 만들지 못했어요. 브라우저의 저장 권한을 확인해 주세요.'; }
  });
  $('choose-records').addEventListener('click', () => { cancelRestore(); $('records-status').textContent = ''; $('import-records').click(); });
  $('import-records').addEventListener('change', async event => {
    const file = event.target.files?.[0]; const token = ++reading;
    pending = null; $('restore-preview').hidden = true;
    if (!file) return;
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error('기록 파일이 너무 커요.');
      const content = await file.text();
      if (token !== reading) return;
      pending = data.validate(content);
      const names = [];
      if (pending.records['banjjak-tree-v1']) names.push('반짝반짝 트리');
      if (pending.records.yogijogi || pending.records['yogijogi-art']) names.push('요기조기');
      if (Object.keys(pending.records).some(key => key.startsWith('gj-'))) names.push('글자 놀이터');
      $('restore-description').textContent = new Date(pending.createdAt).toLocaleString('ko-KR') + '에 저장한 기록 · ' + (names.join(', ') || '화면 설정');
      $('restore-preview').hidden = false;
      $('records-status').textContent = '파일을 확인했어요. 내용을 확인한 뒤 복원해 주세요.';
      $('confirm-restore').focus();
    } catch (error) {
      if (token !== reading) return;
      pending = null; $('records-status').textContent = error.message || '기록 파일을 읽지 못했어요.';
    }
  });
  $('cancel-restore').addEventListener('click', () => { cancelRestore(); $('records-status').textContent = '복원을 취소했어요. 현재 기록은 그대로예요.'; $('choose-records').focus(); });
  $('parent-guide').addEventListener('close', cancelRestore);
  $('confirm-restore').addEventListener('click', async () => {
    if (!pending) return;
    const file = pending;
    $('confirm-restore').disabled = true;
    try {
      // Prevent an open game from saving its old in-memory state over restored records.
      if (navigator.serviceWorker?.controller) {
        const result = await window.ModuUpdates.message(navigator.serviceWorker.controller, 'CHECK_PLAYING');
        if (result.playing) throw new Error('다른 창에 열린 놀이를 닫은 뒤 다시 복원해 주세요.');
      }
      if (pending !== file) return;
      data.restore(file); cancelRestore();
      $('records-status').textContent = '복원했어요. 놀이를 열면 가져온 기록을 만날 수 있어요.';
      $('choose-records').focus();
    } catch (error) { $('records-status').textContent = error.message || '복원하지 못했어요. 잠시 후 다시 시도해 주세요.'; }
    finally { $('confirm-restore').disabled = false; }
  });
})();
