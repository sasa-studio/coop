// 小檢定的結果卡（1080×1350，IG／Threads 直式比例）。收衣服、穿雨衣共用這個版型，各作品只給文字和數字。
// 版面原則：手機上這張卡只有三百多 px 寬，所以稱號、分數、等第章要大到縮小後還一眼看得懂；每回合的細項放下半部。
// 不用 ctx.roundRect（iOS 15 以下沒有），圓角自己畫。
const INK = '#3b2a20', PAPER = '#f6efe3', CREAM = '#fffaf1', ACCENT = '#e8743b', RED = '#c8402f';
const SANS = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const SERIF = '"Noto Serif TC","Songti TC","PMingLiU",serif';

// 分數的顏色：高分綠、中間橘、低分紅（跟每回合的橫條同一套）
export const scoreColor = (s, hi = 78) => (s >= hi ? '#2f8f5b' : s >= 50 ? '#e8a33b' : RED);

function rr(x, X, Y, W, H, R) {
  x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R);
  x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath();
}
// 字太長就縮小到放得下（各家手機字型寬度不一樣，不能寫死）
function fit(x, text, weight, family, size, maxW, min = 20) {
  let s = size;
  for (;;) { x.font = `${weight} ${s}px ${family}`; if (s <= min || x.measureText(text).width <= maxW) return s; s -= 2; }
}
// 講評分行：放得下就一行；要兩行就優先在逗號後面斷，沒有逗號就對半分，不讓最後一行只剩一兩個字。
// 標點不放行首。
const PUNCT = '，。！？、：；」）';
function lines(x, text, maxW) {
  const w = (t) => x.measureText(t).width;
  const total = w(text);
  if (total <= maxW) return [text];
  const ch = [...text];
  const n = Math.ceil(total / maxW);
  if (n === 2) {
    let best = -1, bestD = 1e9;
    for (let i = 1; i < ch.length - 1; i++) {
      if (!'，、：；。！？'.includes(ch[i - 1]) || PUNCT.includes(ch[i])) continue;
      const a = w(ch.slice(0, i).join('')), b = w(ch.slice(i).join(''));
      if (a > maxW || b > maxW) continue;
      const d = Math.abs(a - b);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best > 0) return [ch.slice(0, best).join(''), ch.slice(best).join('')];
  }
  const out = []; let line = '';
  const target = total / n;
  ch.forEach((c, i) => {
    line += c;
    const next = ch[i + 1];
    if (out.length < n - 1 && next && !PUNCT.includes(next) && w(line) >= target - 6) { out.push(line); line = ''; }
  });
  if (line) out.push(line);
  return out;
}

