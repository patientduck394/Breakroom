/* Game rules: production math, purchases, research, pathways, automation, milestones, prestige, offline. */
(() => {
  const E = (LBC.engine = {});
  const D = LBC.data, bus = LBC.bus;
  let s = null;
  let autoClickAcc = 0, autoTimer = 0, researchTimer = 0;

  E.state = () => s;
  E.setState = (st) => { s = st; autoClickAcc = 0; E.derive(); };

  const lvl = (id) => s.upgrades[id] || 0;
  const has = (id) => !!s.research[id];
  const perk = (id) => !!s.perks[id];
  E.lvl = lvl; E.has = has; E.perk = perk;

  /* ---------- unlock helpers ---------- */
  E.cellUnlocked = (c) => !!c.unlock(s);
  E.pathwayAvailable = (p) => E.cellUnlocked(D.cellById[p.a]) && E.cellUnlocked(D.cellById[p.b]);
  E.networkUnlocked = () => has('synaptogenesis');
  E.connCapacity = () => !has('synaptogenesis') ? 0
    : 2 + (has('cortical') ? 2 : 0) + (has('whiteMatter') ? 2 : 0) + (perk('expanded') ? 2 : 0) + (s.milestone >= 3 ? 1 : 0);
  E.activePathways = () => D.pathways
    .filter((p) => s.pathways[p.id] && s.pathways[p.id].active && E.pathwayAvailable(p))
    .slice(0, E.connCapacity());
  E.effectMult = (key) => s.effects.reduce((m, e) => (D.events[e.id][key] != null ? m * D.events[e.id][key] : m), 1);
  E.effectSum = (key) => s.effects.reduce((m, e) => m + (D.events[e.id][key] || 0), 0);
  E.hasEffect = (id) => s.effects.some((e) => e.id === id);

  /* ---------- derived numbers (recomputed every tick) ---------- */
  E.derive = () => {
    const c = s.cells, d = {};
    d.connPower = (1 + 0.2 * lvl('synapticGain') + (has('whiteMatter') ? 0.5 : 0)) * (1 + 0.01 * c.logic);

    const cellMult = {};
    for (const x of D.cells) cellMult[x.id] = x.upgrade ? 2 ** lvl(x.upgrade) : 1;
    let allCell = 1, pathInsight = 1, offlineAdd = 0, eventAdd = 0;
    d.pathwayValues = {};
    for (const p of E.activePathways()) {
      const vals = [];
      for (const ef of p.effects) {
        if (ef.kind === 'cell' || ef.kind === 'insight') {
          const m = 1 + ef.k * c[ef.per] * d.connPower;
          vals.push(m);
          if (ef.kind === 'insight') pathInsight *= m;
          else if (ef.target === 'all') allCell *= m;
          else cellMult[ef.target] *= m;
        } else if (ef.kind === 'offline') offlineAdd += ef.flat;
        else if (ef.kind === 'events') eventAdd += ef.flat;
      }
      d.pathwayValues[p.id] = vals;
    }

    d.focusEach = 0.03 * (1 + 0.2 * lvl('tunnelVision'));
    d.focusMult = 1 + c.focus * d.focusEach;
    d.researchMult = (has('pattern') ? 1.5 : 1) * (has('metacognition') ? 2 : 1) * (has('bigBrain') ? 3 : 1) * (has('galaxyBrain') ? 5 : 1);
    d.milestoneMult = D.milestoneMult ** s.milestone;
    d.engramMult = s.perm.engram ? 1 + 0.05 * s.bestMilestone : 1;
    d.plasticityMult = 1.25 ** lvl('neuroplasticity');
    d.enlMult = (1 + D.prestige.perPoint * s.enlTotal) * (perk('compound') ? 1 + 0.25 * s.prestiges : 1);
    d.allCell = allCell;
    d.global = d.focusMult * d.researchMult * d.milestoneMult * d.engramMult * d.plasticityMult * d.enlMult * allCell;

    d.cellMult = cellMult;
    d.cellBps = {};
    let raw = 0;
    for (const x of D.cells) {
      const v = c[x.id] * x.bps * cellMult[x.id];
      d.cellBps[x.id] = v * d.global;
      raw += v;
    }
    d.baseBps = raw * d.global;
    d.eventProd = E.effectMult('prodMult');
    d.bps = d.baseBps * d.eventProd;

    d.researchUnlocked = s.milestone >= 1;
    d.creativeInsightEach = 0.05 * (1 + 0.25 * lvl('brainstorm'));
    d.insightMult = 1.25 ** lvl('curiosity') * (has('lateral') ? 2 : 1) * (perk('insightful') ? 3 : 1) * pathInsight;
    d.baseIps = d.researchUnlocked ? (0.25 + c.creative * d.creativeInsightEach) * d.insightMult : 0;
    d.ips = d.baseIps * E.effectMult('insightMult');

    d.clickMult = E.effectMult('clickMult');
    d.clickBase = 2 ** lvl('sharper') * (perk('clicking') ? 5 : 1) * d.researchMult * d.milestoneMult * d.enlMult;
    d.click = (d.clickBase + d.baseBps * 0.01 * lvl('echo')) * d.clickMult;
    d.autoClicks = (has('autonomic') && s.auto.clicker ? 2 + lvl('quickReflexes') : 0) + E.effectSum('autoClicks');

    const offBase = has('remSleep') ? 0.75 : has('longTerm') ? 0.5 : has('shortTerm') ? 0.35 : 0.2;
    d.offlineEff = Math.min(1, offBase + c.memory * 0.005 + 0.05 * lvl('powerNap') + (perk('deepSleep') ? 0.2 : 0) + offlineAdd);
    const capH = (has('remSleep') ? 12 : has('longTerm') ? 8 : has('shortTerm') ? 4 : 2) + lvl('mnemonic') + (perk('deepSleep') ? 12 : 0);
    d.offlineCap = capH * 3600;
    d.eventRate = (1 + 0.15 * lvl('luckyThoughts')) * (perk('lucid') ? 1.5 : 1) * (1 + eventAdd);
    d.connCapacity = E.connCapacity();
    d.connUsed = E.activePathways().length;
    E.d = d;
    return d;
  };

  /* ---------- resources ---------- */
  E.gain = (amount) => {
    if (!(amount > 0)) return;
    s.bp += amount; s.runTotal += amount; s.lifetimeTotal += amount;
  };
  E.gainInsight = (amount) => {
    if (!(amount > 0)) return;
    s.insight += amount; s.insightTotal += amount;
  };
  const spend = (amount) => { s.bp = Math.max(0, s.bp - amount); };

  E.click = () => {
    const amount = E.d.click;
    E.gain(amount);
    s.stats.clicks++;
    const fog = s.effects.find((e) => e.id === 'fog');
    if (fog) {
      fog.left -= 1.2;
      if (fog.left <= 0) s.stats.fogsCleared++;
    }
    bus.emit('click', { amount });
    return amount;
  };

  /* ---------- cells ---------- */
  E.cellCost = (cell, n = 1) => {
    const g = cell.growth;
    return cell.baseCost * g ** s.cells[cell.id] * (g ** n - 1) / (g - 1);
  };
  E.cellMaxAfford = (cell) => {
    const g = cell.growth, first = cell.baseCost * g ** s.cells[cell.id];
    if (s.bp < first) return 0;
    let n = Math.floor(Math.log(s.bp * (g - 1) / first + 1) / Math.log(g));
    while (n > 0 && E.cellCost(cell, n) > s.bp) n--; // float safety
    return n;
  };
  E.buyCount = (cell) => {
    const amt = s.settings.buyAmount;
    return amt === 'max' ? Math.max(1, E.cellMaxAfford(cell)) : amt;
  };
  E.buyCell = (id, auto = false, count = null) => {
    const cell = D.cellById[id];
    if (!cell || !E.cellUnlocked(cell)) return 0;
    const n = count || E.buyCount(cell);
    const cost = E.cellCost(cell, n);
    if (cost > s.bp) { if (!auto) bus.emit('error', 'Not enough Brainpower'); return 0; }
    spend(cost);
    s.cells[id] += n;
    s.stats.cellsBought += n;
    E.derive();
    bus.emit('buyCell', { id, n, auto });
    return n;
  };

  /* ---------- upgrades ---------- */
  E.upgradeCost = (u) => u.baseCost * u.growth ** lvl(u.id);
  E.upgradeVisible = (u) => !!u.show(s);
  E.buyUpgrade = (id, auto = false) => {
    const u = D.upgradeById[id];
    if (!u || !E.upgradeVisible(u) || lvl(id) >= u.max) return false;
    const cost = E.upgradeCost(u);
    if (cost > s.bp) { if (!auto) bus.emit('error', 'Not enough Brainpower'); return false; }
    spend(cost);
    s.upgrades[id] = lvl(id) + 1;
    s.stats.upgradesBought++;
    E.derive();
    bus.emit('upgrade', { id, level: s.upgrades[id], auto });
    return true;
  };

  /* ---------- research ---------- */
  E.researchStatus = (r) => {
    if (has(r.id)) return 'done';
    const reqsDone = r.req.every(has);
    const msOk = !r.milestone || s.milestone >= r.milestone;
    if (reqsDone && msOk) return 'available';
    // visible but locked when at least one prerequisite is done (or none needed)
    if (r.req.length === 0 || r.req.some(has)) return 'locked';
    return 'hidden';
  };
  E.doResearch = (id, auto = false) => {
    const r = D.researchById[id];
    if (!r || E.researchStatus(r) !== 'available') return false;
    if (r.cost > s.insight) { if (!auto) bus.emit('error', 'Not enough Insight'); return false; }
    s.insight = Math.max(0, s.insight - r.cost);
    s.research[id] = true;
    if (id === 'eidetic') s.perm.eidetic = true;
    if (id === 'engram') s.perm.engram = true;
    s.stats.researchDone++;
    E.derive();
    bus.emit('research', { id, auto });
    return true;
  };

  /* ---------- neural pathways ---------- */
  E.pathwayBetween = (a, b) => D.pathways.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
  E.buildPathway = (id) => {
    const p = D.pathwayById[id];
    if (!p || !E.networkUnlocked() || !E.pathwayAvailable(p) || (s.pathways[id] && s.pathways[id].built)) return false;
    if (p.cost > s.bp) { bus.emit('error', 'Not enough Brainpower'); return false; }
    spend(p.cost);
    const free = E.activePathways().length < E.connCapacity();
    s.pathways[id] = { built: true, active: free };
    E.derive();
    bus.emit('pathway', { id, built: true, active: free });
    if (!free) bus.emit('toast', { text: `${p.name} built. Free a slot to activate it.`, kind: 'warn' });
    return true;
  };
  E.togglePathway = (id) => {
    const p = s.pathways[id];
    if (!p || !p.built) return false;
    if (p.active) p.active = false;
    else {
      if (E.activePathways().length >= E.connCapacity()) {
        bus.emit('error', 'All pathway slots are in use. Disconnect one first.');
        return false;
      }
      p.active = true;
    }
    E.derive();
    bus.emit('pathway', { id, active: p.active });
    return true;
  };
  // Used by clicking two cell clusters in the brain view.
  E.connectCells = (a, b) => {
    const p = E.pathwayBetween(a, b);
    if (!p) { bus.emit('error', `${D.cellById[a].name}s and ${D.cellById[b].name}s have nothing to say to each other.`); return false; }
    if (!s.pathways[p.id]) return E.buildPathway(p.id);
    return E.togglePathway(p.id);
  };

  /* ---------- timed effects ---------- */
  E.addEffect = (id) => {
    const def = D.events[id];
    let dur = def.dur;
    if (id === 'fog' && perk('lucid')) dur /= 2;
    const cur = s.effects.find((e) => e.id === id);
    if (cur) { cur.left = Math.max(cur.left, dur); cur.total = Math.max(cur.total, dur); }
    else s.effects.push({ id, left: dur, total: dur });
    E.derive();
  };

  /* ---------- milestones ---------- */
  E.checkMilestones = () => {
    while (s.milestone < D.milestones.length - 1 && s.runTotal >= D.milestones[s.milestone + 1].at) {
      s.milestone++;
      const first = s.milestone > s.bestMilestone;
      if (first) s.bestMilestone = s.milestone;
      E.derive();
      bus.emit('milestone', { index: s.milestone, first });
    }
  };
  E.nextMilestone = () => D.milestones[s.milestone + 1] || null;

  /* ---------- automation ---------- */
  E.runAutomation = () => {
    if (has('subconscious') && s.auto.upgrades) {
      const cheapest = D.upgrades
        .filter((u) => E.upgradeVisible(u) && lvl(u.id) < u.max)
        .sort((a, b) => E.upgradeCost(a) - E.upgradeCost(b))[0];
      if (cheapest && E.upgradeCost(cheapest) <= s.bp) E.buyUpgrade(cheapest.id, true);
    }
    const cells = has('habits') ? D.cells : has('reflexes') ? [D.cellById.neuron] : [];
    for (const c of cells.slice().reverse()) {
      if (!s.auto.cells[c.id] || !E.cellUnlocked(c)) continue;
      const n = Math.min(10, E.cellMaxAfford(c));
      if (n > 0) E.buyCell(c.id, true, n);
    }
  };
  const autoResearch = () => {
    if (!has('autopilot') || !s.auto.research) return;
    const r = D.research.filter((x) => E.researchStatus(x) === 'available').sort((a, b) => a.cost - b.cost)[0];
    if (r && r.cost <= s.insight) E.doResearch(r.id, true);
  };

  /* ---------- main tick ---------- */
  E.tick = (dt) => {
    const d = E.derive();
    E.gain(d.bps * dt);
    E.gainInsight(d.ips * dt);

    if (d.autoClicks > 0) {
      autoClickAcc += d.autoClicks * dt;
      const n = Math.floor(autoClickAcc);
      if (n > 0) {
        autoClickAcc -= n;
        const amount = d.click * n;
        E.gain(amount);
        s.stats.clicks += n;
        bus.emit('autoclick', { amount, n });
      }
    }

    if (s.effects.length) {
      for (const e of s.effects) e.left -= dt;
      const ended = s.effects.filter((e) => e.left <= 0);
      if (ended.length) {
        s.effects = s.effects.filter((e) => e.left > 0);
        for (const e of ended) bus.emit('effectEnd', e);
      }
    }

    E.checkMilestones();

    autoTimer += dt;
    if (autoTimer >= 0.5) { autoTimer = 0; E.runAutomation(); }
    researchTimer += dt;
    if (researchTimer >= 2) { researchTimer = 0; autoResearch(); }

    s.stats.playTime += dt;
    s.stats.runTime += dt;
    if (d.bps > s.stats.bestBps) s.stats.bestBps = d.bps;
  };

  /* ---------- offline progress ---------- */
  E.applyOffline = (seconds) => {
    for (const e of s.effects) e.left -= seconds;
    s.effects = s.effects.filter((e) => e.left > 0);
    const d = E.derive();
    const t = Math.min(seconds, d.offlineCap);
    const bp = d.baseBps * t * d.offlineEff;
    const insight = d.baseIps * t * d.offlineEff;
    E.gain(bp);
    E.gainInsight(insight);
    s.stats.offlineEarned += bp;
    E.checkMilestones();
    return { seconds, counted: t, capped: seconds > d.offlineCap, eff: d.offlineEff, bp, insight };
  };

  /* ---------- Enlightenment (prestige) ---------- */
  E.prestigeGain = () => {
    const P = D.prestige;
    return s.milestone >= P.minMilestone ? Math.floor(P.scale * (s.runTotal / P.base) ** P.power) : 0;
  };
  // Brainpower this run needed for the next point of Enlightenment
  E.prestigeNextAt = () => { const P = D.prestige; return P.base * ((E.prestigeGain() + 1) / P.scale) ** (1 / P.power); };
  E.canPrestige = () => E.prestigeGain() >= 1;
  E.prestige = () => {
    if (!E.canPrestige()) return false;
    const gain = E.prestigeGain();
    const old = s;
    const fresh = LBC.save.defaultState();
    Object.assign(fresh, {
      enlightenment: old.enlightenment + gain,
      enlTotal: old.enlTotal + gain,
      perks: old.perks,
      prestiges: old.prestiges + 1,
      lifetimeTotal: old.lifetimeTotal,
      insightTotal: old.insightTotal,
      bestMilestone: old.bestMilestone,
      perm: old.perm,
      auto: old.auto,
      settings: old.settings,
      seenTabs: old.seenTabs,
      seenTutorial: true,
      created: old.created,
      stats: { ...old.stats, runTime: 0 },
    });
    if (old.perm.eidetic) {
      for (const [id, p] of Object.entries(old.pathways)) if (p.built) fresh.pathways[id] = { built: true, active: false };
    }
    if (old.perks.headStart) { fresh.cells.neuron = 15; fresh.bp = 1000; }
    if (old.perks.retained) for (const id of ['pattern', 'attention', 'shortTerm', 'synaptogenesis']) fresh.research[id] = true;
    if (old.perks.reflexive) for (const r of D.research) if (r.branch === 'auto' && old.research[r.id]) fresh.research[r.id] = true;
    E.setState(fresh);
    bus.emit('prestige', { gain });
    return gain;
  };
  E.buyPerk = (id) => {
    const p = D.perkById[id];
    if (!p || perk(id)) return false;
    if (p.cost > s.enlightenment) { bus.emit('error', 'Not enough Enlightenment'); return false; }
    s.enlightenment -= p.cost;
    s.perks[id] = true;
    // perks that matter immediately
    if (id === 'retained') for (const rid of ['pattern', 'attention', 'shortTerm', 'synaptogenesis']) s.research[rid] = true;
    // bought at the very start of a run: the head start applies right away instead of next run
    if (id === 'headStart' && s.milestone <= 1) { s.cells.neuron = Math.max(s.cells.neuron, 15); s.bp += 1000; }
    E.derive();
    bus.emit('perk', { id });
    return true;
  };
})();
