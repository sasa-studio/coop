// 沙沙世紀大拔河：規則與計分（純函式，不碰畫面，方便測試）
// 一週分成 1008 個回合（每 10 分鐘一回合）。每回合拉得多的一隊贏那一回合；本週贏最多回合的隊伍拿冠軍。
// 用「回合數」而不是總點擊數：最後一刻灌票翻不了盤，每 10 分鐘都有新的勝負。

export const ROUND_MIN = 10;
export const ROUNDS_PER_WEEK = 7 * 24 * 60 / ROUND_MIN; // 1008
export const MAX_PER_SEND = 30;    // 一次最多送多少力（規則也擋）
export const SEND_GAP_MS = 2200;   // 兩次送出至少隔多久（規則擋 1.8 秒，留網路誤差）
export const STAMINA = 120;        // 每回合每人力氣（按一下扣 1）
export const ROUND_CAP = 900;      // 每人每回合最多出力（規則也擋）＝120 × 3 × 1.5 × 1.6 再取整

// 伺服器時間校正（手機時鐘不準也不會寫錯回合）。
// est：目前最好的估計；off：畫面與節拍實際用的值。
// 兩個分開的原因：每次寫入成功都會拿到一筆「伺服器時間 − 手機收到回應的時間」，但回程網路延遲每次不一樣，
// 直接拿來用的話節拍會跟著前後抖（行動網路抖幾十毫秒，剛好是「完美」的判定寬度）。
// 所以 off 只在差很多（超過 0.25 秒）時才馬上跟，小的修正等玩家沒在按的空檔再用 clockSettle() 對齊。
export const clock = { off: 0, est: 0, samples: [] };
export const serverNow = () => Date.now() + clock.off;
// sample＝伺服器時間 − 手機收到回應那一刻的時間。回程延遲只會讓它偏小，所以取最近 20 筆裡最大的當估計。
export function clockSample(sample) {
  if (!Number.isFinite(sample)) return;
  const s = clock.samples;
  if (s.length && Math.abs(sample - clock.est) > 2000) s.length = 0; // 手機時間被改過：舊樣本全部作廢
  s.push(sample); if (s.length > 20) s.shift();
  clock.est = Math.max(...s);
  if (Math.abs(clock.est - clock.off) > 250) clock.off = clock.est;
}
// 粗校正（開頁面時用主機回應的 Date 標頭，只準到秒）：跟現在用的值差超過 1.5 秒才採用；已經有細校正就不用
export function clockCoarse(off) {
  if (!Number.isFinite(off) || clock.samples.length || Math.abs(off - clock.off) <= 1500) return;
  clock.off = clock.est = off;
}
// 沿用上次對時的結果（同一個分頁重新整理時用，之後照樣會再校正）
export function clockRestore(off) { if (Number.isFinite(off) && !clock.samples.length) clock.off = clock.est = off; }
// 把小修正對齊進來（玩家沒在按的空檔呼叫）。差不到 min 毫秒就不動，節拍才不會為了一點點誤差一直微調
export function clockSettle(min = 0) { if (Math.abs(clock.est - clock.off) > min) clock.off = clock.est; }
// 資料庫裡的「週」：1970 年起第幾個台北週（週一 00:00 起算）。規則用同一條公式算，所以只能寫進現在這一週。
export function epochWeek(nowMs = serverNow()) { return Math.floor((nowMs + 8 * 3600e3 - 4 * 864e5) / (7 * 864e5)); }
export const dataWeek = (nowMs = serverNow()) => 'w' + epochWeek(nowMs);

