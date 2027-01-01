# 沙沙與呼嚕：一起搬金沙（網頁試玩版）

「沙沙跟朋友」的雙人合作遊戲網頁版。網址：https://sasa-studio.github.io/coop/

- 同一台電腦：1P 沙沙（WASD）、2P 呼嚕（方向鍵），也可以插兩支手把。
- 連線玩：按「連線玩」→ 一人開房間、另一人輸入 4 碼房號（PeerJS 點對點，只傳按鍵）。
- 手機：直拿或橫拿都可以，畫面上有觸控按鈕。

這個 repo 只放發布用的檔案；正本在私人 repo `sasa-game` 的 `coop-web/`，改版時從那邊同步過來。
`vendor/peerjs.min.js` 是 PeerJS 1.5.4（MIT 授權，見 `vendor/peerjs.LICENSE`）。

## 沙沙麵包坊（bakery/）
3D 多人合作料理，網址 https://sasa-studio.github.io/coop/bakery/ 。本機 1–4 人或 4 碼房號連線（PeerJS，主機算規則、客人送按鍵收快照；TURN 共用 `js/net_config.js`）。正本在 `sasa-game` 的 `bakery-web/`，改版從那邊複製過來。

## 沙沙生存（survive/）
類倖存者動作遊戲，網址 https://sasa-studio.github.io/coop/survive/ 。單人；線上合作 2～4 人用 4 碼房號（或邀請連結 `#room=房號`），連線方式跟麵包坊同一套（PeerJS＋`js/net_config.js` 的 TURN）。正本在 `sasa-game` 的 `web/survive/`，圖在專案檔案區，改版從那邊複製過來。鏡頭、字、圖示依螢幕短邊放大 1～2 倍（`G.U`；手機維持 1 倍），畫面跑不動時 `js/pace.js` 會先收光束再降解析度。

## 沙沙好朋友格鬥（fight/，試玩版）
網址 https://sasa-studio.github.io/coop/fight/ 。對電腦或線上 1 對 1（4 碼房號、鎖步同步，連線同一套）。正本在 `sasa-game` 的 `fight-web/`，art/ 由 `tools/copy_art.py` 產生後複製過來。

## 沙沙拔拔樂（baba/）
拔插銷沙流解謎，網址 https://sasa-studio.github.io/coop/baba/ 。單人、13 關（米米、嘎嘎、呼嚕篇）。程式正本在 `sasa-game` 的 `web/`，art/ 來自 Claude 試玩頁 artifact（2026-12-12 稽查搬上公開站）。

## 颱風假 Typhoon Day Off: Harbor Run（typhoon/，原創開放世界城市試玩雛型）
網址 https://sasa-studio.github.io/coop/typhoon/ 。虛構台灣港都「浪港市」騎機車跑外送，天氣從晴天、午後雷陣雨一路變到颱風天（鐵捲門拉下、招牌被吹飛、警察抓闖紅燈）。不是沙沙品牌，正本就放這裡（不從 sasa-game 同步）。three.js 與 RoundedBoxGeometry 借用 `bakery/vendor/`。
- 數值：`typhoon/data/tuning.json`（改超過 2 倍要在 PR 列出）。
- 測試：`node typhoon/tests/test.mjs`（規則 18 項）；在 coop 根目錄開 `python3 -m http.server 8765` 後跑 `node typhoon/tests/playtest.cjs`（瀏覽器試玩 35 項：跑單、車流、警察、輪子貼地、樹都有畫、七種螢幕的標題、手機版面、大字報與提示不互壓、手機負擔上限，約 7 分鐘）。
- 街屋畫面：`typhoon/js/streetkit.js` 把窗框、鐵窗、冷氣、招牌、遮陽棚、騎樓、倉庫門做成立體零件拼在房子上（一個街區一個網格，66 公尺外收起來），`streetstyle.js` 決定每棟的顏色。招牌在 `signs.js`（每間店的字體、圖示、小字），字型子集在 `typhoon/fonts/`，加新字要重新產生。`quality.js` 是跟不上時的自動降載。純畫面，不加碰撞。自己寫的 shader 結尾一定要 `#include <colorspace_fragment>`，不然顏色會比設計的暗又濃（天空和描邊就錯過一次）。改畫面照 sasa-game `docs/畫面品質流程.md`。
- 量手感：`node typhoon/tests/riders.cjs`（新手、手機休閒、急躁、硬核、搗蛋、收集控六種人照導航真的騎 10 分鐘，印送達數、星數、等紅燈秒數、罰款；後面加 `逃跑` 或 `手機逃跑` 量警察追人）。改紅綠燈、罰單、接單數值，前後各跑一次對照。
- 看模型：`typhoon/tests/rider-pose.html`（騎士四個角度，`?rain`、`?night`）。
- 手機畫面大小：手機瀏覽器扣掉網址列以後比螢幕矮很多，直拿大約 390×664、橫拿大約 844×340，版面要用這種大小驗（不是 390×844）。標題那一欄放不下會整欄縮小、直拿時騎士自動擺在字的上面（`js/main.js` 的 `fitTitle`、`titleCamera`）。
- 地面高度：馬路 0、街區（人行道、公園）0.16、碼頭 0.5，一律問 `js/citymesh.js` 的 `groundY()`；車、人、樹不要自己寫死高度。行道樹在 `js/trees.js`（位置來自城市資料，會被風吹）。城市資料裡門口停的機車（`props.parked` 七百多台）還沒畫：位置在人行道正中間會跟路人重疊，要先決定擺法。
- 改到規則檔（`js/sim.js`、`js/citydata.js`、`js/util.js`、`data/tuning.json`）要跑 `node typhoon/tests/golden.mjs > golden.json`，交給 Unity 版（sasa-game `Assets/Typhoon` 的 C# 規則要逐項對得上）。
- 網址參數：`?play` 直接開始、`?phase=typhoon` 從某段天氣開始、`?fixed` 固定時間步（自動測試用）。

## 沙漏紀元：沙丘鎮保衛戰（rts/，原創即時戰略）
網址 https://sasa-studio.github.io/coop/rts/ 。沙沙與朋友們的單人即時戰略：採果子、砍棕櫚、挖金沙，蓋小窩、營房、沙堡塔，從細沙紀升到琉璃紀、星砂紀，擋住霧沼「霉霉幫」一波波來襲；打倒霉霉大巢或守住大沙漏 2 分鐘就贏。三種難度。正本就在這裡。
- 數值：`rts/data/tuning.json`（改超過 2 倍要在 PR 列出）。建築、霉霉幫、資源都是程式手繪（`rts/js/sprites.js`），朋友們用官方角色圖（`rts/art/`）。
- 測試：`node rts/tests/test.mjs`（規則 56 項）；`node rts/tests/bot.mjs`（約 1.5 分鐘：電腦代打劇情 5 章、四族互打 12 場、難度三戰兩勝）；在 coop 根目錄開 `python3 -m http.server 8765` 後跑 `node rts/tests/playtest.cjs`（瀏覽器實際操作 69 項＋截圖，`PORT=` 可換埠）。
- 介面的按鈕一律用「按住 0.1 秒再放開」測（`playtest.cjs` 的 `humanClick`）：整排重畫的介面，真人按下到放開之間按鈕被換掉就點不到，瞬間按放的 `click()` 測不出來。
- 點選判定只有一支 `pickAt`（`rts/js/main.js`）：角色優先，建築看畫出來的樣子（`render.js` 的 `hitBuilding`，透明的地方不算）。另外畫上去的會動零件（塔頂沙漏、風車扇葉）要在 `hitBuilding` 補範圍。
- 跟每格時間有關的動畫（鏡頭縮放的彈簧）要在很慢的電腦上也穩：`playtest.cjs` 會把畫面壓到每秒 8 格再按「+」。連線對戰開房時會比對版本（`main.js` 的 `VER`），改數值或規則記得換版本號。
- 電腦對手 `rts/js/ai_player.js`，三種難度的差別都在 `tuning.json` 的 `ai.player`（採集倍率、工人數、第一波時間、`trainEvery` 幾秒下一張練兵單、輕鬆最多 `barracks` 間營房）。調電腦或四族數值的前後，用 `node rts/tests/ai_metrics.mjs balance 12`（四族互打 144 場，約 4 分鐘；單一輪 12 場的雜訊很大）、`difficulty`（同族互打看三種難度）、`pressure`（對不動的玩家：幾分升紀元、第一波、累計練兵）對照；`ROOT=舊版資料夾` 可以量舊程式。
- 網址參數：`?play` 跳過標題直接開始、`?reveal` 全圖亮（測試用）。

