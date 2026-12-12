# 0cy 第二階段 2D 後半：刪示意世界的程式碼

> 基準 b779944。分類見 `dev/work/0cy-2-triage.md`，前半（測試夾具替換）見 `0cy-2a.md`、`0cy-2b1.md`、`0cy-2b2.md`、`0cy-2ca.md`。使用者裁決見 `docs/log/DECISIONS.md` 2026-12-11（0cy）：示意專屬捷徑整批拿掉、示意世界的舊存檔拒絕載入、專測示意內容的測試刪掉。

## 一、做了什麼

刪：
- `ui/src/data/demo/` 整個資料夾（34 個檔，含 `demo.test.ts`）、`ui/src/lib/worldDefault.ts`（`VITE_WORLD_DEFAULT` 與 `worldDefaultOf`）。
- `stores/engine.ts`：`StartKind`、`DemoOpts`、`demoMode`、`demoOn`、`seedChanges`、`withPeople`、`newGame` 的 `people`／`start`／`demo` 參數、`scene.demoOpening`／`scene.startDemo`、`curtain.invite`、`people.demoChanges`、`build()` 的示意參數；`WorldKind` 只剩 `'formal'`，`previewPacks(list)` 不再收 kind。
- `NewGameScreen`：示意模式區塊（開關、契約開局、邀請函、機甲示範戰鬥等十個捷徑）與草稿裡的示意世界還原；`CurtainDialog`：「（示意）領一張邀請函」；`AdultSceneScreen`：`?scene=`、`focus=` 入口（`solo=1` 留著）。
- `stores/game.ts` 的 `legacyFacilityAt`（舊的示意設施資料：正式世界的街區 id 對不上它，永遠是 null）：`g.facility` 拿掉，`StatusBar` 的「・設施名」、`MainScreen` 的 `optionsOf(g.facility)` 裡舊示意服務（`svcs`、`service()`、`ENGINE_SERVICES`）一併刪；`loc.facility` 留作舊存檔欄位，恆為 null。
- `stores/editor.ts`：`DEMO_PACK_ID`（`RESERVED` 不再含 `demo_world`）。
- `creationDraft`：草稿的 `world` 只剩 `'formal'`（草稿裡寫別的一律當正式）。

加：
- `lib/engineSave.ts`：`SavedWorld`、`WORLD_NAME`、`savedWorldOf`、`worldRetiredWhy`。`stores/saves.ts` 的 `loadRaw` 一開頭就看存檔 `meta.world`：不是 `'formal'`（含沒有這欄的舊存檔）回傳「這是示意世界的存檔。示意世界已經退役……」，現在的局完全不動；手動格、快速格、最近一局、匯入檔四條路都走 `loadRaw`。只看世界欄，不看存檔內容。`worldClash`（存到另一個世界的格子先問）保留，現在只會對示意世界的舊存檔觸發。
- `store` 內部旗標 `testWorld`：現在的引擎是 `newGame({ testContent / testProvider })` 的「核心包加測試自帶內容」（只給測試用）時，`pickWorld('formal')`、`newGame({ world: 'formal' })`、讀檔照舊換回正式世界（取代原本靠 `worldKind === 'demo'` 判斷）。

文件：`docs/art/UI.md`（三處示意模式、療養院）、`ui/README.md`（啟動流程、成人場景網址、`data/demo` 表列、世界與示意模式、編輯器內建世界、各示意包段落標「0cy 已刪」）。

## 二、測試

刪（只測示意功能本身）：`src/data/demo/demo.test.ts`（隨資料夾）、`craft/M4-ui-craft`「示意世界包：三張設計圖……」、`auction/M4-ui-auction`「示意包的拍賣行載得進引擎」、`workshop/M7-ui-workshop-b` 裡檢查示意包 lore_entry 的三行、`editor/M7-ui-editor-io` 的 `demo_world` 保留 id 那一段、`fixui/M7-engine-followups-2-ui` 的 `data/demo/arena` 字樣檢查（資料夾已不在）、`formal/UI-formal-load` 的 `worldDefaultOf` 兩條。

改：`helpers/curtainWorld.ts`（拿掉 `demo: { on: true }`，領邀請函改用 `helpers/cy2b1-invite.ts`）、`fix/0ik-b`、`fix/FIX-wear`、`fix/FIX-ui-1`（換世界改成「測試自帶內容的引擎」與正式世界之間）、`fix/FIX-ui-2`、`fix/0dj-step-queries`、`fix/0df-style-recalc`、`flow/0ap-ui-flow`（草稿的 `world`）、`battle/UI-BATTLE-TOKEN-2`、`deep/0il-deep-sea`（`g.facility`）、`editor/M7-ui-editor`（不再濾 `demo_world`）、`people/M6-people-ui`（「這裡的人」掃描不再有 `data/demo/lore.ts` 例外）。

## 三、新不變式（待編號；每條都有對應測試）

- （3276）示意世界的存檔拒絕載入：`meta.world` 是 `demo`、沒有這一欄、或是別的字的存檔，`saves.loadRaw` 回傳寫明「示意世界已退役」的原因，現在的局（引擎狀態）完全不動；手動格、快速存檔格、最近一局三條讀檔路徑都一樣被擋；`meta.world` 是 `formal` 的存檔照常讀進來；判斷只看世界欄，不看存檔內容（不是內容審核）。測試：`ui/tests/formal/UI-formal-2.test.ts`「示意世界的存檔拒絕載入（0cy）」三條。
- （3277）示意世界的程式碼與入口都沒有了：`ui/src/data/demo` 與 `lib/worldDefault.ts` 不存在；`ui/src`、`ui/tests` 沒有任何檔 import `data/demo` 或 `worldDefault`、沒有 `VITE_WORLD_DEFAULT`；`WorldKind` 只有 `formal`；store 沒有 `DemoOpts`／`demoMode`／`startDemo`／`demoOpening`／`StartKind`／`demoChanges`；開新局頁沒有示意模式與契約開局，簾後館視窗沒有領邀請函，成人場景頁沒有 `?scene=`；`'demo'` 字樣在 `ui/src` 只出現在 `lib/engineSave.ts`（認出舊存檔用）。測試：`ui/tests/formal/0cy-no-demo-world.test.ts`。

## 四、待決定與觀察（給總指揮）

1. 沒有 `world` 欄的舊存檔也被擋（原本就當示意世界；照使用者「示意世界的舊存檔拒絕載入」的裁決一併擋）。若舊的正式世界存檔曾經沒寫這一欄，玩家會讀不進來——`BundleMeta.world` 是 UI-formal-2 起才有，更早的存檔本來就是示意世界的局，應該沒有漏網。
2. `stores/editor.ts` 的匯入撞名 `importClash === 'builtin'` 分支現在走不到（引擎在解析時就拒絕 `core`、`rules`、`base`，原本只有 `demo_world` 會走進去）。留著當保險；要不要刪是小事。
3. `ui/src/data/districts.ts`、`ui/src/data/npcs.ts`、`shops.ts` 等「舊的假資料」還在（舊畫面與 `game.ts` 的區表在用），不是示意世界包；刪不刪屬於「假資料搬進引擎」的另一條線。
4. 給 cpp-architect：`ui/src/lib/`、`stores/` 裡還沒有搬進引擎的規則這一單沒碰；本單刪掉的 `legacyFacilityAt` 路徑本身就是「舊設施資料裡寫死的服務清單」。
