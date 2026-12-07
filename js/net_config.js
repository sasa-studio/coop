// 連線中繼（TURN，Metered 免費方案）：兩邊直接連不上時（行動網路、公司網路）改從這裡轉送。
// 老闆 2026-12-07 同意這組前端帳密放在公開網站；額度用完只會停用到下個月，不會收費。
const username = '9fc911ff5dd21d9ccaba1633', credential = '1yL397aBtxHm6YPT';
export const NET_CONFIG = {
  iceServers: [
    { urls: 'turn:global.relay.metered.ca:80', username, credential },
    { urls: 'turn:global.relay.metered.ca:80?transport=tcp', username, credential },
    { urls: 'turn:global.relay.metered.ca:443', username, credential },
    { urls: 'turns:global.relay.metered.ca:443?transport=tcp', username, credential },
  ],
};
