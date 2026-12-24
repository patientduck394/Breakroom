/* Synthesized sound effects and a generative ambient soundtrack (Web Audio, no files). */
(() => {
  const A = (LBC.audio = {});
  let ctx = null, master, sfx, music, pad, echo;
  let lastClick = 0, musicTimer = null, nextBar = 0, bar = 0;
  const settings = () => LBC.engine.state().settings;

  // C major pentatonic, two octaves
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
  const CHORDS = [
    [130.81, 196.0, 246.94, 329.63], // Cmaj7
    [110.0, 164.81, 261.63, 329.63], // Am7
    [87.31, 174.61, 220.0, 329.63],  // Fmaj7
    [98.0, 146.83, 246.94, 293.66],  // G6
  ];

  A.init = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; return; }
    const comp = ctx.createDynamicsCompressor();
    master = ctx.createGain(); sfx = ctx.createGain(); music = ctx.createGain();
    sfx.connect(master); music.connect(master); master.connect(comp); comp.connect(ctx.destination);
    // soft lowpass for the pad, feedback delay for plucks
    pad = ctx.createBiquadFilter(); pad.type = 'lowpass'; pad.frequency.value = 900; pad.connect(music);
    echo = ctx.createDelay(1); echo.delayTime.value = 0.42;
    const fb = ctx.createGain(); fb.gain.value = 0.35;
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(music);
    A.apply();
    nextBar = ctx.currentTime + 0.3;
    musicTimer = setInterval(scheduleMusic, 250);
  };

  A.apply = () => {
    if (!ctx) return;
    const st = settings(), now = ctx.currentTime;
    master.gain.setTargetAtTime(st.muted ? 0 : st.master, now, 0.05);
    sfx.gain.setTargetAtTime(st.sfx, now, 0.05);
    music.gain.setTargetAtTime(st.music * 0.55, now, 0.3);
  };

  const live = () => ctx && ctx.state === 'running' && !settings().muted;

  function tone({ freq, type = 'sine', dur = 0.15, vol = 0.2, attack = 0.005, when = 0, slide = null, dest = sfx, detune = 0 }) {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
  }

  A.click = () => {
    if (!live()) return;
    const now = performance.now();
    if (now - lastClick < 40) return;
    lastClick = now;
    const f = PENTA[Math.floor(Math.random() * 5)];
    tone({ freq: f, dur: 0.12, vol: 0.12, slide: f * 1.02 });
    tone({ freq: f / 2, type: 'triangle', dur: 0.08, vol: 0.06 });
  };
  A.buy = () => {
    if (!live()) return;
    tone({ freq: 659.25, type: 'triangle', dur: 0.12, vol: 0.14 });
    tone({ freq: 987.77, type: 'triangle', dur: 0.2, vol: 0.12, when: 0.06 });
  };
  A.upgrade = () => {
    if (!live()) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.25, vol: 0.11, when: i * 0.05 }));
  };
  A.research = () => {
    if (!live()) return;
    tone({ freq: 880, dur: 0.9, vol: 0.13 });
    tone({ freq: 1318.5, dur: 0.7, vol: 0.07, when: 0.02 });
    tone({ freq: 1760, dur: 0.5, vol: 0.04, when: 0.08 });
  };
  A.connect = (on) => {
    if (!live()) return;
    tone({ freq: on ? 300 : 900, type: 'sawtooth', dur: 0.25, vol: 0.05, slide: on ? 900 : 300 });
    tone({ freq: on ? 1200 : 600, dur: 0.2, vol: 0.08, when: 0.12 });
  };
  A.unlock = () => {
    if (!live()) return;
    [261.63, 329.63, 392, 523.25].forEach((f, i) => {
      tone({ freq: f, type: 'triangle', dur: 1.6, vol: 0.1, when: i * 0.09, attack: 0.02 });
      tone({ freq: f * 2, dur: 1.2, vol: 0.04, when: i * 0.09 + 0.02 });
    });
  };
  A.good = () => {
    if (!live()) return;
    for (let i = 0; i < 6; i++) tone({ freq: PENTA[2 + Math.floor(Math.random() * 6)], dur: 0.18, vol: 0.07, when: i * 0.045 });
  };
  A.bad = () => {
    if (!live()) return;
    tone({ freq: 220, type: 'sawtooth', dur: 0.7, vol: 0.05, slide: 90, dest: pad });
    tone({ freq: 110, type: 'sine', dur: 0.8, vol: 0.12, slide: 70 });
  };
  A.error = () => {
    if (!live()) return;
    tone({ freq: 160, type: 'square', dur: 0.12, vol: 0.04 });
  };
  A.prestige = () => {
    if (!live()) return;
    [130.81, 196, 261.63, 329.63, 392, 523.25, 659.25, 783.99].forEach((f, i) =>
      tone({ freq: f, type: 'triangle', dur: 2.8, vol: 0.07, when: i * 0.12, attack: 0.4 }));
  };

  function scheduleMusic() {
    if (!ctx || ctx.state !== 'running' || document.hidden) return;
    const st = settings();
    if (st.muted || st.music <= 0) { nextBar = ctx.currentTime + 0.3; return; }
    while (nextBar < ctx.currentTime + 1) {
      const chord = CHORDS[bar % CHORDS.length];
      const barLen = 8;
      const t0 = nextBar - ctx.currentTime;
      for (const f of chord) {
        for (const det of [-6, 6]) {
          tone({ freq: f, type: 'triangle', dur: barLen + 1.5, vol: 0.035, attack: 2.5, when: Math.max(0, t0), dest: pad, detune: det });
        }
      }
      // a handful of gentle plucks over the bar
      const notes = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < notes; i++) {
        const when = Math.max(0, t0) + 0.5 + Math.random() * (barLen - 1);
        const f = PENTA[Math.floor(Math.random() * PENTA.length)] / (Math.random() < 0.5 ? 2 : 1);
        tone({ freq: f, dur: 1.4, vol: 0.05, attack: 0.01, when, dest: echo });
        tone({ freq: f, dur: 1.2, vol: 0.04, attack: 0.01, when, dest: music });
      }
      nextBar += barLen;
      bar++;
    }
  }
})();
