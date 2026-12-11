# 0cy 示意世界退役與開發跳轉頁刪除

> 工單 0cy（待修 16）。使用者 2026-12-10：示意世界提早退役；右上角的測試頁面（開發跳轉頁、demo 路由）直接刪，自動化測試也不能再用；白箱測試一律基於實際遊戲情況。

## 一、盤點

示意世界（`ui/src/data/demo/`，34 個檔）被用在：

- 開新局：`NewGameScreen.vue` 的世界頁（示意世界一列、示意模式開關與 8 個捷徑）。
- store：`stores/engine.ts`（`WorldKind`、`worldKind` 預設 'demo'、`build()` 預設疊示意包、`demoOn`、`demoMode`、`DemoOpts`、`withPeople`、`startDemo`、`demoOpening`、`invite`、`seedChanges`、`previewPacks`）、`stores/game.ts`（墊底的一局用 `demoChanges`、`legacyFacilityAt`）、`stores/editor.ts`（`DEMO_PACK_ID`）。
- 資料殘留：`data/npcs.ts`、`districts.ts`、`roster.ts`、`creation.ts` 的註解與少數引用。
- 畫面：`CurtainDialog.vue` 的「（示意）領一張邀請函」（只在 `e.demoMode`）、`AdultSceneScreen.vue` 的 `?scene=amber|rin|trio` 示範場景深連結。
- 建置：`VITE_WORLD_DEFAULT=demo`（`vite.config.ts` 的 test.env；`lib/worldDefault.ts`）。
- 測試：`ui/tests` 與 `ui/src` 的 `*.test.ts` 共 201 個檔，其中 139 個走 `stores/engine`；直接 import `data/demo` 的有 44 個檔；其餘（約 90 個）靠 `VITE_WORLD_DEFAULT=demo` 與 `build()` 預設疊示意包，隱性用示意世界。引擎端只有 3 個檔直接用示意包（`engine/tests/features/M2-closeout`、`M4-cyber-deck`、`B030-curtain-enter-in-dive`）；`engine/src/testkit` 用自己的小夾具（`m6/world.ts` 等），不依賴 ui 的示意包。

開發跳轉頁（本單已刪，見第二節）：`router.ts` 的 `/demo/combat|net|opinion|adult` 轉址、`public/legacy/` 四個舊 Demo 頁、`FULL_PAGES` 的 `dev` 標記、`App.vue` 的 `#/?dialog=…` 深連結、`entry.ts` 對帶查詢網址的放行。右上選單本來就已經只剩玩家用的（0hq）。

## 二、這一輪做了（玩家看不到的部分）

1. 開新局的世界頁只剩「基本世界（正式）」；草稿裡記的示意世界不再還原。
2. 刪 `/demo/*` 路由、`public/legacy/`、`FULL_PAGES.dev`、`?dialog=` 深連結、`entry.ts` 的帶查詢放行（沒有局時帶查詢的網址也導回標題）。
3. 刪介面示意版建置：`build:preview`、`.env.preview`、`lib/demoDefault.ts`；`worldDefaultOf` 只剩 `VITE_WORLD_DEFAULT` 一個參數（測試還在用，見第四節）。
4. 文件：`docs/art/UI.md`、`ui/README.md` 對應段落改過。
5. 測試：`0ap-ui-flow`（開發頁的那條改成「沒有開發跳轉頁」兩條）、`UI-formal-load`、`M4-fix-2-ui`（刪示意模式預設那條）、`M7-fix-creation-start`（深連結放行改成要局）。

## 三、新不變式（待編號；每條都有對應測試）

