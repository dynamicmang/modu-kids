(() => {
  'use strict';
  const RELEASE = '2026.12.10.22';
  const T = (ko, en) => (window.ModuData?.lang?.() === 'en' ? en : ko);
  const APPLY_LABEL = T('업데이트 적용', 'Update now');
  const $ = id => document.getElementById(id);
  let registration, applying = false, applyTimer;
  const status = text => { if ($('update-status')) $('update-status').textContent = text; };
  function message(worker, type) {
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => { channel.port1.close(); reject(new Error(T('확인을 마치지 못했어요. 잠시 후 다시 시도해 주세요.', 'Couldn\'t finish checking. Please try again in a moment.'))); }, 6000);
      channel.port1.onmessage = ({ data }) => { clearTimeout(timer); channel.port1.close(); resolve(data || {}); };
      try { worker.postMessage({ type }, [channel.port2]); }
      catch (error) { clearTimeout(timer); channel.port1.close(); reject(error); }
    });
  }
  function showReady() {
    if (!registration?.waiting) return false;
    $('update-note').hidden = false;
    status(T(`새 버전이 준비됐어요. 첫 화면의 ‘${APPLY_LABEL}’을 눌러 주세요.`, `A new version is ready. Press ‘${APPLY_LABEL}’ on the main page.`));
    return true;
  }
  function follow(worker) {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') showReady();
      if (worker.state === 'redundant') status(T('새 버전을 준비하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.', 'Couldn\'t get the new version ready. Please check the internet connection and try again.'));
    });
  }
  function setup(reg) {
    registration = reg;
    $('check-update').disabled = false;
    if (!showReady()) status(T('사용할 준비가 됐어요. 새 버전이 궁금하면 ‘업데이트 확인’을 눌러 주세요.', 'All set. To look for a new version, press ‘Check for updates’.'));
    follow(reg.installing);
    reg.addEventListener('updatefound', () => follow(reg.installing));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Only the home screen that requested an update reloads. Never reload a game.
      if (applying) { applying = false; clearTimeout(applyTimer); location.reload(); }
      else { $('update-note').hidden = true; status(T('새 버전이 적용됐어요. 다음에 여는 화면부터 반영돼요.', 'The new version is installed. You\'ll see it on the next page you open.')); }
    });
    const check = async () => {
      if (navigator.onLine === false) { status(T('인터넷에 연결한 뒤 다시 확인해 주세요.', 'Connect to the internet, then check again.')); return; }
      $('check-update').disabled = true; status(T('새 버전을 확인하고 있어요…', 'Checking for a new version…'));
      try {
        await reg.update();
        if (!showReady()) status(reg.installing ? T('새 버전을 준비하고 있어요. 준비가 끝나면 첫 화면에 알려드릴게요.', 'Getting the new version ready. We\'ll tell you on the main page when it\'s done.') : T('확인을 마쳤어요. 지금 받을 수 있는 새 버전이 없어요.', 'All checked. There is no new version right now.'));
      } catch { status(T('확인을 마치지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.', 'Couldn\'t finish checking. Please check the internet connection and try again.')); }
      finally { $('check-update').disabled = false; }
    };
    $('check-update').addEventListener('click', check);
    $('apply-update').addEventListener('click', async () => {
      if (applying) return;
      if (!reg.waiting) { $('update-note').hidden = true; await check(); return; }
      applying = true; $('apply-update').disabled = true; $('apply-update').textContent = T('업데이트 중…', 'Updating…');
      try {
        const result = await message(reg.waiting, 'APPLY_UPDATE');
        if (!result.accepted) throw new Error(result.playing ? T('다른 창에 열린 놀이를 닫은 뒤 다시 눌러 주세요.', 'Close games open in other windows, then press again.') : T('확인을 마치지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.', 'Couldn\'t finish checking. Please check the internet connection and try again.'));
        if (!applying) return;
        applyTimer = setTimeout(() => {
          applying = false; $('apply-update').disabled = false; $('apply-update').textContent = APPLY_LABEL;
          $('update-message').textContent = T('확인을 마치지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.', 'Couldn\'t finish checking. Please check the internet connection and try again.');
        }, 12000);
      } catch (error) {
        applying = false; $('apply-update').disabled = false; $('apply-update').textContent = APPLY_LABEL;
        $('update-message').textContent = error.message || T('확인을 마치지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.', 'Couldn\'t finish checking. Please check the internet connection and try again.');
      }
    });
    window.addEventListener('online', () => reg.update().catch(() => {}));
    window.addEventListener('pageshow', () => { showReady(); if (navigator.onLine !== false) reg.update().catch(() => {}); });
  }
  window.ModuUpdates = { setup, message, release: RELEASE };
  if ($('app-version')) $('app-version').textContent = T('현재 화면 버전 ', 'Current version ') + RELEASE;
  if ($('check-update')) {
    $('check-update').disabled = true;
    status(T('업데이트 기능을 준비하고 있어요. 웹주소로 접속한 상태에서 확인할 수 있어요.', 'Getting updates ready. You can check when the site is opened from its web address.'));
  }
})();
