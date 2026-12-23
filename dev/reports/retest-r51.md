# 重驗 r51（650e06dd0）

## A 段：卡住（AI 請求送不出去）

測試清單第 1 項（夥伴長期記憶）和第 2 項（商店新上架）都**未測**：遊戲在 650e06dd0 上所有 AI 工作都在發出請求前就失敗，一局都玩不起來。總指揮已查明是遊戲本身的回歸（UI 給服務商包了兩層，第二層展開時把 source 弄掉了），交給修理。

| 項目 | 結果 |
|---|---|
| 1. 夥伴長期記憶 | 未測（卡住） |
| 2. 商店新上架 | 未測（卡住） |

### 現象

- 新局（企業出身、白鷺）建角後，按開場小窗「接下來」：任務正文寫「正文沒寫成：Cannot read properties of undefined (reading 'provider')」。
- 按「重試」「重寫」：沒有請求；重新整理後再按「重寫」，那一樓一直停在「寫作中（寫正文）……」。
- 自由行動（「看一眼走廊上的人」「看看四周」）同樣失敗，console 有 pageerror「reading 'provider'」；有一次在「停止」之後按「重寫」出現 pageerror「reading 'structured'」（之後重現不出來，沒有 stack）。
- 請求紀錄只有一筆：設定→AI 來源的「測試連線」，回 200。遊戲本身一個請求都沒有送出。

### stack（unhandledrejection，自由行動觸發）

```
TypeError: Cannot read properties of undefined (reading 'provider')
    at modelOf (http://localhost:5440/@fs/…/wt-24/engine/src/shell/ai/tasks.ts:114:36)
    at runTask (…/wt-24/engine/src/shell/ai/tasks.ts:196:15)
    at ChainRun.exec (…/wt-24/engine/src/shell/ai/chain.ts:534:29)
    at ChainRun.pump (…/wt-24/engine/src/shell/ai/chain.ts:244:33)
    at async ChainRun.run (…/wt-24/engine/src/shell/ai/chain.ts:287:7)
    at async Game.startChain (…/wt-24/engine/src/shell/game.ts:749:37)
    at async run (http://localhost:5440/src/stores/engine.ts:872:17)
    at async Proxy.act (http://localhost:5440/src/stores/engine.ts:882:15)
    at async freeAction (http://localhost:5440/src/screens/MainScreen.vue:481:17)
```

### 試過的設定（全部一樣失敗）

1. 重新整理頁面後按「繼續」接回。
2. 設定→AI 來源→主要五個任務：判定、寫正文指到「主力」，算回報、算關係、今天的貨指到「便宜的小模型」（原本是「預設」）。
3. 替 localStorage 裡的兩個來源補上 id 後重新整理。
4. 「一次建好 Sonnet 5.5 與 Haiku 5.5」：按了沒有看得到的變化。
5. 「新增來源」在介面上建一個新來源「測試主力」（金鑰在瀏覽器裡從舊來源複製，沒有離開瀏覽器），把判定、寫正文改指到它。
6. 匯入長局 L4 的 D3-end 存檔（舊局）：一樣壞，所以不是新局才有。
7. 把 cpp-ai-v1 改成只有 `{"ai":1}` 後重新整理。

### 存檔

- 新局第 1 天 08:00（開場剛開始，正文失敗）：`/tmp/claude-0/s/689122939558/scratchpad/R5/saves/broken-d1.json`。
- 瀏覽器裡現在的局是匯入的 L4 `D3-end.json`（第 4 天 00:08，蜂巢天井市場），不是這段要用的局。
- 截圖只有 `/tmp/claude-0/s/689122939558/scratchpad/shots/R5/001-開局.png`。

## 錯誤

1. **所有 AI 工作送不出請求**（650e06dd0 的回歸）：重現步驟見上一節；stack 見上一節。存檔 R5/saves/broken-d1.json。

## 困惑

（這段沒有玩到，沒有。）

## 花費

- 請求 1 個（設定裡的「測試連線」，Sonnet），依 R5/cost.json 約 US$0.0001。

## 原因（測試 session 查程式後補記）

這是 5ab139e43 改出來的回歸：服務商物件被包了兩層，第二層把 `source` 和 `supports` 弄丟了。

1. `ui/src/ai/providers/index.ts` 的 `limited()`：如果服務商有 listModels，就回傳 `Object.create(p, { listModels })`。新物件自己只有 listModels 一個屬性，`source`、`request`、`supports` 都要往原型上找。
2. `ui/src/i18n/outputScript.ts` 的 `wrap()`：用 `{ ...p, request }` 包第二層。展開只會複製物件自己的屬性，所以 `source` 和 `supports` 沒被帶過來。
3. 結果 `modelOf()` 去讀 `p.source.provider` 時，`p.source` 是 undefined，就丟出上面的錯誤。另一次的「reading 'structured'」應該也是同一個原因（`supports` 也沒了）。

已交給總指揮修。修好後重開 A 段，並先清掉 R5/profile。
