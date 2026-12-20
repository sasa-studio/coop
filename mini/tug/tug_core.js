// 沙沙世紀大拔河：規則與計分（純函式，不碰畫面，方便測試）
// 一週分成 1008 個回合（每 10 分鐘一回合）。每回合拉得多的一隊贏那一回合；本週贏最多回合的隊伍拿冠軍。
// 用「回合數」而不是總點擊數：最後一刻灌票翻不了盤，每 10 分鐘都有新的勝負。

export const ROUND_MIN = 10;
export const ROUNDS_PER_WEEK = 7 * 24 * 60 / ROUND_MIN; // 1008
export const MAX_PER_SEND = 60;   // 一次最多送幾下（規則也擋）
export const MAX_TAP_PER_SEC = 12; // 一秒最多算幾下

// 台北時間：從本週一 00:00 起算第幾個回合（0～1007），key 補零成 4 碼方便照字串排序
export function roundIndex(nowMs = Date.now()) {
  const d = new Date(nowMs + 8 * 3600e3);
  const day = (d.getUTCDay() + 6) % 7;
  const min = day * 1440 + d.getUTCHours() * 60 + d.getUTCMinutes();
  return Math.floor(min / ROUND_MIN);
}
export const roundKey = (i) => String(i).padStart(4, '0');
// 這回合還剩幾秒
export function roundLeft(nowMs = Date.now()) {
  const d = new Date(nowMs + 8 * 3600e3);
  const sec = (d.getUTCMinutes() % ROUND_MIN) * 60 + d.getUTCSeconds() + d.getUTCMilliseconds() / 1000;
  return ROUND_MIN * 60 - sec;
}

// 繩子位置：-1（全在 a 隊那邊）～ +1（全在 b 隊那邊）。本回合為主，上一回合算一半，避免剛換回合時繩子突然歸零。
export function ropePos(cur, prev) {
  const a = (cur?.a || 0) + 0.5 * (prev?.a || 0);
  const b = (cur?.b || 0) + 0.5 * (prev?.b || 0);
  const diff = b - a;
  return Math.tanh(diff / (25 + 0.12 * (a + b)));
}
// 落後的一方力氣變大（最多 1.8 倍），比分不會一面倒
export function comeback(side, pos) {
  const behind = side === 'a' ? pos : -pos; // 繩子往對方那邊＝自己落後
  return 1 + Math.max(0, Math.min(1, behind)) * 0.8;
}

// 每小時第 20～29 分鐘有一陣「沙沙天氣台突發天氣」，用小時編號決定，全台一致
const EVENTS = [
  null,
  { kind: 'wind', side: 'a', mult: 1.3, text: '順風往{a}吹：{a}拉起來更有力' },
  { kind: 'wind', side: 'b', mult: 1.3, text: '順風往{b}吹：{b}拉起來更有力' },
  { kind: 'rain', side: null, mult: 0.8, text: '午後雷陣雨：繩子變滑，兩隊都拉不太動' },
];
export function weatherNow(nowMs = Date.now()) {
  const d = new Date(nowMs + 8 * 3600e3);
  const m = d.getUTCMinutes();
  if (m < 20 || m >= 30) return null;
  const h = Math.floor((nowMs + 8 * 3600e3) / 3600e3);
  const e = EVENTS[(h * 7 + 3) % EVENTS.length];
  return e;
}
export function weatherMult(side, ev) {
  if (!ev) return 1;
  if (ev.kind === 'rain') return ev.mult;
  return ev.side === side ? ev.mult : 1;
}

// 一整週的回合表 → 兩隊各贏幾回合（目前這回合還沒結束不算；兩隊都 0 不算；平手不算）
export function tally(rounds, curIdx) {
  let a = 0, b = 0;
  for (const [k, v] of Object.entries(rounds || {})) {
    if (Number(k) >= curIdx) continue;
    const ra = v?.a || 0, rb = v?.b || 0;
    if (ra > rb) a++; else if (rb > ra) b++;
  }
  return { a, b };
}

// 點擊節流：一秒最多 MAX_TAP_PER_SEC 下（連點外掛或手指亂拍都不會灌爆）
export class TapMeter {
  constructor() { this.times = []; }
  tap(now) {
    this.times = this.times.filter((t) => now - t < 1000);
    if (this.times.length >= MAX_TAP_PER_SEC) return false;
    this.times.push(now); return true;
  }
}
