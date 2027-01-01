// 規則：不碰畫面，單機可重播（固定亂數種子），測試直接跑這一支。
// 座標是「場地座標」（橫式 1600×900、直式 900×1600），y 越大離鏡頭越近。
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = Math.hypot;
export function inPoly(x, y, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [d, e] = p[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; }
function nearSeg(x, y, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l, 0, 1); return [a[0] + dx * t, a[1] + dy * t]; }
export function nearPath(x, y, pts) { let best = 1e9; for (let i = 1; i < pts.length; i++) { const q = nearSeg(x, y, pts[i - 1], pts[i]); best = Math.min(best, hyp(q[0] - x, q[1] - y)); } return best; }

// 看懂一筆：圈得起來就是「收」，開口的就是「牆」；圈起來又像三角形，再加一道雷。沒有「畫錯」這回事。
export function readStroke(pts, D, shapes) {
  if (pts.length < 2) return { kind: 'tap' };
  let L = 0, a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (let i = 0; i < pts.length; i++) { const [x, y] = pts[i]; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); if (i) L += hyp(x - pts[i - 1][0], y - pts[i - 1][1]); }
  const size = Math.max(c - a, d - b); if (size < D.minSize) return { kind: 'tap' };
  // 重新取樣後算總共轉了多少角度
  const n = 28, q = [pts[0]]; let acc = 0, k = 1; for (let i = 1; i < pts.length && k < n; i++) { const l = hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); while (l && acc + l >= L * k / (n - 1) && k < n) { const u = (L * k / (n - 1) - acc) / l; q.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]); k++; } acc += l; }
  let turn = 0, prev = null; for (let i = 1; i < q.length; i++) { const g = Math.atan2(q[i][1] - q[i - 1][1], q[i][0] - q[i - 1][0]); if (prev != null) turn += ((g - prev + Math.PI * 3) % TAU) - Math.PI; prev = g; }
  const gap = hyp(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]), fat = Math.min(c - a, d - b) / size;
  const closed = L > size * 1.9 && fat > 0.13 && (gap < size * D.closeGap || Math.abs(turn) > D.closeTurn);
  if (!closed) return { kind: 'line', pts: q };
  let tri = false; if (shapes) { const s = shapes(pts); tri = s.triangle > 0.8; }
  return { kind: 'loop', pts, tri };
}

