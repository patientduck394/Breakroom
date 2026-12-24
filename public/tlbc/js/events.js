/* Random events: floating thought bubbles to catch, Brain Fog, and the occasional Existential Crisis. */
(() => {
  const Ev = (LBC.events = {});
  const E = LBC.engine, D = LBC.data, U = LBC.util, bus = LBC.bus;
  const BUBBLE_LIFE = 13;
  let timer = 25, layer = null;
  const bubbles = [];

  const ICONS = {
    cup: '<path d="M6 10h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M17 12h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M9 3c0 2 2 2 2 4M13 3c0 2 2 2 2 4"/>',
    cloud: '<path d="M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 9a4.5 4.5 0 0 1 0 9z"/>',
    drop: '<path d="M12 3c3 4.5 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 3-6.5 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
    note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  };
  Ev.icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  Ev.init = (el) => { layer = el; };
  Ev.reset = () => { timer = 25; bubbles.splice(0).forEach((b) => b.el.remove()); };

  Ev.update = (dt) => {
    const s = E.state();
    if (s.milestone >= 2) {
      timer -= dt * E.d.eventRate;
      if (timer <= 0) {
        timer = U.rand(60, 140);
        Ev.spawn();
      }
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.age += dt;
      if (E.has('autopilot') && b.age > 2.5) { Ev.catch(b, true); continue; }
      if (b.age >= BUBBLE_LIFE) {
        b.el.classList.add('pop-miss');
        setTimeout(() => b.el.remove(), 400);
        bubbles.splice(i, 1);
      } else if (b.age > BUBBLE_LIFE - 3) b.el.classList.add('fading');
    }
  };

  Ev.spawn = (forceId) => {
    const s = E.state();
    let id = forceId;
    if (!id) {
      if (s.stats.eventsCaught === 0 && s.prestiges === 0) id = 'caffeine'; // first event is always friendly
      else {
        const options = Object.entries(D.events)
          .filter(([key, d]) => (!d.requires || d.requires(s)) && !(key === 'fog' && E.hasEffect('fog'))
            && !(key === 'crisis' && LBC.ui.modalOpen()))
          .map(([key, d]) => ({ key, weight: d.weight }));
        id = U.weighted(options).key;
      }
    }
    const def = D.events[id];
    if (def.good) return makeBubble(id);
    if (id === 'fog') {
      E.addEffect('fog');
      bus.emit('event', { id, good: false });
      bus.emit('toast', { text: def.msg, kind: 'bad' });
    }
    if (id === 'crisis') crisis();
  };

  function makeBubble(id) {
    if (!layer) return;
    const def = D.events[id];
    const el = U.el(`<button class="bubble" style="--x:${U.rand(12, 78)}%;--y:${U.rand(14, 70)}%" aria-label="Catch ${U.esc(def.name)}">
      ${Ev.icon(def.icon)}<span>${U.esc(def.name)}</span></button>`);
    const b = { id, el, age: 0 };
    el.addEventListener('click', (e) => { e.stopPropagation(); Ev.catch(b); });
    layer.appendChild(el);
    bubbles.push(b);
    bus.emit('bubble', { id });
  }

  Ev.catch = (b, auto = false) => {
    const i = bubbles.indexOf(b);
    if (i < 0) return;
    bubbles.splice(i, 1);
    b.el.classList.add('pop');
    setTimeout(() => b.el.remove(), 450);
    const s = E.state(), d = E.d, def = D.events[b.id];
    let text = def.msg;
    if (b.id === 'daydream') {
      const amount = Math.max(d.baseBps * 150 + d.click * 25, 50);
      E.gain(amount);
      text = `Daydreaming... you come back with ${U.fmt(amount)} Brainpower. Where were we?`;
    } else {
      E.addEffect(b.id);
      if (b.id === 'inspiration') {
        const ins = Math.max(d.baseIps * 30, 5);
        E.gainInsight(ins);
        text = `EUREKA! +${U.fmt(ins)} Insight, and Insight x5 for 30s.`;
      }
    }
    s.stats.eventsCaught++;
    bus.emit('event', { id: b.id, good: true, auto });
    bus.emit('toast', { text: (auto ? 'Autopilot: ' : '') + text, kind: 'good' });
  };

  function crisis() {
    const s = E.state(), d = E.d;
    const mult = s.milestone >= 7 ? 3 : 1;
    const bp = Math.max(d.baseBps * 120, d.click * 20) * mult;
    const ins = Math.max(d.baseIps * 180, 10) * mult;
    bus.emit('event', { id: 'crisis', good: false });
    LBC.ui.modal({
      title: 'Existential Crisis',
      kind: 'crisis',
      dismissable: false,
      body: `<p class="crisis-q">“${U.esc(U.pick(D.crisisLines))}”</p>
        <p class="muted">Production continues while you think about it. How do you cope?</p>`,
      actions: [
        { label: `Keep calm and keep thinking<small>+${U.fmt(bp)} Brainpower</small>`, onClick: () => {
          E.gain(bp); s.stats.crises++;
          bus.emit('toast', { text: 'You decide meaning is overrated. Back to work.', kind: 'good' });
        } },
        { label: `Contemplate the void<small>+${U.fmt(ins)} Insight</small>`, primary: true, onClick: () => {
          E.gainInsight(ins); s.stats.crises++;
          bus.emit('toast', { text: 'The void contemplates you back. You learn something.', kind: 'good' });
        } },
      ],
    });
  }
})();
