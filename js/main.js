// 沙沙與呼嚕：一起搬金沙（網頁試玩版）主程式：畫面流程、固定 60 格規則、輸入、存檔。
import { CoopSim, DT, expandInputs } from './sim.js';
import { TUNING, LEVELS, VISUALS } from './data.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { HeadTransition } from './transition.js';
import { pressBounce, Spring } from './feel.js';
import { TitleStage } from './title.js';
import { NetSession, CMD, newCode, cleanCode, pickTransport } from './net.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game'), input = new Input(), sfx = new Sfx();
const transition = new HeadTransition($('wipe'));
// 卡關 25 秒後，夥伴頭上冒出的提示（每關一句，講「誰做什麼」，不直接講答案的每一步）
const HINTS = {   // 文案：GPT 席位審稿（#28）改寫；第二句是卡更久才出現的「更具體」提示
  '1-1': [{ p: 0, text: '高高的地方交給我。' }, { p: 1, text: '沙沙跳得比我高，瓶子讓沙沙拿。' }],
  '1-2': [{ p: 1, text: '沙沙，踩我頭上，再跳一次。' }, { p: 0, text: '呼嚕站到高台下，我踩呼嚕的頭再跳。' }],
  '1-3': [{ p: 0, text: '呼嚕踩住，我去對面幫你。' }, { p: 1, text: '重踏板我來踩，輕的交給沙沙。' }],
  '1-4': [{ p: 1, text: '我按 ↓ 抱你，再按 ↓ 丟高高。' }, { p: 0, text: '站到呼嚕面前，讓呼嚕抱起我往上丟。' }],
  '1-5': [{ p: 0, text: '先跳，再按 S，我去開橋。' }, { p: 1, text: '助跑跳起來，在半空中再按 S。' }],
  '1-6': [{ p: 1, text: '你篩沙拿瓶子，我來封瓶出貨。' }, { p: 0, text: '我爬閣樓拿瓶子，細沙倒進瓶子交給呼嚕。' }],
  '1-7': [{ p: 0, text: '粉紅沙染好就拿，別放到結塊。' }, { p: 1, text: '染缸的條子變紅，就快結塊了。' }],
  '1-8': [{ p: 0, text: '呼嚕，把箱子推過來，我們踩著上去吧。' }, { p: 0, text: '讓箱子幫忙踩踏板，我們就能一起過去了。' }],
  '1-9': [{ p: 1, text: '下面好像有東西，我跳一下試試。' }, { p: 0, text: '矮矮的洞我鑽得進去，開關交給我。' }],
  '1-10': [{ p: 0, text: '你踩踏板，我搭升降台上去。' }, { p: 1, text: '沙沙，幫我踩住上面的踏板，換我上去囉。' }],
  '1-11': [{ p: 0, text: '最後一關了，學過的都用上吧！' }, { p: 1, text: '箱子推到高台邊，我就上得去。' }],
  // 第二世界（2P 米米）
  '2-1': [{ p: 1, text: '軟軟的沙交給我，按 ↓ 就挖開囉。' }, { p: 1, text: '沙沙站在岩台下，我踩你的頭爬上去。' }],
  '2-2': [{ p: 1, text: '我在滾輪裡跑，門就會開，快衝！' }, { p: 0, text: '我過去踩踏板，米米就能從滾輪出來了。' }],
  '2-3': [{ p: 0, text: '坑太寬了，我跳起來再翻滾。' }, { p: 1, text: '我跑滾輪送你上去，你在上面踩踏板幫我開門。' }],
  '2-4': [{ p: 1, text: '挖、跑、踩頭，學過的都用上吧！' }, { p: 0, text: '米米跑滾輪時，我衝過去踩踏板撐住門和橋。' }],
  '2-5': [{ p: 1, text: '大門就在前面了，我們一起把它打開！' }, { p: 1, text: '地窖裡有滾輪，我挖下去跑，升降台就會載沙沙上去。' }],
  '2-6': [{ p: 1, text: '地板底下好像有踏板，我挖下去踩。' }, { p: 0, text: '米米踩住地窖的踏板，我過門後換我踩。' }],
  '2-7': [{ p: 1, text: '滾輪停了門就會關，我先把路挖好。' }, { p: 1, text: '跑滿了再跳出來衝，沙沙在門口等我。' }],
  '2-8': [{ p: 0, text: '我踩踏板，米米搭升降台上去。' }, { p: 1, text: '牆過不去，我從地道鑽過去開門。' }],
  '3-1': [{ p: 1, text: '水裡交給我，沙沙跳到我頭上。' }, { p: 1, text: '我浮在水面別動，你站穩了我再慢慢游。' }],
  '3-2': [{ p: 1, text: '開關和瓶子太遠？我按 ↓ 用舌頭黏。' }, { p: 1, text: '我先游到對岸，面向沙沙按 ↓ 把你拉過來。' }],
  '3-3': [{ p: 1, text: '載、黏、拉，學過的都用上吧。' }, { p: 0, text: '坑太寬我跳不過，呱滴在對岸拉我一把。' }],
  '3-6': [{ p: 0, text: '我站上升降台，呱滴黏開關。' }, { p: 1, text: '我站在深坑邊，舌頭黏得到對面的開關。' }],
  '3-7': [{ p: 0, text: '我踩踏板，呱滴搭升降台上去。' }, { p: 1, text: '水門要你踩住，我游過去碰對岸的開關。' }],
  '3-8': [{ p: 1, text: '每一段都要兩個人，一段一段來。' }, { p: 0, text: '我踩踏板，呱滴的舌頭才黏得動開關。' }],
  '4-1': [{ p: 1, text: '我按 ↓ 衝刺，雪堆一撞就開。' }, { p: 0, text: '岩頂太低跳不過，我站到棉棉背上一起衝。' }],
  '4-2': [{ p: 0, text: '我站到棉棉背上，棉棉在坑邊按 ↓ 衝過去。' }, { p: 1, text: '沙沙踩住踏板，我過門撞開雪堆碰開關。' }],
  '4-3': [{ p: 1, text: '我踩踏板送沙沙上高台，再退後一點助跑撞雪牆。' }, { p: 0, text: '冰上會滑，跳之前先停穩。' }],
  '4-4': [{ p: 1, text: '我站在木箱左邊衝過去，木箱會滑進溝裡壓住踏板。' }, { p: 0, text: '雪牆後面緊接著木箱，一口氣撞過去。' }],
  '4-5': [{ p: 0, text: '我踩住踏板，矮門才會打開讓木箱過去。' }, { p: 1, text: '木箱壓住踏板以後，我們跳過矮門就好。' }],
  '4-6': [{ p: 1, text: '開關藏在雪堆裡，我撞開雪堆就有橋。' }, { p: 0, text: '冰台上的木箱撞下去，會一路滑進溝裡。' }],
  '4-7': [{ p: 1, text: '把木箱撞到雪崖邊，沙沙站上木箱，我再踩沙沙的頭。' }, { p: 0, text: '我自己跳得上去，棉棉要踩我才上得去。' }],
  '4-8': [{ p: 1, text: '雪牆後面就是木箱，衝一次兩個一起撞。' }, { p: 0, text: '我踩住踏板，矮門開了木箱才過得去。' }],
  '4-9': [{ p: 0, text: '我們兩個都先站上升降台。' }, { p: 1, text: '我往左撞木箱，木箱壓住踏板，升降台就會上去。' }],
  '4-10': [{ p: 1, text: '先撞木箱開大門，再把第二個木箱撞到雪崖邊。' }, { p: 0, text: '最後的深坑，我站到棉棉背上一起衝。' }],
  '5-1': [{ p: 1, text: '我按 ↓ 背起沙沙，走進風裡按住 ↑，風會把我們吹上去。' }, { p: 0, text: '峽谷太寬，讓嘎嘎背著我從崖邊滑翔過去。' }],
  '5-2': [{ p: 1, text: '開關太高，我跳起來在半空再拍兩下翅膀。' }, { p: 0, text: '峽谷中間有風，嘎嘎先停在風裡飛高，再滑過去。' }],
  '5-3': [{ p: 1, text: '我站到沙沙頭上再起飛，才拿得到最高的瓶子。' }, { p: 0, text: '升降台送我上平台，嘎嘎幫我踩踏板。' }],
  '5-4': [{ p: 1, text: '開關在風柱頂，我在風裡按住 ↑ 不要往前，就會一直往上飛。' }, { p: 0, text: '高牆前也有風，嘎嘎背著我一起飛過去。' }],
  '5-5': [{ p: 1, text: '飛到小島上空按 ↓ 放手，沙沙掉下去踩踏板。' }, { p: 0, text: '我踩住踏板，嘎嘎先碰開關放木橋，再穿過門。' }],
  '5-6': [{ p: 0, text: '我踩踏板，嘎嘎站在升降台上，升到最高再拍翅膀。' }, { p: 1, text: '高崖讓沙沙踩我的頭跳上去，我自己飛上去。' }],
  '5-7': [{ p: 1, text: '先飛進第一道風飛高，再滑到第二道風。' }, { p: 0, text: '在風裡多停一下，飛得越高滑得越遠。' }],
  '5-8': [{ p: 0, text: '開關上了鎖，我先踩住踏板，嘎嘎再飛上去碰。' }, { p: 1, text: '過了門，我乘風上平台碰開關，門就一直開著。' }],
  '5-9': [{ p: 1, text: '從高台出發一路滑翔，飛低了就先停在石柱上。' }, { p: 0, text: '第二道風在峽谷中間，進去多停一下再往前。' }],
  '5-10': [{ p: 1, text: '我站沙沙頭上拿瓶子，再到風裡碰上鎖的開關。' }, { p: 0, text: '到小島上空放我下去，我踩踏板幫嘎嘎開門。' }],
  '6-1': [{ p: 1, text: '我跳起來碰到牆就會黏住，按住 ↑ 一直往上爬。' }, { p: 0, text: '牆太高跳不上去，就等曬曬黏在牆上，我踩曬曬的頭上去。' }],
  '6-2': [{ p: 1, text: '門打不開，我從門上面的牆爬過去，碰對面的開關。' }, { p: 0, text: '騎樓台階太高，曬曬黏在牆上當我的踏板。' }],
  '6-3': [{ p: 1, text: '開關在懸空的招牌樓頂，跳起來黏住它往上爬。' }, { p: 0, text: '兩層樓：先踩曬曬上矮牆，曬曬再黏上高牆讓我踩。' }],
  '6-4': [{ p: 1, text: '我爬上樓頂站在踏板上，門就會開著。' }, { p: 0, text: '我過了門就踩住門後的踏板，換曬曬過來。' }],
  '6-5': [{ p: 1, text: '一樓和三樓我黏在牆上給沙沙踩，二樓沙沙自己跳得上。' }, { p: 1, text: '開關在懸空樓的牆面上：退後一步再跳，才黏得住、不會鑽到下面。' }],
  '6-6': [{ p: 0, text: '我先踩住踏板，樓頂上鎖的開關才碰得動。' }, { p: 1, text: '最高的瓶子在閣樓上：我黏在閣樓的牆上讓沙沙踩。' }],
  '6-7': [{ p: 1, text: '我翻過第一道門，站在踏板上撐住門。' }, { p: 0, text: '第二道門：我踩住這邊的踏板，曬曬翻過去碰開關。' }],
  '6-8': [{ p: 1, text: '從招牌頂往右跑著跳，碰到下一塊招牌就黏住。' }, { p: 0, text: '我在坑邊等，曬曬碰到最後一塊的開關，橋就出來了。' }],
  '6-9': [{ p: 0, text: '我先站上升降台，曬曬再去樓頂踩踏板。' }, { p: 1, text: '升降台降下來以後，我站上去黏住高台的牆爬上去。' }],
  '6-10': [{ p: 1, text: '樓頂踏板撐門、兩層樓踩頭、牆面開關放橋，學過的全部用上。' }, { p: 0, text: '卡住就想想：這面牆是曬曬爬，還是我踩曬曬上去？' }],
  '2-9': [{ p: 1, text: '橋的開關在地底下，我挖下去碰一下。' }, { p: 0, text: '我在高架上踩住踏板，米米趁門開著衝過去碰開關。' }],
  '2-10': [{ p: 0, text: '我踩踏板，米米搭升降台上去挖。' }, { p: 1, text: '我跑滾輪放橋，沙沙過橋踩住對面的踏板。' }],
  '3-9': [{ p: 1, text: '我先游過去碰開關，橋就會放下來。' }, { p: 0, text: '我踩踏板送呱滴上高台，舌頭黏得到對面的開關。' }],
  '3-10': [{ p: 0, text: '我踩住踏板，呱滴的舌頭才黏得動開關。' }, { p: 1, text: '水門要沙沙踩著，我游過去碰開關就一直開著。' }],
  '3-4': [{ p: 0, text: '我踩住踏板，呱滴先過水門。' }, { p: 1, text: '換我踩另一邊的踏板，沙沙走過來。' }],
  '3-5': [{ p: 1, text: '水門、深坑、矮水道，一個一個來。' }, { p: 1, text: '沙沙踩住踏板，我的舌頭才黏得動對岸的開關。' }],
};
// 區段提示（GPT 席位審稿 12/7）：卡在關卡後半段時，第二句改成這一段專用的提示（兩人中點 x 在範圍內）
const ZONE_HINTS = {
  '1-8': [{ x: [40, 47], p: 1, text: '這個踏板比較重，讓箱子來幫忙吧。' }],
  '1-9': [{ x: [41, 51], p: 0, text: '呼嚕，過這座橋不用跳，我們走過去就好。' }],
  '1-10': [{ x: [23, 32], p: 0, text: '這個踏板要呼嚕踩，我搭上去按開關。' }, { x: [37, 50], p: 1, text: '先過去的人，記得幫另一個人踩踏板喔。' }],
  '1-11': [{ x: [12, 18], p: 1, text: '站到我頭上，再跳一次拿瓶子。' }, { x: [19, 33], p: 1, text: '重踏板我來踩，你過門踩另一個。' },
    { x: [34, 46], p: 0, text: '我跳起來再翻滾，過去開橋給你。' }, { x: [47, 72], p: 0, text: '一個踩踏板一個搭，上去的人再幫忙踩上面的。' }],
  '2-1': [{ x: [16, 26], p: 1, text: '站在軟沙上按 ↓，我往下挖拿瓶子。' }, { x: [27, 36], p: 1, text: '沙沙站到岩台邊，我跳到你頭上。' }],
  '2-2': [{ x: [22, 40], p: 0, text: '米米跑滾輪放橋，我過去踩對面的踏板。' }, { x: [41, 60], p: 1, text: '我跑滾輪讓升降台上去，沙沙去碰開關。' }],
  '2-3': [{ x: [20, 36], p: 0, text: '我搭升降台上去，在上面踩踏板幫米米開門。' }, { x: [37, 50], p: 1, text: '沙堆裡有東西，我挖進去看看。' }],
  '2-5': [{ x: [0, 33], p: 1, text: '我在地窖跑滾輪，沙沙搭升降台去拿高架上的瓶子。' }, { x: [34, 49], p: 1, text: '沙沙站到岩台邊，我踩你頭上去挖牆腳的軟沙。' },
    { x: [50, 72], p: 1, text: '木箱底下是軟沙……挖掉的話，它會掉到踏板上吧？' }],
  '3-4': [{ x: [36, 45], p: 1, text: '洞口好矮，載不了你。我游過去，再用舌頭拉你。' }],
  '3-5': [{ x: [22, 36], p: 0, text: '我踩踏板，呱滴到坑邊吐舌頭。' }, { x: [37, 50], p: 1, text: '洞口好矮，我自己游過去，再拉你過來。' }],
  '2-4': [{ x: [9, 20], p: 1, text: '沙沙站到岩台邊，我踩你頭上去挖瓶子。' }, { x: [21, 45], p: 0, text: '米米跑滾輪，我一口氣衝過門和橋。' }, { x: [46, 72], p: 1, text: '高架上的瓶子給沙沙，地底的我來挖。' }],
};
// 看進度的提示（#28 顧問）：卡在某個機關前 12 秒、或連續掉 2 次就先講這一句；機關解開條件就不成立、提示自動收掉
const P0 = (s) => s.players[0], P1 = (s) => s.players[1];
const STATE_HINTS = {
  '1-2': [{ when: (s) => P0(s).y < 9.5 && !s.switches[0].on, p: 1, text: '上面的開關，幫我按一下。' }],
  '1-3': [{ when: (s) => P0(s).x > 24.6 && P1(s).x < 24 && P0(s).x < 38, p: 1, text: '踩住那邊，換我過去了。' },
    { when: (s) => P1(s).x > 25 && P1(s).x < 38 && P0(s).x < 38, p: 0, text: '這次換我幫你開門。' }],
  '1-4': [{ when: (s) => !s.switches[0].on, p: 0, text: '站到熊掌那邊，讓呼嚕丟我。' }],
  '1-5': [{ when: (s) => !s.switches[0].on, p: 0, text: '跳到空中，再按 S 喔。' },
    { when: (s) => s.switches[0].on && !s.switches[1].on && !s.plates[0].down, p: 0, text: '呼嚕，幫我踩住踏板。' }],
  // 2-5：兩個人都到了大門前，門還沒開 → 提醒讓木箱幫忙踩（有人自己站在踏板上時不講）
  // 3-4：呱滴已經過了水門、沙沙還在這邊、那邊的踏板沒人踩 → 提醒輪流踩
  '3-4': [{ when: (s) => P1(s).x > 30 && P0(s).x < 29 && !s.plates[1].down, p: 0, text: '呱滴，換你踩那邊的踏板，幫我開水門。' }],
  // 3-5：呱滴在坑邊、沙沙沒踩踏板、開關還沒開 → 提醒要踏板
  '3-5': [{ when: (s) => !s.switches[0].on && P1(s).x > 26.5 && P1(s).x < 28 && !s.plates[0].down, p: 1, text: '開關被鎖住了，沙沙幫我踩一下踏板。' }],
  '2-5': [{ when: (s) => !s.gates[0].open && P0(s).x > 48 && P1(s).x > 48 && P0(s).x < 58 && P1(s).x < 58, p: 1, text: '我們都過不去……讓木箱幫忙踩踏板吧。' }],
};
const STATE_HINT_T = 12;
// 提示出現的秒數 [第一句, 第二句]；新機制的關卡早一點給（GPT 席位審稿建議的起始值，等真人試玩再調）
const HINT_TIME = { '6-1': [15, 35], '6-2': [20, 40], '6-3': [20, 40], '6-4': [20, 40], '6-5': [20, 40], '6-6': [20, 40], '6-7': [20, 40], '6-8': [20, 40], '6-9': [20, 40], '6-10': [20, 40], '5-1': [15, 35], '5-2': [20, 40], '5-3': [20, 40], '5-4': [20, 40], '5-5': [20, 40], '5-6': [20, 40], '5-7': [20, 40], '5-8': [20, 40], '5-9': [20, 40], '5-10': [20, 40], '4-1': [15, 35], '4-4': [20, 40], '4-5': [20, 40], '4-6': [20, 40], '4-7': [20, 40], '4-8': [20, 40], '4-9': [20, 40], '4-10': [20, 40], '4-2': [20, 40], '4-3': [20, 40], '2-9': [20, 40], '2-10': [20, 40], '3-9': [20, 40], '3-10': [20, 40], '2-6': [20, 40], '2-7': [20, 40], '2-8': [20, 40], '3-6': [20, 40], '3-7': [20, 40], '3-8': [20, 40], '3-1': [15, 35], '3-2': [15, 35], '3-3': [20, 40], '3-4': [20, 40], '3-5': [20, 40], '2-1': [15, 35], '2-2': [15, 35], '2-3': [20, 40], '2-4': [20, 40], '2-5': [20, 40], '1-8': [20, 40], '1-9': [20, 40], '1-10': [15, 35], '1-11': [20, 40] };

