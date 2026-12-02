import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const DBG = !!process.env.DEBUG;
const CAP = 100000;
let work = 0;
let WORK_LIMIT = 500000;
const INSTANCE_WORK_LIMIT = 200000;
let instStart = 0;
let aborted = false;

function makeWs() {
  const N = 71, M = 37;
  return {
    E: new Uint8Array(N * M), B: new Uint8Array(N * M),
    E2: new Uint8Array(N * M), B2: new Uint8Array(N * M),
    cE: new Float64Array(N * M), cB: new Float64Array(N * M),
    pe: new Int16Array(N + 1), p1: new Int16Array(N + 1),
    forced: new Int8Array(N),
  };
}

// Analyze one line: clue = block lengths, line = Int8Array (0/1/2).
// Writes DP tables into ws, forced cells into ws.forced.
// Returns placement count (capped), or -1 when inconsistent / aborted.
function analyze(clue, line, ws) {
  work++;
  if (work > WORK_LIMIT) { aborted = true; return -1; }
  const n = line.length, m = clue.length, S = m + 1;
  const { E, B, E2, B2, cE, cB, pe, p1, forced } = ws;
  for (let i = 0; i < n; i++) { pe[i + 1] = pe[i] + (line[i] === 0 ? 1 : 0); p1[i + 1] = p1[i] + (line[i] === 1 ? 1 : 0); }
  E.fill(0, 0, (n + 1) * S); B.fill(0, 0, (n + 1) * S);
  E2.fill(0, 0, (n + 1) * S); B2.fill(0, 0, (n + 1) * S);
  cE.fill(0, 0, (n + 1) * S); cB.fill(0, 0, (n + 1) * S);
  const fillable = (a, b) => pe[b + 1] - pe[a] === 0;
  E[0] = 1; cE[0] = 1;
  for (let i = 1; i <= n; i++) {
    for (let b = 0; b <= m; b++) {
      const o = i * S + b, o1 = o - S;
      if (line[i - 1] !== 1 && (E[o1] || B[o1])) { E[o] = 1; const s = cE[o1] + cB[o1]; cE[o] = s > CAP ? CAP : s; }
      if (b > 0) {
        const L = clue[b - 1];
        if (i >= L && E[(i - L) * S + b - 1] && fillable(i - L, i - 1)) { B[o] = 1; cB[o] = cE[(i - L) * S + b - 1]; }
      }
    }
  }
  const last = n * S + m;
  if (!E[last] && !B[last]) return -1;
  E2[last] = 1;
  for (let i = n - 1; i >= 0; i--) {
    for (let b = m; b >= 0; b--) {
      const o = i * S + b, o1 = (i + 1) * S + b;
      if (line[i] !== 1 && (E2[o1] || B2[o1])) E2[o] = 1;
      if (b < m) {
        const L = clue[b];
        if (i + L <= n && E2[(i + L) * S + b + 1] && fillable(i, i + L - 1)) B2[o] = 1;
      }
    }
  }
  let count = cE[last] + cB[last]; if (count > CAP) count = CAP;
  forced.fill(2, 0, n);
  for (let i = 0; i < n; i++) {
    let cf = false, ce = false;
    if (line[i] !== 0) {
      for (let b = 0; b < m && !cf; b++) {
        const L = clue[b];
        for (let s = i - L + 1; s <= i; s++) {
          if (s < 0) continue;
          if (E[s * S + b] && B2[s * S + b]) { cf = true; break; }
        }
      }
    }
    if (line[i] !== 1) {
      for (let b = 0; b <= m; b++) {
        if ((E[i * S + b] || B[i * S + b]) && (E2[(i + 1) * S + b] || B2[(i + 1) * S + b])) { ce = true; break; }
      }
    }
    if (!cf && !ce) return -1;
    if (cf && !ce) forced[i] = 1;
    else if (ce && !cf) forced[i] = 0;
  }
  return count;
}

