(() => {
  'use strict';
  const appRoot = new URL('../', document.currentScript.src);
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

  let voiceGuide;
  for (const button of document.querySelectorAll('[data-voice-guide]')) {
    button.addEventListener('click', () => {
      if (!voiceGuide) {
        voiceGuide = document.createElement('dialog');
        voiceGuide.className = 'modu-leave modu-voice-guide';
        voiceGuide.setAttribute('aria-labelledby', 'voice-guide-title');
        voiceGuide.innerHTML = `<h2 id="voice-guide-title">음성 설치 방법</h2>
          <label for="voice-device">내 기기</label>
          <select id="voice-device">
            <option value="">기기 선택</option>
            <option value="ios">아이폰 · 아이패드</option>
            <option value="android">안드로이드</option>
            <option value="mac">맥</option>
            <option value="windows">윈도우</option>
          </select>
          <section data-voice-device="ios" hidden>
            <ol>
              <li><b>설정 → 손쉬운 사용</b></li>
              <li><b>읽기 및 말하기 → 음성</b><small>이전 버전에서는 ‘콘텐츠 말하기’</small></li>
              <li>한국어 등 필요한 음성 받기</li>
            </ol>
          </section>
          <section data-voice-device="android" hidden>
            <a class="modu-quiet" data-settings-link href="intent:#Intent;action=android.settings.ACCESSIBILITY_SETTINGS;package=com.android.settings;end" hidden>접근성 설정 열기</a>
            <ol>
              <li>설정에서 <b>텍스트 음성 변환</b> 검색</li>
              <li>음성 항목 옆 톱니 → <b>음성 데이터 설치</b></li>
              <li>한국어 등 필요한 언어 선택</li>
            </ol>
          </section>
          <section data-voice-device="mac" hidden>
            <ol>
              <li><b>시스템 설정 → 손쉬운 사용</b></li>
              <li><b>읽기 및 말하기 → 시스템 음성</b><small>이전 버전에서는 ‘콘텐츠 말하기’</small></li>
              <li>한국어 등 필요한 음성 받기</li>
            </ol>
          </section>
          <section data-voice-device="windows" hidden>
            <a class="modu-quiet" data-settings-link href="ms-settings:speech" hidden>음성 설정 열기</a>
            <ol>
              <li><b>설정 → 시간 및 언어 → 음성</b></li>
              <li><b>음성 추가</b></li>
              <li>한국어 등 필요한 음성 받기</li>
            </ol>
          </section>
          <p data-voice-return hidden>설치 뒤 모두키즈로 돌아오세요.</p>
          <div><button type="button" autofocus>닫기</button></div>`;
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
