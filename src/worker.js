// Breakroom: the hidden games zone at breakroom.radii-office.com.
// This Worker does three jobs: sign in with Phosphor (same pattern as Mango), keep each player's saves on their account, and hand out the static pages with strict headers.
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (msg, status = 400) => { throw new HttpError(status, msg); };

const HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'strict-transport-security': 'max-age=31536000',
  'x-robots-tag': 'noindex, nofollow',
};
const withHeaders = (res, extra = {}) => { const r = new Response(res.body, res); for (const k in HEADERS) r.headers.set(k, HEADERS[k]); for (const k in extra) r.headers.set(k, extra[k]); return r; };
const json = (obj, status = 200, headers = {}) => withHeaders(new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }), headers);
const cookie = (url, token, maxAge) => `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` + (url.protocol === 'https:' ? '; Secure' : '');

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, display TEXT NOT NULL, created INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS saves (user_id INTEGER NOT NULL, game TEXT NOT NULL, save TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user_id, game))',
  'CREATE TABLE IF NOT EXISTS hits (key TEXT NOT NULL, window INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (key, window))',
];
let ready = false;
async function setup(env) { if (ready) return; await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))); ready = true; }
const first = (env, sql, ...a) => env.DB.prepare(sql).bind(...a).first();
const run = (env, sql, ...a) => env.DB.prepare(sql).bind(...a).run();

async function rate(env, key, limit, windowSec) {
  const now = Math.floor(Date.now() / 1000), w = Math.floor(now / windowSec) * windowSec;
  const r = await first(env, 'INSERT INTO hits(key,window,n) VALUES(?,?,1) ON CONFLICT(key,window) DO UPDATE SET n=n+1 RETURNING n', key, w);
  if (r.n > limit) bad('Whoa, that is a lot! Wait a little and try again!', 429);
  if (Math.random() < 0.02) await run(env, 'DELETE FROM hits WHERE window < ?', now - 86400);
}
const allowList = (env) => String(env.ALLOWED || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
const isAllowed = (env, name) => { const l = allowList(env); return !l.length || l.includes(String(name).toLowerCase()); };

async function whoami(env, req) {
  const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.get('cookie') || '');
  if (!m) return null;
  const row = await first(env, 'SELECT u.id, u.username, u.display, s.expires FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=?', await sha256(m[1]));
  if (!row || row.expires < Date.now() || !isAllowed(env, row.username)) return null;
  return row;
}
async function readJson(req, limit) {
  const text = await req.text();
  if (text.length > limit) bad('That is too big to send at once!', 413);
  try { return JSON.parse(text || '{}'); } catch (e) { return bad('That did not make sense!'); }
}