// ---------- 存檔 ----------
const SAVE_KEY = 'sasa-coop-save-v1';
let save = { best: {} };
try { save = JSON.parse(localStorage.getItem(SAVE_KEY)) || save; } catch { /* 沒存檔 */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* 不能存 */ } };
// 每個世界的第一關：玩過 1-1 就開（新世界不用先破完上一個世界，試玩比較快看到）
const unlocked = (i) => (NET.on && NET.role === 'guest' && NET.connected ? i < NET.hostN : i === 0 || !!save.best[LEVELS[i - 1].id] || (/-1$/.test(LEVELS[i].id) && !!save.best['1-1']));
// 世界：關卡編號的第一個數字。第二世界起 2P 換朋友（關卡的 partner）
const worldOf = (lv) => Number(String(lv.id).split('-')[0]);
const PARTNER = { hulu: { name: '呼嚕', act: '抱／丟', face: 'hulu_head_win' }, mimi: { name: '米米', act: '挖', face: 'mimi_head_win' }, guadi: { name: '呱滴', act: '吐舌頭', face: 'guadi_head_win' }, mianmian: { name: '棉棉', act: '衝刺', face: 'mianmian_head_win' }, gaga: { name: '嘎嘎', act: '背／放', face: 'gaga_head_win' }, shaishai: { name: '曬曬', act: '放手', face: 'shaishai_head_win' } };
const partnerOf = (lv) => PARTNER[(lv && lv.partner) || 'hulu'] || PARTNER.hulu;
const WORLDS = { 1: '第一世界　沙丘鎮郊外', 2: '第二世界　米米的穀倉田', 3: '第三世界　呱滴的荷花池', 4: '第四世界　棉棉的雪原', 5: '第五世界　嘎嘎的風之山谷', 6: '第六世界　曬曬的老街' };

