/* All game content: cells, pathways, upgrades, research, milestones, perks, events, flavor text.
   Effects are implemented in engine.js, which reads these ids. */
(() => {
  const D = (LBC.data = {});

  /* ---------- Brain cells ---------- */
  D.cells = [
    {
      id: 'neuron', name: 'Neuron', short: 'NEU', color: '#ff8fab',
      baseCost: 10, growth: 1.15, bps: 1, upgrade: 'myelin',
      desc: 'Fires. Mostly on purpose.',
      unlock: () => true, unlockHint: '',
    },
    {
      id: 'focus', name: 'Focus Cell', short: 'FOC', color: '#ffd166',
      baseCost: 150, growth: 1.2, bps: 0,
      desc: 'Produces nothing. Stares at the other cells until they work harder.',
      special: 'focus',
      unlock: (s) => s.research.attention, unlockHint: 'Research Selective Attention',
    },
    {
      id: 'creative', name: 'Creative Cell', short: 'CRE', color: '#c9a7ff',
      baseCost: 1500, growth: 1.17, bps: 5, upgrade: 'brainstorm',
      desc: 'Has ideas. Some of them are even about thinking.',
      special: 'creative',
      unlock: (s) => s.research.daydream, unlockHint: 'Research Daydream Circuitry',
    },
    {
      id: 'memory', name: 'Memory Cell', short: 'MEM', color: '#6fd6c8',
      baseCost: 12000, growth: 1.16, bps: 45, upgrade: 'mnemonic',
      desc: 'Remembers things while you are away. Forgets where it left the keys.',
      special: 'memory',
      unlock: (s) => s.research.hippocampus, unlockHint: 'Research Hippocampus Online',
    },
    {
      id: 'logic', name: 'Logic Cell', short: 'LOG', color: '#7cc3ff',
      baseCost: 140000, growth: 1.16, bps: 300, upgrade: 'syllogism',
      desc: 'If A then B. If B then more Brainpower. Q.E.D.',
      special: 'logic',
      unlock: (s) => s.research.prefrontal, unlockHint: 'Research Prefrontal Logic',
    },
    {
      id: 'mirror', name: 'Mirror Neuron', short: 'MIR', color: '#ffa36c',
      baseCost: 2.5e6, growth: 1.16, bps: 1800, upgrade: 'empathyTraining',
      desc: 'Copies whatever the other cells are doing, but with feeling.',
      unlock: (s) => s.research.mirrorSystems, unlockHint: 'Research Mirror Systems',
    },
    {
      id: 'quantum', name: 'Quantum Neuron', short: 'QNT', color: '#e9eeff',
      baseCost: 6e7, growth: 1.16, bps: 12000, upgrade: 'schrodinger',
      desc: 'Simultaneously thinking and not thinking until observed.',
      unlock: (s) => s.research.quantumCoherence, unlockHint: 'Research Quantum Coherence',
    },
    {
      id: 'dream', name: 'Dream Cell', short: 'DRM', color: '#9ff0b4',
      baseCost: 1.5e9, growth: 1.16, bps: 90000, upgrade: 'dreamJournal',
      desc: 'Dreams in high definition. Occasionally about being a much bigger brain.',
      unlock: (s) => s.perks.thirdEye, unlockHint: 'Enlightenment perk: Third Eye',
    },
  ];
  D.cellById = Object.fromEntries(D.cells.map((c) => [c.id, c]));

  /* ---------- Neural pathways (connections between cell types) ----------
     effect kinds: cell (multiply one cell type or 'all'), insight, offline (flat efficiency), events (rate)
     strength = 1 + k * count(per) * connectionPower */
  D.pathways = [
    { id: 'attentionLoop', a: 'neuron', b: 'focus', name: 'Attention Loop', cost: 400,
      effects: [{ kind: 'cell', target: 'neuron', per: 'focus', k: 0.01 }],
      text: 'Neurons +1% per Focus Cell' },
    { id: 'flowState', a: 'focus', b: 'creative', name: 'Flow State', cost: 4000,
      effects: [{ kind: 'insight', per: 'focus', k: 0.01 }],
      text: 'Insight +1% per Focus Cell' },
    { id: 'muscleMemory', a: 'neuron', b: 'memory', name: 'Muscle Memory', cost: 30000,
      effects: [{ kind: 'cell', target: 'neuron', per: 'memory', k: 0.015 }],
      text: 'Neurons +1.5% per Memory Cell' },
    { id: 'nostalgia', a: 'creative', b: 'memory', name: 'Nostalgia', cost: 60000,
      effects: [{ kind: 'cell', target: 'memory', per: 'creative', k: 0.01 }, { kind: 'offline', flat: 0.1 }],
      text: 'Memory Cells +1% per Creative Cell, offline efficiency +10%' },
    { id: 'eureka', a: 'creative', b: 'logic', name: 'Eureka Engine', cost: 400000,
      effects: [{ kind: 'insight', per: 'logic', k: 0.015 }, { kind: 'events', flat: 0.3 }],
      text: 'Insight +1.5% per Logic Cell, random events 30% more often' },
    { id: 'reasoning', a: 'logic', b: 'neuron', name: 'Reasoning', cost: 500000,
      effects: [{ kind: 'cell', target: 'all', per: 'logic', k: 0.003 }],
      text: 'All cells +0.3% per Logic Cell' },
    { id: 'planning', a: 'memory', b: 'logic', name: 'Long-Term Planning', cost: 800000,
      effects: [{ kind: 'cell', target: 'logic', per: 'memory', k: 0.01 }, { kind: 'offline', flat: 0.1 }],
      text: 'Logic Cells +1% per Memory Cell, offline efficiency +10%' },
    { id: 'empathy', a: 'mirror', b: 'focus', name: 'Empathy', cost: 8e6,
      effects: [{ kind: 'cell', target: 'mirror', per: 'focus', k: 0.01 }],
      text: 'Mirror Neurons +1% per Focus Cell' },
    { id: 'monkeySee', a: 'mirror', b: 'neuron', name: 'Monkey See, Monkey Do', cost: 1.5e7,
      effects: [{ kind: 'cell', target: 'neuron', per: 'mirror', k: 0.03 }],
      text: 'Neurons +3% per Mirror Neuron' },
    { id: 'superposition', a: 'quantum', b: 'logic', name: 'Superposition', cost: 2e8,
      effects: [{ kind: 'cell', target: 'quantum', per: 'logic', k: 0.01 }],
      text: 'Quantum Neurons +1% per Logic Cell' },
    { id: 'entanglement', a: 'quantum', b: 'memory', name: 'Entanglement', cost: 5e8,
      effects: [{ kind: 'cell', target: 'all', per: 'quantum', k: 0.003 }],
      text: 'All cells +0.3% per Quantum Neuron' },
    { id: 'lucidDreaming', a: 'dream', b: 'creative', name: 'Lucid Dreaming', cost: 5e9,
      effects: [{ kind: 'cell', target: 'dream', per: 'creative', k: 0.01 }, { kind: 'insight', per: 'dream', k: 0.03 }],
      text: 'Dream Cells +1% per Creative Cell, Insight +3% per Dream Cell' },
  ];
  D.pathwayById = Object.fromEntries(D.pathways.map((p) => [p.id, p]));

  /* ---------- Upgrades (leveled, escalating cost) ---------- */
  const x2 = (l) => 'x' + 2 ** l;
  D.upgrades = [
    { id: 'sharper', name: 'Sharper Thoughts', baseCost: 30, growth: 10, max: 10,
      desc: 'Each click of the cell thinks twice as hard.',
      show: (s) => s.runTotal >= 15, value: (l) => x2(l) + ' click power' },
    { id: 'myelin', name: 'Myelin Insulation', baseCost: 100, growth: 25, max: 8,
      desc: 'Wraps Neurons in fatty insulation. Signals go zoom. Neurons x2.',
      show: (s) => s.cells.neuron >= 5, value: (l) => x2(l) + ' Neuron output' },
    { id: 'echo', name: 'Echoing Thoughts', baseCost: 800, growth: 12, max: 5,
      desc: 'Every click also adds 1% of your Brainpower per second.',
      show: (s) => s.cells.neuron >= 12, value: (l) => '+' + l + '% of BP/s per click' },
    { id: 'tunnelVision', name: 'Tunnel Vision', baseCost: 1500, growth: 20, max: 5,
      desc: 'Focus Cells are 20% more effective (base +3% each).',
      show: (s) => s.cells.focus >= 3, value: (l) => '+' + (3 * (1 + 0.2 * l)).toFixed(1) + '% per Focus Cell' },
    { id: 'curiosity', name: 'Curiosity', baseCost: 1200, growth: 8, max: 10,
      desc: 'Insight production +25% (compounding).',
      show: (s) => Object.keys(s.research).length >= 1, value: (l) => 'x' + (1.25 ** l).toFixed(2) + ' Insight' },
    { id: 'neuroplasticity', name: 'Neuroplasticity', baseCost: 5000, growth: 14, max: 12,
      desc: 'The whole brain rewires itself. All production +25% (compounding).',
      show: (s) => s.research.abstract, value: (l) => 'x' + (1.25 ** l).toFixed(2) + ' all production' },
    { id: 'brainstorm', name: 'Brainstorming', baseCost: 9000, growth: 25, max: 8,
      desc: 'Creative Cells x2 Brainpower and +25% Insight.',
      show: (s) => s.cells.creative >= 3, value: (l) => x2(l) + ' BP, +' + 25 * l + '% Insight' },
    { id: 'powerNap', name: 'Power Nap', baseCost: 3000, growth: 6, max: 6,
      desc: 'Offline production efficiency +5%.',
      show: (s) => s.research.shortTerm, value: (l) => '+' + 5 * l + '% offline efficiency' },
    { id: 'synapticGain', name: 'Synaptic Gain', baseCost: 20000, growth: 15, max: 8,
      desc: 'Neural pathways are 20% stronger.',
      show: (s) => s.research.synaptogenesis, value: (l) => '+' + 20 * l + '% connection strength' },
    { id: 'quickReflexes', name: 'Quick Reflexes', baseCost: 6000, growth: 8, max: 8,
      desc: 'Auto-Think performs 1 more thought per second.',
      show: (s) => s.research.autonomic, value: (l) => '+' + l + ' auto-thoughts/s' },
    { id: 'mnemonic', name: 'Mnemonic Devices', baseCost: 80000, growth: 25, max: 8,
      desc: 'Memory Cells x2. Offline time limit +1 hour.',
      show: (s) => s.cells.memory >= 3, value: (l) => x2(l) + ' Memory, +' + l + 'h offline' },
    { id: 'luckyThoughts', name: 'Lucky Thoughts', baseCost: 40000, growth: 10, max: 5,
      desc: 'Random events happen 15% more often.',
      show: (s) => s.milestone >= 2 && s.stats.eventsCaught >= 1, value: (l) => '+' + 15 * l + '% event rate' },
    { id: 'syllogism', name: 'Syllogisms', baseCost: 900000, growth: 25, max: 8,
      desc: 'Logic Cells x2. All Logic Cells are mortal. Socrates is a Logic Cell.',
      show: (s) => s.cells.logic >= 3, value: (l) => x2(l) + ' Logic output' },
    { id: 'empathyTraining', name: 'Empathy Training', baseCost: 1.5e7, growth: 25, max: 8,
      desc: 'Mirror Neurons x2. They feel your pain, then double it.',
      show: (s) => s.cells.mirror >= 3, value: (l) => x2(l) + ' Mirror output' },
    { id: 'schrodinger', name: "Schrödinger's Synapse", baseCost: 4e8, growth: 25, max: 8,
      desc: 'Quantum Neurons x2, probably.',
      show: (s) => s.cells.quantum >= 3, value: (l) => x2(l) + ' Quantum output' },
    { id: 'dreamJournal', name: 'Dream Journal', baseCost: 1e10, growth: 25, max: 8,
      desc: 'Dream Cells x2. Written in crayon at 3am.',
      show: (s) => s.cells.dream >= 3, value: (l) => x2(l) + ' Dream output' },
  ];
  D.upgradeById = Object.fromEntries(D.upgrades.map((u) => [u.id, u]));

  /* ---------- Research (costs Insight) ---------- */
  D.branches = {
    neural: { name: 'Neural Development', color: '#ff8fab' },
    cog: { name: 'Cognitive Development', color: '#ffd166' },
    mem: { name: 'Memory', color: '#6fd6c8' },
    auto: { name: 'Automation', color: '#7cc3ff' },
  };
  D.research = [
    { id: 'pattern', branch: 'cog', name: 'Pattern Matching', cost: 8, req: [],
      desc: 'All Brainpower production x1.5. You notice that numbers go up.' },
    { id: 'attention', branch: 'neural', name: 'Selective Attention', cost: 15, req: [],
      desc: 'Discover the Focus Cell, which boosts all production.' },
    { id: 'shortTerm', branch: 'mem', name: 'Short-Term Memory', cost: 25, req: [],
      desc: 'Offline efficiency 20% → 35%, offline limit 2h → 4h. Unlocks Power Nap.' },
    { id: 'autonomic', branch: 'auto', name: 'Autonomic Nervous System', cost: 40, req: ['pattern'],
      desc: 'Unlock Auto-Think: the cell thinks 2 times per second on its own.' },
    { id: 'synaptogenesis', branch: 'neural', name: 'Synaptogenesis', cost: 60, req: ['attention'],
      desc: 'Unlock the Neural Network: connect cell types into pathways (2 slots).' },
    { id: 'daydream', branch: 'neural', name: 'Daydream Circuitry', cost: 100, req: ['attention'],
      desc: 'Discover the Creative Cell, which produces Insight.' },
    { id: 'abstract', branch: 'cog', name: 'Abstract Thought', cost: 160, req: ['pattern'],
      desc: 'Unlocks the Neuroplasticity upgrade (compounding global multiplier).' },
    { id: 'reflexes', branch: 'auto', name: 'Reflexes', cost: 250, req: ['autonomic'],
      desc: 'Unlock the Neuron autobuyer.' },
    { id: 'hippocampus', branch: 'neural', name: 'Hippocampus Online', cost: 400, req: ['daydream'],
      desc: 'Discover the Memory Cell: solid output and better offline production.' },
    { id: 'longTerm', branch: 'mem', name: 'Long-Term Memory', cost: 700, req: ['shortTerm', 'hippocampus'],
      desc: 'Offline efficiency 35% → 50%, offline limit 4h → 8h.' },
    { id: 'cortical', branch: 'neural', name: 'Cortical Expansion', cost: 1200, req: ['synaptogenesis'],
      desc: '+2 neural pathway slots.' },
    { id: 'metacognition', branch: 'cog', name: 'Metacognition', cost: 2000, req: ['abstract'],
      desc: 'All production x2. Thinking about thinking about Brainpower.' },
    { id: 'habits', branch: 'auto', name: 'Habit Formation', cost: 3000, req: ['reflexes'],
      desc: 'Autobuyers for every cell type.' },
    { id: 'prefrontal', branch: 'neural', name: 'Prefrontal Logic', cost: 4500, req: ['hippocampus'],
      desc: 'Discover the Logic Cell, which strengthens every neural pathway.' },
    { id: 'eidetic', branch: 'mem', name: 'Eidetic Memory', cost: 7000, req: ['longTerm'],
      desc: 'Permanent: pathways you have built stay built through Enlightenment.' },
    { id: 'lateral', branch: 'cog', name: 'Lateral Thinking', cost: 25000, req: ['metacognition'],
      desc: 'Insight production x2.' },
    { id: 'subconscious', branch: 'auto', name: 'Subconscious', cost: 40000, req: ['habits'],
      desc: 'Upgrade autobuyer: buys the cheapest affordable upgrade.' },
    { id: 'whiteMatter', branch: 'neural', name: 'White Matter Highways', cost: 120000, req: ['cortical', 'prefrontal'],
      desc: '+2 pathway slots and pathways +50% stronger.' },
    { id: 'engram', branch: 'mem', name: 'Engram Formation', cost: 250000, req: ['eidetic'],
      desc: 'Permanent: +5% production for each milestone you have ever reached.' },
    { id: 'bigBrain', branch: 'cog', name: 'Big Brain Energy', cost: 600000, req: ['lateral'],
      desc: 'All production x3.' },
    { id: 'autopilot', branch: 'auto', name: 'Autopilot', cost: 1e6, req: ['subconscious'],
      desc: 'Auto-research the cheapest topic and auto-catch good random events.' },
    { id: 'mirrorSystems', branch: 'neural', name: 'Mirror Systems', cost: 2e6, req: ['prefrontal'], milestone: 6,
      desc: 'Discover the Mirror Neuron.' },
    { id: 'remSleep', branch: 'mem', name: 'REM Sleep', cost: 5e6, req: ['engram'],
      desc: 'Offline efficiency 50% → 75%, offline limit 8h → 12h.' },
    { id: 'galaxyBrain', branch: 'cog', name: 'Galaxy Brain', cost: 3e7, req: ['bigBrain'], milestone: 7,
      desc: 'All production x5. Your thoughts now have their own gravity.' },
    { id: 'quantumCoherence', branch: 'neural', name: 'Quantum Coherence', cost: 1.5e8, req: ['mirrorSystems'], milestone: 8,
      desc: 'Discover the Quantum Neuron.' },
  ];
  D.researchById = Object.fromEntries(D.research.map((r) => [r.id, r]));

  /* ---------- Intelligence milestones (by Brainpower earned this run) ---------- */
  D.milestones = [
    { name: 'Single Brain Cell', at: 0, text: 'It is just you. Everyone else left.' },
    { name: 'Basic Awareness', at: 100, text: 'You are aware. Of what, unclear. Research unlocked.' },
    { name: 'Recognizing Patterns', at: 5000, text: 'Hey, that cloud looks like a cloud. Random events begin. Statistics unlocked.' },
    { name: 'Remembering Your Name', at: 150000, text: 'It is... Kevin? Close enough. +1 pathway slot.' },
    { name: 'Understanding Mathematics', at: 5e6, text: '2 + 2 = 4. Mostly. Enlightenment revealed.' },
    { name: 'Developing Common Sense', at: 1.5e8, text: 'Do not lick batteries. Enlightenment is now available.' },
    { name: 'Understanding Other People', at: 2e10, text: 'They are also confused. Mirror Systems research unlocked.' },
    { name: 'Comprehending Philosophy', at: 2e12, text: 'Existential crises now pay triple. Galaxy Brain research unlocked.' },
    { name: 'Understanding Quantum Physics', at: 2e14, text: 'You both understand and do not. Quantum Coherence research unlocked.' },
    { name: 'Comprehending the Universe', at: 5e16, text: 'You understand everything. Except why you walked into this room.' },
    { name: 'Understanding Your Tax Return', at: 1e20, text: 'Truly, nothing is beyond you now.' },
  ];
  D.milestoneMult = 1.2; // global production multiplier per milestone reached

  /* ---------- Enlightenment ---------- */
  // gain = floor(scale * (runTotal / base) ^ power): about 10 at first unlock, a few hundred late game
  D.prestige = { minMilestone: 5, base: 1.5e8, scale: 10, power: 0.2, perPoint: 0.05 };
  D.perks = [
    { id: 'headStart', name: 'Head Start', cost: 1, desc: 'Start every run with 15 Neurons and 1,000 Brainpower.' },
    { id: 'clicking', name: 'Clicking Intensifies', cost: 1, desc: 'Clicking the cell is 5x stronger.' },
    { id: 'lucid', name: 'Lucid Mind', cost: 2, desc: 'Random events 50% more often. Brain Fog lasts half as long.' },
    { id: 'deepSleep', name: 'Deep Sleep', cost: 2, desc: 'Offline efficiency +20% and offline limit +12 hours.' },
    { id: 'retained', name: 'Retained Knowledge', cost: 3, desc: 'Start each run with Pattern Matching, Selective Attention, Short-Term Memory and Synaptogenesis.' },
    { id: 'insightful', name: 'Insightful', cost: 3, desc: 'Insight production x3.' },
    { id: 'expanded', name: 'Expanded Consciousness', cost: 4, desc: '+2 neural pathway slots.' },
    { id: 'reflexive', name: 'Muscle Reflex', cost: 5, desc: 'Automation research is kept through Enlightenment.' },
    { id: 'compound', name: 'Compound Wisdom', cost: 8, desc: 'Production +25% for every Enlightenment you have performed.' },
    { id: 'thirdEye', name: 'Third Eye', cost: 12, desc: 'Discover the Dream Cell, a new cell type, and the Lucid Dreaming pathway.' },
  ];
  D.perkById = Object.fromEntries(D.perks.map((p) => [p.id, p]));

  /* ---------- Random events ---------- */
  D.events = {
    caffeine: { name: 'Caffeine', good: true, weight: 24, dur: 30, prodMult: 3, icon: 'cup',
      msg: 'Caffeine detected! Everything is fine! Production x3 for 30s!' },
    daydream: { name: 'Daydreaming', good: true, weight: 22, icon: 'cloud',
      msg: 'You drift off and come back with a pocketful of Brainpower.' },
    shower: { name: 'Shower Thought', good: true, weight: 14, dur: 20, clickMult: 10, icon: 'drop',
      msg: 'What if clicking was ten times better? It is now. For 20s.' },
    earworm: { name: 'Earworm', good: true, weight: 10, dur: 25, autoClicks: 6, icon: 'note',
      msg: 'A song is stuck in your head. You think along to the beat: +6 thoughts/s.' },
    inspiration: { name: 'Sudden Inspiration', good: true, weight: 14, dur: 30, insightMult: 5, icon: 'bulb',
      msg: 'EUREKA. Insight x5 for 30s.', requires: (s) => s.milestone >= 1 },
    fog: { name: 'Brain Fog', good: false, weight: 9, dur: 24, prodMult: 0.5,
      msg: 'Brain Fog rolls in. Production halved. Click the cell to shake it off!' },
    crisis: { name: 'Existential Crisis', good: false, weight: 7,
      requires: (s) => s.milestone >= 3 },
  };

  D.crisisLines = [
    'Why am I managing a brain? Who is managing me? Is there a brain cell for this?',
    'If a neuron fires and nobody notices, did it make Brainpower?',
    'What if I am just a thought that some other brain cell is having?',
    'Everyone else left. Was it something I thought?',
    'Is Brainpower even real, or is it just numbers going up?',
    'Do my thoughts belong to me, or am I just renting them?',
  ];

  /* ---------- Flavor ticker, by milestone tier ---------- */
  D.ticker = [
    ['Status report: one (1) brain cell remaining.', 'The other cells left a note. It just says "good luck".', 'You are doing your best. It shows. Not in a good way.', 'Breathing: automatic, thankfully.', 'Somewhere, a body is trying to remember a phone number. It is your fault.'],
    ['You are now aware that you are breathing manually.', 'Awareness achieved. Regret pending.', 'The body asks for directions. You point vaguely.', 'You have noticed your own tongue. Sorry.'],
    ['Pattern detected: numbers go up when you click.', 'You see faces in electrical outlets now.', 'Every third thought is about snacks. This is a pattern.', 'Recognized a pattern in the patterns. Dizzy.'],
    ['Your name is Kevin. Probably. Do not check.', 'You remembered your name and immediately forgot your password.', 'The body waved at someone. It was not their name either.'],
    ['You understand fractions. Most of them.', 'Calculated the tip in under a minute. Personal best.', 'Discovered that 0.1 + 0.2 is weird. Chose peace.'],
    ['Learned not to touch the stove. Twice.', 'You now own a reasonable number of houseplants.', 'Common sense installed. Some features disabled for your safety.'],
    ['Other people also have brains? Unsettling.', 'You understood a joke at the right moment.', 'Small talk subroutine: "crazy weather, huh?"'],
    ['If a tree falls, the Brainpower still counts.', 'You read a philosophy book. It read you back.', 'Cogito, ergo clicko.'],
    ['You both know and do not know where your keys are.', 'Your neurons fire in eleven dimensions now.', 'The cat is fine. Probably. Possibly.'],
    ['You understand the universe. It is mostly hydrogen and paperwork.', 'Dark matter was behind the couch.', 'The answer was 42 Brainpower all along.'],
    ['Line 31b makes sense now. You weep.', 'You have achieved the impossible. Deductions itemized.'],
  ];
})();
