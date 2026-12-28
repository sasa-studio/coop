// 用 canvas 手繪的貼圖：外牆窗戶（鋁窗＋鐵窗＋冷氣）、直立招牌、店面、鐵捲門、人行道磚。
// 全部是程式畫的平塗插畫風，不用 AI 圖，保持跟卡通三階光影一致。
import * as THREE from 'three';
import { SIGNS } from './citydata.js';
import { rng } from './util.js';

const INK = '#3b2f2f';
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function tex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// 外牆：一張貼圖＝兩個開間（6 公尺寬）× 一層樓。白色部分會被每棟樓的頂點色染成牆色。
// 遠處的樓和側面用這張；近處的正面會蓋上 streetkit.js 的立體零件，兩邊的窗戶大小與顏色要一樣，切換才看不出來。
function tileLines(g, x0, y0, W, H) {
  g.strokeStyle = 'rgba(90,40,20,.10)'; g.lineWidth = 1.5;
  for (let y = 5, k = 0; y < H; y += 14, k++) {
    g.beginPath(); g.moveTo(x0, y0 + y); g.lineTo(x0 + W, y0 + y); g.stroke();
    for (let x = (k % 2) * 20 + 4; x < W; x += 40) { g.beginPath(); g.moveTo(x0 + x, y0 + y); g.lineTo(x0 + x, y0 + y + 14); g.stroke(); }
  }
  // 幾塊顏色不一樣的磁磚，牆才不會像一張紙
  const rs = [[1, 3], [4, 7], [7, 2], [9, 11], [2, 13], [6, 15], [10, 5]];
  rs.forEach(([cx, cy], k) => { g.fillStyle = k % 2 ? 'rgba(90,40,20,.07)' : 'rgba(255,255,255,.22)'; g.fillRect(x0 + (cx * 40 + (cy % 2) * 20 + 4) % (W - 40), y0 + 5 + (cy * 14) % (H - 14), 40, 14); });
}
export function facadeTextures() {
  const W = 512, H = 256;
  const [c, g] = canvas(W, H), [e, ge] = canvas(W, H);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  tileLines(g, 0, 0, W, H);
  g.fillStyle = '#f6ead2'; g.fillRect(0, H - 14, W, 14);
  g.fillStyle = 'rgba(70,40,30,.35)'; g.fillRect(0, H - 17, W, 3);
  for (let b = 0; b < 2; b++) {
    const wx = b * 256 + 58, wy = 66, ww = 140, wh = 114;
    g.fillStyle = 'rgba(70,40,30,.28)'; g.fillRect(wx - 12, wy - 24, ww + 24, 14);
    g.fillStyle = '#f6ead2'; g.fillRect(wx - 16, wy - 30, ww + 32, 9); g.fillRect(wx - 14, wy + wh + 6, ww + 28, 10);
    g.fillStyle = '#5b3d30'; g.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
    const gl = g.createLinearGradient(0, wy, 0, wy + wh); gl.addColorStop(0, '#5f7a8c'); gl.addColorStop(1, '#93a8ab');
    g.fillStyle = gl; g.fillRect(wx, wy, ww, wh);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(wx + 14, wy + wh); g.lineTo(wx + 58, wy); g.lineTo(wx + 84, wy); g.lineTo(wx + 40, wy + wh); g.fill();
    g.fillStyle = '#5b3d30'; g.fillRect(wx + ww / 2 - 3, wy, 6, wh);
    const lit = b === 0;
    const eg = ge.createLinearGradient(0, wy, 0, wy + wh); eg.addColorStop(0, lit ? '#ffcf86' : '#26222e'); eg.addColorStop(1, lit ? '#f5a850' : '#181620');
    ge.fillStyle = eg; ge.fillRect(wx, wy, ww / 2 - 3, wh); ge.fillRect(wx + ww / 2 + 3, wy, ww / 2 - 3, wh);
  }
  return { map: tex(c), emissive: tex(e) };
}

