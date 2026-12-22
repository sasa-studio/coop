// 分享按鈕組（小檢定與拔河共用）。
// 為什麼不只用系統的分享：把圖檔丟給 LINE 這類 App 時，文字和網址常被丟掉，朋友收到圖卻點不進來。
// 所以連結分享和圖片分享分開：LINE／Threads 一鍵帶文字＋網址（聊天室會出現可以點的預覽），圖片另外存或分享。
// 在 IG／FB／LINE 的內建瀏覽器裡，下載和剪貼簿常常失效，所以每個按鈕失敗時都要告訴玩家下一步（長按圖片、自己複製網址）。
import { logPlay } from './rally.js';

export const lineUrl = (text) => 'https://line.me/R/share?text=' + encodeURIComponent(text);
export const threadsUrl = (text) => 'https://www.threads.net/intent/post?text=' + encodeURIComponent(text);

// 複製文字：先用剪貼簿 API，不行再用老方法（內建瀏覽器常常只有老方法能用）
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 改用老方法 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;font-size:16px';
    document.body.appendChild(ta);
    ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

const CSS = `
.shr{margin:8px 0 0}
.shr-row{display:flex;gap:8px;margin:8px 0 0}
.shr-row>*{flex:1;display:block;margin:0;padding:12px 6px;border:3px solid #3b2a20;border-radius:999px;background:#fff;color:#3b2a20;
  font:inherit;font-size:15px;font-weight:800;text-align:center;text-decoration:none;cursor:pointer;box-shadow:0 4px 0 #3b2a20;
  transition:transform .2s cubic-bezier(.34,1.56,.64,1);-webkit-tap-highlight-color:transparent}
.shr-row>*:active{transform:translateY(3px);box-shadow:0 1px 0 #3b2a20}
.shr-row>.shr-line{background:#06c755;color:#fff}
.shr-row>.shr-threads{background:#1c1c1c;color:#fff}
.shr-tip{margin:10px 0 0;font-size:12px;line-height:1.5;opacity:.75}
.shr-msg{margin:8px 0 0;font-size:13px;line-height:1.5;font-weight:700;color:#2f8f5b;overflow-wrap:anywhere}
.shr-msg:empty{display:none}
`;
let styled = false;
function style() {
  if (styled) return; styled = true;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
}

// 在 el 裡放一組分享按鈕。
// opts：game（計數用的作品代號）、text()（分享文字）、url()（分享網址）、
//       blob()（結果圖檔，還沒好就回 null）、img（畫面上那張結果圖）、fileName（分享出去的檔名）、saveName（存檔檔名）
// 回傳 { update() }：結果換了（再玩一次）就呼叫，重算連結。
export function mountShare(el, opts) {
  style();
  el.textContent = '';
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const box = mk('div', 'shr');
  const row1 = mk('div', 'shr-row'), row2 = mk('div', 'shr-row');
  const line = mk('a', 'shr-line', '傳到 LINE'), th = mk('a', 'shr-threads', '發到 Threads');
  for (const a of [line, th]) { a.target = '_blank'; a.rel = 'noopener'; }
  const pic = mk('button', 'shr-pic', '存圖或分享圖片'), cp = mk('button', 'shr-copy', '複製連結');
  pic.type = cp.type = 'button';
  const msg = mk('p', 'shr-msg'); msg.setAttribute('aria-live', 'polite');
  const tip = mk('p', 'shr-tip', '長按上面的圖，也可以直接存到相簿。');
  row1.append(line, th); row2.append(pic, cp);
  box.append(row1, row2, msg, tip); el.appendChild(box);

  const full = () => `${opts.text()} ${opts.url()}`;
  let counted = false;
  const count = () => { if (counted) return; counted = true; logPlay(`${opts.game}share`); };
  const update = () => { line.href = lineUrl(full()); th.href = threadsUrl(full()); counted = false; msg.textContent = ''; };
  line.addEventListener('click', count);
  th.addEventListener('click', count);
  pic.addEventListener('click', async () => {
    count();
    const blob = opts.blob && opts.blob();
    try {
      if (blob && navigator.canShare) {
        const file = new File([blob], opts.fileName || 'sasa.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: full() }); return; }
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return; // 玩家自己取消
    }
    try {
      const a = document.createElement('a');
      a.href = opts.img.src; a.download = opts.saveName || 'sasa.png';
      document.body.appendChild(a); a.click(); a.remove();
      msg.textContent = '圖片存好了。沒看到的話，長按上面的圖選「儲存影像」。';
    } catch { msg.textContent = '長按上面的圖，選「儲存影像」就能存。'; }
  });
  cp.addEventListener('click', async () => {
    count();
    const ok = await copyText(full());
    msg.textContent = ok ? '已複製，貼給朋友就可以了。' : `這裡複製不了，網址是 ${opts.url()}`;
  });
  update();
  return { update };
}
