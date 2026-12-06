# UI-formal-load：介面改載正式基本世界

出處：dev/work/AUDIT-base-kinds.md 4.2、4.3、第 6 節 U2、第 7 節；dev/work/IMP-40-formal-base.md 總指揮審定（Q2：換掉空殼放這張單）。使用者決定：U1 encounter 不進正式世界；U2 出身的 `kit_free`、`suggested` 由正式 origin 提供。

## 做了什麼

### 1. 空殼換成正式世界
- `tools/import/build_all.py`：輸出路徑 `FORMAL_PATH` 改成 `engine/packs/base/pack.json`（只動路徑與說明字）；`pack.formal.json` 刪掉（內容原樣搬成 `pack.json`，之後重跑 build_all 直接寫它）。
- `engine/tests/studio/IMP-1-cli.test.ts`：不變式 2034 改鎖「正式包：manifest 合格、有內容、嚴格（不補暫定資料）疊在規則包上 0 錯、有載入報告、規則包指名的 14 個 id 都在、`--fill-legacy` 是空操作」；原本鎖空殼的行為（補缺、27 條斷引用、提示）改用記憶體裡只有 manifest 的空殼驗，同一批斷言留著。2037：`packs/base/pack.json` 退出碼 0、0 錯；2049：嚴格 `errorCount` 0。2048、2091 的空殼改成記憶體空殼。
- `dev/invariants.md` 2034、2037 條目同步；`engine/scripts/check-pack.ts` 的說明例子、`dev/project.md`、`docs/systems/DATA.md` 15 節的「空殼」說法同步。
- `check-pack -- packs/base/pack.json`：0 錯、706 警告（同 IMP-40 審定的分類，沒變）。

### 2. (C) 正式包進介面
- 新 `ui/src/data/formal.ts`：靜態 import `@engine/packs/base/pack.json`（`resolveJsonModule` 已開；型別用 `as unknown as WorldPack`，vue-tsc 不用推整份 JSON），匯出 `FORMAL_BASE`、`FORMAL_CONTENT = [RULES_PACK, FORMAL_BASE]`，和 `formalStartFeature()`（開局站在標了 `start: true` 的住處所在街區，用引擎公開的 `planArrive`；引擎只記住處、不決定開局站哪）。
- 打包：`ui/vite.config.ts` 用 manualChunks 把它切成單獨一塊 `formal-world`（3.5 MB、壓縮 814 KB），主程式塊沒變大（7.97 MB 照舊）。沒做動態載入：`build()` 是同步的，改非同步會牽動 `newGame` 的所有呼叫端與 18 個畫面測試。
- `ui/src/stores/engine.ts`：`build(…, formal)` 多一個參數；`worldKind`、`pickWorld(kind)`、`releaseWorld()`、`setWorldKind(kind)`、`newGame({ world })`、`previewPacks(list, kind)`。正式世界沒有示意開局的名冊與捷徑（`demoOn` 為假）。換世界的引擎建好才開局，開局被擋下或出錯就換回原本那一個（原本那一局完全不動）。
- 開新局「世界」頁（`NewGameScreen.vue`）：兩列「基本世界（正式）」「示意世界」，各有「選這個」；選了就先換引擎（建角的出身、技能、建議組合讀現在的引擎）；正式世界那一列顯示載入報告（規則包、基本世界各幾筆、0 錯）；離開畫面沒開局就換回原本那一局。示意模式的捷徑只在示意世界上出現，正式世界寫一行說明。
- 存檔記著世界：`BundleMeta.world`；`saves.loadRaw` 讀檔先換成存檔的世界，失敗換回；舊存檔沒有這欄、當示意世界。
- 編輯器的「內建」：`[規則包, 正式基本世界]`（和開新局預設載的一致）；示意包的 id 仍是保留的。

