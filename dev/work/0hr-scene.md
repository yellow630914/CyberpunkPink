# 0hr：成人場景的結算與流程（原 0f3、0fr C13／C15、0h3 N4）

- 狀態：做完（2026-12-12），待總指揮驗收；不 commit、不 stash。`engine/packs/base/pack.json` 沒有變動（`scene_rule` 規則表不進包，重建後無差異）。
- 來源：`dev/待修清單.md` 0hr；`dev/reports/review-old-queue.md` 的 0f3、0fr、0h3 小節與 N4 列。
- 最高準則：全程沒有新增任何審核。沒有掃詞、沒有處理玩家匯入或寫的東西。
- 規格出處：LEWD_SYSTEM 3.3、3.4（本單新增「時間」一列與三條說明）、ENEMIES 6.1（帶走那一段不花時間）；`docs/log/DECISIONS.md` 沒有找到「場景花時間」那一條（見最後的「要總指揮處理」）。

## 做了什麼

### 0f3 沉溺兩句
1. 「身上的義體讓你浮不上來，這一筆沒有算」改寫（`engine/src/features/character/effects.ts` 的 `sink` bound）：
   - 完全沒算：「沉溺往回拉的這一筆沒有算：你的沉溺下限是 5（來自：朱雀橋 3、抑制劑 2），已經沒有再往下拉的空間。」
   - 只拉一部分：「沉溺往回拉的這一筆只拉到 8：下限是 8（來自：義體 8）。」
   - 來源取 `k.stats.statParts(…, 'sink_floor')` 每一筆加項自己的名字（義體、藥、調校都列，同名合併，最多三件，多的寫「等 N 件」）；查不到來源就不寫括號。
2. 「這一場的沉溺：…，0」：實際變動是 0 就不寫（`scene/end.ts` 一對一與單人兩處，原本還有 `sink.total !== 0` 的條件）；有變動時寫「這一場的沉溺：-2（真心）。」，類別用短名 `SINK_KIND_SHORT`（真心、交易、被迫、其他；`scene/close.ts`；長的 `SINK_KIND_NAME` 刪掉，沒有別處用）。被下限擋掉的原因由上面那句 clamps 提醒交代。

### 場景花時間
- 規則表 `engine/data/rules/scene_rules.json` 與 `scene/model.ts` 的 `DEFAULT_SCENE_RULES` 多 `time: { round_minutes: 5, min_minutes: 15 }`；schema `engine/data/schemas/scene_rule.json` 補欄位與範例；`engine/data/index.ts` 的出處說明補一句。
- `scene/end.ts` 的 `sceneMinutes`：`max(最少, 回合數 × 每回合分鐘)`，回合數是結束時的 `s.round`（略過沒有回合，等於最少）；結束的報告（一對一、多人、單人、略過、被打斷都走這兩個函式）多一筆 `{ op: 'time', minutes }`，結算多一行「這一場過了 N 分鐘。」。
- 委託進行中（`k.activity.active` 裡有 `commission`）回 0、不加：副本的時間照階段算，ENEMIES 6.1 的「帶走那一段不花時間」落在這裡。這同時涵蓋委託階段目標的場景（`commission.scene`），見下面「要總指揮處理」。
- **副作用與處理**：character 的餘韻每十分鐘消一層（`time.passed`），場景一花時間，「餘韻帶著走」會在結束那一刻就掉層（既有的測試 `M4-scene-solo`、`M4-scene-net` 紅了才發現）。處理：結束的報告替「結束時還有餘韻」的人把餘韻計時起點（`actor.ext.glow_at`）重設在場景結束那一刻（`scene/end.ts` 的 `glowTimers`、常數 `GLOW_TIMER_KEY`）。功能之間不能互相 import，所以字串是照抄，測試對照 character 的 `GLOW_KEY`。
- 文件：`docs/systems/LEWD_SYSTEM.md` 3.4 節結算表新增「時間」一列，並補沉溺那一行、確認框、每回合句子三條說明。`python3 tools/docs/check.py` 0 個問題。