- 3181：全頁清單沒有 `dev` 標記；路由沒有 `/demo/*`；`public/legacy/`、`.env.preview`、`build:preview` 不存在；`App.vue` 沒有 `?dialog=` 深連結。測試：`ui/tests/flow/0ap-ui-flow.test.ts`「0cy：沒有開發跳轉頁」。
- 3182：開新局的世界頁只有正式基本世界一列，沒有 `data-world="demo"`。測試：同檔「0cy：開新局的世界頁只有正式基本世界一列」。
- 3183：沒有進行中的局時，帶查詢參數的網址一樣導回標題（沒有深連結後門）。測試：`ui/tests/creation/M7-fix-creation-start.test.ts`「entryRedirect」與「路由守衛」。
- （待編號，第二階段做完才成立）`ui/src` 與 `ui/tests` 沒有任何 `data/demo` 的 import、`VITE_WORLD_DEFAULT` 不存在、`WorldKind` 只有 formal。測試：第二階段新增的掃描測試（照 `tests/smoke` 的掃描寫法）。

## 四、還沒做（第二階段）與估計

規則是「自動化測試也不用示意世界」，所以不能只把示意包搬走，要先替換夾具。全做約 3～5 張單（每張動 `engine.ts`，必須排在 0ih 與其他 engine.ts 單之後，一次只一張）：

| 單 | 內容 | 估計 |
| --- | --- | --- |
| A | 測試預設世界改正式：`vite.config.ts` 拿掉 `VITE_WORLD_DEFAULT`，`store` 墊底的一局與 `build()` 預設疊正式世界；先跑全套看有多少紅，分類（引用示意專屬 id、示意專屬數字、示意專屬流程）。預期紅 80～130 個檔 | 1 張大單 |
| B | 引用示意專屬 id 的測試改用正式包的 id 或測試自己的小夾具（`tests/helpers` 新增小包，只含該測試要的筆）；44 個直接 import `data/demo` 的檔先做，每檔 10～30 分鐘 | 1～2 張 |
| C | 示意專屬功能的測試：契約開局、簾後館邀請函、示意任務線、機甲示範戰鬥、沉溺 65、開好的家、成人場景三個示範（`?scene=amber|rin|trio`）。這些功能在正式世界有對應流程的，改用正式流程；沒有的（純捷徑）測試與程式一起刪 | 1 張 |
| D | 刪 `NewGameScreen` 的示意模式區塊、`CurtainDialog` 的示意領邀請函、`AdultSceneScreen` 的 `?scene`、store 的 `DemoOpts`／`demoMode`／`startDemo`／`demoOpening`／`invite`／`withPeople` 的示意段、`WorldKind` 縮成只有 formal、`game.ts`／`editor.ts` 的示意引用，最後整包刪 `ui/src/data/demo`、`vite.config.ts` 的 env、`lib/worldDefault.ts` 的 demo 分支 | 1 張，要獨占 `engine.ts` |
| E | 存檔相容：舊存檔的 `world: 'demo'` 要有一個說法（見第五節）；`docs/art/UI.md`、`ui/README.md` 大段「示意包」敘述刪改；待修 16 的「37 個重複 id」隨整包刪掉一起消失 | 小 |

引擎端：`engine/tests/features` 三個檔（M2-closeout、M4-cyber-deck、B030）改用 testkit 的小夾具；`engine/src/features/home/defaults.ts`、`enemies/kinds.ts`、`core/content/kinds.ts` 裡只是提到示意的註解與暫定標記，跟著 `core/content/provisional.ts` 的處理一起看（屬 cpp-architect）。若動 `engine/src/testkit`，要先通知測試 session。

## 五、待使用者決定

1. 舊存檔 `world: 'demo'`：建議讀得進來、但提示「這是示意世界的存檔，示意世界已退役，之後版本可能讀不進來」，等第二階段 D 一起處理；另一個做法是直接拒絕載入。建議前者（不處理使用者匯入的東西的最高準則，也比較不傷玩家）。
2. 示意專屬的捷徑（開好的家、機甲示範戰鬥、契約開局等）整批拿掉，還是在正式世界做成「開局選項」？建議整批拿掉：它們是給示意版看畫面用的，正式世界的玩法已經有自己的入口。
