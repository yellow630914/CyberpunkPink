# 0iw-B：分段委託副本跨段記住開過的門

- 交給：cpp-architect（總指揮派；本單直接做完，不再往下派）。不提交。
- 目標：同一件委託裡，後面的段再用同一張地圖時，前面的段開過的門維持開著。
- 規格出處：docs/log/DECISIONS.md 2026-12-16 最後一條 ④（使用者：撬開的門保持開著）；來源 dev/work/0iu-c.md 項 12、待決定 2；COMMISSIONS 6.2 節（本單補）；SITES 12.5 節「門鎖」；QUESTS 押金（`fx_lian_c_1a`）第 3 段。
- 架構決定：dev/adr/0120。

## 一、做法

| 項 | 做法 | 檔案 |
|---|---|---|
| 記在哪 | `Run.doors?: DoorMemo`，`DoorMemo = Record<地圖 id, Record<圖頁 id, 'x,y'[]>>`。地圖 id 是 `special_map` 的 id（不是實例 id），所以同一張地圖跨段是同一個鍵、不同地圖各記各的。新的一件委託是新的 `Run`，沒有這一欄（撤退回到進去之前、做完收掉，都跟著 `Run` 走）。存檔跟著 `state.ext.commission` 走，舊檔沒有＝什麼都沒記 | `engine/src/features/commission/model.ts` |
| 什麼算「開過的門」 | `openedDoors(k, state, mapId)`：實例上 `cells` 補丁是 `{ kind: 'door' }`、而版面（原本的圖例）是 `door_locked` 的格子。探索的四種開法寫的都是這個補丁：撬鎖、破門、駭開（`explore/uses.ts` 的 `unlock`）與拿著憑證或接管後走過去（`explore/walk.ts` 的 `onEnter`）。本來就開著的門（`+`）、用過的標記（`used`）不算 | `engine/src/features/commission/doors.ts`（新） |
| 什麼時候記 | `milestone`（一段做完）關地圖之前：`rememberDoors(k, state, run)` 把這一段的地圖上開過的門併進 `run.doors`（同一張圖頁取聯集、照列再照行排好）；和 0i8 的憑證（`run.keys`）同一個位置 | `engine/src/features/commission/run.ts` 的 `milestone` |
| 怎麼寫回去 | `planMeat` 開地圖之後：`reopenDoors(k, run, face.map, opened.id)` 每張圖頁一筆 `map.sheet`（`cells: { 'x,y': { kind: 'door' } }`），只寫回版面上真的是上鎖的門的格子。有寫回時，進那一段的報告多一句「前面的階段打開的那扇門還開著。」（多扇：「前面的階段打開的 N 扇門還開著。」）。`planMeat` 也是 `replay` 與不算失敗的戰敗後重選路用的，所以同一段重開地圖也照套前面的段記下的門 | `engine/src/features/commission/run.ts` 的 `planMeat` |
| 對外 | `DoorMemo` 型別從 commission 的 index 匯出；`openedDoors`、`rememberDoors`、`reopenDoors` 在 `doors.ts`（測試直接 import） | `engine/src/features/commission/index.ts` |
| 設計書 | QUESTS 押金第 3 段「主管室的門鎖著時照一般的門鎖開」改成「前面的階段打開過就還開著……沒打開過（例：第 2 段走內海）時照一般的門鎖開」；COMMISSIONS 6.2 節補一條規則（只記門、不同地圖各記各的、新委託不繼承、同一段重進的規則） | `docs/content/QUESTS.md`、`docs/systems/COMMISSIONS.md` |
| 重建 | `python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`：只變了 `fx_lian` 任務點 1a 的 `design_note`（QUESTS 那一句的複本）；lore_entry 328 | `engine/packs/base/pack.json` |
| 改舊測試 | 0eh 的「第 3 階段主管室的門撬鎖、破門做得了」：這條路第 2 段破門進主管室，到第 3 段門已經開著，改驗這一段沒開過的 (4,6)（茶水間與接待區之間的門），並驗 (4,2) 不是上鎖的門；主線那一條的註解改寫（拿憑證那一步照舊走得通） | `engine/tests/features/0eh-deposit-commission.test.ts` |

## 二、不做

