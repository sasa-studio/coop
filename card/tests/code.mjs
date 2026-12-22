// 產生賀卡碼 CARD-XXXX-YY（轉帳收款後寄給客人用，測試也用這支）。
// 產碼程式不放在客人載得到的 lib.js；tests/ 資料夾不會上線到網站（firebase.json 排除）。
// 用法：node card/tests/code.mjs [幾組]
import { pathToFileURL } from 'node:url';
import { A32, checksum } from '../lib.js';

export function makeCode(rand = Math.random) {
  let body = ''; for (let i = 0; i < 4; i++) body += A32[Math.floor(rand() * 32)];
  return `CARD-${body}-${checksum(body)}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Math.max(1, Math.min(50, parseInt(process.argv[2], 10) || 1));
  for (let i = 0; i < n; i++) console.log(makeCode());
}