## 沙沙推塔隊（moba/，原創三路推塔）
網址 https://sasa-studio.github.io/coop/moba/ 。晴天隊對月夜隊，5 對 5 或 3 對 3，可以對電腦，也可以開房連線。借用 `rts/js/` 的 util、sprites、minions、audio、path（改那幾個檔要連這裡的測試一起跑）。
- 數值：`moba/data/tuning.json`（改了要同時改 `index.html` 與 `js/main.js` 的版本號；改超過 2 倍要在 PR 列出）。
- 測試：`node moba/tests/test.mjs`（規則＋電腦互打）；`node moba/tests/ai_metrics.mjs 8 normal`（電腦互打統計：衝塔送死、發呆、掉頭次數，調電腦或數值後拿來前後對照）；在 coop 根目錄開 `python3 -m http.server 8765` 後跑 `node moba/tests/playtest.cjs`（瀏覽器用真人手速點商店與背包、手機橫拿）。
- 網址參數：`?play&hero=mimi&diff=easy&size=3` 直接開打、`?nocd` 練習、`?touch` 手機介面、`?local` 同台兩分頁測連線、`#room=房號` 邀請連結。

## 沙沙魔法陣（magic/）
網址 https://sasa-games.web.app/magic/ 。用手指畫魔法陣打怪的俯視角冒險遊戲：一張 4800×4800 的自由地圖、四區大王＋世界王、30 種魔法陣、7 位各有特色的角色、屬性相剋、技能樹、裝備、最多 4 人連線。正本就在這裡，2026-12-30 正式上線（進 `sitemap.xml` 與 `store/`）。
- 形狀辨識 `js/shapes.js`：13 KB 的小型神經網路，在手機上算、不連網。訓練程式 `tools/train_shapes.py`（只要 numpy，資料是 Google Quick, Draw!，CC BY 4.0，不進 git）。`tests/heldout.json` 是沒參加訓練的真人手繪，每種 100 筆；愛心那份資料沒有，是模擬的。
- 劇情與地標在 `data/story.json`（四章任務、村民台詞、燈花與風塔、傳送石、菁英營地）。規則在 `js/story.js`，畫面與流程在 `js/quest.js`，地標圖在 `js/places.js`。加新章節就加一個 `chapters`，步驟種類有 talk、kill、cast、node、elite、pick、lord、guard（守住一個地方）；node 可加 `order`（要照順序）、`sec`（限時）。`card` 是章節過場圖（`assets/card_*.webp`，Gemini 畫的，原檔在專案檔案 ai-dispatch/成品/2026-12-30）。村民用 `only`、`gone` 指定在哪幾章出現。`outro` 是結局。改完跑 `node magic/tests/story_playtest.cjs phone`，會從開場走到結局。
- 帽子、披風、魔杖的位置在 `js/art.js` 的 `RIG`，每隻角色、每個表情各一組。換角色圖或加裝備後一定要跑 `node magic/tests/wear_look.cjs`，看過總表每一格都戴正。
- 改 `js/`、`style.css`、`data/` 後，所有 `?v=` 要一起加一號。
- 魔法陣的畫法是 `data/game.json` 每張 `seq` 的形狀順序。階級規則：小＝一筆直的或尖角、中＝一筆彎的、大＝一圈＋圖案、特大＝兩圈＋圖案、究極＝六芒星（三角形＋倒三角形）＋圖案。加新陣圖時，不可以讓一張是另一張的開頭（測試會擋），這樣畫完就能馬上放；唯一例外是「守護結界」可以接著畫成六芒星，所以會等 0.8 秒。
- 角色在 `data/game.json` 的 `chars`：`mod` 體質、`trait` 特色、`ult` 絕招、`tree` 專屬技能樹；特色與絕招何時發動寫在 `js/sim.js`。角色圖是 `assets/hero_*.webp`，一條四張表情（平常、放招、嚇到、難過），來自私人 repo 的 `expressions/`。
- 定位（老闆 2026-12-30）：沙沙均衡；曬曬、嘎嘎清小怪；石石、呱滴打王（`vs` 是對小怪、對大王的加減成）；呼嚕肉盾；米米輔助。**補血和增益只有米米會**：陣圖標 `only: "mimi"`，跟著等級學會（`chars.mimi.kit`），不會掉落，別的角色畫了也放不出來。地上的補血掉落只補 `loot.healAmt`。改完跑 `sim_test.mjs roles`，會檢查專長真的有差。
- 這款自己的進度存在 `sasa-magic-v1`；大王、等級、陣圖、菁英數、撿到的外型在存檔時回報給 `profile/`（`js/main.js` 的 `share()`），素質倍率只在一個人的數值上加成。網址有 `?test` 時不回報、不加成。
- 改 `js/` 時，`index.html` 與各檔 import 的 `?v=` 要一起加 1，避免新舊檔混用。
- 規則 `js/sim.js`（不碰畫面、支援多位玩家）、成長與掉寶 `js/hero.js`、地圖 `js/world.js`（固定種子）、數值全部在 `data/game.json`（改超過 2 倍要在 PR 列出）。
- 連線 `js/net.js`：PeerJS，房主算怪和傷害，客人自己算走路；掉寶和等級各自一份。房主離開時客人原地變成單人。同一台電腦測試加 `?net=local`。
- 角色、怪、地板圖直接用 `survive/assets/` 的，改那邊的檔名會影響這裡。障礙物、魔杖、帽子、披風用程式畫（`js/art.js`）。
- 測試：`node magic/tests/shapes_test.mjs`、`sim_test.mjs [types|chars|roles]`（六種玩家代打、七隻角色都要能單人過關、專長有差）、`playtest.cjs phone|small|land|desk`、`net_playtest.cjs`（三人連線）、`look.cjs`、`role_look.cjs`（拍各種畫面）。
- 計數代號：magicv 進站、magic 開始、magicend 打倒世界王。

