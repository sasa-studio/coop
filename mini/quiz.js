// 小檢定共用的「傳給朋友之後」流程：朋友戰帖、個人最佳、分享網址。收衣服、穿雨衣都用這一份。
// 分享網址長這樣：<作品網址>r/<等第 id>/?s=<分數>。那一頁是靜態頁，只負責讓 LINE／Threads 的預覽顯示「我拿到某某稱號」，
// 人點進來會馬上轉回作品首頁，並帶上 ?from=<等第 id>&s=<分數>，開場就看得到朋友的成績。

// 讀網址上的朋友戰帖。等第不認得就當沒有；分數跟等第對不起來（被亂改）就只顯示稱號。
export function readDare(grades, search = location.search) {
  try {
    const q = new URLSearchParams(search);
    const grade = grades.find((g) => g.id === q.get('from'));
    if (!grade) return null;
    const raw = q.get('s');
    const s = raw !== null && /^\d{1,3}$/.test(raw) ? Number(raw) : NaN;
    const ok = s >= 0 && s <= 100 && grades.find((g) => s >= g.min) === grade;
    return { grade, score: ok ? s : null };
  } catch { return null; }
}

export const shareUrl = (quiz, grade, score) => `${quiz.url}r/${grade.id}/?s=${score}`;

// 個人最佳：{ s: 最高分, n: 玩過幾次 }。無痕模式存不了就每次都當第一次。
const key = (game) => `sasa-mini-best-${game}`;
export function getBest(game) {
  try {
    const v = JSON.parse(localStorage.getItem(key(game)) || 'null');
    return v && Number.isFinite(v.s) ? { s: v.s, n: Number(v.n) || 1 } : null;
  } catch { return null; }
}
// 記下這次的分數，回傳 { prev: 之前的最高分（沒有就 null）, isNew: 有沒有破紀錄, n: 這是第幾次 }
export function saveBest(game, score) {
  const old = getBest(game);
  const n = (old ? old.n : 0) + 1;
  try { localStorage.setItem(key(game), JSON.stringify({ s: old ? Math.max(old.s, score) : score, n })); } catch { /* 無痕模式 */ }
  return { prev: old ? old.s : null, isNew: !!old && score > old.s, n };
}

// 一個工作階段只算一次（例如「從朋友的連結進來」）
export function oncePerSession(name) {
  try {
    if (sessionStorage.getItem(name)) return false;
    sessionStorage.setItem(name, '1');
  } catch { /* 存不了就照算 */ }
  return true;
}

// 台北時間的今天，印在成績單上
export function todayText() {
  return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '.');
}

// 結果頁那一行話：跟朋友比，或跟自己的紀錄比
export function verdict({ score, dare, rec, unit, again }) {
  if (dare && dare.score !== null) {
    const d = score - dare.score;
    if (d > 0) return `你 ${score}%，朋友 ${dare.score}%。你贏了，傳回去給他看。`;
    if (d === 0) return `你跟朋友一樣是 ${score}%。${again}，分出高下。`;
    return `你 ${score}%，朋友 ${dare.score}%，還差 ${-d}%。${again}，討回來。`;
  }
  if (dare) return score >= dare.grade.min ? `朋友是「${dare.grade.name}」，你沒有輸。傳回去給他看。` : `朋友是「${dare.grade.name}」，你還差一點。${again}。`;
  if (rec.isNew) return `個人新紀錄：${unit} ${score}%（之前最高 ${rec.prev}%）。`;
  if (rec.prev !== null && rec.prev > score) return `你的最高紀錄是 ${rec.prev}%，這次 ${score}%。`;
  return '傳給朋友，看誰比較厲害。';
}
