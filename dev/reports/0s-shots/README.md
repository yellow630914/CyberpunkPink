# 0s 真介面截圖（自動產生的清單）

自動產生（tests/real-ai/ui.test.ts；2026-12-09T14:47:55.631Z）。看圖的結論寫在 dev/reports/0s-ui-2026-12-09.md。

## 截圖

- `1400-01-main.png`（1400）建角後的主畫面（AI 開）
- `1400-02-free-waiting.png`（1400）自由行動送出後 1 秒（判定中）
- `1400-03-free-streaming.png`（1400）自由行動送出後約 4 秒（可能在寫正文）
- `1400-04-free-done.png`（1400）自由行動寫完
- `1400-05-more-dialog.png`（1400）續寫／重寫展開（最新那一則）
- `1400-06a-rewriting.png`（1400）按重寫 1.5 秒（寫作中）
- `1400-06-rewritten.png`（1400）重寫完
- `1400-07-slept.png`（1400）睡一覺之後：主控台錯誤 1 則：console: Failed to load resource: net::ERR_CONNECTION_RESET
- `1400-10-fault-529.png`（1400）所有 AI 請求都 529 時的畫面：主控台錯誤 2 則：console: Failed to load resource: the server responded with a status of 529 (Unknown) / console: Failed to load resource: the server responded with a status of 529 (Unknown)
- `1400-11-fault-529-rules.png`（1400）按「用規則代替」之後
- `1400-10-fault-abort.png`（1400）所有 AI 請求都 abort 時的畫面：主控台錯誤 2 則：console: Failed to load resource: net::ERR_CONNECTION_RESET / console: Failed to load resource: net::ERR_CONNECTION_RESET
- `1400-11-fault-abort-rules.png`（1400）按「用規則代替」之後
- `1400-10-fault-refusal.png`（1400）所有 AI 請求都 refusal 時的畫面
- `1400-11-fault-refusal-rules.png`（1400）按「用規則代替」之後
- `1400-12-usage.png`（1400）AI 工坊的用量
- `390-01-main.png`（390）建角後的主畫面（AI 開）
- `390-02-free-waiting.png`（390）自由行動送出後 1 秒（判定中）
- `390-03-free-streaming.png`（390）自由行動送出後約 4 秒（可能在寫正文）
- `390-04-free-done.png`（390）自由行動寫完
- `390-05-more-dialog.png`（390）續寫／重寫展開（最新那一則）
- `390-06a-rewriting.png`（390）按重寫 1.5 秒（寫作中）
- `390-06-rewritten.png`（390）重寫完
- `390-07-slept.png`（390）睡一覺之後
- `1400-13-ai-off.png`（1400）AI 關時的自由行動

## 過程

- ［1400］建角完：http://localhost:5331/#/
- 請求 POST https://api.anthropic.com/v1/messages；x-api-key 有（106 字，等於注入的）；authorization 沒有；browser-access true
- 請求 POST https://api.anthropic.com/v1/messages；x-api-key 有（106 字，等於注入的）；authorization 沒有；browser-access true
- 請求 POST https://api.anthropic.com/v1/messages；x-api-key 有（106 字，等於注入的）；authorization 沒有；browser-access true
- ［1400］自由行動等了 20090 毫秒
- ［1400］重寫等了 9041 毫秒
- ［1400］睡覺等了 22591 毫秒
- ［1400］點不到「往天井市場」：locator.click: Timeout 5000ms exceeded.
- ［1400］看不到「往天井市場」
- 回應 529：{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}
- 回應 529：{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}
- ［1400］故障 529：看得到的按鈕有 重試、用規則、重試、照規則判、續寫／重寫、續寫／重寫、重寫、續寫／重寫
- ［1400］故障 529：按了用規則代替，等了 19076 毫秒
- ［1400］故障 abort：看得到的按鈕有 重試、用規則、重試、照規則判、續寫／重寫、續寫／重寫、續寫／重寫、重寫、續寫／重寫
- ［1400］故障 abort：按了用規則代替，等了 17320 毫秒
- ［1400］故障 refusal：看得到的按鈕有 重試、用規則、重試、照規則判、續寫／重寫、續寫／重寫、續寫／重寫、續寫／重寫、重寫、續寫／重寫
- ［1400］故障 refusal：按了用規則代替，等了 24362 毫秒
- ［390］建角完：http://localhost:5331/#/
- ［390］自由行動等了 22838 毫秒
- ［390］重寫等了 12069 毫秒
- ［390］睡覺等了 12555 毫秒
- ［390］點不到「往天井市場」：locator.click: Timeout 5000ms exceeded.
- ［390］看不到「往天井市場」
- ［AI 關］對 Anthropic 的請求 17 次（累計）

## 對 api.anthropic.com 的請求

共 22 次；1400:200/6012ms、1400:200/4209ms、1400:200/11385ms、1400:200/8254ms、1400:failed/11000ms、1400:200/10123ms、1400:529/5ms、1400:529/2ms、1400:200/2782ms、1400:200/13786ms、1400:failed/6ms、1400:failed/2ms、1400:200/3423ms、1400:200/11590ms、1400:200/186ms、1400:200/4970ms、1400:200/16898ms、390:200/4895ms、390:200/4688ms、390:200/14779ms、390:200/11346ms、390:200/11016ms
