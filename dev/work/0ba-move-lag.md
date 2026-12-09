# 0ba：走一步卡頓（正式世界剛開局，每步長任務 340～1,466 毫秒）

- 交給：cpp-feature（2026-12-09，總指揮派工；使用者：「我現在每次移動時都會卡頓，剛開遊戲就這樣了」）。
- 來源：總指揮用 Playwright 量過（正式世界、出身蜂巢、AI 關、dev 伺服器）：主畫面每按一次方向鍵，主執行緒的長任務 340～1,466 毫秒（10 步：394、342、1466、622、783、1014、665、1003、1215、732）。CPU 取樣（4 步）自身時間最多的：`npcRules` 592ms、`merge` 412ms、`flagText` 365ms、`clone` 71ms、`sinkRules` 67ms、`npcOf` 58ms、`fromContent` 58ms、`cyberRules` 28ms。
- 規則：不 commit、不 stash；只改下面列的路徑與對應的測試；**不改規則的結果**；不改 `ui/`（0az 獨佔 `ui/src/stores/engine.ts`）、`engine/src/shell/ai`、`engine/src/core/grid`、`engine/src/shell/game.ts`、`engine/src/features/world`、`actions`、`work`；不變式寫「(待編號)」；不改 `dev/待修清單.md` 的表格（完成的寫進「已修」段）。

## 目標

剛開局的正式世界、走一步，主執行緒的長任務 < 100 毫秒（中位數）。寫成可以重跑的基準（不進主套件），記錄改前改後。

## 允許改的路徑

- `engine/src/features/npcs/`（model.ts、interact.ts、nearby.ts）
- `engine/src/features/quest/convert.ts`
- `engine/src/features/sink/`、`engine/src/features/cyberware/`（只有在量到它們還在走路的熱路徑上時才動；這一輪量過沒有，沒動）
- 測試：`engine/tests/features/0ba-move-lag.test.ts`（結果不變的回歸測試）、`engine/tests/bench/`（基準，不進主套件）、`engine/vitest.bench.config.ts`

## 規格出處

沒有行為規格要改：這張單只做快取與瘦身，結果必須和以前一樣。涉及的規格只用來確認「結果沒變」：NPC_SYSTEM 5.2（今天在哪、whereIs）、5.3（附近的人）、6（互動）；DATA 14.5（任務 requires 轉換）、ADR 0022 F10（條件說明補名字）、dev/adr/0078（cityIds）。

## 根因（量出來的，不是猜的）

用 `engine/tests/bench/move-lag.bench.test.ts` 重現（不開嚴格模式，和畫面一樣）：每步中位數 400～430 毫秒、第一步 1.8～2.5 秒。分段：

| 查詢（每步畫面 refresh 後會問） | 改前中位數 | 為什麼慢 |
| --- | --- | --- |
| 街區的任務標記 `questMarkers` | 331 ms | 每個任務線的開頭條件都經 `convertRequires` → `flagCondOf` → `flagText`；`flagText` 對**每一個旗標**把全部任務線的整棵資料樹掃一遍找「誰的結果寫了這個旗標」 |
| 格子視圖 `gridView`（含 `gridPeople`） | 43 ms | `gridPeople` 對城裡每個人 `whereIs` → `npcOf`；每個 `npcOf` 先 `npcRules(k)`（把整張預設規則表 JSON 複製一遍、再逐層合併內容那一筆）、再整個人複製；`cityIds` 對每個固定 NPC 的 `derivedInCity` 也是整個 `npcOf` |
| 附近的人 `nearbyPeople` | 49 ms（第一次 1.9 秒） | 每個相鄰的人呼叫 `interactions`：八種互動各算一次 DC 與成功率（每一項都走一遍檢定的被動來源），而且每一項的 `interactBlock` 都再叫一次 `nearBlock` → `gridPeople`（對全城的人再排一遍） |
| 走路本身 `gridMove` | 8 ms | 不是瓶頸 |

CPU 取樣的 `npcRules`／`merge`／`clone`／`npcOf`／`fromContent` 就是上面第二、三列；`flagText` 是第一列。`sinkRules`、`cyberRules` 是 `successChance` 底下的被動來源（第三列）呼叫的：`nearbyPeople` 不再算成功率之後它們不在走路的路徑上了。

## 改法

