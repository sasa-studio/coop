# 沙沙與呼嚕：一起搬金沙（網頁試玩版）

「沙沙跟朋友」的雙人合作遊戲網頁版。網址：https://sasa-studio.github.io/coop/

- 同一台電腦：1P 沙沙（WASD）、2P 呼嚕（方向鍵），也可以插兩支手把。
- 連線玩：按「連線玩」→ 一人開房間、另一人輸入 4 碼房號（PeerJS 點對點，只傳按鍵）。
- 手機：直拿或橫拿都可以，畫面上有觸控按鈕。

這個 repo 只放發布用的檔案；正本在私人 repo `sasa-game` 的 `coop-web/`，改版時從那邊同步過來。
`vendor/peerjs.min.js` 是 PeerJS 1.5.4（MIT 授權，見 `vendor/peerjs.LICENSE`）。

## 沙沙麵包坊（bakery/）
3D 多人合作料理，網址 https://sasa-studio.github.io/coop/bakery/ 。本機 1–4 人或 4 碼房號連線（PeerJS，主機算規則、客人送按鍵收快照；TURN 共用 `js/net_config.js`）。正本在 `sasa-game` 的 `bakery-web/`，改版從那邊複製過來。

## 三款小遊戲（match3/、slg/、action/）
跟麵包坊同一套連線（`js/sasa_net.js`，內嵌在各遊戲的 index.html 裡）：PeerJS 點對點＋共用 `js/net_config.js` 的 TURN 中繼。
同一個房號的人連成一組，第一個進來的當主機（中繼＋驗證寫入權限），主機離開會自動重選。預設進「公開大廳」，點遊戲裡的「已連線」小牌子可開 4 碼私人房、複製邀請網址（`?room=XXXX`）。
排行榜／好友／聊天等資料由在線的人互相同步並存在各自瀏覽器，沒有中央伺服器；在 Claude 試玩頁打開時仍走 Claude 的 db／room／user。

- 沙沙的微光菇森：消消樂 https://sasa-studio.github.io/coop/match3/
- 星燼紀元：前哨 https://sasa-studio.github.io/coop/slg/
- 氣象站守護隊 https://sasa-studio.github.io/coop/action/

正本在 Claude 專案檔 `games/`；共用連線層改 `games/shared/sasa_net.js` 後跑 `games/shared/sync.py` 內嵌，再複製過來。
