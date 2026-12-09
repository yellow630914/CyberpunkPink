# 0w：變動標籤的名稱、附近的人不列路人，從介面搬回引擎

日期：2026-12-09　負責：cpp-architect（小改，直接實作，沒有另開工單）　依據：dev/待修清單.md 0w；dev/work/FIX-ui-1.md「要總指揮決定的」第 1、2 條與總指揮審定。不變式 2781～2784。

## 改了什麼、為什麼

| 項目 | 改了什麼 | 為什麼 |
|---|---|---|
| 物品變動的摘要 | `engine/src/core/state/coreChanges.ts`：變更 `item` 的 `describe` 從「得到 <id> ×n」改成「得到 <名稱> ×n」，名稱照新的 `ContentRegistry.stackName(id)`；沒給內容（只測變更登錄表）照寫 id | FIX-ui-1 只在介面（`stores/engine.ts` 的 `describeChanges`）換名稱；引擎自己的摘要還是 id，別的出口（測試、之後的畫面、AI 的上下文）拿到的仍是 id |
| 名稱怎麼找 | `engine/src/core/content/registry.ts` 加 `stackName(id)`：先照 `bagEntry`（背包種類，item 最先）；那一筆沒寫名字、或這個 id 不是背包種類（設計圖做成的成品、甲板、機甲武器也會進背包，但不是 `bag: true`）時，照註冊的順序看其他種類（規則表 `overridable` 不看），第一個寫了 `name` 的；都沒有回傳 id | 和效果 `item` 的說明句（`coreEffects.ts` 的 `bagName`）同一個起點；不是背包種類的也要找得到，所以往下掃。規則表的 id（`default` 之類）不是背包裡的東西，不看 |
| 附近的人 | `engine/src/features/npcs/nearby.ts`：`nearbyPeople` 不列 `role: 'passerby'`（`near`、`folded` 都不列，相鄰的也不列）；拿掉只給路人用的原因句 `PASSER_WHY`（「只是路過的人。」，沒有匯出到 `features/npcs` 的入口） | 總指揮 2026-12-09 定：引擎預設不回路人（使用者 2026-12-07 的裁決本來就是「附近的人清單不列無名路人」）。地圖照畫：`gridPeople`、`gridView.people` 不動 |
| 介面 | `ui/src/lib/peopleView.ts`：`withoutPassers` 只改註解，留著當無害的再過濾 | `stores/engine.ts` 這次不能改；它還接著 `withoutPassers`，結果和引擎給的一模一樣 |

## 沒做的（交回總指揮）

- 現在要含路人的名單的功能一個都沒有，所以沒有加參數。之後要的時候加 `nearbyPeople(k, state, { passers: true })` 這類參數，不改預設。
- 路人的活動小字（`npc_street_rule.passers.pool[].doing`、`activities` 寫 `role: passerby` 的列）原本只從附近的人的折疊列露出來（介面又濾掉了），現在引擎也不出了；`doingOf` 照舊算得出來，`gridView.people` 不帶 `doing`。要在地圖上給路人小字，是另一件事。
- `stores/engine.ts` 的 `describeChanges` 對 op `item` 的特別處理現在和引擎的結果一樣（名稱的找法順序略有不同：介面先看設計圖，引擎先看所有背包種類；同一個 id 只有一種有名字時結果相同），下次有人改 `stores/engine.ts` 時可以拿掉，直接用 `k.changes.describe`。
- 功能（L6）自己註冊的變更裡也有寫 id 的 `describe`，這次沒動（不在 coreDirs，數量也多），清單在交回的報告裡。

## 測試

- 新增 `engine/tests/features/0w-names.test.ts`（8 條）：2781 兩條（得到、失去寫名稱與查不到退回 id；沒給內容寫 id）、2783 兩條（非背包種類與規則表；背包種類先找、背包那一筆沒名字才往下）、2782 四條（相鄰的路人不列而格子上照有、地圖照畫、具名的人照列、沒有路人的街和改之前一樣）。
- 跟著改的舊測試：`engine/tests/features/M7-npc-gaps.test.ts`（1687：附近的人不再列路人）、`engine/tests/features/M6-npc-people.test.ts`（1330：兩邊加起來等於看得到、不是路人的人）、`ui/tests/people/M6-people-ui.test.ts`（2784：store 的 `people.nearby()` 直接等於引擎的 `nearbyPeople`，`withoutPassers` 不改任何東西）。
- 不變式 1687、1330 的文字跟著改；新增 2781～2784（`dev/invariants.md` 的「0w」一節）。
