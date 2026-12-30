// 第一關的教學：畫面上方五個步驟＋一句話（老闆 12/30：「沒有教學感覺」「先讓大家熟練 慢慢有成就再說」）
// 教學做到第幾步（1 麵粉、2 揉麵、3 烤箱、4 盤子、5 出餐）：看整間廚房裡走最遠的那一個麵包，誰做的都算
export const LESSON_STEPS = [['拿麵粉', 'flour'], ['揉麵團', 'dough'], ['進烤箱', 'roll'], ['裝盤子', 'plate'], ['出餐', 'dish_roll']];
export function lessonStep(sim, k) {
  const held = sim.players.map((p) => p.held).filter(Boolean), lying = [...sim.cells.map((c) => c.item).filter(Boolean), ...sim.floorItems.values(), ...sim.flying.map((f) => f.it)];
  const all = [...held, ...lying], has = (id) => all.some((i) => i.k === id), K = (x) => `〔${x}〕`;
  const plated = (l) => l.some((i) => i.k === 'plate' && i.c.length), ovens = sim.cells.filter((c) => c.oven);
  if (plated(held)) return { n: 5, text: `端到「出餐」那邊，按 ${K(k.grab)} 送出去` };
  if (plated(lying)) return { n: 5, text: `按 ${K(k.grab)} 端起盤子，送到「出餐」` };
  if (ovens.length || has('roll')) {
    const done = has('roll') || ovens.some((c) => c.ovenT >= sim.T.oven.bake);
    if (!held.some((i) => i.k === 'plate')) return { n: 4, text: `麵包在烤了，去按 ${K(k.grab)} 拿一個盤子` };
    return { n: 4, text: done ? `烤好了！端著盤子對烤箱按 ${K(k.grab)}` : '端著盤子到烤箱前面，等它打勾' };
  }
  if (held.some((i) => i.k === 'dough')) return { n: 3, text: `麵團拿到烤箱前，按 ${K(k.grab)} 放進去` };
  if (has('dough')) return { n: 3, text: `麵團揉好了，按 ${K(k.grab)} 拿起來` };
  if (held.some((i) => i.k === 'flour')) return { n: 2, text: `到揉麵台，按 ${K(k.grab)} 放下麵粉` };
  if (sim.cells.some((c) => c.type === 'knead' && c.item && c.item.k === 'flour')) return { n: 2, text: `對著麵粉，按住 ${K(k.act)} 揉成麵團` };
  if (has('flour')) return { n: 2, text: `按 ${K(k.grab)} 拿起麵粉，放到揉麵台` };
  return { n: 1, text: `用${/^[A-Z↑]/.test(k.move) ? ' ' + k.move + ' ' : k.move}走到麵粉旁邊，按 ${K(k.grab)} 拿起來` };
}

// 上方的教學條。整塊由這裡做出來，瀏覽器還留著舊網頁時也不會壞
export class LessonBar {
  constructor(hud, icons, onSkip) {
    const r = this.root = document.createElement('div'); r.id = 'lesson'; r.className = 'hidden';
    r.innerHTML = '<ol></ol><p aria-live="polite"></p>';
    this.steps = LESSON_STEPS.map(([name, icon], i) => {
      const li = document.createElement('li'); li.innerHTML = `<i>${i + 1}</i><img alt=""><span></span>`;
      li.querySelector('img').src = icons[icon]; li.querySelector('span').textContent = name; r.firstChild.append(li); return li;
    });
    this.text = r.querySelector('p');
    const skip = document.createElement('button'); skip.textContent = '跳過教學'; skip.onclick = onSkip; r.append(skip); this.skip = skip;
    hud.append(r); this.n = 0; this.said = '';
  }
  // st：{ n, text }，null＝不顯示。回傳 true＝剛前進一步（播音效用）
  show(st, canSkip = true) {
    this.root.classList.toggle('hidden', !st);
    if (!st) { this.n = 0; this.said = ''; return false; }
    this.skip.classList.toggle('hidden', !canSkip);
    const up = this.n > 0 && st.n > this.n;
    if (st.n !== this.n) this.steps.forEach((li, i) => { li.className = i + 1 < st.n ? 'done' : i + 1 === st.n ? 'now' : ''; });
    if (st.text !== this.said) {
      this.text.replaceChildren(...String(st.text).split(/(〔.+?〕)/).map((t) => { if (t[0] !== '〔') return t; const k = document.createElement('kbd'); k.textContent = t.slice(1, -1); return k; }));
      this.said = st.text;
    }
    this.n = st.n; return up;
  }
}