async function api(req, env, url) {
  await setup(env);
  const seg = url.pathname.split('/').slice(2), method = req.method, ip = req.headers.get('cf-connecting-ip') || 'local';
  if (method !== 'GET' && method !== 'HEAD') {
    const o = req.headers.get('origin');
    if (o) { let ok = false; try { ok = new URL(o).host === url.host; } catch (e) { /* not a web address */ } if (!ok) bad('That request came from somewhere else!', 403); }
  }
  // sign in with Phosphor: the browser comes back with a one-time code, this server trades it for the Phosphor name. Passwords never come here.
  if (seg[0] === 'sso' && method === 'POST') {
    await rate(env, 'sso:' + ip, 20, 600);
    const code = String((await readJson(req, 2048)).code || '');
    if (!/^[0-9a-f]{64}$/.test(code)) bad('That sign-in code is not good!');
    let r;
    try { r = await fetch(String(env.PHOSPHOR_URL || 'https://phosphor.radii-office.com').replace(/\/$/, '') + '/api/sso/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: 'breakroom', code }) }); }
    catch (e) { bad('Could not reach Phosphor. Try again!', 502); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) bad(d.error || 'Phosphor did not accept that. Try signing in again!', 401);
    const name = String(d.username || '');
    if (!name) bad('Phosphor did not send a name!', 401);
    if (!isAllowed(env, name)) bad('Breakroom is invite only, and that Phosphor account is not on the list!', 403);
    const display = String(d.display || name).slice(0, 40);
    const row = await first(env, 'INSERT INTO users(username,display,created) VALUES(?,?,?) ON CONFLICT(username) DO UPDATE SET display=excluded.display RETURNING id', name, display, Date.now());
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    await run(env, 'INSERT INTO sessions(hash,user_id,expires) VALUES(?,?,?)', await sha256(token), row.id, Date.now() + 30 * 864e5);
    await run(env, 'DELETE FROM sessions WHERE expires<?', Date.now());
    return json({ ok: true }, 200, { 'set-cookie': cookie(url, token, 30 * 86400) });
  }
  if (seg[0] === 'logout' && method === 'POST') {
    const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.get('cookie') || '');
    if (m) await run(env, 'DELETE FROM sessions WHERE hash=?', await sha256(m[1]));
    return json({ ok: true }, 200, { 'set-cookie': cookie(url, '', 0) });
  }
  if (seg[0] === 'me' && method === 'GET') {
    const u = await whoami(env, req);
    return json({ me: u ? { username: u.username, display: u.display } : null, invite_only: allowList(env).length > 0 });
  }
  // each player's save, kept under their Phosphor account. The text is stored exactly as the game made it.
  if (seg[0] === 'save' && /^[a-z0-9]{2,20}$/.test(seg[1] || '') && !seg[2]) {
    const u = await whoami(env, req);
    if (!u) bad('Sign in first!', 401);
    const game = seg[1];
    if (method === 'GET') {
      const row = await first(env, 'SELECT save, updated FROM saves WHERE user_id=? AND game=?', u.id, game);
      if (!row) bad('No save yet!', 404);
      return json({ save: row.save, updatedAt: row.updated });
    }
    if (method === 'PUT') {
      await rate(env, 'save:' + u.id, 180, 60);
      const b = await readJson(req, 66 * 1024), save = b.save;
      if (typeof save !== 'string' || save.length < 8 || save.length > 64 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(save)) bad('That does not look like a save!', 400);
      // A game may say which version it last saw ("base", 0 for none). If the account has moved on since, nothing is overwritten and the newer save is sent back.
      if (b.base !== undefined) {
        const base = Number(b.base) || 0, at = Math.max(Date.now(), base + 1);
        const r = base
          ? await run(env, 'UPDATE saves SET save=?, updated=? WHERE user_id=? AND game=? AND updated=?', save, at, u.id, game, base)
          : await run(env, 'INSERT INTO saves(user_id,game,save,updated) VALUES(?,?,?,?) ON CONFLICT(user_id,game) DO NOTHING', u.id, game, save, at);
        if (r.meta.changes) return json({ ok: true, updatedAt: at });
        const row = await first(env, 'SELECT save, updated FROM saves WHERE user_id=? AND game=?', u.id, game);
        return json({ error: 'This save changed somewhere else!', save: row ? row.save : null, updatedAt: row ? row.updated : 0 }, 409);
      }
      const now = Date.now();
      await run(env, 'INSERT INTO saves(user_id,game,save,updated) VALUES(?,?,?,?) ON CONFLICT(user_id,game) DO UPDATE SET save=excluded.save, updated=excluded.updated', u.id, game, save, now);
      return json({ ok: true, updatedAt: now });
    }
  }
  return bad('There is nothing at that address!', 404);
}

// pages that stay open even when the allow list is on
const OPEN = new Set(['/signin', '/signin.html', '/breakroom.css', '/breakroom.js', '/robots.txt', '/favicon.svg']);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/api/')) return await api(req, env, url);
      if (req.method !== 'GET' && req.method !== 'HEAD') bad('That is not allowed!', 405);
      // /tlbc and /TLBC go to /tlbc/
      const parts = url.pathname.split('/');
      if (parts[1] && parts[1].toLowerCase() === 'tlbc' && (parts[1] !== 'tlbc' || (parts.length === 2))) { url.pathname = '/tlbc/' + parts.slice(2).join('/'); return withHeaders(Response.redirect(url.toString(), 301)); }
      // invite only: everything except the sign-in page needs a signed-in person on the list
      if (allowList(env).length && !OPEN.has(url.pathname)) {
        await setup(env);
        if (!(await whoami(env, req))) return withHeaders(Response.redirect(url.origin + '/signin', 302), { 'cache-control': 'no-store' });
      }
      const res = await env.ASSETS.fetch(req);
      return withHeaders(res, allowList(env).length ? { 'cache-control': 'private, no-store' } : {});
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      return json({ error: 'Something went wrong on our side. Try again!' }, 500);
    }
  },
};
