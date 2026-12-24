// Breakroom: the "Sign in with Phosphor" corner, shared by every Breakroom page
(() => {
  const PHOSPHOR = 'https://phosphor.radii-office.com';
  const $ = (s) => document.querySelector(s);
  const post = (p, data) => fetch('/api' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data || {}) }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Something went wrong!'); return d; });
  window.Breakroom = { signInHref: () => PHOSPHOR + '/sso.html?app=breakroom', rememberReturn: () => { try { sessionStorage.setItem('br_return', location.pathname + location.search); } catch (e) { /* private mode */ } } };
  (async () => {
    const m = /^#code=([0-9a-f]{64})$/.exec(location.hash);
    let err = '';
    if (m) {
      history.replaceState(null, '', location.pathname + location.search);   // the code is used once and does not stay in the address bar
      try { await post('/sso', { code: m[1] }); } catch (e) { err = e.message; }
      let back = null; try { back = sessionStorage.getItem('br_return'); sessionStorage.removeItem('br_return'); } catch (e) { /* none */ }
      if (!err && back && /^\/[A-Za-z0-9/_.-]*$/.test(back) && back !== location.pathname) { location.replace(back); return; }
    }
    let me = null, inviteOnly = false;
    try { const d = await (await fetch('/api/me')).json(); me = d.me; inviteOnly = d.invite_only; } catch (e) { /* offline */ }
    const corner = $('#corner');
    if (corner) {
      corner.replaceChildren();
      if (me) {
        const out = document.createElement('button'); out.textContent = 'Sign out'; out.addEventListener('click', async () => { try { await post('/logout'); } catch (e) { /* ignore */ } location.href = '/'; });
        const b = document.createElement('b'); b.textContent = me.display;
        corner.append('Signed in as ', b, ' · ', out);
      } else {
        const a = document.createElement('a'); a.href = window.Breakroom.signInHref(); a.textContent = 'Sign in with Phosphor'; a.addEventListener('click', window.Breakroom.rememberReturn); corner.append(a);
      }
    }
    const e = $('#err'); if (e && err) e.textContent = err;
    const si = $('#signinbtn'); if (si) { si.href = window.Breakroom.signInHref(); si.addEventListener('click', window.Breakroom.rememberReturn); }
    if (me && location.pathname.startsWith('/signin')) location.replace('/');
    if (inviteOnly && !me && err === '' && !location.pathname.startsWith('/signin')) location.replace('/signin.html');
  })();
})();
