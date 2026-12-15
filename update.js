/* Only the active tab reloads, and only when safe. No draft values are copied or stored here. */
(() => {
  const banner = document.getElementById('nyam-update-notice');
  const pageVersion = banner.dataset.version;
  let busy = 0;
  window.NyamUpdate = {
    fetch: async (...args) => {
      busy++;
      try { return await window.fetch(...args); }
      finally { busy--; }
    }
  };
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  const waitText = '새 버전이 준비됐어요. 하던 일을 마치고 홈으로 돌아오면 자동으로 새로고침할게요.';
  const soonText = '새 버전이 준비됐어요. 5초 뒤 자동으로 새로고침해요.';
  const activatingText = '새 버전으로 바꾸고 있어요.';
  const games = '#gyeongdan:not([hidden]),#mamarun:not([hidden]),#sinsupang:not([hidden]),#sinsumoa:not([hidden]),#bobble:not([hidden])';
  let reg, candidate, timer, activationTimer, activating = false, applying = false, checkedAt = 0;
  const activationTimeout = 12000;
  const checkPeriod = 30 * 60 * 1000;
  function rendered(el) { return !!(el && el.getClientRects().length && !el.closest('[hidden]')); }
  function inGame() { return window.YM_GAME_ACTIVE || [...document.querySelectorAll(games)].some(rendered); }
  function unsafe() {
    if (document.hidden || !document.hasFocus() || !navigator.onLine || inGame() || busy ||
        !document.querySelector('#screen-home.active')) return true;
    if ([...document.querySelectorAll('.modal,.sheet,[role="dialog"],#mp-memo-form,#nx-drawer')].some(rendered)) return true;
    // Leaving the fridge screen doesn't clear its unsaved field.
    if (document.getElementById('fridge-input')?.value ||
        document.querySelector('#mp-memo-form:not([hidden])')) return true;
    if ([...document.querySelectorAll('input, textarea, select, [contenteditable="true"]')].some(el => {
      if (!rendered(el) || el.disabled || el.readOnly) return false;
      if (el.isContentEditable) return Boolean(el.textContent);
      if (el.type === 'checkbox' || el.type === 'radio') return el.checked !== el.defaultChecked;
      if (el.tagName === 'SELECT') return [...el.options].some(opt => opt.selected !== opt.defaultSelected);
      return Boolean(el.value);
    })) return true;
    return Boolean(window.nyamAppUpdateBusy?.());
  }
  function show(message) {
    banner.hidden = inGame() || document.hidden;
    if (banner.textContent !== message) banner.textContent = message;
  }
  function stopCountdown() { if (timer) clearTimeout(timer); timer = null; }
  function canReload(version) {
    // Never repeatedly reload a stale HTML response for the same activated release.
    try { const key = 'nyam-reloaded:' + version; if (sessionStorage.getItem(key)) return false; sessionStorage.setItem(key, '1'); }
    catch { return false; }
    return true;
  }
  function evaluate() {
    if (!candidate || applying) return;
    if (unsafe()) { stopCountdown(); show(waitText); return; }
    if (activating) { show(activatingText); return; }
    if (reg.waiting === candidate.worker && candidate.worker.state === 'installed') {
      stopCountdown();
      activating = true;
      show(activatingText);
      try { candidate.worker.postMessage({type:'NYAM_ACTIVATE_UPDATE'}); }
      catch { activating = false; return; }
      activationTimer = setTimeout(() => { activating = false; inspect(); }, activationTimeout);
      return;
    }
    if (sw.controller !== candidate.worker || candidate.worker.state !== 'activated' || timer) return;
    show(soonText);
    timer = setTimeout(() => {
      timer = null;
      if (unsafe()) { evaluate(); return; }
      if (sw.controller !== candidate.worker || candidate.worker.state !== 'activated') { inspect(); return; }
      if (!canReload(candidate.version)) {
        applying = true;
        show('새 버전이 준비됐어요. 다음에 앱을 열면 적용돼요.');
        return;
      }
      applying = true;
      location.reload();
    }, 5000);
  }
  function inspect() {
    if (!reg) return;
    const worker = reg.waiting || sw.controller;
    if (!worker) return;
    const channel = new MessageChannel();
    let expiry = setTimeout(() => channel.port1.close(), 2000);
    channel.port1.onmessage = e => {
      clearTimeout(expiry);
      channel.port1.close();
      const version = e.data?.version;
      if (typeof version !== 'string' || version === pageVersion || worker !== (reg.waiting || sw.controller)) return;
      if (!candidate || candidate.worker !== worker || candidate.version !== version) {
        stopCountdown();
        candidate = {worker,version};
      }
      evaluate();
    };
    try { worker.postMessage({type:'NYAM_GET_VERSION'},[channel.port2]); }
    catch { clearTimeout(expiry); channel.port1.close(); }
  }
  function check() {
    evaluate();
    if (!reg || document.hidden || !navigator.onLine || Date.now()-checkedAt < checkPeriod) return;
    checkedAt = Date.now();
    reg.update().then(inspect).catch(() => {});
  }
  function watch(worker) {
    if (!worker) return;
    worker.addEventListener('statechange', inspect);
  }
  sw.addEventListener('controllerchange', () => {
    if (activationTimer) clearTimeout(activationTimer);
    stopCountdown(); candidate = null; activating = false; inspect();
  });
  sw.register('sw.js', {updateViaCache:'none'}).then(r => {
    reg = r;
    reg.addEventListener('updatefound', () => watch(reg.installing));
    watch(reg.installing);
    inspect();
    check();
  }).catch(() => {});
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
  window.addEventListener('online', check);
  for (const event of ['input','change','focusin','focusout','pointerdown','keydown']) {
    document.addEventListener(event, () => queueMicrotask(evaluate), true);
  }
  // Also pick up programmatic saves, dialogs, and game closure without poking game code.
  setInterval(evaluate, 400);
  setInterval(check, checkPeriod);
})();