// ---- 街屋零件的圖集（streetkit.js）：純白、磁磚、橫式招牌放同一張，整個街區才能一次畫完 ----
// 2048×2048：上面 1536 是招牌 4 欄 × 12 列（每格 512×128），下面 512 是磁磚與純白
export const PLAIN_SIGNS = ['阿滿雜貨', '順發文具', '港口茶行', '林家裁縫', '永和鐘錶', '好日子花店', '老街相館', '海風書店', '福氣米行', '巷口冰果', '月娘布莊', '浪港郵票社'];
const KS = 2048, SW2 = 512, SH2 = 128;
export const KIT_WHITE = [1984 / KS, 60 / KS];
export function kitSignUV(i) {
  const x = (i % 4) * SW2, y = Math.floor(i / 4) * SH2, u0 = (x + 2) / KS, u1 = (x + SW2 - 2) / KS, v1 = 1 - (y + 2) / KS, v0 = 1 - (y + SH2 - 2) / KS;
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}
// 磁磚區 1792×512＝21×6 公尺，每棟隨便取一塊
export function kitTileUV(w, h, i) {
  const k = 1 / 12, uw = w * 1024 * k / KS, uh = h * 1024 * k / KS, u0 = 0.01 + (i * 0.137 % 1) * (1792 / KS - uw - 0.02), v0 = 0.01 + (i * 0.311 % 1) * Math.max(0, 0.25 - uh - 0.02);
  return [[u0, v0], [u0 + uw, v0], [u0 + uw, v0 + uh], [u0, v0 + uh]];
}
export function kitAtlas() {
  const [c, g] = canvas(KS, KS);
  g.fillStyle = '#fff'; g.fillRect(0, 0, KS, KS);
  tileLines(g, 0, 1536, 1792, 512);
  g.fillStyle = '#fff'; g.fillRect(1920, 1792, 128, 256);
  const F = '"Huninn","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  const names = SIGNS.map((q) => q.t).concat(PLAIN_SIGNS);
  names.forEach((t, i) => {
    const x = (i % 4) * SW2, y = Math.floor(i / 4) * SH2, [bg, ink, line] = signLook(i);
    g.fillStyle = bg; g.fillRect(x, y, SW2, SH2);
    g.strokeStyle = line; g.lineWidth = 4; rr(g, x + 9, y + 9, SW2 - 18, SH2 - 18, 8); g.stroke();
    const ch = [...t], fs = Math.min(72, 380 / ch.length), gap = Math.min(fs * 1.3, 430 / ch.length);
    g.font = `900 ${fs}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink;
    ch.forEach((q, k) => g.fillText(q, x + SW2 / 2 + (k - (ch.length - 1) / 2) * gap, y + SH2 / 2 + 4));
    g.fillStyle = line; for (const s of [-1, 1]) { const dx = (ch.length * gap) / 2 + 28; if (dx < 226) { g.beginPath(); g.arc(x + SW2 / 2 + s * dx, y + SH2 / 2, 7, 0, 7); g.fill(); } }
  });
  return tex(c, false);
}

// 目標圖的招牌是米白底、磚紅底兩種，不要螢光色搶戲；每塊的底色、字色、花樣輪流換
// 比例照 GPT 2026-12-28 的建議：奶油色一半、磚紅四分之一、墨綠一成五、特殊色一成
const LOOKS = [['#efd3a4', '#654532', '#8a5a3c'], ['#994d3c', '#e8cda7', '#d9b07c'], ['#efd3a4', '#8a3b2c', '#8a3b2c'], ['#cf9a50', '#5b2f22', '#f0d8ae'], ['#ecd0a6', '#4a5a4a', '#4a5a4a'], ['#f0d8ae', '#654532', '#a8693f'], ['#994d3c', '#f0d8ae', '#e3b98a'], ['#41645a', '#e3cba6', '#c9a86e']];
export function signLook(i) { return LOOKS[(i * 5 + Math.floor(i / 4)) % LOOKS.length]; }

// 直立招牌圖集：16 欄 × 2 列，每格 128×512
export const SIGN_COLS = 16;
export function signTexture() {
  const CW = 128, CH = 512;
  const [c, g] = canvas(CW * SIGN_COLS, CH * 2);
  SIGNS.forEach((s, i) => {
    const x = (i % SIGN_COLS) * CW, y = Math.floor(i / SIGN_COLS) * CH;
    const [bg, ink, line] = signLook(i);   // 跟同一間店的橫式招牌同色
    g.fillStyle = bg; g.fillRect(x, y, CW, CH);
    g.strokeStyle = line; g.lineWidth = 6; rr(g, x + 10, y + 10, CW - 20, CH - 20, 10); g.stroke();
    const chars = [...s.t];
    const fs = Math.min(82, (CH - 60) / chars.length * 0.78);
    g.font = `900 ${fs}px "Huninn","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = (CH - 50) / chars.length;
    chars.forEach((ch, k) => {
      const cy = y + 25 + step * (k + 0.5);
      g.fillStyle = ink; g.fillText(ch, x + CW / 2, cy);
    });
  });
  const t = tex(c, false); t.generateMipmaps = true;
  return t;
}
export function signUV(i) {
  const u0 = (i % SIGN_COLS) / SIGN_COLS, v1 = 1 - Math.floor(i / SIGN_COLS) * 0.5;
  return { u0, u1: u0 + 1 / SIGN_COLS, v0: v1 - 0.5, v1 };
}

