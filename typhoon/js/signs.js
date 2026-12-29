// 招牌：每間店一種字體、一個手畫小圖示、一行小字，橫式（門楣）與直式（側招）各有自己的排法。
// 字型放在 ../fonts/（SIL OFL 授權，只留招牌用到的字），載好以前先用系統字畫，載好以後重畫一次，所以每台裝置看到的都一樣。
import { SIGNS } from './citydata.js';

const DIR = '../fonts/', FILES = { retro: 'retro', serif: 'serif', gothic: 'gothic', kai: 'kai', round: 'round' };
const FALL = ',"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
const fam = (f) => `"Sign-${f}"${FALL}`;

// 底色、字色、線與圖示的顏色。奶油色一半、磚紅四分之一、墨綠與芥末只點綴（GPT 2026-12-28 的比例）
const LOOKS = {
  cream: ['#f0d6a8', '#5a3424', '#a8482f'], cream2: ['#ecd0a2', '#8c3426', '#8c3426'], cream3: ['#f2dcb4', '#3f5146', '#4d7163'],
  red: ['#9c4a38', '#f6e0b8', '#e8b56a'], red2: ['#8c3f34', '#f3dcb2', '#dca45c'], green: ['#476b5d', '#f3dfb6', '#dcb266'], mustard: ['#d3a254', '#54291e', '#7a3a26'],
};
// 店名 → [字體, 顏色, 圖示, 小字, 橫式排法]。排法：0 圖示在左、小字在店名下　1 左邊色塊放圖示　2 只有店名和兩條線（老店）
const SHOP = {
  牛肉麵: ['kai', 'red', 'bowl', '紅燒．清燉', 0], 珍珠奶茶: ['round', 'cream3', 'cup', '手搖現泡', 1], 滷肉飯: ['serif', 'cream2', 'rice', '古早味', 0], 雞排: ['gothic', 'mustard', 'drum', '現點現炸', 1],
  豆花: ['round', 'cream', 'bowl', '手工綿密', 0], 早餐店: ['round', 'cream3', 'egg', '蛋餅．豆漿', 0], 水煎包: ['retro', 'cream2', 'bun', '每日現包', 0], 鹽酥雞: ['gothic', 'cream', 'drum', '宵夜最對味', 1],
  便當: ['retro', 'green', 'rice', '外送．自取', 0], 麵包店: ['round', 'cream', 'bread', '新鮮出爐', 0], 咖啡: ['serif', 'cream3', 'mug', '自家烘焙', 0], 魚丸湯: ['kai', 'cream', 'bowl', '港口現打', 0],
  藥局: ['gothic', 'cream3', 'cross', '處方箋調劑', 1], 診所: ['gothic', 'cream', 'cross', '家醫科', 0], 眼鏡行: ['gothic', 'red', 'glasses', '驗光．配鏡', 0], 五金行: ['gothic', 'mustard', 'wrench', '螺絲．水管', 1],
  機車行: ['gothic', 'red2', 'wheel', '換油．補胎', 0], 水電行: ['gothic', 'cream', 'drop', '到府修繕', 1], 補習班: ['serif', 'cream2', 'book', '國小．國中', 0], 理髮: ['retro', 'cream2', 'scissors', '男女剪髮', 0],
  洗衣店: ['round', 'green', 'shirt', '乾洗．熨燙', 0], 當舖: ['serif', 'red', 'coin', '', 2], 金紙香舖: ['kai', 'red2', 'flame', '香燭金紙', 2], 檳榔: ['retro', 'green', 'leaf', '冰水涼飲', 0],
  阿滿雜貨: ['retro', 'cream2', 'basket', '油鹽糖米', 0], 順發文具: ['round', 'cream3', 'book', '書包．制服', 0], 港口茶行: ['kai', 'cream', 'leaf', '高山好茶', 2], 林家裁縫: ['serif', 'cream', 'scissors', '修改衣褲', 0],
  永和鐘錶: ['serif', 'red', 'clock', '修錶．換電池', 0], 好日子花店: ['round', 'cream3', 'flower', '花束．盆栽', 0], 老街相館: ['retro', 'cream', 'camera', '證件快照', 0], 海風書店: ['kai', 'green', 'book', '二手好書', 0],
  福氣米行: ['kai', 'red2', 'rice', '現碾白米', 2], 巷口冰果: ['round', 'cream2', 'ice', '剉冰．果汁', 1], 月娘布莊: ['serif', 'cream2', 'cloth', '花布零剪', 0], 浪港郵票社: ['retro', 'cream3', 'stamp', '郵票．錢幣', 0],
};
const of = (t) => { const q = SHOP[t] || ['gothic', 'cream', 'basket', '', 2]; return { font: q[0], look: LOOKS[q[1]], icon: q[2], sub: q[3], lay: q[4] }; };
export const lookOf = (t) => of(t).look;

