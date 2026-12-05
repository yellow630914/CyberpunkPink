# M7-engine-followups（cpp-architect）

這個檔有兩輪：上面是第二輪（2026-12-05，總指揮派），下面留著第一輪（2026-12-04，已完成）。第二輪的不變式 1820～1849（用到 1840），設計取捨在 dev/adr/0030。
給介面的細單：dev/work/M7-engine-followups-ui.md；給功能的細單：dev/work/M7-engine-followups-feature.md（驗收測試在 engine/tests/pending/M7-engine-followups-feature.test.ts）。

## 第二輪（2026-12-05）：M7 各批回報裡要引擎補的查詢

都是「補查詢與入口、不改既有規則與數值」。規則：不動 `ui/`；不動另一位代理那時在做的 `features/director/pending.ts`、`features/channel`、`features/idol`、`features/opinion`（要動的寫進功能細單）。

| # | 項目 | 從哪一批來 | 做法 | 驗收 |
|---|---|---|---|---|
| 1 | 指南的集合查詢 | M7-ui-gaps（B12b：指南收集與待處理清單的查詢擋住 legacy 瘦身）；UI 3.6 | 核心：狀態選填欄位 `guides`（`{ got, seen }`，不升存檔版本）、變更 `guide`、`core/state/guides.ts` 的 `guideLog`；外殼：`Game.guides()`、`Game.markGuide(id, 'got'｜'seen')`（一份 system 報告 `guide.mark`，不算回合、不進回退；鏈在跑時先留著、鏈結束再寫）；回退（撤退、戰敗重來）保留指南紀錄。指南的內容（標題、頁）還在介面的資料，引擎只記 id | `tests/shell/M7-engine-followups-r2.test.ts`「不變式 1820」「不變式 1821」 |
| 2 | 待處理清單的公開查詢 | M7-ui-gaps（同上）；UI 3.3 | 核心掛鉤 `pending.list`（功能回答自己那一塊）、`pendingList(k, state)`（壞的丟掉、擋路的在前、到期早的在前）、`Game.pendingList()`。各功能的回答寫進功能細單 | 同檔「不變式 1822」；功能的回答（1823）：`tests/pending/M7-engine-followups-feature.test.ts` |
| 3 | 搭車：途中改目的地、車上能做的事 | M7-ui-gaps（B12：搭車改目的地的操作與「搭車時可做的事」查詢）；DISTRICTS 1.2.1、UI 3.14 | transit：`destBlock`／`setDest`（報告 `transit.dest`，變更 `transit.trip` 換 dest，不花時間）、`rideUses(k, state)`（內建：等車或坐一站、下車、換目的地，加上車上能做的主動行動 `RIDE_ACTION_KINDS`；別的功能回答 transit 宣告的掛鉤 `transit.ride_uses` 加自己的，如開直播、看帶子、整理背包、看窗外）。別的功能的回答寫進功能細單 | `tests/features/M7-engine-followups-r2.test.ts`「不變式 1824」「不變式 1825」；功能的回答（1840）：`tests/pending/M7-engine-followups-feature.test.ts` |
| 4 | 設施種類的查詢 | M7-ui-gaps（B12：設施種類欄位或查詢，中間人的店）；DATA 12 | world：`worldView` 的 `facility` 與 `facilities[]` 多給 `functions`（facility_type 的功能清單，`facilityFunctions`）與 `npc`；fixer：`fixersHere(k, state)`（這裡的設施的 npc 是哪幾位中間人；有寫 block 的要同一個街區；肯不肯見你照 `fixerGate`） | 同檔「不變式 1826」 |
| 5 | mech 匯出 `servicesHere` | M7-ui-gaps（B12） | `features/mech/index.ts` 匯出 `servicesHere` | 同檔「不變式 1827」 |
| 6 | characterCard 的屬性來源 | M7-ui-gaps（B12：characterCard 的屬性加成來源 src） | 核心：`k.stats.attrBreakdown(state, actor, attr)` → `{ base, parts, raw, value, capped }`（parts 是各來源的加減與名稱；value 夾在 1～24，同 effectiveAttr） | `tests/core/M7-engine-followups-r2.test.ts`「不變式 1828」 |
| 7 | 夥伴好感的數字 | M7-plan §9.16（帶夥伴顧店的「親密度 +1」由引擎給）；M7-ui-gaps | home 的 `ShopPartnerView`、work 的 `PartnerView` 多給 `gain`（這一次會加多少好感：今天第一次是 `PARTNER_AFFINITY_GAIN`＝1，否則 0；沒有 affinity 效果是 0）；也多給 `affinity`（現在的親密度） | `tests/features/M7-engine-followups-r2.test.ts`「不變式 1829」 |
| 8 | 借來的牌組 `removeBlock`；`unlockBlock` | M7-ui-net | deck：`removeBlock` 對借來的甲板回「借來的槽不能自己換……」（和 installBlock 同一句）；explore：`unlockBlock(k, state, at, how)` 回第一個原因或 null，`unlock` 改用它 | 同檔「不變式 1830」「不變式 1831」 |
| 9 | 監視器清單 | M7-ui-net | explore：`cameras(k, state)`：這一張地圖上的監視器（id、名字、位置、所在區、看過沒、已迴圈、已控制、`block`＝loopBlock 的原因） | 同檔「不變式 1832」 |
| 10 | 共用的睡覺 helper | M7-plan §9.12 AS（選 b：共用）；M7-world-gaps | 核心：`sleepGate(k, state, spot?)`（問掛鉤 `rest.sleep_gate`，第一個原因）、`sleepChanges(k, state, { spot, minutes })`（週次數計數 `sleeps:<週>` 加一＋跑 `rest.done`）；rest 回答 sleep_gate（`sleep_gap_hours`），在 `rest.done`（sleep）記上次睡的時間、喘口氣次數歸零；sites 的營地睡改用兩者（營地自己的 `camp_gap_hours` 照舊） | `tests/core/M7-engine-followups-r2.test.ts`「不變式 1833」；`tests/features/M7-engine-followups-r2.test.ts`「不變式 1834」 |
| 11 | gen.ts 出口與樓梯 | M7-plan §9.12（出口檢查找不到樓梯，B11 在 regen 繞過） | `genProblems`：出口的種類若不是標記（`CELL_TRAITS[kind].mark` 不是字串，如樓梯 `stair_down`；`exitIsMarker`），只比種類、不比名字；`genSpecProblems`：非標記的出口種類不可再出現在 places；sites 的 regen 改用 `stair_down` 當出口、拿掉 X 換成 `>` 的繞路（40 個種子的版面一樣） | `tests/core/M7-engine-followups-r2.test.ts`「不變式 1835」 |
| 12 | `Game.images.scenesOf` | M7-plan §9.11（M7-ui-image-b） | `GameImages.scenesOf(reportId)`：這一局那一份報告的插圖，照第幾張排、每張有 key、current、版本數 | `tests/shell/M7-engine-followups-r2.test.ts`「不變式 1836」 |
| 13 | npc_news 的數字放行收窄 | M7-plan（npc_news `numbers: true` 暫定，等核心窄版放行） | 核心：`FormDef.numbers` 可以是路徑樣式的清單（`*` 剛好一段、結尾 `**` 那一段之下全部、`{ref}` 換成那一格的 ref；`numbersAllow`），只有比對得上的路徑可以變；filler 照它過濾 `numericDiff`；npcs 的 npc_news 改成 `['actors.{ref}.ext.npc_news.**']` | `tests/core/M7-engine-followups-r2.test.ts`「不變式 1837」；`tests/features/M7-engine-followups-r2.test.ts`「不變式 1838」 |
| 14 | `stVolatileEntries` | M7-engine-followups-3 | 已有（`studio/st/macros.ts`，介面 `ui/src/lib/stView.ts` 已用） | — |
| 15 | 試跑的「和原本那次的差別」 | 既有的失敗（b122e22 起；narrate 配方加了 continuity） | 鏈的每一步記下那時的狀態（`StepInput.state`；鏈開始時那一份，沒變就共用）；`GamePrompts.recent` 帶 `state`；`preview`、`runAs` 收 `opts.state`；studio 的 `stepStateOf`，`runTrial` 對最近的輸入自動用那一份（`buildPreview` 由介面帶，見介面細單）。不改測試的斷言 | `tests/studio/M7-studio-trial.test.ts`；`tests/shell/M7-engine-followups-r2.test.ts`「不變式 1839」 |