## 沙沙魔法陣：這招還你！（return/，試玩版）
網址 https://sasa-games.web.app/return/ 。預定上 Steam 的第一款遊戲的兩週試玩版：雨夜山城一個場地，三波小怪＋雲鯨大王三段，一場約 4～5 分鐘。畫圈把紅色水滴包住丟回去、畫線擋紫色冰雹、集滿雷畫三角形。繁中與英文。先不給搜尋引擎收錄（`noindex`）。跟 `magic/` 是兩款遊戲，程式分開，只共用形狀辨識（複製一份在 `js/shapes.js`）。
- 規則 `js/sim.js`（不碰畫面、固定種子可重播）；數值、關卡順序、強化全部在 `data/game.json`（改超過 2 倍要在 PR 列出）；畫面 `js/render.js`；流程與操作 `js/main.js`；中英文字 `js/i18n.js`（加中文句子要一起加英文）。
- 沙沙沒有補血技能（老闆 12/30 定：補血是米米的），只有小怪偶爾掉一顆小愛心。
- 圖由 GPT 畫，切圖用 `tools/cut.py`（墊黑底、白底兩張相減取透明度）。橫式與直式是兩張不同的場地圖，走得到的範圍在 `data/game.json` 的 `arenas.*.poly`，換圖要一起改。橫式圖比場地寬（給超寬螢幕），對位在 `arenas.wide.img`。
- 第一關教學（`stages` 的 `calm`）：第一次圈成功之前被打到只濺水、不扣心、也不算「被打」（事件 `soak`）；圈到一次後照常扣。只有雲鯨大王有開。
- 手機直拿場地已經貼齊左右兩邊（走得到的範圍左右只剩 1～5%），不能再放大；改成角色畫大 14%（`render.js` 的 `fig`，只改畫面、碰撞不變）。
- 輸了會從同一關再來，攻擊放慢一點、愛心多一點（`assist`），強化保留。
- 改 `js/`、`style.css`、`data/`、`assets/` 後，所有 `?v=` 要一起加一號（`js/main.js` 的 `V` 也要）。
- 三位大王（12/30 起）：`data/game.json` 的 `levels` 每位一份（場地前綴 `arena`、圖 `sheet`、天氣 `theme`、關卡 `stages`）。風輪狐王（沙塵風車鎮）的沙彈一整串走同一條路，最前面那顆帶風車；圈到它整串沿原路倒退（`shootChain`、`reverse`），只圈到後面的只會消掉。領頭的被擋掉時由下一顆接手。加一位大王：`levels` 加一份、`arenas` 加兩個、`main.js` 的 `ART` 與 `ORDER`、`render.js` 的畫法。
- 破冰海象王（凍結碼頭）吐的冰球會滾到地上停住，圈起來變冰柱（6 秒、最多 3 根）；牠照預警線衝過來撞到冰柱會暈，並掉出紅色碎冰讓人接著圈（`openLane`、`ram`、`freeze`）。預警線上一定補一顆圈得到的冰球。
- 發條鐘鴞王（黃昏鐘塔）吐的齒輪有轉向：紅的順時針、白的逆時針，圈要順著箭頭畫才收得到（`turnOf`、`fits`）；畫反了只會讓齒輪愣 0.45 秒，不扣血。同一把齒輪共用一個大箭頭，散開才各畫各的。輔助模式（assist > 2）不分方向。
- 回音蝠王（水晶洞窟）：音泡圈起來會存進魔杖（`listen`，最多兩段、9 秒），再畫出同樣的形狀（`readTune`：直線、V、W）變成音波還回去（`play`）；3.2 秒內接著唱兩段＝合唱，大王會暈。畫錯不會失去聲音。
- 泡泡河馬王（水上市集）：泡泡有分量（`m`），圈在一起會合併（`merge`）；總分量到 `bub.need`（5）就變金色自己飛回去，越大越痛，到 10 會讓大王暈。不夠就留在場上、外圈金色弧線畫出還差多少；放 8.5 秒會破成四顆水滴。切圖用 `tools/cut_flyers.py hippo`（piv＝肚子底下）。
- 磁鐵企鵝王（極光發電站）：磁力彈有紅＋、藍－兩極（`pole`），大王頭上的磁鐵也是。圈「跟牠同色」的會換極、變金色被吸回去；不同色的自己會飛回去，圈了反而彈開（`magPush`）。牠會換極（`flipPole`）；一口氣吸回 7 顆（`jam`）會讓牠暈。能圈的有白框、不能圈的變淡加虛線，不只靠顏色。切圖用 `tools/cut_flyers.py penguin`（`hat`＝磁鐵放的位置）。
- 煙火狸王（夏夜祭典河堤）：煙火球（`fw`）停在地上。圈沒點火的＝聚成一堆（`gather`）；圈點著的＝它先飛，`fw.reach` 距離內的一顆接一顆連鎖（`fwLink`／`ignite`），越後面越痛，連 7 顆大王會暈。引信燒完會爆成六顆水滴，還會點著旁邊的。金色虛線就是會被牽動的範圍。切圖用 `tools/cut_flyers.py tanuki`（`mid`＝球心）。
- 蜂蜜熊王（琥珀蜂巢森林）：蜂蜜球（`honey`）圈到＝存進沙沙的罐子（`S.pot`），朝大王畫一條線＝整罐潑回去（`S.aimed`／`pour`），存越多每滴越痛，10 滴以上大王會暈。罐子滿（大王戰 14、小怪波 8）會自己噴，只會畫圈的人也能過關。被打到灑一半；落地變蜂蜜灘，踩到走不快。線不是朝大王畫的，仍然是擋牆。
- 鏡面孔雀王（月光鏡子花園）：畫的圈會在場地中線另一邊照出一樣的圈（`S.at(b)`＝這顆子彈要在哪裡畫圈才收得到）。珊瑚紅羽毛用真的圈收，鏡片羽毛（`glass`）只有鏡子裡的圈收得到；大王和落地鏡裡的倒影左右對稱出手，圈一邊等於收兩邊，左右各 3 顆以上傷害 1.35 倍、共 14 顆以上大王會暈。第二、三段大王會跟鏡子換位子。
- 雷鼓虎王（雷雲太鼓台）：全場雷彈（`beat`）跟著同一個拍子（`S.beat` 0～1，一拍 1.15 秒，畫圈變慢時一起變慢），外圈縮到貼住雷彈、變金色的那一刻放手＝準拍，傷害 1.9 倍；連續準拍越來越痛，每 4 次有安可落雷。沒對到拍子也收得到，只是 0.85 倍、連擊歸零。配樂由遊戲的拍子推著走（`audio.js` 的 `pulse`、`sync`），不是照固定速度放。
- 天氣龍王（黎明雲頂神殿，期末考）：輪流用四種天氣，還擊方式都是前面學過的：雨＝圈紅色水滴、風＝照箭頭方向（`gear`）、雪＝圈在一起變重（`bub`）、雷＝對到拍子（`beat`）。成功一次點亮沙沙頭上那顆龍珠（`S.orbs`），四顆全亮就自動放出彩虹：打掉那一段 11% 血、大王會暈、場上清空，龍珠重來。大王頭上的珠子預告下一招是哪種天氣（`boss.sky`），天上飄的雨、風、雪跟著換。最後一段的 `allsky` 一拍換一種天氣。
- 挑戰關（24 個，每位大王兩個）：資料在 `game.json` 的 `trials`，GPT 出題、Claude 調成跑得動的數值。限制有 `time` 秒數、`rings` 圈數、`min` 一圈至少幾顆、`hp`、`noWall`、`ink`；任務 `job`＝哪個事件（`on`）達到條件（`min`／`max`／`is`）算一次，`by`＋`each` 是每一種都要做到，`reset` 發生就歸零、`minus` 少算一次。金牌條件 `gold`：`t` 秒內、`rings` 圈內、`best` 一圈收到幾顆、`hits` 被打幾次以內。過關存 `sv.trials`。打贏那位大王才解鎖，`free` 的不用。
- 每日挑戰：`js/daily.js` 用日期當種子，全世界同一天同一題（大王輪流，一條限制＋兩個強化），連續天數存 `sv.daily`。改了大王名單或強化，過去的題目會跟著變。計數代號 returntrial、returntrialend、returndaily、returndailyend。
- 測挑戰關：`node return/tests/trial_test.mjs 4`（六種玩家、每日挑戰連跑 60 天，過不了會失敗）；真的瀏覽器 `TRIAL=whale1 node return/tests/playtest.cjs desk whale`；畫面 `node return/tests/look_trials.cjs phone`。
- 收藏本（`js/book.js`＋`game.json` 的 `lore`、`feats`、`wands`，文案 GPT 寫）：大王圖鑑、24 個成就、8 支魔杖。做到沒一律從存檔數字算（`tally`），
  `sv.ach` 只記通知過哪些。累計數字：`sv.back` 丟回去、`sv.most` 一圈最多、`sv.dayBest` 每日連續。魔杖用「星星＋金牌」解鎖，只改光線顏色和筆尖小圖案、不改強度；
  金色系的魔杖（`hot`）合拍時改閃薄荷色，免得看不出合拍。測試 `node return/tests/book_test.mjs`，看畫面 `node return/tests/look_book.cjs desk phone small land`。