// Enumerate all placements of a line consistent with its current state.
// ws must hold the analyze() tables for this exact line. Returns {list, complete}.
function enumerate(clue, line, ws, cap) {
  const n = line.length, m = clue.length, S = m + 1;
  const { E, E2, pe, p1 } = ws;
  const fillable = (a, b) => pe[b + 1] - pe[a] === 0;
  const emptyable = (a, b) => a > b || p1[b + 1] - p1[a] === 0;
  const out = [];
  const cur = new Int8Array(n);
  let hitCap = false;
  (function rec(i, b) {
    if (hitCap) return;
    if (out.length >= cap) { hitCap = true; return; }
    if (b === m) {
      if (emptyable(i, n - 1)) {
        const p = cur.slice();
        for (let k = i; k < n; k++) p[k] = 0;
        out.push(p);
      }
      return;
    }
    const L = clue[b];
    for (let s = i; s + L <= n; s++) {
      if (hitCap) return;
      if (!E[s * S + b]) continue;
      if (!fillable(s, s + L - 1)) continue;
      if (s + L < n && line[s + L] === 1) continue;
      if (!E2[(s + L) * S + b + 1]) continue;
      if (!emptyable(i, s - 1)) continue;
      for (let k = i; k < s; k++) cur[k] = 0;
      for (let k = s; k < s + L; k++) cur[k] = 1;
      if (s + L < n) cur[s + L] = 0;
      rec(s + L + 1, b + 1);
    }
  })(0, 0);
  return { list: out, complete: !hitCap };
}

