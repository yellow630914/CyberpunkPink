# 0s 真介面截圖（自動產生的清單）

自動產生（tests/real-ai/ui.test.ts；2026-12-10T07:57:49.514Z）。看圖的結論寫在 dev/reports/0s-ui-2026-12-09.md。

## 截圖

- `1400-00-opening-log.png`（1400）開局的紀錄畫面（0dl：開場白合併）
- `1400-01-main.png`（1400）建角後的主畫面（AI 開）
- `1400-02-free-waiting.png`（1400）自由行動送出後 1 秒（判定中）
- `1400-03-free-streaming.png`（1400）自由行動送出後約 4 秒（可能在寫正文）
- `1400-04-free-done.png`（1400）自由行動寫完
- `1400-05-more-dialog.png`（1400）續寫／重寫展開（最新那一則）
- `1400-06a-rewriting.png`（1400）按重寫 1.5 秒（寫作中）
- `1400-06-rewritten.png`（1400）重寫完
- `1400-10-fault-529.png`（1400）所有 AI 請求都 529 時的畫面：主控台錯誤 2 則：console: Failed to load resource: the server responded with a status of 529 (Unknown) / console: Failed to load resource: the server responded with a status of 529 (Unknown)
- `1400-11-fault-529-rules.png`（1400）按「用規則代替」之後
- `1400-10-fault-abort.png`（1400）所有 AI 請求都 abort 時的畫面：主控台錯誤 2 則：console: Failed to load resource: net::ERR_CONNECTION_RESET / console: Failed to load resource: net::ERR_CONNECTION_RESET
- `1400-11-fault-abort-rules.png`（1400）按「用規則代替」之後
- `1400-10-fault-refusal.png`（1400）所有 AI 請求都 refusal 時的畫面
- `1400-11-fault-refusal-rules.png`（1400）按「用規則代替」之後
- `1400-12-usage.png`（1400）AI 工坊的用量

## 過程

- 請求 POST https://api.anthropic.com/v1/messages；x-api-key 有（106 字，等於注入的）；authorization 沒有；browser-access true
- ［1400］建角完：http://localhost:5331/#/
- ［1400］等開場白：13049 ms
- ［1400］紀錄畫面文字（前 600 字）：CYBERPUNK PINK 第 1 天 週二 08:00 蜂巢 四號塔 帳戶 0 現金晶片 8,500 欠你的人情 0 帳單 6 天 ? 敵對值 0 家園：四號塔的單位 走路 擺設 11 × 8 ? 主室 臥室 浴廁 浴廁 蜂巢折疊壁床 你 小隊 露 5 委託 ? 手上沒有進行中的委託。 接案 踩點 召集 副本 城市 M 角色 C 背包 B 技能樹 K 更多 ▾ 回退 第 1 天 08:00 · 蜂巢四號塔的單位併進上一條 露，24 歲，巨型公寓裡長大的孩子，現在是大人了。故事從蜂巢四號塔的單位開始。 插圖 續寫／重寫 第 1 天 08:00 · 蜂巢 · 四號塔 · 主角的單位併進上一條 露的故事從蜂巢開始。 小麥是你出身帶來的夥伴，進了你的名冊。 小麥帶著自己的通用手槍框 初版。 雷是你出身帶來的夥伴，進了你的名冊。 雷帶著自己的M1 制式手槍。 你進了四號塔的單位。 得到 桃子屋制服上衣 ×1 得到 巷口工裝褲 ×1 得到 鋼頭工作靴 ×1 得到 板子 ×1 得到 拋棄號 ×1 得到 桃子屋的便當 ×2 得到 預設化身 ×1 現金 +8,500 你搬進四號塔的單位那天，天花板上的水管先咳了兩聲，才流出一點帶鐵鏽味的水。單位不大，一扇窗正對面的廣告牆，牆上一個女人衝著你笑，笑到第三次換圖才停。 小麥先進了門。她把背包往地上一甩，灰色的通用手槍框從帆布的縫裡露出來，初版的刻痕還
- 請求 POST https://api.anthropic.com/v1/messages；x-api-key 有（106 字，等於注入的）；authorization 沒有；browser-access true
- 請求 POST https://api.anthropic.com/v1/messages；x-api-key 有（106 字，等於注入的）；authorization 沒有；browser-access true
- ［1400］自由行動等了 16090 毫秒
- ［1400］重寫等了 11535 毫秒
- ［1400］手機上看不到「睡一覺」（在別的分頁）
- ［1400］看不到「往天井市場」
- 回應 529：{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}
- 回應 529：{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}
- ［1400］故障 529：看得到的按鈕有 重試、用規則、重試、照規則判、續寫／重寫、重寫、續寫／重寫、續寫／重寫
- ［1400］故障 529：按了用規則代替，等了 19077 毫秒
- ［1400］故障 abort：看得到的按鈕有 重試、用規則、重試、照規則判、續寫／重寫、續寫／重寫、重寫、續寫／重寫、續寫／重寫
- ［1400］故障 abort：按了用規則代替，等了 13319 毫秒
- ［1400］故障 refusal：看得到的按鈕有 重試、用規則、重試、照規則判、續寫／重寫、續寫／重寫、續寫／重寫、重寫、續寫／重寫、續寫／重寫
- ［1400］故障 refusal：按了用規則代替，等了 14046 毫秒

## 對 api.anthropic.com 的請求

共 16 次；1400:200/12705ms、1400:200/4641ms、1400:200/2072ms、1400:200/11128ms、1400:200/10787ms、1400:529/3ms、1400:529/6ms、1400:200/3687ms、1400:200/12930ms、1400:failed/3ms、1400:failed/1ms、1400:200/2895ms、1400:200/7902ms、1400:200/21ms、1400:200/2984ms、1400:200/8568ms