- 選單頭像：十二張先烤成 `assets/kings.webp`，打開選單只載這一張（原本要載全部大王約 6 MB）。新增或改大王的圖後要重跑 `node return/tools/bake_kings.cjs`。
- 難度：每位大王的 `heat`（出手密度）、`tough`（耐打）寫在 `data/game.json`；大王認真版再乘 `hard`，而且每階段直接用下一階段的招式，沒打贏普通版不能玩。
- 三顆星：打贏、沒輸過、被打 3 次以內，存在 `sv.stars`（位元 1、2、4；認真版的鍵多一個 `!`）。大王連戰：打贏三位解鎖，每位只打最後階段，愛心和強化帶著走。計數代號 returnhard、returnrush、returnrushend。
- 圖用 `tools/cut_fox.py`、`cut_dunes.py`、`cut_walrus.py`、`cut_flyers.py`（會飛的大王）切。計數代號多了 returnfox、returnwalrus、returnowl（開打），returnfoxend、returnwalrusend、returnowlend（打贏）。
- 拍某位大王的畫面：`node return/tests/look_level.cjs fox desk phone`；試玩加大王名字：`node return/tests/playtest.cjs phone fox`。
- 測試：`node return/tests/sim_test.mjs [場數]`（真人手繪辨識＋六種玩家代打）；`node return/tests/playtest.cjs desk|phone|small|land`（真的開網頁打到破關）；`node return/tests/look.cjs`（拍各種畫面）。
- 計數代號：returnv 進站、return 開始、returnboss 見到大王、returnend 破關、returnagain 再玩一次、returnwish 按上市通知。過關門檻：開始 ≥30%、破關 ≥55%、再玩 ≥35%、上市通知 ≥12%。
- 第一次來的人卡在哪（`js/funnel.js`，1/4 陌生人試玩用）：代號 `rtm`（手機）／`rtd`（電腦）＋`v` 進站、`load5` 五秒內能玩、`play` 開始、`ring15`／`ring` 畫成圈、
  `hit30`／`hit` 打回去、`t60`、`t180`（或已打贏）、`again` 第二局玩 10 秒、`tap3` 只會點、`miss3` 畫三次沒打回去、`q11`～`q38` 問卷第幾題第幾個選項。
  六個數字：load5÷v ≥90%、ring15÷play ≥85%、hit30÷play ≥75%（最重要）、t60÷v ≥80%、t180÷play ≥55%、again÷play ≥40%；門檻多半是 GPT 的推測，未滿 15 人不判成敗。
  問卷只給第一次來、還沒答過的人看（暫停與結算畫面的「答三題」）。測試 `node return/tests/funnel_test.mjs`、`node return/tests/look_ask.cjs desk phone small land`。
- 拍預告：`bash return/tools/trailer.sh zh|en <資料夾>`（用假時鐘一格一格拍，電腦慢也不會掉格；鏡頭表在檔案裡，字幕在 `tools/trailer_zh.json`、`trailer_en.json`）。
  單拍一段或一張截圖、找精彩鏡頭看 `tools/film.cjs` 開頭；`tools/cut.cjs` 負責接片、上字幕、用遊戲自己的音效程式重算聲音。改過規則或數值後，同一秒的畫面會不一樣，要重新 `scan`。
- 認真版試玩：`HARD=1 node return/tests/playtest.cjs desk tiger`。電腦版（Windows）外殼在 sasa-studio 的 `products/return-steam/`，它會檢查 index.html 的網路字型、計數、LINE 小卡各剛好一處。

## 今天不放晴（nosun/，反生存玩法原型）
網址 https://sasa-games.web.app/nosun/ 。反過來玩的生存遊戲：電腦扮演想活到天亮的沙沙、米米、石石，玩家當天氣妖怪，丟怪把他趕回家。一局最多 150 秒。原型先不給搜尋引擎收錄（`noindex`）。正本就在這裡。
- 兩個核心：妖怪被打倒會掉寶石、餵他升級（亂丟等於幫他練功）；他升級抽三張卡時，玩家撕掉一張，那張的背面變成自己的強化。
- 規則 `js/sim.js`（不碰畫面、固定種子可重播，主角的走位在 `think()`）；數值、三位主角的個性、卡片、台詞在 `data/game.json`（改超過 2 倍要在 PR 列出）；畫面 `js/render.js`，場地借 `survive/js/scene.js`、圖借 `survive/assets/`，改那邊的檔名會影響這裡。雨雲邊界、雨、由夜轉橙的天色、標題畫面在 `js/sky.js`。整個介面用 rem，電腦螢幕越大字和卡片越大（倍率在 `js/main.js` 的 `uiScale`）。
- 第一場教學（`main.js` 的 `teach()`）：只亮水滴卡、手指帶著丟第一隻，丟下之前時間不走，再過 20 秒其他卡開放；看過就記在存檔，之後不再出現。測試 `node nosun/tests/lesson.cjs [截圖資料夾]`（手機直、橫、電腦真的點一遍）。
- 測試：`node nosun/tests/sim_test.mjs [0-2]`（規則＋五種玩家代打，發呆一定輸、只丟便宜怪不能常贏、會看時機要能贏）；`node nosun/tests/balance.mjs 20 0`（勝率表）；`SPEED=3 node nosun/tests/play.cjs phone|small|land|desk 0`（真的開瀏覽器打一局，截圖在 /tmp）。
- 計數代號：nosunv 進站、nosun 開始、nosunclear 趕走第三位。改 `js/`、`data/`、`style.css` 後所有 `?v=` 一起加一號。

## 沙沙寫天氣（skywrite/，試玩版）
網址 https://sasa-games.web.app/skywrite/ 。在起霧的玻璃上寫「火日雨雷風冰」，寫什麼就來什麼天氣，八波打到颱風眼。單人、免登入、手機直拿橫拿都可以。正本就在這裡。試玩版先不給搜尋引擎收錄（`noindex`），正式推出時拿掉並加進 `sitemap.xml`。
- 辨識：`skywrite/js/recognize.js`，在手機上比對筆畫，不連網、不用 AI。`js/decide.js` 決定直接放、讓玩家二選一、還是請他重寫，以及停筆多久算寫完。加新字：把筆畫放進 `data/glyphs.json`（來自 npm `hanzi-writer-data` 的 medians，y 要改成 900−y），再跑辨識測試看會不會跟別的字搞混。
- 數值：`skywrite/data/level.json`（改超過 2 倍要在 PR 列出）。規則 `js/sim.js` 不碰畫面。
- 測試：`node skywrite/tests/recognize_test.mjs`（潦草、連筆、筆順亂、亂畫）；`node skywrite/tests/sim_test.mjs`（規則＋六種玩家代打）；`node skywrite/tests/edge_playtest.cjs`（手指觸控、二選一、輸了重來）；`node skywrite/tests/playtest.cjs phone|small|land|desk`（真的在瀏覽器寫字打到贏，一種約 3 分鐘，可同時跑）。測試的字是模擬的，不等於真人；真人的一次認出率會顯示在結果頁。
- 計數代號：skywritev 進站、skywrite 開始、skywriteend 破關、skywriteshare 分享。
- 授權：字形資料衍生自 Make Me a Hanzi／Arphic，授權全文 `skywrite/data/ARPHICPL.TXT` 要一起放著；測試用的 `tests/kanjivg_strokes.json` 取自 KanjiVG（CC BY-SA 3.0，Ulrich Apel），只取六個字並重新取樣，不會上線。

## 跨遊戲共用的角色存檔（profile/）
同一個角色帶著造型、沙幣、素質去玩每一款沙沙遊戲。規格與理由在 sasa-game `docs/共用角色存檔規格.md`。
- `profile/profile.js` 是唯一可以讀寫 `sasa-profile` 的程式，各遊戲不要自己碰那個鍵。遊戲自己的進度（等級、背包、關卡）照舊存自己的。
- 用法：`const p = openProfile(await (await fetch('../profile/catalog.json')).json())`。回報用「到目前為止總共幾次」：`p.report('magic', { elite: 31 })`；撿到裝扮 `p.gain('hat.wizard')`；素質倍率 `p.boost('brave')`（1.00～1.10，對戰和排行榜不可以用）；沙幣 `p.coins`；造型 `p.look`、`p.wear`、`p.name`。
- `profile/catalog.json`：事蹟給多少沙幣與素質、有哪些裝扮。只准新增或調高，不准刪除或調低。遊戲新增帽子、披風、魔杖時要一起加進來（測試會擋）。
- 測試：`node --test profile/tests/profile_test.mjs`。

## 共用設定（所有遊戲同一套，不用登入）
- `js/net_config.js`：TURN 中繼（Metered 免費方案）。
- `js/cloud_config.js`：排行榜資料庫（Firebase 專案 sasa-games，Spark 免費、新加坡）。玩家是匿名身分，看不到登入畫面。
- `firebase/database.rules.json`：資料庫規則的正本。改規則時到 Firebase 主控台 →「Realtime Database」→「規則」貼上後發布；新遊戲在 `rules` 底下加自己的路徑（例如 `<遊戲>/lb/<關卡>/<匿名 id>`），預設全部不能讀寫。

