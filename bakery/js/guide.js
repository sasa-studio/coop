// 新手指引：前兩次玩某一關時，每位本機玩家頭上一張「下一步」小卡（按鍵＋圖示＋兩三個字），
// 要去的地方上面有一個跳動的箭頭。下一步用電腦玩家的判斷來算，所以永遠跟著現場狀況走。
import { Bots } from './bot.js';

const CRATE_WORD = { F: '麵粉', R: '紅豆', C: '菠蘿皮', S: '草莓', Y: '奶油' };
const CRATE_ICON = { F: 'flour', R: 'bean', C: 'crust', S: 'berry', Y: 'cream' };

// 按鍵名稱（依每位玩家的操作方式）
export function keyNames(ctrl) {
  if (ctrl === 'kb2') return { grab: 'K', act: 'L' };
  if (ctrl === 'touch') return { grab: '拿', act: '動作' };
  if (ctrl && ctrl.startsWith('pad')) return { grab: 'A', act: 'X' };
  return { grab: 'F', act: 'G' };
}

// 目標格 → 小卡內容 { key: 'grab'|'act'|null, text, icon（物品 id，可無） }
function describe(sim, p, g) {
  const c = g.c, held = p.held && p.held.k;
  if (g.act === 'hold') {
    if (c.fire > 0) return { key: 'act', text: '按住撒沙', icon: 'bucket' };
    if (c.type === 'knead') return { key: 'act', text: '按住揉麵', icon: 'dough' };
    if (c.type === 'sink') return { key: 'act', text: '按住洗盤', icon: 'plate' };
  }
  if (!held) {
    if (c.type === 'crate') return { key: 'grab', text: '拿' + CRATE_WORD[c.ch], icon: CRATE_ICON[c.ch] };
    if (c.type === 'plates' || (c.type === 'sink' && c.clean > 0)) return { key: 'grab', text: '拿盤子', icon: 'plate' };
    if (c.type === 'return') return { key: 'grab', text: '拿髒盤子', icon: 'plate' };
    if (c.type === 'oven') return { key: 'grab', text: c.oven && c.oven.k === 'burnt' ? '拿出焦掉的' : '拿出麵包', icon: c.oven ? c.oven.k : null };
    if (c.item && c.item.k === 'bucket') return { key: 'grab', text: '拿沙桶救火', icon: 'bucket' };
    if (c.item) return { key: 'grab', text: '拿起來', icon: c.item.k };
    return { key: 'grab', text: '撿起來', icon: null };
  }
  if (c.type === 'knead') return { key: 'grab', text: '放上揉麵台', icon: held };
  if (c.type === 'belt') return { key: 'grab', text: '放上輸送帶', icon: held };
  if (c.type === 'oven') {
    if (held === 'plate') return { key: 'grab', text: g.waitBaked && !(c.ovenT >= sim.T.oven.bake) ? '等烤好裝盤' : '裝盤', icon: c.oven ? c.oven.k : 'plate' };
    return { key: 'grab', text: '送進烤箱', icon: held };
  }
  if (c.type === 'crate') return { key: 'grab', text: '加' + CRATE_WORD[c.ch], icon: CRATE_ICON[c.ch] };
  if (c.type === 'serve') return { key: 'grab', text: '出餐！', icon: null };
  if (c.type === 'trash') return { key: 'grab', text: '丟掉', icon: held };
  if (c.type === 'sink') return { key: 'grab', text: '放進水槽', icon: 'plate' };
  if (c.fire > 0) return { key: 'act', text: '按住撒沙', icon: 'bucket' };
  return { key: 'grab', text: '先放這裡', icon: held };
}

export class Guide {
  constructor(sim, locals) {
    this.sim = sim; this.locals = locals; // locals：要提示的玩家索引
    this.bots = new Bots(sim, sim.players.map((q) => q.i));
    this.t = 0; this.tips = new Map();
  }
  // 每 0.25 秒重算一次（同一輪裡互相佔位，兩個人不會被叫去做同一件事）
  update(dt) {
    this.t -= dt;
    if (this.t > 0) return this.tips;
    this.t = 0.25;
    this.bots.claims.clear();
    for (const i of this.locals) {
      const p = this.sim.players[i];
      if (!p) continue;
      let g = null;
      try { g = p.held ? this.bots.destFor(p, p.held) : this.bots.pickJob(p); } catch { g = null; }
      if (g && g.c) { this.bots.claims.set(g.c.y * this.sim.W + g.c.x, p.i); this.tips.set(i, { x: g.c.x, y: g.c.y, ...describe(this.sim, p, g) }); }
      else this.tips.delete(i);
    }
    return this.tips;
  }
}
