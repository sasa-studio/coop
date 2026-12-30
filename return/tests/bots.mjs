// 幾種玩家代打：反應時間、畫圈大小、閃不閃、貪不貪心都不一樣。
import { readFileSync } from 'fs'; import { makeGame } from '../js/sim.js';
export const D = JSON.parse(readFileSync(new URL('../data/game.json', import.meta.url)));
export const TYPES = { 新手: { react: 0.95, need: 3, size: 150, miss: 0.3, dodge: 0.35, wall: 0.2, move: 0.4 }, 只會畫圈: { react: 0.6, need: 3, size: 170, miss: 0.12, dodge: 0, wall: 0, move: 0 }, 急躁: { react: 0.35, need: 1, size: 130, miss: 0.25, dodge: 0.6, wall: 0.1, move: 1 }, 手機休閒: { react: 0.65, need: 4, size: 170, miss: 0.15, dodge: 0.55, wall: 0.4, move: 0 }, 一般: { react: 0.42, need: 5, size: 190, miss: 0.1, dodge: 0.75, wall: 0.6, move: 0.8 }, 硬核: { react: 0.22, need: 9, size: 230, miss: 0.03, dodge: 0.95, wall: 0.95, move: 1 } };
export function play(type, { arena = 'wide', level = 'whale', seed = 1, limit = 900 } = {}) {
  const T = TYPES[type]; let r = seed * 7919 + 13; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); let capAt = 0, g = makeGame(D, { arena, level, seed }), deaths = 0, real = 0, next = 0.5, dodgeAt = 0, dead = {}, marks = {}, hits = 0; const dt = 1 / 60;
  while (g.over !== 'win' && real < limit) {
    if (g.over === 'lose') { deaths++; hits += g.hits || 0; dead[g.st.name || g.st.id] = (dead[g.st.name || g.st.id] || 0) + 1; g = makeGame(D, { arena, level, seed: seed + deaths * 31, ups: g.ups, stage: g.stage, assist: deaths }); real += 3; if (deaths > 25) break; continue; }
    if (g.pick) { real += 4; g.choose(g.pick[Math.floor(rnd() * g.pick.length)].id); continue; }
    const h = g.hero, inp = { mx: 0, my: 0 }; if (!(g.stage in marks)) marks[g.stage] = Math.round(real);
    const danger = g.bullets.filter((b) => { if (b.hide) return false; const d = Math.hypot(b.x - h.x, b.y - h.y + 26); return d < 115 + b.r && b.vx * (h.x - b.x) + b.vy * (h.y - 26 - b.y) > 0; }), z = g.bolts.find((b) => !b.done && b.t > T.react && Math.hypot(b.x - h.x, (b.y - h.y) / 0.62) < b.r + 20);
    if (T.move && (danger.length || z)) { const o = z || danger[0], s = o.vx ? [-o.vy, o.vx] : [h.x - o.x + 1, h.y - o.y]; const k = Math.hypot(...s) || 1, side = Math.sin(g.t * 0.6) > 0 ? 1 : -1; inp.mx = s[0] / k * T.move * (z ? 1 : side); inp.my = s[1] / k * T.move * (z ? 1 : side); }
    if ((danger.length || z) && real > dodgeAt) { dodgeAt = real + 0.35; if (rnd() < T.dodge) { const o = z || danger[0]; const cx = g.A.w / 2 - h.x, cy = g.A.h * 0.6 - h.y; let dx = o.vx ? -o.vy : h.x - o.x, dy = o.vx ? o.vx : h.y - o.y; if (dx * cx + dy * cy < 0 && o.vx) { dx = -dx; dy = -dy; } g.dash(dx, dy); } }
    // 海象王：路線亮起來，就去圈路上的冰球；來不及就閃
    if (g.lane && !g.lane.run && g.lane.t > T.react && real > next && !g.pillars.some((p) => !p.broken && g.onLane(p.x, p.y))) { const l = g.bullets.filter((b) => b.kind === 'ice' && g.onLane(b.x, b.y + 20)); if (l.length) { const b = l[0], R = 95, off = rnd() < T.miss ? R * 1.1 : R * 0.2, ax = b.x + (rnd() - 0.5) * 2 * off, ay = b.y + (rnd() - 0.5) * 2 * off; for (let i = 0; i < 10; i++) g.step(dt); real += 0.55; g.capture(Array.from({ length: 24 }, (_, i) => [ax + Math.cos(i / 24 * 6.283) * R, ay + Math.sin(i / 24 * 6.283) * R])); next = real + T.react * 0.7; } }
    if (g.lane && (g.lane.run || g.lane.t > g.lane.warn - 0.25) && !g.pillars.some((p) => !p.broken && g.onLane(p.x, p.y)) && real > dodgeAt) { dodgeAt = real + 0.7; if (rnd() < T.dodge) { const s = (h.x - g.A.w / 2) * -Math.sin(g.lane.a) + (h.y - g.A.h * 0.6) * Math.cos(g.lane.a) > 0 ? 1 : -1; g.dash(Math.sin(g.lane.a) * s, -Math.cos(g.lane.a) * s); } }
    if (real > next && h.dash <= 0) {
      const reds = g.bullets.filter((b) => !b.hide && b.kind !== 'purple' && b.kind !== 'ice' && b.age > T.react * 0.6); let best = null;
      for (const b of reds) { const n = reds.filter((q) => Math.hypot(q.x - b.x, q.y - b.y) < T.size).length + (b.kind === 'big' ? 20 : 0) + (b.lead ? 14 : 0); if (!best || n > best.n) best = { b, n }; }
      const purp = g.bullets.filter((b) => b.kind === 'purple' && Math.hypot(b.x - h.x, b.y - h.y) < 330);
      if (purp.length >= 2 && rnd() < T.wall && g.wallCd <= 0) { const p = purp[0], a = Math.atan2(p.y - h.y, p.x - h.x), x = h.x + Math.cos(a) * 95, y = h.y - 20 + Math.sin(a) * 95; g.wall([[x - Math.sin(a) * 190, y + Math.cos(a) * 190], [x, y], [x + Math.sin(a) * 190, y - Math.cos(a) * 190]]); real += 0.35; for (let i = 0; i < 6; i++) g.step(dt); next = real + T.react; }
      else if (best && (best.n >= Math.min(T.need, 1 + reds.length * 0.6) || real > capAt + 7)) { const tri = g.charge >= 1 && rnd() < T.wall, R = T.size * (best.b.kind === 'big' ? 1 : 0.95), off = rnd() < T.miss ? R * 0.9 : R * 0.12, ax = best.b.x + (rnd() - 0.5) * 2 * off, ay = best.b.y + (rnd() - 0.5) * 2 * off, draw = 0.4 + R * 0.0016; for (let i = 0; i < draw * 60 * 0.3; i++) g.step(dt); real += draw; capAt = real; if (!g.over) g.capture(Array.from({ length: 24 }, (_, i) => [ax + Math.cos(i / 24 * 6.283) * R, ay + Math.sin(i / 24 * 6.283) * R]), tri); next = real + T.react; } }
    g.step(dt, inp); g.ev.length = 0; real += dt;
  }
  return { win: g.over === 'win', deaths, dead, min: +(real / 60).toFixed(1), marks, best: g.best, hits: hits + (g.hits || 0), stage: g.stage };
}
