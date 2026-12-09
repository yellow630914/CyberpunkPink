# 0ac：手機地圖分頁的日誌條、沒有甲板時標穿著中的 SKIN、出身卡寫開局家具

- 交給：cpp-ui（小）。不變式 2791～2793（dev/invariants.md「0ac」）。沒有動 engine/。

## 改了什麼

1. 手機地圖分頁底下固定一條最新日誌：`MainScreen.vue` 在分頁列上方多一個 `.logstrip` 按鈕（只在 <= 720px 且 `mobileTab === 'map'` 時畫；桌機與平板 `display: none`），點了切到日誌分頁；取字在新的 `lib/logStrip.ts`（`latestLogLine`）。
2. 內海分頁的 SKIN：`lib/deckView.ts` 多 `withWornSkin`，`NetTab.vue` 把引擎 `wornSkin` 給的 id 併進 `view.skins`。引擎已匯出 `wornSkin`，不用回報。
3. 建角出身卡：`lib/originCard.ts` 多 `startFurniture`（第三個參數給 id，名稱從內容查）；`NewGameScreen.vue` 多一列「家裡一開始就有」。
4. `stores/engine.ts` 只加兩項：`creation.startFurniture(originId)`（引擎 `startFurnitureOf`）、`deck.wornSkin()`（引擎 `wornSkin`）。

## 測試

`ui/tests/fix/0ac.test.ts`（8 條）：取字函式、主畫面只在地圖分頁畫、`withWornSkin`、七個出身（有沒有甲板的都有）併進去後恰好那一套標穿著、出身卡名稱查內容、正式包每個出身都有家具名。