### 3. (B) 預設與去重
- 預設：`lib/worldDefault.ts`；沒設建置參數就是正式世界。介面示意版（`VITE_DEMO_DEFAULT` 開）與 `VITE_WORLD_DEFAULT=demo` 預設示意世界。測試的 `vite.config.ts` 設 `VITE_WORLD_DEFAULT=demo`（舊的 18 個畫面測試都寫在示意世界上；只改了預設，不動它們）。
- `withDemoOrigins`：正式世界不用（origin 自己有 `kit_free`、`suggested`）；只在示意世界的 `build` 裡套，沒動示範包的檔。
- **去重沒做（原因見問題 1）**：示範包與正式包同 id 的筆仍是 37 筆；兩個世界從不疊在一起，所以載入不會撞。

## 驗收

| 項目 | 結果 |
|---|---|
| 開新局預設載正式世界、示意世界仍可用 | 是（`worldDefaultOf`；兩個世界各自開局、存檔互換測過）|
| 載入報告 0 錯 | 規則包 548 筆、基本世界 4678 筆，皆 ok、0 筆剔除、0 問題 |
| 示範包與正式包同 id 筆 | 37（沒有去重，見問題 1；兩個世界不疊）|
| `ui` 全部測試 | 見回報 |
| vue-tsc | 見回報（`engine/src/features/trade/model.ts` 的一條型別錯是 M7-small-13 進行中的，不是這張單）|
| `check-pack -- packs/base/pack.json` | 0 錯 |
| `python3 tools/docs/check.py` | 0 個問題 |
| engine：IMP-1-cli、invariants-doc、layers | 76 全綠 |

開局實測（`ui/tests/formal/UI-formal-load.test.ts`；記錄在 scratchpad `formal-run.json`）：正式世界、出身蜂巢、建議組合（橋 `cyb_hive_generic_100`、裝備五件）→ 建角 0 個擋下 → 站在 `b_hive_tower4`（起始住處 `rs_hive_tower4`）→ 背包有 `kit_free` 的衣物、飯糰×2、手機、板子，與建議組合的急救凝膠×2、組好的手槍（uid cg1）、防彈衣（cg2）、熱線 → 穿上防彈衣與手槍（引擎的 equip）成功 → 走到天井市場，市場攤販（`s_hive_atrium_f3`，收現金）貨架有貨，買了一件 369，現金 6500→6131 → 在蜂巢街區間走動 45 步（每五步讓時間過三小時），事件「天井的義體扭蛋」（`ev_st_hive_gacha_stall`）開了視窗，選第一個選項「轉一次」，結算成功、視窗關閉。

## 問題（交給總指揮）

1. **示範包和正式包的 37 筆同 id 沒有去重；建議改成「示意世界退役」，不要用「去重」做。**
   - 背景：同 id 的是 district 8、npc 8、name_pool 10、fixer 2、position 2、night_skill 2、tendency_tag 3、area 1、deep_rule 1。試過把這 37 筆從示範包拿掉再疊在正式世界上：載入失敗 40 條（`block/b_hive_1：district/hive 的 blocks 沒有列它`……）——示範包的 40 個街區掛在它自己版本的 district 底下，district 一拿掉就全部斷。要改 id 的話，示範的街區、設施、NPC、起點、一堆測試與 12 個 import `CORE_PACK` 的檔都要跟著改（`blockIdOf('hive', …)` 這類在 demo 與測試裡到處用）。
   - 所以現在的做法：兩個世界各是一個引擎，從不疊（示意世界 = 核心包＋示範包，原樣；正式世界 = 規則包＋正式基本世界）。載入沒有問題，但「同 id 為 0」這條驗收沒達成。
   - 選項：(a) 維持現狀，示意世界當成「舊的示範城市」，等正式世界跑穩再決定；(b) 示意世界退役（AUDIT 4.3 的 A）：把示意捷徑（契約開局、簾後館邀請函、拍賣行、頻道、機甲、任務線……）重寫成在正式世界的 id 上開局，並把約 130 個測試遷到正式世界（大工作，建議另開一串單）；(c) 為示範包整份改 id 前綴（只換 id 與引用）：機械但牽動很廣，風險最高。建議 (a)，之後走 (b)。