### 0fr C13
- 確認框最上面先交代「進場景之前那一次互動」的摘要與擲骰（`ui/src/lib/scene/sceneBefore.ts` 的 `resultBeforeScene`：最近一份 `scene.start` 的前一份報告，不是場景的報告且帶擲骰才顯示；文字用日誌同一套 `logEntryOf` 與 `rollMargin`）。`SceneConfirm.vue` 新增 `before` 屬性與 `data-gate-before`，`AdultSceneScreen.vue` 傳進去。**沒有動 `ui/src/stores/engine.ts`**（直接讀 `e.state.reports`）。
- 「目的」旁多一列「目的的來源」（`data-gate-goal-source`）：引擎 `StartSummary.goal_source`，由 `sceneGateSummary` 依場景的 `origin.by` 補（`scene/intro.ts` 的 `goalSourceOf`）：行動帶出來的寫「這次互動的判定（AI 開著時由 AI 依情境定；關著時照行動寫好的設定）」，事件／任務寫名字加「寫好的」，委託、直播各一句，其餘「這一場的開場設定」。沒有目的不寫。採「寫出來」，沒有做「讓玩家選」（見未做）。

### 0fr C15
- `scene/play.ts` 三處（技能與道具的連接、單人、沒有連接的技能與道具）：「你用右手施展『撫摸』，接上安的胸。」改成「你用右手對安的胸做了『撫摸』。」；道具「用上了」；單人「對自己的私處做了」；兩手、第二條連接各一句「另一手也對…動作」「同時用…對…也做了一次」。
- 順序：沒有找到會讓句子順序亂的程式路徑（每一步的 `lines` 與 `beats` 是照發生順序推進，結束時整場紀錄＝開場＋這一步之前的紀錄＋這一步，已用探針確認）；原報告（`dev/reports/0s-feature/net-event-free.md`）不在 repo 裡，無法對照他看到的亂法。請重驗時特別看。

### 0h3 N4
- 「這一次沒有進場景：…」那一句（clamps 的 `chain.gate`）從一般提醒分出來：`ui/src/lib/engineView.ts` 的 `logEntryOf` 多 `stays`（不放進 `notices`），`LogView.vue` 畫在提醒之前、字級用 `--fs-body`、顏色 `--ink-2`（原本的提醒是 `--fs-fine`、`--ink-3`），帶 `data-log-stays`。

## 改了哪些檔
- engine：`src/features/character/effects.ts`、`src/features/scene/{close,end,index,intro,model,play}.ts`、`data/rules/scene_rules.json`、`data/schemas/scene_rule.json`、`data/index.ts`。
- ui：`src/lib/scene/sceneBefore.ts`（新）、`src/components/scene/SceneConfirm.vue`、`src/screens/AdultSceneScreen.vue`、`src/lib/engineView.ts`、`src/components/LogView.vue`。
- docs：`docs/systems/LEWD_SYSTEM.md`。
- 測試（新）：`engine/tests/features/0hr-scene.test.ts`（8 條）、`ui/src/lib/scene/sceneBefore.test.ts`（3 條）。
- 測試（改字）：`engine/tests/core/M4-core-passive.test.ts`、`engine/tests/features/{M4-scene-close,M4-scene-solo,M4-scene-circles,M7-small-1,M7-small-2}.test.ts`、`engine/tests/shell/M4-scene-ai.test.ts`。

## 新不變式（3111、3112）
- 3111：場景結束的報告帶一筆 `time` 變更，分鐘數 ＝ `max(scene_rule.time.min_minutes, 結束時的回合數 × scene_rule.time.round_minutes)`；委託進行中是 0；結束時還有餘韻的人，餘韻計時起點重設在結束那一刻（餘韻不因場景花的時間而掉層）。
- 3112：「這一場的沉溺」那一行只在實際變動不是 0 時出現。

