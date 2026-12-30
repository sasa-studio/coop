// 規則＋六種玩家代打：node return/tests/sim_test.mjs [場數]
import assert from 'assert'; import { readFileSync } from 'fs'; import { makeGame, readStroke } from '../js/sim.js'; import { makeShapes } from '../js/shapes.js'; import { D, TYPES, play } from './bots.mjs';
const shapes = makeShapes(JSON.parse(readFileSync(new URL('../data/shapes.json', import.meta.url)))), H = JSON.parse(readFileSync(new URL('./heldout.json', import.meta.url)));
const big = (s) => { const X = s.map((p) => p[0]), Y = s.map((p) => p[1]), k = 260 / Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)); return s.map((p) => [p[0] * k, p[1] * k]); };
const read = (n) => H[n].map((s) => readStroke(big(s), D.draw, shapes)), rate = (l, f) => l.filter(f).length / l.length;
const ring = rate(read('ring'), (r) => r.kind === 'loop'), line = rate(read('line'), (r) => r.kind === 'line'), tri = rate(read('triangle'), (r) => r.kind === 'loop' && r.tri), oops = rate(read('ring'), (r) => r.tri);
console.log(`真人手繪：圓圈收得到 ${ring * 100}%、直線變牆 ${line * 100}%、三角形落雷 ${tri * 100}%、圓圈被當三角形 ${oops * 100}%`);
assert(ring >= 0.99 && line >= 0.98 && tri >= 0.9 && oops <= 0.03);
const box = (x, y, r) => Array.from({ length: 20 }, (_, i) => [x + Math.cos(i / 20 * 6.283) * r, y + Math.sin(i / 20 * 6.283) * r]);
{ const g = makeGame(D); g.bullets.push({ id: 1, x: 700, y: 500, vx: 0, vy: 0, r: 13, kind: 'red', age: 1 }, { id: 2, x: 720, y: 500, vx: 0, vy: 0, r: 13, kind: 'purple', age: 1 }, { id: 3, x: 1000, y: 500, vx: 0, vy: 0, r: 13, kind: 'red', age: 1 }); assert.equal(g.capture(box(700, 500, 100)), 1); assert.deepEqual(g.bullets.map((b) => b.id), [2, 3]); assert.equal(g.golds.length, 1); }
{ const g = makeGame(D); g.bullets.push({ id: 1, x: 700, y: 500, vx: 0, vy: 0, r: 74, kind: 'big', age: 1 }); assert.equal(g.capture(box(700, 500, 40)), 0, '圈太小包不住大水球'); assert.equal(g.capture(box(700, 500, 100)), 1); }
{ const g = makeGame(D); g.wall([[600, 400], [600, 600]]); g.bullets.push({ id: 1, x: 640, y: 500, vx: -300, vy: 0, r: 13, kind: 'purple', age: 1 }); for (let i = 0; i < 20; i++) g.step(1 / 60); assert.equal(g.bullets.length, 0, '牆擋得住'); }
{ const g = makeGame(D); const hp = g.hero.hp; g.hero.inv = 0; g.dash(1, 0); g.bullets.push({ id: 1, x: g.hero.x + 5, y: g.hero.y - 26, vx: 0, vy: 0, r: 13, kind: 'red', age: 1 }); g.step(1 / 60); assert.equal(g.hero.hp, hp, '翻滾中不會受傷'); }
for (const id of Object.keys(D.arenas)) for (const p of [D.arenas[id].hero, ...D.arenas[id].spawn]) assert(p[0] > 0 && p[1] > 0);
const N = +process.argv[2] || 6; let bad = 0;
for (const arena of ['wide', 'tall']) for (const t of Object.keys(TYPES)) { const l = Array.from({ length: N }, (_, i) => play(t, { arena, seed: i + 1 })), av = (f) => (l.reduce((a, x) => a + f(x), 0) / N).toFixed(1), dead = {}; l.forEach((x) => Object.entries(x.dead).forEach(([k, v]) => (dead[k] = (dead[k] || 0) + v))); const win = l.filter((x) => x.win).length; if (win < N) bad++; console.log(arena, t.padEnd(5, '　'), `破關 ${win}/${N}`, `${av((x) => x.min)} 分`, `輸 ${av((x) => x.deaths)} 次`, `被打 ${av((x) => x.hits)}`, `一圈最多 ${av((x) => x.best)}`, JSON.stringify(dead)); }
assert.equal(bad, 0, '每種玩家最後都要能破關'); console.log('全部通過');
