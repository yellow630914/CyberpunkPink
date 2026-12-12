# 0cy 第二階段 2C-a：契約、建角、延後入口、gaps、直播（ui/tests）

> 基準 b8b5a02（2A 之後）。分類見 `dev/work/0cy-2-triage.md`。只動 `ui/tests`，沒有碰 `stores/engine.ts`、`game.ts`、`data/demo`。

## 一、做了什麼

- 新 helper（`ui/tests/helpers/`）：
  - `cy2ca-formalFake.ts`：`FORMAL_FAKE_CONTENT`＝正式內容（規則包加正式基本世界）去掉核心包已有的同 id 的筆。`newGame({ testContent: FORMAL_FAKE_CONTENT, testProvider: new FakeProvider() })` 就是「完整的正式世界加假服務商」（store 的正式世界沒有假服務商；要 AI 開著的畫面測試用這個）。
  - `cy2ca-contractWorld.ts`：`setBound`（契約人：伊甸園債務契約加佇列三條）、`setHolder`（持約人：買下露露的債）——用引擎自己的函式（效果 contract_sign、order；holdPlan、meetChanges、joinChanges）擺進狀態，取代示意開局。
  - `cy2ca-liveWorld.ts`：`startLive`（開好的頻道、正式的「鏡頭 Take 2」錄影義眼）。
  - `gapsWorld.ts`（舊 helper 改寫）：`startGame` 改正式世界；`where(設施種類)`、`shopAt`；`startGame({ near })` 用替身功能把名冊上的人放在主角同一格；`oracle(e, features?)`。
- 測試檔：`contract/M4-ui-contract`、`creation/M4-ui-creation`、`deferred/M7-deferred-entry`、`gaps/M7-ui-gaps-ai`、`gaps/M7-ui-gaps-b`（`gaps-world` 只靠 helper 就好了）、`live/M5-ui-live` 都換成正式內容，沒有 import `data/demo`。

## 二、刪掉的條（甲）

- `contract/M4-ui-contract`：兩件蠱惑事件是範圍 rogue_ai 的資料（測示意包的事件）、示意包的靜水寫成兩筆被動效果（測示意資料；說明文字的原始碼檢查留成「調校說明文字」一條）、兩個示意開局的「新局畫面有三個開局的選項」那一半（畫面兩種情境的面板那一半留著）。
- `gaps/M7-ui-gaps-b`：「療養院是身體療程／修車廠有買車與機甲整備」兩項（正式世界的地圖沒放療養院、車行，見待決定）；染色改成站在服飾店。
- 其餘條都保留，只換夾具。

## 三、新不變式

沒有（待編號：無）。

## 四、待決定與觀察（給總指揮）

1. 正式世界沒有放療養院（sanatorium）、二手車行（used_car_lot）在任何街區：`placeServices` 的 bodywork、garage 在正式世界走不到。若是資料遺漏要補地圖；若是故意，這兩條畫面就只剩測試自帶的最小世界可測。
2. 正式的指令事件（contract 範圍、觸發點 order）沒有任何一件寫 `order_done`：做完事件，那一條指令還是「照做中」。測試改成事件後另用效果 order_done 收尾。若設計是事件要收尾，內容缺了這一步。
3. 正式的機構的課（facility_type 的 teach）一個都沒寫：`training.options()` 在正式世界的任何設施上都是空的。測試用自帶的小道場補。
4. 正式的感官擂台沒有「一場最多押」（`options().stake_max` 是 null）：測試改成有才驗。
5. `helpers/curtainWorld.ts` 還傳 `demo: { on: true }`（不 import data/demo，歸簾後館的檔，2B-2）；2D 刪 `DemoOpts` 時要順手拿掉。
6. 建角畫面測試、直播畫面測試的正式資料有些寫死 id（`cyb_hive_generic_100`、`cyb_lens_take_2`、`npc_lulu` 等）：正式資料改 id 時這幾檔會紅。
