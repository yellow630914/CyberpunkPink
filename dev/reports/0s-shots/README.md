# 0s 真介面截圖（自動產生的清單）

自動產生（tests/real-ai/ui.test.ts；2026-12-09T13:25:06.306Z）。看圖的結論寫在 dev/reports/0s-ui-2026-12-09.md。

## 截圖

- `1400-01-main.png`（1400）建角後的主畫面（AI 開）
- `1400-02-free-waiting.png`（1400）自由行動送出後 1 秒（判定中）
- `1400-03-free-streaming.png`（1400）自由行動送出後約 4 秒（可能在寫正文）
- `1400-04-free-done.png`（1400）自由行動寫完
- `1400-05-more-dialog.png`（1400）續寫／重寫展開（最新那一則）
- `1400-06a-rewriting.png`（1400）按重寫 1.5 秒（寫作中）
- `1400-06-rewritten.png`（1400）重寫完
- `1400-07-slept.png`（1400）睡一覺之後：主控台錯誤 4 則：pageerror: Cannot read properties of null (reading 'emitsOptions') / pageerror: Cannot read properties of null (reading 'emitsOptions')
- `1400-08-moved.png`（1400）往天井市場之後（可能有事件視窗）：主控台錯誤 1 則：pageerror: Cannot read properties of null (reading 'emitsOptions')
- `1400-10-fault-529.png`（1400）所有 AI 請求都 529 時的畫面：主控台錯誤 5 則：console: Failed to load resource: the server responded with a status of 529 (Unknown) / pageerror: Cannot read properties of null (reading 'emitsOptions')
- `1400-11-fault-529-rules.png`（1400）按「用規則代替」之後：主控台錯誤 41 則：pageerror: Cannot read properties of null (reading 'emitsOptions') / pageerror: Cannot read properties of null (reading 'emitsOptions')
- `1400-10-fault-abort.png`（1400）所有 AI 請求都 abort 時的畫面：主控台錯誤 5 則：console: Failed to load resource: net::ERR_CONNECTION_RESET / pageerror: Cannot read properties of null (reading 'emitsOptions')
- `1400-11-fault-abort-rules.png`（1400）按「用規則代替」之後：主控台錯誤 36 則：pageerror: Cannot read properties of null (reading 'emitsOptions') / pageerror: Cannot read properties of null (reading 'emitsOptions')
- `1400-10-fault-refusal.png`（1400）所有 AI 請求都 refusal 時的畫面：主控台錯誤 3 則：pageerror: Cannot read properties of null (reading 'emitsOptions') / pageerror: Cannot read properties of null (reading 'emitsOptions')
- `1400-11-fault-refusal-rules.png`（1400）按「用規則代替」之後：主控台錯誤 24 則：pageerror: Cannot read properties of null (reading 'emitsOptions') / pageerror: Cannot read properties of null (reading 'emitsOptions')
- `1400-12-usage.png`（1400）AI 工坊的用量：主控台錯誤 2 則：console: TypeError: Cannot read properties of null (reading 'type')
    at unmountComponent (http://localhost:5331/@fs/tmp/cyberpunkpink-vite/deps/chunk-R2ZSXTHA.js?v=b309f595:9356:18)
    at unmount (http://l / pageerror: Cannot read properties of null (reading 'type')
- `390-01-main.png`（390）建角後的主畫面（AI 開）
- `390-02-free-waiting.png`（390）自由行動送出後 1 秒（判定中）
- `390-03-free-streaming.png`（390）自由行動送出後約 4 秒（可能在寫正文）
- `390-04-free-done.png`（390）自由行動寫完
- `390-05-more-dialog.png`（390）續寫／重寫展開（最新那一則）
- `390-06a-rewriting.png`（390）按重寫 1.5 秒（寫作中）
- `390-06-rewritten.png`（390）重寫完
- `390-07-slept.png`（390）睡一覺之後：主控台錯誤 5 則：pageerror: Cannot read properties of null (reading 'emitsOptions') / pageerror: Cannot read properties of null (reading 'emitsOptions')
- `390-08-moved.png`（390）往天井市場之後（可能有事件視窗）：主控台錯誤 3 則：pageerror: Cannot read properties of null (reading 'emitsOptions') / pageerror: Cannot read properties of null (reading 'emitsOptions')
- `390-09-event-0.png`（390）事件選了一項之後：主控台錯誤 4 則：pageerror: Cannot read properties of null (reading 'emitsOptions') / pageerror: Cannot read properties of null (reading 'emitsOptions')
- `1400-13-ai-off.png`（1400）AI 關時的自由行動

## 過程

- ［1400］建角完：http://localhost:5331/#/
- 請求 POST https://api.anthropic.com/v1/messages；x-api-key 沒有；authorization 有；browser-access true
- 請求 POST https://api.anthropic.com/v1/messages；x-api-key 沒有；authorization 有；browser-access true
- 請求 POST https://api.anthropic.com/v1/messages；x-api-key 沒有；authorization 有；browser-access true
- ［1400］自由行動等了 19650 毫秒
- ［1400］重寫等了 10054 毫秒
- ［1400］睡覺等了 15580 毫秒
- ［1400］往天井市場等了 3019 毫秒
- 回應 529：{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}
- 回應 529：{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}
- ［1400］故障 529：看得到的按鈕有 重試、重試、用規則、重試、重試、重試、用規則、重試、用規則、重試、用規則、續寫／重寫、重寫、續寫／重寫
- ［1400］故障 529：按了用規則代替，等了 22095 毫秒
- ［1400］故障 abort：看得到的按鈕有 重試、重試、用規則、重試、重試、重試、用規則、重試、用規則、重試、用規則、續寫／重寫、重寫、續寫／重寫
- ［1400］故障 abort：按了用規則代替，等了 16567 毫秒
- ［1400］故障 refusal：看得到的按鈕有 重試、重試、用規則、重試、重試、重試、用規則、重試、用規則、重試、用規則、續寫／重寫、重寫、續寫／重寫
- ［1400］故障 refusal：按了用規則代替，等了 18085 毫秒
- ［390］建角完：http://localhost:5331/#/
- ［390］自由行動等了 16831 毫秒
- ［390］重寫等了 8793 毫秒
- ［390］睡覺等了 11046 毫秒
- ［390］往天井市場等了 11047 毫秒
- ［390］開著的視窗按鈕：?、試用/定力（意志）對 DC 10・成功率 60%・露擲、只讓他量，不喝/交涉（魅力）對 DC 13・成功率 60%・露擲、搶一瓶回去給澄或縫縫分析/隱匿（反應）對 DC 13・成功率 60%・露擲、試用，然後和另一位試用者一起留下來觀察/誘惑（魅力）對 DC 10・成功率 65%・露擲、做別的
- ［390］視窗選了一項，等了 18591 毫秒
- ［AI 關］對 Anthropic 的請求 16 次（累計）

## 對 api.anthropic.com 的請求

共 24 次；1400:200/3043ms、1400:200/4783ms、1400:200/13470ms、1400:200/9493ms、1400:200/13157ms、1400:529/4ms、1400:529/3ms、1400:200/4652ms、1400:200/14841ms、1400:failed/4ms、1400:failed/2ms、1400:200/4116ms、1400:200/9945ms、1400:200/270ms、1400:200/2668ms、1400:200/12868ms、390:200/5672ms、390:200/3154ms、390:200/4450ms、390:200/4922ms、390:200/7895ms、390:200/8785ms、390:200/11556ms、390:200/16302ms
