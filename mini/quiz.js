// 小檢定共用的「玩完之後」流程：結果卡、分享、朋友戰帖、個人最佳、縣市大賽。新作品在自己的 JS 裡呼叫一次 setupQuiz 就全部接好。
// 分享網址長這樣：<作品網址>r/<等第 id>/?s=<分數>。那一頁是靜態頁，只負責讓 LINE／Threads 的預覽顯示「我拿到某某稱號」，
// 人點進來會馬上轉回作品首頁，並帶上 ?from=<等第 id>&s=<分數>，開場就看得到朋友的成績。
import { COUNTIES, countyName, myCounty, setMyCounty, rallyPoints, addRally, board, logPlay } from './rally.js';
import { mountShare } from './share.js';
import { drawCard } from './card.js';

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

// ───────── 玩完之後的整套畫面 ─────────
// 頁面要有這些 id：scr-title（裡面有 .lead）、btn-start、scr-result、res-img、rally。
// 其他新區塊（dare、best、res-line、share、next）找不到就自己建：主機快取讓回訪的人在上線後幾分鐘內拿到舊版 HTML。
// o：{
//   quiz：作品設定（grades.js 的 QUIZ：id、title、url、site、label、unit、cta、short、again、hi、days、saveName、tails、next）
//   grades：等第表（高到低）
//   summary()：回傳 { score, grade, notes, R }
//   row(r, i)：每回合那一列的兩段字 { a, b }
//   small(face)：遊戲裡已經載好的小圖（大圖還沒到時先用）
//   rounds：總共幾回合（預先載大圖時用來算還有可能拿到哪些等第）
//   enter()：切到結果畫面；live()：現在是不是還停在結果畫面
// }
// 回傳 { showResult(), preloadFaces(results), dare }
export function setupQuiz(o) {
  const { quiz, grades } = o;
  const $ = (id) => document.getElementById(id);
  const ensure = (id, tag, cls, place) => {
    let el = $(id);
    if (!el) { el = document.createElement(tag); el.id = id; if (cls) el.className = cls; place(el); }
    return el;
  };
  const gradeOf = (s) => grades.find((g) => s >= g.min);
  const dare = readDare(grades); // 朋友的成績（從分享連結進來才有）
  if (dare && oncePerSession(`sasa-mini-in-${quiz.id}`)) logPlay(`${quiz.id}in`);
  // 進站計數（每支裝置每天一次，主控台 mini/plays/<作品>v）。動態載入：計數那支檔就算壞了，遊戲照常
  import('./visit.js').then((m) => m.countVisit(quiz.id)).catch(() => {});

  // 結果卡上的沙沙用 512px 大圖（遊戲裡的小圖放大會糊）。最後一回合開始時，先把還有可能拿到的等第載好。
  const bigFaces = {};
  function bigFace(face, onload) {
    let im = bigFaces[face];
    if (!im) { im = bigFaces[face] = new Image(); im.src = `../art/sasa_${face}_512.webp`; }
    if (onload && !(im.complete && im.naturalWidth)) im.addEventListener('load', onload, { once: true });
    return im;
  }
  function preloadFaces(results) {
    const sum = results.reduce((a, r) => a + r.score, 0);
    const lo = sum / o.rounds, hi = (sum + 100 * (o.rounds - results.length)) / o.rounds;
    grades.forEach((g, i) => { if (g.min <= hi && (i ? grades[i - 1].min : 101) > lo) bigFace(g.face); });
  }

  let cardBlob = null, cardSeq = 0;
  function paintCard() {
    const { score, grade, notes, R } = o.summary();
    const seq = ++cardSeq;
    // 大圖還沒到就先用小圖，到了再重畫一次（還停在同一張結果才換）
    const big = bigFace(grade.face, () => { if (seq === cardSeq && o.live()) paintCard(); });
    const small = o.small(grade.face);
    const face = big.complete && big.naturalWidth ? big : small && small.complete && small.naturalWidth ? small : null;
    const c = drawCard({
      quiz, grade, score, hi: quiz.hi, notes, face, date: todayText(),
      rows: R.map((r, i) => ({ day: quiz.days[i], score: r.score, ...o.row(r, i) })),
    });
    const img = $('res-img');
    img.src = c.toDataURL('image/png');
    img.alt = `檢定結果卡：${grade.g}「${grade.name}」，${quiz.unit} ${score}%`;
    cardBlob = null; c.toBlob((b) => { if (seq === cardSeq) cardBlob = b; }, 'image/png');
  }

  function paintTitle() {
    const lead = document.querySelector('#scr-title .lead');
    const d = ensure('dare', 'p', 'dare', (el) => lead.before(el));
    d.hidden = !dare;
    if (dare) {
      d.textContent = '';
      const b = document.createElement('b'); b.textContent = `朋友拿到${dare.grade.g}「${dare.grade.name}」`;
      d.append(b, dare.score !== null ? `${quiz.unit} ${dare.score}%。${quiz.cta}。` : `${quiz.cta}。`);
    }
    const best = getBest(quiz.id);
    const p = ensure('best', 'p', 'fine best', (el) => $('btn-start').after(el));
    p.hidden = !best;
    if (best) { const g = gradeOf(best.s); p.textContent = `你的最高紀錄：${g.g}「${g.name}」${best.s}%`; }
    fitMascot();
  }
  // 站在開場面板上緣打招呼的沙沙（頁面有放 .mascot 才有）：面板太高、上面站不下（頭會超出畫面）就收起來，面板也改回可以捲。
  // 用 offsetTop 量：面板彈出來的動畫是 transform，不影響這個數字。
  function fitMascot() {
    const panel = $('scr-title'), m = panel && panel.querySelector('.mascot');
    if (!m) return;
    m.hidden = false; panel.classList.add('with-mascot');
    if (panel.hidden || getComputedStyle(m).display === 'none') return; // 面板沒顯示量不到；矮螢幕樣式本來就不放
    if (panel.offsetTop + panel.clientTop + m.offsetTop < 6) { m.hidden = true; panel.classList.remove('with-mascot'); }
  }
  addEventListener('resize', fitMascot);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitMascot, () => { }); // 字型載好後面板高度會變一點

  function shareText() {
    const { score, grade } = o.summary();
    return `我的${quiz.short}拿到${grade.g}「${grade.name}」，${quiz.unit} ${score}%。${score >= quiz.hi ? quiz.tails.good : quiz.tails.bad}`;
  }
  // 玩完還想玩：帶去別件小檢定和本週拔河
  function nextBox() {
    const box = ensure('next', 'div', 'next', (el) => $('rally').before(el));
    if (box.firstChild) return;
    for (const [href, k, t] of quiz.next) {
      const a = document.createElement('a'); a.href = href;
      const i = document.createElement('i'); i.textContent = k;
      // 標題裡的 \u200b 是「這裡可以換行」：切成一段一段不會從中間斷開的小塊，窄手機上才不會只剩一個字掉到下一行
      const b = document.createElement('b');
      for (const seg of t.split('\u200b')) { const sp = document.createElement('span'); sp.textContent = seg; b.appendChild(sp); }
      a.append(i, b); box.appendChild(a);
    }
  }

  let share = null;
  function showResult() {
    const { score, grade } = o.summary();
    const rec = saveBest(quiz.id, score);
    paintCard();
    // 舊版頁面上的兩顆舊按鈕拿掉，換成新的分享列
    for (const id of ['btn-share', 'btn-save']) { const b = $(id); if (b) b.remove(); }
    const line = ensure('res-line', 'p', 'res-line', (el) => $('res-img').after(el));
    line.textContent = verdict({ score, dare, rec, unit: quiz.unit, again: quiz.again });
    const box = ensure('share', 'div', '', (el) => line.after(el));
    if (!share) {
      share = mountShare(box, {
        game: quiz.id, text: shareText, url: () => { const s = o.summary(); return shareUrl(quiz, s.grade, s.score); },
        blob: () => cardBlob, img: $('res-img'), fileName: `${quiz.id}.png`, saveName: quiz.saveName,
      });
    } else share.update();
    nextBox();
    o.enter();
    $('scr-result').scrollTop = 0;
    logPlay(`${quiz.id}g${grade.id}`);
    paintTitle();
    rallyBox(score);
  }

  // ───── 縣市大賽：玩完替自己的縣市加分 ─────
  let rallyDone = false;
  function rallyBox(score) {
    const box = $('rally'); rallyDone = false;
    const pts = rallyPoints(score);
    const c = myCounty();
    if (c) { sendRally(c, pts); return; }
    box.innerHTML = '<h3>沙沙天氣台 縣市大賽</h3><p>這次可以替你的縣市加 <b></b> 分。每週一重新計分。</p><select id="rally-pick"><option value="">選你的縣市</option></select><button class="btn primary" id="rally-go" type="button">替這個縣市加分</button>';
    box.querySelector('b').textContent = pts;
    const sel = $('rally-pick');
    for (const [k, n] of COUNTIES) { const op = document.createElement('option'); op.value = k; op.textContent = n; sel.appendChild(op); }
    $('rally-go').onclick = () => { if (!sel.value) { sel.focus(); return; } setMyCounty(sel.value); sendRally(sel.value, pts); };
  }
  async function sendRally(c, pts) {
    const box = $('rally');
    if (rallyDone) return; rallyDone = true;
    box.innerHTML = '<h3>沙沙天氣台 縣市大賽</h3><p>正在替你的縣市加分……</p>';
    let ok = true;
    try { await addRally(c, pts); } catch { ok = false; }
    let list = [];
    try { list = await board(); } catch { /* 讀不到就只顯示文字 */ }
    const rank = list.findIndex((x) => x.c === c) + 1;
    box.innerHTML = '';
    const h = document.createElement('h3'); h.textContent = '沙沙天氣台 縣市大賽'; box.appendChild(h);
    const p = document.createElement('p');
    p.textContent = ok
      ? `你替${countyName(c)}加了 ${pts} 分。` + (rank ? `${countyName(c)}本週第 ${rank} 名。` : '')
      : '天氣台今天連不上，分數先沒加到，晚點再玩一次。';
    box.appendChild(p);
    if (list.length) {
      const top = list[0].s || 1;
      const ol = document.createElement('ol');
      const show5 = list.slice(0, 5);
      if (rank > 5) show5.push(list[rank - 1]);
      for (const x of show5) {
        const li = document.createElement('li'); if (x.c === c) li.className = 'me';
        const i = document.createElement('i'); i.textContent = list.indexOf(x) + 1;
        const sp = document.createElement('span'); sp.textContent = x.name;
        const bar = document.createElement('div'); bar.className = 'bar';
        const b = document.createElement('b'); b.style.width = '0%'; bar.appendChild(b);
        const n = document.createElement('small'); n.textContent = x.s;
        li.append(i, sp, bar, n); ol.appendChild(li);
        requestAnimationFrame(() => requestAnimationFrame(() => { b.style.width = `${Math.max(2, (x.s / top) * 100)}%`; }));
      }
      box.appendChild(ol);
    }
    const f = document.createElement('p'); f.className = 'small';
    f.innerHTML = '<a href="../#rally">看全台 22 縣市排行</a>　·　<a href="#" id="rally-change">換縣市</a>';
    box.appendChild(f);
    $('rally-change').onclick = (e) => { e.preventDefault(); changeCounty(); };
  }
  // 換縣市：只記下來，下次玩才替新縣市加分（這次已經加過了）
  function changeCounty() {
    const box = $('rally');
    box.innerHTML = '<h3>換縣市</h3><p>這次的分數已經加過了，下次玩就替新的縣市加分。</p><select id="rally-pick"></select><button class="btn" id="rally-save" type="button">記住這個縣市</button>';
    const sel = $('rally-pick');
    for (const [k, n] of COUNTIES) { const op = document.createElement('option'); op.value = k; op.textContent = n; op.selected = k === myCounty(); sel.appendChild(op); }
    $('rally-save').onclick = () => { setMyCounty(sel.value); box.querySelector('p').textContent = `好，下次替${countyName(sel.value)}加分。`; };
  }

  paintTitle();
  return { showResult, preloadFaces, dare };
}
