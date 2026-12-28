// 拿別人列的答案來測題庫漏了什麼：node coldoor/tests/coverage.mjs 檔案（每行「代號: 答案,答案…」）
import fs from 'node:fs';
import * as C from '../js/core.js';
const rd = (f) => fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8');
const bank = ['bank-1.txt', 'bank-2.txt', 'bank-3.txt'].flatMap((f) => C.parseBank(rd(f)));
let all = 0, hit = 0;
for (const l of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
  const m = l.match(/^([a-z-]+)\s*[:：]\s*(.*)$/); if (!m) continue;
  const d = bank.find((x) => x.id === m[1]); if (!d) { console.log('沒有題目', m[1]); continue; }
  const miss = [];
  for (const a of m[2].split(/[,，、]/)) { if (!a.trim()) continue; all++; const r = C.judge(d, a); if (r.ok) hit++; else miss.push(a.trim() + (r.near ? `（≈${r.near.names[0]}）` : '')); }
  if (miss.length) console.log(d.id, '漏', miss.join(' '));
}
console.log(`認得 ${hit}／${all}（${Math.round(hit / all * 100)}%）`);
