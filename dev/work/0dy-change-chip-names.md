# 0dy 紀錄的變更晶片顯示名字、手機切回紀錄分頁停在最新（cpp-ui）

來源：測試 session U1（分支 claude/0s-real-ai，dev/待修清單.md）。不變式：2928。

## 現象

1. 紀錄的變更晶片：事件臨時生成的人顯示成 id，例如「親密度（tmp_1_a） +1」（正文寫對名字「妮可·羅賓森」）。
2. 手機從「地圖」分頁切到「紀錄」分頁，捲動位置停在列表中間。

## 原因

1. 晶片的字是引擎的 `k.changes.describe(state, changes)`：量表變更的對象名字由 `meterKeyLabel` 查，先查內容的 `npc`，再查 `state.actors`，都查不到就寫 id。事件臨時生成的人（`director/run.ts` 的 `tempActor`，id 是 `tmp_<n>_<角色>`、`ext.event_temp`）不在內容裡，只在 `state.actors`；人離場（角色被 `actor.remove` 拿掉，例如借來的人）之後 `state.actors` 查不到，之前寫進紀錄的那一則重新描述就露 id。引擎沒有現成的「已離場的人的名字」查法（沒有封存名單；`LogArchiveEntry` 也沒有變更與名字）。
2. 手機（720px 以下）整頁是捲動容器，別的分頁用 `display: none` 收起來，`scrollY` 沿用在地圖分頁捲到的位置；切回紀錄時內容高度不同，位置落在列表中間。`LogView` 只在掛載與換方向時把最新那一頭帶進畫面，切分頁不會。

## 改法

1. `ui/src/lib/engineView.ts` 新增 `actorNamesFromReports(reports)`：從報告裡的 `actor.add` 變更取 id → 名字（報告舊到新，新的蓋舊的；名字取自當時引擎寫進報告的資料，不猜、不處理匯入內容）。`ui/src/stores/engine.ts` 的 `describeChanges` 先過 `withLeftNames(state)`：把「報告裡加進來過、但 `state.actors` 已經沒有」的人補成只有 id 與名字的替身，再交給引擎描述；在場的人照引擎，沒有缺的就原樣傳（不多做事）。晶片、事件視窗結果卡、成人場景戰報卡、輿論戰結算都走 `describeChanges`，一起修好。引擎的檔沒動。
2. `ui/src/lib/logWindow.ts` 新增 `revealShift(order, view, edgeTop)`（要帶到最新那一頭要動多少，原本寫在 `LogView.revealLatest` 裡的算式抽出來）；`LogView` 用它並 `defineExpose({ revealLatest })`；`MainScreen` 的 `mobileTab` 切到 `log` 時 `nextTick` 與下一個 frame 各呼叫一次。照 UI.md 3.2「打開日誌與換方向時把最新那頭帶進畫面（已經看得到就不動）」，最新那頭在預設的「新的在最上面」是列表最上、「新的在最下面」是最下。不改 `NewGameScreen.vue`。

## 限制（交給總指揮決定要不要另開引擎單）

- 名字只取自還留在 `state.reports` 的 `actor.add`。紀錄超過「完整保留最近幾則」被封存後，封存列不畫變更晶片，所以不受影響；但讀檔後若某人的 `actor.add` 報告已被整理掉、而人又不在場，那一則晶片仍會露 id（只有同一則報告的 `actor.add` 比晶片所在的報告更舊、又被整理掉的情況）。
- 根治要引擎在 `meterKeyLabel` 找不到時有後備：例如報告的 `actor.remove` 變更帶上名字（`forLog`），或存檔留一份「已離場的人的名字」。目前引擎沒有，建議等實機再遇到才開單。

## 測試

`ui/tests/fix/0dy-change-chip-names.test.ts`（6 條）：
- 在場的臨時人：親密度晶片寫名字、不含 tmp id。
- 人離場後（`actor.remove`）那一則的晶片與 `log` 列表仍是名字。
- `actorNamesFromReports`：新蓋舊、沒名字或非字串略過。
- `revealShift`：newTop／newBottom 的邊界（看得到就 0）。
- 接線：`LogView` 公開 `revealLatest`、`MainScreen` 切到 log 分頁時呼叫。
同時跑過 `tests/log`、`tests/wire/M7-ui-wire-3.test.ts`（95 條過）與 `npx vue-tsc --noEmit`（0 錯）。

## 重驗點

- 蜂巢開局 → 出門 → 四號塔 F1 回家 → 鄰居事件選「收下道謝」：晶片「親密度（妮可·羅賓森） +1」，之後那個人離場、讀檔再看仍是名字。
- 手機寬度（390）：在地圖分頁往下捲一段，切到「紀錄」，畫面停在最新一則（預設在列表最上）；紀錄方向改「新的在最下面」時停在最下；往回翻讀舊紀錄時切到別的分頁再切回，會被帶到最新（只在切分頁時，平常串流時的跟隨規則不變）。
- 桌機：切換無影響。
