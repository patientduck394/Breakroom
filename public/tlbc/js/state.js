/* Game state: defaults, validation, persistence (localStorage + backup), import/export. */
(() => {
  const S = (LBC.save = {});
  const D = LBC.data;
  const KEY = 'lastBrainCell.save.v1';
  const BACKUP = KEY + '.backup';
  const VERSION = 1;

  S.defaultState = () => ({
    version: VERSION,
    bp: 0,
    runTotal: 0,        // Brainpower earned this run (drives milestones)
    lifetimeTotal: 0,
    insight: 0,
    insightTotal: 0,
    cells: Object.fromEntries(D.cells.map((c) => [c.id, 0])),
    upgrades: {},       // id -> level
    research: {},       // id -> true
    pathways: {},       // id -> { built, active }
    milestone: 0,
    bestMilestone: 0,
    perm: { eidetic: false, engram: false }, // permanent research flags
    auto: { clicker: true, upgrades: true, research: true, cells: Object.fromEntries(D.cells.map((c) => [c.id, true])) },
    effects: [],        // active timed events [{ id, left, total }]
    enlightenment: 0,   // unspent
    enlTotal: 0,        // earned ever
    perks: {},
    prestiges: 0,
    stats: {
      clicks: 0, eventsCaught: 0, crises: 0, fogsCleared: 0, cellsBought: 0, upgradesBought: 0,
      researchDone: 0, playTime: 0, runTime: 0, bestBps: 0, offlineEarned: 0,
    },
    settings: { master: 0.7, sfx: 0.8, music: 0.45, muted: false, reduceMotion: false, buyAmount: 1 },
    seenTabs: { cells: true },
    seenTutorial: false,
    lastSave: Date.now(),
    created: Date.now(),
  });

  // Merge saved data onto defaults, keeping only known keys with the right types.
  const merge = (def, saved) => {
    if (Array.isArray(def)) return Array.isArray(saved) ? saved : def;
    if (def && typeof def === 'object') {
      const out = {};
      const src = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
      for (const k of Object.keys(def)) out[k] = merge(def[k], src[k]);
      // open-ended maps (upgrades, research, pathways, perks, seenTabs) keep their extra keys
      return out;
    }
    if (typeof def === 'number') return typeof saved === 'number' && Number.isFinite(saved) && saved >= 0 ? saved : def;
    if (typeof def === 'boolean') return typeof saved === 'boolean' ? saved : def;
    return saved === undefined ? def : saved;
  };

  const cleanMap = (obj, valid, check) => {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    for (const [k, v] of Object.entries(obj)) if (valid[k] && check(v)) out[k] = v;
    return out;
  };

  S.sanitize = (raw) => {
    if (!raw || typeof raw !== 'object') throw new Error('Save is not an object');
    if (typeof raw.version !== 'number' || raw.version > VERSION) throw new Error('Unknown save version');
    const s = merge(S.defaultState(), raw);
    s.upgrades = cleanMap(raw.upgrades, D.upgradeById, (v) => Number.isInteger(v) && v >= 0);
    for (const id in s.upgrades) s.upgrades[id] = Math.min(s.upgrades[id], D.upgradeById[id].max);
    s.research = cleanMap(raw.research, D.researchById, (v) => v === true);
    s.perks = cleanMap(raw.perks, D.perkById, (v) => v === true);
    s.pathways = {};
    if (raw.pathways && typeof raw.pathways === 'object') {
      for (const [id, p] of Object.entries(raw.pathways)) {
        if (D.pathwayById[id] && p && p.built === true) s.pathways[id] = { built: true, active: p.active === true };
      }
    }
    s.effects = Array.isArray(raw.effects)
      ? raw.effects.filter((e) => e && D.events[e.id] && Number.isFinite(e.left) && e.left > 0)
        .map((e) => ({ id: e.id, left: Math.min(e.left, 120), total: Number.isFinite(e.total) ? e.total : e.left }))
      : [];
    s.seenTabs = raw.seenTabs && typeof raw.seenTabs === 'object' ? { ...raw.seenTabs, cells: true } : { cells: true };
    for (const c of D.cells) s.cells[c.id] = Math.floor(s.cells[c.id]);
    // the milestone can never be ahead of the Brainpower actually earned this run
    let earned = 0;
    while (earned < D.milestones.length - 1 && s.runTotal >= D.milestones[earned + 1].at) earned++;
    s.milestone = Math.min(Math.floor(s.milestone), earned);
    s.bestMilestone = Math.max(s.milestone, Math.min(Math.floor(s.bestMilestone), D.milestones.length - 1));
    if (![1, 10, 25, 'max'].includes(raw.settings && raw.settings.buyAmount)) s.settings.buyAmount = 1;
    else s.settings.buyAmount = raw.settings.buyAmount;
    for (const k of ['master', 'sfx', 'music']) s.settings[k] = Math.min(1, s.settings[k]);
    if (s.lastSave > Date.now()) s.lastSave = Date.now(); // clock went backwards: no free time
    return s;
  };

  const storage = (() => {
    try {
      const t = '__lbc_test__';
      localStorage.setItem(t, '1');
      localStorage.removeItem(t);
      return localStorage;
    } catch (e) { return null; }
  })();
  S.available = !!storage;

  let saveCount = 0;
  S.write = (state) => {
    state.lastSave = Date.now();
    if (!storage) return false;
    try {
      const json = JSON.stringify(state);
      if (++saveCount % 6 === 0) {
        const prev = storage.getItem(KEY);
        if (prev) storage.setItem(BACKUP, prev);
      }
      storage.setItem(KEY, json);
      return true;
    } catch (e) {
      console.warn('Save failed', e);
      return false;
    }
  };

  // Returns { state, status } where status is 'new' | 'loaded' | 'backup' | 'corrupt'
  S.read = () => {
    if (!storage) return { state: S.defaultState(), status: 'new' };
    const main = storage.getItem(KEY);
    if (!main) return { state: S.defaultState(), status: 'new' };
    try {
      return { state: S.sanitize(JSON.parse(main)), status: 'loaded' };
    } catch (e) {
      console.warn('Main save unreadable', e);
      try { storage.setItem(KEY + '.corrupt', main); } catch (_) { /* full */ }
      const bak = storage.getItem(BACKUP);
      if (bak) {
        try { return { state: S.sanitize(JSON.parse(bak)), status: 'backup' }; } catch (_) { /* fall through */ }
      }
      return { state: S.defaultState(), status: 'corrupt' };
    }
  };

  S.wipe = () => {
    if (!storage) return;
    try { storage.removeItem(KEY); storage.removeItem(BACKUP); } catch (e) { /* ignore */ }
  };

  S.exportString = (state) => btoa(unescape(encodeURIComponent(JSON.stringify(state))));
  S.importString = (str) => S.sanitize(JSON.parse(decodeURIComponent(escape(atob(str.trim())))));
})();
