// 把題庫原稿做成上鎖的題目包：node coldoor/tests/build_box.mjs 原稿資料夾 鑰匙檔.json
// 原稿和鑰匙放在私人 repo sasa-studio 的 coldoor-packs/（這裡是公開 repo，不能放）。鑰匙檔已有的代號沿用舊鑰匙，賣出去的連結才不會失效。
// 另外做買家頁的 box/my/box.json（8 個連結＋QR code，鎖在鑰匙檔的 my）。QR code 用 npm 的 qrcode-generator：在別的資料夾裝好，再用 NODE_PATH 指過去。
import fs from 'node:fs'; import { createRequire } from 'node:module'; import path from 'node:path'; import * as C from '../js/core.js';
const [src, keyFile] = process.argv.slice(2), out = new URL('../packs/', import.meta.url);
const conf = JSON.parse(fs.readFileSync(path.join(src, 'box.json'), 'utf8'));
const raw = new Map(); // 代號 → 原文段落
for (const dir of ['party', 'daily', 'daily2']) for (const f of fs.existsSync(path.join(src, dir)) ? fs.readdirSync(path.join(src, dir)) : []) for (const part of fs.readFileSync(path.join(src, dir, f), 'utf8').split(/^(?=# )/m)) { const id = part.match(/^# (\S+)/); if (id) raw.set(id[1], part.trim()); }
const keys = fs.existsSync(keyFile) ? JSON.parse(fs.readFileSync(keyFile, 'utf8')) : {};
for (const p of conf.packs) {
  if (p.doors.length !== C.DOORS) throw new Error(p.id + ' 不是五題');
  const bank = p.doors.map((id) => { let t = raw.get(id); if (!t) throw new Error('沒有題目 ' + id); if (p.head?.[id]) t = t.replace(/^.*$/m, `# ${id} | ${p.head[id]}`); return t; }).join('\n\n');
  const seen = new Map(); // 同題重複或缺級就停
  for (const d of C.parseBank(bank)) { seen.clear(); for (const it of d.items) for (const n of it.names) { const k = C.norm(n); if (seen.has(k) && seen.get(k) !== it) throw new Error(`${d.id} 重複 ${n}`); seen.set(k, it); } for (const t of [1, 2, 3, 4, 5]) if (!d.items.some((x) => x.t === t)) throw new Error(`${d.id} 缺第 ${t} 級`); if ([...d.q].length > 22) throw new Error(d.id + ' 題目太長'); }
  keys[p.id] ||= C.newKey();
  fs.writeFileSync(new URL(p.id + '.json', out), JSON.stringify({ title: p.title, lock: await C.lockPack({ title: p.title, note: p.note, doors: p.doors, bank }, keys[p.id]) }) + '\n');
}
const qr = createRequire(import.meta.url)('qrcode-generator'), list = conf.packs.map((p) => {
  const url = `https://sasa-games.web.app/coldoor/?pack=${p.id}&k=${keys[p.id]}`, q = qr(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return { title: p.title, use: p.use, url, n, d };
});
keys.my ||= C.newKey();
fs.writeFileSync(new URL('../box/my/box.json', import.meta.url), JSON.stringify({ lock: await C.lockPack(list, keys.my) }) + '\n');
fs.writeFileSync(keyFile, JSON.stringify(keys, null, 1) + '\n');
console.log(`做好 ${conf.packs.length} 包。給買家的連結：https://sasa-games.web.app/coldoor/box/my/#鑰匙檔的my`);