// o：{ quiz: 作品設定（title、label、unit、cta、site）, grade: { g, name, say }, score, hi: 幾分以上算綠色,
//      rows: [{ day, a, b, score }]（三回合）, notes: [最多兩句], face: 沙沙表情圖（還沒載好可以給 null）, date: '2026.12.23' }
export function drawCard(o) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext('2d');
  const { quiz, grade, score } = o;
  x.lineJoin = 'round'; x.lineCap = 'round'; x.textBaseline = 'alphabetic';
  x.fillStyle = PAPER; x.fillRect(0, 0, 1080, 1350);

  // 卡片本體：圓角、粗框，上面一條深色抬頭、下面一條橘色邀請
  const FX = 36, FY = 36, FW = 1008, FH = 1278, FR = 40;
  x.save(); rr(x, FX, FY, FW, FH, FR); x.clip();
  x.fillStyle = CREAM; x.fillRect(FX, FY, FW, FH);
  x.fillStyle = INK; x.fillRect(FX, FY, FW, 164);
  x.fillStyle = ACCENT; x.fillRect(FX, FY + FH - 96, FW, 96);
  x.restore();
  x.beginPath(); x.moveTo(FX, FY + FH - 96); x.lineTo(FX + FW, FY + FH - 96); x.lineWidth = 6; x.strokeStyle = INK; x.stroke();
  rr(x, FX, FY, FW, FH, FR); x.lineWidth = 8; x.strokeStyle = INK; x.stroke();

  // 抬頭
  x.textAlign = 'left'; x.fillStyle = PAPER;
  x.font = `700 36px ${SANS}`; x.fillText('沙沙天氣台　檢定成績單', 84, 104);
  x.fillStyle = '#ffb98a'; fit(x, quiz.title, 800, SANS, 44, 700); x.fillText(quiz.title, 84, 164);
  if (o.date) { x.textAlign = 'right'; x.fillStyle = 'rgba(246,239,227,.7)'; x.font = `500 28px ${SANS}`; x.fillText(o.date, 996, 104); }

  // 稱號
  x.textAlign = 'left'; x.fillStyle = 'rgba(59,42,32,.78)';
  x.font = `500 32px ${SANS}`; x.fillText(quiz.label, 84, 258);
  x.fillStyle = INK;
  const ns = fit(x, grade.name, 900, SERIF, 130, 912, 60);
  x.fillText(grade.name, 80, 282 + ns * 0.9);

  // 沙沙和講評
  const top = 436;
  if (o.face) x.drawImage(o.face, 30, top - 14, 384, 384);
  const bx = 414, bw = 582, pad = 28;
  x.font = `700 38px ${SANS}`;
  // 先分行再畫框，講評長短不一
  const say = lines(x, grade.say, bw - pad * 2);
  const bh = pad * 2 + say.length * 52 - 10;
  rr(x, bx, top, bw, bh, 26); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 5; x.strokeStyle = INK; x.stroke();
  // 對話框的小尾巴指向沙沙
  x.beginPath(); x.moveTo(bx + 3, top + 40); x.lineTo(bx - 24, top + 60); x.lineTo(bx + 3, top + 78); x.fillStyle = '#fff'; x.fill();
  x.beginPath(); x.moveTo(bx, top + 40); x.lineTo(bx - 24, top + 60); x.lineTo(bx, top + 78); x.stroke();
  x.fillStyle = INK; say.forEach((l, i) => x.fillText(l, bx + pad, top + pad + 34 + i * 52));

  // 分數（大字）
  const sy = top + 332;
  x.fillStyle = 'rgba(59,42,32,.78)'; x.font = `500 32px ${SANS}`; x.fillText(quiz.unit, 418, sy - 132);
  x.fillStyle = scoreColor(score, o.hi);
  x.font = `900 146px ${SANS}`; const num = String(score); x.fillText(num, 410, sy);
  const nw = x.measureText(num).width;
  x.font = `900 74px ${SANS}`; x.fillText('%', 410 + nw + 8, sy);

  // 等第章：蓋歪一點比較像真的印章
  x.save(); x.translate(876, sy - 58); x.rotate(-0.14); x.globalAlpha = 0.93;
  x.strokeStyle = RED; x.fillStyle = RED;
  x.lineWidth = 10; x.beginPath(); x.arc(0, 0, 104, 0, 7); x.stroke();
  x.lineWidth = 3.5; x.beginPath(); x.arc(0, 0, 87, 0, 7); x.stroke();
  x.textAlign = 'center';
  const two = grade.g.length > 1;
  x.font = `900 ${two ? 78 : 112}px ${SERIF}`; x.fillText(grade.g, 0, two ? 27 : 40);
  x.restore();

  // 三回合
  const ry = 834, rh = 86, gap = 10;
  o.rows.forEach((r, i) => {
    const y = ry + i * (rh + gap);
    rr(x, 84, y, 912, rh, 20); x.fillStyle = PAPER; x.fill(); x.lineWidth = 3.5; x.strokeStyle = INK; x.stroke();
    x.textAlign = 'left'; x.fillStyle = INK;
    x.font = `800 34px ${SANS}`; x.fillText(r.day, 112, y + 45);
    x.font = `500 30px ${SANS}`; x.fillText(r.a, 216, y + 44);
    x.textAlign = 'right'; fit(x, r.b, 500, SANS, 30, 400); x.fillText(r.b, 968, y + 44);
    rr(x, 112, y + 59, 856, 12, 6); x.fillStyle = '#e4d6bd'; x.fill();
    const w = Math.max(12, 856 * Math.max(0, Math.min(100, r.score)) / 100);
    rr(x, 112, y + 59, w, 12, 6); x.fillStyle = scoreColor(r.score, o.hi); x.fill();
  });

  // 小評語（最多兩句）
  x.textAlign = 'left'; x.fillStyle = 'rgba(59,42,32,.85)';
  const ny = ry + 3 * (rh + gap) + 28;
  (o.notes || []).slice(0, 2).forEach((n, i) => { const t = '・' + n; fit(x, t, 500, SANS, 28, 912); x.fillText(t, 78, ny + i * 40); });

  // 邀請
  x.textAlign = 'center'; x.fillStyle = '#fff';
  const foot = `${quiz.cta}　${quiz.site}`;
  fit(x, foot, 800, SANS, 36, 920); x.fillText(foot, 540, FY + FH - 96 + 62);
  return c;
}