## 消消樂（match3/）
跟麵包坊、沙沙生存同一套：即時連線用 PeerJS＋`js/net_config.js` 的 TURN；排行榜、好友、送禮、聊天、世界首領等存 `js/cloud_config.js` 的 Firebase（匿名身分，不用登入），資料在 `sasanet/<遊戲>/<集合>/<匿名 id>/`，規則見 `firebase/database.rules.json` 的 `sasanet` 區塊（只能寫自己的格子）。
共用連線層 `js/sasa_net.js` 內嵌在 index.html 裡：同一個房號的人連成一組（預設「公開大廳」），點遊戲裡的「已連線」小牌子可開 4 碼私人房、複製邀請網址 `?room=XXXX`。Firebase 規則沒發布或連不上時，自動改成在線玩家互相同步。在 Claude 試玩頁打開時仍走 Claude 的 db／room／user。
- 沙沙的微光菇森：消消樂 https://sasa-studio.github.io/coop/match3/
（氣象站守護隊的公開版就是 `survive/`。）正本在私人 repo `sasa-game` 的 `match3-web/`（2026-12-18 從 Claude 專案檔搬過去）；改 `match3-web/net/sasa_net.js` 後跑 `match3-web/tools/sync.py` 內嵌，再複製過來。

星燼紀元：前哨（非沙沙品牌）2026-12-11 已從公開站移下，原檔備份在私人 repo `sasa-game` 的 `archive/slg-outpost/`。

## LINE 貼圖宣傳小卡（js/line_promo.js）
老闆 2026-12-18 規則：沙沙所有曝光點都要宣傳 LINE 貼圖並附上架連結。所有沙沙遊戲與網頁在 `</body>` 前都要有一行 `<script src="../js/line_promo.js" …>`（放進標題畫面用 `data-into`，浮動按鈕用 `data-when`／`data-pos`，用法寫在檔案開頭）。連結與文案只改 `js/line_promo.js` 一處。新增沙沙遊戲頁時記得加；`typhoon/` 不是沙沙品牌所以不放。

## 沙沙與朋友們（friends/，夥伴介紹頁）
網址 https://sasa-games.web.app/friends/ ，單一位的網址是 `/friends/#mimi` 這種。正本就放這裡。
- 內容全在 `friends/members.json`：`members`（介紹、代表色、口頭禪、生日星座、3D 模型、出現在哪些遊戲）、`bonds`（誰跟誰要好，一對只寫一次，兩邊都會出現）、`games`、`goods`（「把他帶回家」的貼圖與商品，成員用 `goods: [代號]` 指定，沒有就不顯示；貼圖要已開賣、畫面裡真的有那一位才放）。版面會自己排，加人不用改程式。
- 加新成員：`python3 friends/tests/add_member.py ../sasa-studio <id>`（圖從 sasa-studio 的角色庫做出來，資料先照 `character.json` 寫草稿），補好介紹、`color`／`sand`、`games` 和至少一筆 `bonds`，把 `members.json`、`friends.js`、`friends.css` 的 `?v=` 換新，再重做分享圖 `node friends/tests/make_og.cjs`。
- `character.json` 的 `public` 是 false 就是還沒登場，工具會擋下來。這個 repo 是公開的，圖和名字都不要先放進來。
- 3D 按了才下載，模型和材質直接用 `bakery/models/`、`bakery/js/friends3d.js`；`model` 是 null 就不出現 3D 按鈕。
- 測試：`node friends/tests/check.mjs`（資料、圖、字的對比、生日對星座）；在 coop 根目錄開 `python3 -m http.server 8765` 後跑 `node friends/tests/playtest.cjs`（七種螢幕，每一位都走一遍，約 20 秒）。

## 沙沙小檢定（mini/）
學台灣詞洞的做法：一分鐘玩完、玩完拿一張可分享的成績單，題材是台灣日常＋天氣。目錄 https://sasa-games.web.app/mini/ 。正本就放這裡。
- `mini/laundry/`：午後雷陣雨收衣服檢定（三個下午，數值在 `laundry.js` 最上面的 `ROUNDS`、`KIND`）。
- `mini/raincoat/`：紅燈 60 秒穿雨衣檢定（三個晚上，數值在 `raincoat.js` 最上面的 `STEP`、`ROUNDS`）。街景是手繪背景圖（`bg_tall.webp` 直拿、`bg_wide.webp` 橫拿），紅綠燈、路燈、機車、雨衣、雨褲、鞋套、安全帽是程式畫的（`raincoat.js` 的「畫圖」那一段），穿在沙沙身上的東西用貼圖裡的相對位置 `P(u, v)` 定位，照正面的貼圖畫，所以穿好上衣以後只用正面的表情（`faceNow()`）。畫面改了要重跑 `node mini/tests/make_share_pages.cjs raincoat` 和 `node mini/tests/make_og.cjs raincoat`，預覽圖裡的遊戲畫面才會跟著換。
- 角色圖 `mini/art/` 由 sasa-studio 的 `assets/characters/sasa/expressions/` 縮成 256px（遊戲裡用）。結果卡和分享預覽圖要大圖，用 `sasa_<表情>_512.webp`，要用 `python3 mini/tests/import_face.py <來源> <目的>` 搬進來，不要直接複製：原圖去背後在手臂和身體之間留了透明小洞和洋紅細線，放大就看得到，這支會補掉。挑表情前先放大看尾巴：congrats2、ok2、bye2 的尾巴在原圖就被切平了，不要用在結果卡上。
- 做新的小檢定，只要寫「怎麼玩」，玩完之後的整套都是共用的：
  - `mini/<作品>/grades.js`：作品設定 `QUIZ`（標題、網址、單位、分享用的句子、玩完推薦去哪）和等第表 `GRADES`（id 固定 s／a／b／c／d）。
  - 遊戲的 JS 呼叫一次 `setupQuiz`（`mini/quiz.js`）：結果卡、LINE／Threads 分享、朋友戰帖、個人最佳紀錄、輸贏那一行、別件作品入口、縣市大賽加分，全部接好。收衣服和穿雨衣都是這樣接的（各自的 JS 最後面）。
  - 手繪背景在 `mini/scene.js`：`Backdrop`（照基準線對齊、先照螢幕大小畫好一張再貼、圖還沒到先用純色底可以直接玩、`storm` 是變暗的版本）、`Aside`（說明卡開著時場景讓位，沙沙和衣服不會被卡片蓋住）、`Pace`（跑太慢自動降解析度）。原圖由 Gemini 畫，存在專案檔 `sasa-game/mini/versions/`；單張壓成 webp 不超過 150 KB，首次載入每款不超過 350 KB。首頁縮圖用 `node mini/tests/make_thumbs.cjs` 產。
  - 頁面連 `mini/quiz.css`（開場卡、回合卡、結果頁的共用樣式）；結果卡的版型在 `mini/card.js`（1080×1350，各作品只給文字和數字）。
  - 分享出去的網址是 `/mini/<作品>/r/<等第 id>/?s=<分數>`：那是每個等第一頁的靜態頁，預覽圖和標題寫的是「我拿到某某稱號，換你」，人點進來會被帶回作品首頁並看到朋友的成績。改了稱號或講評、或遊戲畫面改了，要重跑 `node mini/tests/make_share_pages.cjs [作品]`（要先裝 Noto Serif TC、Noto Sans TC，檔頭有說明；新作品要在裡面的 `SHOOT` 補上怎麼拍遊戲畫面），不然試玩測試第 4 段會擋。
