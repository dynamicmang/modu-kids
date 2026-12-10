(() => {
  'use strict';
  const appRoot = new URL('../', document.currentScript.src);
  const T = (ko, en) => (window.ModuData?.lang?.() === 'en' ? en : ko);
  // Games still being made show only when the site is opened on this computer, never on the published site.
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname))
    for (const item of document.querySelectorAll('[data-local-only]')) item.hidden = false;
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
    document.getElementById('musicBtn')?.setAttribute('aria-label', T('배경 음악 켜기 또는 끄기', 'Turn background music on or off'));
    document.getElementById('treeName')?.setAttribute('aria-label', T('트리 주인 이름', "Tree owner's name"));
  }
  const status = document.getElementById('offline-status');
  // A short status chip at the bottom of the main page; the dot colour tells the state at a glance.
  const setStatus = (state, text) => { if (!status) return; status.dataset.state = state; status.textContent = text; };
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

  let voiceGuide;
  for (const button of document.querySelectorAll('[data-voice-guide]')) {
    button.addEventListener('click', () => {
      if (!voiceGuide) {
        voiceGuide = document.createElement('dialog');
        voiceGuide.className = 'modu-leave modu-voice-guide';
        voiceGuide.setAttribute('aria-labelledby', 'voice-guide-title');
        voiceGuide.innerHTML = `<h2 id="voice-guide-title">${T('음성 설치 방법', 'How to install voices')}</h2>
          <label for="voice-device">${T('내 기기', 'My device')}</label>
          <select id="voice-device">
            <option value="">${T('기기 선택', 'Choose a device')}</option>
            <option value="ios">${T('아이폰 · 아이패드', 'iPhone · iPad')}</option>
            <option value="android">${T('안드로이드', 'Android')}</option>
            <option value="mac">${T('맥', 'Mac')}</option>
            <option value="windows">${T('윈도우', 'Windows')}</option>
          </select>
          <section data-voice-device="ios" hidden>
            <ol>
              <li><b>${T('설정 → 손쉬운 사용', 'Settings → Accessibility')}</b></li>
              <li><b>${T('읽기 및 말하기 → 음성', 'Read & Speak → Voices')}</b><small>${T('이전 버전에서는 ‘콘텐츠 말하기’', 'In older versions: ‘Spoken Content’')}</small></li>
              <li>${T('한국어 등 필요한 음성 받기', 'Download the voices you need, like English or Korean')}</li>
            </ol>
          </section>
          <section data-voice-device="android" hidden>
            <a class="modu-quiet" data-settings-link href="intent:#Intent;action=android.settings.ACCESSIBILITY_SETTINGS;package=com.android.settings;end" hidden>${T('접근성 설정 열기', 'Open accessibility settings')}</a>
            <ol>
              <li>${T('설정에서 ', 'In Settings, search for ')}<b>${T('텍스트 음성 변환', 'Text-to-speech')}</b>${T(' 검색', '')}</li>
              <li>${T('음성 항목 옆 톱니 → ', 'Tap the gear next to the voice → ')}<b>${T('음성 데이터 설치', 'Install voice data')}</b></li>
              <li>${T('한국어 등 필요한 언어 선택', 'Choose the languages you need, like English or Korean')}</li>
            </ol>
          </section>
          <section data-voice-device="mac" hidden>
            <ol>
              <li><b>${T('시스템 설정 → 손쉬운 사용', 'System Settings → Accessibility')}</b></li>
              <li><b>${T('읽기 및 말하기 → 시스템 음성', 'Read & Speak → System voice')}</b><small>${T('이전 버전에서는 ‘콘텐츠 말하기’', 'In older versions: ‘Spoken Content’')}</small></li>
              <li>${T('한국어 등 필요한 음성 받기', 'Download the voices you need, like English or Korean')}</li>
            </ol>
          </section>
          <section data-voice-device="windows" hidden>
            <a class="modu-quiet" data-settings-link href="ms-settings:speech" hidden>${T('음성 설정 열기', 'Open speech settings')}</a>
            <ol>
              <li><b>${T('설정 → 시간 및 언어 → 음성', 'Settings → Time & language → Speech')}</b></li>
              <li><b>${T('음성 추가', 'Add voices')}</b></li>
              <li>${T('한국어 등 필요한 음성 받기', 'Download the voices you need, like English or Korean')}</li>
            </ol>
          </section>
          <p data-voice-return hidden>${T('설치 뒤 모두키즈로 돌아오세요.', 'Come back to Modu Kids after installing.')}</p>
          <div><button type="button" autofocus>${T('닫기', 'Close')}</button></div>`;
        const { userAgent, maxTouchPoints } = navigator;
        const device = voiceGuide.querySelector('select');
        if (/Android/i.test(userAgent)) device.value = 'android';
        else if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)) device.value = 'ios';
        else if (/Windows/i.test(userAgent)) device.value = 'windows';
        else if (/Macintosh/i.test(userAgent)) device.value = 'mac';
        const currentDevice = device.value;
        const steps = voiceGuide.querySelectorAll('[data-voice-device]');
        const returnNote = voiceGuide.querySelector('[data-voice-return]');
        for (const section of steps) {
          const link = section.querySelector('[data-settings-link]');
          if (link && section.dataset.voiceDevice === currentDevice) {
            link.hidden = currentDevice === 'android' && !/Chrome\//i.test(userAgent);
          }
        }
        const showSteps = () => {
          for (const section of steps) section.hidden = section.dataset.voiceDevice !== device.value;
          returnNote.hidden = !device.value;
        };
        device.addEventListener('change', showSteps);
        showSteps();
        document.body.append(voiceGuide);
        voiceGuide.querySelector('button').addEventListener('click', () => voiceGuide.close());
      }
      if (!voiceGuide.open) voiceGuide.showModal();
    });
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
    setStatus('', T('웹 주소로 열면 오프라인에서도 놀 수 있어요', 'Open it from its web address to play offline'));
    return;
  }

  const refreshStatus = () => {
    if (!status) return;
    const channel = new MessageChannel();
    channel.port1.onmessage = ({ data }) => {
      if (!data?.ready) setStatus('busy', T('오프라인 놀이 준비 중 · 인터넷을 켜 두세요', 'Getting offline play ready · Stay online'));
      else if (navigator.onLine) setStatus('ready', T('오프라인에서도 놀 수 있어요', 'Plays offline too'));
      else setStatus('offline', T('지금은 오프라인 · 저장된 놀이로 놀아요', 'Offline now · Playing saved games'));
      channel.port1.close();
    };
    navigator.serviceWorker.ready.then(registration => registration.active?.postMessage({ type: 'OFFLINE_STATUS' }, [channel.port2]));
  };
  setStatus('busy', T('오프라인 놀이 준비 중…', 'Getting offline play ready…'));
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
    setStatus('error', T('오프라인 준비를 못 했어요 · 인터넷을 확인하고 다시 열어 주세요', "Couldn't get offline play ready · Check the internet and reopen"));
  });
  window.addEventListener('online', refreshStatus);
  window.addEventListener('offline', refreshStatus);
  navigator.serviceWorker.addEventListener('controllerchange', refreshStatus);
})();
