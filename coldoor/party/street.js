// 題目包銷售頁共用：畫出點得開的五扇門（party/、box/ 都用）
import * as A from '../js/art.js?v=2';
const $ = (id) => document.getElementById(id);

// ---- 五扇門：越右邊越冷門，門後人越少 ----
const SAY = ['大家都想得到：5 分，門後擠滿人。', '還是很多人：25 分。', '有點冷：50 分，剩一桌。', '夠冷：80 分，只有一個人，還嚇一跳。', '幾乎沒人會想到：100 分，門後只剩冷氣。'];
const SCORE = [5, 25, 50, 80, 100];
let uid = 0;
const fresh = (svg) => { const u = '-p' + (++uid); return svg.replace(/(\bid="|url\(#)([\w-]+)/g, `$1$2${u}`); }; // 花紋名稱不能重複
$('street').innerHTML = A.DOORS_ART.map((d, i) => `<button type="button" class="d" aria-expanded="false" aria-label="${d.name}，${SCORE[i]} 分的答案">
  <span class="way ${d.kind}"><span class="room">${A.room(i + 1, i + 5)}</span><span class="leaves">${d.leaves.map((s) => `<span>${fresh(s)}</span>`).join('')}</span></span><b>${SCORE[i]} 分</b></button>`).join('');
const doors = [...document.querySelectorAll('.d')];
const toggle = (b, i, on = !b.firstElementChild.classList.contains('open')) => {
  b.firstElementChild.classList.toggle('open', on); b.setAttribute('aria-expanded', String(on));
  if (on) $('street-hint').textContent = SAY[i];
};
// 進站後自動開最左和最右兩扇當示範，不用點就看得懂規則。客人先動手就不演
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let mine = false;
doors.forEach((b, i) => b.addEventListener('click', () => { mine = true; toggle(b, i); }));
(async () => {
  await wait(900); if (mine) return; toggle(doors[0], 0, true);
  await wait(1500); if (mine) return; toggle(doors[4], 4, true);
  await wait(2200); if (!mine) $('street-hint').textContent = '左邊擠滿人，5 分。右邊沒人想到，100 分。中間三扇點點看。';
})();
