// 操作：鍵盤、手把、手機觸控，都整理成同一份 input
import { emptyInput } from './engine.js';

const KEYS = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  attack: ['KeyJ'], skill1: ['KeyK'], skill2: ['KeyL'], ult: ['KeyU', 'KeyI'], jump: ['Space'],
};

export class Input {
  constructor(touchRoot) {
    this.down = new Set(); this.touch = emptyInput(); this.joy = null;
    this.release = {};   // 觸控鈕放開了、但遊戲還沒讀到這一下：等讀過一次才真的放開（很快的輕點不會漏掉）
    addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); this.down.add(e.code); });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    if (touchRoot) this.bindTouch(touchRoot);
  }
  key(name) { return KEYS[name].some((k) => this.down.has(k)); }
  read() {
    const i = emptyInput();
    i.mx = (this.key('right') ? 1 : 0) - (this.key('left') ? 1 : 0);
    i.my = (this.key('down') ? 1 : 0) - (this.key('up') ? 1 : 0);
    for (const b of ['attack', 'skill1', 'skill2', 'ult', 'jump']) {
      i[b] = this.key(b) || this.touch[b];
      if (this.release[b]) { this.touch[b] = false; this.release[b] = false; }   // 這一下已經讀到了，下一格就算放開
    }
    if (this.joy) { i.mx = this.joy.x; i.my = this.joy.y; }
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g) : null;
    if (gp) {
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.25) { i.mx = ax; i.my = ay; }
      const b = (n) => gp.buttons[n] && gp.buttons[n].pressed;
      if (b(14)) i.mx = -1; if (b(15)) i.mx = 1; if (b(12)) i.my = -1; if (b(13)) i.my = 1;
      i.jump ||= b(0); i.attack ||= b(2); i.skill1 ||= b(3); i.skill2 ||= b(1); i.ult ||= b(5) || b(7);
    }
    return i;
  }
  bindTouch(root) {
    const pad = root.querySelector('.joy'), knob = root.querySelector('.knob');
    let id = null, ox = 0, oy = 0;
    pad.addEventListener('pointerdown', (e) => { id = e.pointerId; const r = pad.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; pad.setPointerCapture(id); move(e); });
    const move = (e) => {
      if (e.pointerId !== id) return; const r = pad.getBoundingClientRect().width / 2;
      let dx = (e.clientX - ox) / r, dy = (e.clientY - oy) / r; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      this.joy = { x: Math.abs(dx) > 0.2 ? dx : 0, y: Math.abs(dy) > 0.2 ? dy : 0 }; knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`;
    };
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.joy = null; knob.style.transform = ''; };
    pad.addEventListener('pointermove', move); pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    for (const btn of root.querySelectorAll('[data-b]')) {
      const b = btn.dataset.b;
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); this.touch[b] = true; this.release[b] = false; btn.classList.add('on'); });
      const up = () => { if (this.touch[b]) this.release[b] = true; btn.classList.remove('on'); };
      btn.addEventListener('pointerup', up); btn.addEventListener('pointerleave', up); btn.addEventListener('pointercancel', up);
    }
  }
}