// 台北時間：從本週一 00:00 起算第幾個回合（0～1007），key 補零成 4 碼方便照字串排序
export function roundIndex(nowMs = serverNow()) {
  const d = new Date(nowMs + 8 * 3600e3);
  const day = (d.getUTCDay() + 6) % 7;
  const min = day * 1440 + d.getUTCHours() * 60 + d.getUTCMinutes();
  return Math.floor(min / ROUND_MIN);
}
export const roundKey = (i) => String(i).padStart(4, '0');
// 這回合還剩幾秒
export function roundLeft(nowMs = serverNow()) {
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
export function weatherNow(nowMs = serverNow()) {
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

// ───────── 嘿咻節奏 ─────────
// 拔河靠的是全隊一起喊「嘿、咻」同時出力，不是亂拉。節拍照手機時鐘算，同一派的人看到的節拍一樣。
// 回合前 9 分鐘每拍 0.8 秒；最後 1 分鐘「最後衝刺」每拍 0.6 秒。
export const BEAT = 0.8, SPRINT_BEAT = 0.6, SPRINT_AT = ROUND_MIN * 60 - 60;
const SPRINT_K0 = SPRINT_AT / BEAT; // 衝刺開始時已經過了幾拍（675）
export const PERFECT = 0.07, GOOD = 0.15; // 離節拍多近算完美／不錯（秒）
export const RUSH_GAP = 0.28;             // 跟上一下隔不到這麼久＝太急了
// 回合開始後第 sec 秒：第幾拍（小數）與這拍多長
export function beatPos(sec) {
  if (sec < SPRINT_AT) return { k: sec / BEAT, period: BEAT, sprint: false };
  return { k: SPRINT_K0 + (sec - SPRINT_AT) / SPRINT_BEAT, period: SPRINT_BEAT, sprint: true };
}
// 第 k 拍在回合第幾秒
export function beatTime(k) { return k <= SPRINT_K0 ? k * BEAT : SPRINT_AT + (k - SPRINT_K0) * SPRINT_BEAT; }
export const roundSec = (nowMs = serverNow()) => ROUND_MIN * 60 - roundLeft(nowMs);
export const BASE = { perfect: 3, good: 2, miss: 0.3 };
export const comboMult = (combo) => 1 + Math.min(0.5, combo * 0.05);

// 一位玩家的節奏判定。tap() 回傳 { kind, power, combo }：
//   perfect／good：準，力氣大、連段加成；miss：偏了，力氣很小；
//   rush：跟上一下太近（狂點），不給力也不扣力氣，連段歸零；tired：這回合力氣用完。
// 狂點的人幾乎每下都是 rush；慢慢亂按的人多半是 miss，同樣 120 點力氣只換到準的人四分之一的力。
export class Rhythm {
  constructor(stamina = STAMINA) { this.stamina = stamina; this.combo = 0; this.cal = 0; this.last = -1e9; this.usedBeat = -1; }
  // sec：回合第幾秒；env：落後加成×天氣（最多算 1.6）
  tap(sec, env = 1) {
    let gap = sec - this.last; this.last = sec;
    if (gap < 0) gap = 1e9; // 時間往回跳（時鐘剛校正）不算狂點
    if (gap < RUSH_GAP) { this.combo = 0; return { kind: 'rush', power: 0, combo: 0 }; }
    if (this.stamina <= 0) return { kind: 'tired', power: 0, combo: this.combo };
    const t = sec - this.cal; // 扣掉這支手機慣性的早按／晚按
    const k = Math.round(beatPos(t).k);
    const d = t - beatTime(k);
    let kind = Math.abs(d) <= PERFECT ? 'perfect' : Math.abs(d) <= GOOD ? 'good' : 'miss';
    if (kind !== 'miss' && k === this.usedBeat) kind = 'miss'; // 同一拍只有第一下算準
    if (kind !== 'miss') { this.usedBeat = k; this.combo++; this.cal = Math.max(-0.1, Math.min(0.1, this.cal + 0.2 * d)); } else this.combo = 0;
    this.stamina--;
    const power = BASE[kind] * (kind === 'miss' ? 1 : comboMult(this.combo)) * Math.min(1.6, env);
    return { kind, power, combo: this.combo };
  }
}

// 上週結果：整週的回合表 → { a, b, winner }（winner 是 'a'／'b'／''；一回合都沒人拉回傳 null）
export function lastWeekResult(rounds) {
  if (!rounds || !Object.keys(rounds).length) return null;
  const t = tally(rounds, ROUNDS_PER_WEEK);
  return { ...t, winner: t.a > t.b ? 'a' : t.b > t.a ? 'b' : '' };
}
