# FIX-fits：特殊地圖的 `fits` 短碼與全 id 都對得上委託類型（B116）

- 交給：cpp-feature
- 狀態：**做完（2026-12-06）**
- 目標：正式世界的 `special_map.fits` 寫短碼（`steal_data`）、`commission_type.id` 是 `ct_type_steal_data`，生成時全字比對對不上，委託看板全空。改引擎比對成兩種寫法都收；加載入警告；規格同步。
- 規格出處：dev/bugs/2026-12-06-B116.md；dev/probes/formal-block-2026-12-06.md（B2）；docs/systems/DATA.md 9.3 節、1890 行；dev/work/M2-commission-gen.md 第 23 行。
- 決定：總指揮 2026-12-06（docs/log/DECISIONS.md）：改引擎，資料和規格維持短碼。dev/adr/0074。不變式 2697。
- 可以改的路徑：`engine/src/features/fixer/`（gen.ts、index.ts）、`engine/tests/features/FIX-fits.test.ts`、`engine/tests/long/formal-board.test.ts`、`engine/data/schemas/special_map.json`（說明）、`docs/systems/DATA.md`（只 9.3 節的 `fits`）、`dev/`。
- 不可以做的事：改核心；改 `engine/packs/base/pack.json` 或轉換器；碰 `engine/tests/long/formal-full-game.test.ts`、`docs/content`、`tools/import`；為了內容或年齡的理由處理玩家匯入的東西。

## 做了什麼

| 項 | 做法 |
|---|---|
| 比對 | `gen.ts` 新 `typeShortCode`、`mapFitsType`、`TYPE_ID_PREFIX`；挑現實面的圖（原 920 行）改用 `mapFitsType`。全專案只有這一處用 `fits` 比對委託類型 |
| 載入警告 | `gen.ts` 新 `genWarnings`；`fixerFeature.warnings` 接上。有現實面階段（`stages`、`extra` 的 `faces` 含 `meat`）的類型，所有 `special_map.fits` 都不含它時，一型一句警告，check-pack 照現有的 `contentWarnings` 顯示 |
| 測試 | `tests/features/FIX-fits.test.ts`（10 條）：短碼、全 id、混寫、示意世界照常、都不含時警告與生成回報、沒有現實面的類型不警告。`tests/long/formal-board.test.ts`（8 條）：正式包開局，七個出身的中間人看板開著而且大於 0 件；載入警告只剩 smear |
| 規格 | DATA 9.3 節加一條 `fits` 的說明；`special_map.json` 的 `fits` help；`dev/invariants.md` 2697；ADR 0074 |

## 結果

見回報。

## 留給後面的

- B118：`ct_type_smear` 沒有任何地圖的 `fits` 列它，check-pack 現在會警告它。補資料後，`formal-board.test.ts` 最後一條的 smear 例外可以拿掉。
- `docs/content/COMMISSION_TEMPLATES.md:2327` 的樣本維持短碼，不用改。

## 總指揮審定（2026-12-06）

收下。fits 短碼和全 id 都對得上；有現實面階段的類型找不到地圖時載入會警告（ADR 0074、不變式 2697）。正式包七個出身開局看板都有件，formal-board 8 條全過。B116 結案。smear 的警告等 IMP-55 補完地圖再拿掉例外。tsc 在 probe 與 formal-full-game 兩個測試檔的型別錯，交給冒煙代理順手修。