// ---------- 圖片 ----------
async function loadArt() {
  const names = new Set();
  for (const rig of Object.values(VISUALS.rigs)) { rig.parts.forEach((p) => names.add(p.img)); Object.values(rig.faces || {}).forEach((n) => names.add(n)); }
  // 沒有紙偶零件、整張立繪的朋友（第三世界呱滴）
  for (const f of ['guadi', 'mianmian', 'gaga', 'shaishai']) for (const n of ['stand', 'laugh', 'surprised', 'head_win']) names.add(f + '_' + n);
  const art = {};
  await Promise.all([...names].map((n) => new Promise((res) => { const im = new Image(); im.onload = () => { art[n] = im; res(); }; im.onerror = res; im.src = `art/${n}.webp`; })));
  return art;
}

const G = {
  mode: 'title', solo: false, active: 0, joined: [false, false], levelIndex: 0,
  sim: null, renderer: null, acc: 0, last: 0, clearT: 0, idleT: 0, hint: null, startTick: 0, paused: false,
};

function startLevel(i) {
  G.levelIndex = i;
  const lv = LEVELS[i];
  G.sim = new CoopSim(lv, TUNING);
  G.renderer.setLevel(G.sim, lv);
  G.replay = G.demo ? expandInputs(lv.solution || []) : null;
  G.mode = 'play'; G.clearT = 0; G.idleT = 0; G.falls = 0; G.hint = null; G.acc = 0; input.consumeTaps(); G.active = 0;
  show('screen-title', false); show('title-scene', false); show('screen-clear', false); show('screen-pause', false); show('hud-dom', true);
  $('solo-tag').classList.toggle('hidden', !G.solo);
  updateTouch();
  sfx.duck(false); sfx.setTempo(1);
  // 故事：世界開頭關（story）第一次玩先講；連線、重播時不講（不卡住對方）
  if (lv.story && lv.story.length && !save.best[lv.id] && !NET.session && !G.demo) showStory(lv.story, null);
}

