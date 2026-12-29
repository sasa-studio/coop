// 買家頁：用網址 # 後面的鑰匙打開 box.json，列出 8 包連結和 QR code 桌卡。鑰匙放在 # 後面，不會送到伺服器。
import { openPack } from '../../js/core.js?v=4';
const $ = (id) => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
let timer; const toast = (t) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(timer); timer = setTimeout(() => $('toast').classList.remove('on'), 2200); };

async function send(p) {
  const text = `來玩《開冷門》${p.title}，越少人想到的答案分數越高：`;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ text, url: p.url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text}\n${p.url}`); toast('連結複製好了，貼到群組就能玩'); } catch { prompt('請複製這個連結', p.url); }
}

function show(list) {
  for (const p of list) {
    const li = el('li'), d = el('div'), go = el('a', 'btn', '打開'), s = el('button', 'btn main', '傳給朋友');
    d.append(el('h3', '', p.title), el('p', '', p.use)); go.href = p.url; go.setAttribute('aria-label', `打開${p.title}`); s.type = 'button'; s.setAttribute('aria-label', `把${p.title}傳給朋友`); s.onclick = () => send(p);
    li.append(d, s, go); $('rows').append(li);
    const c = el('div', 'card'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', `0 0 ${p.n} ${p.n}`); svg.setAttribute('shape-rendering', 'crispEdges'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', `${p.title}的 QR code`); path.setAttribute('d', p.d); svg.append(path);
    c.append(el('h3', '', p.title), svg, el('b', '', '掃一下，敲五扇門'), el('small', '', '越少人想到的，分數越高')); $('cards').append(c);
  }
  $('lead').textContent = '謝謝你買這一盒。8 包、40 題，都在這裡。'; $('box').hidden = false; $('print').onclick = () => print();
}

async function open() {
  const k = location.hash.slice(1);
  if (!k) { $('lead').textContent = '這是買家專用的頁面，請從購買後拿到的連結打開。'; return; }
  let lock; try { const r = await fetch('box.json?v=' + Math.floor(Date.now() / 6e5)); if (!r.ok) throw 0; lock = (await r.json()).lock; } catch { $('lead').textContent = '網路不太順，重新整理再試一次。'; return; }
  try { show(await openPack(lock, k)); } catch { $('lead').textContent = '連結好像少了一段，請從購買後拿到的那一頁重新打開。'; }
}
open();
