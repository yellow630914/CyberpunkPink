# FIX-start-bed：開局送一張床，擺在家裡（使用者 2026-12-09 裁決）

- 交給：cpp-feature（含 cpp-data 的匯入小改）
- 狀態：做完（2026-12-09），待總指揮審定
- 目標：七個出身開局，家裡主室已經擺好一張合身分的床；站在床旁邊列得出「睡一覺」；背包裡沒有那張床。
- 規格出處：docs/systems/CHARACTER.md 2.2、2.3 節（**已改好**）；docs/systems/DOWNTIME.md 7.1、7.5 節（**已改好**）；docs/content/FURNITURE.md 第 2、6 節（**已改好**）；docs/content/HOME_LAYOUTS.md 第 1 節「床」（**已改好**）；docs/systems/DATA.md 出身的開局住處那一列（**已改好**）。**dev/adr/0083（做法以它為準）**。
- 決定：dev/adr/0083；不變式 2753～2757（dev/invariants.md「FIX-start-bed」）。
- 可以改的路徑：`engine/src/features/home/start.ts`、`place.ts`（只匯出 `nextUid`）、`index.ts`（匯出 `startFurnitureOf`）；`engine/src/studio/world/check.ts`；`tools/import/legacy_copy.py` 與它的測試；對應的測試。
- 不可以做的事：改核心（`engine/src/core`）、改存檔格式、加掛點或變更種類、改 `ui/`、`engine/src/features/scene`、docs/world 的 SITES 與 DISTRICTS；為了內容或年齡的理由處理玩家匯入的東西；commit、stash、跑整套測試。

## 做法（細節見 ADR 0083）

1. 資料：出身多一個選填欄位 `start_furniture: [{ id, room? }]`（`room` 是版面 zones 的字母，沒寫是第一間房＝主室）。**不放 `kit_free`**（gear 不能 import home；白給只收物品與 SKIN）。核心的 `OriginEntry` 不收這一欄，由 home 用 `OriginWithResidence`（現在多帶 `start_furniture`）讀，和 `residence` 同一個做法。
2. 引擎：`start.ts` 的 `creationStartChanges`（`report.before`，只在 `creation.commit`）在換家之後、放人之前，用 `placeStartFurniture` 把家具擺進「之後住的那一處」：房間裡依圖的順序、y 由上而下、x 由左而右，先轉 0 再轉 90，第一個 `placeCheck` 通過而且落在那間房的位置；同一份 `ext home` 一起寫（只寫一次）。放不下、沒有版面、完全沒有家、這份報告裡別人寫了 `ext home`、`room` 不存在：那一件變成 `item` 變更進背包，不丟錯。查不到、不是家具、格式不對的項目略過。
3. check-pack／世界編輯器：`check.ts` 的 `startFurnitureProblems`（`start_furniture[i].id` 要是有 `furniture` 欄位的物品）。
4. 匯入：`legacy_copy.py` 的 `parse_start_furniture`／`apply_start_furniture` 讀 CHARACTER 2.3 節「開局的家具」那張表；`parse_residences` 改成只讀表頭是 `residence` 的那一張。
5. 每個出身的床（**暫定**，依據在 CHARACTER 2.3 節）：蜂巢 `fu_hive_foldbed`；企業 `fu_doublebed`；車族 `fu_capsule`；歡場、櫻町 `fu_futon`；舊港、地下層 `fu_mattress`。

## 驗收測試

- `engine/tests/features/FIX-start-bed.test.ts`（14 條；不變式 2753～2756；測試自帶的小世界與正式包的 check-pack）。
- `engine/tests/long/formal-home-sleep.test.ts` 最後一個 describe（8 條；不變式 2757）：七個出身開局，家裡只有那一件家具、在第一間房（`zone m`）、背包裡沒有它、進門站到床旁邊 `hereUses` 有 `sleep`、睡得了。
- `engine/tests/long/formal-furniture.test.ts`：改成「開局已經有蜂巢折疊壁床 (1,1)；再買一張擺在 (3,1)」（原本斷言開局沒有家具）。
- 順手改的既有測試（只改因為本張單不成立的那幾行）：`tests/features/M7-small-16.test.ts`（讀 2.3 節的表時只讀表頭是 `residence` 的那一張）、`tools/import/tests/test_imp39.py`（出身比對多略過 `start_furniture`）、`test_imp61.py`（只改說明文字）、`test_m7_small_16.py`（加 `StartFurniture` 與表分離的測試）。

## 回報

見交回的訊息；紅燈與問題記在這裡：

- 匯入的 `python3 -I tools/import/build_all.py` 跑兩次，`engine/packs/base/pack.json` 的 md5 一致。**這一版包裡也帶進了別人還沒提交的 docs 改動**（docs/world/NPCS.md 等造成約 100 筆 npc 的改動，tools/import/dict/districts.json 的行號也跟著動）；不是本張單造成的，提交時要一起看。
- import unittest 842 條：剩 4 條紅，都是 docs/world/DISTRICTS.md 被別人改動、行號對不上造成的（test_imp51、test_lore_build 的 setUpClass 與 test_imp33 的 `DISTRICTS:288`），和本張單無關；`test_imp39` 一條是本張單造成的，已修。

## 總指揮審定（2026-12-09）

收下（ADR 0083、不變式 2753～2757）。formal-full-game 在第 5 步搭計程車停住，2026-12-06 的紀錄就已經這樣（冒煙順序問題，待修 20），不是這張單造成的。企業出身的床先用雙人床，等使用者確認。出身卡要不要顯示「家裡有一張床」，列入待修 0ac 的附註。