function solveInstance(W, H, rows, cols) {
  const N = W * H;
  const ws = makeWs();
  const counts = new Float64Array(H + W);
  const line = new Int8Array(Math.max(W, H));
  let nodes = 0;
  const NODE_LIMIT = 20000;
  const bestGrid = new Int8Array(N).fill(2);
  let bestUnk = N;
  const t0 = Date.now();

  function propagate(g, seeds) {
    const q = seeds.slice();
    const inQ = new Uint8Array(H + W);
    for (const id of seeds) inQ[id] = 1;
    while (q.length) {
      const id = q.pop();
      inQ[id] = 0;
      const isRow = id < H;
      const clue = isRow ? rows[id] : cols[id - H];
      const n = isRow ? W : H;
      if (isRow) for (let x = 0; x < W; x++) line[x] = g[id * W + x];
      else for (let y = 0; y < H; y++) line[y] = g[y * W + (id - H)];
      const c = analyze(clue, line.subarray(0, n), ws);
      if (c < 0) return false;
      counts[id] = c;
      const forced = ws.forced;
      for (let i = 0; i < n; i++) {
        if (forced[i] === 2) continue;
        const idx = isRow ? id * W + i : i * W + (id - H);
        if (g[idx] === 2) {
          g[idx] = forced[i];
          const other = isRow ? H + i : i;
          if (!inQ[other]) { q.push(other); inQ[other] = 1; }
        } else if (g[idx] !== forced[i]) return false;
      }
    }
    return true;
  }

  function propagateAll(g) {
    const s = [];
    for (let i = 0; i < H + W; i++) s.push(i);
    return propagate(g, s);
  }

  function probeCell(g, idx, v) {
    const g2 = g.slice();
    g2[idx] = v;
    const y = (idx / W) | 0, x = idx % W;
    return propagate(g2, [y, H + x]) ? 0 : 1;
  }

  function probeLine(g, lineId) {
    const isRow = lineId < H;
    const n = isRow ? W : H;
    let progress = 0;
    for (let i = 0; i < n; i++) {
      const idx = isRow ? lineId * W + i : i * W + (lineId - H);
      if (g[idx] !== 2) continue;
      const bad1 = probeCell(g, idx, 1);
      const bad0 = probeCell(g, idx, 0);
      if (bad1 && bad0) return -1;
      if (bad1) { g[idx] = 0; progress = 1; }
      else if (bad0) { g[idx] = 1; progress = 1; }
      if (aborted) return -1;
      if (progress) {
        if (!propagate(g, [(idx / W) | 0, H + (idx % W)])) return -1;
      }
    }
    return progress;
  }

  function countUnk(g) {
    const rowU = new Int16Array(H), colU = new Int16Array(W);
    let unk = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y * W + x] === 2) { unk++; rowU[y]++; colU[x]++; }
    return { unk, rowU, colU };
  }

  function pickLine(rowU, colU) {
    let bestLine = -1, bestCount = Infinity;
    for (let id = 0; id < H + W; id++) {
      const u = id < H ? rowU[id] : colU[id - H];
      if (u > 0 && counts[id] < bestCount) { bestCount = counts[id]; bestLine = id; }
    }
    return bestLine;
  }

  function search(g) {
    nodes++;
    if (aborted || nodes > NODE_LIMIT || work - instStart > INSTANCE_WORK_LIMIT) return null;
    if (!propagateAll(g)) return null;
    if (aborted) return null;
    let { unk, rowU, colU } = countUnk(g);
    if (unk < bestUnk) { bestUnk = unk; bestGrid.set(g); }
    if (unk === 0) return g;
    for (let round = 0; round < 3; round++) {
      const lineId = pickLine(rowU, colU);
      if (lineId < 0) break;
      const r = probeLine(g, lineId);
      if (r < 0) return null;
      if (aborted) return null;
      if (r === 0) break;
      if (!propagateAll(g)) return null;
      if (aborted) return null;
      ({ unk, rowU, colU } = countUnk(g));
      if (unk < bestUnk) { bestUnk = unk; bestGrid.set(g); }
      if (unk === 0) return g;
    }
    const bestLine = pickLine(rowU, colU);
    const isRow = bestLine < H;
    const clue = isRow ? rows[bestLine] : cols[bestLine - H];
    const n = isRow ? W : H;
    if (isRow) for (let x = 0; x < W; x++) line[x] = g[bestLine * W + x];
    else for (let y = 0; y < H; y++) line[y] = g[y * W + (bestLine - H)];
    const c = analyze(clue, line.subarray(0, n), ws);
    if (c < 0) return null;
    const { list, complete } = enumerate(clue, line.subarray(0, n), ws, 512);
    if (complete && list.length > 1) {
      for (const p of list) {
        const g2 = g.slice();
        for (let i = 0; i < n; i++) {
          const idx = isRow ? bestLine * W + i : i * W + (bestLine - H);
          g2[idx] = p[i];
        }
        const r = search(g2);
        if (r) return r;
        if (aborted) return null;
      }
      return null;
    }
    let cell = -1;
    for (let i = 0; i < n; i++) {
      const idx = isRow ? bestLine * W + i : i * W + (bestLine - H);
      if (g[idx] === 2) { cell = idx; break; }
    }
    for (const v of [1, 0]) {
      const g2 = g.slice();
      g2[cell] = v;
      const r = search(g2);
      if (r) return r;
      if (aborted) return null;
    }
    return null;
  }

  instStart = work;
  const start = new Int8Array(N).fill(2);
  const res = search(start);
  if (DBG) console.error(`solved=${!!res} nodes=${nodes} work=${work} unk=${bestUnk} ms=${Date.now() - t0}`);
  return res || bestGrid;
}

for (const id of readdirSync(I).sort()) {
  const lines = readFileSync(join(I, id, 'puzzle.txt'), 'utf8').trim().split('\n');
  const [W, H] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(' ').map(Number));
  const rows = lines.slice(1, 1 + H).map(clue);
  const cols = lines.slice(1 + H, 1 + H + W).map(clue);
  const grid = solveInstance(W, H, rows, cols);
  const out = [];
  for (let y = 0; y < H; y++) {
    let s = '';
    for (let x = 0; x < W; x++) s += grid[y * W + x] === 1 ? '#' : '.';
    out.push(s);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), out.join('\n') + '\n');
}
if (DBG) console.error(`total work=${work} aborted=${aborted}`);
