# M6-legend

- 交給：cpp-feature（sonnet）
- 目標：傳奇終幕的選版：`kind: commission` 的任務點寫 `variants` 時，進入口那一刻照計數器挑版本、記 `picked`、開那一版的委託；入口只預告一句；撤退回入口重選；載入時保證選得出來；結局立世界旗標。
- 規格出處：DATA 14.9 節（全部）、14.7 節（世界旗標的命名）；STORY_QUESTS 第 2 節；SERIES 第 6 節（撤退回到入口前的快照）；dev/adr/0021 第四節「傳奇的選版」、W37。
- 可以改的路徑：`engine/src/features/quest/`（`legend.ts`、`check.ts` 補 `variants` 的檢查、`run.ts` 接上）、`engine/tests/features/M6-legend.test.ts`（新）、dev/invariants.md（1005～1009）。
- 可以用的介面：M6-quest-run 的 `commission` 任務點與 `activity.end kind commission`；M6-quest 的 `convertRequires`、`storyCounter`、`counter` 內容；`story_rule.legend_hint`；commission 的撤退（回到入口前的快照；存檔回退本來就會）。
- 不可以做的事：不改核心、不改 commission；不寫終幕與前兩個任務的正文（內容）；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **選版**：任務點 `kind: 'commission'` 有 `variants` 時，「進入」那一步（M6-quest-run 原本 `launch` 委託的地方）由上而下取第一個 `when` 成立的版本，沒有就取預設版（不寫 `when` 的那一個）；`picked[<線>][<點>] = 版本 id` 與 `launch` 委託（那一版的 `commission`）寫在**同一份報告**（W37）；委託做完照那一版的 `ending` 結算（結局的 `reward.set_flags` 立 `end_<計數器>_<版本>`）。
2. **入口的預告**：任務點的視窗只顯示 `story_rule.legend_hint`（一句，例「這一趟會照你走到哪裡而不同。」），**不給計數器的數字、不列版本**；`questLog` 也不給。
3. **撤退與重來**：撤退回到入口前的快照時 `picked` 跟著回去，重新進入重新讀計數器；副本內戰敗後重來那個階段不重選（`picked` 還在）。
4. **載入檢查**（DATA 14.12 的 `variants` 列）：讀的計數器範圍內每一個整數恰好落在一個版本（沒有預設版時不可漏、不可重疊；有預設版時只擋重疊）；預設版只能一個、只能放最後；`commission`、`ending` 查得到；世界包改了計數器的範圍之後重新檢查（`ready`）。傳奇線（`end_` 前綴）不准寫 `exclusive`、`missable`、`deadline`。
5. 傳奇線的開頭照 DATA 14.9（`auto`、`rep` 最高階）由 M6-quest-start 處理；這一張只確認四條內建計數器的對照（`wall` ≤ 4／≥ 5 等）寫成測試資料跑得通。

## 驗收條件（`engine/tests/features/M6-legend.test.ts`）

- `wall` 是 4 → 封、5 → 開；邊界的每一個整數各一次；沒有成立又沒有預設版時載入就擋。
- `picked` 和委託的 `launch` 在同一份報告；撤退之後 `picked` 不在、推了計數器再進入選到另一版；副本內戰敗重來不重選。
- 視窗與日誌沒有數字、沒有版本名。
- 漏、重疊、預設版不在最後、兩個預設版、傳奇線寫了 `deadline` 各自被擋。
- 結局立 `story:end_wall_open`（或 `_seal`）。
- `npx tsc --noEmit` 0 錯；M6-quest 系列的測試全過。

## 依賴

M6-quest-run。

## 完成時回報

改了哪些檔、測試結果、DATA 14.9 要跟著改的句子。

## 做完了（cpp-feature，2026-12-03）

