// 下單完成畫面的「複製訂單編號」按鈕（公告包、交換禮物池共用）。客人要把編號貼到綠界的備註欄，我們才對得到款項。
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 有些 App 內建瀏覽器不給用，改用選取複製 */ }
  const t = document.createElement('textarea'); t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;left:0;top:0;opacity:0';
  document.body.append(t); t.select(); t.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* 下面會請客人自己長按 */ }
  t.remove(); return ok;
}

// 加在付款按鈕前面：先複製、再去付款，順序才對
export function addCopyId(box, id) {
  const row = document.createElement('p'); row.className = 'copy-id';
  const code = document.createElement('code'); code.textContent = id;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.id = 'copy-id'; b.textContent = '複製訂單編號'; b.setAttribute('aria-live', 'polite');
  let timer = 0;
  b.addEventListener('click', async () => {
    b.textContent = (await copyText(id)) ? '已複製' : '請長按編號複製';
    clearTimeout(timer); timer = setTimeout(() => { b.textContent = '複製訂單編號'; }, 2200);
  });
  row.append(code, b);
  const pay = box.querySelector('#pay-now');
  if (pay) pay.parentElement.before(row); else box.append(row);
}
