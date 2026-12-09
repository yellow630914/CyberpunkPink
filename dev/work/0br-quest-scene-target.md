# 0br：任務線的成人場景「找不到對象（$pc）」卡死，與正文殘留 `</br>`

來源：測試 session 的任務巡覽（報告 `dev/reports/0s-quests-2026-12-09.md`，在分支 claude/0s-real-ai）的 Q1、Q2。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收）
- 改動的路徑：
  - `engine/src/features/quest/roles.ts`（新增 `sceneSetupOf`）、`engine/src/features/quest/run.ts`（`settleNode` 開場景處改用它）。
  - `tools/import/quests.py`（`_scene_fix`：文件沒寫 `circles` 的任務場景補對象）、`engine/packs/base/pack.json`（由 `python3 -I tools/import/build_all.py --pack-only` 重新合成；只有 26 條 bq_ 線的場景多了 `circles`）。
  - `engine/src/shell/ai/proseTags.ts`（新增 `cleanBreakTags`）、`engine/src/shell/ai/freeAction.ts`（`checkProse` 接上）。
  - 設計書：`docs/systems/DATA.md`（14.4 的 `adult_scene` 一列）、`docs/content/BOND_QUESTS.md`（1.3 節）、`docs/systems/PROMPTS.md`（正文整理一列）。
  - 測試：`engine/tests/features/0br-quest-scene-target.test.ts`、`engine/tests/shell/0br-break-tags.test.ts`（新）。
- 不可以做的事：不改核心（L0～L5）：沒有新增效果種類、掛點或報告欄位（用既有的掛點 `director.cast` 與核心的 `fillPlaceholders`）；quest 不 import scene、npcs；不動 `ui/`（含 `engine.ts`）、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不變式寫「(待編號)」。
- 最高準則：全部是格式與接線。不處理、不改寫玩家匯入或寫的任何東西；`cleanBreakTags` 只看標籤的形狀。

## Q1 根因

三條線（os_selin、os_touka、os_ayame）都只是例子：全部 188 條線裡帶成人場景的有 193 個（任務點與選項），訊息是「找不到對象（$pc、npc_selene_wu）：場景的對象要是已經在場的人」，兩個人都被說「不在場」，是**兩個獨立的缺口**：

1. **`$pc` 沒換**：資料的 `circles` 照 DATA 第 4 節寫 `[["$pc", "<npc>"]]`。事件的導演開場景時 `substitute(scene, ids)` 會把 `$pc` 換成主角的 id；任務的 `settleNode` 卻 `clone(scene)` 原樣交給場景，場景查 `state.actors["$pc"]` 當然沒有。這不是資料寫錯（`$pc` 是規格的寫法）。
2. **固定 NPC 還不是角色**：場景要求對象在 `state.actors`。事件靠登場角色（`director.cast`，npcs 回答 `{ npc }`）把固定 NPC 放進 `state.actors`；任務沒有這一步。玩家沒有「認識」過她（沒走 `meet`）時，她只是內容裡的一筆 NPC，不是角色，場景開不了（委託的 `targetCast` 同理，已有這一步）。

另外一個資料側的同類問題：BOND_QUESTS 的 bq_ 長線有 47 個場景文件沒寫 `circles`（只寫 `start_position`），轉換器只對短線（os_／ex_／vl_）補預設，所以 26 條 bq_ 線的場景連「場景要寫對象」都過不了。文件 1.3 節說這份文件的場景都是和她的雙人場景，補成 `[[$pc, <這條線的人>]]`（與 1.8 節短線預設同）。

## 做法

- `quest/roles.ts` `sceneSetupOf(k, state, scene, quest)`：`$pc`（整個字串剛好是 `$pc`）換成主角的 id（核心 `fillPlaceholders`，和事件同一套）；`with`、`circles` 裡不是角色的人，問掛點 `director.cast`（`event: quest:<線>`、`role: scene`、`spec: { npc }`）取 `actor.add`，不重複、已經是角色的不問、沒人答得出的原樣留著（場景自己擋並說原因）。回傳 `{ setup, changes }`，不改傳進來的。
- `run.ts` 開場景處：`run.apply(setup.changes)`（變更排進這份結算報告，場景開場時他已經在）、`launch` 用換好的 setup。
- `quests.py` `_scene_fix`：沒有 `circles`、`with`、`solo` 的場景補 `[['$pc', cx.npc]]`；重合成包。

## 掃同類

- 靜態（資料）：全部任務場景都有對象，對象不是 `$pc` 就是包裡查得到的 NPC。
- 動態：用正式世界的一局，對每一個任務場景（193 個）照任務結算的做法換好、請對象到場之後問場景自己的 `startProblems`：沒有任何對象類的問題。
- 三條線走到「搭上」：正式世界新局、把線寫成進行中、前往街區、走到標記、開任務點、選帶場景的選項（檢定換種子到過為止），場景開起來、主角與對象都在場。

## Q2 根因

正式包裡沒有 `<br>`／`</br>`（資料沒有），殘留是模型自己寫出來的，所以不在資料轉換修，修在 0bo 同一個地方：`proseTags.ts` `cleanBreakTags`，接在 `cleanRequestTags` 之後（`checkProse`，寫正文與潤色共用）。`<br>`、`<br/>`、`<br />`、`</br>`（大小寫不拘）每個換成換行、標籤前後的空白收掉；多出的空行收成一個、頭尾去空白；沒有這種標籤時逐字相同。只看形狀，其他標籤不動。

## 測試

- `engine/tests/features/0br-quest-scene-target.test.ts`（11 條）：替身 5 條（`$pc` 與到場、已在場不再請、沒人答得出不丟錯、不帶場景不受影響、`sceneSetupOf` 單元）；正式世界資料 2 條、三條線 3 條、全部任務場景的開場檢查 1 條。
- `engine/tests/shell/0br-break-tags.test.ts`（6 條）。
- 修之前的紅燈：回到舊的 `run.ts` 時，替身 3 條與三條線都因為同一句「找不到對象…」失敗。
