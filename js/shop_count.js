// 商品頁計數：看得到「幾個人進來、幾個人試用、幾個人按購買」，才知道賣不掉是卡在沒人看，還是看了不買。
// 沿用小檢定那套匿名計數（mini/plays/<代號>/<台北日期>，只加總數、不記是誰），每支裝置每天每種只記一次。
// 記的代號：<頁>v 進站、<頁>buy 按了通往 Gumroad 的購買連結、<頁><動作>（各頁自己指定，例如 printtry）。
// 自己人、機器人、自動測試都不算（判斷寫在 mini/visit.js 與 rally.js 的 logPlay）。
// 用法（放在頁尾，壞了也不影響頁面）：
//   <script type="module">import('../js/shop_count.js?v=1').then((m) => m.track('print', { try: '#file', get: '#get' })).catch(() => {});</script>
import { countVisit, isBot } from '../mini/visit.js';
import { logPlay, dayKey } from '../mini/rally.js';

const LS = 'sasa-shop-seen'; // { 代號: 最後一次記到的日期 }
const seen = () => { try { const v = JSON.parse(localStorage.getItem(LS) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const sent = new Set(); // 無痕模式存不了時，至少同一次瀏覽不重複記

// 代號只能小寫英數、最多 16 個字（Firebase 規則）
export const codeOk = (c) => /^[a-z0-9]{1,16}$/.test(c);

export function hit(code) {
  const today = dayKey();
  if (!codeOk(code) || navigator.webdriver || isBot(navigator.userAgent) || sent.has(code) || seen()[code] === today) return;
  sent.add(code);
  Promise.resolve(logPlay(code)).then((n) => {
    if (n == null) { sent.delete(code); return; } // 沒寫成功，下次動作再試
    try { localStorage.setItem(LS, JSON.stringify({ ...seen(), [code]: today })); } catch { /* 無痕模式 */ }
  });
}

// actions：{ 動作代號: CSS 選擇器 }。按到（或選了檔案）就記一次
export function track(page, actions = {}) {
  countVisit(page);
  const on = (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    if (e.type === 'click' && t.closest('a[href*="gumroad.com/l/"]')) hit(page + 'buy');
    for (const [k, sel] of Object.entries(actions)) {
      const el = t.closest(sel);
      if (el && (el.matches('input[type=file]') ? e.type === 'change' : e.type === 'click')) hit(page + k);
    }
  };
  // 用捕捉階段：頁面自己的程式擋掉事件也照樣記得到
  document.addEventListener('click', on, true);
  document.addEventListener('change', on, true);
}