- **門以外的狀態**（2026-12-19 起被打倒或引開的守衛、人站的格子改由 0la-A 記，見 dev/work/0la-a.md）：被打倒或引開的守衛、搬開或用過的標記（拿過的憑證點、打開的保險箱、插過的資料埠、搬開的箱子）、迷霧（看過的格子）、巡邏的位置，照舊每一段重新放。警戒本來就整趟累計，不是本單的事。
- **同一段裡重進地圖時記這一段開的門**：從撤離點「離開」再 `replay`、不算失敗的戰敗回到選路，這一段裡才開的門不記（重來這一段）；前面的段記下的照套。撤離點的「離開」是探索自己關圖，委託要另掛 `report.before` 抓，和里程碑、戰敗兩份報告自帶的 `Run` 變更會互蓋（ADR 0120 第三節）。要改另開單。
- **選路時的地圖預覽**（`previewOf`；UI 7.4.2 節）照版面畫，開過的門在預覽上還是鎖著的樣子。要畫成開的：引擎的 `PreviewView` 補一欄、介面照畫（介面在 `ui/src/stores/engine.ts`，本單不碰），另開單。
- 不改探索、不改核心的地圖引擎。

## 三、不變式（3474–3479；每條附測試）

1. （3474）甲：同一件委託，一段做完時把那張地圖上開過的上鎖的門記進 `Run.doors`（地圖 id → 圖頁 id → `'x,y'`）；後面的段再開同一張地圖，那幾扇門一開始就是開的（`doorView` 是 `locked: false`、`opened: '門是開的'`），沒開過的照舊鎖著；中間那一段用別的地圖（版面一樣、id 不同）不受影響、也不記；進那一段的報告寫「前面的階段打開的那扇門還開著。」。測試：`engine/tests/features/0iw-b.test.ts`「不變式甲」。
2. （3475）乙：怎麼開的都算（破門、撬鎖、駭開，或拿著憑證、接管後走過去寫的同一個 `{ kind: 'door' }` 補丁）；用過的標記不算。測試：同檔「乙」。
3. （3476）丙：存檔來回之後仍保持（階段之間存、讀進新開的遊戲，`Run.doors` 一樣，下一段的新實例照樣是開的；地圖裡存讀也一樣）。測試：同檔「丙」。
4. （3477）丁：同一段重開地圖（撤離點離開再 `replay`）照套前面的段記下的門；這一段裡才開的不記。測試：同檔「丁」。
5. （3478）戊：換一件委託不繼承：做完一件、再接另一件用同一張地圖，門照版面鎖著，新的 `Run` 沒有 `doors`；同一件再接一次也一樣。測試：同檔「戊」。
6. （3479）己：正式包的押金照玩家的路走：第 2 段破門進主管室，存檔來回之後進第 3 段，主管室的門 (4,2) 是開的、(4,6) 照舊鎖著，不拿憑證直接走到保險櫃動得了手；做完之後再接一次押金，第 1 段的門照版面鎖著。測試：同檔「己」；`engine/tests/features/0eh-deposit-commission.test.ts`「0eh 第 3 階段上鎖的門」（(4,2) 不是上鎖的門、(4,6) 撬鎖與破門做得了）。

## 四、驗證

- engine `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit`：0 個錯。
- vitest（29 個檔、578 項全過）：`tests/features/` 的 `0iw-b`、`0eh-deposit-commission`、`0i8-a-commission`、`0ia-quest-commission-pay`、`0ip-m`、`0hz-0i0`、`0hf-0hk`、`0ft-load-stuck`、`0hi-commission-followups`、`0hw-commission-leftovers`、`0ew-1-core`、`0ew-2-explore`、`0ew-3-commission`、`0ew-4-data.pack`、`0ew-8-whitebox`、`0ew-8-whitebox-commission`、`0h8-explore-views`、`0iu-c`、`M2-commission-{run,close,aux,gen,order.whitebox}`、`M2-explore`、`M3-commission-net`、`M5-commission-opinion`；`tests/whitebox/B018-alert-outside-commission`；`tests/smoke/m6-layers`；`tests/core/layers`、`tests/core/save`。
- `python3 tools/docs/check.py`：0 個問題。
