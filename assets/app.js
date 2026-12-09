(() => {
  'use strict';
  const appRoot = new URL('../', document.currentScript.src);
  const denisLink = document.getElementById('denis-link');
  if (denisLink && location.hash === '#denis') {
    location.replace(denisLink.href);
    return;
  }
  // Scope the shared responsive rules without changing each standalone game's markup.
  const game = document.getElementById('treeName') ? 'tree'
    : document.getElementById('set-con') ? 'language'
    : document.getElementById('soundBtn') && document.getElementById('start') ? 'yogijogi' : '';
  if (game) document.body.dataset.moduGame = game;
  if (game === 'tree') {
    document.getElementById('musicBtn')?.setAttribute('aria-label', '배경 음악 켜기 또는 끄기');
    document.getElementById('treeName')?.setAttribute('aria-label', '트리 주인 이름');
  }
  const status = document.getElementById('offline-status');
  let deferredInstall;
  const installButton = document.getElementById('install-app');
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const guideButton = document.getElementById('guide-open');
  if (standalone() && guideButton) guideButton.hidden = true;

  for (const [buttonId, dialogId] of [['guide-open', 'install-guide'], ['parent-open', 'parent-guide']]) {
    const button = document.getElementById(buttonId);
    const dialog = document.getElementById(dialogId);
    if (!button || !dialog) continue;
    button.addEventListener('click', () => dialog.showModal());
    dialog.querySelector('.close-dialog').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    }});
  }

  window.addEventListener('beforeinstallprompt', event => {
    if (!installButton) return;
    event.preventDefault();
    deferredInstall = event;
    installButton.hidden = false;
  });
  installButton?.addEventListener('click', async () => {
    if (!deferredInstall) return;
    const prompt = deferredInstall;
    deferredInstall = null;
    installButton.hidden = true;
    try { await prompt.prompt(); await prompt.userChoice; } catch { /* Browser menu remains available. */ }
  });
  window.addEventListener('appinstalled', () => {
    deferredInstall = null;
    if (installButton) installButton.hidden = true;
    if (guideButton) guideButton.hidden = true;
    document.getElementById('install-guide')?.close();
  });

  if (!('serviceWorker' in navigator) || !window.isSecureContext || location.protocol === 'file:') {
    if (status) status.textContent = '웹주소로 접속하면 홈 화면에 추가하고 오프라인 놀이를 준비할 수 있어요.';
    return;
  }

  const refreshStatus = () => {
    if (!status) return;
    const channel = new MessageChannel();
    channel.port1.onmessage = ({ data }) => {
      status.textContent = data?.ready
        ? (navigator.onLine ? '오프라인 놀이 준비 완료 · 인터넷이 없어도 다시 만나요!' : '지금은 오프라인 · 저장된 놀이를 즐겨요!')
        : '오프라인 놀이를 준비하고 있어요. 인터넷 연결을 유지해 주세요.';
      channel.port1.close();
    };
    navigator.serviceWorker.ready.then(registration => registration.active?.postMessage({ type: 'OFFLINE_STATUS' }, [channel.port2]));
  };
  if (status) status.textContent = '오프라인 놀이를 준비하고 있어요…';
  (async () => {
    // Retire only the old tree worker belonging to this app, never another site's worker.
    const legacyScope = new URL('xmas-tree/', appRoot).href;
    const legacyScript = new URL('xmas-tree/sw.js', appRoot).href;
    for (const registration of await navigator.serviceWorker.getRegistrations()) {
      const worker = registration.active || registration.waiting || registration.installing;
      if (registration.scope === legacyScope && worker?.scriptURL === legacyScript) await registration.unregister();
    }
    const registration = await navigator.serviceWorker.register(new URL('sw.js', appRoot), {
      scope: appRoot.href, updateViaCache: 'none'
    });
    await navigator.serviceWorker.ready;
    refreshStatus();
    if (document.getElementById('check-update')) window.ModuUpdates?.setup(registration);
    // Check on each visit; never interrupt a game with an automatic page reload.
    registration.update().catch(() => {});
  })().catch(() => {
    if (status) status.textContent = '오프라인 준비를 마치지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.';
  });
  window.addEventListener('online', refreshStatus);
  window.addEventListener('offline', refreshStatus);
  navigator.serviceWorker.addEventListener('controllerchange', refreshStatus);
})();
