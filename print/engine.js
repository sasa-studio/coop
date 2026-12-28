// 「印得出來」核心：把一張圖變成印刷廠能收的檔案。不碰 DOM，worker 與 node 測試共用。
// 流程：排版到「成品＋出血」→（圖形模式）抽主色、壓平雜色、描成向量／（照片模式）保留點陣 → 轉 CMYK → 寫 PDF。
// 圖片只在使用者的瀏覽器裡處理，不會上傳。
import { unmix, traceMix } from './trace.js?v=1';

// 尺寸依台灣線上印刷常見規格（成品 mm、每邊出血 mm）；各廠不同，頁面有提醒以印刷廠為準
export const SIZES = [
  { id: 'card', name: '名片', w: 90, h: 54, bleed: 1 },
  { id: 'a4', name: 'A4 傳單', w: 210, h: 297, bleed: 1 },
  { id: 'a5', name: 'A5 傳單', w: 148, h: 210, bleed: 1 },
  { id: 'a6', name: 'A6 小卡', w: 105, h: 148, bleed: 1 },
  { id: 'a3', name: 'A3 海報', w: 297, h: 420, bleed: 1 },
  { id: 'sticker', name: '方形貼紙', w: 50, h: 50, bleed: 1.5 },
  { id: 'custom', name: '自訂尺寸', w: 100, h: 100, bleed: 2 },
];
export const SAFE = 3;        // 重要內容離裁切線至少 3mm
export const INK_MAX = 250;   // 總墨量上限（％），色彩表已經先壓在 248 以內
const MM = 72 / 25.4;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- 色彩 ----------
let L2C, C2R, PROOF;
const N = 33, M = 17;
export async function initEngine({ rgb2cmyk, cmyk2rgb }) {
  L2C = new Uint8Array(rgb2cmyk); C2R = new Uint8Array(cmyk2rgb);
  if (L2C.length !== N ** 3 * 4 || C2R.length !== M ** 4 * 3) throw new Error('色彩表大小不對');
  PROOF = new Float32Array(N ** 3 * 3);
  for (let i = 0; i < N ** 3; i++) PROOF.set(cmykToRgb([L2C[i * 4] / 2.55, L2C[i * 4 + 1] / 2.55, L2C[i * 4 + 2] / 2.55, L2C[i * 4 + 3] / 2.55]), i * 3);
}
function tri(table, ch, r, g, b, out) { // 三線性內插
  const s = (N - 1) / 255, R = r * s, G = g * s, B = b * s;
  const r0 = Math.min(N - 2, R | 0), g0 = Math.min(N - 2, G | 0), b0 = Math.min(N - 2, B | 0);
  const fr = R - r0, fg = G - g0, fb = B - b0, i = ((r0 * N + g0) * N + b0) * ch;
  const dR = N * N * ch, dG = N * ch, dB = ch;
  for (let c = 0; c < ch; c++) {
    const a = i + c;
    const x0 = table[a] * (1 - fb) + table[a + dB] * fb, x1 = table[a + dG] * (1 - fb) + table[a + dG + dB] * fb;
    const y0 = table[a + dR] * (1 - fb) + table[a + dR + dB] * fb, y1 = table[a + dR + dG] * (1 - fb) + table[a + dR + dG + dB] * fb;
    out[c] = (x0 * (1 - fg) + x1 * fg) * (1 - fr) + (y0 * (1 - fg) + y1 * fg) * fr;
  }
  return out;
}
export function rgbToCmyk(r, g, b) { return tri(L2C, 4, r, g, b, [0, 0, 0, 0]).map((v) => v / 2.55); } // 回傳 0–100
export function cmykToRgb(c) {
  const out = [0, 0, 0], p = c.map((v) => clamp(v, 0, 100) / 100 * (M - 1)), q = p.map((v) => Math.min(M - 2, v | 0));
  for (let k = 0; k < 16; k++) {
    let w = 1, i = 0;
    for (let d = 0; d < 4; d++) { const bit = (k >> d) & 1, f = p[d] - q[d]; w *= bit ? f : 1 - f; i = i * M + q[d] + bit; }
    if (w) for (let ch = 0; ch < 3; ch++) out[ch] += w * C2R[i * 3 + ch];
  }
  return out;
}
const lin = new Float32Array(256).map((_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const fl = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
export function lab(r, g, b) {
  const R = lin[clamp(Math.round(r), 0, 255)], G = lin[clamp(Math.round(g), 0, 255)], B = lin[clamp(Math.round(b), 0, 255)];
  const x = fl((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), y = fl(0.2126 * R + 0.7152 * G + 0.0722 * B), z = fl((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const hex = (c) => '#' + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
const unhex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// 單一顏色轉印刷色：幾乎全黑的字與線改成單色黑 K100，四色套印偏一點也不會糊
export function inkOf(rgb) {
  const l = lab(...rgb);
  if (l[0] < 20 && Math.hypot(l[1], l[2]) < 9) return [0, 0, 0, 100];
  if (Math.min(...rgb) >= 250) return [0, 0, 0, 0];
  return rgbToCmyk(...rgb).map((v) => Math.round(v));
}

// ---------- 圖片基本功 ----------
// 透明底先鋪白，避免透明區變黑
export function onWhite(img) {
  const d = new Uint8ClampedArray(img.data);
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a < 255) { for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] * a + 255 * (255 - a)) / 255; d[i + 3] = 255; } }
  return { data: d, w: img.w, h: img.h };
}
// 四邊的顏色：中位數＋有多少比例跟它一樣（>0.97 當作純色底）
export function edgeColor(img) {
  const { data: d, w, h } = img, px = [];
  const st = Math.max(1, Math.round((w + h) / 1500));
  const push = (x, y) => { const i = (y * w + x) * 4; px.push([d[i], d[i + 1], d[i + 2]]); };
  for (let x = 0; x < w; x += st) { push(x, 1 % h); push(x, Math.max(0, h - 2)); }
  for (let y = 0; y < h; y += st) { push(1 % w, y); push(Math.max(0, w - 2), y); }
  const med = [0, 1, 2].map((c) => px.map((p) => p[c]).sort((a, b) => a - b)[px.length >> 1]), L = lab(...med);
  return { rgb: med, same: px.filter((p) => dE(lab(...p), L) < 7).length / px.length };
}
// 可分離重新取樣（Catmull-Rom；縮小時自動加寬）。map(o)＝輸出第 o 格中心對到來源哪個座標；超出邊界就鏡射
function axis(outN, srcN, start, step) {
  const sup = 2 * Math.max(1, step), k = Math.max(1, step), idx = [], wt = [];
  const refl = (i) => { const p = 2 * srcN; i = ((i % p) + p) % p; return i < srcN ? i : p - 1 - i; };
  for (let o = 0; o < outN; o++) {
    const c = start + (o + 0.5) * step - 0.5, a = Math.ceil(c - sup), b = Math.floor(c + sup), I = [], W = [];
    let s = 0;
    for (let i = a; i <= b; i++) {
      const t = Math.abs(i - c) / k, w = t < 1 ? 1.5 * t ** 3 - 2.5 * t * t + 1 : t < 2 ? -0.5 * t ** 3 + 2.5 * t * t - 4 * t + 2 : 0;
      if (w) { I.push(refl(i)); W.push(w); s += w; }
    }
    idx.push(I); wt.push(W.map((w) => w / s));
  }
  return { idx, wt };
}
export function resample(img, ow, oh, sx, sy, stepX, stepY) {
  const { data: s, w } = img, X = axis(ow, img.w, sx, stepX), Y = axis(oh, img.h, sy, stepY);
  const rows = new Map(), out = new Uint8ClampedArray(ow * oh * 4);
  const row = (y) => {
    let r = rows.get(y); if (r) return r;
    r = new Float32Array(ow * 3);
    for (let o = 0; o < ow; o++) { const I = X.idx[o], W = X.wt[o]; let a = 0, b = 0, c = 0; for (let k = 0; k < I.length; k++) { const i = (y * w + I[k]) * 4, q = W[k]; a += s[i] * q; b += s[i + 1] * q; c += s[i + 2] * q; } r[o * 3] = a; r[o * 3 + 1] = b; r[o * 3 + 2] = c; }
    rows.set(y, r); if (rows.size > 64 + 6 * Math.ceil(stepY)) rows.delete(rows.keys().next().value);
    return r;
  };
  const acc = new Float32Array(ow * 3);
  for (let o = 0; o < oh; o++) {
    acc.fill(0); const I = Y.idx[o], W = Y.wt[o];
    for (let k = 0; k < I.length; k++) { const r = row(I[k]), q = W[k]; for (let i = 0; i < acc.length; i++) acc[i] += r[i] * q; }
    for (let x = 0, i = o * ow * 4, j = 0; x < ow; x++, i += 4, j += 3) { out[i] = acc[j]; out[i + 1] = acc[j + 1]; out[i + 2] = acc[j + 2]; out[i + 3] = 255; }
  }
  return { data: out, w: ow, h: oh };
}
// 排到「成品＋出血」的整張版面。fit：cover 填滿（多的裁掉）、contain 完整放進去（空的補底色）
export function layout(img, size, fit, dpi) {
  const W = size.w + 2 * size.bleed, H = size.h + 2 * size.bleed, ow = Math.round(W / 25.4 * dpi), oh = Math.round(H / 25.4 * dpi);
  const pick = fit === 'contain' ? Math.min : Math.max, mmPerPx = pick(size.w / img.w, size.h / img.h);
  const iw = img.w * mmPerPx, ih = img.h * mmPerPx, x0 = (W - iw) / 2, y0 = (H - ih) / 2; // 圖在版面上的位置（mm）
  const sx = -x0 / mmPerPx, sy = -y0 / mmPerPx, stepX = W / ow / mmPerPx, stepY = H / oh / mmPerPx;
  const out = resample(img, ow, oh, sx, sy, stepX, stepY), edge = edgeColor(img);
  // 純色底：出血與留白直接鋪底色（不要鏡射出怪東西）；不是純色：出血鏡射延伸，contain 的大片留白仍鋪底色
  const solid = edge.same > 0.97, slack = solid ? 0 : size.bleed + 0.01;
  const L = x0 - slack, R = x0 + iw + slack, T = y0 - slack, B = y0 + ih + slack, e = edge.rgb;
  for (let y = 0; y < oh; y++) { const my = (y + 0.5) / oh * H; for (let x = 0; x < ow; x++) { const mx = (x + 0.5) / ow * W; if (mx < L || mx > R || my < T || my > B) { const i = (y * ow + x) * 4; out.data[i] = e[0]; out.data[i + 1] = e[1]; out.data[i + 2] = e[2]; } } }
  return { ...out, mmPerPx, edge, W, H, cropX: Math.max(0, iw - size.w) / iw, cropY: Math.max(0, ih - size.h) / ih, fillX: Math.max(0, size.w - iw), fillY: Math.max(0, size.h - ih) };
}

// ---------- 主色 ----------
// 只看「平的」像素（鄰居差不多一樣）來找主色，邊緣的過渡色就不會被當成一個顏色
export function findPalette(img, max = 0) {
  const { data: d, w, h } = img, st = Math.max(1, Math.floor(Math.sqrt(w * h / 900000)));
  const bins = new Map(); let flat = 0, all = 0;
  const near = (i, j) => Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
  for (let y = 1; y < h - 1; y += st) for (let x = 1; x < w - 1; x += st) {
    const i = (y * w + x) * 4; all++;
    if (Math.max(near(i, i - 4), near(i, i + 4), near(i, i - w * 4), near(i, i + w * 4)) > 24) continue;
    flat++;
    const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
    let b = bins.get(k); if (!b) bins.set(k, b = [0, 0, 0, 0]);
    b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2];
  }
  const pts = [...bins.values()].map((b) => ({ n: b[0], c: [b[1] / b[0], b[2] / b[0], b[3] / b[0]] })).sort((a, b) => b.n - a.n);
  pts.forEach((p) => { p.l = lab(...p.c); });
  const cap = max || 64, tol = max ? 5 : 8.5, minN = Math.max(6, flat * 0.0004);
  let cs = [];
  for (const p of pts) { if (cs.length >= cap) break; if (cs.every((c) => dE(c.l, p.l) > tol * 1.6)) cs.push({ l: p.l, c: p.c }); }
  for (let it = 0; it < 8; it++) {
    const acc = cs.map(() => [0, 0, 0, 0]);
    for (const p of pts) { let bi = 0, bd = 1e9; for (let i = 0; i < cs.length; i++) { const e = dE(cs[i].l, p.l); if (e < bd) { bd = e; bi = i; } } const a = acc[bi]; a[0] += p.n; a[1] += p.c[0] * p.n; a[2] += p.c[1] * p.n; a[3] += p.c[2] * p.n; }
    cs = acc.filter((a) => a[0] >= minN).map((a) => { const c = [a[1] / a[0], a[2] / a[0], a[3] / a[0]]; return { c, l: lab(...c), n: a[0] }; });
  }
  // 小字的筆畫太細、沒有「平的」像素：另外找筆畫中心（5×5 內最深或最淺的點），跟現有主色差很多就補一個顏色
  if (cs.length < cap && flat > all * 0.6) { // 照片類畫面沒有這個問題，也省時間
    const ext = [], lum = (i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, s2 = Math.max(1, Math.floor(Math.sqrt(w * h / 4e6)));
    for (let y = 2; y < h - 2; y += s2) for (let x = 2; x < w - 2; x += s2) {
      const i = (y * w + x) * 4, v = lum(i); let lo = 1, hi = 1, mx = 0;
      for (let b = -2; b <= 2 && (lo || hi); b++) for (let a = -2; a <= 2; a++) { const u = lum(i + (b * w + a) * 4); if (u < v - 1) lo = 0; if (u > v + 1) hi = 0; mx = Math.max(mx, Math.abs(u - v)); }
      if (!(lo || hi) || mx < 40) continue;
      const c = [d[i], d[i + 1], d[i + 2]], l = lab(...c); if (!cs.every((k) => dE(k.l, l) > 11)) continue;
      const side = new Set(); // 夾在兩個主色中間的是邊緣雜訊，不是小字
      for (let b = -4; b <= 4; b += 2) for (let a = -4; a <= 4; a += 2) { if (y + b < 0 || y + b >= h || x + a < 0 || x + a >= w) continue; const j = i + (b * w + a) * 4, m = lab(d[j], d[j + 1], d[j + 2]), q = cs.findIndex((k) => dE(k.l, m) < 6); if (q >= 0) side.add(q); }
      if (side.size === 1) ext.push({ c, l });
    }
    const need = Math.max(25, w * h / (s2 * s2) * 0.00003), left = ext.filter((_, i) => i % Math.ceil(ext.length / 4000) === 0), boost = ext.length / Math.max(1, left.length);
    while (left.length * boost >= need && cs.length < cap) {
      let best = null; for (let t = 0; t < 60; t++) { const p = left[Math.floor((t + 0.5) / 60 * left.length)], g = left.filter((q) => dE(q.l, p.l) < 8); if (!best || g.length > best.length) best = g; }
      if (best.length * boost < need) break;
      const c = [0, 1, 2].map((k) => best.map((q) => q.c[k]).sort((a, b) => a - b)[best.length >> 1]), l = lab(...c);
      if (cs.every((k) => dE(k.l, l) > 9)) cs.push({ c, l, n: best.length * boost });
      for (let i = left.length - 1; i >= 0; i--) if (dE(left[i].l, l) < 13 || best.includes(left[i])) left.splice(i, 1);
    }
  }
  cs.sort((a, b) => b.n - a.n);
  // 平塗程度：主色能解釋多少畫面。照片與漸層會需要很多色、解釋度也低
  let near8 = 0; for (const p of pts) if (cs.slice(0, 12).some((c) => dE(c.l, p.l) < 7)) near8 += p.n;
  return { colors: cs.map((c) => c.c.map(Math.round)), share: cs.map((c) => c.n / Math.max(1, flat)), flatness: near8 / Math.max(1, all) };
}

const f2 = (v) => String(Math.round(v * 1000) / 1000);
export function toSvg(shapes, w, h, wmm, hmm, colorOf = (f) => f) {
  const p = shapes.map((s) => `<path fill="${colorOf(s.fill)}" fill-rule="evenodd" d="${s.rings.flat().map((g) => g[0] + g.slice(1).map(f2).join(' ')).join('')}"/>`).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f2(wmm)}mm" height="${f2(hmm)}mm" viewBox="0 0 ${w} ${h}">\n${p}\n</svg>\n`;
}

// ---------- PDF ----------
async function deflate(bytes) {
  const cs = new CompressionStream('deflate'), wr = cs.writable.getWriter(); wr.write(bytes); wr.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
const enc = (s) => new TextEncoder().encode(s);
async function buildPdf({ W, H, bleed, content, image }) {
  const parts = [], off = []; let len = 0;
  const put = (x) => { const b = typeof x === 'string' ? enc(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body, stream) => { off[n] = len; put(`${n} 0 obj\n`); if (stream) { put(body.replace('@LEN', stream.length)); put('\nstream\n'); put(stream); put('\nendstream\nendobj\n'); } else put(body + '\nendobj\n'); };
  const pw = f2(W * MM), ph = f2(H * MM), b = bleed * MM, trim = `${f2(b)} ${f2(b)} ${f2(W * MM - b)} ${f2(H * MM - b)}`;
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/BleedBox[0 0 ${pw} ${ph}]/TrimBox[${trim}]/Resources<<${image ? '/XObject<</Im 5 0 R>>' : ''}>>/Contents 4 0 R>>`);
  obj(4, '<</Length @LEN/Filter/FlateDecode>>', await deflate(enc(content)));
  if (image) obj(5, `<</Type/XObject/Subtype/Image/Width ${image.w}/Height ${image.h}/ColorSpace/DeviceCMYK/BitsPerComponent 8/Filter/FlateDecode/Length @LEN>>`, await deflate(image.data));
  const info = image ? 6 : 5; obj(info, '<</Producer(yindechulai print-ready)>>');
  const x = len; put(`xref\n0 ${info + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= info; i++) put(String(off[i]).padStart(10, '0') + ' 00000 n \n');
  put(`trailer\n<</Size ${info + 1}/Root 1 0 R/Info ${info} 0 R>>\nstartxref\n${x}\n%%EOF\n`);
  const out = new Uint8Array(len); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
export function vectorPdf(shapes, w, h, W, H, bleed) {
  const kx = W * MM / w, ky = H * MM / h, X = (v) => f2(v * kx), Y = (v) => f2(H * MM - v * ky);
  let c = '', last = '';
  for (const s of shapes) {
    const ink = inkOf(unhex(s.fill)).map((v) => f2(v / 100)).join(' ') + ' k\n';
    if (ink !== last) { c += ink; last = ink; }
    for (const g of s.rings.flat()) c += g[0] === 'Z' ? 'h\n' : g[0] === 'C' ? `${X(g[1])} ${Y(g[2])} ${X(g[3])} ${Y(g[4])} ${X(g[5])} ${Y(g[6])} c\n` : `${X(g[1])} ${Y(g[2])} ${g[0] === 'M' ? 'm' : 'l'}\n`;
    c += 'f*\n';
  }
  return buildPdf({ W, H, bleed, content: c });
}
export function rasterPdf(page, W, H, bleed) {
  const { data: d, w, h } = page, out = new Uint8Array(w * h * 4), t = [0, 0, 0, 0];
  for (let i = 0; i < out.length; i += 4) { tri(L2C, 4, d[i], d[i + 1], d[i + 2], t); out[i] = t[0] + 0.5; out[i + 1] = t[1] + 0.5; out[i + 2] = t[2] + 0.5; out[i + 3] = t[3] + 0.5; }
  return buildPdf({ W, H, bleed, content: `q ${f2(W * MM)} 0 0 ${f2(H * MM)} 0 0 cm /Im Do Q\n`, image: { data: out, w, h } });
}
// 螢幕模擬印出來的顏色
export function proof(page) {
  const { data: d, w, h } = page, out = new Uint8ClampedArray(d.length), t = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { tri(PROOF, 3, d[i], d[i + 1], d[i + 2], t); out[i] = t[0]; out[i + 1] = t[1]; out[i + 2] = t[2]; out[i + 3] = 255; }
  return { data: out, w, h };
}
export const proofColor = (rgb) => cmykToRgb(inkOf(rgb)).map(Math.round);

// ---------- 檢查報告 ----------
export function inspect(img, size, fit) {
  const view = layout(img, size, fit, clamp(900 / Math.max(size.w, size.h) * 25.4, 60, 400));
  const pal = findPalette(img), dpi = 25.4 / view.mmPerPx;
  // 印出來差最多的顏色（只看佔畫面 0.5% 以上的主色）
  const shifts = pal.colors.map((c, i) => ({ rgb: c, share: pal.share[i], to: proofColor(c) })).filter((s) => s.share > 0.005)
    .map((s) => ({ ...s, d: dE(lab(...s.rgb), lab(...s.to)) })).sort((a, b) => b.d - a.d);
  // 裁切線內 3mm 有沒有東西（底色以外）
  const pmm = view.w / view.W, a = size.bleed * pmm, b = (size.bleed + SAFE) * pmm, E = lab(...view.edge.rgb); let hit = 0, tot = 0;
  for (let y = Math.ceil(a); y < view.h - a; y++) for (let x = Math.ceil(a); x < view.w - a; x++) {
    if (x >= b && x < view.w - b && y >= b && y < view.h - b) { x = Math.ceil(view.w - b) - 1; continue; } // 跳過中間安全區
    const i = (y * view.w + x) * 4; tot++; if (dE(lab(view.data[i], view.data[i + 1], view.data[i + 2]), E) > 14) hit++;
  }
  return {
    dpi, flatness: pal.flatness, colors: pal.colors.length, solidEdge: view.edge.same > 0.97, edge: view.edge.rgb, unsafe: view.edge.same > 0.97 ? hit / tot : null,
    cropX: view.cropX, cropY: view.cropY, fillX: view.fillX, fillY: view.fillY, shifts: shifts.slice(0, 4), suggest: pal.flatness > 0.8 ? 'vector' : 'photo',
  };
}

// ---------- 一次做完 ----------
// mode：vector／photo；colors：0 自動或指定上限；clear：去底（只對 vector 的 SVG 有意義）
export async function make(img0, { size, fit = 'cover', mode = 'vector', colors = 0, clear = false }) {
  const img = onWhite(img0), W = size.w + 2 * size.bleed, H = size.h + 2 * size.bleed;
  if (mode === 'photo') {
    const dpi = Math.min(300, Math.sqrt(26e6 / (W * H)) * 25.4), page = layout(img, size, fit, dpi);
    return { mode, page, W, H, dpi, pdf: await rasterPdf(page, W, H, size.bleed) };
  }
  // 描圖用的工作解析度：來源的 2 倍上下，總像素不超過 600 萬
  const src = 25.4 / layoutScale(img, size, fit), auto = findPalette(img, colors), busy = auto.flatness < 0.6; // 照片類的圖：顏色與解析度都設上限，不然要等很久
  const dpi = Math.min(src * (busy ? 1 : 2), Math.sqrt((busy ? 2e6 : 6e6) / (W * H)) * 25.4);
  const page = layout(img, size, fit, dpi);
  let palette = busy && auto.colors.length > 24 ? findPalette(img, 24).colors : auto.colors;
  if (page.edge.same > 0.9) { // 底色放最下層，其餘維持面積大到小
    const E = lab(...page.edge.rgb); let k = 0; palette.forEach((c, i) => { if (dE(lab(...c), E) < dE(lab(...palette[k]), E)) k = i; });
    palette = [palette[k], ...palette.filter((_, i) => i !== k)];
  }
  const P = palette.map((c) => lab(...c)), mix = unmix(page, palette, (r, g, b, c) => dE(lab(r, g, b), P[c]));
  const opt = { minArea: Math.max(2, (dpi / src) ** 2 * 1.2), faint: P.map((l) => dE(l, P[0]) < 22) }, fill = (s) => s.map((x) => ({ fill: hex(palette[x.c]), rings: x.rings }));
  const shapes = fill(traceMix(mix, page.w, page.h, palette.length, opt)), cut = clear ? shapes.slice(1) : null;
  return { mode, w: page.w, h: page.h, W, H, dpi, shapes, palette, inks: palette.map(inkOf), svg: toSvg(shapes, page.w, page.h, W, H), proofSvg: toSvg(shapes, page.w, page.h, W, H, (f) => hex(proofColor(unhex(f)))), clearSvg: cut && toSvg(cut, page.w, page.h, W, H), pdf: await vectorPdf(shapes, page.w, page.h, W, H, size.bleed) };
}
const layoutScale = (img, size, fit) => (fit === 'contain' ? Math.min : Math.max)(size.w / img.w, size.h / img.h);