// 小圖示：畫在 -50～50 的格子裡，a 主色、b 底色（挖空的地方）
const ICON = (g, k, a, b) => {
  const P = (d, c = a) => { g.fillStyle = c; g.fill(new Path2D(d)); }, L = (d, w = 7, c = a) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(d)); };
  const O = (x, y, r, c = a) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const S = {
    bowl: () => { P('M-42 -2H42C40 26 24 38 0 38S-40 26 -42 -2Z'); P('M-18 38H18V44H-18Z'); L('M-16 -14C-24 -24 -8 -30 -16 -42M4 -14C-4 -24 12 -30 4 -42M24 -14C16 -24 32 -30 24 -42', 5); },
    rice: () => { P('M-42 4H42C40 28 24 40 0 40S-40 28 -42 4Z'); P('M-36 -2C-34 -30 -14 -38 0 -38S34 -30 36 -2Z'); for (const [x, y] of [[-14, -16], [4, -24], [16, -12], [-2, -10]]) { g.save(); g.translate(x, y); g.rotate(x * 0.05); P('M-6 0A6 3 0 1 0 6 0A6 3 0 1 0 -6 0', b); g.restore(); } },
    cup: () => { P('M-30 -22H30L22 42H-22Z'); P('M-36 -34H36V-24H-36Z'); L('M8 -36L18 -50', 6); for (const [x, y] of [[-10, 30], [4, 32], [-2, 20], [12, 22], [-13, 17]]) O(x, y, 5, b); },
    mug: () => { P('M-34 -10H24V18C24 32 14 40 2 40H-12C-24 40 -34 32 -34 18Z'); L('M26 -2C44 -4 44 24 24 22', 7); L('M-18 -20C-26 -30 -10 -34 -18 -46M4 -20C-4 -30 12 -34 4 -46', 5); },
    drum: () => { P('M-6 14C-36 6 -36 -40 0 -42C36 -40 38 -2 14 14L6 20Z'); L('M4 14L-18 36', 11); O(-24, 36, 8); O(-16, 43, 8); L('M10 -28C20 -24 22 -14 18 -6', 5, b); },
    egg: () => { P('M-44 6C-44 -26 -14 -40 10 -34C40 -28 50 0 38 20C26 40 -44 40 -44 6Z'); O(-2, 0, 18, b); L('M18 -20C26 -16 30 -8 29 0', 5, b); },
    bun: () => { P('M-42 22C-42 -16 -20 -34 0 -36C20 -34 42 -16 42 22C30 34 -30 34 -42 22Z'); L('M0 -30C-4 -18 -16 -12 -24 -4M0 -30C0 -16 0 -10 0 -2M0 -30C4 -18 16 -12 24 -4', 4, b); },
    bread: () => { P('M-44 -4C-46 -30 46 -30 44 -4C44 4 38 8 36 8V34H-36V8C-38 8 -44 4 -44 -4Z'); L('M-16 -14L-10 2M4 -16L10 0M24 -14L28 0', 5, b); },
    cross: () => P('M-13 -40H13V-13H40V13H13V40H-13V13H-40V-13H-13Z'),
    glasses: () => { L('M-6 0A17 17 0 1 0 -40 0A17 17 0 1 0 -6 0M40 0A17 17 0 1 0 6 0A17 17 0 1 0 40 0M-6 -3C-3 -9 3 -9 6 -3M-40 -4L-48 -16M40 -4L48 -16', 7); },
    wrench: () => { g.save(); g.rotate(0.78); P('M-9 -12H9V44H-9Z'); P('M-24 -46L-9 -36V-24H9V-36L24 -46C30 -26 20 -8 0 -8S-30 -26 -24 -46Z'); g.restore(); },
    wheel: () => { O(0, 0, 42); O(0, 0, 27, b); O(0, 0, 9); L('M0 -27V27M-23 -13L23 13M-23 13L23 -13', 4); },
    drop: () => { P('M0 -44C22 -14 32 0 32 14A32 30 0 1 1 -32 14C-32 0 -22 -14 0 -44Z'); P('M4 -14L-14 14H-2L-6 32L14 4H2Z', b); },
    book: () => { P('M-44 -28C-28 -36 -12 -34 -3 -26V34C-12 26 -28 24 -44 32Z'); P('M44 -28C28 -36 12 -34 3 -26V34C12 26 28 24 44 32Z'); L('M-34 -14L-14 -12M-34 2L-14 4M34 -14L14 -12M34 2L14 4', 4, b); },
    scissors: () => { L('M-22 -40L16 22M22 -40L-16 22', 8); L('M-14 32A11 11 0 1 0 -36 32A11 11 0 1 0 -14 32M36 32A11 11 0 1 0 14 32A11 11 0 1 0 36 32', 7); },
    shirt: () => { P('M-18 -36C-8 -26 8 -26 18 -36L46 -20L34 2L24 -4V38H-24V-4L-34 2L-46 -20Z'); L('M0 -14V28', 4, b); },
    coin: () => { O(0, 0, 42); g.strokeStyle = b; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 33, 0, 7); g.stroke(); P('M-13 -13H13V13H-13Z', b); },
    flame: () => { P('M2 -46C10 -24 34 -14 28 14C24 34 10 42 0 42S-28 34 -28 12C-28 -2 -18 -8 -16 -22C-8 -18 -4 -12 -4 -6C4 -16 6 -30 2 -46Z'); P('M0 6C8 16 14 20 10 30C6 38 -8 38 -11 29C-13 20 -4 16 0 6Z', b); },
    leaf: () => { P('M-38 30C-44 -14 -8 -42 42 -40C42 10 14 42 -26 34Z'); L('M-42 42L22 -22', 5, b); },
    basket: () => { P('M-42 -8H42L32 38H-32Z'); L('M-26 -8C-24 -46 24 -46 26 -8', 7); L('M-16 4L-12 28M0 4V28M16 4L12 28', 5, b); },
    clock: () => { O(0, 0, 42); O(0, 0, 33, b); L('M0 -20V2L14 12', 7); },
    flower: () => { for (let q = 0; q < 6; q++) O(Math.cos(q * 1.047) * 24, Math.sin(q * 1.047) * 24, 16); O(0, 0, 14, b); O(0, 0, 8); },
    camera: () => { P('M-44 -20H-20L-12 -34H12L20 -20H44V32H-44Z'); O(0, 5, 20, b); O(0, 5, 12); },
    ice: () => { P('M-34 6H34L18 34H-18Z'); P('M-14 34H14V42H-14Z'); P('M-30 0C-26 -22 -12 -40 0 -42S26 -22 30 0Z'); for (const [x, y] of [[-8, -14], [8, -20], [12, -6]]) O(x, y, 5, b); },
    cloth: () => { P('M-42 -36H30V-12H-42Z'); O(30, -24, 14); O(30, -24, 6, b); P('M-34 -12H18V34C10 42 2 26 -8 34S-26 42 -34 34Z'); for (const [x, y] of [[-22, 2], [-6, 12], [8, 0], [-22, 22], [8, 22]]) O(x, y, 4.5, b); L('M-34 -11H18', 3, b); },
    stamp: () => { P('M-36 -40H36V40H-36Z'); for (let q = -30; q <= 30; q += 15) { O(q, -41, 5, b); O(q, 41, 5, b); O(-37, q, 5, b); O(37, q, 5, b); } P('M-22 -26H22V26H-22Z', b); P('M-18 20L-4 -4L6 10L12 2L18 20Z'); O(9, -12, 6); },
  };
  (S[k] || S.basket)();
};
const icon = (g, k, x, y, s, a, b) => { g.save(); g.translate(x, y); g.scale(s / 100, s / 100); ICON(g, k, a, b); g.restore(); };

