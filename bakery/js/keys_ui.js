// 按鍵設定畫面：點一格、按下新的鍵就換好。整個畫面由這支程式做出來，瀏覽器還留著舊網頁時也不會壞
import { ACTIONS, KEYS, PAD, setKey, setPad, resetKeys, canUse, keyLabel, padLabel } from './keys.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export class KeysPanel {
  constructor({ onChange, onClose, pads, sound }) {
    Object.assign(this, { onChange, onClose, pads, sound }); this.wait = null;
    this.root = el('section', 'screen dim hidden'); this.root.id = 'scr-keys';
    const card = el('div', 'card keys-card'); this.root.append(card);
    card.append(el('h2', '', '按鍵設定'));
    this.msg = el('p', 'keys-msg'); this.msg.setAttribute('aria-live', 'polite'); card.append(this.msg);
    this.grid = el('div', 'keys-grid'); card.append(this.grid);
    const row = el('div', 'row'), reset = el('button', 'btn small', '全部恢復原本的'), ok = el('button', 'btn primary', '好了');
    reset.onclick = () => { this.wait = null; resetKeys(); this.changed('恢復成原本的按鍵了。'); };
    ok.onclick = () => this.close();
    row.append(reset, ok); card.append(row); document.body.append(this.root);
    // 等新按鍵的時候先攔下來，不讓遊戲收到
    addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      e.stopImmediatePropagation();
      if (!this.wait) { if (e.code === 'Escape') { e.preventDefault(); this.close(); } return; }
      e.preventDefault(); if (e.repeat) return;
      if (e.code === 'Escape') { this.wait = null; this.draw('沒有更改。'); return; }
      if (this.wait.who === 'pad') { this.draw('這一格是手把的，請按手把上的按鈕。'); return; }
      if (!canUse(e.code)) { this.draw('這個鍵有別的用途，換一個試試。'); return; }
      this.apply(setKey(this.wait.who, this.wait.act, e.code), keyLabel(e.code));
    }, true);
  }
  get isOpen() { return !this.root.classList.contains('hidden'); }
  open() { this.wait = null; this.root.classList.remove('hidden'); this.draw(); this.poll(); }
  close() { this.wait = null; this.root.classList.add('hidden'); this.onClose && this.onClose(); }
  apply(r, label) {
    if (!r) { this.draw('這個按鈕有別的用途，換一個試試。'); return; }
    const name = (a) => ACTIONS.find((x) => x[0] === a)[1].split('（')[0], act = this.wait.act; this.wait = null;
    this.changed(`「${name(act)}」改成 ${label} 了。` + (r.swapped ? `原本用它的「${name(r.swapped.act)}」換到舊的鍵。` : ''));
  }
  changed(text) { this.sound && this.sound(); this.onChange(); this.draw(text); }
  // 手把沒有事件，等按鈕時每一格看一次；要先全部放開再按才算
  poll() {
    if (!this.isOpen) return;
    const down = this.pads().flatMap((p) => p.buttons.map((b, i) => (b.pressed ? i : -1)).filter((i) => i >= 0));
    if (this.wait && this.wait.who === 'pad') { if (!down.length) this.wait.ready = true; else if (this.wait.ready) this.apply(setPad(this.wait.act, down[0]), padLabel(down[0])); }
    requestAnimationFrame(() => this.poll());
  }
  draw(text) {
    this.msg.textContent = text || '點一格，再按你想用的鍵。';
    this.grid.innerHTML = '';
    this.grid.append(el('span'), ...['鍵盤左', '鍵盤右', '手把'].map((t) => el('b', 'kh', t)));
    for (const [act, name] of ACTIONS) {
      const [short, more] = name.split('（'), lab = el('span', 'ka', short); if (more) lab.append(el('small', '', more.replace('）', '')));
      this.grid.append(lab);
      for (const who of ['kb1', 'kb2', 'pad']) {
        if (who === 'pad' && !(act in PAD)) { this.grid.append(el('span', 'kfix', '搖桿')); continue; }
        const on = this.wait && this.wait.who === who && this.wait.act === act;
        const b = el('button', 'kb' + (on ? ' on' : ''), on ? '按新的鍵' : who === 'pad' ? padLabel(PAD[act]) : keyLabel(KEYS[who][act][0]));
        b.dataset.k = who + '.' + act; b.setAttribute('aria-label', `${{ kb1: '鍵盤左', kb2: '鍵盤右', pad: '手把' }[who]}${short}`);
        b.onclick = () => { this.wait = { who, act }; this.draw(who === 'pad' ? '按一下手把上想用的按鈕，Esc 取消。' : '按一下想用的鍵，Esc 取消。'); };
        this.grid.append(b);
      }
    }
  }
}
