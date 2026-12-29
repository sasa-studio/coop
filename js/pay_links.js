// 綠界收款連結。key＝訂單的 plan 文字，要跟下單表單一字不差；金額在綠界後台設定，改價時兩邊要一起改。
// 網址留空＝那個方案還沒開放線上付款，頁面會維持「我們寄付款方式給你」的舊流程。
export const PAY_LINKS = {
  '創始店家包 NT$499': 'https://p.ecpay.com.tw/6247949',
  '完整版 NT$990': 'https://p.ecpay.com.tw/B0696C0',
  '交換禮物池 NT$99': 'https://p.ecpay.com.tw/5BDAF56',
};

// 只認綠界自己的網域，填錯網址時寧可退回寄信流程，也不要把客人帶到別的地方付錢
export function payLink(plan, links = PAY_LINKS) {
  try {
    const u = new URL(links[plan] || '');
    return u.protocol === 'https:' && /(^|\.)ecpay\.com\.tw$/.test(u.hostname) ? u.href : '';
  } catch { return ''; }
}

// 訂單存好之後，在完成畫面加上付款按鈕。有加回傳 true。
export function addPayButton(box, plan, orderId, links = PAY_LINKS) {
  const url = payLink(plan, links);
  if (!url) return false;
  const p = document.createElement('p'); p.className = 'cta';
  const a = document.createElement('a'); a.className = 'btn primary'; a.id = 'pay-now';
  a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = `前往綠界付款（${plan.match(/NT\$[\d,]+/)[0]}）`;
  p.append(a);
  const h = document.createElement('p'); h.className = 'hint';
  h.textContent = `付款頁由綠界科技提供，可用 ATM 轉帳或到超商繳費（目前還不能刷卡）。付款頁的備註欄請填訂單編號 ${orderId}，信箱填跟這張訂單一樣的，我們才對得到你的款項。`;
  box.append(p, h);
  return true;
}
