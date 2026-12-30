// 辨識測試：範本是 hanzi-writer 的字，考題是另一套字形（KanjiVG）加上模擬的手抖、歪斜、連筆、筆順亂寫。
// 模擬的不等於真人；真人的準確率看遊戲裡的「不是這個字」次數。
import { readFileSync } from 'node:fs';
import { makeRecognizer } from '../js/recognize.js';
import { decide, waitFor } from '../js/decide.js';
const at = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const rec = makeRecognizer(at('../data/glyphs.json')), kv = at('./kanjivg_strokes.json');
let seed = 11;
const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, G = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R());
function messy(S, k, join) {
  const w = 109, rot = G() * 0.07 * k, sh = G() * 0.12 * k, sx = 1 + G() * 0.12 * k, sy = 1 + G() * 0.12 * k;
  let o = S.map((s) => {
    const dx = G() * w * 0.035 * k, dy = G() * w * 0.035 * k, sc = 1 + G() * 0.1 * k, c = s[s.length >> 1];
    return s.map((p) => { let x = c[0] + (p[0] - c[0]) * sc + dx + G() * 0.6 * k, y = c[1] + (p[1] - c[1]) * sc + dy + G() * 0.6 * k; x = x * sx + y * sh; y *= sy; return [x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)]; });
  });
  const out = [];
  for (const s of o) if (out.length && R() < join) out[out.length - 1] = out.at(-1).concat(s); else out.push(s);
  if (!join && R() < 0.3) out.sort(() => R() - 0.5);
  return out;
}
let fail = 0;
const check = (ok, name) => { console.log((ok ? '✓ ' : '✗ ') + name); if (!ok) fail++; };
const N = +(process.env.N || 300);
for (const [name, k, join, need] of [['一般', 0.6, 0, 0.98], ['有點潦草', 1, 0, 0.95], ['很潦草', 1.6, 0, 0.88], ['一般＋連筆', 0.6, 0.35, 0.95], ['潦草＋連筆', 1, 0.35, 0.9]]) {
  let ok = 0, tot = 0, cast = 0, wrong = 0; const conf = {}, ds = [];
  for (const ch of Object.keys(kv)) for (let i = 0; i < N; i++) {
    const r = rec(messy(kv[ch], k, join)); tot++;
    const d = decide(r);
    if (d.type === 'cast') { cast++; if (d.ch !== ch) wrong++; }
    if (r[0].ch === ch) { ok++; ds.push(r[0].d); } else conf[ch + '→' + r[0].ch] = (conf[ch + '→' + r[0].ch] || 0) + 1;
  }
  ds.sort((a, b) => a - b);
  const top = Object.entries(conf).sort((a, b) => b[1] - a[1]).slice(0, 4).map((x) => x.join(' ')).join('，');
  check(ok / tot >= need, `${name}：認對 ${(100 * ok / tot).toFixed(1)}%，直接放 ${(100 * cast / tot).toFixed(1)}%、放錯 ${(100 * wrong / tot).toFixed(1)}%，距離中位 ${ds[ds.length >> 1].toFixed(2)} 九成 ${ds[Math.floor(ds.length * 0.9)].toFixed(2)}　${top}`);
}
// 常見的個人寫法：筆畫方向反過來、日字框一筆或兩筆帶過
const box = { 框一筆: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], [[0, 0.5], [1, 0.5]]], 逆時針框: [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]], [[0, 0.5], [1, 0.5]]], 橫折帶底: [[[0, 0], [0, 1]], [[0, 0], [0.7, 0], [0.7, 1], [0, 1]], [[0, 0.5], [0.7, 0.5]]] };
for (const [n, S] of Object.entries(box)) { const d = decide(rec(S)); check(d.type === 'cast' && d.ch === '日', `日字「${n}」認得出來 ${rec(S)[0].d.toFixed(2)}`); }
for (const ch of Object.keys(kv)) { const d = decide(rec(kv[ch].map((s, i) => (i % 2 ? s.slice().reverse() : s)))); check(d.type === 'cast' && d.ch === ch, `「${ch}」一半的筆畫方向寫反也認得`); }
// 還沒寫完的字不可以搶先放成別的字
for (const ch of Object.keys(kv)) for (let n = 1; n < kv[ch].length; n++) { const r = rec(kv[ch].slice(0, n)), d = decide(r); if (d.type === 'cast' && d.ch !== ch && waitFor(r, n) < 700) check(false, `「${ch}」寫到第 ${n} 筆就搶先放成「${d.ch}」`); }
// 亂畫不可以放出魔法
let bad = 0; const M = 300, bd = [];
for (let i = 0; i < M; i++) {
  const n = 1 + Math.floor(R() * 6), S = [];
  for (let a = 0; a < n; a++) { let x = R() * 100, y = R() * 100; const s = []; for (let b = 0; b < 12; b++) { s.push([x, y]); x += G() * 14; y += G() * 14; } S.push(s); }
  const r = rec(S); bd.push(r[0].d); if (decide(r).type === 'cast') bad++;
}
bd.sort((a, b) => a - b);
check(bad / M < 0.05, `亂畫 ${M} 次，誤放 ${(100 * bad / M).toFixed(1)}%（距離一成 ${bd[M / 10].toFixed(2)}、中位 ${bd[M / 2].toFixed(2)}）`);
const one = rec([[[0, 0], [1, 1]]]);
check(decide(one).type !== 'cast', '只畫一條線不會放魔法');
check(decide([]).type === 'none', '沒寫字不會出錯');
const t0 = performance.now(); for (let i = 0; i < 200; i++) rec(kv['雷']); const ms = (performance.now() - t0) / 200;
check(ms < 8, `辨識一次 ${ms.toFixed(2)} 毫秒`);
process.exit(fail ? 1 : 0);