- 試玩測試：在 coop 根目錄開 `python3 -m http.server 8765`，再跑 `node mini/tests/laundry_playtest.cjs 快手|慢手|亂點`、`node mini/tests/raincoat_playtest.cjs 快手|新手|亂點`。分七段（真的玩完、五個等第的結果頁、朋友戰帖、分享頁、舊版頁面相容、各種手機尺寸、雲端連不上），只跑幾段用 `ONLY=2,3`。雲端用 `mini/tests/fake_cloud.cjs` 的假伺服器，不碰真資料。七段的檢查寫在共用的 `mini/tests/quiz_suite.cjs`，新作品的測試檔只要交代怎麼把三回合玩完、給五組假成績（照 `raincoat_playtest.cjs` 寫）。第 5 段會拿以前上線過的 `index.html` 配現在的程式；那些舊頁面連的是 `laundry.css`、`raincoat.css`，所以這兩個只轉接到 `quiz.css` 的小檔要留著。
- 計數（`mini/plays/<代號>/<日>`，主控台「資料」看）：`<頁>v` 進站人數（`laundryv`、`raincoatv`、`tugv`、小檢定首頁 `hubv`）、`<作品>` 開始一局、`<作品>g<等第>` 玩完拿到哪個等第（加起來就是完成局數）、`<作品>again` 再玩一次、`<作品>in` 從朋友的分享連結進來、`<作品>share` 按了分享。代號只能小寫英數、最多 16 個字，所以作品代號最多 11 個字。
  - 進站人數由 `mini/visit.js` 記：每支裝置每天每頁一次，機器人、自動測試、還在背景沒被看到的分頁不算。跟「開始」放在一起看，就知道一則貼文帶了幾個人進來、其中幾個人真的玩（進站多、開始少＝開場畫面留不住人；進站也少＝貼文沒帶到人）。
  - 自己人不算：任何一頁網址加 `?staff=1` 開一次（例如 https://sasa-games.web.app/mini/?staff=1 ），這支裝置之後的進站和遊玩都不記，畫面下方會跳一行提示；`?staff=0` 取消。自己測試用的手機、電腦都先開一次，數字才是外面來的人。
  - 要留意：記進站要用匿名身分，所以每個新訪客一進站就會開一個匿名帳號（以前是按開始才開）。Firebase 匿名登入每個 IP 每小時最多 100 個新帳號，哪天流量爆衝、同一個電信出口的人很多時，先到主控台 Authentication 的設定把註冊額度調高，不然新來的人計數記不到、拔河也加入不了。
  - `visit.js` 是各頁用 `import()` 動態載入的，它壞了不會拖累遊戲；它只能用 `rally.js` 本來就有的 `logPlay`、`dayKey`（`rally.js` 沒帶版本號）。新的頁面要記進站，在那一頁加一行 `import('…/visit.js').then((m) => m.countVisit('<代號>')).catch(() => {})`。測試：`node mini/tests/visit_core_test.mjs`（判斷，PR 自動檢查會跑）、`node mini/tests/visit_test.cjs`（開瀏覽器的六段：一般訪客、不該算的、自己人、背景分頁、連不上雲端、手快的人只開一個匿名帳號）。
- 縣市大賽：`mini/rally.js`（mini/rally/<週>/<縣市> 每週積分、mini/plays/<作品>/<日> 遊玩次數，規則在 firebase/database.rules.json 的 mini 區塊）。
- `mini/tug/`：沙沙世紀大拔河（每週題目在 `topics.json`，規則與計分 `tug_core.js`，測試 `node mini/tests/tug_core_test.mjs`、`node mini/tests/tug_playtest.cjs`；網址加 `?mock` 用假資料）。玩法是「嘿咻節奏」：跟著節拍按才有力、狂點會「太急了」，每人每回合 120 點力氣。防作弊靠資料庫規則：每人 1.8 秒最多寫一次、每回合最多 900、只能寫伺服器時間算出的這一回合、選邊鎖定；資料週路徑是 `w2972` 這種（1970 年起第幾個台北週）。付費支持「沙沙加油團」設定在 `mini/support.js`（Gumroad 商品上架後把 LIVE 改 true），謝禮桌布在 `mini/gift/`。
- 拔河每週換題目的做法：在 `mini/tug/topics.json` 加新的一週（key 像 `2027w03`），再跑 `node mini/tests/make_tug_pages.cjs`（要先開本機伺服器）。它會替每一個寫了題目的週產生三個分享頁和預覽圖：`mini/tug/w/<週>/`（不分邊）、`.../a/`、`.../b/`（分享的人站哪邊），拔河頁的分享按鈕會自己用「這一週、自己那一邊」的網址，所以 LINE／Threads 上的預覽圖每週跟著題目換。沒寫題目的週（用 `default`）沒有分享頁，分享按鈕會退回拔河首頁，首頁的預覽圖 `mini/tug/og.png` 不寫任何一週的題目。改了 `topics.json` 沒重跑，`tug_core_test.mjs` 會擋。從分享頁點進來的人記在 `mini/plays/tugin/<日>`（按分享的次數是 `tugshare`）。
- 拔河的自動試玩分五段（主流程、六種螢幕版面、換回合、只有一個人、隊長站位），只跑其中幾段用 `ONLY=2,3 node mini/tests/tug_playtest.cjs`；`?mock=solo` 是「全台只有我一個人在拉」的樣子。第五段把每一週的兩位隊長、繩子在最左／中間／最右都擺一次，檢查隊長的尾巴和手沒有被螢幕邊切到（站位是照隊長圖片實際有畫東西的寬度算的，見 tug.js 的 `capExtent`，所以換新隊長的圖不用調數字）。
- `node mini/tests/tug_live_test.cjs`：拔河的「真實連線路徑」測試（不用 `?mock`）。測試裡有一個照資料庫規則擋寫入的假 Firebase，再把頁面時鐘撥快、撥慢、撥到下一週，確認都對得好時、寫進伺服器認定的回合、不會一直重新整理。改到對時、送出、規則相關的程式都要跑。
- `mini/share.js`：分享按鈕組（傳到 LINE、發到 Threads、存圖或分享圖片、複製連結），小檢定與拔河共用。圖檔和連結分開分享，是因為把圖丟給 LINE 時文字和網址常被丟掉。分享次數記在 `mini/plays/<作品>share/<日>`。
- `mini/compat.js`：舊手機相容（iOS 15 以下的畫布沒有 `roundRect`，沒補整個畫面會停住），用到畫布圓角的頁面都要 import。
- 上線注意：主機的快取設定在 `firebase.json`：網頁（含 `/mini/tug/` 這種目錄網址）、JS、CSS、JSON 都只讓瀏覽器留五分鐘，圖片、聲音、影片、PDF 留一天（2026-12-22 以前目錄網址的網頁會留一小時，回訪的人常常是舊網頁配新程式）。剛上線那五分鐘回訪的人還是可能「舊 HTML 配新 JS／CSS」，所以新程式要能配上一版的 HTML（新加的元素先檢查在不在），改 JS／CSS 要一起改 `?v=` 版本號，並避開宣傳貼文的時段上線。換掉同檔名的圖片（例如 `og.png`）最多要一天才會全部換新，急的話換檔名。共用模組（`mini/quiz.js` 這種）多了新的 export、而某一頁的新程式要用到時，那一頁 import 它的地方也要帶 `?v=`（HTML 裡的 modulepreload 要寫一樣的網址）：剛逛過別頁的人瀏覽器裡還留著舊模組五分鐘，沒帶版本號會整頁載入失敗。小檢定各作品（`mini/<作品>/`）的 `?v=` 不用手改：`quiz.js`、`quiz.css`、`scene.js`、`grades.js`、`<作品>.js` 和背景圖的版本號是內容雜湊，改完跑 `node mini/tests/stamp_versions.cjs` 會自動蓋好，忘了跑的話試玩測試一開始就會停下來提醒。PR 只要動到 `mini/`，GitHub 也會自動跑兩項不用瀏覽器的檢查（版本號、拔河規則，設定在 `.github/workflows/mini-check.yml`）；要開瀏覽器的試玩測試還是自己在本機跑。
- 新作品加進 `mini/index.html` 的卡片與 `LIVE` 清單（「無聊按這個」隨機抽）、`sitemap.xml`，卡片加 `<span class="rec" data-rec="<作品>">` 就會顯示玩家自己的最高紀錄。首頁的拔河卡片會自己讀 `tug/topics.json` 顯示本週題目。檢查用 `node mini/tests/index_test.cjs`（會順便確認每件上線的作品都在首頁和 sitemap 裡、都有 canonical，並印出拔河題目還排了幾週）。頁面本身的分享預覽圖用 `node mini/tests/make_og.cjs [hub raincoat]` 產（`hub` 是首頁的 `mini/og.png`，`raincoat` 是穿雨衣首頁的 `mini/raincoat/og.png`，左邊放真的遊戲畫面）。