// 店面（一樓內部，晚上會亮）：4×4 格，每格 512×256。以前全城三百多間共用同一個書架。
// 種類：0 麵店 1 飲料 2 便當自助餐 3 麵包 4 咖啡 5 藥局 6 五金水電 7 理髮洗衣 8 雜貨 9 書店文具 10 住家鐵門 11 半拉鐵捲門 12 布莊
export const SHOP_KINDS = 13;
const KIND_OF = { 牛肉麵: 0, 魚丸湯: 0, 水煎包: 0, 珍珠奶茶: 1, 豆花: 1, 滷肉飯: 2, 便當: 2, 雞排: 2, 鹽酥雞: 2, 早餐店: 2, 麵包店: 3, 咖啡: 4, 藥局: 5, 診所: 5, 眼鏡行: 5, 五金行: 6, 機車行: 6, 水電行: 6, 理髮: 7, 洗衣店: 7, 金紙香舖: 8, 檳榔: 1, 補習班: 9, 當舖: 11 };
export function shopKindOf(sign, i) { return sign >= 0 ? KIND_OF[SIGNS[sign].t] : [8, 9, 9, 6, 7, 3, 9, 9, 8, 1, 12, 10][i % PLAIN_SIGNS.length]; }
export function shopUV(k) { const u0 = (k % 4) / 4 + 0.001, v1 = 1 - Math.floor(k / 4) / 4 - 0.001; return [[u0, v1 - 0.248], [u0 + 0.248, v1 - 0.248], [u0 + 0.248, v1], [u0, v1]]; }
export function shopTexture() {
  const [c, g] = canvas(2048, 1024);
  const R = (col, x, y, w, h, r = 0) => { g.fillStyle = col; if (r) { rr(g, x, y, w, h, r); g.fill(); } else g.fillRect(x, y, w, h); };
  const circ = (col, x, y, r) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const GOODS = ['#d9583f', '#3f78a8', '#e6b04c', '#5f9a6a', '#b5729a', '#f3e6cc'];
  const room = (w1, w2, fl) => { const q = g.createLinearGradient(0, 0, 0, 200); q.addColorStop(0, w1); q.addColorStop(1, w2); g.fillStyle = q; g.fillRect(0, 0, 512, 200); R(fl, 0, 200, 512, 56); g.fillStyle = 'rgba(60,30,20,.18)'; g.fillRect(0, 200, 512, 8); };
  const shelf = (x, y, w, n, h = 26, seed = 0) => { R('#8a5a3c', x, y + h, w, 7); for (let k = 0; k < n; k++) { const bw = w / n; R(GOODS[(k * 3 + seed) % 6], x + k * bw + 2, y + ((k + seed) % 3) * 4, bw - 4, h - ((k + seed) % 3) * 4, 3); } };
  const lamp = (x, y = 26) => { R('#5b3d30', x - 1.5, 0, 3, y); g.fillStyle = '#d9583f'; g.beginPath(); g.moveTo(x - 20, y + 16); g.lineTo(x + 20, y + 16); g.lineTo(x + 8, y); g.lineTo(x - 8, y); g.fill(); circ('#fff6d6', x, y + 18, 8); };
  const menu = (x, y, n, col = '#fbf0d6') => { for (let k = 0; k < n; k++) { R(col, x + k * 26, y, 20, 62, 2); R('#a63d2b', x + k * 26 + 8, y + 8, 4, 46 - (k % 3) * 8); } };
  const stool = (x, y) => { R('#d9402f', x, y, 34, 10, 4); R('#b13325', x + 4, y + 10, 5, 26); R('#b13325', x + 25, y + 10, 5, 26); };
  const table = (x, y, w) => { R('#e8d8b4', x, y, w, 10, 3); R('#7b6a58', x + 10, y + 10, 6, 44); R('#7b6a58', x + w - 16, y + 10, 6, 44); };
  const person = (x, y, col) => { circ('#f3c9a0', x, y, 17); g.fillStyle = '#3a2a24'; g.beginPath(); g.arc(x, y - 3, 18, Math.PI, 0); g.fill(); R(col, x - 20, y + 17, 40, 50, 10); };
  const glassDoor = (x) => { R('#5b3d30', x, 40, 104, 200); R('#cfe0da', x + 8, 48, 88, 184); R('rgba(255,255,255,.45)', x + 18, 60, 14, 150); R('#5b3d30', x + 50, 48, 5, 184); };
  const draw = [
    () => { room('#f9dfae', '#f3c98a', '#c98f62'); menu(30, 30, 7); lamp(260); lamp(420); person(410, 96, '#fbf0d6'); R('#d9dcd6', 330, 150, 170, 80, 4); R('#aab2ae', 330, 150, 170, 10); R('#8f989a', 350, 122, 50, 30, 5); g.fillStyle = 'rgba(255,255,255,.6)'; for (const q of [360, 376, 390]) { g.beginPath(); g.ellipse(q, 104, 5, 14, 0.3, 0, 7); g.fill(); } table(40, 176, 110); table(180, 176, 110); stool(24, 200); stool(140, 200); stool(270, 200); },
    () => { room('#fdeccb', '#f6d49c', '#d9a878'); R('#2f5d62', 0, 0, 512, 34); for (let k = 0; k < 9; k++) R('#fbf0d6', 20 + k * 54, 9, 40, 16, 3); for (let k = 0; k < 6; k++) { R('#e8efe8', 40 + k * 44, 84, 32, 50, 6); R(['#7b4a30', '#c98a4a', '#e6b04c', '#9a5a3a', '#7fae6a', '#d9583f'][k], 44 + k * 44, 98, 24, 34, 4); } person(370, 92, '#2f5d62'); R('#b5432f', 0, 140, 512, 100); R('#fbf0d6', 0, 134, 512, 12); R('#fbf0d6', 30, 164, 200, 54, 8); for (let k = 0; k < 4; k++) circ(GOODS[k], 60 + k * 46, 191, 15); },
    () => { room('#fbe3b6', '#f2c88a', '#c08a60'); menu(300, 24, 7, '#f7d98a'); lamp(130); person(120, 92, '#d9583f'); R('#e4e8e4', 10, 146, 300, 90, 4); R('#bfe0e0', 10, 118, 300, 30, 4); for (let k = 0; k < 6; k++) R(['#c98a4a', '#7fae6a', '#d9583f', '#e6b04c', '#8a5a3c', '#f3e6cc'][k], 20 + k * 48, 132, 40, 14, 3); table(350, 176, 130); stool(338, 200); stool(458, 200); },
    () => { room('#fdebc4', '#f7cf90', '#b97f55'); lamp(110); lamp(256); lamp(400); for (const y of [74, 126, 178]) { R('#8a5a3c', 20, y + 26, 330, 8); for (let k = 0; k < 9; k++) { g.fillStyle = ['#d99a4e', '#c07a38', '#e8b768'][(k + y) % 3]; g.beginPath(); g.ellipse(42 + k * 35, y + 16, 15, 11, 0, 0, 7); g.fill(); } } glassDoor(384); },
    () => { room('#d9b48a', '#b98a62', '#7b513a'); R('#5b3d30', 0, 0, 512, 26); lamp(80, 40); lamp(200, 40); lamp(320, 40); shelf(250, 70, 130, 7, 24); R('#4f6b5c', 20, 150, 270, 86, 4); R('#8a5a3c', 14, 142, 282, 12, 3); R('#cfd4d0', 50, 104, 70, 40, 6); person(180, 94, '#5b3d30'); glassDoor(392); },
    () => { room('#f3f6ec', '#dfe9dd', '#c9c0ac'); R('#4f9a72', 0, 0, 512, 26); for (const y of [44, 88, 132]) shelf(20, y, 220, 14, 30, y); R('#ffffff', 262, 150, 110, 90, 4); R('#4f9a72', 304, 172, 26, 8); R('#4f9a72', 313, 163, 8, 26); person(316, 98, '#ffffff'); glassDoor(392); },
    () => { room('#d8cdb8', '#bba98e', '#8d8478'); R('#a98a66', 20, 24, 300, 120); for (let k = 0; k < 16; k++) { const x = 34 + (k % 8) * 36, y = 36 + Math.floor(k / 8) * 54; R(['#c9d0d0', '#d9583f', '#6d8f9a', '#e6b04c'][k % 4], x, y, 8, 36, 2); R('#7b513a', x - 3, y, 14, 9, 2); } shelf(20, 160, 300, 12, 34, 2); R('#6d8f9a', 344, 140, 70, 90, 5); R('#d9583f', 424, 170, 70, 60, 5); circ('#3a3a3a', 380, 90, 34); circ('#bba98e', 380, 90, 18); circ('#3a3a3a', 454, 106, 30); circ('#bba98e', 454, 106, 15); },
    () => { room('#f4e2d4', '#e4c4b4', '#a98a78'); for (let k = 0; k < 3; k++) { R('#8a5a3c', 24 + k * 116, 40, 88, 100, 8); R('#cfe4e4', 32 + k * 116, 48, 72, 84, 6); R('rgba(255,255,255,.6)', 44 + k * 116, 54, 10, 70); R('#b5432f', 38 + k * 116, 158, 60, 40, 8); R('#7b6a58', 62 + k * 116, 198, 12, 34); } glassDoor(392); for (let k = 0; k < 6; k++) R(k % 2 ? '#fbf0d6' : (k % 4 ? '#d9583f' : '#3f78a8'), 372, 60 + k * 22, 12, 22); },
    () => { room('#f3dcae', '#dcb67e', '#a87c58'); for (const y of [26, 74, 122]) { shelf(14, y, 210, 12, 32, y); shelf(246, y, 130, 7, 32, y + 1); } for (let k = 0; k < 4; k++) { R('#c99a62', 14 + k * 92, 178, 84, 52, 4); for (let q = 0; q < 6; q++) circ(['#d9583f', '#e6b04c', '#7fae6a', '#f39c5a'][k], 28 + k * 92 + (q % 3) * 26, 180 + Math.floor(q / 3) * 12, 12); } person(436, 110, '#5f9a6a'); R('#8a5a3c', 392, 176, 104, 56, 4); lamp(230); },
    () => { room('#ecd9b4', '#d3b184', '#8a6248'); for (let q = 0; q < 3; q++) { R('#7b4a34', 16 + q * 122, 20, 112, 200, 3); for (let y = 0; y < 5; y++) { R('#5b3426', 22 + q * 122, 26 + y * 38, 100, 32); for (let k = 0; k < 9; k++) R(GOODS[(k + y * 2 + q) % 6], 25 + q * 122 + k * 10.6, 30 + y * 38 + (k % 3) * 3, 8.6, 28 - (k % 3) * 3); } } glassDoor(392); lamp(250, 10); },
    () => { R('#d9c7a8', 0, 0, 512, 256); R('#7f3a2c', 60, 30, 180, 226, 3); for (let k = 0; k < 2; k++) for (let y = 0; y < 3; y++) { R('#944a38', 72 + k * 82, 42 + y * 70, 72, 58, 3); } circ('#e6b04c', 150, 146, 7); R('#4f6b5c', 290, 60, 170, 120, 3); R('#d8c48e', 298, 68, 154, 104); for (let k = 0; k < 9; k++) R('#4f6b5c', 300 + k * 18, 60, 4, 120); R('#d9402f', 96, 6, 108, 20, 2); },
    () => { room('#fbe3b6', '#f2c88a', '#c08a60'); shelf(30, 150, 200, 9, 34); person(330, 150, '#3f78a8'); R('#8a5a3c', 380, 170, 110, 70, 4); for (let y = 0; y < 128; y += 11) { R('#a9aeac', 0, y, 512, 11); R('#8a908f', 0, y + 8, 512, 3); R('#c6cac6', 0, y, 512, 2); } R('#6c7174', 0, 126, 512, 8); },
    // 布莊：牆上一捲一捲的布、垂下來的花布、量布的長桌
    () => { room('#f3dfb8', '#dcb98a', '#96694c'); const CL = ['#b5432f', '#e6b04c', '#4f7f86', '#d98a6a', '#6d8a5c', '#f3e6cc', '#8a5a7a'];
      for (let y = 0; y < 3; y++) { R('#7b4a34', 14, 62 + y * 48, 230, 7); for (let k = 0; k < 9; k++) { const x = 18 + k * 25, col = CL[(k * 2 + y * 3) % 7]; R(col, x, 26 + y * 48, 21, 36, 7); R('rgba(255,255,255,.28)', x + 4, 29 + y * 48, 4, 30, 2); R('rgba(60,30,20,.2)', x + 15, 28 + y * 48, 5, 33, 3); } }
      for (let k = 0; k < 4; k++) { const x = 262 + k * 31, h = 130 - (k % 2) * 22; R(CL[(k * 3 + 1) % 7], x, 26, 27, h); for (let q = 0; q < 6; q++) circ('rgba(255,246,220,.75)', x + 8 + (q % 2) * 11, 40 + q * 17, 3); R('rgba(60,30,20,.2)', x + 20, 26, 7, h); }
      R('#7b4a34', 258, 20, 130, 7); person(330, 118, '#4f7f86'); R('#a9713f', 20, 176, 350, 12, 3); R('#7b4a34', 30, 188, 330, 48); R('#b5432f', 60, 166, 120, 11, 4); R('#e6b04c', 150, 160, 90, 17, 6); glassDoor(400); lamp(250, 10); },
  ];
  draw.forEach((f, k) => { g.save(); g.translate((k % 4) * 512, Math.floor(k / 4) * 256); g.beginPath(); g.rect(0, 0, 512, 256); g.clip(); f();
    // 門框＋上緣的陰影：店裡看起來在牆的後面，不是貼上去的紙
    const q = g.createLinearGradient(0, 0, 0, 96); q.addColorStop(0, 'rgba(52,24,34,.62)'); q.addColorStop(1, 'rgba(52,24,34,0)'); g.fillStyle = q; g.fillRect(0, 0, 512, 96);
    // 中間亮、兩邊和牆腳暗：光是從店裡透出來的，不是整面牆在發光
    const v = g.createRadialGradient(256, 130, 90, 256, 130, 330); v.addColorStop(0, 'rgba(255,214,140,.16)'); v.addColorStop(0.5, 'rgba(90,44,40,.10)'); v.addColorStop(1, 'rgba(52,24,34,.52)'); g.fillStyle = v; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#5b3d30'; g.lineWidth = 12; g.strokeRect(0, 0, 512, 262); g.restore(); });
  return tex(c, false);
}

// 鐵捲門
export function shutterTexture() {
  const [c, g] = canvas(64, 128);
  g.fillStyle = '#b8bcbf'; g.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y += 8) { g.fillStyle = '#8e9396'; g.fillRect(0, y, 64, 2); g.fillStyle = '#d4d7d9'; g.fillRect(0, y + 2, 64, 1); }
  g.fillStyle = '#6c7174'; g.fillRect(0, 122, 64, 6);
  return tex(c);
}

// 人行道磚：陶土色與米色，幾塊換過的新磚
export function sidewalkTexture() {
  const [c, g] = canvas(256, 256), T = ['#c98f74', '#c4866b', '#cf9a7e', '#bd7f66'];
  g.fillStyle = '#a56f5a'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    const k = (x * 7 + y * 5 + ((x * y) % 3)) % 11;
    g.fillStyle = k === 0 ? '#e0bd9c' : k === 5 ? '#b0a091' : T[k % 4];
    const ox = (y % 2) * 32; g.fillRect((x * 64 + ox + 1) % 256, y * 32 + 1, 62, 30); if (x * 64 + ox + 62 > 256) g.fillRect(0, y * 32 + 1, 31, 30);
  }
  return tex(c);
}

