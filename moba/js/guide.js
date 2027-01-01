// 第一場的新手引導：左邊一張小卡，一步一步教，做到了就自動跳下一步。
// 只在第一次對電腦時出現（localStorage moba-guide），隨時可以按「略過」。
import { nearShop } from './sim.js';

const STEPS = [
  { face: 'sasa', t: '先買裝備', d: (touch) => `點右上角「商店」，或點泉水旁的雜貨店。${touch ? '' : '（也可以按 B）'}先買一件推薦的東西。`, done: (V, me, s) => me.items.length + me.stash.length > s.items0 },
  { face: 'dangdang', t: '學一招技能', d: (touch) => touch ? '技能按鈕右上角有黃色「＋」，點一下就學會。' : '技能格上的黃色「＋」點一下，或按 Ctrl＋Q。', done: (V, me) => me.skills.Q + me.skills.W + me.skills.R > 0 },
  { face: 'gaga', t: '走到中路', d: (touch) => `${touch ? '用左下角的搖桿走路' : '在地上按右鍵走路'}。跟在自己的小兵後面往右上走，敵人沙堡的紅圈別自己闖。`, done: (V, me, s) => (me.x - s.fx) ** 2 + (me.y - s.fy) ** 2 > 1300 * 1300 },
  { face: 'mimi', t: '補刀賺錢', d: (touch) => `敵人小兵血快沒時，${touch ? '按「打」' : '右鍵點它'}打最後一下，可以多拿錢。補到 2 隻！`, done: (V, me) => me.lh >= 2 },
  { face: 'guadi', t: '放技能', d: (touch) => touch ? '按住技能按鈕、拖去瞄準，放開就放出去。' : '按住 Q（或 W）會出現瞄準範圍，對準敵人放開。', done: (V, me, s) => s.casts > 0 },
  { face: 'hulu', t: '一起推塔', d: () => '自己的小兵在敵人沙堡下扛著時，一起打塔。沒有小兵幫忙，打塔只有 4 成傷害喔！', done: (V, me, s) => s.towerHit > 0 },
  { face: 'lili', t: '學會了！', d: (touch) => `血少就${touch ? '按「家」' : '按 H'}回家補血。把對面的大沙漏拆掉就贏了，加油！`, done: (V, me, s) => s.endT && V.t > s.endT },
];

export function createGuide(app, IS_TOUCH) {
  if (localStorage.getItem('moba-guide')) return null;
  const T = app.T, me0 = app.sess.me;
  const [fx, fy] = T.teams[me0.team].fountain;
  const s = { i: 0, items0: me0.items.length + me0.stash.length, casts: 0, towerHit: 0, fx, fy, endT: 0 };
  const el = document.createElement('div');
  el.id = 'guide';
  el.innerHTML = '<img alt=""><div><small></small><b></b><p></p><button type="button">略過教學</button></div>';
  const hud = document.getElementById('hud');
  hud.appendChild(el); hud.classList.add('guiding');
  const finish = () => { localStorage.setItem('moba-guide', '1'); el.remove(); hud.classList.remove('guiding'); G.off = true; };
  el.querySelector('button').onclick = finish;
  const show = () => {
    const st = STEPS[s.i];
    el.querySelector('img').src = `art/${st.face}_face.webp`;
    el.querySelector('small').textContent = `新手教學 ${s.i + 1}／${STEPS.length}`;
    el.querySelector('b').textContent = st.t;
    el.querySelector('p').textContent = st.d(IS_TOUCH);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  };
  const G = {
    off: false,
    onEvent(e, me) {
      if (e.e === 'hit' && e.id === me.id) s.hurt = performance.now();   // 正在挨打：教學卡先變淡，別擋著
      if (e.e === 'cast' && e.id === me.id) s.casts++;
      if (e.e === 'hit' && e.by === me.id) { const t = app.sess.V.byId.get(e.id); if (t && (t.kind === 'tower' || t.kind === 'core')) s.towerHit++; }
      if (e.e === 'immune' && STEPS[s.i].t === '一起推塔') { const me2 = app.sess.me; if ((e.x - me2.x) ** 2 + (e.y - me2.y) ** 2 < 900 * 900) s.towerHit++; }
    },
    update(V, me) {
      if (G.off || !me) return;
      el.classList.toggle('calm', performance.now() - (s.hurt || -9e9) < 2500);
      if (STEPS[s.i].done(V, me, s)) {
        s.i++;
        if (s.i >= STEPS.length) { finish(); return; }
        if (s.i === STEPS.length - 1) s.endT = V.t + 9;
        app.sfx.play('goal');
        show();
      }
    },
    // 在商店旁、該買東西時讓雜貨店頭上的提示一直亮著
    wantShop: (V, me) => !G.off && s.i === 0 && nearShop(V, me),
  };
  show();
  return G;
}
