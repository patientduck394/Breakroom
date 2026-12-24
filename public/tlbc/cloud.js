// Breakroom cloud saves for The Last Brain Cell. This file is the only thing added next to the game: it never changes the game's own code.
// Signed in: the account's save and this browser's save are compared, the one further along wins, and the latest save is uploaded every minute.
(() => {
  'use strict';
  const API = '/api/save/tlbc', PHOSPHOR_SSO = 'https://phosphor.radii-office.com/sso.html?app=breakroom', BACKUP = 'breakroom.tlbc.localBackup';
  let me = null, ready = false, lastSent = '', timer = 0;
  const L = () => window.LBC;
  const note = (text, link) => {
    let el = document.getElementById('br-note');
    if (!el) {
      el = document.createElement('div'); el.id = 'br-note'; el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:9999;background:#111d22;color:#e8f1f2;border:2px solid #6fd6c8;border-radius:99px;padding:8px 16px;font:700 14px Nunito,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.5);display:flex;gap:10px;align-items:center;max-width:92vw';
      document.body.append(el);
    }
    el.replaceChildren(document.createTextNode(text));
    if (link) { const a = document.createElement('a'); a.href = link.href; a.textContent = link.text; a.style.cssText = 'color:#ffd166'; a.addEventListener('click', () => { try { sessionStorage.setItem('br_return', location.pathname); } catch (e) { /* none */ } }); el.append(a); }
    return el;
  };
  const toast = (text) => { const el = note(text); clearTimeout(toast.t); toast.t = setTimeout(() => { if (me) el.remove(); else note('Sign in with Phosphor to keep your brain safe. ', { href: PHOSPHOR_SSO, text: 'Sign in' }); }, 4000); };
  const ok = () => !!(L() && L().engine && L().save && L().main && L().engine.state());
  const waitGame = () => new Promise((res) => { const t = setInterval(() => { if (ok()) { clearInterval(t); res(); } }, 100); });
  const current = () => L().save.exportString(L().engine.state());
  async function upload(keep) {
    if (!me || !ready || !ok()) return;
    let s; try { s = current(); } catch (e) { return; }
    if (s === lastSent) return;
    try { const r = await fetch(API, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ save: s }), keepalive: !!keep }); if (r.ok) lastSent = s; } catch (e) { /* offline: the local save is the truth, try again later */ }
  }
  const further = (a, b) => (a.lifetimeTotal !== b.lifetimeTotal ? a.lifetimeTotal > b.lifetimeTotal : (a.lastSave || 0) > (b.lastSave || 0));
  async function reconcile() {
    await waitGame();
    let cloud = null;
    try {
      const r = await fetch(API);
      if (r.status === 404) cloud = null;
      else if (r.ok) { const d = await r.json(); try { cloud = { str: d.save, state: L().save.importString(d.save) }; } catch (e) { cloud = null; } }
      else return;                                 // not reachable right now: stay quiet, play locally
    } catch (e) { return; }
    const local = L().engine.state();
    if (cloud && further(cloud.state, local)) {
      try { localStorage.setItem(BACKUP, current()); } catch (e) { /* storage full is fine */ }   // the browser's own progress is kept as a spare copy
      L().main.replaceState(cloud.state); lastSent = cloud.str; toast('Loaded your cloud save.');
    }
    ready = true; await upload(false);
  }
  const signedOutNote = () => note('Sign in with Phosphor to keep your brain safe. ', { href: PHOSPHOR_SSO, text: 'Sign in' });
  (async () => {
    try { const d = await (await fetch('/api/me')).json(); me = d.me; } catch (e) { return; }
    if (!me) { await waitGame(); signedOutNote(); return; }
    const out = document.createElement('button'); out.textContent = 'Sign out';
    out.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:9998;background:#111d22;color:#8fa6ab;border:1px solid #33464d;border-radius:99px;padding:5px 12px;font:700 12px Nunito,system-ui,sans-serif;cursor:pointer';
    out.title = 'Signed in as ' + me.display; out.textContent = me.display + ' · Sign out';
    out.addEventListener('click', async () => { await upload(false); try { await fetch('/api/logout', { method: 'POST' }); } catch (e) { /* ignore */ } location.reload(); });
    document.body.append(out);
    reconcile();
    timer = setInterval(() => upload(false), 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') upload(true); });
    addEventListener('pagehide', () => upload(true));
  })();
})();