**改的檔**：`engine/src/features/quest/legend.ts`（新：`variantsOf`、`pickVariant`、`pickedOf`、`legendHint`、`NO_VARIANT`、`variantCoverageProblems`、掛點 `rewind.keep` 的 `installLegend`）、`nodes.ts`（`CompiledNode.variants`；拿掉 `NOT_YET`，`playBlock` 不再看 `variants`、也不再收 `raw`）、`run.ts`（`launchDraft` 選版與寫 `picked`、`settleNode` 用 `picked` 那一版的 `ending`、`onEnd` 沒做成時清 `picked`、`actionReason` 選不出版本灰掉、`windowView` 多 `hint`）、`check.ts`（`variantsProblems` 補齊檢查）、`index.ts`（接上 `installLegend`、匯出）；`engine/tests/features/M6-legend.test.ts`（新，28 條）；dev/invariants.md 1005～1009。連帶改兩處既有測試的期望（都是原本寫「留給 M6-legend」的）：`M6-quest-run.test.ts`（`NOT_YET` 拿掉，variants 的點現在列得出來、`block` 是 null）、`M6-quest.test.ts`（variants 的格式測試：預設版放最後、版本都要有 `ending`、`cm_nobody` 改成查得到的）。

**測試**：M6-legend 28/28；M6-quest 73/73、M6-quest-run、M6-quest-start 全過（四個檔共 236 條，含分層檢查 `layers`、`M1-picks`）；`npx tsc --noEmit` 0 錯。沒有跑全套。拿掉 `installLegend` 之後撤退、失敗三條會紅（有實際驗到掛點）。

**設計**
- `picked` 在撤退時怎麼回去：委託的入口快照是委託開始那一刻存的（晚於 `quest.act` 的 launch 報告），裡面本來就有 `picked` 與 `wait` 視窗，光靠存檔回退不會讓它「不在」。所以 `rewind.keep` 在回去之後的狀態拿掉那一點的 `picked`；只認帶 `reason` 的回退（撤退 `retreat`、失敗 `fail`，真的委託都有填），回到階段開始與重來戰鬥沒有 `reason`，`picked` 留著（副本內戰敗重來不重選）。視窗不動，讓失敗的 `activity.end` 結算還找得到它（有 `fail` 就結算、沒寫就關視窗並清 `picked`）。
- 結局：`variants[].ending` 在 `settleNode` 變成 `complete`（節點自己的 `success` 先結算，`complete` 以版本為準）；版本 id 對不上（世界包改過）就照現在的計數器重選。
- 涵蓋檢查是枚舉：讀到的計數器在宣告的範圍內逐一帶進 `when` 算（`counter`、`all`、`any`、`not`），多個計數器就每種組合；任何 `when` 讀了旗標之類算不出來的條件整段略過（不亂擋），組合超過 20 萬也略過。

**回報**
- 規格問題：沒有發現矛盾。DATA 14.9 沒寫的我自己定了：①`ending` 必填（規格表是必要欄位，原 M6-quest 的格式檢查允許省略）；②`commission` 只查「查得到」，不要求 `series` 等於線的 id（`commissionProblems` 對一般 `commission` 要求 series 對得上，傳奇終幕的委託 series 要怎麼命名規格沒寫）；③`variants` 不限傳奇線，任何 `kind: commission` 的點都能寫。
- 沒有需要核心的新介面。沒有碰 `features/later`、director。

**設計書要跟著改（DATA）**
- 14.4 `commission` 列最後一句「寫了 `variants` 的點目前灰掉……等 M6-legend」整句刪掉，改寫「寫了 `variants` 的點照 14.9 節選版；現在選不出版本（`when` 讀了計數器以外的東西）時灰掉，原因『這一趟現在還不能開始。』」。
- 14.9「撤退與戰敗後重來」補一句機制：撤退與委託失敗（`rewind` 帶 `reason`）回到入口快照時 `picked` 由 `rewind.keep` 拿掉；副本內回到階段開始、重來戰鬥不動 `picked`。
- 14.9「載入時要保證選得出來」補：`ending` 必填且要查得到；預設版位置與數量 `load` 就擋、涵蓋與 `commission` 查得到 `ready` 才查；`when` 讀旗標等算不出來的略過涵蓋檢查；多個計數器逐一組合檢查。
- 14.9「入口的預告」補：視窗的 `hint` 欄位（`windowView.hint`，其餘任務點沒有）。
- 14.12 的 `variants` 列補：`ending` 必填；預設版位置、數量為 `load` 階段的錯誤。
- 14.10（`picked`）補：`active[<線>].picked` 是點 id → 版本 id，進入時寫、撤退或失敗時清、完成後保留。

**留給後續**：傳奇四條線的內容（終幕與前兩個任務的正文、`end_` 線的結局與委託副本）仍待內容；真的 commission 功能的撤退與失敗路徑沒有在這張測（用同形的玩具活動 + 帶 `reason` 的 `rewindTo`），收尾冒煙時可以走一次。