// 看懂一段「旋律」：直線、V、W。轉折要夠大才算，手抖不算；繞成一圈的不算（那是收）
export function readTune(pts) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of pts) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } const size = Math.max(c - a, d - b); if (pts.length < 2 || size < 70) return null;
  if (hyp(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < size * 0.3) return null;
  const keep = [0, pts.length - 1], cut = (i, j) => { let m = 0, k = -1; for (let q = i + 1; q < j; q++) { const n = nearSeg(pts[q][0], pts[q][1], pts[i], pts[j]), l = hyp(n[0] - pts[q][0], n[1] - pts[q][1]); if (l > m) { m = l; k = q; } } if (m > size * 0.17) { keep.push(k); cut(i, k); cut(k, j); } }; cut(0, pts.length - 1); keep.sort((x, y) => x - y);
  const T = []; for (let i = 1; i < keep.length - 1; i++) { const [p, q, r] = [pts[keep[i - 1]], pts[keep[i]], pts[keep[i + 1]]], g = ((Math.atan2(r[1] - q[1], r[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI * 3) % TAU) - Math.PI; if (Math.abs(g) > 0.5) T.push(g); }
  if (Math.abs(T.reduce((x, y) => x + y, 0)) > 3.4) return null; if (!T.length) return 'line'; let flips = 0; for (let i = 1; i < T.length; i++) if (T[i] * T[i - 1] < 0) flips++; return flips ? 'W' : 'V';
}
export const TUNES = { line: [[-1, 0], [1, 0]], V: [[-0.8, -0.75], [0, 0.75], [0.8, -0.75]], W: [[-1.1, -0.65], [-0.55, 0.65], [0, -0.45], [0.55, 0.65], [1.1, -0.65]] };

export function makeGame(D, { arena = 'wide', level = 'whale', seed = 7, ups = {}, stage = 0, assist = 0, hard = false, rush = false, ch = null } = {}) {
  // 挑戰關（data/game.json 的 trials）：同一套規則加上限制，沒有教學、沒有強化選單，輸了也不會變簡單
  if (ch) { level = ch.lv; ups = { ...ch.ups, ...ups }; assist = 0; }
  let rs = seed >>> 0; const rnd = () => { rs = (rs + 0x6d2b79f5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const LV = D.levels[level], A = D.arenas[LV.arena + arena], H = D.hero; let uid = 1; const heat = () => (1 + ((LV.heat || 1) - 1) * (S.st.id === 'boss' ? 1 : 0.35)) * (hard ? D.hard.heat : 1) * (ch?.heat || 1), tough = () => (1 + ((LV.tough || 1) - 1) * (S.st.id === 'boss' ? 1 : 0.35)) * (hard ? D.hard.tough : 1); // 越後面的大王出手越密、越耐打；小怪只跟著加一點
  const STG = ch ? [...(ch.groups ? [{ id: 'wave1', name: ch.name, groups: ch.groups }] : []), ...(ch.boss ? [((q) => ({ ...q, name: ch.name, hp: Math.round(q.hp * (ch.boss.hp || 1)), seq: ch.boss.seq || q.seq }))(LV.stages.find((q) => q.phase === ch.boss.phase))] : []), { id: 'end' }] : rush ? [{ id: 'pick' }, LV.stages.find((q) => q.phase === 2), { id: 'end' }] : LV.stages; if (hard && !rush && !stage) stage = 1; // 認真版不用再教一次
  const S = { t: 0, hard, A, arena, level, LV, chains: new Map(), rev: [], pillars: [], lane: null, stage: -1, st: null, hero: { x: A.hero[0], y: A.hero[1], vx: 0, vy: 0, hp: H.hp + Math.min(D.assist.max, assist) * D.assist.hp, max: H.hp + Math.min(D.assist.max, assist) * D.assist.hp, inv: 0, dash: 0, cd: 0, to: null, dx: 1, dy: 0, face: 1, back: false, cast: 0, hurt: 0 }, bullets: [], golds: [], enemies: [], bolts: [], drops: [], walls: [], boss: null, charge: 0, ups: { ...ups }, assist, ev: [], wait: 0, kills: 0, caught: 0, best: 0, over: null, pick: null, caps: 0, echo: [], waves: [], chill: 0, chillAt: null, wallCd: 0, beat: 0, combo: 0, orbs: [0, 0, 0, 0], bow: 0, sky: 0, pot: 0, potMax: 14, puddles: [], ch, job: 0, jobBy: {}, left: ch?.time || 0, draws: 0, dry: 0 };
  if (ch?.hp) S.hero.hp = S.hero.max = ch.hp;
  const J = ch?.job, ev = (k, o = {}) => { S.ev.push({ k, ...o }); if (J && !S.over && !S.done) job(k, o); };
  // 挑戰關的任務：某件事（on）做到條件（min、max、is）就算一次；by 是「每一種都要做到 each 次」；reset 那件事發生就從頭數
  function job(k, o) {
    if (J.reset === k && S.job > 0) { S.job = 0; S.jobBy = {}; S.ev.push({ k: 'jobreset' }); return; }
    if (J.minus === k) { if (S.job > 0) { S.job--; S.ev.push({ k: 'jobminus' }); } return; }
    if (J.on !== k) return; for (const q in J.min) if (!(o[q] >= J.min[q])) return; for (const q in J.max) if (!(o[q] <= J.max[q])) return; for (const q in J.is) if (o[q] !== J.is[q]) return;
    if (J.by) { const c = (S.jobBy[o[J.by]] = (S.jobBy[o[J.by]] || 0) + 1); if (c > J.each || (J.keys && !J.keys.includes(o[J.by]))) return; }
    S.job++; S.ev.push({ k: 'job', n: S.job, need: J.need, x: o.x ?? o.cx ?? S.hero.x, y: o.y ?? o.cy ?? S.hero.y }); if (S.job < J.need) return;
    S.done = true; S.wait = 3.2; S.bullets.length = S.rev.length = S.bolts.length = 0; S.lane = null; const b = S.boss; if (b) { b.on = false; b.hp = 0; } S.ev.push({ k: 'bossdown', x: b?.x ?? A.w / 2, y: b?.y ?? A.h / 2, last: true });
  }
  const ease = () => 1 - Math.min(D.assist.max, S.assist) * D.assist.step; // 輸過幾次，攻擊就悄悄放慢一點
  const inside = (o) => { if (inPoly(o.x, o.y, A.poly)) return; let bx, by, bd = 1e9; for (let i = 0; i < A.poly.length; i++) { const q = nearSeg(o.x, o.y, A.poly[i], A.poly[(i + 1) % A.poly.length]), d = hyp(q[0] - o.x, q[1] - o.y); if (d < bd) { bd = d; [bx, by] = q; } } o.x = bx; o.y = by; };
  const shoot = (x, y, a, sp, kind = 'red', r = 13) => { const s = sp * ease() * (1 + (heat() - 1) * 0.4); S.bullets.push({ id: uid++, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.9, r, kind, age: 0 }); };
  const aim = (x, y) => Math.atan2(S.hero.y - y, S.hero.x - x);
  const targets = () => { const l = S.enemies.filter((e) => e.in >= 1 && e.hp > 0); if (S.boss && S.boss.hp > 0 && S.boss.on) l.push(S.boss); return l; };
  const center = (e) => (e === S.boss ? [e.x, e.y - 10] : [e.x, e.y - 34]);

  function hurtEnemy(e, dmg, x, y, i = 0, big = false) {
    if (e.hp <= 0) return; if (e === S.boss && e.dizzy > 0) dmg *= 1.35;
    dmg = Math.round(dmg / tough()); e.hp -= dmg; if (J && e === S.boss) e.hp = Math.max(1, e.hp); e.flash = 0.12; e.kick = 1; ev('hit', { x, y, dmg, i, big, boss: e === S.boss });
    if (e.hp > 0) return;
    if (e === S.boss) { e.hp = 0; e.on = false; S.bullets.length = 0; S.rev.length = 0; S.bolts.length = 0; S.lane = null; ev('bossdown', { x: e.x, y: e.y, last: !!ch || S.st.phase === 2 }); S.wait = ch || S.st.phase === 2 ? 3.2 : 1.8; S.done = true; } else {
      S.kills++; ev('die', { x: e.x, y: e.y, type: e.type }); if (S.kills % D.drop.every === 0) S.drops.push({ x: e.x, y: e.y, t: 0 });
    }
  }
  function gold(x, y, cx, cy, dmg, i, n, big = false) { S.golds.push({ x, y, sx: x, sy: y, cx, cy, t: -i * Math.min(0.022, 0.5 / n), dmg, i, n, big, vx: 0, vy: 0, a: Math.atan2(y - cy, x - cx), d: hyp(x - cx, y - cy), hit: 0 }); }

  // ── 一整串的沙彈：每顆走同一條路，最前面那顆帶風車。圈到它，整串沿原路倒退 ──
  function shootChain(from, a, P, o = {}) { const id = uid++, sp = P.speed * ease() * (o.k || 1), c = { id, x: from[0], y: from[1], a, amp: (P.amp || 0) * (o.flip || 1), wave: P.wave || 90, curl: (P.curl || 0) * (o.flip || 1), sp, n: P.n, own: o.own || null, pct: o.pct || 0 }; S.chains.set(id, c); for (let i = 0; i < P.n; i++) S.bullets.push({ id: uid++, x: from[0], y: from[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: i ? 13 : 21, kind: 'red', age: 0, ch: id, s: -i * P.gap * 1 - (i ? 12 : 0), lead: !i, hide: i > 0 }); ev('chain', { x: from[0], y: from[1] }); return c; }
  const along = (c, s) => { const a = c.a + c.curl * s, d = Math.max(0, s), w = c.amp * Math.sin(d / c.wave) * Math.min(1, d / 110); return [c.x + Math.cos(a) * d - Math.sin(c.a) * w, c.y + (Math.sin(a) * d + Math.cos(c.a) * w) * 0.92]; };
  function reverse(ch, mul = 1) { const c = S.chains.get(ch); if (!c || c.back) return 0; c.back = true; const l = S.bullets.filter((b) => b.ch === ch); S.bullets = S.bullets.filter((b) => b.ch !== ch); const out = l.filter((b) => b.s > 0), own = c.own && c.own.hp > 0 ? c.own : targets()[0] || (S.st.id === 'intro' ? S.boss : null), max = own ? (own === S.boss ? S.st.hp || 1000 : own.max) : 0, dmg = max * c.pct * mul * (S.ups.extra ? 1.33 : 1) / Math.max(1, out.length); for (const b of out) S.rev.push({ x: b.x, y: b.y, s: b.s, c, own, dmg, v: 40, lead: b.lead, t: 0, vx: -b.vx, vy: -b.vy }); c.left = out.length; ev('reverse', { n: l.length, x: l[0]?.x, y: l[0]?.y }); return l.length; }
  // ── 鐘鴞王：發條彈有方向（dir 1＝順時針、-1＝逆時針）。圈的方向畫對才還得回去；畫反了，那幾顆只會愣一下 ──
  function gears(x, y, a, P, dir, own, pct) { const vol = (S.vol = (S.vol || 0) + 1); for (let i = 0; i < P.n; i++) { shoot(x, y, a + (P.n > 1 ? i / (P.n - 1) - 0.5 : 0) * P.spread, P.speed * (1 - 0.1 * (i % 2)), 'gear', 21); Object.assign(S.bullets.at(-1), { dir, own, vol, pct: pct / P.n }); } }
  S.turnOf = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a >= 0 ? 1 : -1; };
  S.fits = (b, turn) => (b.kind === 'mag' ? S.assist > 2 || !b.own || b.own.hp <= 0 || b.pole === b.own.pole : b.kind !== 'gear' || b.dir === turn || S.assist > 2); // 輸過三次，畫哪個方向都算
  // ── 磁鐵企鵝王：磁力彈分兩極（pole 1＝紅＋、-1＝藍−）。圈一下就換極：跟丟的人不同極，就被吸回去打牠；
  //    本來就不同極的，飛出去會自己繞回去，圈了反而變同極、彈向玩家 ──
  function mags(x, y, a, P, pole, own, pct) { for (let i = 0; i < P.n; i++) { shoot(x, y, a + (P.n > 1 ? i / (P.n - 1) - 0.5 : 0) * (P.spread || 0), P.speed * (1 - 0.1 * (i % 2)), 'mag', 21); Object.assign(S.bullets.at(-1), { pole, own, pct }); } }
  function flipPole(b) { b.pole = -b.pole; ev('pole', { x: b.x, y: b.y, pole: b.pole, boss: b === S.boss }); }
  // ── 回音蝠王：音泡圈起來，聲音存進魔杖；再照著樣子畫一次，變成金色音波還回去。畫錯只是走音，聲音還在 ──
  function notes(x, y, a, P, tune, own, pct) { const vol = (S.vol = (S.vol || 0) + 1); for (let i = 0; i < P.n; i++) { shoot(x, y, a + (P.n > 1 ? i / (P.n - 1) - 0.5 : 0) * P.spread, P.speed * (1 - 0.12 * (i % 2)), 'note', 24); Object.assign(S.bullets.at(-1), { tune, own, vol, pct }); } }
  function listen(l) { for (const b of l) { let e = S.echo.find((q) => q.tune === b.tune); if (!e) { e = { tune: b.tune, n: 0, pct: 0, id: uid++ }; S.echo.push(e); if (S.echo.length > 2) S.echo.shift(); } e.n++; e.t = 0; e.pct = Math.max(e.pct, b.pct); e.own = b.own; } }
  S.play = (pts) => { // 回傳 true＝這一筆被當成旋律用掉了
    if (!S.echo.length || S.over || S.done) return false; const k = readTune(pts); if (!k) return false; let i = S.echo.findIndex((e) => e.tune === k); if (i < 0 && S.assist > 2) i = 0; const mid = pts[Math.floor(pts.length / 2)], h = S.hero;
    if (i < 0) { if (k === 'line') return false; ev('offkey', { x: mid[0], y: mid[1], pts, want: S.echo[0].tune }); return true; }
    const e = S.echo.splice(i, 1)[0], P = D.boss.echo; let cx = 0, cy = 0; for (const p of pts) { cx += p[0] / pts.length; cy += p[1] / pts.length; } h.cast = 0.45; h.face = cx > h.x ? 1 : -1;
    let l = targets(); if (!l.length && S.boss && S.st.id === 'intro') l = [S.boss]; const pow = e.pct * (0.75 + 0.25 * Math.min(1, e.n / 4)) * (S.ups.extra ? 1.33 : 1) * (S.ups.close && hyp(cx - h.x, cy - h.y) < 190 ? 1.35 : 1);
    const duet = S.st.id === 'boss' && S.sang > 0 && S.t - S.sang < P.duet; S.sang = duet ? 0 : S.t; // 兩段接著唱＝合唱：更痛，大王會暈
    for (const o of l) S.waves.push({ x: cx, y: cy, to: o, t: 0, dmg: (o === S.boss ? S.st.hp || 1000 : o.max) * pow * (duet ? P.duetMul : 1), duet, tune: e.tune, v: P.speed, hit: 0 }); S.caps++; ev('release', { x: cx, y: cy, pts, tune: e.tune, n: e.n, duet }); if (S.ups.chain && e.n >= 4) thunder(1); if (S.ups.chill) { S.chill = 2; S.chillAt = [cx, cy]; } return true;
  };
  function waveStep(dt) {
    for (const e of S.echo) e.t += dt; const old = S.echo.find((e) => e.t > D.boss.echo.life); if (old) { S.echo = S.echo.filter((e) => e !== old); ev('fade'); }
    for (const w of S.waves) { w.t += dt; w.v += 1300 * dt; const [tx, ty] = center(w.to), dx = tx - w.x, dy = ty - w.y, d = hyp(dx, dy) || 1, s = Math.min(d, w.v * dt); w.a = Math.atan2(dy, dx); w.x += dx / d * s; w.y += dy / d * s; for (const b of S.bullets) if (!b.hide && b.kind !== 'big' && b.kind !== 'note' && hyp(b.x - w.x, b.y - w.y) < D.boss.echo.sweep) { b.dead = true; ev('snag', { x: b.x, y: b.y }); } if (d < 40 || w.t > 3) { w.dead = true; if (w.to.hp > 0) { const boss = w.to === S.boss; hurtEnemy(w.to, w.dmg, tx, ty, 10, true); if (S.st.id === 'intro' && S.boss) S.boss.hp = 1e9; else if (w.duet && boss && S.boss.hp > 0) { S.boss.dizzy = Math.max(S.boss.dizzy, D.boss.echo.dizzy); ev('rung', { x: tx, y: ty }); } } } }
    S.bullets = S.bullets.filter((b) => !b.dead); S.waves = S.waves.filter((w) => !w.dead);
  }
  // ── 泡泡河馬王：泡泡圈在一起會合併，分量夠了就變金色、自己飛回去；不夠就留在場上等下一圈。放太久會破，噴出四顆水滴 ──
  const bubR = (m) => 12 + 15 * Math.sqrt(m); S.bubNeed = D.boss.bub.need; S.bubLife = D.boss.bub.life; S.fwLife = D.boss.fw.life;
  function bubble(x, y, a, sp, m, own, pct) { shoot(x, y, a, sp, 'bub', bubR(m)); Object.assign(S.bullets.at(-1), { m, own, pct, wob: rnd() * TAU }); }
  function merge(l, cx, cy) {
    const mix = l.some((b) => b.mix), m = l.reduce((a, b) => a + b.m, 0), P = D.boss.bub, big = l.reduce((a, b) => (b.m > a.m ? b : a)); if (m < P.need && l.length < 2) { big.soft = 0.5; big.vx *= 0.3; big.vy *= 0.3; ev('lonely', { x: big.x, y: big.y }); return false; }
    S.bullets = S.bullets.filter((b) => !l.includes(b)); const x = l.reduce((a, b) => a + b.x * b.m, 0) / m, y = l.reduce((a, b) => a + b.y * b.m, 0) / m;
    if (m < P.need) { const v = 40; bubble(x, y, aim(x, y), v, m, big.own, big.pct); Object.assign(S.bullets.at(-1), { soft: 0.9, mix: 1 }); ev('merge', { x, y, m, need: P.need, list: l.map((b) => [b.x, b.y]) }); return true; }
    const own = big.own && big.own.hp > 0 ? big.own : targets()[0] || (S.st.id === 'intro' ? S.boss : null), k = Math.min(P.max, m) / P.need, dmg = own ? (own === S.boss ? S.st.hp || 1000 : own.max) * big.pct * k ** 1.2 * (S.ups.extra ? 1.33 : 1) * (S.ups.close && hyp(x - S.hero.x, y - S.hero.y) < 190 ? 1.35 : 1) : 0;
    gold(x, y, x, y - 6, dmg, 0, 1); Object.assign(S.golds.at(-1), { bub: Math.min(P.max, m), to: own }); orb(2, x, y); ev('launch', { x, y, m, mix, big: m >= P.dizzyAt, list: l.map((b) => [b.x, b.y]) }); return true;
  }
  // ── 天氣龍王（期末考）：雨、風、雪、雷各用前面學過的方式還擊，成功一次就點亮那一顆龍珠；四顆都亮，彩虹自己飛出去，大王會暈 ──
  const SKY = { fan: 0, stream: 0, ring: 0, gears: 1, gearmix: 1, bubbles: 2, bubfan: 2, tide: 2, drumfan: 3, drumring: 3, drummix: 3, allsky: 4 };
  function orb(i, x, y) { if (J) job('sky', { i, x, y }); if (level !== 'dragon' || S.orbs[i] || S.bow > 0) return; S.orbs[i] = 1; const n = S.orbs.reduce((a, b) => a + b, 0); if (S.st.id === 'intro') S.caps = n; ev('orb', { i, n, x, y }); if (n === 4) S.bow = D.boss.sky.wait; }
  function rainbow() { const h = S.hero; let l = targets(); if (!l.length && S.boss && S.st.id === 'intro') l = [S.boss]; if (!l.length) { S.bow = 0.3; return; } S.orbs = [0, 0, 0, 0]; S.bow = 0; h.cast = 0.45; l.forEach((e, i) => { gold(h.x, h.y - 150, h.x, h.y - 156, e === S.boss ? (S.st.hp || 1000) * D.boss.sky.pct * (S.ups.extra ? 1.2 : 1) : e.max * 1.6, i, l.length, true); Object.assign(S.golds.at(-1), { bow: 1, to: e }); }); ev('rainbow', { x: h.x, y: h.y - 150 }); }
  function allsky(i, x, y, a, sp, b, st) { const P = D.boss.allsky; if (i === 0) for (let q = 0; q < P.n; q++) shoot(x, y, a + (q / (P.n - 1) - 0.5) * P.spread, P.speed * sp); if (i === 1) gears(x, y, a, { n: 5, spread: 0.8, speed: 175 * sp }, b.i % 2 ? 1 : -1, b, st.gear); if (i === 2) for (let q = 0; q < 4; q++) bubble(x, y, a + (q / 3 - 0.5) * 0.9, 300 * (0.8 + rnd() * 0.4), 1.5, b, st.bub); if (i === 3) drum(x, y, a, { n: 7, spread: 0.95, speed: 170 }, sp, b); }
  // ── 雷鼓虎王：全場的雷彈跟著同一個拍子，外圈縮到貼住的那一刻把圈畫完，威力最大；連續準拍會越來越強，錯過也收得到，只是比較小聲 ──
  S.offBeat = () => Math.min(S.beat, 1 - S.beat) * D.boss.beat.period; S.onBeat = () => S.offBeat() < D.boss.beat.perfect * (S.assist > 1 ? 1.4 : 1);
  function drum(x, y, a, P, sp, own, n = P.n) { for (let i = 0; i < n; i++) { shoot(x, y, a + (P.ring ? i / n * TAU : (n > 1 ? i / (n - 1) - 0.5 : 0) * (P.spread || 0)), P.speed * sp, 'beat', 17); S.bullets.at(-1).own = own; } }
  function judge(l, cx, cy) { const P = D.boss.beat, g = S.onBeat() ? 2 : S.offBeat() < P.good ? 1 : 0; S.combo = g === 2 ? S.combo + 1 : g ? S.combo : 0; if (J && g < 2) job('offbeat', {}); ev('ontime', { x: cx, y: cy, g, combo: S.combo, n: l.length }); if (g === 2 && S.combo % P.bolt === 0) { ev('encore', { x: cx, y: cy, n: S.combo }); thunder(P.bolts); } if (g) orb(3, cx, cy); return P.mul[g] * (1 + Math.min(P.comboMax, Math.max(0, S.combo - 1)) * P.combo); }
  // ── 鏡面孔雀王：畫的圈會在場地另一邊照出一個一樣的圈；普通羽毛用真的圈收，鏡片羽毛只有鏡子裡的圈收得到 ──
  S.flipX = (x) => A.w - x; S.at = (b) => b.kind === 'glass' ? [A.w - b.x, b.y] : [b.x, b.y];
  function feather(x, y, a, P, sp, own, glass, n = P.n) { for (let i = 0; i < n; i++) { shoot(x, y, a + (n > 1 ? i / (n - 1) - 0.5 : 0) * (P.spread || 0), P.speed * sp, glass ? 'glass' : 'red', 14); const b = S.bullets.at(-1); b.own = own; if (glass) b.soft = 0.35; } }
  // 大王和牠的倒影同時出手，左右剛好對稱；swap 時真假互換
  function twin(mx, my, a, P, sp, own, swap = false) { feather(mx, my, a, P, sp, own, swap); feather(A.w - mx, my, Math.PI - a, P, sp, own, !swap); ev('fire', { x: A.w - mx, y: my, kind: 'glass' }); }
  // ── 蜂蜜熊王：圈到的蜂蜜存進罐子，存越多越重越痛；朝大王畫一條線，一次潑回去。罐子滿了會自己噴出去；被打到會灑掉一半 ──
  function honey(x, y, a, P, own, n = P.n) { for (let i = 0; i < n; i++) shoot(x, y, a + (n > 1 ? i / (n - 1) - 0.5 : 0) * (P.spread || 0), P.speed * (1 - 0.12 * (i % 2)), 'honey', 20); for (const b of S.bullets.slice(-n)) b.own = own; }
  const puddle = (x, y) => { const o = { x, y }; inside(o); S.puddles.push({ x: o.x, y: o.y, t: 0, id: uid++ }); if (S.puddles.length > 9) S.puddles.shift(); ev('splat', { x: o.x, y: o.y }); };
  function pour(to, cx, cy) { const h = S.hero, P = D.boss.pot, n = S.pot, boss = to === S.boss; S.pot = 0; h.cast = 0.45; h.face = to.x > h.x ? 1 : -1; const near = S.ups.close && hyp(to.x - h.x, to.y - h.y) < 420 ? 1.35 : 1, dmg = (boss ? (S.st.hp || 1000) * (S.st.honey || 0.02) : to.max * P.mob) * n * (1 + n * P.grow) * (S.ups.extra ? 1.33 : 1) * near; gold(cx, cy, cx, cy - 6, dmg, 0, 1); { const g = S.golds.at(-1), d = hyp(to.x - cx, to.y - cy) || 1; Object.assign(g, { jar: n, to, vx: (to.x - cx) / d * 420, vy: (to.y - cy) / d * 420 - 120 }); } ev('pour', { x: cx, y: cy, n, big: n >= P.dizzyAt }); if (S.ups.chain && n >= 8) thunder(1); return true; }
  // 這條線是不是朝著大王畫的：方向差不多就算，不必很準
  S.aimed = (pts) => { if (!S.pot || S.over || S.done) return null; const a = pts[0], z = pts.at(-1), h = S.hero; if (hyp(z[0] - a[0], z[1] - a[1]) < 60) return null; let l = targets(); if (!l.length && S.boss && S.st.id === 'intro') l = [S.boss]; const d = Math.atan2(z[1] - a[1], z[0] - a[0]); let best = null; for (const e of l) { const [x, y] = center(e), off = (q) => Math.abs(Math.atan2(Math.sin(q - d), Math.cos(q - d))), k = Math.min(off(Math.atan2(y - h.y + 40, x - h.x)), off(Math.atan2(y - a[1], x - a[0]))); if (k < (S.assist > 1 ? 1.1 : 0.62) && (!best || k < best.k)) best = { e, k }; } return best && best.e; };
  // ── 煙火狸王：煙火球滾到地上停住。沒點火的圈起來會聚成一堆；圈到點著的，它先飛回去，火花再把旁邊的一顆一顆帶上天。
  //    沒人理的話，引信燒完會在原地爆開，也會點著旁邊的 ──
  function firework(x, y, a, far, own, pct, lit = 0) { const P = D.boss.fw, v = far * P.drag; S.bullets.push({ id: uid++, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.85, r: P.r, kind: 'fw', age: 0, roll: 0, own, pct, wait: lit, fuse: 0 }); }
  S.fwLink = (from) => { const l = from.slice(), seen = new Set(l), P = D.boss.fw; for (let i = 0; i < l.length; i++) for (const b of S.bullets) if (b.kind === 'fw' && !seen.has(b) && hyp(b.x - l[i].x, (b.y - l[i].y) * 1.15) < P.reach) { b.from = l[i]; seen.add(b); l.push(b); } return l; };
  function light(b, t) { if (b.fuse > 0) { b.fuse = Math.min(b.fuse, t); return; } b.fuse = b.full = t; b.wait = 0; ev('lit', { x: b.x, y: b.y }); }
  function gather(l, cx, cy) { l.forEach((b, i) => { const a = i * 2.4, d = i ? 34 + 20 * Math.sqrt(i) : 0; b.goal = [cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8]; b.goalT = 0.55; b.age = Math.min(b.age, 1.5); }); ev('huddle', { x: cx, y: cy, list: l.map((b) => [b.x, b.y]) }); }
  function ignite(l, cx, cy) {
    const first = l.filter((b) => b.fuse > 0), all = S.fwLink(first), P = D.boss.fw, out = new Set(all), near = S.ups.close && hyp(cx - S.hero.x, cy - S.hero.y) < 190 ? 1.35 : 1; for (const b of l) if (!out.has(b)) { out.add(b); all.push(b); } S.bullets = S.bullets.filter((b) => !out.has(b));
    all.forEach((b, i) => { const own = b.own && b.own.hp > 0 ? b.own : targets()[0] || (S.st.id === 'intro' ? S.boss : null), dmg = own ? (own === S.boss ? S.st.hp || 1000 : own.max) * b.pct * (1 + Math.min(P.maxBonus, i * P.bonus)) * (S.ups.extra ? 1.33 : 1) * near : 0; gold(b.x, b.y, b.x, b.y - 6, dmg, i, all.length); Object.assign(S.golds.at(-1), { fw: 1, to: own, t: -i * P.gap, last: i === all.length - 1 && all.length }); });
    if (S.st.id === 'intro') S.caps++; ev('chainup', { x: cx, y: cy, n: all.length, big: all.length >= P.dizzyAt }); return all.length;
  }
  // ── 海象王：冰球滾到地上停住，圈起來就變冰柱；牠衝過來撞到冰柱會暈 ──
  function iceBall(x, y, a, far) { const P = D.boss.ice, v = far * P.drag; S.bullets.push({ id: uid++, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: P.r, kind: 'ice', age: 0, roll: 0 }); }
  function freeze(b) { const p = { x: b.x, y: b.y + 20, t: 0, id: uid++ }; S.pillars.push(p); const live = S.pillars.filter((q) => !q.broken); if (live.length > D.boss.ram.pillarMax) live[0].t = 1e3; ev('pillar', { x: p.x, y: p.y }); }
  const offLane = (L, x, y) => { const dx = x - L.x, dy = y - L.y, c = Math.cos(L.a), s = Math.sin(L.a); return [dx * c + dy * s, Math.abs(-dx * s + dy * c) / (0.62 + 0.38 * Math.abs(s))]; };
  // 照現在的樣子，牠會不會撞上冰柱：回傳撞到的距離。冰柱撐不到那時候就不算
  S.laneStop = () => { const L = S.lane, R = D.boss.ram; if (!L) return null; let hit = null; for (const q of S.pillars) { if (q.broken) continue; const [s, d] = offLane(L, q.x, q.y); if (d >= R.width || s - 145 < (L.run ? L.s - 150 : 0) || s > L.L + 60) continue; const eta = Math.max(0, L.warn - L.t) + (L.run ? 0 : 0.16) + Math.max(0, s - 145 - L.s) / (R.speed * ease()); if (R.pillarLife - q.t > eta && (!hit || s < hit.s)) hit = { s, x: q.x, y: q.y }; } return hit; };
  function openLane(b, warn) {
    const h = S.hero, x = b.x, y = b.y + LV.foot, a = Math.atan2(h.y - y, h.x - x), hd = hyp(h.x - x, h.y - y); let L = Math.max(200, hd); while (L < 1500 && inPoly(x + Math.cos(a) * (L + 30), y + Math.sin(a) * (L + 30), A.poly)) L += 30;
    S.lane = { x, y, a, L, t: 0, warn, s: 0, run: false }; b.face = Math.cos(a) > 0 ? 1 : -1;
    // 路上一定要有一顆圈得到的冰球
    const ok = S.bullets.some((q) => { if (q.kind !== 'ice') return false; const [s, d] = offLane(S.lane, q.x + q.vx / D.boss.ice.drag, q.y + q.vy / D.boss.ice.drag + 20); return d < 45 && s > 150 && s < hd - 90; }); if (!ok) iceBall(x + Math.cos(a) * 70, y + Math.sin(a) * 70 - 20, a, clamp(hd * 0.55 - 70, 70, 420)); ev('lane', { x, y });
  }
  S.onLane = (x, y) => S.lane && !S.lane.run && (() => { const [s, d] = offLane(S.lane, x, y); return s > 60 && s < S.lane.L && d < 50; })();
  function ram(b, c, st, times, dt) {
    const R = D.boss.ram, L = S.lane; if (!L) { if (c.n >= times) { b.act = null; b.hold = 0; b.rest = 1.1; b.pose = 'idle'; return; } openLane(b, (st.warn || R.warnIntro) / (S.assist ? ease() : 1)); c.n++; b.pose = 'charge'; return; }
    b.pose = 'charge'; L.t += dt; if (L.t < L.warn) return; if (!L.run) { L.run = true; ev('ram', { x: b.x, y: b.y }); }
    L.s += R.speed * ease() * dt * Math.min(1, 0.35 + (L.t - L.warn) * 4); const gx = L.x + Math.cos(L.a) * L.s, gy = L.y + Math.sin(L.a) * L.s; b.x = gx; b.y = gy - LV.foot; ev('skate', { x: gx, y: gy });
    for (const q of S.bullets) if (q.kind === 'ice' && hyp(q.x - gx, (q.y + 20 - gy) / 0.7) < 105) { q.dead = true; ev('shatter', { x: q.x, y: q.y }); } S.bullets = S.bullets.filter((q) => !q.dead);
    const p = S.pillars.find((q) => { if (q.broken || q.t < 0.12) return false; const [s, d] = offLane(L, q.x, q.y); return d < R.width && Math.abs(s - L.s - 70) < 75; });
    if (p) { p.broken = true; p.t = 0; S.lane = null; b.act = null; S.bullets.length = 0; if (st.id === 'intro') S.caps++; ev('smash', { x: p.x, y: p.y, bx: b.x, by: b.y }); hurtEnemy(b, (st.id === 'intro' ? 100 : st.hp * st.ram) * (S.ups.extra ? 1.2 : 1), p.x, p.y - 60, 14, true); if (st.id === 'intro') b.hp = 1e9; if (b.hp <= 0) return; b.dizzy = R.dizzy; b.stay = true; S.hero.inv = Math.max(S.hero.inv, 0.9); if (st.id === 'boss') for (let i = 0; i < R.crumbs; i++) { const a = (i + 0.5) / R.crumbs * TAU; shoot(p.x + Math.cos(a) * 92, p.y - 30 + Math.sin(a) * 74, a, 80); }; return; }
    if (hyp(S.hero.x - gx, (S.hero.y - gy) / 0.7) < R.hero) hit(2, S.hero.x, S.hero.y);
    if (L.s >= L.L) { S.lane = null; ev('skid', { x: gx, y: gy }); if (c.n >= times) { b.act = null; b.pose = 'idle'; b.hold = 0; b.rest = 1.5; } }
  }
  S.capture = (pts, tri = false) => {
    let cx = 0, cy = 0; for (const p of pts) { cx += p[0]; cy += p[1]; } cx /= pts.length; cy /= pts.length;
    const h = S.hero, turn = S.turnOf(pts), all = S.bullets.filter((b) => !b.hide && b.kind !== 'purple' && inPoly(...S.at(b), pts) && (b.kind !== 'big' || Array.from({ length: 8 }, (_, i) => i * TAU / 8).filter((a) => inPoly(b.x + Math.cos(a) * b.r * 0.6, b.y + Math.sin(a) * b.r * 0.6, pts)).length >= 7));
    S.draws++; if (ch?.min && all.length && all.length < ch.min) { ev('few', { n: all.length, need: ch.min, x: cx, y: cy, pts }); return 0; }
    const wrong = all.filter((b) => !S.fits(b, turn)), got = all.filter((b) => S.fits(b, turn)); const push = wrong.filter((b) => b.kind === 'mag'); for (const b of wrong) { b.stall = D.boss.gearStall; if (b.kind !== 'mag') continue; b.pole = -b.pole; b.age = 0; const a = aim(b.x, b.y), v = D.boss.magPush * ease(); b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; } if (push.length) ev('repel', { x: cx, y: cy, pts, list: push.map((b) => [b.x, b.y]) });
    const leads = got.filter((b) => b.lead), h0 = S.hero; let n = got.filter((b) => !b.ch).length, turned = 0; const loose = got.filter((b) => b.ch && !leads.some((q) => q.ch === b.ch)); for (const b of leads) turned += reverse(b.ch, S.ups.close && hyp(b.x - h0.x, b.y - h0.y) < 190 ? 1.6 : 1); const ices = got.filter((b) => b.kind === 'ice'); for (const b of ices) freeze(b); const heard = got.filter((b) => b.kind === 'note'); if (heard.length) listen(heard); const bubs = got.filter((b) => b.kind === 'bub'); const joined = bubs.length && merge(bubs, cx, cy); const drops = got.filter((b) => b.kind === 'honey'); if (drops.length) { const P = D.boss.pot; S.potMax = S.st.groups ? P.small : P.max; S.pot = Math.min(S.potMax, S.pot + drops.length); ev('store', { x: cx, y: cy, n: S.pot, add: drops.length, list: drops.map((b) => [b.x, b.y]), full: S.pot >= S.potMax }); if (S.pot >= S.potMax) { const l = targets(), to = l.includes(S.boss) ? S.boss : l[0] || (S.st.id === 'intro' && S.boss); if (to) pour(to, h.x, h.y - 60); } } const fws = got.filter((b) => b.kind === 'fw'); let up = 0; if (fws.some((b) => b.fuse > 0)) up = ignite(fws, cx, cy); else if (fws.length) gather(fws, cx, cy); const plain = got.filter((b) => !b.ch && b.kind !== 'ice' && b.kind !== 'note' && b.kind !== 'bub' && b.kind !== 'fw' && b.kind !== 'honey'); n = up + drops.length + ices.length + heard.length + (joined ? bubs.length : 0) + plain.length + turned + loose.length; h.cast = 0.45; if (cx !== h.x) h.face = cx > h.x ? 1 : -1; S.caps += (level === 'dragon' || level === 'walrus' || level === 'bat' || level === 'hippo' || level === 'tanuki' || level === 'bear') && S.st.id === 'intro' ? 0 : (level === 'fox' ? leads.length : n) ? 1 : 0; S.caught += n; S.best = Math.max(S.best, n);
    const seen = plain.filter((b) => b.kind === 'glass').length, both = seen >= D.boss.pair && plain.length - seen >= D.boss.pair; if (level === 'peacock' && !n && S.bullets.some((b) => b.kind === 'glass' && inPoly(b.x, b.y, pts))) ev('glassy', { x: cx, y: cy });
    const beats = plain.filter((b) => b.kind === 'beat'), groove = beats.length ? judge(beats, cx, cy) : 1;
    if (level === 'dragon') { if (plain.filter((b) => b.kind === 'red').length >= D.boss.sky.rain) orb(0, cx, cy); if (plain.filter((b) => b.kind === 'gear').length >= D.boss.sky.wind) orb(1, cx, cy); }
    const mul = (both ? D.boss.pairMul : 1) + Math.min(D.shot.maxBonus, Math.max(0, plain.length - 1) * D.shot.perExtra); let k = 0;
    const ids = new Set(got.filter((b) => b.kind !== 'bub' && b.kind !== 'fw').map((b) => b.id)); S.bullets = S.bullets.filter((b) => !ids.has(b.id));
    if (loose.length) ev('puff', { list: loose.map((b) => [b.x, b.y]), only: !turned && !plain.length });
    plain.sort((a, b) => { const [ax, ay] = S.at(a), [bx, by] = S.at(b); return Math.atan2(ay - cy, ax - cx) - Math.atan2(by - cy, bx - cx); }); if (both) ev('both', { x: cx, y: cy, x2: A.w - cx, n: plain.length });
    for (const b of plain) { const near = S.ups.close && hyp(b.x - h.x, b.y - h.y) < 190 ? 2 : 1; const own = b.own && b.own.hp > 0 ? b.own : targets()[0], gd = (b.kind === 'gear' || b.kind === 'mag') && own ? (own === S.boss ? S.st.hp || 1000 : own.max) * b.pct * (S.ups.extra ? 1.33 : 1) : 0; gold(b.x, b.y, b.kind === 'glass' ? A.w - cx : cx, cy, (b.kind === 'big' ? D.shot.bigDmg : gd || D.shot.dmg * mul) * near * (b.kind === 'beat' ? groove : 1), k++, plain.length, b.kind === 'big'); if (b.kind === 'gear') S.golds.at(-1).gear = b.dir; if (b.kind === 'beat') S.golds.at(-1).zap = groove; if (level === 'peacock' && b.kind !== 'big') S.golds.at(-1).plume = 1; if (b.kind === 'mag') Object.assign(S.golds.at(-1), { mag: 1, to: own }); }
    if (S.st.id === 'boss' && S.boss) { const l = plain.filter((b) => b.kind === 'mag' && b.own === S.boss); if (l.length >= D.boss.jam) S.golds.at(-1).jam = 1; } // 一口氣吸回一大把，大王會被自己的磁鐵震暈
    if (both && S.st.id === 'boss' && plain.length >= D.boss.pairDizzy) S.golds.at(-1).jam = 1;
    if (S.ups.extra) for (let i = 0; i < Math.floor(plain.filter((b) => b.kind !== 'gear' && b.kind !== 'mag').length / 3); i++) gold(cx + (rnd() - 0.5) * 60, cy + (rnd() - 0.5) * 60, cx, cy, D.shot.dmg * mul, k++, n);
    const c0 = Math.floor(S.charge); S.charge = Math.min(D.charge.max, S.charge + (plain.length + drops.length * 0.7 + up * 0.7 + ices.length + heard.length + (joined ? bubs.length : 0) + turned * 0.8 + loose.length * 0.4) / D.charge.need); if (Math.floor(S.charge) > c0) ev('charged', { c: Math.floor(S.charge) });
    if (wrong.length > push.length) ev('wrong', { n: wrong.length, x: cx, y: cy, dir: wrong[0].dir, pts, list: wrong.map((b) => [b.x, b.y]) }); if (n || (!wrong.length && !bubs.length && !fws.length)) ev(n ? 'capture' : 'empty', { n, turned, fws: up, honey: drops.length, ices: ices.length, notes: heard.length, bubs: bubs.length, tune: heard[0]?.tune, leads: leads.length, plain: plain.length, gears: plain.filter((b) => b.kind === 'gear').length, beats: beats.length, glass: seen, mags: plain.filter((b) => b.kind === 'mag').length, pole: plain.find((b) => b.kind === 'mag')?.pole, turn: Math.sign(turn), cx, cy, pts, big: got.some((b) => b.kind === 'big') });
    if (S.bullets.some((b) => b.kind === 'purple' && inPoly(b.x, b.y, pts))) ev('nope', { x: cx, y: cy });
    for (const e of S.enemies) if (inPoly(e.x, e.y - 20, pts)) { e.stun = Math.max(e.stun, 0.9); ev('dazed', { x: e.x, y: e.y }); }
    if (S.ups.chain && n >= 8) thunder(1);
    if (S.ups.chill && n) { S.chill = 2; S.chillAt = [cx, cy]; ev('chill', { x: cx, y: cy }); }
    if (tri && S.charge >= 1) { S.charge -= 1; ev('thunder', { x: cx, y: cy }); thunder(D.charge.bolts); }
    return n;
  };
  function thunder(n) { const l = targets(); if (!l.length) return; for (let i = 0; i < n; i++) { const e = l[i % l.length], [x, y] = center(e); ev('strike', { x: x + (rnd() - 0.5) * 60, y: y + (rnd() - 0.5) * 30, d: i * 0.12 }); hurtEnemy(e, D.charge.dmg * (e === S.boss && e.dizzy > 0 ? D.charge.dizzyMul : 1), x, y, i, true); if (e !== S.boss) e.stun = D.charge.stun; } }
  S.wall = (pts) => { { const to = S.aimed(pts); if (to) return pour(to, S.hero.x, S.hero.y - 60); } if (S.wallCd > 0) return false; if (ch?.noWall) { ev('nowall'); return false; } let L = 0; const q = [pts[0]]; for (let i = 1; i < pts.length; i++) { const l = hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (L + l > D.wall.max) break; L += l; q.push(pts[i]); } if (q.length < 2) return false; S.walls = [{ pts: q, t: 0, hits: 0 }]; S.wallCd = D.wall.cd; S.hero.cast = 0.35; ev('wall', { pts: q }); return true; };
  S.dash = (dx, dy, dist = 0) => { const h = S.hero; if (h.cd > 0 || S.over) return false; const m = hyp(dx, dy); if (m < 0.01) { dx = h.face; dy = 0; } else { dx /= m; dy /= m; } h.dash = dist ? clamp(dist / H.dashSpeed, 0.12, H.dash) : H.dash; h.dx = dx; h.dy = dy; h.cd = H.dashCd; h.inv = Math.max(h.inv, H.dashInv); if (Math.abs(dx) > 0.1) h.face = dx > 0 ? 1 : -1; ev('dash', { x: h.x, y: h.y }); return true; };
  S.goTo = (x, y) => { const h = S.hero, o = { x, y }; inside(o); const dx = o.x - h.x, dy = o.y - h.y, d = hyp(dx, dy); if (d < 24) return; h.to = d > 60 ? o : null; h.toT = 0; S.dash(dx, dy, d); };
  function fail(why) { S.over = 'lose'; S.why = why; ev('lose', { why }); }
  // 第一關教學（data 的 calm）：還沒圈成功過就不扣心，只濺一身水、把身邊的清掉，讓人繼續試
  function soak() { const h = S.hero; h.inv = H.inv; S.soaks = (S.soaks || 0) + 1; S.bullets = S.bullets.filter((b) => hyp(b.x - h.x, b.y - h.y) > H.mercy); ev('soak', { x: h.x, y: h.y, n: S.soaks }); }
  function hit(n, x, y) { const h = S.hero; if (h.inv > 0 || S.over || S.done || S.safe) return; if (S.st.calm && !S.caps) return soak(); h.hp -= S.assist > 2 ? 1 : n; h.inv = H.inv; h.hurt = 0.45; S.hits = (S.hits || 0) + 1; if (S.pot) { const lost = Math.ceil(S.pot / 2); S.pot -= lost; ev('spill', { x: h.x, y: h.y, n: lost }); } const m = H.mercy; S.bullets = S.bullets.filter((b) => b.kind === 'big' || b.hide ? true : hyp(b.x - h.x, b.y - h.y) > m); ev('ouch', { x: h.x, y: h.y, hp: h.hp }); if (S.st.id === 'intro') h.hp = Math.max(h.hp, 4); if (h.hp <= 0) { h.hp = 0; S.over = 'lose'; ev('lose'); } }

  // ── 關卡流程 ──
  S.go = (i) => {
    S.stage = i; const st = (S.st = STG[i]); S.done = false; S.echo.length = S.waves.length = 0; S.wait = 0; S.group = 0; S.enemies.length = 0; S.walls.length = 0; S.puddles.length = 0; if (st.phase === 0 || st.id === 'wave1') S.pot = 0; S.st0 = S.t;
    // 認真版：每個階段直接用下一階段的招式
    S.seq = st.seq && (hard ? LV.stages.find((q) => q.phase === Math.min(2, st.phase + 1)).seq : st.seq);
    if (st.id === 'pick') { const l = D.upgrades.filter((u) => !S.ups[u.id]); for (let k = l.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [l[k], l[j]] = [l[j], l[k]]; } S.pick = l.slice(0, 3); if (!S.pick.length) { S.pick = null; S.hero.hp = Math.min(S.hero.max, S.hero.hp + 2); return S.go(i + 1); } S.bullets.length = 0; S.rev.length = 0; S.chains.clear(); S.pillars.length = 0; S.lane = null; ev('pick', { list: S.pick }); return; }
    if (st.id === 'end') { S.over = 'win'; if (S.boss) S.boss.pose = 'idle'; ev('win'); return; }
    if (st.id === 'intro' || st.id === 'boss') { const [x, y] = A.boss[0]; const old = S.boss; S.boss = { pole: 1, x: old && st.phase ? old.x : x, y: old && st.phase ? old.y : y - 500, hx: x, hy: y, hp: st.hp || 1e9, max: st.hp || 1e9, on: false, t: 0, pose: 'idle', face: -1, i: 0, act: null, rest: st.id === 'intro' ? 1.4 : 1.6, dizzy: 0, spot: 0, r: D.boss.r, flash: 0, kick: 0 }; } else if (st.groups) S.boss = null;
    ev('stage', { st });
  };
  S.choose = (id) => { S.ups[id] = 1; S.pick = null; S.hero.hp = Math.min(S.hero.max, S.hero.hp + 2); ev('chose', { id }); S.go(S.stage + 1); };
  const spawn = (list) => { const sp = A.spawn.slice(); const flip = rnd() < 0.5; list.forEach((type, i) => { const p = sp[(i + (flip ? 1 : 0)) % sp.length], T = D.enemies[type]; S.enemies.push({ id: uid++, type, T, x: p[0], y: p[1], hx: p[0], hy: p[1], hp: T.hp, max: T.hp, in: -i * 0.25, t: rnd() * 6, fire: 0.9 + i * 0.7, stun: 0, wind: 0, flash: 0, kick: 0, r: T.r, pole: i % 2 ? -1 : 1, sky: type === 'dragling' ? S.sky++ % 4 : 0 }); }); ev('spawn', { n: list.length }); };

  function boltAt(x, y, warn, r) { const o = { x, y }; inside(o); S.bolts.push({ x: o.x, y: o.y, t: 0, warn, r, done: false }); if (S.bolts.length === 1) ev('boltwarn', { x: o.x, y: o.y }); }
  function enemyFire(e) {
    const T = e.T, a = aim(e.x, e.y - 30), y = e.y - 30;
    if (T.kind === 'fan') for (let i = 0; i < T.n; i++) shoot(e.x, y, a + (i / (T.n - 1) - 0.5) * T.spread, T.speed * (0.92 + rnd() * 0.16));
    if (T.kind === 'snake') shootChain([e.x, y], a + (rnd() - 0.5) * 0.3, { ...D.boss.snake, n: T.n, speed: T.speed, amp: 40 }, { own: e, pct: T.chain, flip: rnd() < 0.5 ? 1 : -1 });
    if (T.kind === 'bub') for (let i = 0; i < T.n; i++) bubble(e.x, y, a + (i / (T.n - 1) - 0.5) * T.spread, T.speed * (0.85 + rnd() * 0.3), T.m, e, T.pct);
    if (T.kind === 'sky') { if (e.sky === 0) for (let i = 0; i < T.n + 1; i++) shoot(e.x, y, a + (i / T.n - 0.5) * T.spread, T.speed); if (e.sky === 1) gears(e.x, y, a, T, e.id % 2 ? 1 : -1, e, 0.8); if (e.sky === 2) for (let i = 0; i < 3; i++) bubble(e.x, y, a + (i - 1) * 0.35, 230, 1.8, e, 0.75); if (e.sky === 3) drum(e.x, y, a, T, 1, e); }
    if (T.kind === 'beat') drum(e.x, y, a, T, 1, e);
    if (T.kind === 'glass') feather(e.x, y, a, T, 1, e, true);
    if (T.kind === 'honey') honey(e.x, y, a, T, e);
    if (T.kind === 'fw') for (let i = 0; i < T.n; i++) firework(e.x, y, a + (i / (T.n - 1) - 0.5) * T.spread, T.far * (0.75 + rnd() * 0.4), e, T.pct, i === (T.n >> 1) ? 0.8 : 0);
    if (T.kind === 'mag') mags(e.x, y, a, T, e.pole, e, T.pct);
    if (T.kind === 'note') notes(e.x, y, a, T, S.st.id === 'wave1' ? ['line', 'V'][(S.group + e.id) % 2] : ['line', 'V', 'W'][e.id % 3], e, T.pct);
    if (T.kind === 'gear') gears(e.x, y, a, T, S.st.id === 'wave1' || e.id % 2 ? 1 : -1, e, T.gear);
    if (T.kind === 'hail') { for (let i = 0; i < T.n; i++) shoot(e.x, y, a + (i / (T.n - 1) - 0.5) * T.spread, T.speed, 'purple', 15); for (let i = 0; i < T.reds; i++) shoot(e.x, y, a + (i / (T.reds - 1) - 0.5) * 1.3, T.speed * 0.72); }
    if (T.kind === 'bolt') { boltAt(S.hero.x, S.hero.y, 1.5, 80); boltAt(S.hero.x + (rnd() - 0.5) * 380, S.hero.y + (rnd() - 0.5) * 240, 1.7, 80); for (let i = 0; i < T.reds; i++) shoot(e.x, y, a + (i / (T.reds - 1) - 0.5) * 1.4, T.speed); }
    ev('fire', { x: e.x, y, kind: T.kind });
  }
  // ── 大王 ──
  const mouth = (b) => [b.x + b.face * LV.mouth[0], b.y + LV.mouth[1]];
  function bossStep(dt) {
    const b = S.boss, B = D.boss, st = S.st; b.t += dt; b.flash = Math.max(0, b.flash - dt); b.kick *= Math.exp(-dt * 9);
    if (S.done) { b.pose = 'dizzy'; return; }
    if (!(S.lane || b.stay)) { const k = 1 - Math.exp(-dt * (b.on ? 1.7 : 3.2)); b.x += (b.hx - b.x) * k; b.y += (b.hy - b.y) * k; } if (!b.on && Math.abs(b.y - b.hy) < 30) { b.on = true; ev('arrive', { x: b.x, y: b.y }); }
    if (!b.on) return;
    if (b.dizzy > 0) { b.dizzy -= dt; b.pose = 'dizzy'; b.act = null; if (b.dizzy <= 0) { b.stay = false; b.pose = 'idle'; b.rest = 0.8; ev('wake', { x: b.x, y: b.y }); } return; }
    if (!b.act) {
      b.hold = (b.hold || 0) - dt; if (b.hold <= 0) b.pose = 'idle'; if (Math.abs(S.hero.x - b.x) > 90) b.face = S.hero.x > b.x ? 1 : -1; b.rest -= dt * heat(); if (b.rest > 0) return;
      const seq = st.id === 'intro' ? [{ fox: 'lesson2', walrus: 'ram', owl: 'lesson3', bat: 'lesson4', hippo: 'lesson5', penguin: 'lesson6', tanuki: 'lesson7', bear: 'lesson8', peacock: 'lesson9', tiger: 'lesson10', dragon: 'lesson11' }[level] || 'lesson']   : S.seq, name = seq[b.i++ % seq.length]; b.act = { name, t: -(B.wind + (name === 'big' ? 0.5 : 0)), n: 0, a: 0 }; if (/gear|lesson3/.test(name)) b.act.gd = name === 'lesson3' ? (S.caps % 2 ? -1 : 1) : st.phase ? (b.gd = -(b.gd || 1)) : 1; if (/song|lesson4/.test(name)) { const l = name === 'lesson4' ? ['line', 'V'] : st.tunes; b.act.tune = l[(b.song = (b.song ?? -1) + 1) % l.length]; if (name === 'lesson4') b.act.tune = l[S.caps % 2]; b.act.tune2 = l[(b.song + 1) % l.length]; } if (level === 'penguin') { if (name === 'lesson6' ? b.pole !== (S.caps % 2 ? -1 : 1) : st.phase ? b.i % (4 - st.phase) === 0 : b.i % 4 === 0) flipPole(b); } if (level === 'dragon') { b.sky = name === 'lesson11' ? Math.max(0, S.orbs.indexOf(0)) : SKY[name] ?? -1; if (name === 'lesson11') { if (S.caps >= st.need) { b.act = null; b.rest = 3; return; } ev('lesson', { w: b.sky }); } if (/bolts|hailrow/.test(name)) b.sky = -1; } b.pose = 'charge'; ev('wind', { x: b.x, y: b.y, name }); return;
    }
    const c = b.act, sp = st.phase != null ? B.phaseSpeed[st.phase] : 1; c.t += dt; if (c.t < 0) return;
    if (!c.n) { c.a = aim(...mouth(b)); c.dir = rnd() < 0.5 ? 1 : -1; }
    if (c.name === 'ram' || c.name === 'ram2') return ram(b, c, st, c.name === 'ram2' ? 2 : 1, dt);
    b.pose = c.name === 'bolts' ? 'charge' : 'spit'; const [mx, my] = mouth(b), end = (r = B.rest) => { b.act = null; b.hold = 0.3; b.rest = r; b.spot = (b.spot + 1) % A.boss.length; if (st.id === 'boss' && b.i % 2 === 0) { [b.hx, b.hy] = A.boss[b.spot]; if (b.side < 0) b.hx = A.w - b.hx; } if (level === 'peacock' && st.phase && b.i % D.boss.swapEvery === 0 && hyp(S.hero.x - A.w + b.x, S.hero.y - b.y - 60) > 250) { ev('swap', { x: b.x, y: b.y, x2: A.w - b.x }); b.side = -(b.side || 1); b.x = A.w - b.x; b.hx = A.w - b.hx; } };
    const fire = () => ev('fire', { x: mx, y: my, kind: c.name });
    if (c.name === 'lesson') { while (c.n < 9 && c.t >= c.n * 0.2) { shoot(mx, my, c.a + Math.sin(c.n * 0.9) * 0.3, 190); c.n++; fire(); } if (c.n >= 9) end(1.9); }
    else if (c.name === 'lesson2' || c.name === 'snake') { if (!c.n) { shootChain([mx, my], c.a, { ...B[c.name], speed: B[c.name].speed * sp }, { own: b, pct: st.chain || 0.1, flip: c.dir }); c.n = 1; fire(); } if (c.t > (c.name === 'snake' ? 1.5 : 1.9)) end(c.name === 'snake' ? 0.5 : 1.6); }
    else if (c.name === 'twin') { const P = B.twin; while (c.n < 2 && c.t >= c.n * 0.45) { const f = c.n ? -1 : 1; shootChain([mx, my], aim(mx, my) + P.open * f * c.dir, { ...P, speed: P.speed * sp, curl: -0.0011 * c.dir }, { own: b, pct: st.chain, flip: f }); c.n++; fire(); } if (c.t > 2.1) end(0.8); }
    else if (c.name === 'mill') { const P = B.mill; while (c.n < P.times && c.t >= c.n * P.every) { shootChain([mx, my], aim(mx, my) - P.curl * 210 * (c.n % 2 ? -1 : 1), { ...P, speed: P.speed * sp }, { own: b, pct: st.chain, flip: c.n % 2 ? -1 : 1 }); c.n++; fire(); } if (c.t > P.times * P.every + 0.6) end(2); }
    else if (c.name === 'lesson5') { if (!c.n) { for (let i = 0; i < 4; i++) bubble(mx, my, c.a + (i - 1.5) * (S.caps ? 0.42 : 0.2), 210, S.caps ? 1.5 : 2, b, 0.1); c.n = 1; fire(); } if (S.bullets.some((q) => q.kind === 'bub') && c.t < 12) return; if (c.t > 1.5) end(0.8); }
    else if (c.name === 'lesson6') { if (!c.n) { mags(mx, my, c.a, B.lesson6, b.pole, b, 0.05); c.n = 1; fire(); } if (c.t > 4) end(1); }
    else if (c.name === 'lesson11') { const w = b.sky; if (!c.n) { if (w === 3 && !S.tick) { c.t = 0; return; } if (w === 0) for (let i = 0; i < 7; i++) shoot(mx, my, c.a + (i / 6 - 0.5) * 0.7, 150); if (w === 1) gears(mx, my, c.a, B.lesson3, 1, b, 0.1); if (w === 2) for (let i = 0; i < 4; i++) bubble(mx, my, c.a + (i - 1.5) * 0.24, 210, 2, b, 0.1); if (w === 3) drum(mx, my, c.a, B.lesson10, 1, b); c.n = 1; fire(); } if (S.orbs[w] || S.caps >= st.need) return end(0.9); if (w === 2 && S.bullets.some((q) => q.kind === 'bub') && c.t < 12) return; if (c.t > 4.2) end(0.6); }
    else if (c.name === 'allsky') { const P = B.allsky; if (S.tick && c.n < 4 * P.rounds) { allsky(c.n % 4, mx, my, aim(mx, my), sp, b, st); b.sky = c.n % 4; c.n++; fire(); } if (c.n >= 4 * P.rounds && S.beat > 0.5) end(1.2); }
    else if (c.name === 'lesson10') { if (!c.n && S.tick) { drum(mx, my, c.a, B.lesson10, 1, b); c.n = 1; c.t = 0; fire(); } if (c.n && c.t > 4.2) end(0.6); }
    else if (c.name === 'drumfan') { const P = B.drumfan; if (S.tick && c.n < P.times) { drum(mx, my, aim(mx, my), P, sp, b, P.n - (c.n % 2)); c.n++; fire(); } if (c.n >= P.times && S.beat > 0.5) end(0.9); }
    else if (c.name === 'drumring') { const P = B.drumring; if (S.tick && c.n < P.times) { drum(b.x, b.y + 30, c.n * Math.PI / P.n, P, sp, b); c.n++; fire(); } if (c.n >= P.times && S.beat > 0.5) end(1.1); }
    else if (c.name === 'drummix') { const P = B.drummix; if (S.tick && c.n < P.times) { const a = aim(mx, my); if (c.n % 2) for (let i = 0; i < P.reds; i++) shoot(mx, my, a + (i / (P.reds - 1) - 0.5) * P.wide, P.speed * 1.2 * sp); else drum(mx, my, a, P, sp, b); c.n++; fire(); } if (c.n >= P.times && S.beat > 0.5) end(1); }
    else if (c.name === 'lesson9') { if (!c.n) { const P = B.lesson9; if (S.caps % 2) { feather(A.w - mx, my, aim(A.w - mx, my), P, 1, b, true); ev('fire', { x: A.w - mx, y: my, kind: 'glass' }); } else twin(mx, my, c.a, P, 1, b); c.n = 1; fire(); } if (c.t > 4) end(0.8); }
    else if (c.name === 'twinfan') { const P = B.twinfan; while (c.n < P.times && c.t >= c.n * P.gap) { twin(mx, my, aim(mx, my), P, sp, b, st.phase > 0 && c.n % 2 === 1); c.n++; fire(); } if (c.n >= P.times) end(1); }
    else if (c.name === 'glassaim') { const P = B.glassaim; while (c.n < P.times && c.t >= c.n * P.gap) { if (c.n % 2) feather(mx, my, aim(mx, my), P, sp, b, false, P.reds); else { feather(A.w - mx, my, aim(A.w - mx, my), P, sp, b, true); ev('fire', { x: A.w - mx, y: my, kind: 'glass' }); } c.n++; fire(); } if (c.n >= P.times) end(1); }
    else if (c.name === 'fullbloom') { const P = B.fullbloom; while (c.n < P.times && c.t >= c.n * P.gap) { for (let i = 0; i < P.n; i++) { const a = (i + (c.n % 2) / 2) / P.n * TAU; twin(b.x, b.y + 30, a, { n: 1, speed: P.speed }, sp, b, c.n % 2 === 1); } c.n++; fire(); } if (c.n >= P.times) end(1.3); }
    else if (c.name === 'lesson8') { if (!c.n) { if (S.pot && (c.idle = (c.idle || 0) + dt) < 6) { c.t = 0; b.pose = 'idle'; return; } honey(mx, my, c.a, B.lesson8, b); c.n = 1; fire(); } if (c.t > 4) end(0.8); }
    else if (c.name === 'honeyfan') { const P = B.honeyfan; while (c.n < P.times && c.t >= c.n * P.gap) { honey(mx, my, aim(mx, my), { ...P, speed: P.speed * sp }, b, P.n - (c.n % 2)); c.n++; fire(); } if (c.n >= P.times) end(0.9); }
    else if (c.name === 'honeymix') { const P = B.honeymix; while (c.n < P.times && c.t >= c.n * P.gap) { const a = aim(mx, my); if (c.n % 2) for (let i = 0; i < P.reds; i++) shoot(mx, my, a + (i / (P.reds - 1) - 0.5) * P.wide, P.speed * 1.15 * sp); else honey(mx, my, a, { ...P, speed: P.speed * sp }, b); c.n++; fire(); } if (c.n >= P.times) end(1); }
    else if (c.name === 'swarm') { const P = B.swarm; while (c.n < P.times && c.t >= c.n * P.gap) { for (let i = 0; i < P.n; i++) { const a = (i + (c.n % 2) / 2) / P.n * TAU + c.a; if (i % 2) shoot(b.x, b.y + 40, a, P.speed * sp); else honey(b.x, b.y + 40, a, { n: 1, speed: P.speed * sp }, b); } c.n++; fire(); } if (c.n >= P.times) end(1.2); }
    else if (c.name === 'lesson7') { if (!c.n) { for (let i = 0; i < 5; i++) firework(mx, my, c.a + (i - 2) * 0.2, 300 + (i % 2) * 70, b, 0.03, i === 2 ? 1 : 0); c.n = 1; fire(); } if (S.bullets.some((q) => q.kind === 'fw') && c.t < 12) return; if (c.t > 1.5) end(0.8); }
    else if (c.name === 'toss') { const P = B.toss; while (c.n < P.n && c.t >= c.n * P.gap) { firework(mx, my, c.a + ((c.n * 3 % P.n) / (P.n - 1) - 0.5) * P.spread, P.far[0] + rnd() * (P.far[1] - P.far[0]), b, st.fw, c.n % 4 === 1 ? 1.1 : 0); c.n++; if (c.n % 2) fire(); } if (c.t > P.n * P.gap + 0.7) end(0.9); }
    else if (c.name === 'tossfan') { const P = B.tossfan; while (c.n < P.times && c.t >= c.n * P.gap) { const a = aim(mx, my); for (let i = 0; i < 2; i++) firework(mx, my, a + (i ? 1 : -1) * (0.2 + rnd() * 0.35), P.far[0] + rnd() * (P.far[1] - P.far[0]), b, st.fw, c.n === 1 && i ? 0.9 : 0); for (let i = 0; i < P.n; i++) shoot(mx, my, a + (i / (P.n - 1) - 0.5) * P.spread, P.speed * sp); c.n++; fire(); } if (c.n >= P.times) end(1); }
    else if (c.name === 'starmine') { const P = B.starmine; if (!c.n) { c.q = Math.sin(c.a) > 0.75 ? 0 : 1; } while (c.n < P.n && c.t >= c.n * P.gap) { const u = c.n / (P.n - 1) - 0.5, tx = S.hero.x + u * P.wide * (A.w > A.h ? 1 : 0.62), ty = S.hero.y - 60 + Math.sin(c.n * 1.3) * 60, a = Math.atan2(ty - my, tx - mx); firework(mx, my, Math.atan2(Math.sin(a) / 0.85, Math.cos(a)), hyp(tx - mx, (ty - my) / 0.85), b, st.fw, c.n === (c.dir > 0 ? 0 : P.n - 1) ? 1.3 : 0); c.n++; if (c.n % 2) fire(); } if (c.t > P.n * P.gap + 1.6) end(1.1); }
    else if (c.name === 'magfan') { const P = B.magfan; while (c.n < P.times && c.t >= c.n * P.gap) { mags(mx, my, aim(mx, my), { ...P, n: P.n - (c.n % 2), speed: P.speed * sp }, b.pole, b, st.mag); c.n++; fire(); } if (c.n >= P.times) end(1); }
    else if (c.name === 'magmix') { const P = B.magmix; while (c.n < P.times && c.t >= c.n * P.gap) { const f = c.n % 2 ? -1 : 1; for (const s2 of [-1, 1]) mags(mx, my, aim(mx, my) + s2 * P.open, { ...P, speed: P.speed * sp }, s2 * f * c.dir > 0 ? b.pole : -b.pole, b, st.mag); c.n++; fire(); } if (c.n >= P.times) end(1.1); }
    else if (c.name === 'pulse') { const P = B.pulse; if (!c.n) { for (let i = 0; i < P.n; i++) mags(b.x, b.y + 40, i / P.n * TAU + c.a, { n: 1, speed: P.speed * sp }, b.pole, b, st.mag); c.n = 1; fire(); } if (c.n === 1 && c.t >= P.wait) { c.n = 2; flipPole(b); mags(mx, my, aim(mx, my), { ...P, n: P.fan, spread: 0.8, speed: P.speed * sp }, b.pole, b, st.mag); fire(); } if (c.n === 2 && c.t > P.wait + 0.8) end(1.3); }
    else if (c.name === 'bubbles') { const P = B.bubbles; while (c.n < P.times && c.t >= c.n * P.gap) { const a = aim(mx, my); for (let i = 0; i < P.n; i++) bubble(mx, my, a + (i / (P.n - 1) - 0.5) * P.spread + (rnd() - 0.5) * 0.12, P.speed * (0.8 + rnd() * 0.45), 1 + (i % 2), b, st.bub); c.n++; fire(); } if (c.n >= P.times) end(0.9); }
    else if (c.name === 'bubfan') { const P = B.bubfan; while (c.n < P.times && c.t >= c.n * P.gap) { const a = aim(mx, my); if (!c.n) for (const s of [-1, 1]) bubble(mx, my, a + s * 0.45, 260, 3, b, st.bub); for (let i = 0; i < P.n; i++) shoot(mx, my, a + (i / (P.n - 1) - 0.5) * P.spread, P.speed * sp); c.n++; fire(); } if (c.n >= P.times) end(0.9); }
    else if (c.name === 'tide') { const P = B.tide; while (c.n < P.n && c.t >= c.n * P.gap) { const i = c.n, a = i / P.n * TAU + c.a; bubble(b.x + Math.cos(a) * 185, b.y + 60 + Math.sin(a) * 125, a, P.speed * (i % 3 ? 1 : 1.5), 1, b, st.bub); if (i % 2) shoot(b.x, b.y + 40, a + 0.3, 190 * sp); c.n++; if (i % 3 === 0) fire(); } if (c.n >= P.n) end(1.3); }
    else if (c.name === 'lesson4') { if (!c.n) { if (S.echo.length) { c.t = 0; b.pose = 'idle'; return; } notes(mx, my, c.a, B.lesson4, c.tune, b, 0.1); c.n = 1; fire(); } if (c.t > 3.6) end(1); }
    else if (c.name === 'song') { const P = B.song; while (c.n < P.times && c.t >= c.n * P.gap) { const a = aim(mx, my); if (c.n % 2 === 0) notes(mx, my, a, { ...P, speed: P.speed * sp }, c.tune, b, st.echo); else for (let i = 0; i < P.reds; i++) shoot(mx, my, a + (i / (P.reds - 1) - 0.5) * P.wide, P.speed * 1.08 * sp); c.n++; fire(); } if (c.n >= P.times && c.t > P.times * P.gap) end(0.9); }
    else if (c.name === 'songmix') { const P = B.songmix; if (!c.n) { for (const s of [-1, 1]) notes(mx, my, aim(mx, my) + s * P.open, { ...P, speed: P.speed * sp }, s > 0 ? c.tune : c.tune2, b, st.echo * 0.85); c.n = 1; fire(); } if (c.t > 2) end(1.1); }
    else if (c.name === 'sonar') { const P = B.sonar; while (c.n < P.times && c.t >= c.n * P.gap) { const hole = Math.floor(rnd() * P.n); for (let i = 0; i < P.n; i++) if ((i - hole + P.n) % P.n > 2) shoot(b.x, b.y + 30, (i + (c.n % 2) / 2) / P.n * TAU, P.speed * sp); c.n++; fire(); } if (c.n >= P.times) end(1); }
    else if (c.name === 'lesson3') { if (!c.n) { gears(mx, my, c.a, B.lesson3, c.gd, b, 0.1); c.n = 1; fire(); } if (c.t > 3.4) end(1); }
    else if (c.name === 'gears') { const P = B.gears; while (c.n < P.times && c.t >= c.n * P.gap) { gears(mx, my, aim(mx, my), { ...P, speed: P.speed * sp }, c.gd, b, st.gear); c.n++; fire(); } if (c.n >= P.times && c.t > P.times * P.gap) end(0.8); }
    else if (c.name === 'gearmix') { const P = B.gearmix; while (c.n < P.times && c.t >= c.n * P.gap) { for (const s of [-1, 1]) gears(mx, my, aim(mx, my) + s * P.open, { ...P, speed: P.speed * sp }, s * c.gd * (c.n % 2 ? -1 : 1), b, st.gear * 0.62); c.n++; fire(); } if (c.n >= P.times && c.t > P.times * P.gap) end(1); }
    else if (c.name === 'clock') { const P = B.clock; while (c.n < P.n && c.t >= c.n * P.gap) { const a = c.a - c.dir * 1.2 + c.dir * c.n * P.turn; for (let i = 0; i < P.arms; i++) shoot(b.x, b.y + 40, a + i / P.arms * TAU, P.speed * sp); c.n++; if (c.n % 3 === 0) fire(); } if (c.n >= P.n) end(1); }
    else if (c.name === 'ice5' || c.name === 'ice7') { const P = B.ice, N = +c.name[3]; while (c.n < N && c.t >= c.n * 0.13) { iceBall(mx, my, c.a + ((c.n * 2 % N) / (N - 1) - 0.5) * P.spread, P.far[0] + rnd() * (P.far[1] - P.far[0])); c.n++; fire(); } if (c.t > N * 0.13 + 0.5) end(0.5); }
    else if (c.name === 'fan') { const P = B.fan; while (c.n < P.times && c.t >= c.n * P.gap) { const a = aim(mx, my), m = P.n - (c.n % 2); for (let i = 0; i < m; i++) shoot(mx, my, a + (i / (m - 1) - 0.5) * P.spread, P.speed * sp); c.n++; fire(); } if (c.n >= P.times) end(); }
    else if (c.name === 'stream') { const P = B.stream; while (c.n < P.n && c.t >= c.n * P.gap) { const a = aim(mx, my) * 0.35 + c.a * 0.65; shoot(mx, my, a + Math.sin(c.n / P.n * TAU) * P.sweep / 2 * c.dir, P.speed * sp); c.n++; if (c.n % 2) fire(); } if (c.n >= P.n) end(); }
    else if (c.name === 'ring') { const P = B.ring; while (c.n < P.times && c.t >= c.n * P.gap) { for (let i = 0; i < P.n; i++) shoot(b.x, b.y + 60, (i + (c.n % 2) / 2) / P.n * TAU, P.speed * sp); c.n++; fire(); } if (c.n >= P.times) end(); }
    else if (c.name === 'spiral') { const P = B.spiral; while (c.n < P.n && c.t >= c.n * P.gap) { const a = c.a + Math.sin(c.n * 0.21) * 1.0 * c.dir + (c.n % 2 ? P.turn : -P.turn); shoot(mx, my, a, P.speed * sp); c.n++; if (c.n % 3 === 0) fire(); } if (c.n >= P.n) end(1.1); }
    else if (c.name === 'hailrow') { const P = B.hailrow; while (c.n < P.times && c.t >= c.n * P.gap) { const a = aim(mx, my), hole = 1 + Math.floor(rnd() * (P.n - 2)); for (let i = 0; i < P.n; i++) if (i !== hole) shoot(mx, my, a + (i / (P.n - 1) - 0.5) * P.spread, P.speed * sp, 'purple', 15); for (let i = 0; i < P.reds; i++) shoot(mx, my, a + (i / (P.reds - 1) - 0.5) * P.spread * 1.2, P.speed * 0.7 * sp); c.n++; fire(); } if (c.n >= P.times) end(1.1); }
    else if (c.name === 'bolts') { const P = B.bolts; while (c.n < P.n && c.t >= c.n * P.gap) { const h = S.hero, lead = c.n % 2 ? 0.45 : 0; boltAt(h.x + h.vx * lead + (c.n > 2 ? (rnd() - 0.5) * 300 : 0), h.y + h.vy * lead + (c.n > 2 ? (rnd() - 0.5) * 200 : 0), P.warn, P.r); c.n++; } if (c.n >= P.n) { for (let i = 0; i < P.reds; i++) shoot(mx, my, c.a + (i / (P.reds - 1) - 0.5) * 1.3, 190); fire(); end(1.2); } }
    else if (c.name === 'big') { if (!c.n) { const a = aim(mx, my); S.bullets.push({ id: uid++, x: mx, y: my, vx: Math.cos(a) * B.bigSpeed * ease(), vy: Math.sin(a) * B.bigSpeed * ease(), r: B.bigR, kind: 'big', age: 0 }); c.n = 1; ev('bigshot', { x: mx, y: my }); } if (c.t > 1.3) end(1.6); }
  }

  S.step = (dt, inp = {}) => {
    S.t += dt; const h = S.hero; if (S.pick || S.over === 'win') return;
    if (ch && !S.over && !S.done && S.st.id !== 'end') {
      if (ch.time) { const k = Math.ceil(S.left); S.left -= dt; if (S.left < 10 && Math.ceil(S.left) < k && S.left > 0) ev('ticking', { n: k - 1 }); if (S.left <= 0) { S.left = 0; fail('time'); } }
      // 圈數用完：等飛出去的都打到了，還沒贏才算輸
      if (ch.rings && S.draws >= ch.rings && !S.over) { S.dry = S.golds.length || S.rev.length || S.waves.length || S.bow > 0 || S.boss?.dizzy > 0 ? 0 : S.dry + dt; if (S.dry > 2.4) fail('rings'); }
    }
    // 沙沙
    h.inv = Math.max(0, h.inv - dt); h.cd = Math.max(0, h.cd - dt); h.cast = Math.max(0, h.cast - dt); h.hurt = Math.max(0, h.hurt - dt); S.wallCd = Math.max(0, S.wallCd - dt); S.chill = Math.max(0, S.chill - dt);
    if (S.over) { h.vx = h.vy = 0; return; }
    let mx = inp.mx || 0, my = inp.my || 0; let m = hyp(mx, my); if (m > 1) { mx /= m; my /= m; m = 1; }
    if (m > 0.05) h.to = null; else if (h.to) { const dx = h.to.x - h.x, dy = h.to.y - h.y, d = hyp(dx, dy); h.toT += dt; if (d < 18 || h.toT > 3) h.to = null; else { mx = dx / d; my = dy / d; m = 1; } }
    S.tick = false; if (level === 'tiger' || level === 'dragon') { S.beat += dt / D.boss.beat.period; if (S.beat >= 1) { S.beat -= 1; S.tick = true; ev('beat', {}); } }
    if (S.bow > 0 && !S.done && (S.bow -= dt) <= 0) rainbow();
    for (const p of S.puddles) p.t += dt; if (S.puddles.length) S.puddles = S.puddles.filter((p) => p.t < D.boss.pot.puddle); h.stuck = h.dash <= 0 && S.puddles.some((p) => hyp(p.x - h.x, (p.y - h.y) / 0.55) < 78); const slow = (h.stuck ? 0.5 : 1) * (1 - Math.min(0.16, S.pot * 0.012));
    if (h.dash > 0) { h.dash -= dt; h.vx = h.dx * H.dashSpeed; h.vy = h.dy * H.dashSpeed * 0.82; } else { const k = 1 - Math.exp(-dt * (m > 0.05 ? 16 : 11)); h.vx += (mx * H.speed * slow - h.vx) * k; h.vy += (my * H.speed * 0.82 * slow - h.vy) * k; if (Math.abs(mx) > 0.15) h.face = mx > 0 ? 1 : -1; if (m > 0.05) h.back = my < -0.35; }
    h.x += h.vx * dt; h.y += h.vy * dt; inside(h);
    // 子彈
    for (const b of S.bullets) {
      const sl = S.chill > 0 && hyp(b.x - S.chillAt[0], b.y - S.chillAt[1]) < 420 ? 0.45 : 1; b.age += dt * sl; if (b.stall > 0) { b.stall -= dt; continue; }
      if (b.kind === 'big') { const a = aim(b.x, b.y), v = hyp(b.vx, b.vy), g = Math.atan2(b.vy, b.vx), t = clamp(((a - g + Math.PI * 3) % TAU) - Math.PI, -0.5 * dt, 0.5 * dt); b.vx = Math.cos(g + t) * v; b.vy = Math.sin(g + t) * v; if (b.age > 9) b.dead = true; }
      if (b.kind === 'bub') { const P = D.boss.bub, v = hyp(b.vx, b.vy) || 1, t = Math.max(P.drift * (1 - 0.03 * b.m), v * Math.exp(-dt * 1.1)); b.vx *= t / v; b.vy *= t / v; if (b.age > 1.2) { const a = aim(b.x, b.y); b.vx += Math.cos(a) * 26 * dt; b.vy += Math.sin(a) * 26 * dt; } b.soft = Math.max(0, (b.soft || 0) - dt); inside(b); for (const o of S.bullets) if (o !== b && o.kind === 'bub') { const dx = b.x - o.x, dy = b.y - o.y, d = hyp(dx, dy) || 1, g = (b.r + o.r) * 0.92 - d; if (g > 0) { b.x += dx / d * g * 0.5 * o.m / (o.m + b.m) * Math.min(1, dt * 12); b.y += dy / d * g * 0.5 * o.m / (o.m + b.m) * Math.min(1, dt * 12); } } if (b.age > P.life) { b.dead = true; (S.pops ||= []).push(b); } }
      if (b.kind === 'mag' && b.own && b.own.hp > 0 && b.pole !== b.own.pole && b.age > 0.55) { const [tx, ty] = center(b.own), dx = tx - b.x, dy = ty - b.y, d = hyp(dx, dy) || 1, P = D.boss.magPull, k = Math.exp(-dt * 0.9); b.vx = b.vx * k + dx / d * P * dt * sl; b.vy = b.vy * k + dy / d * P * dt * sl; if (d < b.own.r * 0.8 + 20) { b.dead = true; ev('caught', { x: b.x, y: b.y, pole: b.pole }); } }
      if (b.kind === 'honey' && b.age > D.boss.pot.fall) { b.dead = true; puddle(b.x, b.y + 16); continue; }
      if (b.kind === 'fw') { const P = D.boss.fw, k = Math.exp(-dt * P.drag); b.vx *= k; b.vy *= k; b.roll += b.vx * dt / b.r; { const v = hyp(b.vx, b.vy); if (v < 170) b.roll += (Math.round(b.roll / TAU) * TAU - b.roll) * (1 - Math.exp(-dt * 7 * (1 - v / 170))); } inside(b); if (b.goalT > 0) { b.goalT -= dt; const q = 1 - Math.exp(-dt * 9); b.x += (b.goal[0] - b.x) * q; b.y += (b.goal[1] - b.y) * q; b.vx = b.vy = 0; } else for (const o of S.bullets) if (o !== b && o.kind === 'fw') { const dx = b.x - o.x, dy = b.y - o.y, d = hyp(dx, dy) || 1, g = b.r * 1.7 - d; if (g > 0) { b.x += dx / d * g * Math.min(0.5, dt * 6); b.y += dy / d * g * Math.min(0.5, dt * 6); } }
        if (b.wait > 0 && (b.wait -= dt * sl) <= 0) light(b, S.st.id === 'intro' ? P.lesson : P.fuse / ease()); if (b.fuse > 0) { b.fuse -= dt * sl; if (b.fuse <= 0) { b.dead = true; (S.booms ||= []).push(b); } } else if (b.age > P.life) { b.dead = true; ev('dud', { x: b.x, y: b.y }); } }
      if (b.kind === 'ice') { const k = Math.exp(-dt * D.boss.ice.drag); b.vx *= k; b.vy *= k; b.roll += hyp(b.vx, b.vy) * dt / b.r * (b.vx < 0 ? -1 : 1); inside(b); if (b.age > D.boss.ice.life) { b.dead = true; ev('shatter', { x: b.x, y: b.y }); } }
      if (b.ch) { const c = S.chains.get(b.ch); b.s += c.sp * dt * sl; if (b.s <= 0) continue; if (b.hide) { b.hide = false; b.age = 0; } const [x, y] = along(c, b.s); b.vx = (x - b.x) / dt || b.vx; b.vy = (y - b.y) / dt || b.vy; b.x = x; b.y = y; }
      else { b.x += b.vx * dt * sl; b.y += b.vy * dt * sl; }
      if (b.x < -80 || b.x > A.w + 80 || b.y < -120 || b.y > A.h + 80) { b.dead = true; continue; }
      for (const w of S.walls) if (b.kind !== 'big' && !(b.kind === 'fw' && hyp(b.vx, b.vy) < 90) && nearPath(b.x, b.y, w.pts) < b.r + 12) { b.dead = true; w.hits++; ev('block', { x: b.x, y: b.y, kind: b.kind }); if (S.ups.mirror && b.lead) reverse(b.ch); else if (S.ups.mirror) gold(b.x, b.y, b.x, b.y - 10, D.shot.dmg * 1.3, 0, 1); }
      if (b.dead) continue;
      const d = hyp(b.x - h.x, (b.y - (h.y - 26)) * 0.95);
      if (h.dash > 0 && S.ups.comet && (b.kind === 'red' || b.kind === 'gear' || (b.kind === 'mag' && S.fits(b))) && d < 75) { if (b.lead) { reverse(b.ch); break; } b.dead = true; gold(b.x, b.y, b.x, b.y - 10, D.shot.dmg * 1.3, 0, 1); ev('snag', { x: b.x, y: b.y }); continue; }
      if (d < b.r * 0.72 + H.r && b.age > 0.05 && !((b.kind === 'ice' || b.kind === 'fw') && hyp(b.vx, b.vy) < 90) && !(b.soft > 0)) { if (h.inv <= 0) { b.dead = b.kind !== 'big'; hit(b.kind === 'big' ? 3 : 2, b.x, b.y); break; } else if (h.dash > 0 && !b.graze) { b.graze = 1; ev('evade', { x: h.x, y: h.y }); } }
    }
    S.bullets = S.bullets.filter((b) => !b.dead); if (S.pops) { for (const b of S.pops) { ev('popped', { x: b.x, y: b.y }); if (S.st.id !== 'intro') for (let i = 0; i < 4; i++) shoot(b.x, b.y, i * TAU / 4 + aim(b.x, b.y), 170); } S.pops = null; }
    if (S.booms) { for (const b of S.booms) { ev('boom', { x: b.x, y: b.y }); for (const o of S.bullets) if (o.kind === 'fw' && hyp(o.x - b.x, (o.y - b.y) * 1.15) < D.boss.fw.reach) light(o, 0.7); if (S.st.id !== 'intro') for (let i = 0; i < D.boss.fw.shards; i++) shoot(b.x, b.y, (i + 0.5) * TAU / D.boss.fw.shards + aim(b.x, b.y), 165); } S.booms = null; }
    // 領頭的不見了（擋掉、撞到沙沙、飛出場外）：後面那顆接手，永遠有得還
    if (S.chains.size) { const lead = new Map(); for (const b of S.bullets) if (b.ch) { const q = lead.get(b.ch); if (!q || b.s > q.s) lead.set(b.ch, b); } for (const [id, c] of S.chains) { const q = lead.get(id); if (q) { if (!q.lead) { q.lead = true; q.r = 21; } } else if (!c.back) S.chains.delete(id); else if (!c.left) S.chains.delete(id); } }
    for (const g of S.rev) { g.t += dt; g.v += 1500 * dt; g.s -= g.v * dt; const [px, py] = along(g.c, Math.max(0, g.s)), ok = g.own && (g.own.hp > 0), [tx, ty] = ok ? center(g.own) : [g.c.x, g.c.y], u = clamp(1 - g.s / 240, 0, 1), x = px + (tx - px) * u * u, y = py + (ty - py) * u * u; g.vx = (x - g.x) / dt; g.vy = (y - g.y) / dt; g.x = x; g.y = y; if (g.s <= 0) { g.dead = true; g.c.left--; if (ok) { const boss = g.own === S.boss; hurtEnemy(g.own, g.dmg, x, y, Math.min(14, g.c.n - g.c.left), !g.c.left); if (S.st.id === 'intro') S.boss.hp = 1e9; if (boss && !g.c.left && S.boss.hp > 0 && S.st.id === 'boss') { S.boss.dizzy = Math.max(S.boss.dizzy, D.boss.spin); ev('spin', { x: S.boss.x, y: S.boss.y }); } } } }
    S.rev = S.rev.filter((g) => !g.dead);
    for (const w of S.walls) w.t += dt; S.walls = S.walls.filter((w) => w.t < D.wall.life);
    // 金色：先往圈中心捲，再追著目標飛
    for (const g of S.golds) {
      g.t += dt; const G = D.shot.gather; if (g.t < 0) continue; if (g.fw && !g.up) { g.up = 1; ev('whistle', { x: g.x, y: g.y, i: g.i }); }
      if (g.t < G) { const u = g.t / G, e = u * u * (3 - 2 * u), a = g.a + e * 2.2, d = g.d * (1 - e * 0.72); g.x = g.cx + Math.cos(a) * d; g.y = g.cy + Math.sin(a) * d; g.vx = Math.cos(a) * 260; g.vy = Math.sin(a) * 260 - 120; continue; }
      if (!g.to || g.to.hp <= 0) { const l = targets(); if (!l.length) { if (S.st.id === 'intro' && S.boss) g.to = S.boss; else { g.vx *= Math.exp(-dt * 2); g.vy *= Math.exp(-dt * 2); g.x += g.vx * dt; g.y += g.vy * dt; g.fade = (g.fade || 0) + dt; if (g.fade > 1.2) g.dead = true; continue; } } else g.to = g.big && S.boss ? S.boss : l[g.i % l.length]; }
      const [tx, ty] = center(g.to), dx = tx - g.x, dy = ty - g.y, d = hyp(dx, dy) || 1, v = D.shot.speed + (g.t - G) * D.shot.accel, k = 1 - Math.exp(-dt * (5 + (g.t - G) * 22)); g.vx += (dx / d * v - g.vx) * k; g.vy += (dy / d * v - g.vy) * k; g.x += g.vx * dt; g.y += g.vy * dt;
      if (d < Math.max(34, v * dt * 1.2, g.to.r * 0.55)) { g.dead = true; hurtEnemy(g.to, g.dmg, g.x, g.y, g.i, g.big); if (g.big && g.to === S.boss && S.boss.hp > 0) { S.boss.dizzy = D.boss.dizzy; S.bullets.length = 0; ev('dizzy', { x: S.boss.x, y: S.boss.y }); } if (g.jam && g.to === S.boss && S.boss.hp > 0) { S.boss.dizzy = Math.max(S.boss.dizzy, D.boss.jamDizzy); ev('rung', { x: g.x, y: g.y }); } if (g.jar) { const P = D.boss.pot; ev('glop', { x: g.x, y: g.y, n: g.jar }); if (S.st.id === 'intro') S.caps++; for (const e of S.enemies) if (e !== g.to && e.hp > 0 && hyp(e.x - g.x, e.y - g.y) < P.splash) hurtEnemy(e, g.dmg * 0.7, e.x, e.y - 34, 3); if (g.to === S.boss && S.st.id === 'boss' && S.boss.hp > 0 && g.jar >= P.dizzyAt) { S.boss.dizzy = Math.max(S.boss.dizzy, P.dizzy); ev('rung', { x: g.x, y: g.y }); } } if (g.fw) ev('bloom', { x: g.x, y: g.y, i: g.i, n: g.last || 0 }); if (g.last >= D.boss.fw.dizzyAt && S.st.id === 'boss' && g.to === S.boss && S.boss.hp > 0) { S.boss.dizzy = Math.max(S.boss.dizzy, D.boss.fw.dizzy); ev('rung', { x: g.x, y: g.y }); } if (g.bub) { ev('splash', { x: g.x, y: g.y, m: g.bub }); if (S.st.id === 'intro' && level !== 'dragon') S.caps++; if (g.to === S.boss && S.boss.hp > 0 && S.st.id === 'boss' && g.bub >= D.boss.bub.dizzyAt) { S.boss.dizzy = D.boss.bub.dizzy; ev('rung', { x: g.x, y: g.y }); } } if (S.st.id === 'intro') S.boss.hp = 1e9; }
      if (g.t > 4) g.dead = true;
    }
    S.golds = S.golds.filter((g) => !g.dead); if (S.echo.length || S.waves.length) waveStep(dt);
    // 落雷預告
    for (const b of S.bolts) { b.t += dt; if (!b.done && b.t >= b.warn) { b.done = true; ev('bolt', { x: b.x, y: b.y, r: b.r }); if (hyp(b.x - h.x, (b.y - h.y) / 0.62) < b.r) hit(2, b.x, b.y); } }
    S.bolts = S.bolts.filter((b) => b.t < b.warn + 0.35);
    // 小怪
    for (const e of S.enemies) {
      if (e.hp <= 0) continue; e.flash = Math.max(0, e.flash - dt); e.kick *= Math.exp(-dt * 9); if (e.in < 1) { e.in = Math.min(1, e.in + dt * 1.8); continue; }
      e.t += dt; if (e.stun > 0) { e.stun -= dt; e.wind = 0; continue; }
      e.x += (e.hx + Math.sin(e.t * 0.7) * 95 - e.x) * dt * 1.4; e.y += (e.hy + Math.sin(e.t * 1.1) * 38 - e.y) * dt * 1.4; inside(e);
      e.fire -= dt * heat() * ease(); e.wind = clamp(1 - e.fire / 0.6, 0, 1); if (e.fire <= 0) { enemyFire(e); e.fire = e.T.fire * (0.9 + rnd() * 0.25); e.wind = 0; }
    }
    S.enemies = S.enemies.filter((e) => e.hp > 0);
    for (const d of S.drops) { d.t += dt; if (hyp(d.x - h.x, d.y - h.y) < 62) { d.dead = true; h.hp = Math.min(h.max, h.hp + D.drop.heal); ev('heal', { x: d.x, y: d.y }); } else if (hyp(d.x - h.x, d.y - h.y) < 150) { d.x += (h.x - d.x) * dt * 5; d.y += (h.y - d.y) * dt * 5; } else if (d.t > D.drop.life) d.dead = true; } S.drops = S.drops.filter((d) => !d.dead);
    if (S.boss) bossStep(dt);
    for (const p of S.pillars) p.t += dt; S.pillars = S.pillars.filter((p) => p.t < (p.broken ? 0.7 : D.boss.ram.pillarLife));
    // 過關
    const st = S.st; if (!st) return;
    if (st.groups && !S.enemies.length && !S.done) { if (S.group < st.groups.length) { S.wait -= dt; if (S.wait <= 0) { spawn(st.groups[S.group++]); S.wait = 0.7; } } else { S.done = true; S.wait = 1.3; S.bullets.length = 0; S.bolts.length = 0; ev('clear'); } }
    if (st.id === 'intro' && !S.done && S.caps >= st.need && !(S.bow > 0) && !S.golds.length && !S.rev.length && !S.waves.length) { S.done = true; S.wait = 2.2; S.bullets.length = 0; S.boss.hy = -420; S.boss.on = false; ev('flee'); }
    if (S.done) { if (st.id === 'intro') { const b = S.boss; b.y += (-500 - b.y) * dt * 1.4; } S.wait -= dt; if (S.wait <= 0) S.go(S.stage + 1); }
  };
  S.go(stage); return S;
}
