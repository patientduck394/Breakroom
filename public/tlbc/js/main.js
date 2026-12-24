/* Bootstrap: load the save, apply offline progress, wire sounds to game events, run the loops. */
(() => {
  const M = (LBC.main = {});
  const E = LBC.engine, A = LBC.audio, UI = LBC.ui, Ev = LBC.events, N = LBC.network, bus = LBC.bus, Save = LBC.save;
  const TICK_MS = 100;
  const OFFLINE_THRESHOLD = 30; // seconds: a longer gap (sleeping laptop) is treated as time away
  let lastTick = performance.now();

  M.save = () => Save.write(E.state());

  M.replaceState = (next) => {
    E.setState(next);
    UI.quietTabs();
    Ev.reset();
    N.deselect();
    applyDisplay();
    UI.renderMute();
    UI.showTab('cells');
    M.save();
  };
  M.hardReset = () => {
    Save.wipe();
    const fresh = Save.defaultState();
    fresh.settings = { ...E.state().settings };
    M.replaceState(fresh);
  };

  function applyDisplay() {
    const st = E.state().settings;
    const prefersCalm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.classList.toggle('calm', st.reduceMotion || prefersCalm);
  }

  function wireFeedback() {
    bus.on('click', () => A.click());
    bus.on('buyCell', ({ auto }) => { if (!auto) A.buy(); });
    bus.on('upgrade', ({ auto }) => { if (!auto) A.upgrade(); });
    bus.on('research', () => A.research());
    bus.on('pathway', ({ active }) => A.connect(active));
    bus.on('milestone', () => A.unlock());
    bus.on('perk', () => A.upgrade());
    bus.on('prestige', () => A.prestige());
    bus.on('bubble', () => A.good());
    bus.on('event', ({ good, auto }) => { if (good && !auto) A.upgrade(); else if (!good) A.bad(); });
    bus.on('error', () => A.error());
    // Browsers only allow sound after a user gesture.
    const unlockAudio = () => { A.init(); };
    window.addEventListener('pointerdown', unlockAudio, { capture: true });
    window.addEventListener('keydown', unlockAudio, { capture: true });
  }

  function keyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat || UI.modalOpen()) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select', 'button'].includes(tag)) return;
      if (e.code === 'Space') { e.preventDefault(); E.click(); }
    });
  }

  function loop() {
    const now = performance.now();
    let dt = (now - lastTick) / 1000;
    lastTick = now;
    if (dt <= 0) return;
    if (dt > OFFLINE_THRESHOLD) {
      // The tab was frozen (sleep, suspended tab): pay it out like offline time.
      const r = E.applyOffline(dt);
      UI.welcomeBack(r);
      dt = TICK_MS / 1000;
    }
    // background tabs tick once a second; split long steps so automation stays smooth
    while (dt > 0) {
      const step = Math.min(dt, 0.25);
      E.tick(step);
      Ev.update(step);
      dt -= step;
    }
    UI.update();
  }

  function start(hotData) {
    let { state, status } = Save.read();
    // A live republish hands back the running state; prefer it if it is newer than storage.
    if (hotData && hotData.version) {
      try {
        const hs = Save.sanitize(hotData);
        if (status === 'new' || hs.lastSave >= state.lastSave) { state = hs; status = 'loaded'; }
      } catch (e) { /* ignore broken snapshot */ }
    }
    E.setState(state);
    applyDisplay();
    UI.init();
    N.init(document.getElementById('brain'));
    Ev.init(document.getElementById('bubbles'));
    wireFeedback();
    keyboard();
    UI.showTab('cells');

    if (status === 'corrupt') UI.toast('Your save could not be read, so a fresh brain cell has started. The damaged save was set aside.', 'warn');
    if (status === 'backup') UI.toast('Your latest save was damaged. Restored the most recent backup.', 'warn');
    if (!Save.available) UI.toast('Storage is blocked in this browser: progress will not be kept after closing. Export from Settings to keep it.', 'warn');

    const away = (Date.now() - state.lastSave) / 1000;
    if (status !== 'new' && away > OFFLINE_THRESHOLD) UI.welcomeBack(E.applyOffline(away));

    UI.update(true);
    setInterval(loop, TICK_MS);
    setInterval(M.save, 10000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) M.save(); });
    window.addEventListener('pagehide', M.save);
    window.addEventListener('beforeunload', M.save);
    if (window.claude && window.claude.hot) window.claude.hot.snapshot(() => { E.state().lastSave = Date.now(); return E.state(); });
    M.save();
  }

  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start);
  else start(hot && hot.data ? hot.data : null);
})();
