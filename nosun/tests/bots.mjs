// 幾種玩家代打：每 0.25 秒決定一次要丟什麼、丟哪裡，升級時撕哪張。
import { create, rng } from '../js/sim.js';
const hyp = Math.hypot;
const pick = (r, a) => a[Math.floor(r() * a.length)];
const around = (S, r, d, a = r() * 6.283) => { for (let i = 0; i < 24; i++) { const x = S.hero.x + Math.cos(a) * d, y = S.hero.y + Math.sin(a) * d; if (x > 20 && y > 20 && x < S.A.w - 20 && y < S.A.h - 20) return [x, y]; a += 0.7; } return null; };
const rnd = (S, r) => [r() * S.A.w, r() * S.A.h];
const can = (S, k) => S.L.deck.includes(k) && S.ink >= S.cost(k);
const eye = (S, r) => { if (S.rage >= S.rageNeed) { const p = around(S, r, 190); if (p) S.drop('eye', ...p); } };
export const BOTS = {
  發呆: { every: 9, act() {}, tear: (S, r) => pick(r, S.draft.cards) },
  只丟水滴仔: { every: 0.25, act(S, r) { if (can(S, 'slime')) S.drop('slime', ...rnd(S, r)); }, tear: (S, r) => pick(r, S.draft.cards) },
  急躁亂丟: { every: 0.25, act(S, r) { const k = pick(r, S.L.deck); eye(S, r); if (can(S, k)) S.drop(k, ...rnd(S, r)); }, tear: (S, r) => pick(r, S.draft.cards) },
  手機休閒: { every: 2.2, act(S, r) { eye(S, r); const o = S.L.deck.filter((k) => can(S, k)); if (o.length) { const p = around(S, r, 170 + r() * 160); if (p) S.drop(pick(r, o), ...p); } }, tear: (S, r) => pick(r, S.draft.cards) },
  會看時機: { every: 0.5, act(S, r) {
    const h = S.hero, n = (k) => S.mobs.filter((m) => m.k === k).length + S.falls.filter((m) => m.k === k).length, low = h.hp < h.max * S.L.healAt, q = S.heals.find((e) => e.on || e.t < 1.5);
    const gem = S.gems.reduce((a, g) => a + g.v, 0);
    if ((gem >= 5 || q) && !n('thief') && can(S, 'thief')) { const g = q || S.gems[0]; let p = [g.x + 20, g.y]; if (S.why('thief', ...p)) p = around(S, r, 150, Math.atan2(g.y - h.y, g.x - h.x)); if (p) S.drop('thief', ...p); return; }
    if (S.rage >= S.rageNeed) { eye(S, r); return; }
    if (S.combo) { const k = S.combo.shift(); if (!S.combo.length) S.combo = null; const p = around(S, r, k === 'swirl' ? 150 : k === 'hail' ? 230 : 160); if (p && can(S, k)) S.drop(k, ...p); return; }
    if (S.ink < (low ? 7 : 9.2)) return;
    if (S.L.deck.includes('heat') && r() < 0.35) S.combo = ['heat', 'swirl']; else if (S.L.deck.includes('swirl')) S.combo = r() < 0.5 ? ['swirl', 'hail', 'hail'] : ['cloud', 'swirl', 'hail']; else S.combo = r() < 0.5 ? ['hail', 'hail', 'hail'] : ['cloud', 'hail', 'slime'];
  }, tear: (S) => { const v = { power: 3, armor: 3, rate: 3, count: 2, ring: 2.2, thunder: 2.4, dash: 1.5, speed: 1.5, regen: 1.6, magnet: 1 }; return [...S.draft.cards].sort((a, b) => v[b] + (S.draft.rank[0] === b ? 1 : 0) - v[a] - (S.draft.rank[0] === a ? 1 : 0))[0]; } },
};
export function run(D, lv, name, seed, shape = 'tall') {
  const S = create(D, lv, shape, seed), B = BOTS[name], r = rng(seed * 31 + 7); let w = 0, n = 0;
  while (!S.over && n++ < 60 * 400) { if (S.draft) S.tear(B.tear(S, r)); w -= 1 / 60; if (w <= 0) { w = B.every; B.act(S, r); } S.step(1 / 60); S.ev.length = 0; }
  return S;
}
