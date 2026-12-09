# FIX-ui-1：待修清單 0a、0n、0l、0v

日期：2026-12-09　負責：cpp-ui　依據：dev/待修清單.md 0a、0n、0l、0v。不變式 2702。

## 改動

| 條 | 改了什麼 |
|---|---|
| 0a | `ui/src/stores/engine.ts`：`setAi` 把轉成引擎形狀的設定記在 `aiNow`（後來的蓋過前面的同名鍵）；`withSceneMode`（每次 `build` 都走）補 `setAiSettings(aiNow)`。換世界的「換回去」函式也補一次（原本留著的那個引擎在換走期間錯過了設定改動）。新增 `ai.taskSources()` 讀引擎設定的 `src`，測試與核對用。 |
| 0n | `engine.ts`：`describeChanges`、`stackName`；op 為 `item` 的變動換成名稱（先查 item、blueprint、part、skin、construct、mech_weapon，再掃其他種類，都沒有退回 id），其他 op 照引擎的 describe。日誌、機器人結尾（輿論戰）、戰報、`log` 都改走它；`logEntry(report)` 給事件結果卡（`EventBody.vue` 原本用沒有名稱的 plainDescribe）。 |
| 0l | `ui/src/lib/entry.ts` 加 `afterLoadTarget`；`SaveDialog.vue` 讀檔（格子與匯入）成功後，人在 `/title` 就 `closeAll` 並導到 `/`；其他頁不動，失敗不動。 |
| 0v | `peopleView.ts` 的 `splitPassers` 換成 `withoutPassers`；`people.nearby()`（store）濾掉 passerby，所以折疊的總數也是濾過的；`NearbyPeople.vue` 拿掉路人分組與「路過的人」。地圖（`gridView.people`）沒動。`docs/systems/NPC_SYSTEM.md` 5.2「無名路人」同步。 |

## 測試

- 新增 `ui/tests/fix/FIX-ui-1.test.ts`（10 條）。
- 改了兩個舊測試的斷言：`tests/people/M6-people-ui.test.ts`（元件原始碼、`people.nearby` 對照改成濾過路人的）、`tests/gaps/M7-ui-gaps-world.test.ts`（NearbyPeople 不再有 passer）。

## 要總指揮決定的

1. 0n 的根在引擎 `coreChanges.ts` 的 `item` describe 直接寫 id。我只在介面轉換；若要從根改，是 cpp-architect 的事（describe 吃得到 state，可以查名稱）。介面的轉換不依賴引擎修。
2. 0v 的過濾在介面（store 的 `people.nearby`），引擎 `nearbyPeople` 仍回路人。若要引擎也不回，由 cpp-architect 改。
3. 0l 我把「匯入存檔」成功也當成讀檔（同樣導向）；若只要格子讀檔，拿掉 `importFile` 那一行 `landed()`。
4. 0a 是讀程式判斷的主因，已用測試證明換世界之後設定保留；使用者實機的假服務商是否消失還沒實測。

## 總指揮審定（2026-12-09）

收下。四條照交回的寫法定案：
- 0n、0v 只在介面轉換或過濾。從引擎根改（coreChanges 的 item describe、nearbyPeople 不回路人）列進待修清單，非急件。
- 0l：匯入存檔成功也導向，保留。
- 「主畫面」解讀為標題畫面，正確。
