// 沙沙加油團（Gumroad 付費支持）：自由出價，最低 NT$150，拿手機桌布＋感謝。不影響遊戲輸贏。
// Gumroad 綁好收款方式、商品上架後，把 LIVE 改成 true，各頁的「加入加油團」才會出現。
export const SUPPORT = {
  LIVE: false,
  url: 'https://sasastudio.gumroad.com/l/sasa-cheer',
  label: '加入沙沙加油團（NT$150 起）',
  note: '小檢定和拔河都免費。玩得開心的話，加油團幫我們付伺服器和新題目，你會拿到全員到齊的手機桌布。不會讓你在遊戲裡變強。',
};
// 在 el 裡放一個加油團按鈕（還沒上架就什麼都不放）
export function mountSupport(el) {
  if (!SUPPORT.LIVE || !el) return;
  const box = document.createElement('div'); box.className = 'support';
  const p = document.createElement('p'); p.textContent = SUPPORT.note;
  const a = document.createElement('a'); a.href = SUPPORT.url; a.target = '_blank'; a.rel = 'noopener'; a.className = 'btn support-btn'; a.textContent = SUPPORT.label;
  box.append(p, a); el.appendChild(box);
}