## 給測試 session 的重驗步驟
1. 沉溺：開局身上裝一件有沉溺成本的義體（沉溺下限 > 0），沉溺放在下限上，跑一場兩情相悅且親密度高的場景（會往回拉）。看結算：**沒有**「這一場的沉溺」那一行；提醒（任務鏈列或日誌的提醒）寫「沉溺往回拉的這一筆沒有算：你的沉溺下限是 N（來自：…），已經沒有再往下拉的空間」。沉溺有空間時，結算寫「這一場的沉溺：-2（真心）」，不再有「兩個人之間真的東西，0」。
2. 時間：開場景、做一兩個回合就停下，看日誌／時鐘：第 1～3 回合都是過 15 分鐘；玩到第 8 回合是 40 分鐘；結算有「這一場過了 N 分鐘」。略過一場也是 15 分鐘。結束後主角的餘韻層數沒有立刻掉，之後每十分鐘才消一層。
3. 副本：委託副本裡打贏、帶走俘虜、進場景：時鐘不動、沒有「過了 N 分鐘」。
4. C13：誘惑成功進場景的確認框，最上面先有「誘惑 … 1d20(…) + … = … 對 DC …　成功（…）」；「目的」下面多一列「目的的來源」。事件帶出來的場景，沒有擲骰那一塊、目的來源寫事件名。
5. C15：場景進行中每回合的句子是「你用口對安的口做了『親吻』。」這種句型，看順序是否照發生的先後（尤其對方的一步、多人一輪）。
6. N4：問了 scene_gate 而沒進場景（誘惑成功但 AI 說不進）時，日誌那一行「這一次沒有進場景：…」是一般字級、一般顏色，不是灰小字。

## 驗證
- `engine` `npx tsc --noEmit`、`ui` `npx vue-tsc --noEmit` 都沒有錯。
- engine：`0hr-scene`（8）、`core/layers`、`M4-core-passive`、`M4-scene-*`、`0g4`、`0g8`、`M7-night-skills`、`FIX-scene-log`、`FIX-scene-said`、`data/M1~M4-data-rules`、`smoke/m4-scene`、`0cp` 共 19 檔 575 條全綠；另外把所有含場景呼叫的測試檔（65 檔，2063 條）跑一遍，唯一紅的兩條是 `M7-small-1`、`M7-small-2` 斷言舊句型「另一條用…接上…」，已改成新句型，重跑綠。
- ui：`tests/scene`、`tests/log`、`tests/fix/FIX-scene-log`、`0go-ui-misc-a`、`ai/M7-live-text-ui`、`src/lib/scene`、`src/stores/engine.test.ts` 16 檔 207 條全綠。
- `python3 -I tools/import/quests.py && build_all.py` 重建，`pack.json` 無差異；`python3 -I -m unittest discover -s tools/import/tests`：1207 條 OK。

## 沒做的與原因
- C13「讓玩家選目的」：目的目前由行動的判定或寫好的資料定，場景狀態已經建好；要讓玩家在確認框改，得多一個引擎的改場景目的的動作（報告、不變式）。使用者說「寫出來或讓玩家選」，我選了前者。要不要做後者請總指揮決定。
- C15「順序亂」：沒有找到程式問題（見上），沒有改。
- `docs/log/DECISIONS.md`、`dev/待修清單.md`、`dev/invariants.md` 照規定沒動。

## 要總指揮處理 / 要使用者確認
1. **DECISIONS 沒有那一條**：任務說使用者 2026-12-11 的裁決「每回合 5 分鐘、結束時一次加上、最少 15 分鐘」已寫在 `docs/log/DECISIONS.md`，但在這個分支（`claude/stoic-gauss-lqlz0t`）上 grep 不到。請確認那一條是否在別的分支，或補寫。
2. **委託副本裡的場景一律不花時間**：任務只說「帶走那一段維持不花時間」。我用「委託進行中」判斷，因此委託階段目標的場景（`commission.scene`）也不另外加時間（副本每個階段本來就有 `stage_minutes` 的整段時間）。如果使用者要階段目標的場景也算時間，把 `sceneMinutes` 的判斷改成只擋「帶走」（需要場景的 origin 區分，現在帶走是事件 inline 開的）。
3. **餘韻計時鍵是字串照抄**：`scene/end.ts` 的 `GLOW_TIMER_KEY = 'glow_at'` 與 `features/character/afterglow.ts` 的 `GLOW_KEY` 是同一個鍵，功能之間不能互相 import 所以抄了一份（測試對照）。更乾淨的做法是核心提供「這份報告重設餘韻計時」的掛點或常數；要不要做是 cpp-architect 的事。