// ---------- 故事：一句一句講，Enter／跳鍵／點一下換下一句；講完才開始動（或接過關畫面） ----------
const SPEAKER = { sasa: { name: '沙沙', face: 'sasa_head_win' }, mimi: { name: '米米', face: 'mimi_head_win' }, hulu: { name: '呼嚕', face: 'hulu_head_win' }, guadi: { name: '呱滴', face: 'guadi_head_win' }, mianmian: { name: '棉棉', face: 'mianmian_head_win' }, gaga: { name: '嘎嘎', face: 'gaga_head_win' }, shaishai: { name: '曬曬', face: 'shaishai_head_win' } };
function showStory(lines, after) {
  G.story = { lines, i: 0, after, prev: G.mode };
  G.mode = 'story';
  sfx.duck(true);
  show('screen-story', true);
  storyLine();
}
function storyLine() {
  const st = G.story, ln = st.lines[st.i], sp = SPEAKER[ln.who] || SPEAKER.sasa, art = G.renderer && G.renderer.art[sp.face];
  const img = $('story-face'); if (art) { img.src = art.src; img.classList.remove('hidden'); } else img.classList.add('hidden');
  $('story-name').textContent = sp.name;
  $('story-text').textContent = ln.text;
  $('story-card').classList.toggle('right', ln.who !== 'sasa');
  $('story-next').textContent = st.i + 1 < st.lines.length ? '下一句 ▶' : st.after ? '好！' : '出發！';
  const c = $('story-card'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
}
function storyNext() {
  const st = G.story; if (!st) return;
  sfx.play('ui');
  if (++st.i < st.lines.length) { storyLine(); return; }
  G.story = null; show('screen-story', false); sfx.duck(false);
  if (st.after) st.after(); else { G.mode = 'play'; input.consumeTaps(); }
}

function show(id, on) { const e = $(id); if (e) e.classList.toggle('hidden', !on); }   // 瀏覽器留著舊網頁、卻抓到新程式時，找不到就跳過

// 手機：碰到螢幕就開觸控按鈕。特技鍵的字跟著目前操作的角色（沙沙＝翻滾、呼嚕＝抱／丟）
let touchOn = false;
function updateTouch() {
  const playing = touchOn && G.mode !== 'title' && !!G.sim;
  show('touch-pad', playing);
  show('tp-swap', playing && G.solo && !NET.session);
  const who = NET.session ? NET.me : G.solo ? G.active : 0;
  $('tp-act').textContent = who ? partnerOf(LEVELS[G.levelIndex]).act : '翻滾';
}

// 手機按鍵壓到機關、橋面或角色時，底色放淡看得到底下（一秒看四次就夠）
let seeT = 0;
function seeThrough(dt) {
  if (!touchOn || (seeT += dt) < 0.25) return; seeT = 0;
  const list = [...document.querySelectorAll('#touch-pad .tp')].map((b) => [b, b.getBoundingClientRect()]);
  if (G.renderer.toView) G.renderer.pads = list.filter(([, r]) => r.width).map(([, r]) => G.renderer.toView(r));   // 看板要避開的按鍵
  for (const [b, r] of list) b.classList.toggle('see', G.renderer.covers(r));
}

// ---------- 標題畫面 ----------
// 標題畫面放不下時整塊等比縮小（2026-12-11 稽查：1280×720、1366 筆電上「開始」被切到畫面外、又不能捲動）
function fitTitle() {
  const el = document.querySelector('#screen-title .title-wrap'); if (!el) return;
  el.style.transform = '';
  // 大螢幕反過來放大，整塊才不會縮在正中間一小塊
  const s = innerHeight > 760 && innerWidth > 1290 ? Math.min(1.9, innerHeight / 736, innerWidth / 1270) : Math.min(1, (innerHeight - 8) / el.offsetHeight);
  if (Math.abs(s - 1) < 0.005) return;
  const ty = (innerHeight - s * el.offsetHeight) / 2 - el.getBoundingClientRect().top;
  el.style.transformOrigin = '50% 0'; el.style.transform = `translateY(${ty.toFixed(1)}px) scale(${s.toFixed(3)})`;
}
// 舞台：兩位角色站在各自的加入卡上方，身高看空出來的地方有多高
let stage = null;
function drawTitleStage(dt) {
  if (!stage) return;
  const lv = LEVELS[G.levelIndex]; stage.set(worldOf(lv), lv.partner || 'hulu');
  const box = $('title-stage').getBoundingClientRect(), h = Math.max(40, Math.min(box.height * 0.9, box.width * 0.5)), y = box.bottom - box.height * 0.07 - 4;
  stage.draw(dt, G.joined, [0, 1].map((i) => { const r = $('join-' + i).getBoundingClientRect(); return { x: r.left + r.width / 2, y, h }; }));
}
function buildTitle() {
  const grid = $('level-grid'); grid.innerHTML = '';
  // 世界分頁：只列出目前這個世界的關卡（關卡變多也不會擠）
  const wNow = worldOf(LEVELS[G.levelIndex]), tabs = $('world-tabs'); tabs.innerHTML = '';
  for (const w of [...new Set(LEVELS.map(worldOf))]) {
    const first = LEVELS.findIndex((lv) => worldOf(lv) === w), t = document.createElement('button');
    t.className = 'wt' + (w === wNow ? ' on' : '') + (unlocked(first) ? '' : ' locked');
    { const [no, name] = (WORLDS[w] || '第' + w + '世界').split('　'); t.innerHTML = `<img alt=""><span><small>${no}</small>${name || ''}</span>`; }
    const face = G.renderer && G.renderer.art[partnerOf(LEVELS[first]).face]; if (face) t.querySelector('img').src = face.src; else t.querySelector('img').remove();
    t.disabled = !unlocked(first) || (NET.on && NET.connected && NET.role !== 'host');
    t.onclick = () => { sfx.unlock(); sfx.play('ui'); if (worldOf(LEVELS[G.levelIndex]) !== w) G.levelIndex = first; buildTitle(); netSel(); };
    tabs.appendChild(t);
  }
  LEVELS.forEach((lv, i) => {
    if (worldOf(lv) !== wNow) return;
    const b = document.createElement('button');
    const best = save.best[lv.id];
    b.className = 'lv' + (unlocked(i) ? '' : ' locked') + (i === G.levelIndex ? ' current' : '');
    b.innerHTML = `<b>${lv.id}</b><span class="lv-name">${lv.title}</span><span class="bt${lv.shop ? ' stars' : ''}">${[0, 1, 2].map((k) => `<i class="${best && best.bottles > k ? 'on' : ''}"></i>`).join('')}</span>`;
    b.disabled = !unlocked(i);
    b.onclick = () => { sfx.unlock(); sfx.play('ui'); G.levelIndex = i; buildTitle(); netSel(); };
    pressBounce(b);
    grid.appendChild(b);
  });
  // 2P 加入卡跟著這個世界的夥伴換（呼嚕／米米）
  const pt = partnerOf(LEVELS[G.levelIndex]), card = $('join-1');
  card.querySelector('b').textContent = '2P ' + pt.name;
  card.querySelector('.keys').innerHTML = `<kbd>←</kbd><kbd>→</kbd>走 <kbd>↑</kbd>跳 <kbd>↓</kbd>${pt.act}`;
  const face = G.renderer && G.renderer.art[pt.face]; if (face) $('title-hulu').src = face.src;
  updateJoin();
  fitTitle(); requestAnimationFrame(fitTitle);
  // 手機橫拿時關卡列可左右滑：把目前選的關卡捲到看得到的地方
  const cur = grid.querySelector('.current'); if (cur && grid.scrollWidth > grid.clientWidth) { const a = cur.getBoundingClientRect(), q = grid.getBoundingClientRect(); grid.scrollLeft += a.left + a.width / 2 - q.left - q.width / 2; };
}
function updateJoin() {
  $('screen-title').classList.toggle('online', !!(NET.on && NET.connected));
  if (NET.on && NET.connected) {
    for (let i = 0; i < 2; i++) { const card = $('join-' + i); card.classList.add('on'); card.querySelector('.state').textContent = i === NET.me ? '你' : '朋友（連線）'; }
    const host = NET.role === 'host';
    $('btn-start').textContent = host ? '一起出發' : '等房主開始…'; $('btn-start').disabled = !host;
    $('btn-online').textContent = '離開連線';
    const bar = $('online-bar'); bar.classList.remove('hidden');
    bar.textContent = `已連線！房號 ${NET.code}　你是 ${NET.me ? partnerOf(LEVELS[G.levelIndex]).name + '（2P）' : '沙沙（1P）'}${host ? '　由你選關' : '　房主選關'}`;
    if (!host) document.querySelectorAll('#level-grid .lv').forEach((b) => { b.disabled = true; b.classList.add('guest'); });
    return;
  }
  $('btn-start').disabled = false; $('btn-online').textContent = '連線玩';
  for (let i = 0; i < 2; i++) {
    const card = $('join-' + i);
    card.classList.toggle('on', G.joined[i]);
    card.querySelector('.state').textContent = G.joined[i] ? '準備好了' : touchOn ? '點我加入' : i === 0 ? '按 W 加入' : '按 ↑ 加入';
  }
  const both = G.joined[0] && G.joined[1];
  $('btn-start').textContent = both ? '一起出發' : G.joined[0] || G.joined[1] ? '一個人玩' : '開始';
}
const joinPop = [new Spring(1, 500, 14), new Spring(1, 500, 14)];
function join(i) {
  if (G.joined[i]) return;
  sfx.unlock(); G.joined[i] = true; sfx.play('join', { p: i }); if (stage) stage.hop(i);
  joinPop[i].value = 1.25; joinPop[i].kick(4);
  updateJoin();
}
function begin() {
  sfx.unlock(); sfx.play('ui');
  G.solo = !(G.joined[0] && G.joined[1]);
  const i = G.levelIndex;
  transition.go(() => startLevel(i), (n) => sfx.play(n));
}

// ---------- 過關 ----------
// 卡片上緣的沙沙和這一關的夥伴。瀏覽器留著舊網頁時沒有這一塊，跳過就好
const castImgs = () => ['clear-p0', 'clear-p1'].map($).filter(Boolean);
function clearCast(lv) {
  const art = (G.renderer && G.renderer.art) || {};
  // 呼嚕、米米用開心的頭像；其他朋友的頭像下緣是平切的，改用笑著的全身圖
  const full = (lv.partner || 'hulu') + '_laugh', p1 = art[full] ? full : partnerOf(lv).face;
  ['sasa_head_win', p1].forEach((n, i) => { const im = $('clear-p' + i); if (!im) return; if (art[n]) im.src = art[n].src; im.classList.toggle('hidden', !art[n]); im.classList.toggle('full', n === full); im.classList.remove('hop'); });
}
function hopCast(k) {
  castImgs().forEach((im, i) => setTimeout(() => { im.classList.remove('hop'); void im.offsetWidth; im.classList.add('hop'); }, (i === k % 2 ? 0 : 70)));
}
function onClear() {
  const lv = LEVELS[G.levelIndex], s = G.sim, secs = (s.tick - G.startTick) / 60;
  const prev = save.best[lv.id];
  if (lv.ending && lv.ending.length && !prev && !NET.session && !G.demo && !G.endingShown) { G.endingShown = true; showStory(lv.ending, () => { G.mode = 'clear'; onClear(); }); return; }
  G.endingShown = false;
  save.best[lv.id] = { bottles: Math.max(prev ? prev.bottles : 0, s.bottleCount), gold: Math.max(prev ? prev.gold : 0, s.goldCount) };
  persist();
  // 小舖關：出貨瓶數／星星／分數；一般關：金沙／金沙瓶／時間
  const shop = !!s.shop;
  $('clear-title').textContent = shop ? '打烊囉！' : '過關！';
  $('clear-l1').textContent = shop ? '出貨' : '金沙';
  $('clear-l2').textContent = shop ? '星星' : '金沙瓶';
  $('clear-l3').textContent = shop ? '分數' : '時間';
  $('clear-bottles').classList.toggle('stars', shop);
  $('clear-gold').textContent = shop ? `${s.served} 瓶` : `${s.goldCount} / ${s.golds.length}`;
  $('clear-time').textContent = shop ? String(s.score) : `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;
  clearCast(lv);
  // 瓶子一個一個蓋章；每蓋一個，上面的兩位就跟著跳一下
  const bt = $('clear-bottles'); bt.innerHTML = '';
  for (let k = 0; k < 3; k++) { const e = document.createElement('i'); bt.appendChild(e); if (k < s.bottleCount) setTimeout(() => { if (!e.isConnected) return; e.classList.add('on'); sfx.play('star', { i: k }); hopCast(k); }, 650 + k * 340); }
  // 掉坑王（好笑的頒獎）：誰掉最多次；一次都沒掉就誇默契
  const fb = G.renderer.fallCount || [0, 0], aw = $('clear-award');
  aw.classList.toggle('hidden', shop);
  if (!shop) {
    const n = Math.max(fb[0], fb[1]);
    aw.textContent = n === 0 ? '🤝 一次都沒掉坑，默契滿分！' : fb[0] === fb[1] ? `🏆 掉坑王：兩個一樣多 ×${n}` : `🏆 本關掉坑王：${fb[0] > fb[1] ? '沙沙' : partnerOf(LEVELS[G.levelIndex]).name} ×${n}`;
  }
  $('btn-next').textContent = G.levelIndex + 1 < LEVELS.length ? '下一關' : '回標題';
  $('btn-next').disabled = !!(NET.session && NET.role !== 'host');
  if (NET.session && NET.role !== 'host') $('btn-next').textContent = '等房主…';
  document.querySelector('#screen-clear .note').textContent = NET.session && NET.role !== 'host' ? '房主按「下一關」就會一起進下一關' : 'Enter／跳鍵＝下一關';
  show('screen-clear', true);
  sfx.duck(true);
}
function next() {
  if (NET.session) {
    if (NET.role !== 'host') return;
    sfx.play('ui');
    const n = G.levelIndex + 1;
    if (n < LEVELS.length) netStart(n); else { netSend({ t: 'lobby' }); transition.go(() => toTitle(), (x) => sfx.play(x)); }
    return;
  }
  sfx.play('ui');
  const n = G.levelIndex + 1;
  if (n < LEVELS.length) transition.go(() => startLevel(n), (x) => sfx.play(x));
  else transition.go(() => toTitle(), (x) => sfx.play(x));
}
function toTitle() {
  setTimeout(updateTouch, 0);
  NET.session = null; show('net-tag', false); show('btn-leave', false); show('net-note', false); $('btn-levels').classList.remove('hidden');
  G.mode = 'title'; show('screen-clear', false); show('screen-pause', false); show('hud-dom', false); show('screen-title', true); show('title-scene', true);
  sfx.duck(false); buildTitle();
}

// ---------- 暫停 ----------
// 卡住的保險：兩人一起回到都走過的最近燈柱（燈柱後面的木箱、坑上的裂磚復原）
function regroup() {
  if (NET.session) { NET.cmd = CMD.REGROUP; netMenu(false); return; }
  show('screen-pause', false);
  transition.go(() => {
    G.sim.regroup();
    for (const e of G.sim.events) G.renderer.onEvent(e);
    G.sim.events.length = 0;
    G.renderer.bakeTerrain();
    G.mode = 'play'; G.idleT = 0; G.hint = null; G.falls = 0; G.acc = 0; input.consumeTaps();
  }, (x) => sfx.play(x));
}

function pause(on) {
  if (NET.session) { netMenu(on); return; }
  $('btn-resume').textContent = '繼續（Esc）';
  if (on) $('btn-regroup').classList.toggle('hidden', !!(G.sim && G.sim.shop));
  if (G.mode !== 'play' && G.mode !== 'pause') return;
  G.mode = on ? 'pause' : 'play'; show('screen-pause', on); sfx.play('ui');
}


// ---------- 連線 ----------
// 房主＝沙沙（1P）、加入的人＝呼嚕（2P）。房主選關；開始時房主送「start」，對方回「ready」才一起開始。
// 遊戲中兩邊只互傳按鍵（js/net.js 的 NetSession 負責倒帶重算），「一起回燈柱」也當成按鍵送，兩邊在同一格執行。
const NET = { on: false, role: null, me: 0, code: '', tr: null, gid: '', peerG: null, connected: false, ep: 0, startedEp: -1,
  timers: [], session: null, lastRecv: 0, menu: false, cmd: 0, hostN: 1, stallT: 0 };
const qsAll = new URLSearchParams(location.search);
function netTimer(fn, ms) { const id = setInterval(fn, ms); NET.timers.push(id); return id; }
function netClearTimers() { NET.timers.forEach(clearInterval); NET.timers = []; }
function netSend(m) {
  if (!NET.tr) return;
  if (NET.role === 'host') m.h = 1; else m.g = NET.gid;
  try { NET.tr.send(m); } catch (e) { /* 掉了就掉了 */ }
}
function onlineStatus(text) { $('online-status').textContent = text; }
function openOnline() {
  sfx.unlock(); sfx.play('ui');
  show('online-pick', true); show('online-wait', false); show('screen-online', true);
  $('code-input').value = '';
}
async function openTransport(code, role) {
  const tr = await pickTransport(qsAll);
  await tr.open(code, role);
  tr.onmessage = onNet;
  return tr;
}
async function hostRoom() {
  sfx.play('ui');
  NET.on = true; NET.role = 'host'; NET.me = 0; NET.connected = false; NET.peerG = null;
  show('online-pick', false); show('online-wait', true); $('code-show').textContent = '····'; onlineStatus('開房間中…');
  for (let tries = 0; tries < 3; tries++) {
    NET.code = newCode();
    try { NET.tr = await openTransport(NET.code, 'host'); break; } catch (e) { NET.tr = null; }
  }
  if (!NET.on) return;
  if (!NET.tr) { onlineStatus('開房間失敗，網路好像不通，等一下再試'); NET.on = false; return; }
  $('code-show').textContent = NET.code; onlineStatus('把房號告訴朋友，等朋友加入…');
  NET.lastRecv = performance.now();
}
async function joinRoom() {
  const code = cleanCode($('code-input').value);
  if (code.length !== 4) { onlineStatus(''); $('code-input').focus(); $('code-input').classList.add('shake'); return; }
  sfx.play('ui');
  NET.on = true; NET.role = 'guest'; NET.me = 1; NET.code = code; NET.connected = false;
  NET.gid = Math.random().toString(36).slice(2, 10);
  show('online-pick', false); show('online-wait', true); $('code-label').textContent = '加入房號'; $('code-show').textContent = code; onlineStatus('連線中…');
  try { NET.tr = await openTransport(code, 'guest'); } catch (e) { NET.tr = null; }
  if (!NET.on) return;
  if (!NET.tr) { onlineStatus('連不上，網路好像不通，等一下再試'); NET.on = false; return; }
  const t0 = performance.now();
  const id = netTimer(() => {
    if (NET.connected) { clearInterval(id); return; }
    if (performance.now() - t0 > 20000) { clearInterval(id); onlineStatus(`連不上房號 ${code}：確認房號對不對，或換 Wi‑Fi 再試一次`); closeTransport(); NET.on = false; setTimeout(() => { if (!NET.on) { show('online-pick', true); show('online-wait', false); } }, 2200); return; }
    netSend({ t: 'hello' });
  }, 500);
  netSend({ t: 'hello' });
}
function closeTransport() { netClearTimers(); try { NET.tr && NET.tr.close(); } catch (e) { /* 無妨 */ } NET.tr = null; }
function leaveOnline(msg) {
  if (!NET.on) return;
  if (NET.connected) netSend({ t: 'bye' });
  closeTransport();
  const wasPlaying = !!NET.session;
  Object.assign(NET, { on: false, role: null, connected: false, session: null, menu: false, peerG: null, startedEp: -1 });
  show('screen-online', false); show('net-tag', false); show('btn-leave', false); show('net-note', false); $('btn-levels').classList.remove('hidden'); $('btn-start').disabled = false; $('screen-title').classList.remove('online');
  for (let i = 0; i < 2; i++) G.joined[i] = false;
  const bar = $('online-bar');
  if (msg) { bar.textContent = msg; bar.classList.remove('hidden'); setTimeout(() => { if (!NET.on) bar.classList.add('hidden'); }, 5000); } else bar.classList.add('hidden');
  if (wasPlaying || G.mode !== 'title') { show('screen-pause', false); show('screen-clear', false); if (transition.busy) toTitle(); else transition.go(() => toTitle(), (x) => sfx.play(x)); }
  else buildTitle();
}
function onConnected() {
  NET.connected = true; NET.lastRecv = performance.now();
  sfx.play('join', { p: 1 - NET.me });
  show('screen-online', false);
  G.joined = [true, true];
  // 待在選關畫面時互相打招呼，知道對方還在
  netTimer(() => { if (!NET.session) netSend({ t: 'ping' }); }, 1000);
  buildTitle();
}
function netSel() { if (NET.on && NET.connected && NET.role === 'host') netSend({ t: 'sel', i: G.levelIndex }); }
function unlockedCount() { let n = 1; while (n < LEVELS.length && unlocked(n)) n++; return n; }
// 房主：開始某一關（對方回 ready 才開始）
function netStart(i) {
  NET.ep++; const ep = NET.ep; G.levelIndex = i;
  const send = () => { if (NET.ep === ep && NET.startedEp !== ep) netSend({ t: 'start', ep, i }); };
  const id = netTimer(() => { if (NET.startedEp === ep || NET.ep !== ep) clearInterval(id); else send(); }, 300);
  send();
  show('screen-clear', false); show('screen-pause', false); NET.menu = false;
}
function startOnline(i) {
  startLevel(i);
  G.solo = false; $('solo-tag').classList.add('hidden'); updateTouch();
  NET.menu = false; NET.cmd = 0; NET.stallT = 0;
  const ep = NET.ep;   // 這一局的編號固定下來：舊的一局還在送的訊息不會混進新的一局
  NET.session = new NetSession({ me: NET.me, sim: G.sim, send: (m) => { m.ep = ep; netSend(m); } });
  NET.session.ep = ep;
  show('net-tag', true); show('btn-leave', true); show('net-note', true); $('btn-levels').classList.toggle('hidden', NET.role !== 'host');
}
function goOnline(i) {
  if (transition.busy) startOnline(i); else transition.go(() => startOnline(i), (x) => sfx.play(x));
}
function netMenu(on) {
  NET.menu = on; show('screen-pause', on); sfx.play('ui');
  if (on) { $('btn-regroup').classList.toggle('hidden', !!G.sim.shop); $('btn-resume').textContent = '回到遊戲（Esc）'; }
}
function onNet(m) {
  if (!NET.on || !m || typeof m !== 'object') return;
  if (NET.role === 'host') {
    if (m.h) return;                                    // 別的房主（不該發生）
    if (m.t === 'hello') {
      if (!NET.peerG || NET.peerG === m.g) {
        const first = !NET.peerG; NET.peerG = m.g;
        netSend({ t: 'welcome', to: m.g, i: G.levelIndex, n: unlockedCount() });
        if (first) onConnected();
      } else netSend({ t: 'full', to: m.g });
      return;
    }
    if (m.g !== NET.peerG) return;
    NET.lastRecv = performance.now();
    if (m.t === 'ready' && m.ep === NET.ep && NET.startedEp !== m.ep) { NET.startedEp = m.ep; goOnline(G.levelIndex); }
    else if (m.t === 'ask' && NET.session) { if (m.what === 'restart') netStart(G.levelIndex); }
    else if (m.t === 'in' && NET.session && m.ep === NET.session.ep) NET.session.onMessage(m);
    else if (m.t === 'bye') leaveOnline('朋友離開了');
    return;
  }
  // 加入的人：只聽房主的
  if (!m.h) return;
  if (m.t === 'welcome' && m.to === NET.gid) { G.levelIndex = m.i; NET.hostN = m.n; if (!NET.connected) onConnected(); return; }
  if (m.t === 'full' && m.to === NET.gid) { onlineStatus('這個房間已經有兩個人了'); return; }
  if (!NET.connected) return;
  NET.lastRecv = performance.now();
  if (m.t === 'sel') { G.levelIndex = m.i; if (G.mode === 'title') buildTitle(); }
  else if (m.t === 'start') {
    netSend({ t: 'ready', ep: m.ep });
    if (NET.startedEp !== m.ep) { NET.startedEp = m.ep; NET.ep = m.ep; G.levelIndex = m.i; show('screen-clear', false); show('screen-pause', false); goOnline(m.i); }
  } else if (m.t === 'in' && NET.session && m.ep === NET.session.ep) NET.session.onMessage(m);
  else if (m.t === 'lobby') { if (G.mode !== 'title') transition.go(() => toTitle(), (x) => sfx.play(x)); }
  else if (m.t === 'bye') leaveOnline('房主離開了');
}
// 一般關卡事件 → 畫面＋音效（本機和連線共用）
function dispatchEvents(events) {
  for (const e of events) {
    G.renderer.onEvent(e);
    if (e.type === 'strain' && e.t % 12) continue;
    if (e.type === 'push' && e.t % 10) continue;
    sfx.play(e.type, e);
    if (e.type === 'fall') G.falls++;
    if (['gold', 'bottle', 'switch', 'gateOpen', 'checkpoint', 'plateDown', 'crack', 'throw', 'grab', 'serve', 'fill', 'sealed', 'liftEnd'].includes(e.type)) { G.idleT = 0; G.hint = null; G.falls = 0; }
  }
}
// 連線中的一幀
function netFrame(dt) {
  const s = NET.session;
  G.acc += dt;
  let n = 0;
  while (G.acc >= DT && n < 5) { G.acc -= DT; n++; }
  if (n === 5) G.acc = 0;
  if (n > 0 && s.remoteCur > s.cur + 6) n++;      // 落後對方太多（例如切到別的分頁回來）就多算一格追上
  const before = s.rollFrom !== Infinity ? G.sim.tiles.join('') : null;
  const out = s.advance(n, () => {
    const b = (NET.menu || G.mode !== 'play' ? 0 : input.bits(true, NET.me)[NET.me]) | NET.cmd;
    NET.cmd = 0; input.consumeTaps();
    return b;
  }, () => G.renderer.bakeTerrain());
  if (out.rolled && before !== null && before !== G.sim.tiles.join('')) G.renderer.bakeTerrain();
  dispatchEvents(out.events);
  NET.stallT = out.stalled ? NET.stallT + dt : 0;
  // 狀態小牌子
  const silent = performance.now() - NET.lastRecv, tag = $('net-tag');
  let text = `🌐 房號 ${NET.code}`, warn = false;
  if (s.desync >= 0) { text = '⚠ 兩邊畫面不同步了，請房主重來這關'; warn = true; }
  else if (silent > 2500) { text = '對方連線不穩…'; warn = true; }
  else if (NET.stallT > 0.4) { text = '等待對方…'; warn = true; }
  if (tag.textContent !== text) tag.textContent = text;
  tag.classList.toggle('warn', warn);
  return out;
}

// ---------- 主迴圈 ----------
function frame(now) {
  const dt = Math.min(0.05, (now - G.last) / 1000 || 0); G.last = now;
  input.poll();
  if (NET.on && NET.connected && performance.now() - NET.lastRecv > 10000) leaveOnline('連線中斷了');
  if (G.mode === 'title' && NET.on) {
    // 連線的選關畫面：房主用左右選關、Enter 開始；加入的人等房主
    if (NET.connected && NET.role === 'host' && $('screen-online').classList.contains('hidden')) {
      if (input.any('Enter')) netStart(G.levelIndex);
      const dl = input.any('KeyA', 'ArrowLeft') ? -1 : input.any('KeyD', 'ArrowRight') ? 1 : 0;
      if (dl) { const n = G.levelIndex + dl; if (n >= 0 && n < LEVELS.length && unlocked(n)) { G.levelIndex = n; sfx.play('ui'); buildTitle(); netSel(); } }
    }
  } else if (G.mode === 'title') {
    if (input.joinPressed(0)) join(0);
    if (input.joinPressed(1)) join(1);
    if ((G.joined[0] || G.joined[1]) && input.any('Enter')) begin();
    // 選關：A／D 或 ←／→
    const dl = input.any('KeyA', 'ArrowLeft') ? -1 : input.any('KeyD', 'ArrowRight') ? 1 : 0;
    if (dl) { const n = G.levelIndex + dl; if (n >= 0 && n < LEVELS.length && unlocked(n)) { G.levelIndex = n; sfx.play('ui'); buildTitle(); } }
    joinPop.forEach((s, i) => { s.step(dt); $('join-' + i).style.transform = `scale(${s.value.toFixed(3)})`; });
  } else if (G.mode === 'play' && NET.session) {
    if (!transition.busy) {
      if (input.pause()) netMenu(!NET.menu);
      else if (NET.menu && input.any('KeyG') && !G.sim.shop) regroup();
      netFrame(dt);
      G.idleT += dt;
    }
    if (NET.session.clearConfirmed()) { G.clearT += dt; if (G.clearT > 0.9) { G.mode = 'clear'; NET.menu = false; show('screen-pause', false); onClear(); } }
  } else if (G.mode === 'play' && !transition.busy) {
    if (input.pause()) pause(true);
    if (G.solo && (input.swap() || G.swapReq)) { G.swapReq = false; G.active = 1 - G.active; updateTouch(); sfx.play('swap', { p: G.active }); G.renderer.fx[G.active].sq.value = 1.25; G.renderer.fx[G.active].sq.kick(3); }
    G.acc += dt;
    let n = 0;
    while (G.acc >= DT && n < 5) {
      const [a, b] = G.replay ? (G.replay[G.sim.tick] || [0, 0]) : input.bits(G.solo, G.active);
      G.sim.step(a, b);
      input.consumeTaps();
      dispatchEvents(G.sim.events);
      G.acc -= DT; n++;
    }
    if (n === 5) G.acc = 0;
    G.idleT += dt;
    // 提示：卡住不動 25 秒（各關可在 HINT_TIME 調）、或一直掉坑（2 次，#28 顧問）就出現；有進展（拿到東西、開機關）就收起來
    // 階段式：卡 25 秒（或掉 3 次）先給方向，卡到 50 秒再給更具體的做法
    {
      const id = LEVELS[G.levelIndex].id, list = HINTS[id] || [], [t1, t2] = HINT_TIME[id] || [25, 50];
      const stage = G.idleT > t2 ? 1 : (G.idleT > t1 || G.falls >= 2) ? 0 : -1;
      // 先到燈籠門的人：「我在這裡等你。」（門已經亮、另一個還沒到）
      const sim = G.sim, inA = sim.inDoor && sim.inDoor(sim.players[0]), inB = sim.inDoor && sim.inDoor(sim.players[1]);
      const st = (STATE_HINTS[id] || []).find((q) => q.when(sim));
      if (!sim.shop && sim.doorReady() && inA !== inB) { const who = inA ? 0 : 1; if (!G.hint || G.hint.wait !== who) G.hint = { p: who, text: '我在這裡等你。', wait: who }; }
      else if (st && stage < 1 && (G.idleT > STATE_HINT_T || G.falls >= 2)) { if (G.hint !== st) G.hint = st; }
      else if (stage >= 0 && list.length) {
        let h = list[Math.min(stage, list.length - 1)];
        const mx = (G.sim.players[0].x + G.sim.players[1].x) / 2;
        const z = (ZONE_HINTS[id] || []).find((q) => mx >= q.x[0] && mx <= q.x[1]);
        if (z && (stage === 1 || G.falls >= 2)) h = z;
        if (G.hint !== h) G.hint = h;
      } else if (G.hint && (G.hint.wait !== undefined || (st !== G.hint && (STATE_HINTS[id] || []).includes(G.hint)))) G.hint = null;
    }
    // 小舖最後 10 秒：音樂加快
    if (G.sim.shop) sfx.setTempo(G.sim.timeLeft > 0 && G.sim.timeLeft <= 600 ? 1.25 : 1);
    if (G.sim.cleared) { G.clearT += dt; if (G.clearT > 0.9 && G.mode === 'play') { G.mode = 'clear'; onClear(); } }
  } else if (G.mode === 'pause') {
    if (input.pause() || input.any('Enter')) pause(false);
    else if (input.any('KeyR')) { show('screen-pause', false); transition.go(() => startLevel(G.levelIndex), (x) => sfx.play(x)); }
    else if (input.any('KeyG') && !G.sim.shop) regroup();
  } else if (G.mode === 'story') {
    if (input.confirm()) storyNext();
  } else if (G.mode === 'clear') {
    if (input.confirm()) next();
    if (NET.session) netFrame(dt); else G.acc = 0;
  }
  if (G.mode === 'title' && !$('screen-title').classList.contains('hidden')) drawTitleStage(dt);
  if (G.sim && G.mode !== 'title') {
    seeThrough(dt);
    G.renderer.draw(G.mode === 'pause' ? 0 : dt, { solo: G.solo, active: G.active, hint: G.hint, you: NET.session ? NET.me : -1 });
    // clear 狀態也讓規則繼續跑（角色歡呼）；連線時由 netFrame 跑
    if (G.mode === 'clear' && !NET.session) { G.sim.step(0, 0); }
  }
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---------- 啟動 ----------
(async () => {
  const art = await loadArt();
  G.renderer = new Renderer(canvas, art, VISUALS);
  addEventListener('resize', () => { G.renderer.resize(); fitTitle(); });
  if ($('title-scene') && $('title-stage')) stage = new TitleStage($('title-scene'), G.renderer);
  // 標題畫面的頭像
  if (art.sasa_head_win) $('title-sasa').src = art.sasa_head_win.src;
  if (art.hulu_head_win) $('title-hulu').src = art.hulu_head_win.src;
  for (const id of ['btn-start', 'btn-next', 'btn-retry', 'btn-resume', 'btn-regroup', 'btn-restart', 'btn-levels', 'btn-mute', 'join-0', 'join-1']) pressBounce($(id));
  $('btn-start').onclick = () => { if (NET.on) { if (NET.connected && NET.role === 'host') netStart(G.levelIndex); return; } if (!G.joined[0] && !G.joined[1]) { G.joined[0] = true; } begin(); };
  $('btn-online').onclick = () => { if (NET.on) leaveOnline(); else openOnline(); };
  $('btn-host').onclick = () => hostRoom();
  $('btn-join').onclick = () => joinRoom();
  $('code-input').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') joinRoom(); });
  $('code-input').addEventListener('input', () => { const v = cleanCode($('code-input').value); if (v !== $('code-input').value) $('code-input').value = v; });
  $('btn-online-cancel').onclick = () => { sfx.play('ui'); if (NET.on) leaveOnline(); show('screen-online', false); };
  $('btn-leave').onclick = () => leaveOnline();
  for (const id of ['btn-online', 'btn-host', 'btn-join', 'btn-online-cancel', 'btn-leave']) pressBounce($(id));
  $('join-0').onclick = () => join(0);
  $('join-1').onclick = () => join(1);
  $('btn-next').onclick = next;
  $('story-next').onclick = (e) => { e.stopPropagation(); storyNext(); };
  $('screen-story').onclick = () => storyNext();
  pressBounce($('story-next'));
  $('btn-retry').onclick = () => { sfx.play('ui'); if (NET.session) { if (NET.role === 'host') netStart(G.levelIndex); else netSend({ t: 'ask', what: 'restart' }); return; } transition.go(() => startLevel(G.levelIndex), (x) => sfx.play(x)); };
  $('btn-resume').onclick = () => pause(false);
  window.addEventListener('beforeunload', () => { if (NET.on && NET.connected) netSend({ t: 'bye' }); });
  $('btn-regroup').onclick = () => regroup();
  $('btn-restart').onclick = () => { show('screen-pause', false); if (NET.session) { NET.menu = false; if (NET.role === 'host') netStart(G.levelIndex); else netSend({ t: 'ask', what: 'restart' }); return; } transition.go(() => startLevel(G.levelIndex), (x) => sfx.play(x)); };
  $('btn-levels').onclick = () => { if (NET.session) { if (NET.role !== 'host') return; netSend({ t: 'lobby' }); show('screen-pause', false); NET.menu = false; } transition.go(() => toTitle(), (x) => sfx.play(x)); };
  $('btn-pause').onclick = () => pause(true);
  const muteBtn = $('btn-mute');
  const syncMute = () => { muteBtn.textContent = sfx.muted ? '聲音：關' : '聲音：開'; };
  muteBtn.onclick = () => { sfx.unlock(); sfx.setMuted(!sfx.muted); syncMute(); };
  syncMute();
  const shakeBtn = $('btn-shake');
  shakeBtn.onclick = () => { G.renderer.reduceShake = !G.renderer.reduceShake; shakeBtn.textContent = G.renderer.reduceShake ? '畫面震動：關' : '畫面震動：開'; sfx.play('ui'); };
  pressBounce(shakeBtn);
  addEventListener('pointerdown', () => sfx.unlock(), { once: true });
  // 手機：第一次碰螢幕就切成觸控模式
  input.bindTouch($('touch-pad'));
  const enableTouch = () => { if (touchOn) return; touchOn = true; document.body.classList.add('touch'); updateTouch(); if (G.mode === 'title') updateJoin(); };
  addEventListener('touchstart', enableTouch, { passive: true });
  // 手機直拿時請玩家轉橫；按「直拿也要玩」之後這次開網頁就不再提醒
  const rotateTip = () => {
    let skip = false; try { skip = sessionStorage.getItem('sasa-coop-portrait') === '1'; } catch (e) { /* 無妨 */ }
    const portrait = innerHeight > innerWidth * 1.15;
    show('rotate-tip', touchOn && portrait && !skip);
  };
  $('rt-skip').addEventListener('click', () => { try { sessionStorage.setItem('sasa-coop-portrait', '1'); } catch (e) { /* 無妨 */ } sfx.unlock(); sfx.play('ui'); rotateTip(); });
  addEventListener('resize', rotateTip); addEventListener('orientationchange', rotateTip);
  addEventListener('touchstart', rotateTip, { passive: true, once: true });
  if (matchMedia('(pointer: coarse)').matches) enableTouch();
  rotateTip();
  $('tp-swap').addEventListener('pointerdown', (e) => { e.preventDefault(); G.swapReq = true; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play') pause(true); });
  // 嵌在別的頁面（iframe）裡時，鍵盤要先拿到焦點：點畫面任何地方就取焦點；按鈕按完立刻放掉焦點，免得空白鍵又按到按鈕
  addEventListener('pointerdown', () => { try { window.focus(); } catch (e) { /* 無妨 */ } });
  document.addEventListener('click', (e) => { if (e.target instanceof HTMLButtonElement) e.target.blur(); });
  // 視窗失去焦點（點到外面）就自動暫停，回來時玩家看得到暫停畫面，不會角色自己亂跑
  addEventListener('blur', () => { if (G.mode === 'play') pause(true); });
  buildTitle();
  // 給自動測試用：?level=1-3 直接進關卡，&solo=1 單人
  const qs = new URLSearchParams(location.search);
  G.demo = qs.get('replay') === '1';
  if (qs.get('level')) { const i = LEVELS.findIndex((l) => l.id === qs.get('level')); if (i >= 0) { G.solo = qs.get('solo') === '1'; startLevel(i); } }
  window.__coop = G; window.__net = NET; window.__input = input; window.__LEVELS = LEVELS;
  requestAnimationFrame((t) => { G.last = t; requestAnimationFrame(frame); });
})();
