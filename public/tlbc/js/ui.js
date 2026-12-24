/* DOM interface: top bar, tabs and panels, toasts, modals, banners, ticker, hints. */
(() => {
  const UI = (LBC.ui = {});
  const E = LBC.engine, D = LBC.data, U = LBC.util, bus = LBC.bus;
  const $ = (id) => document.getElementById(id);
  const fmt = U.fmt;
  let current = 'cells', slowTimer = 0, tickerTimer = 0;
  let quietTabs = true; // no unlock toasts for tabs that were already open when the game loaded
  UI.quietTabs = () => { quietTabs = true; };

  const TABS = [
    { id: 'cells', label: 'Cells', open: () => true },
    { id: 'upgrades', label: 'Upgrades', open: (s) => D.upgrades.some((u) => u.show(s)) },
    { id: 'research', label: 'Research', open: (s) => s.milestone >= 1 },
    { id: 'network', label: 'Network', open: (s) => !!s.research.synaptogenesis },
    { id: 'stats', label: 'Stats', open: (s) => s.milestone >= 2 || s.prestiges > 0 },
    { id: 'enlighten', label: 'Enlighten', open: (s) => s.bestMilestone >= 4 || s.enlTotal > 0 },
  ];

  /* ---------- init ---------- */
  UI.init = () => {
    const nav = $('tabs');
    nav.innerHTML = TABS.map((t) => `<button role="tab" data-tab="${t.id}" hidden>${t.label}<i class="badge"></i></button>`).join('');
    nav.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tab]');
      if (b) UI.showTab(b.dataset.tab);
    });
    bus.on('showTab', UI.showTab);

    $('buyAmt').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-amt]');
      if (!b) return;
      const v = b.dataset.amt;
      E.state().settings.buyAmount = v === 'max' ? 'max' : Number(v);
      UI.update(true);
    });
    $('autoUpg').addEventListener('change', (e) => { E.state().auto.upgrades = e.target.checked; });
    $('autoRes').addEventListener('change', (e) => { E.state().auto.research = e.target.checked; });
    $('prestigeBtn').addEventListener('click', confirmPrestige);
    $('settingsBtn').addEventListener('click', openSettings);
    $('muteBtn').addEventListener('click', () => {
      const st = E.state().settings;
      st.muted = !st.muted;
      LBC.audio.init(); LBC.audio.apply();
      renderMute();
    });
    $('thinkBtn').addEventListener('click', () => E.click());
    renderMute();
    setTicker();

    bus.on('toast', ({ text, kind }) => UI.toast(text, kind));
    bus.on('error', (msg) => UI.toast(msg, 'warn'));
    bus.on('milestone', ({ index, first }) => {
      const m = D.milestones[index];
      UI.banner(m.name, m.text, first ? 'New milestone' : 'Milestone');
      setTicker();
    });
    bus.on('research', ({ id, auto }) => {
      const r = D.researchById[id];
      UI.toast(`${auto ? 'Autopilot researched' : 'Researched'}: ${r.name}`, 'good');
      const cell = D.cells.find((c) => c.unlockHint === 'Research ' + r.name);
      if (cell) UI.banner(cell.name + ' discovered', cell.desc, 'New cell type');
    });
    bus.on('perk', ({ id }) => {
      UI.toast(`Perk unlocked: ${D.perkById[id].name}`, 'good');
      if (id === 'thirdEye') UI.banner('Dream Cell discovered', D.cellById.dream.desc, 'New cell type');
    });
    bus.on('prestige', ({ gain }) => {
      UI.banner('Enlightened', `+${fmt(gain)} Enlightenment. The cell wakes up with a strange sense of déjà vu.`, 'Rebirth');
      UI.showTab('enlighten');
      setTicker();
    });
  };

  UI.showTab = (id) => {
    const tab = TABS.find((t) => t.id === id);
    if (!tab || !tab.open(E.state())) return;
    current = id;
    E.state().seenTabs[id] = true;
    for (const t of TABS) $('tab-' + t.id).hidden = t.id !== id;
    for (const b of $('tabs').children) {
      b.classList.toggle('on', b.dataset.tab === id);
      b.setAttribute('aria-selected', b.dataset.tab === id);
    }
    UI.update(true);
  };

  /* ---------- per-frame update (called ~10x/second) ---------- */
  UI.update = (force = false) => {
    const s = E.state(), d = E.d;
    updateTop(s, d);
    updateTabs(s, d);
    updateEffects(s);
    updateHint(s);
    slowTimer++;
    const slow = force || slowTimer % 5 === 0;
    switch (current) {
      case 'cells': updateCells(s, d); break;
      case 'upgrades': updateUpgrades(s, d); break;
      case 'research': updateResearch(s, d); break;
      case 'network': updateNetwork(s, d); break;
      case 'stats': if (slow) updateStats(s, d); break;
      case 'enlighten': updateEnlighten(s, d); break;
    }
    if (++tickerTimer > 90) { tickerTimer = 0; setTicker(); }
  };

  function updateTop(s, d) {
    U.text($('bpVal'), fmt(s.bp));
    U.text($('bpsVal'), fmt(d.bps, true));
    U.toggle($('bpsVal'), 'boost', d.eventProd > 1);
    U.toggle($('bpsVal'), 'nerf', d.eventProd < 1);
    $('insBox').hidden = !d.researchUnlocked && s.insightTotal === 0;
    U.text($('insVal'), fmt(s.insight, true));
    U.text($('ipsVal'), fmt(d.ips, true));
    $('enlBox').hidden = s.enlTotal === 0;
    U.text($('enlVal'), fmt(s.enlightenment));
    U.text($('enlSub'), `+${Math.round(D.prestige.perPoint * s.enlTotal * 100)}% production`);
    const m = D.milestones[s.milestone], next = E.nextMilestone();
    U.text($('msName'), m.name);
    if (next) {
      const prev = m.at;
      const pct = U.clamp((Math.log10(s.runTotal + 1) - Math.log10(prev + 1)) / (Math.log10(next.at + 1) - Math.log10(prev + 1)), 0, 1);
      U.text($('msNext'), next.name);
      U.text($('msPct'), `${fmt(s.runTotal)} / ${fmt(next.at)}`);
      $('msBar').style.width = (pct * 100).toFixed(1) + '%';
    } else {
      U.text($('msNext'), 'Nothing left to understand');
      U.text($('msPct'), '');
      $('msBar').style.width = '100%';
    }
    U.text($('clickVal'), fmt(d.click, true));
    $('autoInfo').hidden = !d.autoClicks;
    U.text($('autoVal'), String(Math.round(d.autoClicks)));
    U.text($('multVal'), U.fmtMult(d.global * d.eventProd));
  }

  function updateTabs(s, d) {
    for (const b of $('tabs').children) {
      const t = TABS.find((x) => x.id === b.dataset.tab);
      const open = t.open(s);
      if (b.hidden === open) {
        b.hidden = !open;
        if (open && !s.seenTabs[t.id] && !quietTabs) {
          UI.toast(`New: ${t.label} unlocked`, 'unlock');
          LBC.audio.unlock();
        }
      }
      let n = 0;
      if (open) {
        if (t.id === 'cells') n = D.cells.filter((c) => E.cellUnlocked(c) && E.cellCost(c) <= s.bp).length;
        else if (t.id === 'upgrades') n = D.upgrades.filter((u) => u.show(s) && E.lvl(u.id) < u.max && E.upgradeCost(u) <= s.bp).length;
        else if (t.id === 'research') n = D.research.filter((r) => E.researchStatus(r) === 'available' && r.cost <= s.insight).length;
        else if (t.id === 'enlighten') n = E.canPrestige() ? 1 : 0;
      }
      const badge = b.querySelector('.badge');
      const isNew = open && !s.seenTabs[t.id];
      U.text(badge, isNew ? 'new' : n ? String(n) : '');
      U.toggle(badge, 'show', isNew || n > 0);
      U.toggle(badge, 'new', isNew);
    }
    quietTabs = false;
  }

  /* ---------- Cells ---------- */
  function updateCells(s, d) {
    for (const b of $('buyAmt').children) U.toggle(b, 'on', String(s.settings.buyAmount) === b.dataset.amt);
    $('buyAmt').hidden = s.milestone < 1 && s.prestiges === 0;
    const unlocked = D.cells.filter(E.cellUnlocked);
    const items = unlocked.map((c) => ({ c, locked: false }));
    const next = D.cells.find((c) => !E.cellUnlocked(c));
    if (next) items.push({ c: next, locked: true });
    U.syncList($('cellList'), items, (i) => i.c.id + (i.locked ? '-locked' : ''), makeCellCard, fillCellCard);
  }
  function makeCellCard({ c, locked }) {
    if (locked) {
      return U.el(`<div class="card cell locked" style="--c:${c.color}"><div class="orb"></div>
        <div class="info"><div class="row"><b>Undiscovered cell</b></div><p class="desc">${U.esc(c.unlockHint)} to discover it.</p></div></div>`);
    }
    const el = U.el(`<div class="card cell" style="--c:${c.color}">
      <div class="orb"></div>
      <div class="info">
        <div class="row"><b>${U.esc(c.name)}</b><span class="owned"></span></div>
        <p class="desc">${U.esc(c.desc)}</p>
        <p class="prod"></p>
      </div>
      <div class="act">
        <button class="buy"><span class="lbl"></span><span class="cost"></span></button>
        <label class="mini-switch" hidden><input type="checkbox"><span>Auto</span></label>
      </div></div>`);
    el.querySelector('.buy').addEventListener('click', () => E.buyCell(c.id));
    el.querySelector('input').addEventListener('change', (e) => { E.state().auto.cells[c.id] = e.target.checked; });
    return el;
  }
  function fillCellCard(el, { c, locked }) {
    if (locked) return;
    const s = E.state(), d = E.d, count = s.cells[c.id];
    U.text(el.querySelector('.owned'), fmt(count));
    const each = c.bps * d.cellMult[c.id] * d.global;
    const parts = [];
    if (c.bps) {
      const total = d.cellBps[c.id], share = d.baseBps ? total / d.baseBps : 0;
      parts.push(`<b>${fmt(each, true)}</b> BP/s each` + (count ? ` · ${fmt(total, true)}/s total (${Math.round(share * 100)}%)` : ''));
    }
    if (c.special === 'focus') parts.push(`<b>+${(d.focusEach * 100).toFixed(1)}%</b> all production each` + (count ? ` · now +${Math.round(count * d.focusEach * 100)}%` : ''));
    if (c.special === 'creative') parts.push(`<b>${fmt(d.creativeInsightEach * d.insightMult, true)}</b> Insight/s each`);
    if (c.special === 'memory') parts.push('<b>+0.5%</b> offline efficiency each');
    if (c.special === 'logic') parts.push('<b>+1%</b> pathway strength each');
    const html = parts.join('<br>');
    const prod = el.querySelector('.prod');
    if (prod._h !== html) { prod.innerHTML = html; prod._h = html; }
    const n = E.buyCount(c), cost = E.cellCost(c, n);
    U.text(el.querySelector('.lbl'), `Buy ${n}`);
    U.text(el.querySelector('.cost'), U.fmtCost(cost) + ' BP');
    U.toggle(el.querySelector('.buy'), 'can', cost <= s.bp);
    const auto = el.querySelector('.mini-switch');
    auto.hidden = !(E.has('habits') || (E.has('reflexes') && c.id === 'neuron'));
    auto.querySelector('input').checked = !!s.auto.cells[c.id];
  }

  /* ---------- Upgrades ---------- */
  function updateUpgrades(s) {
    $('autoUpgWrap').hidden = !E.has('subconscious');
    $('autoUpg').checked = s.auto.upgrades;
    const vis = D.upgrades.filter((u) => u.show(s));
    // stable order (by unlock), so buying never shuffles cards under the cursor
    const open = vis.filter((u) => E.lvl(u.id) < u.max);
    const maxed = vis.filter((u) => E.lvl(u.id) >= u.max);
    U.syncList($('upgList'), [...open, ...maxed], (u) => u.id, makeUpg, fillUpg);
  }
  function makeUpg(u) {
    const el = U.el(`<div class="card upg">
      <div class="info">
        <div class="row"><b>${U.esc(u.name)}</b><span class="lvl"></span></div>
        <p class="desc">${U.esc(u.desc)}</p>
        <p class="prod"></p>
      </div>
      <div class="act"><button class="buy"><span class="lbl">Upgrade</span><span class="cost"></span></button></div></div>`);
    el.querySelector('.buy').addEventListener('click', () => E.buyUpgrade(u.id));
    return el;
  }
  function fillUpg(el, u) {
    const s = E.state(), l = E.lvl(u.id), maxed = l >= u.max;
    U.text(el.querySelector('.lvl'), `Lv ${l}/${u.max}`);
    const html = maxed ? `<b>${U.esc(u.value(l))}</b> · fully upgraded`
      : `Now <b>${U.esc(u.value(l))}</b> → next <b class="next">${U.esc(u.value(l + 1))}</b>`;
    const p = el.querySelector('.prod');
    if (p._h !== html) { p.innerHTML = html; p._h = html; }
    const btn = el.querySelector('.buy');
    U.toggle(el, 'maxed', maxed);
    btn.disabled = maxed;
    U.text(el.querySelector('.lbl'), maxed ? 'Maxed' : 'Upgrade');
    U.text(el.querySelector('.cost'), maxed ? '' : U.fmtCost(E.upgradeCost(u)) + ' BP');
    U.toggle(btn, 'can', !maxed && E.upgradeCost(u) <= s.bp);
  }

  /* ---------- Research ---------- */
  function updateResearch(s, d) {
    $('autoResWrap').hidden = !E.has('autopilot');
    $('autoRes').checked = s.auto.research;
    const done = D.research.filter((r) => s.research[r.id]).length;
    const html = `<span><b class="ins-c">${fmt(s.insight, true)}</b> Insight · +${fmt(d.ips, true)}/s</span><span>${done} / ${D.research.length} researched</span>`;
    const sum = $('resSummary');
    if (sum._h !== html) { sum.innerHTML = html; sum._h = html; }
    const root = $('resBranches');
    if (!root.children.length) {
      root.innerHTML = Object.entries(D.branches).map(([id, b]) =>
        `<div class="branch" style="--c:${b.color}"><h3>${b.name}</h3><div class="list" data-branch="${id}"></div></div>`).join('');
    }
    const order = { available: 0, locked: 1, done: 2 };
    for (const list of root.querySelectorAll('[data-branch]')) {
      const items = D.research
        .filter((r) => r.branch === list.dataset.branch)
        .map((r) => ({ r, st: E.researchStatus(r) }))
        .filter((x) => x.st !== 'hidden')
        .sort((a, b) => order[a.st] - order[b.st] || a.r.cost - b.r.cost);
      U.syncList(list, items, (x) => x.r.id + ':' + x.st, makeRes, fillRes);
      list.parentElement.hidden = !items.length;
    }
  }
  function makeRes({ r, st }) {
    if (st === 'done') return U.el(`<div class="card res done"><span class="check">✓</span><b>${U.esc(r.name)}</b><span class="desc">${U.esc(r.desc)}</span></div>`);
    const el = U.el(`<div class="card res ${st}">
      <div class="info"><div class="row"><b>${U.esc(r.name)}</b></div><p class="desc">${U.esc(r.desc)}</p><p class="prod req"></p></div>
      <div class="act"><button class="buy ins"><span class="lbl">Research</span><span class="cost">${fmt(r.cost)} Insight</span></button></div></div>`);
    el.querySelector('.buy').addEventListener('click', () => E.doResearch(r.id));
    return el;
  }
  function fillRes(el, { r, st }) {
    if (st === 'done') return;
    const s = E.state();
    const btn = el.querySelector('.buy');
    if (st === 'locked') {
      const need = r.req.filter((id) => !s.research[id]).map((id) => D.researchById[id].name);
      if (r.milestone && s.milestone < r.milestone) need.push('milestone “' + D.milestones[r.milestone].name + '”');
      U.text(el.querySelector('.req'), 'Requires ' + need.join(', '));
      btn.disabled = true;
    } else {
      U.text(el.querySelector('.req'), '');
      U.toggle(btn, 'can', r.cost <= s.insight);
    }
  }

  /* ---------- Network ---------- */
  function pathwayNow(p, d) {
    const s = E.state();
    return p.effects.map((ef) => {
      if (ef.kind === 'offline') return `offline +${Math.round(ef.flat * 100)}%`;
      if (ef.kind === 'events') return `events +${Math.round(ef.flat * 100)}%`;
      const pct = ef.k * s.cells[ef.per] * d.connPower * 100;
      const who = ef.kind === 'insight' ? 'Insight' : ef.target === 'all' ? 'All cells' : D.cellById[ef.target].name + 's';
      return `${who} +${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
    }).join(', ');
  }
  function updateNetwork(s, d) {
    const html = `<div><span class="lbl">Slots</span><b>${d.connUsed} / ${d.connCapacity}</b></div>
      <div><span class="lbl">Pathway strength</span><b>${U.fmtMult(d.connPower)}</b></div>
      <div class="grow muted small">${LBC.network.getSelected() ? 'Now click a second cluster to connect it.' : 'Tip: click a cluster in the brain, then another one.'}</div>`;
    const sum = $('netSummary');
    if (sum._h !== html) { sum.innerHTML = html; sum._h = html; }
    const avail = D.pathways.filter(E.pathwayAvailable);
    U.syncList($('pathList'), avail, (p) => p.id, makePath, fillPath);
    const hidden = D.pathways.length - avail.length;
    U.text($('pathMore'), hidden ? `${hidden} more pathway${hidden > 1 ? 's' : ''} waiting for cells you have not discovered yet.` : 'Every pathway discovered. Very well connected.');
  }
  function makePath(p) {
    const a = D.cellById[p.a], b = D.cellById[p.b];
    const el = U.el(`<div class="card path">
      <div class="info">
        <div class="pair"><span class="chip" style="--c:${a.color}">${U.esc(a.name)}</span><span class="link"></span><span class="chip" style="--c:${b.color}">${U.esc(b.name)}</span></div>
        <div class="row"><b>${U.esc(p.name)}</b><span class="state"></span></div>
        <p class="desc">${U.esc(p.text)}</p>
        <p class="prod"></p>
      </div>
      <div class="act"><button class="buy"><span class="lbl"></span><span class="cost"></span></button></div></div>`);
    el.querySelector('.buy').addEventListener('click', () => {
      const st = E.state().pathways[p.id];
      if (!st) E.buildPathway(p.id); else E.togglePathway(p.id);
    });
    return el;
  }
  function fillPath(el, p) {
    const s = E.state(), d = E.d, st = s.pathways[p.id];
    const active = !!(st && st.active);
    U.toggle(el, 'active', active);
    U.text(el.querySelector('.state'), !st ? 'Not built' : active ? 'Connected' : 'Disconnected');
    U.text(el.querySelector('.prod'), (active ? 'Now: ' : 'Would give: ') + pathwayNow(p, d));
    const btn = el.querySelector('.buy');
    if (!st) {
      U.text(el.querySelector('.lbl'), 'Build');
      U.text(el.querySelector('.cost'), fmt(p.cost) + ' BP');
      U.toggle(btn, 'can', p.cost <= s.bp);
    } else {
      U.text(el.querySelector('.lbl'), active ? 'Disconnect' : 'Connect');
      U.text(el.querySelector('.cost'), active ? 'frees a slot' : d.connUsed < d.connCapacity ? 'uses a slot' : 'no free slot');
      U.toggle(btn, 'can', active || d.connUsed < d.connCapacity);
    }
  }

  /* ---------- Stats ---------- */
  function updateStats(s, d) {
    const row = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
    const mult = [
      ['Focus Cells', d.focusMult], ['Research', d.researchMult], ['Milestones', d.milestoneMult],
      ['Neuroplasticity', d.plasticityMult], ['Pathways (all cells)', d.allCell], ['Engrams', d.engramMult],
      ['Enlightenment', d.enlMult], ['Active events', d.eventProd],
    ].filter(([, v]) => v !== 1);
    const ladder = D.milestones.map((m, i) => `<li class="${i <= s.milestone ? 'got' : i === s.milestone + 1 ? 'next' : ''}">
      <span class="n">${i + 1}</span><span class="t">${i <= s.bestMilestone || i === s.milestone + 1 ? U.esc(m.name) : '???'}</span><span class="a">${fmt(m.at)}</span></li>`).join('');
    $('statsBody').innerHTML = `
      <h3 class="sec-title">Production multipliers</h3>
      <div class="kvs">${mult.map(([k, v]) => row(k, U.fmtMult(v))).join('') || row('None yet', 'x1')}${row('Total', U.fmtMult(d.global * d.eventProd))}</div>
      <h3 class="sec-title">This run</h3>
      <div class="kvs">
        ${row('Brainpower earned', fmt(s.runTotal))}${row('Production', fmt(d.bps, true) + '/s')}
        ${row('Click power', fmt(d.click, true))}${row('Time this run', U.fmtTime(s.stats.runTime))}
        ${row('Offline efficiency', U.fmtPct(d.offlineEff))}${row('Offline limit', U.fmtTime(d.offlineCap))}
        ${row('Event frequency', U.fmtMult(d.eventRate))}${row('Insight earned (all time)', fmt(s.insightTotal))}
      </div>
      <h3 class="sec-title">Lifetime</h3>
      <div class="kvs">
        ${row('Brainpower earned', fmt(s.lifetimeTotal))}${row('Best production', fmt(s.stats.bestBps, true) + '/s')}
        ${row('Thoughts (clicks)', fmt(s.stats.clicks))}${row('Cells recruited', fmt(s.stats.cellsBought))}
        ${row('Upgrades bought', fmt(s.stats.upgradesBought))}${row('Research completed', fmt(s.stats.researchDone))}
        ${row('Events caught', fmt(s.stats.eventsCaught))}${row('Existential crises survived', fmt(s.stats.crises))}
        ${row('Earned while away', fmt(s.stats.offlineEarned))}${row('Enlightenments', fmt(s.prestiges))}
        ${row('Total play time', U.fmtTime(s.stats.playTime))}
      </div>
      <h3 class="sec-title">Intelligence milestones</h3>
      <ol class="ladder">${ladder}</ol>`;
  }

  /* ---------- Enlightenment ---------- */
  function updateEnlighten(s) {
    const gain = E.prestigeGain(), can = E.canPrestige();
    U.text($('enlGain'), '+' + fmt(gain));
    let sub;
    if (s.milestone < D.prestige.minMilestone) sub = `Reach “${D.milestones[D.prestige.minMilestone].name}” (${fmt(D.milestones[D.prestige.minMilestone].at)} Brainpower this run) to unlock.`;
    else {
      const nextAt = E.prestigeNextAt();
      sub = `Next point at ${fmt(nextAt)} Brainpower this run. Each point: +${D.prestige.perPoint * 100}% production forever.`;
    }
    U.text($('enlNext'), sub);
    $('prestigeBtn').disabled = !can;
    U.text($('perkPts'), `· ${fmt(s.enlightenment)} to spend`);
    U.syncList($('perkList'), D.perks, (p) => p.id, makePerk, fillPerk);
  }
  function makePerk(p) {
    const el = U.el(`<div class="card perk">
      <div class="info"><div class="row"><b>${U.esc(p.name)}</b></div><p class="desc">${U.esc(p.desc)}</p></div>
      <div class="act"><button class="buy enl"><span class="lbl">Unlock</span><span class="cost">${p.cost} Enlightenment</span></button></div></div>`);
    el.querySelector('.buy').addEventListener('click', () => E.buyPerk(p.id));
    return el;
  }
  function fillPerk(el, p) {
    const s = E.state(), owned = E.perk(p.id), btn = el.querySelector('.buy');
    U.toggle(el, 'have', owned);
    btn.disabled = owned;
    U.text(el.querySelector('.lbl'), owned ? 'Owned' : 'Unlock');
    U.toggle(btn, 'can', !owned && p.cost <= s.enlightenment);
  }
  function confirmPrestige() {
    const gain = E.prestigeGain(), s = E.state();
    if (!E.canPrestige()) return;
    UI.modal({
      title: 'Achieve Enlightenment?',
      body: `<p>You will gain <b class="enl-c">+${fmt(gain)} Enlightenment</b>, raising your permanent bonus from
        <b>+${Math.round(s.enlTotal * D.prestige.perPoint * 100)}%</b> to <b>+${Math.round((s.enlTotal + gain) * D.prestige.perPoint * 100)}%</b> production.</p>
        <p class="muted">Your Brainpower, Insight, cells, upgrades, this run's research and milestones reset.
        Enlightenment, perks, permanent research and lifetime stats are kept.${s.perm.eidetic ? ' Thanks to Eidetic Memory, your built pathways stay built.' : ''}</p>`,
      actions: [
        { label: 'Not yet' },
        { label: 'Let go and begin again', primary: true, onClick: () => { E.prestige(); LBC.events.reset(); LBC.main.save(); } },
      ],
    });
  }

  /* ---------- active effects, hints, ticker ---------- */
  function updateEffects(s) {
    U.syncList($('effects'), s.effects, (e) => e.id, (e) => {
      const def = D.events[e.id];
      return U.el(`<div class="fx ${def.good === false ? 'bad' : 'good'}"><b>${U.esc(def.name)}</b><span class="t"></span><i><u></u></i></div>`);
    }, (el, e) => {
      const def = D.events[e.id];
      const what = def.prodMult ? U.fmtMult(def.prodMult) + ' production' : def.clickMult ? U.fmtMult(def.clickMult) + ' clicks'
        : def.insightMult ? U.fmtMult(def.insightMult) + ' Insight' : def.autoClicks ? `+${def.autoClicks} thoughts/s` : '';
      U.text(el.querySelector('.t'), `${what} · ${Math.ceil(e.left)}s${e.id === 'fog' ? ' · click the cell!' : ''}`);
      el.querySelector('u').style.width = (U.clamp(e.left / e.total, 0, 1) * 100).toFixed(1) + '%';
    });
  }
  function updateHint(s) {
    let h = '';
    if (s.runTotal < 10 && !s.cells.neuron) h = 'Click the brain cell to think. It is all you have got.';
    else if (!s.cells.neuron) h = 'You can afford a Neuron. Recruit one in the Cells panel.';
    else if (s.cells.neuron < 3 && s.prestiges === 0) h = 'Neurons think for you. Get a few more.';
    else if (E.networkUnlocked() && !Object.keys(s.pathways).length && s.cells.focus > 0) h = 'Click the Neuron cluster, then the Focus cluster, to connect them.';
    U.text($('hint'), h);
    U.toggle($('hint'), 'show', !!h);
  }
  function setTicker() {
    const s = E.state();
    const tier = Math.min(s.milestone, D.ticker.length - 1);
    const pool = Math.random() < 0.7 ? D.ticker[tier] : D.ticker[Math.floor(Math.random() * (tier + 1))];
    const el = $('tickerText');
    el.classList.remove('in');
    void el.offsetWidth;
    el.textContent = U.pick(pool);
    el.classList.add('in');
  }

  /* ---------- toasts, banner ---------- */
  UI.toast = (text, kind = 'info') => {
    const root = $('toasts');
    const max = window.innerWidth < 600 ? 2 : 4;
    while (root.children.length >= max) root.firstChild.remove();
    const el = U.el(`<div class="toast ${kind}"></div>`);
    el.textContent = text;
    root.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 4200);
  };
  let bannerTimer = null;
  UI.banner = (title, text, eyebrow) => {
    const el = $('banner');
    el.innerHTML = `<small>${U.esc(eyebrow || '')}</small><b>${U.esc(title)}</b><span>${U.esc(text)}</span>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.remove('show'), 5200);
  };

  /* ---------- modals ---------- */
  const queue = [];
  let openModal = null;
  UI.modalOpen = () => !!openModal;
  UI.modal = (opts) => {
    if (openModal) { queue.push(opts); return; }
    const root = $('modalRoot');
    const el = U.el(`<div class="modal ${opts.kind || ''}" role="dialog" aria-modal="true" aria-label="${U.esc(opts.title)}">
      <h2>${U.esc(opts.title)}</h2><div class="m-body"></div><div class="m-actions"></div></div>`);
    const body = el.querySelector('.m-body');
    if (typeof opts.body === 'string') body.innerHTML = opts.body; else if (opts.body) body.appendChild(opts.body);
    const close = () => {
      root.hidden = true; root.innerHTML = ''; root.onclick = null; openModal = null;
      document.removeEventListener('keydown', onKey);
      if (opts.onClose) opts.onClose();
      if (queue.length) setTimeout(() => UI.modal(queue.shift()), 150);
    };
    for (const a of opts.actions || [{ label: 'Close', primary: true }]) {
      const b = U.el(`<button class="btn ${a.primary ? 'primary' : ''}">${a.label}</button>`);
      b.addEventListener('click', () => { if (a.onClick) a.onClick(); if (a.keepOpen !== true) close(); });
      el.querySelector('.m-actions').appendChild(b);
    }
    const onKey = (e) => { if (e.key === 'Escape' && opts.dismissable !== false) close(); };
    document.addEventListener('keydown', onKey);
    root.onclick = (e) => { if (e.target === root && opts.dismissable !== false) close(); };
    root.appendChild(el);
    root.hidden = false;
    openModal = { close };
    const focus = el.querySelector('.btn.primary') || el.querySelector('button');
    if (focus) focus.focus();
    return close;
  };

  UI.welcomeBack = (r) => {
    if (r.bp <= 0 && r.insight <= 0) return;
    UI.modal({
      title: 'Welcome back',
      body: `<p>You were away for <b>${U.fmtTime(r.seconds)}</b>. Your Memory kept things ticking along at <b>${U.fmtPct(r.eff)}</b> efficiency.</p>
        <div class="kvs">
          <div class="kv"><span>Brainpower earned</span><b class="bp-c">+${fmt(r.bp)}</b></div>
          ${r.insight > 0 ? `<div class="kv"><span>Insight earned</span><b class="ins-c">+${fmt(r.insight, true)}</b></div>` : ''}
        </div>
        ${r.capped ? `<p class="muted small">Only the first ${U.fmtTime(r.counted)} counted. Research Memory upgrades to remember longer.</p>` : ''}`,
      actions: [{ label: 'Back to thinking', primary: true }],
    });
  };

  function renderMute() {
    const m = E.state().settings.muted;
    $('muteBtn').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/>${m ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12"/>'}</svg>`;
    $('muteBtn').setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound');
    U.toggle($('muteBtn'), 'off', m);
  }
  UI.renderMute = renderMute;

  /* ---------- settings ---------- */
  function openSettings() {
    const s = E.state(), st = s.settings;
    const slider = (id, label) => `<label class="slider"><span>${label}</span><input type="range" id="set-${id}" min="0" max="100" value="${Math.round(st[id] * 100)}"></label>`;
    const body = U.el(`<div class="settings">
      <h3 class="sec-title">Sound</h3>
      ${slider('master', 'Master volume')}${slider('music', 'Music')}${slider('sfx', 'Effects')}
      <label class="switch"><input type="checkbox" id="set-muted" ${st.muted ? 'checked' : ''}><span>Mute everything</span></label>
      <h3 class="sec-title">Display</h3>
      <label class="switch"><input type="checkbox" id="set-motion" ${st.reduceMotion ? 'checked' : ''}><span>Reduce motion</span></label>
      <h3 class="sec-title">Save</h3>
      <p class="muted small">${LBC.save.available ? 'Progress saves automatically every 10 seconds in this browser.' : 'This browser is blocking storage, so progress cannot be saved here. Use Export to keep a copy.'}</p>
      <div class="btn-row"><button class="btn" id="set-save">Save now</button><button class="btn" id="set-export">Export save</button><button class="btn" id="set-import">Import save</button></div>
      <textarea id="set-io" rows="3" placeholder="Paste a save here, then press Import save." spellcheck="false"></textarea>
      <p class="small" id="set-msg"></p>
      <h3 class="sec-title danger-t">Danger zone</h3>
      <div class="btn-row"><button class="btn danger" id="set-reset">Wipe all progress</button></div>
    </div>`);
    const msg = (t) => { body.querySelector('#set-msg').textContent = t; };
    for (const k of ['master', 'music', 'sfx']) {
      body.querySelector('#set-' + k).addEventListener('input', (e) => {
        st[k] = Number(e.target.value) / 100;
        LBC.audio.init(); LBC.audio.apply();
      });
    }
    body.querySelector('#set-muted').addEventListener('change', (e) => { st.muted = e.target.checked; LBC.audio.apply(); renderMute(); });
    body.querySelector('#set-motion').addEventListener('change', (e) => { st.reduceMotion = e.target.checked; document.documentElement.classList.toggle('calm', st.reduceMotion); });
    body.querySelector('#set-save').addEventListener('click', () => msg(LBC.main.save() ? 'Saved.' : 'Could not save in this browser.'));
    body.querySelector('#set-export').addEventListener('click', () => {
      const str = LBC.save.exportString(E.state());
      const ta = body.querySelector('#set-io');
      ta.value = str; ta.select();
      if (navigator.clipboard) navigator.clipboard.writeText(str).then(() => msg('Save copied to clipboard.'), () => msg('Save text is selected above. Copy it somewhere safe.'));
      else msg('Save text is selected above. Copy it somewhere safe.');
    });
    body.querySelector('#set-import').addEventListener('click', () => {
      const str = body.querySelector('#set-io').value;
      if (!str.trim()) { msg('Paste a save first.'); return; }
      try {
        const next = LBC.save.importString(str);
        LBC.main.replaceState(next);
        msg('Save imported.');
      } catch (e) { msg('That does not look like a valid save.'); }
    });
    let armed = false;
    body.querySelector('#set-reset').addEventListener('click', (e) => {
      if (!armed) { armed = true; e.target.textContent = 'Really wipe everything? Click again'; return; }
      LBC.main.hardReset();
      msg('Progress wiped. A fresh brain cell reports for duty.');
      e.target.textContent = 'Wipe all progress'; armed = false;
    });
    UI.modal({ title: 'Settings', body, actions: [{ label: 'Done', primary: true }] });
  }
})();