2. **正式世界的衣物穿不上（引擎／資料缺口，影響開局）。** 出身 `kit_free` 的 `wear_*` 衣物（category `clothing`，總包有 214 件）沒有同 id 的設計圖，引擎 `equip` 只收組好的設計圖與 `accessory` 物品，`equipBlock` 回「這一件不能穿戴。」。開局拿到衣服但穿不上、風格加成也不會算。需要 cpp-architect 判斷：衣物要不要有設計圖（`kind: clothing`）、或 equip 要認 clothing 物品；cpp-data 對照 CHARACTER 5.4 節。我沒碰 engine/src。
3. **開局站在哪是介面接的（`formalStartFeature`）。** 引擎的 `game.new` 只有 home 功能把起始住處記成「租著的家」，沒有人決定 `location`，所以介面讀 `residence.start` 的 `block` 呼叫 `planArrive`。這是流程接線、不是規則，但建議 cpp-architect 搬進引擎（例如 home 功能開局同時把主角放到起始住處所在街區），介面就不用這一小段。另外起點目前是 `rs_hive_tower4`（蜂巢四號塔），不管選哪個出身都一樣；出身的 `home`（「蜂巢四號塔的單位」）目前只是文字，其他出身（企業、歡場……）的起始住處沒有資料（總包只有一個 `start: true`）。
4. **存檔跨世界：** 舊存檔（沒有 `meta.world`）一律當示意世界讀；示意世界的存檔在正式世界之後讀會換引擎。存檔的 `legacy` 那一半（`useGame` 的假資料）原樣。尚未做的：同一個存檔格被另一個世界覆蓋時沒有提醒。
5. 介面裡仍有建角的靜態資料（`src/data/creation.ts` 的 `ORIGINS`、`LOOKS`、`QUICK_STARTS` 等）和 `src/data/{npcs,districts,roster}.ts`；本次實測 7 個出身 id 與正式 origin 一一對得上，但文字（出身的家、特質名）仍是介面自己的，沒有改成讀正式 origin。這些是規則以外的文字資料；若要完全以正式資料為準是另一張單。
6. 非本單：`tools/import/tests` 有 2 條失敗（`test_people_skeleton` 83≠80、`LoreRealRefs`），是別的單正在改 docs/world/NPCS.md 等造成的，與這張單無關；`engine/src/features/trade/model.ts` 640 行的型別錯是 M7-small-13 進行中。

## 改的檔

- `tools/import/build_all.py`、`engine/packs/base/pack.json`（原 `pack.formal.json`）
- `engine/tests/studio/IMP-1-cli.test.ts`、`dev/invariants.md`、`engine/scripts/check-pack.ts`、`dev/project.md`、`docs/systems/DATA.md`
- `ui/src/data/formal.ts`（新）、`ui/src/lib/worldDefault.ts`（新）、`ui/src/stores/engine.ts`、`ui/src/stores/saves.ts`、`ui/src/stores/editor.ts`、`ui/src/lib/engineSave.ts`、`ui/src/screens/NewGameScreen.vue`、`ui/vite.config.ts`、`ui/README.md`
- `ui/tests/formal/UI-formal-load.test.ts`（新，8 條）、`ui/tests/editor/M7-ui-editor-io.test.ts`（內建世界那一條改成規則包加正式基本世界）

## 總指揮審定（2026-12-06）

- 收下。開新局現在預設載入正式世界，示意世界保留可選。存檔會記住用的是哪個世界。正式包單獨打包成一塊。
- Q1（37 筆同 id 沒去重）：先照 (a) 維持現狀。兩個世界各用一個引擎，不會疊在一起載入。內容都進包之後，再開一串單讓示意世界退役，也就是 (b)。
- Q2（衣物穿不上）：會讓開局壞掉，優先處理，開 M7-small-16。方向是 equip 認得 clothing 物品，對照 ADR 0066 和 CHARACTER 5.4。
- Q3（開局站在哪裡）：改由引擎決定，併進 M7-small-16。每個出身的起始住處照設計書補資料。
- Q4、Q5（存檔格被另一個世界覆蓋時要提醒、建角靜態資料改讀正式 origin）：開 UI-formal-2，等 M7-small-16 做完再做，因為兩張都要改 engine.ts。
- Q6：tools/import 的紅燈是 DOC-Q3 補 NPC 造成的，等 DOC-Q3 交回後一起修。