// 柏油：暖灰，大塊深淺＋顆粒＋補過的裂縫（一張 9 公尺見方）
export function asphaltTexture() {
  const [c, g] = canvas(512, 512), r = rng(77);
  g.fillStyle = '#77716f'; g.fillRect(0, 0, 512, 512);
  // 四邊接得起來：靠邊的色塊在對面也畫一份
  const wrap = (x, y, f) => { for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) f(x + dx, y + dy); };
  for (let k = 0; k < 16; k++) { const rad = 40 + r() * 70, d = r() < 0.5; wrap(r() * 512, r() * 512, (x, y) => { const q = g.createRadialGradient(x, y, 0, x, y, rad); q.addColorStop(0, d ? 'rgba(80,70,78,.16)' : 'rgba(170,150,135,.14)'); q.addColorStop(1, 'rgba(120,110,110,0)'); g.fillStyle = q; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }); }
  for (let k = 0; k < 2600; k++) { const v = 92 + r() * 60; g.fillStyle = `rgba(${v + 6},${v},${v},.28)`; g.fillRect(r() * 512, r() * 512, 2, 2); }
  return tex(c);
}

// 圓形柔光（雨滴濺起、水窪反光、光束）
export function glowTexture() {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return tex(c, false);
}

// 水窪：邊緣清楚的卡通形狀，一道彎彎的反光
export function puddleTexture() {
  const [c, g] = canvas(256, 256);
  const blob = (k, dx, dy) => { g.beginPath(); for (let a = 0; a <= 48; a++) { const t = a / 48 * Math.PI * 2, r = (100 + Math.sin(t * 2 + 1) * 11 + Math.sin(t * 3 + 2) * 9 + Math.sin(t * 5) * 4) * k; g.lineTo(128 + dx + Math.cos(t) * r, 128 + dy + Math.sin(t) * r); } g.closePath(); };
  g.fillStyle = 'rgba(96,100,128,.4)'; blob(1.08, 0, 0); g.fill();        // 濕掉的邊
  g.fillStyle = 'rgba(176,186,212,.62)'; blob(1, 0, 0); g.fill();         // 水面
  g.save(); blob(0.96, 0, 0); g.clip();
  g.fillStyle = 'rgba(222,230,246,.5)'; blob(0.9, 16, 20); g.fill();      // 映著天空的亮面
  g.restore();
  // 一道彎彎的反光加兩顆小亮點，不要整片都是條紋
  g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineCap = 'round'; g.lineWidth = 6;
  g.beginPath(); g.ellipse(128, 128, 76, 74, 0, Math.PI * 1.08, Math.PI * 1.42); g.stroke();
  g.beginPath(); g.ellipse(128, 128, 76, 74, 0, Math.PI * 1.5, Math.PI * 1.54); g.stroke();
  return tex(c, false);
}

// 夜市攤車招牌（橫式）：8 格 × 4 列，每格 256×64
export function stallSignTexture() {
  const [c, g] = canvas(1024, 512);
  SIGNS.forEach((s, i) => {
    if (i >= 32) return;
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 64;
    g.fillStyle = '#fff6e4'; g.fillRect(x, y, 256, 64);
    g.fillStyle = s.c; rr(g, x + 6, y + 6, 244, 52, 10); g.fill();
    g.font = '900 38px "Huninn","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(s.t, x + 128, y + 34);
  });
  return tex(c, false);
}
export function stallUV(i) { const u0 = (i % 4) / 4, v1 = 1 - Math.floor(i / 4) / 8; return { u0, u1: u0 + 0.25, v0: v1 - 1 / 8, v1 }; }
