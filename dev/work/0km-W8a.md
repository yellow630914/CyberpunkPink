# 0km-W8a：現實戰鬥接上範圍的一擊

- 交給：cpp-feature
- 目標：手上的武器有 `area`（重武器原型全部、寫了範圍的武器）時，射擊打相鄰兩格或三格；只該算一次的處理（炸膛、卡彈、特殊彈、計次）遇到被波及的那一擊略過；AI 會自己選 `also`。
- 規格出處：dev/work/0km-plan.md 第 2 節 G3、3.1 節；docs/systems/COMBAT_SYSTEM.md 第 5 節「打相鄰幾格的武器」；dev/adr/0126 第一節；docs/systems/DATA.md 第 2 節「0km-W1 加的」第一條。
- 已經做好、不用再做：`engine/data/rules/weapon_classes.json` 的 `heavy` 已經有 `"area": { "cells": 2 }`（W1 做了）；掃射已經改叫 `run.sweepSave`（W1 做了）；設計圖的 `fx` 由核心 `productOf` 合進成品的 `fx`（W1 做了；gear 照舊把成品的 `fx` 放進武器的 `ext.fx`，要核對 `features/gear/numbers.ts` 讀的是 `productOf(...).fx`）。
- 可以改的路徑：`engine/src/features/combat/attack.ts`、`engine/src/features/combat/fx.ts`、`engine/src/features/abilities/mods.ts`、`engine/src/features/abilities/suppress.ts`、`engine/src/features/abilities/social.ts`、`engine/src/features/abilities/reactions.ts`（只加「略過 splash」的判斷）、`engine/tests/pending/0km-W8a.test.ts`（做完搬到 `engine/tests/features/`）。
- 可以用的介面（核心，不要改核心）：
  - `engine/src/core/battle/area.ts`：`areaPick(view, attacker, weapon)`（回傳 `BattlePick | null`；鍵是 `ALSO_PICK` = `'also'`）、`areaSlots(weapon, slot, also?)`（回傳要另外波及的格；`also` 不合格丟 `BattleBlocked`；沒有 `area` 回傳 `[]`）、`adjacentSlot`。
  - `engine/src/core/battle/run.ts`：`run.attack(attacker, target, { area: { slots } })`（`slots` 空的就是單點）；結果的 `splash: [{ unit, result }]`。
  - `engine/src/core/battle/targeting.ts`：`AREA_TAG`（`'area'`）、`AREA_SPLASH_TAG`（`'splash'`：被波及的那一擊才帶）。
- 要做的：
  1. 射擊（`attack.ts` 的 `shoot`）：`picks` 多列 `areaPick(view, u, wielded(u))`（不是 null 才列）；`run` 裡打人（不是打 overlay）時算 `const slots = areaSlots(wielded(u), t.slot, input.pick?.also)`，有的話傳 `{ area: { slots } }`（掃射也一樣：`{ spend: 2, label: '掃射', tags: ['sweep'], area }`；掃射的壓制對每一個被打到的人各擲一次：`r.splash` 裡每個 unit 也叫 `run.sweepSave`）。打 overlay 時不波及。監視射擊（`auto`）不波及（暫定：反應的一擊只打一個人）。
  2. 射擊的 `aiPick`：武器打兩格、目標不在邊上時，選相鄰兩格裡站著敵人（還在場上）比較多的那一格，一樣多選格子號碼小的；目標在邊上可以不給。沒有 `aiPick` 的話 AI 打中間的目標會被 `areaSlots` 擋下。
  3. `fx.ts` 的 `attack.after`：`misfire`（卡彈、炸膛）與 `settleAmmo` 在 `opts.tags` 帶 `AREA_SPLASH_TAG` 時略過（一槍只算一次）；`fx.on_hit` 照舊每個打中的人各做一次。
  4. abilities 裡「每一次攻擊記一次」的 `attack.after`（`mods.ts` 的 `per_fight`／`per_turn` 計數、`social.ts` 的攻擊次數、`suppress.ts`、`reactions.ts` 的 `after` 反應）：逐一核對，只該算一次的遇到 `AREA_SPLASH_TAG` 略過；每個被打的人各算一次的不動。核對結果寫在回報裡。
- 不可以做的事：改核心（`engine/src/core/**`）；改 `ui/src/stores/engine.ts`（`also` 用現有的 pick 介面，丟擲物已經這樣用）；改 `engine/data/rules/battle_statuses.json`。
- 驗收測試：`engine/tests/pending/0km-W8a.test.ts`（五條，現在全部失敗）；必須全部通過。另外跑 `tests/features/M1-combat*.test.ts`、`M1b-ordnance.test.ts`、`M7-DD3.test.ts`、`tests/core/0km-W1.test.ts` 與 `npx tsc --noEmit`。
- 完成時回報：改了哪些檔、測試結果、第 4 項逐一核對的結果（哪些略過、哪些照舊、為什麼）、遇到的規格問題。