1. `npcs/model.ts` `npcRules`：合好的規則表照「內容那一筆（npc_rule/default）的物件身分」快取（`WeakMap`），沒有那一筆時共用一份預設；回傳的物件**凍結**（深層唯讀；以前每次回傳一份新的，沒有呼叫的人會改它，凍結是為了不讓日後有人改到共用的那一份）。內容換了（讀檔、換包重建遊戲）就是另一個物件，舊的由 WeakMap 自己放掉。
2. `npcs/model.ts` `whereIs`：只讀出沒表（新的 `hauntsOf`：生成的讀存檔，固定的讀內容那一筆、整理過並照內容那一筆快取，存檔的變動 `over.haunts` 蓋掉），不再把整個人 `npcOf` 複製出來；回傳挑中的那一筆的複本（和以前一樣不是狀態或內容裡的那一個）。
3. `npcs/model.ts` `derivedInCity`（`cityIds` 的後半段、`inCity`）：只讀 `source`、`home`、`flags` 三個欄位（固定 NPC 的 home 與 flags 照內容那一筆快取），不整個人複製。
4. `quest/convert.ts` `flagText`：每一條任務線的「旗標 → 第一個寫它的任務點標題」只掃一次（照內容那一筆快取）；查的時候照任務線的順序取第一個有的。結果和以前的整棵樹掃描一樣（先任務線的順序、再任務點的順序；巢狀的選項、結果也算；只寫在結局獎勵的不補）。
5. `npcs/interact.ts`：新 `interactionGate(k, state, npc, near?)`——「有沒有一項做得到、沒有的話第一項的原因」，順序與條件和 `interactions` 一樣但不算 DC 與成功率；`interactBlock` 多一個可選的 `near`（呼叫的人已經問過 `nearBlock` 就傳進來）。`npcs/nearby.ts` 的 `nearbyPeople` 改用它（那一步已經知道這個人相鄰而且看得到，直接傳 `near = null`）。`interactions` 本身沒動（畫面點開某人的互動選單時才要 DC 與成功率）。

## 驗收

- 回歸（結果不變）：`engine/tests/features/0ba-move-lag.test.ts`——npcRules 的快取與凍結、flagText 的順序與巢狀、whereIs／cityIds 與「整個人複製出來再算」的舊算法逐人逐段一樣（含存檔變動蓋掉內容）、interactionGate 與 interactions 一致、nearbyPeople 展開與折疊照舊。
- 基準（不進主套件）：`cd engine && npx vitest run --config vitest.bench.config.ts tests/bench/move-lag`；`BENCH_OUT=<檔案>` 寫出 JSON；`BENCH_STEPS`（預設 30）、`BENCH_LIMIT_MS`（預設 100）。唯一的斷言：每步（走路＋nearbyPeople＋街區任務標記＋gridView＋worldView）中位數 < 100 毫秒。CPU 取樣：加 `--pool=forks --execArgv=--cpu-prof --execArgv=--cpu-prof-dir=<目錄>`。
- 相關測試：npcs、quest、sink、cyberware 的 features 測試、`tests/data`、`tests/core/layers`；`npx tsc --noEmit`（src 沒有新錯）；`python3 tools/docs/check.py` 0 問題。

## 交回的數字（引擎端，同一台機器、同一個種子、剛開局蜂巢、AI 關、不開嚴格模式、連走 30 步）

| | 改前 | 改後 |
| --- | --- | --- |
| 每步合計中位數 | 395～429 ms | 22～53 ms（機器忙的時候慢的那一端） |
| 每步合計最大 | 1,827～2,482 ms（第一步） | 55～134 ms（機器忙時偶爾第一步 400 ms 以上，冷啟動） |
| 第一步 | 1,827～2,482 ms | 52～108 ms |
| `questMarkers`（街區）中位數 | 331 ms | 7～15 ms |
| `gridView` 中位數 | 43 ms | 3～11 ms |
| `nearbyPeople` 中位數 | 49 ms（第一次 1,917） | 3～9 ms（第一次 7） |
| `gridMove` 中位數 | 8 ms | 5～14 ms |

這是引擎端的時間，不含畫面（Vue 的重算、`snapshot()` 對整份狀態 `structuredClone`、`refreshSteps` 複製步驟）。

## 需要 ui 或其他單配合的（這張單不動）

見交回報告。
