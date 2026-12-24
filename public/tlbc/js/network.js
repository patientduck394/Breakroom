/* The brain view: the Last Brain Cell itself, cell clusters, dendrites, pathways and signal pulses on a canvas. */
(() => {
  const N = (LBC.network = {});
  const E = LBC.engine, D = LBC.data, U = LBC.util, bus = LBC.bus;
  let cv, cx, W = 0, H = 0, dpr = 1, t = 0, last = 0;
  let center = { x: 0, y: 0 }, R = 60, orbit = 150;
  const floaters = [], particles = [], pulses = [];
  const pulseAcc = {};
  const mouse = { x: 0, y: 0, inside: false };
  let bounce = 0, blink = 0, nextBlink = 2, selected = null, hover = null, lastAutoFloat = 0;
  const reduce = () => E.state().settings.reduceMotion;

  N.init = (canvas) => {
    cv = canvas;
    cx = cv.getContext('2d');
    const resize = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      layout();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    resize();

    cv.addEventListener('pointermove', (e) => {
      const p = pos(e);
      mouse.x = p.x; mouse.y = p.y; mouse.inside = true;
      hover = hitNode(p.x, p.y);
      cv.style.cursor = hover || hitCell(p.x, p.y) ? 'pointer' : 'default';
    });
    cv.addEventListener('pointerleave', () => { mouse.inside = false; hover = null; });
    cv.addEventListener('pointerdown', (e) => {
      const p = pos(e);
      if (hitCell(p.x, p.y)) {
        const amount = E.click();
        bounce = 1;
        N.floater(p.x + U.rand(-10, 10), p.y - 10, '+' + U.fmt(amount, true), '#ffd166');
        burst(p.x, p.y, '#ff8fab', reduce() ? 3 : 8);
        return;
      }
      const node = hitNode(p.x, p.y);
      if (node) nodeClick(node.id);
      else selected = null;
    });

    bus.on('autoclick', ({ amount }) => {
      const now = performance.now();
      if (now - lastAutoFloat < 450) return;
      lastAutoFloat = now;
      const a = U.rand(0, Math.PI * 2);
      N.floater(center.x + Math.cos(a) * R * 0.8, center.y + Math.sin(a) * R * 0.8, '+' + U.fmt(amount, true), 'rgba(255,209,102,.75)', 0.8);
      bounce = Math.max(bounce, 0.35);
    });
    bus.on('buyCell', ({ id }) => {
      const n = nodes().find((x) => x.id === id);
      if (n) burst(n.x, n.y, D.cellById[id].color, reduce() ? 4 : 14);
    });
    bus.on('pathway', () => { selected = null; });

    requestAnimationFrame(frame);
  };

  N.deselect = () => { selected = null; };
  N.getSelected = () => selected;

  const pos = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function layout() {
    center = { x: W / 2, y: H * 0.5 };
    const m = Math.min(W, H);
    R = U.clamp(m * 0.15, 38, 96);
    orbit = U.clamp(m * 0.36, R + 60, Math.min(W, H) / 2 - 34);
  }

  // Cell clusters sit at fixed angles so the brain keeps its shape as it grows.
  function nodes() {
    const s = E.state();
    const out = [];
    D.cells.forEach((c, i) => {
      if (!E.cellUnlocked(c)) return;
      const a = -Math.PI / 2 + (i * Math.PI * 2) / D.cells.length + Math.PI / D.cells.length;
      const n = s.cells[c.id];
      const ox = Math.cos(a) * orbit * (W > H * 1.3 ? 1.25 : 1);
      out.push({
        id: c.id, cell: c, count: n,
        x: center.x + ox, y: center.y + Math.sin(a) * orbit,
        r: n ? U.clamp(13 + Math.log10(n + 1) * 7, 13, 30) : 11,
      });
    });
    return out;
  }
  const hitCell = (x, y) => Math.hypot(x - center.x, y - center.y) < R * 1.08;
  const hitNode = (x, y) => nodes().find((n) => Math.hypot(x - n.x, y - n.y) < n.r + 12) || null;

  function nodeClick(id) {
    if (!E.networkUnlocked()) { bus.emit('showTab', 'cells'); return; }
    if (!selected) { selected = id; bus.emit('nodeSelected', id); return; }
    if (selected === id) { selected = null; bus.emit('nodeSelected', null); return; }
    const a = selected;
    selected = null;
    bus.emit('nodeSelected', null);
    E.connectCells(a, id);
  }

  N.floater = (x, y, text, color, scale = 1) => {
    if (floaters.length > 40) floaters.shift();
    floaters.push({ x, y, text, color, life: 1, scale });
  };
  function burst(x, y, color, n) {
    for (let i = 0; i < n && particles.length < 160; i++) {
      const a = Math.random() * Math.PI * 2, sp = U.rand(40, 160);
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color, size: U.rand(1.5, 3.5) });
    }
  }

  /* ---------- drawing ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (document.hidden || !W) return;
    t += dt;
    const s = E.state(), d = E.d;
    const caffeinated = E.hasEffect('caffeine'), foggy = E.hasEffect('fog');
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, W, H);

    drawInstrument(s);
    const ns = nodes();
    const byId = Object.fromEntries(ns.map((n) => [n.id, n]));

    // dendrites from each cluster to the cell, with pulses scaled to that cluster's share of output
    for (const n of ns) {
      if (!n.count) continue;
      const c = n.cell.color;
      cx.strokeStyle = hexA(c, 0.22);
      cx.lineWidth = 1.5;
      cx.beginPath();
      const mx = (n.x + center.x) / 2 + Math.sin(t * 0.7 + n.x) * 10, my = (n.y + center.y) / 2 + Math.cos(t * 0.6 + n.y) * 10;
      cx.moveTo(n.x, n.y);
      cx.quadraticCurveTo(mx, my, center.x, center.y);
      cx.stroke();
      const share = d.cellBps[n.id] || 0;
      const rate = n.cell.special === 'focus' ? 0.6 : U.clamp(0.4 + Math.log10(share + 1) * 0.5, 0.3, 5);
      pulseAcc[n.id] = (pulseAcc[n.id] || 0) + rate * dt * (reduce() ? 0.4 : 1);
      if (pulseAcc[n.id] >= 1 && pulses.length < 120) {
        pulseAcc[n.id] = 0;
        pulses.push({ from: n.id, to: 'core', p: 0, speed: U.rand(0.5, 0.8), color: c, mx, my });
      }
    }

    // pathways
    const sel = selected;
    for (const p of D.pathways) {
      const st = s.pathways[p.id], A = byId[p.a], B = byId[p.b];
      if (!A || !B) continue;
      const active = st && st.active && d.pathwayValues[p.id];
      const candidate = sel && (sel === p.a || sel === p.b);
      if (!st && !candidate) continue;
      const bend = bendPoint(A, B);
      if (active) {
        cx.lineWidth = 7; cx.strokeStyle = hexA(A.cell.color, 0.1);
        curve(A, B, bend);
        cx.lineWidth = 2.2;
        const g = cx.createLinearGradient(A.x, A.y, B.x, B.y);
        g.addColorStop(0, hexA(A.cell.color, 0.9)); g.addColorStop(1, hexA(B.cell.color, 0.9));
        cx.strokeStyle = g;
        curve(A, B, bend);
        if (Math.random() < dt * 2.2 && pulses.length < 120) {
          const fwd = Math.random() < 0.5;
          pulses.push({ from: fwd ? p.a : p.b, to: fwd ? p.b : p.a, p: 0, speed: U.rand(0.35, 0.6), color: '#ffffff', mx: bend.x, my: bend.y });
        }
      } else {
        cx.setLineDash([4, 6]);
        cx.lineWidth = 1.5;
        cx.strokeStyle = candidate ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.18)';
        curve(A, B, bend);
        cx.setLineDash([]);
      }
    }

    // pulses
    for (let i = pulses.length - 1; i >= 0; i--) {
      const q = pulses[i];
      q.p += q.speed * dt;
      const A = byId[q.from], B = q.to === 'core' ? center : byId[q.to];
      if (!A || !B || q.p >= 1) { pulses.splice(i, 1); continue; }
      const x = bez(A.x, q.mx, B.x, q.p), y = bez(A.y, q.my, B.y, q.p);
      cx.fillStyle = hexA(q.color, 0.25);
      cx.beginPath(); cx.arc(x, y, 5, 0, 7); cx.fill();
      cx.fillStyle = q.color;
      cx.beginPath(); cx.arc(x, y, 2, 0, 7); cx.fill();
    }

    for (const n of ns) drawNode(n, sel, byId);
    drawCore(d, caffeinated, foggy);

    // particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt * 1.6;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94;
      cx.globalAlpha = p.life;
      cx.fillStyle = p.color;
      cx.beginPath(); cx.arc(p.x, p.y, p.size, 0, 7); cx.fill();
    }
    cx.globalAlpha = 1;

    // floating numbers
    cx.textAlign = 'center';
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt * 0.9;
      if (f.life <= 0) { floaters.splice(i, 1); continue; }
      f.y -= dt * 46;
      cx.globalAlpha = Math.min(1, f.life * 1.5);
      cx.font = `700 ${Math.round(17 * f.scale)}px Fredoka, system-ui, sans-serif`;
      cx.fillStyle = f.color;
      cx.fillText(f.text, f.x, f.y);
    }
    cx.globalAlpha = 1;
  }

  function drawInstrument(s) {
    // scope rings and rotating tick marks: a scientific instrument looking at one very small brain
    cx.lineWidth = 1;
    cx.strokeStyle = 'rgba(160,220,230,.07)';
    for (const k of [0.55, 1, 1.45]) {
      cx.beginPath(); cx.arc(center.x, center.y, orbit * k, 0, 7); cx.stroke();
    }
    const ticks = 72, rr = orbit * 1.45;
    const spin = reduce() ? 0 : t * 0.03;
    cx.strokeStyle = 'rgba(160,220,230,.13)';
    cx.beginPath();
    for (let i = 0; i < ticks; i++) {
      const a = spin + (i / ticks) * Math.PI * 2, len = i % 6 === 0 ? 9 : 4;
      cx.moveTo(center.x + Math.cos(a) * rr, center.y + Math.sin(a) * rr);
      cx.lineTo(center.x + Math.cos(a) * (rr - len), center.y + Math.sin(a) * (rr - len));
    }
    cx.stroke();
    // sweeping scan line
    if (!reduce()) {
      const a = t * 0.5;
      const g = cx.createLinearGradient(center.x, center.y, center.x + Math.cos(a) * rr, center.y + Math.sin(a) * rr);
      g.addColorStop(0, 'rgba(111,214,200,0)'); g.addColorStop(1, 'rgba(111,214,200,.12)');
      cx.strokeStyle = g; cx.lineWidth = 2;
      cx.beginPath(); cx.moveTo(center.x, center.y); cx.lineTo(center.x + Math.cos(a) * rr, center.y + Math.sin(a) * rr); cx.stroke();
    }
  }

  function drawNode(n, sel, byId) {
    const c = n.cell.color;
    const isHover = hover && hover.id === n.id, isSel = sel === n.id;
    const partner = sel && sel !== n.id && E.pathwayBetween(sel, n.id);
    const r = n.r * (isHover ? 1.08 : 1);
    if (!n.count) {
      cx.setLineDash([3, 4]);
      cx.strokeStyle = hexA(c, 0.5); cx.lineWidth = 1.5;
      cx.beginPath(); cx.arc(n.x, n.y, r, 0, 7); cx.stroke();
      cx.setLineDash([]);
    } else {
      const g = cx.createRadialGradient(n.x - r * 0.3, n.y - r * 0.3, 1, n.x, n.y, r * 1.6);
      g.addColorStop(0, hexA(c, 0.95)); g.addColorStop(0.55, hexA(c, 0.45)); g.addColorStop(1, hexA(c, 0));
      cx.fillStyle = g;
      cx.beginPath(); cx.arc(n.x, n.y, r * 1.6, 0, 7); cx.fill();
      cx.fillStyle = hexA(c, 0.9);
      cx.beginPath(); cx.arc(n.x, n.y, r * 0.62, 0, 7); cx.fill();
      // satellites: one per owned cell, up to 16
      const k = Math.min(16, n.count);
      cx.fillStyle = c;
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2 + t * (0.4 + (i % 3) * 0.12) * (reduce() ? 0 : 1);
        const rr = r + 6 + (i % 2) * 4;
        cx.beginPath(); cx.arc(n.x + Math.cos(a) * rr, n.y + Math.sin(a) * rr, 1.8, 0, 7); cx.fill();
      }
    }
    if (isSel || partner) {
      cx.strokeStyle = isSel ? '#fff' : 'rgba(255,255,255,.6)';
      cx.lineWidth = 2;
      cx.setLineDash(isSel ? [] : [3, 3]);
      cx.beginPath(); cx.arc(n.x, n.y, r + 14 + Math.sin(t * 5) * 2, 0, 7); cx.stroke();
      cx.setLineDash([]);
    }
    cx.textAlign = 'center';
    cx.font = '600 12px Nunito, system-ui, sans-serif';
    cx.fillStyle = 'rgba(234,242,240,.85)';
    const below = n.y > center.y - 5;
    const ly = below ? n.y + r + 24 : n.y - r - 32;
    cx.fillText(n.cell.name, n.x, ly);
    cx.font = '700 12px Fredoka, system-ui, sans-serif';
    cx.fillStyle = hexA(c, 0.95);
    cx.fillText(n.count ? U.fmt(n.count) : 'empty', n.x, ly + 14);
  }

  function drawCore(d, caffeinated, foggy) {
    bounce *= 0.86;
    const jitter = caffeinated && !reduce() ? 1.6 : 0;
    const x = center.x + U.rand(-jitter, jitter), y = center.y + U.rand(-jitter, jitter);
    const r = R * (1 + bounce * 0.08);
    const glowR = r * (1.9 + Math.sin(t * 2) * 0.05);
    const glow = cx.createRadialGradient(x, y, r * 0.6, x, y, glowR);
    glow.addColorStop(0, 'rgba(255,111,145,.35)'); glow.addColorStop(1, 'rgba(255,111,145,0)');
    cx.fillStyle = glow;
    cx.beginPath(); cx.arc(x, y, glowR, 0, 7); cx.fill();

    // little dendrite "hairs"
    cx.strokeStyle = 'rgba(255,143,171,.55)'; cx.lineWidth = 2.2; cx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const wob = Math.sin(t * 1.5 + i) * 0.12;
      cx.beginPath();
      cx.moveTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
      cx.quadraticCurveTo(x + Math.cos(a + wob) * r * 1.25, y + Math.sin(a + wob) * r * 1.25,
        x + Math.cos(a + wob * 2) * r * 1.42, y + Math.sin(a + wob * 2) * r * 1.42);
      cx.stroke();
      cx.fillStyle = 'rgba(255,170,190,.8)';
      cx.beginPath(); cx.arc(x + Math.cos(a + wob * 2) * r * 1.42, y + Math.sin(a + wob * 2) * r * 1.42, 2.6, 0, 7); cx.fill();
    }

    // wobbly membrane
    const pts = 48;
    cx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const k = 1 + 0.035 * Math.sin(3 * a + t * 1.3) + 0.025 * Math.sin(5 * a - t * 0.9);
      const px = x + Math.cos(a) * r * k, py = y + Math.sin(a) * r * k;
      i ? cx.lineTo(px, py) : cx.moveTo(px, py);
    }
    const body = cx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
    body.addColorStop(0, '#ffd0dc'); body.addColorStop(0.45, '#ff8fab'); body.addColorStop(1, '#e0557d');
    cx.fillStyle = body;
    cx.fill();
    cx.strokeStyle = 'rgba(255,220,230,.6)'; cx.lineWidth = 2; cx.stroke();

    // face
    nextBlink -= 1 / 60;
    if (nextBlink <= 0) { blink = 1; nextBlink = U.rand(2.5, 6); }
    blink = Math.max(0, blink - 0.12);
    const lookX = mouse.inside ? U.clamp((mouse.x - x) / W, -0.5, 0.5) : Math.sin(t * 0.4) * 0.2;
    const lookY = mouse.inside ? U.clamp((mouse.y - y) / H, -0.5, 0.5) : 0;
    const eyeOpen = foggy ? 0.45 : caffeinated ? 1.25 : 1;
    const ey = y - r * 0.1;
    for (const side of [-1, 1]) {
      const ex = x + side * r * 0.32;
      const eh = r * 0.2 * eyeOpen * (1 - blink * 0.9);
      cx.fillStyle = '#fff';
      cx.beginPath(); cx.ellipse(ex, ey, r * 0.16, Math.max(1, eh), 0, 0, 7); cx.fill();
      if (eh > 2) {
        cx.fillStyle = '#2a1520';
        const pr = r * (caffeinated ? 0.06 : 0.085);
        cx.beginPath(); cx.arc(ex + lookX * r * 0.14, ey + lookY * r * 0.14, pr, 0, 7); cx.fill();
        cx.fillStyle = '#fff';
        cx.beginPath(); cx.arc(ex + lookX * r * 0.14 - pr * 0.35, ey + lookY * r * 0.14 - pr * 0.4, pr * 0.35, 0, 7); cx.fill();
      }
    }
    // cheeks
    cx.fillStyle = 'rgba(255,80,120,.35)';
    for (const side of [-1, 1]) { cx.beginPath(); cx.ellipse(x + side * r * 0.52, y + r * 0.18, r * 0.11, r * 0.07, 0, 0, 7); cx.fill(); }
    // mouth
    cx.strokeStyle = '#5a1f33'; cx.lineWidth = Math.max(2, r * 0.045); cx.lineCap = 'round';
    cx.beginPath();
    const my = y + r * 0.3;
    if (foggy) {
      cx.moveTo(x - r * 0.16, my);
      for (let i = 1; i <= 8; i++) cx.lineTo(x - r * 0.16 + (i * r * 0.32) / 8, my + Math.sin(i * 1.6 + t * 4) * r * 0.025);
      cx.stroke();
    } else if (caffeinated || bounce > 0.5) {
      cx.fillStyle = '#5a1f33';
      cx.ellipse(x, my, r * 0.12, r * 0.09 + bounce * r * 0.04, 0, 0, Math.PI);
      cx.fill();
    } else {
      cx.arc(x, my - r * 0.08, r * 0.14, 0.2 * Math.PI, 0.8 * Math.PI);
      cx.stroke();
    }

    // brain fog: drifting grey puffs
    if (foggy) {
      for (let i = 0; i < 7; i++) {
        const a = t * 0.3 + i * 0.9;
        const fx = x + Math.cos(a) * r * 0.9, fy = y + Math.sin(a * 1.3) * r * 0.5;
        cx.fillStyle = 'rgba(190,200,205,.22)';
        cx.beginPath(); cx.arc(fx, fy, r * 0.45, 0, 7); cx.fill();
      }
    }
  }

  /* ---------- geometry helpers ---------- */
  function bendPoint(A, B) {
    // curve pathways outward, away from the cell, so they read as an outer ring
    const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
    const dx = mx - center.x, dy = my - center.y, len = Math.hypot(dx, dy) || 1;
    const push = orbit * 0.35;
    return { x: mx + (dx / len) * push, y: my + (dy / len) * push };
  }
  function curve(A, B, m) {
    cx.beginPath(); cx.moveTo(A.x, A.y); cx.quadraticCurveTo(m.x, m.y, B.x, B.y); cx.stroke();
  }
  const bez = (a, m, b, p) => (1 - p) * (1 - p) * a + 2 * (1 - p) * p * m + p * p * b;
  function hexA(hex, a) {
    if (hex[0] !== '#') return hex;
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
})();
