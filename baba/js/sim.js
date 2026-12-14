// 沙流模擬（網頁原型版）。規則逐行照 tools/sandsim/sim.py，不可自行改規則。
// 多了一層「顆粒編號」(ids) 只為了畫面能追蹤每顆移動做補間，不影響規則。
// 一致性由 tools/sandsim/test_web_parity.mjs 對照 Python 結果把關。

const MOVABLE = new Set(['s', 'g', 'w', 'r', 'u']);
const HEAVY = new Set(['s', 'g', 'r', 'u']); // 比水重、只會往下與斜下
const GATES_CLOSED = new Set(['a', 'b', 'c', 'd', 'e', 'f']);
const GATES_OPEN = new Set(['A', 'B', 'C', 'D', 'E', 'F']);

export class Level {
  constructor(data) {
    this.data = data;
    this.id = data.id;
    this.title = data.title || '';
    this.grid = data.grid.map((r) => r.split(''));
    this.h = this.grid.length;
    this.w = this.grid[0].length;
    for (const r of this.grid) if (r.length !== this.w) throw new Error(`${this.id}: 每列寬度要一樣`);
    this.goal = new Set();
    this.void = new Set();
    this.goalR = new Set(); // 紅槽
    this.goalU = new Set(); // 藍槽
    this.ids = this.grid.map((r) => r.map(() => 0));
    let nextId = 1;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.grid[y][x];
        if (c === 'G') { this.goal.add(key(x, y)); this.grid[y][x] = '.'; }
        else if (c === 'X') { this.void.add(key(x, y)); this.grid[y][x] = '.'; }
        else if (c === 'R') { this.goalR.add(key(x, y)); this.grid[y][x] = '.'; }
        else if (c === 'U') { this.goalU.add(key(x, y)); this.grid[y][x] = '.'; }
        if (MOVABLE.has(this.grid[y][x])) this.ids[y][x] = nextId++;
      }
    }
    this.target = data.target;
    this.maxSandInGoal = data.max_sand_in_goal ?? null;
    this.par = data.par ?? null;
    this.redTarget = data.red_target ?? 0;
    this.blueTarget = data.blue_target ?? 0;
    this.maxMix = data.max_mix ?? 0;
    this.tick = 0;
    this.moves = 0;
    this.lostGold = 0;
    this.gateUnder = new Map();
    // 畫面用：這個 tick 的移動紀錄 [id, fromX, fromY, toX, toY, kind, fellIntoVoid]
    this.lastMoves = [];
  }

  // ---------- 玩家操作 ----------
  act(action) {
    const [kind, k] = action.split(' ');
    this.moves += 1;
    let hit = false;
    if (kind === 'pin') {
      for (const row of this.grid) for (let x = 0; x < row.length; x++) if (row[x] === k) { row[x] = '.'; hit = true; }
      if (!hit) throw new Error(`${this.id}: 沒有栓 ${k}`);
    } else if (kind === 'gate') {
      const lo = k.toLowerCase(), up = k.toUpperCase();
      for (const row of this.grid) for (let x = 0; x < row.length; x++) {
        if (row[x] === lo) { row[x] = up; hit = true; }
        else if (row[x] === up) { row[x] = lo; hit = true; }
      }
      // 顆粒正停在開著的閘門格上：閘門照樣切換（記在 gateUnder），顆粒離開後才看得到
      for (const [pos, c] of this.gateUnder) {
        if (c === lo) { this.gateUnder.set(pos, up); hit = true; }
        else if (c === up) { this.gateUnder.set(pos, lo); hit = true; }
      }
      if (!hit) throw new Error(`${this.id}: 沒有閘門 ${k}`);
    } else throw new Error(action);
  }

  // ---------- 物理 ----------
  free(x, y, forCell) {
    if (!(x >= 0 && x < this.w && y >= 0 && y < this.h)) return false;
    const c = this.grid[y][x];
    if (c === '.' || GATES_OPEN.has(c)) return true;
    return HEAVY.has(forCell) && c === 'w';
  }

  step() {
    let moved = false;
    this.lastMoves = [];
    const done = this.grid.map((r) => r.map(() => false));
    const leftFirst = this.tick % 2 === 0;
    const xs = [];
    if (leftFirst) for (let x = 0; x < this.w; x++) xs.push(x);
    else for (let x = this.w - 1; x >= 0; x--) xs.push(x);
    for (let y = this.h - 1; y >= 0; y--) {
      for (const x of xs) {
        const c = this.grid[y][x];
        if (!MOVABLE.has(c) || done[y][x]) continue;
        const [d1, d2] = leftFirst ? [-1, 1] : [1, -1];
        const tries = HEAVY.has(c)
          ? [[0, 1], [d1, 1], [d2, 1]]
          : [[0, 1], [d1, 1], [d2, 1], [d1, 0], [d2, 0]];
        for (const [dx, dy] of tries) {
          const nx = x + dx, ny = y + dy;
          if (dx !== 0 && dy === 1 && !this.free(x + dx, y, c)) continue;
          if (!this.free(nx, ny, c)) continue;
          const other = this.grid[ny][nx];
          const under = GATES_OPEN.has(other) ? '.' : other;
          const myId = this.ids[y][x];
          const otherId = this.ids[ny][nx];
          this.grid[ny][nx] = c;
          this.ids[ny][nx] = myId;
          if (GATES_OPEN.has(other)) this.gateUnder.set(key(nx, ny), other);
          const k0 = key(x, y);
          const restore = this.gateUnder.get(k0);
          this.gateUnder.delete(k0);
          this.grid[y][x] = restore ? restore : (under === 'w' ? 'w' : '.');
          // 沙沉進水裡：水跟沙交換位置，水的編號也要跟著換
          this.ids[y][x] = (!restore && under === 'w') ? otherId : 0;
          done[ny][nx] = true;
          moved = true;
          let fell = false;
          if (this.void.has(key(nx, ny))) {
            if (c === 'g') this.lostGold += 1;
            const kn = key(nx, ny);
            this.grid[ny][nx] = this.gateUnder.get(kn) || '.';
            this.gateUnder.delete(kn);
            this.ids[ny][nx] = 0;
            fell = true;
          }
          this.lastMoves.push([myId, x, y, nx, ny, c, fell]);
          if (!restore && under === 'w') this.lastMoves.push([otherId, nx, ny, x, y, 'w', false]);
          break;
        }
      }
    }
    this.tick += 1;
    return moved;
  }

  settle(maxTicks = 2000) {
    let quiet = 0;
    for (let i = 0; i < maxTicks; i++) {
      if (this.step()) quiet = 0;
      else if (++quiet >= 2) return this.tick;
    }
    throw new Error(`${this.id}: ${maxTicks} tick 內沒有停下`);
  }

  // ---------- 判定 ----------
  count(kind) {
    let n = 0;
    for (const k of this.goal) { const [x, y] = unkey(k); if (this.grid[y][x] === kind) n++; }
    return n;
  }
  countIn(cells, kind) {
    let n = 0;
    for (const k of cells) { const [x, y] = unkey(k); if (this.grid[y][x] === kind) n++; }
    return n;
  }
  // 彩槽裡放錯的顆粒數：紅槽裡不是紅墨沙的沙＋藍槽裡不是藍墨沙的沙（水不算）
  mix() {
    let n = 0;
    for (const [cells, ok] of [[this.goalR, 'r'], [this.goalU, 'u']]) {
      for (const k of cells) { const [x, y] = unkey(k); const c = this.grid[y][x]; if (HEAVY.has(c) && c !== ok) n++; }
    }
    return n;
  }
  total(kind) { let n = 0; for (const r of this.grid) for (const c of r) if (c === kind) n++; return n; }
  won() {
    if (this.count('g') < this.target) return false;
    if (this.maxSandInGoal !== null && this.count('s') > this.maxSandInGoal) return false;
    if (this.countIn(this.goalR, 'r') < this.redTarget) return false;
    if (this.countIn(this.goalU, 'u') < this.blueTarget) return false;
    if (this.mix() > this.maxMix) return false;
    return true;
  }
  stars() {
    if (!this.won()) return 0;
    if (this.par === null || this.moves <= this.par) return 3;
    return this.moves <= this.par + 1 ? 2 : 1;
  }
  render() {
    return this.grid.map((row, y) => row.map((c, x) => {
      if (c === '.' && this.goal.has(key(x, y))) return 'G';
      if (c === '.' && this.void.has(key(x, y))) return 'X';
      if (c === '.' && this.goalR.has(key(x, y))) return 'R';
      if (c === '.' && this.goalU.has(key(x, y))) return 'U';
      return c;
    }).join('')).join('\n');
  }
  // 還能按的東西（栓號、閘門字母，去重）
  controls() {
    const pins = new Set(), gates = new Set();
    for (const r of this.grid) for (const c of r) {
      if (c >= '1' && c <= '9') pins.add(c);
      else if (GATES_CLOSED.has(c) || GATES_OPEN.has(c)) gates.add(c.toLowerCase());
    }
    return { pins: [...pins].sort(), gates: [...gates].sort() };
  }
}

export function play(data, actions) {
  const lv = new Level(data);
  lv.settle();
  for (const a of actions) { lv.act(a); lv.settle(); }
  return lv;
}

export function key(x, y) { return y * 1000 + x; }
export function unkey(k) { return [k % 1000, Math.floor(k / 1000)]; }
