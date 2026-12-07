# 沙沙與呼嚕：一起搬金沙（網頁試玩版）

「沙沙跟朋友」的雙人合作遊戲網頁版。網址：https://sasa-studio.github.io/coop/

- 同一台電腦：1P 沙沙（WASD）、2P 呼嚕（方向鍵），也可以插兩支手把。
- 連線玩：按「連線玩」→ 一人開房間、另一人輸入 4 碼房號（PeerJS 點對點，只傳按鍵）。
- 手機：直拿或橫拿都可以，畫面上有觸控按鈕。

這個 repo 只放發布用的檔案；正本在私人 repo `sasa-game` 的 `coop-web/`，改版時從那邊同步過來。
`vendor/peerjs.min.js` 是 PeerJS 1.5.4（MIT 授權，見 `vendor/peerjs.LICENSE`）。

## 沙沙麵包坊（bakery/）
3D 多人合作料理，網址 https://sasa-studio.github.io/coop/bakery/ 。本機 1–4 人或 4 碼房號連線（PeerJS，主機算規則、客人送按鍵收快照；TURN 共用 `js/net_config.js`）。正本在 `sasa-game` 的 `bakery-web/`，改版從那邊複製過來。