// 一行字：字距固定、置中在 cx；回傳總寬。圓體本身偏細，描一圈加粗
function line(g, t, cx, y, fs, gap, font, col) {
  const ch = [...t]; g.font = `${fs}px ${fam(font)}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = g.strokeStyle = col; g.lineJoin = 'round'; g.lineWidth = { round: 0.05, kai: 0.04 }[font] * fs || 0;
  ch.forEach((q, k) => { const x = cx + (k - (ch.length - 1) / 2) * gap; g.fillText(q, x, y); if (font === 'round' || font === 'kai') g.strokeText(q, x, y); });
  return ch.length * gap;
}

export const SIGN_CAP = 40;   // 橫式左右兩端各 40 像素：招牌比較寬的時候只拉長端點與內容之間的素面，字不會被拉寬
// far＝遠看用的簡化版：只拿掉小字（GPT 2026-12-29：騎車時主字要一秒讀得出來）。
// 店名與圖示的位置一定要跟近看的一樣：顯示卡會把兩層混在一起，位置不同就會疊出殘影；也不要加粗，筆畫多的字會糊成一團
export function drawFascia(g, x, y, W, H, t, far = false) {
  const { font, look: [bg, ink, acc], icon: ic, sub, lay } = of(t), n = [...t].length;
  g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // 上緣受光、下緣暗：板子有厚度
  g.fillStyle = 'rgba(255,248,224,.30)'; g.fillRect(0, 0, W, 5); g.fillStyle = 'rgba(60,26,20,.22)'; g.fillRect(0, H - 7, W, 7);
  if (lay === 2) {
    // 老店：上下兩條線、店名放大、字距拉開
    g.fillStyle = acc; g.fillRect(0, 13, W, 4); g.fillRect(0, H - 19, W, 4);
    line(g, t, W / 2, H / 2 + 1, 88, Math.min(116, 440 / n), font, ink);
  } else {
    const box = 92, fs = Math.min(90, 392 / n), gap = fs * (n < 3 ? 1.35 : n < 4 ? 1.16 : 1.03), tw = n * gap, all = box + 12 + tw, x0 = (W - all) / 2;
    if (lay === 1) { g.fillStyle = acc; g.beginPath(); g.roundRect(x0 - 4, 13, box, H - 30, 12); g.fill(); icon(g, ic, x0 + box / 2 - 4, H / 2 - 2, 72, bg, acc); }
    else icon(g, ic, x0 + box / 2 - 4, H / 2 - 1, 92, acc, bg);
    const cx = x0 + box + 12 + tw / 2;
    line(g, t, cx, sub ? H * 0.42 : H / 2, fs, gap, font, ink);
    if (sub && !far) { const m = [...sub].length, sg = Math.min(27, Math.max(tw, 120) / m); line(g, sub, cx, H * 0.855, Math.min(20, sg * 0.94), sg, 'gothic', acc); }
  }
  g.restore();
}
export function drawBlade(g, x, y, W, H, t, far = false) {
  const { font, look: [bg, ink, acc], icon: ic, sub } = of(t), n = [...t].length;
  g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // 上面色塊放圖示，下面直寫店名，最底下一條小字
  g.fillStyle = acc; g.fillRect(0, 0, W, W * 0.94); icon(g, ic, W / 2, W * 0.47, 84, bg, acc);
  const y0 = W * 0.94 + 14, y1 = H - (sub ? 58 : 18), step = Math.min((y1 - y0) / n, 128), fs = Math.min(100, step * 0.9), mid = (y0 + y1) / 2;
  [...t].forEach((q, k) => line(g, q, W / 2, mid + (k - (n - 1) / 2) * step, fs, fs, font, ink));
  if (sub) { g.fillStyle = acc; g.fillRect(0, H - 50, W, 50); const m = [...sub].length, sg = Math.min(26, 112 / m); if (!far) line(g, sub, W / 2, H - 25, sg * 0.96, sg, 'gothic', bg); }
  g.fillStyle = 'rgba(60,26,20,.18)'; g.fillRect(0, 0, 4, H); g.fillRect(W - 4, 0, 4, H);
  g.restore();
}

// 字型載好以後叫大家重畫。抓不到字型就維持系統字，遊戲照跑
const jobs = []; let ready = false;
export function whenFonts(f) { if (ready) f(); else jobs.push(f); }
if (typeof FontFace !== 'undefined' && typeof document !== 'undefined') Promise.allSettled(Object.entries(FILES).map(([k, f]) => new FontFace('Sign-' + k, `url(${new URL(DIR + f + '.woff2', import.meta.url).href})`).load().then((q) => document.fonts.add(q))))
  .then(() => { ready = true; jobs.splice(0).forEach((f) => f()); });
export const SIGN_NAMES = SHOP;
