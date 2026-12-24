/* Shared helpers: number formatting, randomness, a tiny event bus. */
window.LBC = window.LBC || {};
(() => {
  const U = (LBC.util = {});
  const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

  // Readable numbers: 12, 3.4, 1.23K, 45.6M ... then scientific past decillions.
  U.fmt = (n, decimals = false) => {
    if (n === Infinity) return '∞';
    if (!Number.isFinite(n)) return '0';
    if (n < 0) return '-' + U.fmt(-n, decimals);
    if (n < 1000) {
      if (decimals && n % 1 !== 0) {
        if (n < 10) return (Math.floor(n * 100) / 100).toFixed(n < 1 ? 2 : 1);
        if (n < 100) return (Math.floor(n * 10) / 10).toFixed(1);
      }
      return Math.floor(n).toString();
    }
    const tier = Math.floor(Math.log10(n) / 3);
    if (tier < SUFFIX.length) {
      const v = n / 10 ** (tier * 3);
      const s = v < 10 ? (Math.floor(v * 100) / 100).toFixed(2)
        : v < 100 ? (Math.floor(v * 10) / 10).toFixed(1)
        : Math.floor(v).toString();
      return s + SUFFIX[tier];
    }
    return n.toExponential(2).replace('+', '');
  };

  // Costs round up so the label never promises something you cannot afford.
  U.fmtCost = (n) => (n < 1000 ? String(Math.ceil(n - 1e-9)) : U.fmt(n));
  U.fmtMult =(m) => (m >= 1000 ? 'x' + U.fmt(m) : 'x' + (Math.round(m * 100) / 100).toString());
  U.fmtPct = (p) => Math.round(p * 100) + '%';

  U.fmtTime = (sec) => {
    sec = Math.max(0, Math.floor(sec));
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (d) return `${d}d ${h}h`;
    if (h) return `${h}h ${m}m`;
    if (m) return `${m}m ${s}s`;
    return `${s}s`;
  };

  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.weighted = (items) => {
    const total = items.reduce((t, i) => t + i.weight, 0);
    let r = Math.random() * total;
    for (const i of items) if ((r -= i.weight) <= 0) return i;
    return items[items.length - 1];
  };

  U.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  U.el = (html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  };

  // Keyed list rendering that keeps DOM nodes stable (so clicks never get eaten by a re-render).
  U.syncList = (container, items, key, create, update) => {
    const map = container._nodes || (container._nodes = new Map());
    const seen = new Set();
    let prev = null;
    for (const item of items) {
      const k = key(item);
      seen.add(k);
      let node = map.get(k);
      if (!node) {
        node = create(item);
        map.set(k, node);
      }
      update(node, item);
      const want = prev ? prev.nextSibling : container.firstChild;
      if (want !== node) container.insertBefore(node, want);
      prev = node;
    }
    for (const [k, node] of map) if (!seen.has(k)) { node.remove(); map.delete(k); }
  };

  // Set text only when it changes (cheap per-frame updates).
  U.text = (node, value) => { if (node && node.textContent !== value) node.textContent = value; };
  U.toggle = (node, cls, on) => { if (node && node.classList.contains(cls) !== !!on) node.classList.toggle(cls, !!on); };

  const handlers = {};
  LBC.bus = {
    on(type, fn) { (handlers[type] || (handlers[type] = [])).push(fn); },
    emit(type, data) {
      for (const fn of handlers[type] || []) {
        try { fn(data); } catch (e) { console.error('[bus]', type, e); }
      }
    },
  };
})();
