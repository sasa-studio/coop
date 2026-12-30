// 複製按鈕：只複製程式碼文字，保留縮排
document.querySelectorAll('.copy').forEach((b) => b.addEventListener('click', async () => {
  const code = b.parentNode.querySelector('code');
  try { await navigator.clipboard.writeText(code.textContent + '\n'); b.textContent = 'Copied'; }
  catch { getSelection().selectAllChildren(code); b.textContent = 'Press Ctrl+C'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 2000);
}));
