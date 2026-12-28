// 用法：node print/tests/run.mjs 圖檔 輸出資料夾 '{"id":"card","mode":"vector"}'（本機試做用；需要 python3＋Pillow 讀圖）
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
import * as E from '../engine.js';
const dir = path.dirname(new URL(import.meta.url).pathname) + '/../';
export async function boot() { await E.initEngine({ rgb2cmyk: fs.readFileSync(dir + 'rgb2cmyk33.bin'), cmyk2rgb: fs.readFileSync(dir + 'cmyk2rgb17.bin') }); return E; }
export function readImage(f) {
  const b = execFileSync('python3', ['-c', "import sys\nfrom PIL import Image\ni=Image.open(sys.argv[1]).convert('RGBA')\nsys.stdout.buffer.write(i.width.to_bytes(4,'little')+i.height.to_bytes(4,'little')+i.tobytes())", f], { maxBuffer: 1e9 });
  return { w: b.readUInt32LE(0), h: b.readUInt32LE(4), data: new Uint8ClampedArray(b.subarray(8)) };
}
if (process.argv[2]) {
  await boot(); const o = { id: 'card', ...JSON.parse(process.argv[4] || '{}') }, img = readImage(process.argv[2]), out = process.argv[3];
  const size = { ...E.SIZES.find((s) => s.id === o.id) }; if (o.rot) [size.w, size.h] = [size.h, size.w];
  let t = Date.now(); const { shifts, ...rep } = E.inspect(img, size, o.fit || 'cover'); console.log(rep, shifts, Date.now() - t + 'ms');
  t = Date.now(); const r = await E.make(img, { size, ...o }); fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(out + '/out.pdf', r.pdf); if (r.svg) fs.writeFileSync(out + '/out.svg', r.svg); if (r.clearSvg) fs.writeFileSync(out + '/clear.svg', r.clearSvg);
  console.log(Date.now() - t + 'ms', 'pdf', r.pdf.length, 'dpi', r.dpi.toFixed(0), r.shapes ? `形狀 ${r.shapes.length}、顏色 ${r.palette.length}：${r.palette.map((c, i) => E.hex(c) + '=' + r.inks[i]).join(' | ')}` : '');
}
