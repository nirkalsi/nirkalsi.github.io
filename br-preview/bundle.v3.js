(function(w){// MathEngine: pure logic, no UI. All randomness comes from the injected rng.
const BELL = 'BELL', WILD = 'WILD', SCAT = 'STAR';

function prepare(cfg) {
  const rows = cfg.grid.rows, reels = cfg.grid.reels;
  const symIds = cfg.symbols.map(s => s.id);
  const pays = {};
  for (const s of cfg.symbols) if (s.pays) pays[s.id] = s.pays;
  const tables = cfg.reelWeights.map(w => {
    const ids = Object.keys(w); const cum = []; let t = 0;
    for (const id of ids) { t += w[id]; cum.push(t); }
    return { ids, cum, total: t };
  });
  const vw = cfg.bell.valueWeights; const vcum = []; let vt = 0;
  for (const v of vw) { vt += v.w; vcum.push(vt); }
  return { cfg, rows, reels, pays, tables, vw, vcum, vt, symIds };
}

function pickSym(tab, rng) {
  const r = rng.next() * tab.total;
  for (let i = 0; i < tab.cum.length; i++) if (r < tab.cum[i]) return tab.ids[i];
  return tab.ids[tab.ids.length - 1];
}
function pickBellValue(P, rng) {
  const r = rng.next() * P.vt;
  for (let i = 0; i < P.vcum.length; i++) if (r < P.vcum[i]) return P.vw[i];
  return P.vw[P.vw.length - 1];
}

function spinGrid(P, rng) {
  const g = [];
  for (let r = 0; r < P.reels; r++) {
    const col = [];
    for (let y = 0; y < P.rows; y++) col.push(pickSym(P.tables[r], rng));
    g.push(col);
  }
  return g;
}

function evalLines(P, g) {
  const { cfg } = P; let total = 0; const wins = [];
  for (let li = 0; li < cfg.lines.length; li++) {
    const line = cfg.lines[li];
    const syms = line.map((row, r) => g[r][row]);
    let base = null, n = 0;
    for (let r = 0; r < syms.length; r++) {
      const s = syms[r];
      if (s === BELL || s === SCAT) break;
      if (s === WILD) { n++; continue; }
      if (base === null) base = s;
      if (s === base) n++; else break;
    }
    if (n >= 2) {
      let sym = base;
      if (sym === null) sym = cfg.wildPaysAs || null;
      if (sym && P.pays[sym]) {
        const pay = P.pays[sym][n];
        if (pay) { total += pay; wins.push({ line: li, sym, n, pay }); }
      }
    }
  }
  return { total, wins }; // total in multiples of line bet
}

function scatterWin(P, g) {
  let n = 0; for (const col of g) for (const s of col) if (s === SCAT) n++;
  const p = P.cfg.scatterPays[n >= 5 ? 5 : n] || 0; // multiples of total bet
  return { n, pay: p };
}

function countBells(g) { let n = 0; for (const c of g) for (const s of c) if (s === BELL) n++; return n; }

// Runs a complete spin incl. the whole bell feature. Returns an OutcomeRecord (win in multiples of TOTAL bet).
function playSpin(P, rng, opts = {}) {
  const { cfg } = P; const nLines = cfg.lines.length;
  const g = spinGrid(P, rng);
  const lw = evalLines(P, g); const sc = scatterWin(P, g);
  let win = lw.total / nLines + sc.pay;
  const out = { lineWins: opts.trace ? lw.wins : undefined, scatterCount: sc.n, baseGrid: opts.keepGrids ? g : undefined, lineWin: lw.total / nLines, scatterWin: sc.pay, feature: null, jackpots: [], totalWin: 0 };
  const baseBellVals = new Map(); // idx -> {value|jackpot}: values shown on reel bells
  for (let r = 0; r < P.reels; r++) for (let y = 0; y < P.rows; y++)
    if (g[r][y] === BELL) baseBellVals.set(r * P.rows + y, pickBellValue(P, rng));
  out.baseBellVals = [...baseBellVals.entries()].map(([idx, bv]) => ({ idx, bv }));
  if (countBells(g) >= cfg.bell.triggerCount) {
    const cells = P.reels * P.rows;
    const locked = new Map(baseBellVals); // shown values carry into the feature unchanged
    const tr = opts.trace ? { initial: [], steps: [], payouts: [] } : null;
    for (const [idx, bv] of baseBellVals) { if (tr) tr.initial.push({ idx, bv }); }
    let respins = cfg.bell.respins, steps = 0, grand = 0, major = false;
    const fp = cfg.bell.fillProbabilityByLockedCount;
    while (respins > 0 && locked.size < cells) {
      steps++;
      const p = fp[Math.min(locked.size, cells - 1)] ?? fp[Object.keys(fp).pop()];
      let landed = 0; const lstep = [];
      for (let i = 0; i < cells; i++) {
        if (locked.has(i)) continue;
        if (rng.next() < p) { const bv = pickBellValue(P, rng); locked.set(i, bv); landed++; if (tr) lstep.push({ idx: i, bv }); }
      }
      respins = landed ? cfg.bell.respins : respins - 1;
      if (tr) tr.steps.push({ landed: lstep, respinsLeft: respins });
    }
    const full = locked.size === cells;
    let sum = 0; const jps = [];
    const pay = (idx, amt, label) => { if (tr) tr.payouts.push({ idx, amt, label }); };
    for (const [idx, v] of locked.entries()) {
      const before = sum;
      if (v.jackpot === 'MINI') { jps.push('MINI'); sum += cfg.jackpots.MINI; }
      else if (v.jackpot === 'MINOR') { jps.push('MINOR'); sum += cfg.jackpots.MINOR; }
      else if (v.jackpot === 'MAJOR') { if (!major) { major = true; jps.push('MAJOR'); sum += cfg.jackpots.MAJOR; } else sum += cfg.bell.grandBellFallback; }
      else if (v.jackpot === 'GRAND') grand++;
      else sum += v.value * (full ? cfg.bell.fullScreenMultiplier : 1);
      pay(idx, sum - before, v.jackpot || null);
    }
    if (grand >= 3 || full) { jps.push('GRAND'); sum += cfg.jackpots.GRAND; pay(-1, cfg.jackpots.GRAND, 'GRAND'); }
    else sum += grand * cfg.bell.grandBellFallback;
    win += sum;
    out.feature = { triggered: true, steps, bells: locked.size, total: sum, full, trace: tr };
    out.jackpots = jps;
  }
  const cap = cfg.maxWinMultiplier;
  out.totalWin = Math.min(win, cap);
  out.capped = win > cap;
  return out;
}

function validateConfig(cfg) {
  const errs = [];
  if (!cfg.grid || !cfg.lines?.length) errs.push('grid/lines missing');
  for (const l of cfg.lines || []) if (l.length !== cfg.grid.reels || l.some(r => r < 0 || r >= cfg.grid.rows)) errs.push('bad line ' + l);
  if (cfg.reelWeights?.length !== cfg.grid.reels) errs.push('reelWeights count');
  if (!(cfg.bell.triggerCount >= 3)) errs.push('triggerCount');
  return errs;
}

const CFG={
 "id": "classic_fruits",
 "grid": {
  "reels": 5,
  "rows": 3
 },
 "lines": [
  [
   1,
   1,
   1,
   1,
   1
  ],
  [
   0,
   0,
   0,
   0,
   0
  ],
  [
   2,
   2,
   2,
   2,
   2
  ],
  [
   0,
   1,
   2,
   1,
   0
  ],
  [
   2,
   1,
   0,
   1,
   2
  ],
  [
   0,
   0,
   1,
   2,
   2
  ],
  [
   2,
   2,
   1,
   0,
   0
  ],
  [
   1,
   0,
   0,
   0,
   1
  ],
  [
   1,
   2,
   2,
   2,
   1
  ],
  [
   0,
   1,
   1,
   1,
   0
  ],
  [
   2,
   1,
   1,
   1,
   2
  ],
  [
   1,
   0,
   1,
   2,
   1
  ],
  [
   1,
   2,
   1,
   0,
   1
  ],
  [
   0,
   1,
   0,
   1,
   0
  ],
  [
   2,
   1,
   2,
   1,
   2
  ],
  [
   1,
   1,
   0,
   1,
   1
  ],
  [
   1,
   1,
   2,
   1,
   1
  ],
  [
   0,
   0,
   2,
   0,
   0
  ],
  [
   2,
   2,
   0,
   2,
   2
  ],
  [
   0,
   2,
   2,
   2,
   0
  ]
 ],
 "wildPaysAs": null,
 "symbols": [
  {
   "id": "SEVEN",
   "pays": {
    "3": 50,
    "4": 250,
    "5": 1250
   }
  },
  {
   "id": "WATERMELON",
   "pays": {
    "3": 25,
    "4": 100,
    "5": 500
   }
  },
  {
   "id": "GRAPES",
   "pays": {
    "3": 25,
    "4": 100,
    "5": 500
   }
  },
  {
   "id": "PLUM",
   "pays": {
    "3": 10,
    "4": 25,
    "5": 125
   }
  },
  {
   "id": "ORANGE",
   "pays": {
    "3": 10,
    "4": 25,
    "5": 125
   }
  },
  {
   "id": "LEMON",
   "pays": {
    "3": 10,
    "4": 25,
    "5": 125
   }
  },
  {
   "id": "CHERRY",
   "pays": {
    "2": 4,
    "3": 10,
    "4": 25,
    "5": 125
   }
  },
  {
   "id": "STAR"
  },
  {
   "id": "WILD"
  },
  {
   "id": "BELL"
  }
 ],
 "scatterPays": {
  "3": 2,
  "4": 10,
  "5": 50
 },
 "reelWeights": [
  {
   "SEVEN": 4,
   "WATERMELON": 7,
   "GRAPES": 7,
   "PLUM": 10,
   "ORANGE": 10,
   "LEMON": 10,
   "CHERRY": 10,
   "STAR": 3,
   "BELL": 6
  },
  {
   "SEVEN": 4,
   "WATERMELON": 7,
   "GRAPES": 7,
   "PLUM": 10,
   "ORANGE": 10,
   "LEMON": 10,
   "CHERRY": 10,
   "STAR": 3,
   "WILD": 3,
   "BELL": 6
  },
  {
   "SEVEN": 4,
   "WATERMELON": 7,
   "GRAPES": 7,
   "PLUM": 10,
   "ORANGE": 10,
   "LEMON": 10,
   "CHERRY": 10,
   "STAR": 3,
   "WILD": 3,
   "BELL": 6
  },
  {
   "SEVEN": 4,
   "WATERMELON": 7,
   "GRAPES": 7,
   "PLUM": 10,
   "ORANGE": 10,
   "LEMON": 10,
   "CHERRY": 10,
   "STAR": 3,
   "WILD": 3,
   "BELL": 6
  },
  {
   "SEVEN": 4,
   "WATERMELON": 7,
   "GRAPES": 7,
   "PLUM": 10,
   "ORANGE": 10,
   "LEMON": 10,
   "CHERRY": 10,
   "STAR": 3,
   "BELL": 6
  }
 ],
 "bell": {
  "triggerCount": 5,
  "respins": 3,
  "valueWeights": [
   {
    "value": 1,
    "w": 330
   },
   {
    "value": 2,
    "w": 200
   },
   {
    "value": 3,
    "w": 140
   },
   {
    "value": 5,
    "w": 100
   },
   {
    "value": 10,
    "w": 40
   },
   {
    "value": 25,
    "w": 10
   },
   {
    "value": 50,
    "w": 4
   },
   {
    "value": 100,
    "w": 2
   },
   {
    "jackpot": "MINI",
    "w": 5
   },
   {
    "jackpot": "MINOR",
    "w": 2
   },
   {
    "jackpot": "MAJOR",
    "w": 1
   },
   {
    "jackpot": "GRAND",
    "w": 0.5
   }
  ],
  "fillProbabilityByLockedCount": {
   "6": 0.0696,
   "7": 0.0638,
   "8": 0.058,
   "9": 0.0522,
   "10": 0.0464,
   "11": 0.0406,
   "12": 0.0348,
   "13": 0.029,
   "14": 0.0174,
   "5": 0.0696
  },
  "fullScreenMultiplier": 2,
  "grandBellFallback": 25
 },
 "jackpots": {
  "MINI": 10,
  "MINOR": 25,
  "MAJOR": 250,
  "GRAND": 1000
 },
 "maxWinMultiplier": 5000
};
const rng={next(){const a=new Uint32Array(2);crypto.getRandomValues(a);return ((a[0]>>>5)*67108864+(a[1]>>>6))/9007199254740992;}};
w.MathEngine={prepare,playSpin,validateConfig,CFG,rng};})(window);