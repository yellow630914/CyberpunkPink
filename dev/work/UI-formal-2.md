# UI-formal-2：存檔跨世界的提醒、建角的出身讀引擎、m5-layers B043

- 交給：cpp-ui
- 目標：（A）存到已有存檔、而且世界不同的格子先提醒、確認才覆蓋；（B）建角出身的字改讀引擎現在的 origin；（C）m5-layers 的 B043 從 UI-formal-load 起一直紅，把正式包加進允許清單。
- 規格出處：dev/work/UI-formal-load.md 問題 4、5 與總指揮審定；dev/work/M7-small-16.md 問題 6 與總指揮審定。
- 不變式：2690（dev/invariants.md「UI-formal-2」）。
- 沒碰：engine/src、tools/import/、docs/content/、engine/packs/base/pack.json、任務資料。

## 做了什麼

### A. 存檔格被另一個世界覆蓋
- `ui/src/stores/saves.ts`：`worldClash(i)`：格子裡存的世界（`meta.world`，舊存檔當示意世界）和這一局不同，回傳 `{ saved, now }`；空格、讀不出來的格子回傳 null。只問不改，`saveTo` 不變。
- 新 `ui/src/components/SaveClashNote.vue`：照 CommissionScreen／RunTab 的確認框寫法（`warnbox`、「再想想」「覆蓋」）；字：「第 N 格存的是「基本世界（正式）」的局，這一局是「示意世界」。覆蓋之後那一局就沒有了，要覆蓋嗎？」。
- `dialogs/SaveDialog.vue`、`dialogs/SettingsDialog.vue`：`save(i, confirmed)`：世界不同先設 `clash`，按「覆蓋」才存；同世界、空格直接存。
- `lib/worldDefault.ts` 多 `WORLD_NAME`（世界的顯示名）。

### B. 建角的出身讀引擎
- 新 `ui/src/lib/originCard.ts`：把引擎的 origin 排成說明卡（名稱、說明、身分（引擎的 `CLASS_NAME`）、住處、白給、建議組合的橋／義體／裝備；東西的名字查 item、blueprint、construct、skin）。只排版。
- `screens/NewGameScreen.vue`：出身那一步新增「出身白給」「建議組合・橋／義體／裝備」；不再讀 `ORIGINS`。快速開始的出身名也查引擎。
- `data/creation.ts`：`Origin`、`ORIGINS` 刪掉（兩個世界都改讀引擎：示意世界讀示意包補了 `kit_free`、`suggested` 的 origin，一致，不留兩套）。
- **順手修一個舊毛病**：畫面的屬性、基本功、出身、特質清單在 setup 只讀一次，開新局頁換世界不會跟著換（出身的名字、白給會是上一個世界的）。改成 `computed`，看 `e.worldKind`。

### C. B043
- `engine/tests/smoke/m5-layers.test.ts`：允許清單多一條 `@engine/packs/base/pack.json`，而且只有 `data/formal.ts` 可以 import（別的檔 import 仍會紅）。選這個而不是另開 engine 出口：最小改法，不動 engine/src。
- `dev/invariants.md`：新 2690 列（原本沒有 B043 允許清單的條目）。

## 測試

- 新 `ui/tests/formal/UI-formal-2.test.ts`（9 條）：worldClash 的各種格子；存檔對話框與設定分頁的提醒、再想想不寫、覆蓋才寫、同世界與空格不問；`meta.world`；正式世界七個出身的名稱、說明、身分、住處、白給、建議組合與正式包一致、蜂巢的橋與裝備名字、企業十二家選一；示意世界讀示意包；`originCard`；`creation.ts` 沒有出身字；B043 允許清單。
- 新 `ui/tests/helpers/formalPatched.ts`：**正式包現在因 DOC-Q5 還在改，載入有錯**（先是 rg 任務線 11 條，後來是 7 條委託的 `opinion_setup.from_links`）。照 M7-small-16 的做法，在記憶體裡把引擎報錯的整筆（任務、委託）剔掉再載，自己收斂；用 `vi.mock('../../src/data/formal')` 接上，UI-formal-2 與 UI-formal-load 兩個檔用。不改 pack.json、不改任務資料。DOC-Q5 收尾重建之後，刪這個檔與兩行 `vi.mock` 即可。

## 總指揮審定（2026-12-06）

- 收下。存檔格跨世界時會提醒；建角的出身改讀引擎；B043 開放 ui/src/data/formal.ts 讀正式包（不變式 2690）。
- Q1：開 FIX-demo，補示意包的四位中間人，並給示意與核心的服裝補 covers，讓 5 條測試回到綠燈。
- Q2：知道了。實際的白給和建議組合本來就由引擎給。
- Q3：使用者說不能漏，所以這些附註要留著。FIX-demo 在 origin 加一個選填的顯示欄（例如 `class_note`，寫「市民（曾是社員）」「扮相 1 級、豔名 +5」），介面讀這個欄位；CHARACTER 2.2 的表也補上。
- formalPatched 這個 helper 等總包重建、0 錯之後拿掉。
