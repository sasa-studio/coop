// 資料檢查：node friends/tests/check.mjs（加成員、改資料後都要跑）
import { readFileSync, existsSync } from 'node:fs';
import { zodiacOf } from '../zodiac.js';
const root = new URL('../', import.meta.url);
const { members, bonds, games, goods } = JSON.parse(readFileSync(new URL('members.json', root), 'utf8'));
const bad = [];
const ok = (c, msg) => { if (!c) bad.push(msg); };
const ids = members.map((m) => m.id);
ok(new Set(ids).size === ids.length, '有重複的 id');
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
for (const m of members) {
  const t = (c, msg) => ok(c, `${m.name || m.id}：${msg}`);
  for (const k of ['id', 'name', 'species', 'color', 'sand', 'intro']) t(m[k], `缺 ${k}`);
  t(!/待補/.test(JSON.stringify(m)), '還有「待補」的內容');
  t(m.traits?.length >= 2 && m.lines?.length >= 2, '個性和口頭禪至少各兩個');
  t(m.scale > .4 && m.scale < 1.6, 'scale 要在 0.4～1.6');
  for (const f of ['normal', 'laugh', 'sad', 'surprised', 'mini']) t(existsSync(new URL(`art/${m.id}/${f}.webp`, root)), `缺圖 ${f}.webp`);
  for (const k of ['color', 'sand']) t(contrast(m[k], m.dark ? '#ffffff' : '#2c1f19') >= 4.5, `${k} ${m[k]} 上面的字不夠清楚（${contrast(m[k], m.dark ? '#ffffff' : '#2c1f19').toFixed(1)}，要 4.5）`);
  if (m.model) t(existsSync(new URL(m.model, root)), `找不到模型 ${m.model}`);
  if (m.birthday) { t(zodiacOf(m.birthday), '生日要寫成 MM-DD'); if (m.zodiac) t(zodiacOf(m.birthday) === m.zodiac, `生日 ${m.birthday} 是${zodiacOf(m.birthday)}，不是${m.zodiac}`); }
  for (const g of m.games) t(games[g.id], `沒有這個遊戲 ${g.id}`);
  for (const g of m.goods || []) t(goods[g], `沒有這個商品 ${g}`);
  t(bonds.some((b) => b.who.includes(m.id)), '一個朋友都沒有');
}
for (const b of bonds) ok(b.who.length === 2 && b.who.every((x) => ids.includes(x)), `交情的 id 不對：${b.who}`);
for (const [k, g] of Object.entries(games)) { ok(existsSync(new URL(g.img, root)), `遊戲 ${k} 沒有圖 ${g.img}`); ok(existsSync(new URL(g.url + 'index.html', root)), `遊戲 ${k} 的網址不存在`); }
for (const [k, g] of Object.entries(goods)) {
  ok(g.name && g.text && existsSync(new URL(g.img, root)), `商品 ${k} 缺字或缺圖 ${g.img}`);
  ok(/^https:\/\//.test(g.url) || existsSync(new URL(g.url.split('#')[0] + 'index.html', root)), `商品 ${k} 的網址不存在`);
  ok(members.some((m) => m.goods?.includes(k)), `商品 ${k} 沒有人用`);
}
for (const [d, z] of [['01-19', '摩羯座'], ['01-20', '水瓶座'], ['12-31', '摩羯座'], ['03-21', '牡羊座'], ['', '']]) ok(zodiacOf(d) === z, `星座換算 ${d} 錯了`);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`${members.length} 位都沒問題`);
