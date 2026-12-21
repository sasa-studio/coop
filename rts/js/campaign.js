// 劇情闖關：沙沙走劇情。每一章是一張地圖＋開場對話＋目標＋勝負條件。
// 劇情只在單機跑，所以這裡可以直接改遊戲狀態（不用管連線同步）。
import { end, coreOf, get, addUnit, nearestFreeTile, canPlaceRaw } from './sim.js';
import { playerAiInit } from './ai_player.js';

const alive = (G, team, type) => G.list.filter((e) => !e.dead && e.team === team && e.type === type);
const near = (a, b, r) => a && b && (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y) < r * r;

export const CHAPTERS = [
  {
    id: 1, title: '不會結束的中午', hero: 'sasa', face: 'sasa_think',
    blurb: '霉霉幫把濕氣帶進沙丘鎮，鐘樓的分沙漏卡住了。先學會採集、蓋房子、練兵，再拆掉霧沼的兩座菇菇窩。',
    diff: 'easy',
    config: () => ({ layout: 'dune', mode: 'campaign', players: [{ faction: 'sand', ctrl: 'human' }, { faction: 'mold', ctrl: 'mold', diff: 'easy' }], me: 0 }),
    intro: [
      ['dangdang_talk', '噹噹', '沙沙，鐘樓的分沙漏卡住了。霧沼的霉霉幫把濕氣帶過來，沙一結塊，時間就不會走。'],
      ['sasa_think', '沙沙', '難怪最近午睡一直醒不來……那我們把沙守住。'],
      ['dangdang_talk', '噹噹', '先叫沙粒工去採果子、砍棕櫚、挖金沙。地上的小牌子會寫那是什麼。準時，是一種溫柔。'],
      ['sasa', '沙沙', '霧沼那邊有兩座菇菇窩一直冒霉球。我們去把它拆掉。'],
    ],
    goals: [
      { t: '選一個沙粒工，右鍵點仙人掌果叢採果子。', ok: (G) => G.list.some((e) => !e.dead && e.team === 0 && e.type === 'sand_worker' && ((e.order && e.order.type === 'gather' && e.order.res === 'food') || e.carry.res === 'food')), say: '果子到手，大家吃得飽才有力氣。' },
      { t: '點沙漏塔，按 Q 再練 2 個沙粒工。', ok: (G) => G.list.filter((e) => !e.dead && e.team === 0 && e.type === 'sand_worker').length >= 5, say: '人多好辦事。' },
      { t: '選沙粒工按 Q，蓋一間小窩。人口滿了就不能再練。', ok: (G) => G.list.some((e) => !e.dead && e.team === 0 && e.type === 'house' && e.built >= 1), say: '小窩好涼，晚上可以在這裡沙浴。' },
      { t: '派沙粒工去砍棕櫚樹、挖金沙。', ok: (G) => G.players[0].stats.gathered.wood > 0 && G.players[0].stats.gathered.sand > 0, say: '木頭跟金沙都有了。' },
      { t: '選沙粒工按 W，蓋一間營房。', ok: (G) => G.list.some((e) => !e.dead && e.team === 0 && e.type === 'barracks' && e.built >= 1), say: '營房蓋好了，小兵們來報到。' },
      { t: '在營房練 4 個小兵（沙粒兵、彈弓沙粒）。', ok: (G) => G.list.filter((e) => !e.dead && e.team === 0 && e.kind === 'unit' && /_(melee|ranged|heavy|fast)$/.test(e.type)).length >= 4, say: '有大家在，我就不怕了。' },
      { t: '點沙漏塔按 W，升到琉璃紀。', ok: (G) => G.players[0].age >= 2, say: '琉璃紀！沙堡車和風滾草騎士可以練了。' },
      { t: '帶隊拆掉右上角霧沼的 2 座菇菇窩。', ok: (G) => !!G.over, say: '' },
    ],
    label: (G) => `目標：拆掉菇菇窩（剩 ${alive(G, 1, 'spawner').length} 座）`,
    step(G) {
      if (!G.over && alive(G, 1, 'spawner').length === 0) end(G, G.players[0].ally, 'mission');
    },
    win: ['兩座菇菇窩都倒了', '霉霉幫退回霧沼深處。分沙漏又動了一點點。'],
    outro: [['dangdang_talk', '噹噹', '分沙漏走了一格。可是黑熊森林那邊也起霧了……呼嚕的炭窯好像出事了。'], ['sasa', '沙沙', '我去看看。']],
  },
  {
    id: 2, title: '呼嚕的炭窯', hero: 'hulu', face: 'hulu',
    blurb: '黑熊森林起霧了，呼嚕的炭窯被霉霉幫圍住。帶沙沙走到炭窯，呼嚕就會加入；一起守住 5 波霉霉幫。',
    diff: 'normal',
    config: () => ({
      layout: 'twin', mode: 'campaign', me: 0,
      players: [
        { faction: 'sand', ctrl: 'human', ally: 0 },
        { faction: 'forest', ctrl: 'idle', ally: 0, name: '呼嚕', workers: 4 },
        { faction: 'mold', ctrl: 'mold', diff: 'normal', ally: 1, moldLayout: { nest: { tx: 6, ty: 6 }, spawners: [{ tx: 13, ty: 5 }, { tx: 5, ty: 13 }], sporeTowers: [{ tx: 12, ty: 11 }] } },
      ],
    }),
    setup(G) {
      const M = G.players[2];
      M.ai.waves = false;              // 呼嚕加入之後才開始一波一波
      G.campaign = { joined: false, waves: 5 };
    },
    intro: [
      ['sasa_think', '沙沙', '森林裡好濕……右上角冒煙的地方，應該就是呼嚕的炭窯。'],
      ['dangdang_talk', '噹噹', '霉霉大巢在左上角。先帶你自己去找呼嚕，他會幫忙。'],
      ['hulu', '呼嚕', '（遠遠的）……炭火快熄了，誰來幫幫忙。'],
    ],
    label: (G) => G.campaign.joined ? `守住炭窯：第 ${Math.min(G.players[2].ai.wave, G.campaign.waves)}／${G.campaign.waves} 波（或打倒霉霉大巢）` : '目標：帶沙沙走到右上角呼嚕的炭窯',
    step(G) {
      const C = G.campaign, F = G.players[1], M = G.players[2];
      const kiln = coreOf(G, 1);
      if (!G.over && !kiln) { end(G, M.ally, 'kiln'); return; }
      if (!C.joined) {
        const sasa = get(G, G.players[0].heroId);
        if (near(sasa, kiln, 330)) {
          C.joined = true;
          F.ctrl = 'ai'; F.diffKey = 'normal'; playerAiInit(G, F);
          M.ai.waves = true; M.ai.nextWave = G.t + 75; M.ai.scouted = true;
          G.events.push({ type: 'story', face: 'hulu', text: '呼嚕：沙沙！你來了。我們一起把炭火顧好，霉霉幫等一下就會來。' });
        }
        return;
      }
      if (M.ai.wave >= C.waves) M.ai.waves = false;
      const waveLeft = G.list.some((e) => !e.dead && e.team === 2 && e.kind === 'unit' && e.role === 'wave');
      if (!G.over && M.ai.wave >= C.waves && !waveLeft) end(G, G.players[0].ally, 'mission');
    },
    win: ['炭窯守住了', '五波霉霉幫都散了，呼嚕的炭火又旺起來。'],
    outro: [['hulu', '呼嚕', '謝謝你，沙沙。黑熊森林的小炭丸會去沙丘鎮幫忙。'], ['sasa_great', '沙沙', '那我們去霧沼，把霉霉大巢弄乾。']],
  },
  {
    id: 3, title: '霉霉大巢', hero: 'sasa', face: 'sasa_hero',
    blurb: '帶著呼嚕送來的炭丸兵，去霧沼打倒霉霉大巢；或升到星砂紀蓋好大沙漏，守住 2 分鐘。',
    diff: 'easy',   // 電腦代打實測：普通難度的霉霉波次 18～20 分鐘會壓垮玩家；輕鬆 15～21 分鐘可過
    config: (diff) => ({ layout: 'dune', mode: 'campaign', players: [{ faction: 'sand', ctrl: 'human' }, { faction: 'mold', ctrl: 'mold', diff: diff || 'normal' }], me: 0, difficulty: diff || 'normal' }),
    setup(G) {
      // 呼嚕送來的幫手：4 個炭丸兵
      const tw = coreOf(G, 0);
      for (let k = 0; k < 4; k++) {
        const [fx, fy] = nearestFreeTile(G, tw.tx + 5 + (k % 2), tw.ty - 1 + (k >> 1));
        addUnit(G, 'forest_melee', 0, (fx + 0.5) * G.T, (fy + 0.5) * G.T);
      }
    },
    intro: [
      ['sasa_hero', '沙沙', '霧沼到了。霉霉大巢就在右上角。'],
      ['hulu', '呼嚕', '炭丸兵借你。牠們小小的，但很勇敢。'],
      ['dangdang_talk', '噹噹', '打倒大巢，或是到星砂紀蓋大沙漏守 2 分鐘，時間就會重新流動。'],
    ],
    label: null,
    win: ['沙丘鎮的時間又流動了', '霧沼的濕氣散了，大家終於可以睡個好午覺。'],
    outro: [['dangdang_talk', '噹噹', '下一站：呱滴的荷花池跟嘎嘎的山谷。等我修好分沙漏的下一格。'], ['sasa_great', '沙沙', '好，我先睡一下。']],
  },
  { id: 4, title: '呱滴的荷花池', hero: 'guadi', face: 'guadi', blurb: '製作中：荷花池的水變得黏黏的，蝌蚪們游不動了。', locked: true },
  { id: 5, title: '嘎嘎的風之山谷', hero: 'gaga', face: 'gaga', blurb: '製作中：山谷的風停了，絨絨們飛不起來。', locked: true },
];

// 霉霉幫用自訂位置時：放得下才放
export function placeMold(G, m) { return m && canPlaceRaw(G, 'nest', m.nest.tx, m.nest.ty); }