## 開冷門（coldoor/，每日猜答案，獨立品牌，不放沙沙）
- https://sasa-games.web.app/coldoor/ 每天五扇門，每扇一題 30 秒，講出對的答案就開門；越少人想到的分數越高（5／25／50／80／100）。可以「再推一次」賭 15 秒，沒推開歸零。大家同一天同一組題目，台北半夜 12 點換。
- 題庫：`data/bank-1～7.txt` 題目（1～3 是前 14 天；4 起每五天一個檔，網頁只載入當天那一檔，見 `core.js` 的 `BANKS`、`banksFor`，加新天數照這樣開新檔）（格式寫在 `js/core.js` 開頭；1 最熱門、5 最冷門）、`data/sets.txt`＋`data/derived.txt` 從國家、鄉鎮市區等資料挑出來的題。`data/days.json` 是每天的題目，第 1 天是 2026-12-28，排完會自動把全部題目重新洗牌。冷熱是編輯估的，畫面上有寫明。
- **客製題目包接單開關**：`party/index.html` 與 `box/index.html` 最上面的 `<html data-orders="wait">`，改成 `open` 就恢復接單，同時把 party 頁搜尋資料的 `OutOfStock` 改成 `InStock`（party_playtest 會檢查）。排隊的留言在 `orders`，plan「開冷門尾牙題目包 排隊通知」。
- 題目盒依來源換首屏：`box/?for=代號`，代號 `wedding`、`weiya`、`spring`、`newyear`、`reunion`、`valentine`、`kids`、`latenight`、`retro`，標題在 `box/for.js`。`newyear` 的免費試玩是圍爐包。
- 專屬題目包：`packs/<代號>.json`（`title`、`note`、`doors` 五個題目代號；要自己出題就把題庫文字放在 `bank`），網址 `?pack=<代號>`。檔案是公開的，不要放客人的私事。銷售頁 `party/`（NT$299，五題裡三題寫客人公司；詢價進 `orders`，src `studio`、plan 開頭「開冷門尾牙題目包」），範例是 `?pack=weiya`。題目包也會被 core_test 檢查。
- 文章頁 `games/`「尾牙、春酒不冷場的 10 個小遊戲」給搜尋的人看，下面有一張可以印成 A4 的主持人小抄（列印樣式在 `games.css`）。計數 `coldoorgamesv`、`coldoorgamestry`（點免費試玩）、`coldoorgamesbox`（點去看題目盒）。題目盒的價格或包數改了，第 6 個遊戲那段要一起改。測試 `node coldoor/tests/games_playtest.cjs [截圖資料夾]`。
- 派對題目盒（NT$149，現成 8 包）：銷售頁 `box/`，Gumroad 商品 `coldoor-box`，買家拿到 `box/my/#鑰匙`（8 包連結、傳給朋友、印 QR code 桌卡）。題目包 `packs/<代號>.json` 和 `box/my/box.json` 都用 AES-GCM 上鎖，網址帶 `&k=鑰匙` 才打得開。題庫原稿、鑰匙在私人 repo sasa-studio 的 `coldoor-packs/`；改題目後跑 `node coldoor/tests/build_box.mjs 原稿資料夾 鑰匙檔.json` 重做（舊鑰匙沿用，賣出的連結不會失效），再跑 `node coldoor/tests/box_playtest.cjs 鑰匙檔.json`。**鑰匙和原稿不可放進這個公開 repo。**
- 改了 `coldoor/` 裡的 js、css、data，要把 `index.html` 的 `style.css?v=` 和 `app.js?v=` 加一（其他檔跟著 app.js 的號碼）。
- 計數：`coldoorv` 進站、`coldoor` 開始、`coldoorend` 玩完、`coldoorshare` 分享。題目盒入口三處，代號加 `v`＝露出一半滿 1 秒、加 `go`＝點了：`cdhome` 首頁、`cdday` 每日題結算、`cdpack` 免費題目包結算（買來的包不顯示）。「盒裡 40 題都跟這包不同」2027-01-01 對過尾牙包和圍爐包，換題時要重對。
- 測試：`node coldoor/tests/core_test.mjs`（題庫重複、排程、計分；PR 會自動跑）、`node coldoor/tests/playtest.cjs [截圖資料夾]`（要 playwright，六種玩家、八種螢幕、鍵盤打開、注音選字）、`node coldoor/tests/coverage.mjs 檔案`（拿別人列的答案測漏了什麼）。

## 電子賀卡（card/）與產品總站（store/）
- 產品總站：https://sasa-games.web.app/store/ （所有作品一頁看完，分類篩選；新產品上線記得加一格，圖放 `store/art/`）。
- 電子賀卡：https://sasa-games.web.app/card/ 製作頁，`card/view.html#d=…` 看卡頁。卡片內容整包在網址 # 後面（base64url JSON，見 `card/lib.js`），不經伺服器。
- 版型：拆一封信、對摺卡片（免費）；吹蠟燭、刮刮卡、星星連線、時光膠囊、限時動態、演唱會門票、特別快遞、一束花（互動版）。互動版解鎖：Gumroad 通行碼（NT$150／30 張，`card/lib.js` 的 `GUMROAD`，用 Gumroad licenses/verify API 驗證、產生連結時計次）或轉帳後寄的賀卡碼 `CARD-XXXX-YY`（檢查在 `checksum`；產碼用 `node card/tests/code.mjs`，tests/ 不上線）。通行碼不放進卡片連結與下載檔（連結會傳給別人），解鎖後連結改帶綁定內容的互動版標記 `p`（`stamp`）；2026-12-22 以前的舊連結把碼放在 `k`，照樣認。沒解鎖的互動版型顯示「預覽版」。特效 6 種、沙沙與朋友貼紙 9 款每種版型都能用。
- 下單：買賀卡碼與客製詢價都進 Firebase `orders`（plan 開頭「電子賀卡」或「客製電子賀卡」），不送卡片內容。
- 測試：`node card/tests/lib.test.mjs`、`node card/tests/secret.test.mjs`（加解密、錯密碼、竄改）；在 coop 根目錄 `python3 -m http.server 8765` 後 `node card/tests/view_playtest.cjs [截圖資料夾]`（每個版型手機＋電腦從頭玩到信紙、XSS、壞連結）。
- 祕密內容（密碼鎖，互動版功能）：`card/secret.js` 在瀏覽器用 PBKDF2-SHA256 60 萬次＋AES-256-GCM 加密，密文放 `sx`、提示放 `sh`；明文與密碼不進網址、不進 localStorage。隱私權說明 `card/privacy.html`，改資料流程要一起改。
- 下載版網頁檔：`card/pack.js` 在瀏覽器把 view.html＋view.css＋lib/art/secret/view.js（包成 IIFE）＋貼紙圖＋卡片內容＋照片（最多 9 張，縮到 1280px）組成單一 .html。照片只進下載檔。view.js 新增 import 時要維持 `import { … } from './x.js';` 單行寫法，打包才認得。測試 `node card/tests/download_playtest.cjs [照片…]`（斷網用 file:// 打開驗證）。
- 中英切換：共用 `js/i18n.js`；靜態字的英文對照在 `card/en.js`（三頁共用），程式產生的字用 lib.js 的 `T(中, 英)`、版型／場合／特效／貼紙的英文名用 `L(物件, "name")`（資料裡的 `nameEn`／`lineEn`／`titleEn`）。英文模式產生的連結會帶 `?lang=en`，下載檔也預設英文。新增中文介面字要一起加英文，測試 `node card/tests/en_playtest.cjs` 會抓殘留中文。
- 參數：`&p=1` 製作頁預覽（膠囊可先偷看）、`&demo=1` 範例卡（顯示「範例」）。

## 生日氣象台（bday/）
- https://sasa-games.web.app/bday/ 製作頁，`bday/view.html#d=…` 觀看頁（內容 base64url JSON 在 # 後面，不經伺服器；`bday/lib.js`）。沒帶內容＝範例（整套可看）；`?preview` 試看版只到第 2 幕；`?mute` 不自動開音樂。
- 溫馨篇 7 幕：開台、零點倒數、今日生日天氣、撥雲找星星、點亮星星、私房特報、吹蠟燭，最後產生 1080×1350 紀念卡 PNG。音樂是 WebAudio 現場合成的原創音樂盒旋律（沒有音檔）。
- 收款：Gumroad「生日氣象台通行碼」NT$99（sasastudio.gumroad.com/l/sasa-bday，可選數量），`GUMROAD.product_id` 在 `bday/lib.js`。一份可產生 3 次連結（licenses/verify 計次，數量 N 份＝3N 次；同一份內容重按不重複計），退款就擋；這台裝置確認成功過的碼遇到網路不通才放行。通行碼不放進連結，連結帶綁定內容的完整版標記 `p`（`stamp`）；2026-12-22 以前的舊連結把碼放在 `k`，照樣認。搞笑篇、敬長輩篇在 `SCRIPTS` 先標「製作中」。
- 測試：`node bday/tests/lib.test.mjs`；開 `python3 -m http.server 8765` 後 `node bday/tests/playtest.cjs [截圖資料夾]`（手機、小手機、電腦各跑範例整套、付費整套、試看版、無碼連結、製作頁產生連結、XSS）。

