// Breakroom cloud saves for DEAD CIRCUIT. Loaded before game.js, which calls start, changed and menu below. Without this file the game simply saves in the browser.
// Each of the game's four save files is kept on the account by itself, so two people playing different files never get in each other's way.
// Rule for everything here: progress is never thrown away. When one file was played in two places, both versions are kept.
(() => {
  'use strict';
  const FILES = 4, NAME_MAX = 14, API = (n) => '/api/save/deadcircuit' + n, PHOSPHOR_SSO = 'https://phosphor.radii-office.com/sso.html?app=breakroom';
  const SYNC = 'breakroom.deadcircuit.sync', STASH = (user) => 'breakroom.deadcircuit.files.' + user, SPARE = 'breakroom.deadcircuit.spare.';
  const slots = Array.from({ length: FILES }, (_, i) => i + 1);
  let game = null, save = null, me = null, synced = false, handedOver = false, busy = null, lastSync = 0, pumping = false, again = false, timer = 0, menu = null, state = 'start', message = null, messageT = 0;
  // what this browser and the account last agreed on: at[n] = { t: the account's version, h: everything in the file, p: only its progress }
  let S = { owner: null, at: {}, gone: {} };
  const held = {};   // files waiting for a free slot because both versions must be kept

  const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked: the account still has it */ } };
  const remember = () => put(SYNC, S);

  // ---- files as text
  const b64 = (text) => { const u = new TextEncoder().encode(text); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
  const portable = (d) => ({ ...d, settings: { difficulty: d.settings.difficulty } });   // volume, mouse and graphics belong to the computer, not to the player
  const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v));
  const hash = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  const whole = (d) => hash(canon(portable(d)));
  const progress = (d) => { const { played, at, seen, settings, ...rest } = d; return hash(canon(rest)); };   // time played alone is not a reason to call two files different
  const decode = (r) => {   // what the account sent: { t, file }, { t, gone } when it was deleted, or { t, junk } when it makes no sense
    try { const o = JSON.parse(unb64(r.save)); if (o && o.v === 1 && o.gone) return { t: r.updatedAt, gone: true }; const file = o && o.v === 1 && o.file && save.read(JSON.stringify(o.file)); if (file) return { t: r.updatedAt, file }; } catch (e) { /* not something this game wrote */ }
    return { t: r.updatedAt, junk: true };
  };
  /** Does file a already contain everything that is in file b? */
  const covers = (a, b) => { const all = (x, y) => y.every((q) => x.includes(q)); return a.unlocked >= b.unlocked && (a.finished || !b.finished) && a.played >= b.played && all(a.comps, b.comps) && all(a.secrets, b.secrets) && all(a.upgrades, b.upgrades) && all(Object.keys(a.best), Object.keys(b.best)) && (a.name === b.name || !b.name || /^File \d$/.test(b.name)); };
  const agree = (n, t) => { const d = save.peek(n); S.at[n] = d ? { t, h: whole(d), p: progress(d) } : { t }; delete S.gone[n]; delete held[n]; };
  const playing = () => handedOver && !['boot', 'menu'].includes(game.state);
  const label = (n) => { const d = save.peek(n); return (d && d.name) || 'File ' + n; };

  // ---- deciding, one file at a time
  /** Bring file n and the account's version r together. Returns 'local' when files here changed, 'clash' when both must be kept. */
  function settle(n, r, refused) {
    const d = save.peek(n), base = S.at[n], busyHere = n === save.slot && playing();
    if (d === false && r && r.file) { try { localStorage.setItem(SPARE + n, save.raw(n)); } catch (e) { /* a damaged file is worth little */ } }
    if (!r) { if (base) S.at[n] = {}; return ''; }                                        // nothing on the account: anything here will be uploaded
    const theirs = refused || !base || !base.t || r.t > base.t, mine = d ? !base || base.p !== progress(d) : !!S.gone[n];
    if (r.gone || r.junk) {
      if (r.gone && d && base && base.p && !mine && theirs && !busyHere) { save.setRaw(n, null); agree(n, r.t); return 'local'; }   // deleted on another computer, untouched here
      S.at[n] = d ? { ...(base || {}), t: r.t, h: '' } : { t: r.t }; if (!d) delete S.gone[n]; return '';
    }
    const take = () => { save.setRaw(n, JSON.stringify(r.file)); agree(n, r.t); return 'local'; };
    if (!d) { if (S.gone[n] && !theirs) return ''; return take(); }                       // deleted here goes up; new or changed there comes down
    if (progress(d) === progress(r.file)) { if (busyHere || d.played >= r.file.played) { S.at[n] = { t: r.t, h: whole(r.file), p: progress(d) }; delete held[n]; return ''; } return take(); }
    if (!theirs) return '';
    if (busyHere) { if (!mine) return ''; return covers(d, r.file) ? (S.at[n] = { ...base, t: r.t }, '') : 'clash'; }
    if (!mine || covers(r.file, d)) return take();
    if (covers(d, r.file)) { S.at[n] = { ...(base || {}), t: r.t }; return ''; }
    return 'clash';
  }
  /** One file, two histories: give the other one a slot of its own. */
  function split(n, r, remote) {
    const free = slots.find((q) => q !== n && save.peek(q) === null && (S.gone[q] || !(remote[q] && remote[q].file))); if (!free) { held[n] = true; return false; }
    const here = save.peek(n), stay = n === save.slot && playing(), move = stay ? r.file : here, name = (move.name || 'File ' + n).slice(0, NAME_MAX - 4).trim() + ' (2)';
    save.setRaw(free, JSON.stringify({ ...move, name })); S.at[free] = remote[free] ? { t: remote[free].t } : S.at[free] && S.at[free].t ? { t: S.at[free].t } : {}; delete S.gone[free]; delete held[n];
    if (stay) S.at[n] = { ...(S.at[n] || {}), t: r.t }; else { save.setRaw(n, JSON.stringify(r.file)); agree(n, r.t); }
    say(`${label(n)} was played in two places, so both are kept: the other one is now “${name}”.`, 12000); return true;
  }

  // ---- talking to the account
  const call = async (path, body, keepalive) => { const r = await fetch(path, body ? { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: !!keepalive } : { cache: 'no-store' }); return { status: r.status, ok: r.ok, data: await r.json().catch(() => ({})) }; };
  const parcel = (n) => { const d = save.peek(n); return { save: b64(JSON.stringify(d ? { v: 1, file: portable(d) } : { v: 1, gone: Date.now() })), base: (S.at[n] && S.at[n].t) || 0 }; };
  const dirty = (n) => { if (held[n]) return false; const d = save.peek(n); return d === false ? false : d ? !S.at[n] || S.at[n].h !== whole(d) : !!S.gone[n]; };
  const show = (s) => { state = s; render(); };

  /** Everything the account has, compared with everything here. */
  function sync() {
    return busy || (busy = (async () => {
      const who = await call('/api/me'); if (!who.ok) throw new Error('unreachable'); me = who.data.me;
      if (!me) { show('out'); return; }
      const user = me.username.toLowerCase();
      if (S.owner && S.owner !== user) {   // someone else signed in on this computer: put the first person's files away, and bring back this one's
        put(STASH(S.owner), { files: slots.map((n) => save.raw(n)), sync: S }); const mine = get(STASH(user)); slots.forEach((n) => save.setRaw(n, mine ? mine.files[n - 1] : null)); S = mine ? mine.sync : { owner: user, at: {}, gone: {} }; slots.forEach((n) => delete held[n]); arrived();
      }
      S.owner = user; remember();
      const got = await Promise.all(slots.map((n) => call(API(n)))), remote = {}; if (got.some((r) => !r.ok && r.status !== 404)) throw new Error('unreachable');
      got.forEach((r, i) => { remote[i + 1] = r.ok ? decode(r.data) : null; });
      const before = slots.filter((n) => save.peek(n)).length; let local = false; const clash = [];
      for (const n of slots) { const q = settle(n, remote[n]); if (q === 'local') local = true; if (q === 'clash') clash.push(n); }
      for (const n of clash) if (split(n, remote[n], remote)) local = true;
      synced = true; lastSync = Date.now(); remember(); if (local) { arrived(); if (!before && !message) say('Your files are here.', 5000); } show('ok'); pump();
    })().catch(() => show(me === null && !S.owner ? 'quiet' : 'offline')).finally(() => { busy = null; }));
  }
  const arrived = () => { if (handedOver && !playing()) game.filesArrived(); };

  /** Send up whatever changed here, one file after another. */
  async function pump() {
    if (!me || !synced) return; if (pumping) { again = true; return; } pumping = true; clearTimeout(timer);
    try {
      do {
        again = false;
        for (const n of slots) for (let tries = 0; tries < 3 && dirty(n); tries++) {
          const d = save.peek(n), h = d && whole(d), p = d && progress(d); show('saving'); const r = await call(API(n), parcel(n));
          if (r.ok) { S.at[n] = d ? { t: r.data.updatedAt, h, p } : { t: r.data.updatedAt }; if (!d && !save.peek(n)) delete S.gone[n]; remember(); }
          else if (r.status === 409) { const was = S.at[n] && S.at[n].t, o = r.data.save ? decode(r.data) : null, q = o ? settle(n, o, true) : (S.at[n] = {}, ''); if (q === 'clash') split(n, o, {}); remember(); if (q) arrived(); if (!q && S.at[n] && S.at[n].t === was) break; }
          else if (r.status === 401) { me = null; synced = false; show('out'); return; } else throw new Error('not saved');
        }
      } while (again); show('ok');
    } catch (e) { show('offline'); } finally { pumping = false; }
  }
  const leaving = () => { if (me && synced) for (const n of slots) if (dirty(n)) fetch(API(n), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parcel(n)), keepalive: true }).catch(() => {}); };

  // ---- the line in the corner of the menus
  let el = null;
  const say = (text, ms) => { clearTimeout(messageT); message = { text, ms }; messageT = 0; render(); };   // its time starts once someone can see it
  function render() {
    if (!el) { if (!document.body) return; el = document.createElement('div'); el.id = 'dc-cloud'; el.setAttribute('role', 'status'); el.style.cssText = "position:fixed;right:18px;bottom:16px;z-index:50;display:none;align-items:center;gap:12px;max-width:min(560px,92vw);padding:8px 14px;background:rgba(10,13,16,.92);border-left:4px solid #35e0ff;color:#ece7db;font:500 16px/1.35 'Saira Semi Condensed','Arial Narrow',sans-serif"; document.body.append(el); }
    const full = Object.keys(held).map(Number)[0], menuOpen = menu === 'main' || menu === 'files', on = (menuOpen || (menu === 'pause' && me)) && state !== 'start' && state !== 'quiet'; el.style.display = on ? 'flex' : 'none'; if (!on) return;
    if (message && !messageT) messageT = setTimeout(() => { message = null; render(); }, message.ms);
    const text = (message && message.text) || (full ? `${label(full)} was also played somewhere else. Delete a file you do not need, and both versions will be kept.` : state === 'out' ? 'Keep your files on every computer you play on.' : state === 'saving' ? 'Saving to your account' : state === 'offline' ? 'Cannot reach your account. Your files are safe on this computer and will be sent later.' : `Saved to your Phosphor account, ${me.display}`);
    el.style.borderLeftColor = full || state === 'offline' ? '#ff7a1c' : '#35e0ff'; const line = document.createElement('span'); line.textContent = text; el.replaceChildren(line);
    const link = (tag, label2, f) => { const b = document.createElement(tag); b.textContent = label2; b.style.cssText = 'all:unset;cursor:pointer;color:#35e0ff;font-weight:700;white-space:nowrap;padding:4px 2px'; b.addEventListener('click', f); b.addEventListener('focus', () => { b.style.outline = '2px solid #35e0ff'; }); b.addEventListener('blur', () => { b.style.outline = ''; }); el.append(b); return b; };
    if (state === 'out') link('a', 'Sign in with Phosphor', () => { try { sessionStorage.setItem('br_return', location.pathname); } catch (e) { /* private mode */ } }).href = PHOSPHOR_SSO;
    else if (me && menuOpen) link('button', 'Sign out', async () => { await pump(); try { await fetch('/api/logout', { method: 'POST' }); } catch (e) { /* offline */ } location.reload(); });
  }

  // ---- what the game calls
  window.DeadCircuitCloud = {
    /** While the game is loading. Resolves once the account's files are in place, or after a few seconds without an answer. */
    start(g) { game = g; save = g.save; S = { ...S, ...(get(SYNC) || {}) }; return Promise.race([sync(), new Promise((r) => setTimeout(r, 7000))]).then(() => { handedOver = true; }); },
    /** File n was written, or deleted. Someone who is not signed in cannot delete anything from an account. */
    changed(n, gone) { if (gone) { if (me) S.gone[n] = true; delete held[n]; } else delete S.gone[n]; remember(); if (gone && Object.keys(held).length) sync(); clearTimeout(timer); timer = setTimeout(pump, 1200); },
    /** A menu opened, or play began (null). The main menu is the safe moment to look for news from other computers. */
    menu(name) { menu = name; render(); if (name === 'main' && handedOver && Date.now() - lastSync > 15000) sync(); },
  };
  setInterval(() => { if (me && synced) pump(); else if (handedOver && state === 'offline' && menu === 'main') sync(); }, 60000); addEventListener('online', () => (synced ? pump() : handedOver && !playing() && sync()));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leaving(); }); addEventListener('pagehide', leaving);
})();
