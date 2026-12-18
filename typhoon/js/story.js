// 店家台詞、客人留言、手機推播、颱風互助任務（文案：GPT 寫在 data/text.json，Claude 驗收）
// 純邏輯，不碰畫面，node 可測。

// 颱風互助任務：pick／drop 是店家招牌種類；'沙包站' 用任一家店當沙包站；drop 'home' = 隨機一般住家
// oneStop：到了取餐點就算完成（最後一趟「換你收餐」）
// 只接「騎過去送東西」說得通的任務；抬招牌、搬盆栽、晾雨衣這類要新動作，之後再做
export const TASK_ROUTES = {
  '給守夜的兩碗熱湯': { pick: '魚丸湯', drop: 'home', to: '港邊值班室' },
  '替阿修借條充電線': { pick: '早餐店', drop: '咖啡' },
  '把沙包留給最後一家': { pick: '沙包站', drop: '麵包店', heavy: true },
  '找回畫眼鏡的那杯': { pick: '珍珠奶茶', drop: 'home', to: '夜班警衛室' },
  '多送一雙筷子': { pick: '滷肉飯', drop: 'home' },
  '這一趟換你收餐': { pick: '早餐店', oneStop: true, phase: 'after' },
};

export class Story {
  constructor(text) {
    this.text = text;
    this.byType = new Map(text.shopLines.map((s) => [s.type, s]));
    this.done = new Set();   // 這一場做過的互助任務
    this.pushed = new Set();
  }
  shop(type) { return this.byType.get(type) || null; }
  // 接單時店家說的話
  acceptLine(type, weatherId) {
    const s = this.shop(type); if (!s) return null;
    return `${s.name}｜${weatherId === 'typhoon' || weatherId === 'pre' ? s.typhoon : s.accept}`;
  }
  pickupLine(type) { const s = this.shop(type); return s ? `${s.name}｜${s.pickup}` : null; }
  thanksLine(type) { const s = this.shop(type); return s ? `${s.name}｜${s.thanks}` : null; }
  customerLine(onTime, weatherId, rnd) {
    const C = this.text.customerLines;
    const list = weatherId === 'typhoon' || weatherId === 'pre' ? C.typhoon : onTime ? C.onTime : C.late;
    return list[Math.floor(rnd() * list.length)];
  }
  // 推播：pushes 依序每 3 則一輪（天氣、店家、警察），第 k 輪對應第 k 段天氣；最後一段多一輪
  pushFor(phaseIndex, k, slot) {
    const P = this.text.pushes, round = Math.min(phaseIndex + k, Math.floor(P.length / 3) - 1);
    const key = `${round}:${slot}`;
    if (this.pushed.has(key)) return null;
    const p = P.filter((x) => x.type === slot)[round];
    if (!p) return null;
    this.pushed.add(key);
    return p.text;
  }
  // 下一個可以接的互助任務（店家種類要在這座城裡找得到）
  nextTask(weatherId, shopTypes) {
    for (const t of this.text.typhoonTasks) {
      const r = TASK_ROUTES[t.title];
      if (!r || this.done.has(t.title)) continue;
      if ((r.phase || 'typhoon') !== weatherId) continue;
      if (r.pick !== '沙包站' && !shopTypes.has(r.pick)) continue;
      if (r.drop && r.drop !== 'home' && !shopTypes.has(r.drop)) continue;
      return { ...t, ...r };
    }
    return null;
  }
}