## 沙沙實況素材包（stream/）
- https://sasa-games.web.app/stream/ 介紹頁，`stream/media/` 是加「樣品」字的 960×540 預覽（正式檔不放 repo）。影片點了或捲到才下載；換預覽片要改 `index.html` 裡的 `?v=`。預覽由專案檔 `stream-pack/previews.py` 重做。常見問題改了，`<head>` 的搜尋資料要改成一樣的字。測試 `node stream/tests/playtest.cjs`。
- 收款：Gumroad「沙沙實況素材包 Vol.1」NT$150（sasastudio.gumroad.com/l/sasa-stream），付款後的內容是雲端硬碟「沙沙實況素材包 Vol.1（買家下載）」資料夾連結（12 檔＋使用說明）。
- 影片由程式畫（角色只整張位移、旋轉、以腳底伸縮，不變形臉；動作都用緩動／彈簧），產生腳本在專案檔 `stream-pack/stream.py`。

## 桌寵「沙沙陪你專注」（desk/）
網址 https://sasa-games.web.app/desk/ 。番茄鐘＋會動的沙沙：專注時打字、休息時喝茶、放著會打瞌睡，點頭、戳肚子、按住拎起來都有反應；每完成一段專注得一顆金沙，集到數量朋友會搬進來。電腦桌面版（透明視窗）的外殼在 `sasa-studio` 的 `products/desk-steam`，用同一份 `desk/`。
- 動畫：`actor.js`（彈簧、跳躍、換姿勢、眨眼動嘴的計算，跟畫面分開，可以直接用 node 測）＋ `sprites.js`／`sprite/`（官方表情圖對齊後的格子，由 `sasa-studio` 的 `tools/desk_sprites/make_sprites.py` 產生，不要手改）。換姿勢一律在壓到最扁那一刻換圖；移動、縮放都走彈簧，不用線性。
- 桌面版介面：頁面偵測到 `window.sasaApp` 就進桌面模式（`body.app`）。外殼要提供 `getWeather`、`onWeather`、`unlockAchievement`，另外可選 `setHit(是否擋滑鼠)`、`showMenu()`、`dragStart()`／`dragMove()`／`dragEnd()`。
- 測試：`node desk/actor.test.js`、`node desk/achieve.test.js`；在 coop 根目錄開 `python3 -m http.server 8765` 後跑 `node desk/tests/playtest.cjs`（假時鐘把整套互動走一遍，只跑幾段用 `ONLY=3,4`）；`node desk/tests/film.cjs enter|wave|pat|poke|angry|celebrate|focus|carry|sleep|friend [app|phone]` 會把一段動作逐格截圖排成一張總表，改動作後用眼睛看。
- 坑：場景下雨時會加上 `rain` 狀態字，場景裡的元素不要再取名 `.rain`（以前撞名，下雨天整個場景被藏起來）；小窗關掉時要把畫面更新改回主頁排（`reschedule`）；自動試玩只要有攔網路，Playwright 會讓小窗裡的圖載不出來，小窗那段改成在頁面裡頂掉 `fetch`。

## 搜尋與分享預覽（2026-12-21）
- 每個遊戲頁都有 `og:image`（同資料夾的 `og.jpg`，1200×630 遊戲畫面）、描述與 `canonical`（一律指向 https://sasa-games.web.app/ ），貼到 LINE、臉書、Threads 會出大圖預覽。從 `sasa-game` 同步 index.html 時不要把這些 meta 蓋掉；新遊戲頁照著加，並加進 `sitemap.xml`。
- `robots.txt`、`sitemap.xml` 在根目錄；`google9b610e8bd6c8e8c8.html` 是 Google Search Console 驗證檔，不能刪。

## 印得出來（print/）：AI 圖轉印刷檔
- 不掛沙沙的獨立品牌。檢查免費；印刷檔 NT$199 處理 10 張，用 Gumroad 通行碼（license key）開通，頁面直接向 Gumroad 查碼與扣次數。商品上架後把 `print/print.js` 的 `SHOP.live` 改 true、填 `SHOP.id`。
- `engine.js` 排版、抽主色、轉 CMYK、寫 PDF；`trace.js` 自製描圖（次像素邊界＋貝茲擬合）；`worker.js` 背景計算。全部在瀏覽器內做，圖不上傳。
- `rgb2cmyk33.bin`（33³×CMYK，總墨量已壓在 248%）與 `cmyk2rgb17.bin`（17⁴×RGB，螢幕模擬用）由 colord 的 FOGRA39L_coated.icc 經 LittleCMS 算出。
- 教學頁 `print/guide/`（退件五原因）、`print/logo/`（LOGO 轉向量）給搜尋引擎帶人進來，樣式在 `print/guide.css`。價格有改，兩頁的數字要一起改。
- **代做接單開關**：`print/index.html` 與 `print/logo/index.html` 最上面的 `<html data-orders="wait">`。`wait`＝「目前排隊中，留信箱」，改成 `open`＝照常詢價，兩頁一起改就好，文字與送出內容都會跟著換。排隊的留言在 `orders`，plan 開頭「印得出來：排隊通知，」。
- 測試：`node print/tests/playtest.cjs`（桌機＋手機整套流程，Gumroad 用假回應）；單張試做 `node print/tests/run.mjs 圖 輸出資料夾 '{"id":"card"}'`。改 JS／CSS 要一起改 `?v=`。

## 商品頁計數（js/shop_count.js）
- 跟小檢定同一套匿名計數（`mini/plays/<代號>/<日>`，主控台「資料」看），每支裝置每天每種只記一次，`?staff=1` 開過的裝置不算。
- `<頁>v` 進站、`<頁>buy` 按了通往 Gumroad 的連結。頁的代號：`print`、`printguide`、`printlogo`、`store`、`shop`、`studio`、`card`、`bday`、`stream`、`gift`、`coldoorpack`（開冷門尾牙題目包，另記 `coldoorpacktry` 點範例、`coldoorpackask` 按送出）、`coldoorbox`（開冷門派對題目盒，另記 `coldoorboxtry` 點範例）。
- 印得出來另外記 `printtry`（選了圖或按範例）、`printget`（按下載印刷檔）、`printask`（按詢問報價）；總站另外記 `storeprint`（從總站點去印得出來）。
- 生日氣象台另外記 `bdaytry`（看完整範例或試看前兩幕）、`bdayget`（按產生連結）。
- 看法：進站很少＝沒人看到，要加宣傳；進站多、試用少＝開頭沒說清楚；試用多、購買少＝價格或信任感的問題。
- 測試：`node js/tests/shop_count_test.cjs`。

## 遊戲計數（js/play_count.js）
- 跟上面同一套匿名計數，每支裝置每天每種只記一次，`?staff=1` 開過的裝置不算。2026-12-30 起才有數字。
- `<遊戲>v` 打開遊戲頁、`<遊戲>` 真的開始玩（單人、開房間、被朋友邀請都算）。代號：`sand`（一起搬金沙）、`baba`、`bakery`、`fight`、`match3`、`moba`、`rts`、`survive`、`typhoon`、`desk`。
- `lumen`＝寄光沖印社的網頁試玩 `lumenstub/37/`（另一個品牌，不放進沙沙的目錄頁）。整個資料夾由 sasa-studio 的 `products/lumenstub/host_demo.py` 產生，不要在這裡手改。
- `lumenlv`＝寄光沖印社的英文教學 `lumenstub/learn/`（打開任何一篇都算）。由 sasa-studio 的 `products/lumenstub/learn/pages.py` 產生，不要在這裡手改。
- `magic`、`skywrite`、小檢定、開冷門用自己的計數：打開也是每台每天一次，但「開始玩」是按幾次算幾次，不能跟上面的人數直接比。
- 只看畫面狀態（`watch` 的第二個參數），不碰遊戲程式。新遊戲在頁尾加一行就好；改了遊玩畫面的 id 或 class 要一起改那一行。
- 測試：`node js/tests/play_count_test.cjs [代號]`。
