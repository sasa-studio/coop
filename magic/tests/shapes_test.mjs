// 形狀辨識測試：用真人手繪資料（訓練時沒看過）。同時跟「機械式比對」比較。
import { readFileSync } from 'node:fs';
import { makeShapes, align, IDEAL } from '../js/shapes.js';
import { makeGrammar } from '../js/grammar.js';
const j = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const S = makeShapes(j('../data/shapes.json')), H = j('./heldout.json'), D = j('../data/game.json');
let bad = 0; const ck = (ok, t) => { console.log((ok ? '✓ ' : '✗ ') + t); if (!ok) bad++; };
let a = 0, m = 0, n = 0, t0 = performance.now(); const mechBest = (s) => Object.keys(IDEAL).filter((k) => k !== 'tridown').map((k) => [align(s, k).d, k]).sort((x, y) => x[0] - y[0])[0][1];
for (const [c, L] of Object.entries(H)) { if (c === 'none') continue; let ai = 0, me = 0; for (const s of L) { const p = S(s); if (Object.entries(p).sort((x, y) => y[1] - x[1])[0][0] === c) ai++; if (mechBest(s) === c) me++; } a += ai; m += me; n += L.length; console.log(`  ${c.padEnd(9)} 小型 AI ${(100 * ai / L.length).toFixed(0)}%　機械式 ${(100 * me / L.length).toFixed(0)}%`); }
console.log(`  合計 小型 AI ${(100 * a / n).toFixed(1)}%　機械式 ${(100 * m / n).toFixed(1)}%（${n} 筆真人手繪，愛心是模擬的）`);
ck(a / n > 0.94, 'AI 在沒看過的手繪上對 94% 以上'); ck(a > m, 'AI 比機械式準');
t0 = performance.now(); for (let i = 0; i < 300; i++) S(H.star[i % 100]); ck((performance.now() - t0) / 300 < 3, `每一筆 ${((performance.now() - t0) / 300).toFixed(2)} 毫秒`);
// 語法：沒有一張陣圖是另一張的開頭
ck(!D.sigils.some((x) => D.sigils.some((y) => x !== y && !(x.id === 'ward' && y.seq[2] === 'tridown') && x.seq.length <= y.seq.length && x.seq.every((s, i) => s === y.seq[i]))), '陣圖之間不會互相搶（畫完馬上放，只有守護結界可以接著畫成六芒星）');
// 整張陣圖一次畫成功的機率（全部都學會，最難的情況）
const G = makeGrammar(D.sigils, S); G.know(D.sigils.map((s) => s.id)); let r = 12345; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; const pick = (c) => (c === 'tridown' ? pick('triangle').map(([x, y]) => [x, -y]) : H[c][Math.floor(rnd() * H[c].length)]);
let tot = 0, okk = 0, wrong = 0;
for (const g of D.sigils) { let ok = 0, wr = 0; for (let i = 0; i < 300; i++) { let seq = [], res; for (const sh of g.seq) { res = G.read(seq, pick(sh), 200); if (res.type !== 'step') break; seq = res.seq; } const out = res.type === 'cast' ? res.sigil : res.hold; if (out === g) ok++; else if (out) wr++; } tot += 300; okk += ok; wrong += wr; console.log(`  ${g.name.padEnd(5, '　')} 一次成功 ${(ok / 3).toFixed(0)}%　放錯 ${(wr / 3).toFixed(0)}%`); }
ck(okk / tot > 0.9, `整張陣圖一次成功 ${(100 * okk / tot).toFixed(1)}%，放錯 ${(100 * wrong / tot).toFixed(1)}%`);
process.exit(bad ? 1 : 0);