- 不變式：1820～1840（1823、1840 的測試在 `tests/pending/`，細單做完時搬到 `tests/features/`），1841～1849 保留。
- 測試檔名的 `-r2` 是「第二輪」：第一輪的 `tests/shell/M7-engine-followups.test.ts` 原樣留著。
- 驗收時只跑相關的測試、`npx tsc --noEmit -p .`、`python3 tools/docs/check.py`、`tests/smoke/invariants-doc.test.ts`。
- 文件同步：UI 3.3、3.6、3.14 與「還沒做」那一段；SITES 營地睡；DATA 的表單 `numbers`；PROMPTS 的試跑。

## 第一輪（2026-12-04，已完成）

M7 各張回報裡要引擎補的小介面，一次收。都是「補介面、不改規則」。

1. **prompt_review 正式登記**（第 24 張）：`shell/game.ts` 的 `useKernel` 加 `registerPromptReviewTask(tasks)`（`./ai/promptReview`）；`engine/data/prompts/index.ts` 把 `tasks/prompt_review.json` 加進 `PROMPT_DEFAULTS.tasks`（兩件一起，M7-prompt-data 測試規定資料裡的任務都要已登記）；`shell/ai/fakeProvider.ts` 的 `goodReply` 加 `prompt_review` 的回應；開 `GamePrompts.run(task, input, opts)`（請求 `meta.chain` 是 `review`，不是 `trial`），`studio/prompts/review.ts` 改用它，`ensurePromptReviewTask` 留著但變空操作或拿掉。
2. **`lifeRowReach(view, row)`**（第 19 張）：從 `features/npcs/life.ts` 的 `whoMatches` 推出「這一列會擲到哪些 NPC」，經 studio（或功能的公開匯出，照分層規則）給世界編輯器用。
3. **計數器沒宣告卻有人讀寫**（第 19 張）：`studio/world` 的 usage 或 check 給出這一條提醒（現在是介面自己做差集）。
4. **`blankField`**（世界編輯器）：`studio/schema` 匯出單格的空白值（`blankEntry` 已有整筆版），介面 `ui/src/components/editor/blank.ts` 之後改用。
5. **效果與條件的種類清單**：`studio/schema` 匯出效果種類、條件種類的清單與各自的欄位（給之後的子編輯器）。
6. **`previewWorld(packs)`**：不建 Game 就能試載入一組世界包、回載入報告（現在介面要建 Game）。
7. **`newGame` 收 packs**（第 18 張）：開新局時直接帶世界包，建角檢查過了才換 kernel；檢查不過時進行中的局完全不動。
8. **變數的大小寫**（第 23 張）：`VAR_RE` 會把小寫的 `{{user}}`、`{{char}}` 當變數換成空字串，和 PROMPTS 2.9「酒館巨集原樣留著」不合。照規格：字典外的酒館巨集名（`user`、`char`、`random`、`setvar`、`getvar` 等，清單照第 27 張的樣本）原樣留著、不換成空字串；`unknownVars` 也不標它們。其他字典外的變數照舊換成空字串並提醒。

- 規則：不改既有規則與數值；第 1、7 兩項要動 `shell/game.ts`，其他代理這時不會碰它（介面那張只動 `ui/`）。
- 驗收：每一項各有測試；`tests/core`、`tests/shell`、`tests/studio`、`tests/data`；`npx tsc --noEmit`；ui 的 `npx vue-tsc --noEmit`（只要 1、7 改了介面會用到的型別）。不跑全套。不變式 1469 起，最多 1478。
- 文件：DATA、PROMPTS、UI 有寫到的地方照實作補，建書後 grep 確認。
