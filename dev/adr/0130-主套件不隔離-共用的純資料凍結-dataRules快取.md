# ADR 0130：主套件不隔離（isolate: false）；共用的純資料凍結；testkit 的 dataRules 快取

- 工單：0kt（測試加速；使用者 2026-12-18：0km 做完、白箱前處理）
- 日期：2026-12-18
- 規格：dev/test-harness.md 第 8.3 節（新增）
- 改的程式（只有測試基礎建設，不動遊戲邏輯）：
  - `engine/vitest.config.ts`（`isolate: false`、`setupFiles`）、`engine/vitest.pending.config.ts`（同一個 `setupFiles`）
  - `engine/tests/helpers/setup-shared.ts`、`engine/tests/helpers/freeze.ts`（新）、`engine/tests/helpers/0cs-pack.ts`（`packContent()` 凍結）
  - `engine/src/testkit/scenarios.ts`（`dataRules` 快取）
  - 兩個測試檔：`engine/tests/whitebox/battle-run.whitebox.test.ts`（改共用的數字表改成換一份複本）、`engine/tests/features/0dj-step-queries.test.ts`（GUARDS 登記 dataRules 快取的四個模組層級狀態）

## 背景

主套件（993 檔、22,140 條）在 4 核的機器上整包約 31 分鐘。量到的：vitest 的分項是跑測試 75%、載入模組 24%。vitest 預設 `isolate: true`，每個檔一個新的 worker、重新載入整個引擎（src 約 1,100 個檔、14 MB），一個檔約 1.2 秒。工單原本猜是「每個檔重讀、解析 5 MB 的正式包」，量了不是：讀加解析約 80 毫秒，190 個檔合計約 15 秒 CPU。貴的是用正式包建一局（約 0.6 秒，在引擎裡），與 testkit 的 `makeWorldGame` 這一系列每局都重做的 `dataRules`（約 0.15 秒，一局的四成）。

## 選項與決定

### 一、隔離

1. 照舊 `isolate: true`，改 `pool: 'threads'` 省開行程：只省每個檔約 0.12 秒的啟動，載入引擎的 1.2 秒照舊。
2. 少數不安全的檔隔離、其餘不隔離（vitest 的 `projects` 分兩組）：要先知道哪些檔不安全，而且兩份設定要一起維護。
3. **整個主套件 `isolate: false`，用凍結與打亂順序擋污染**（決定）。vitest 每個檔結束時照樣 `restoreAllMocks`、`resetConfig`，測試檔本身每次重新載入；共用的只有引擎、資料、testkit、tests/helpers 這些模組。

風險是一個檔改了共用的物件，害同一個 worker 後面的檔。處理：

- `tests/helpers/setup-shared.ts` 每個檔開始前把共用的純資料整棵凍結（engine/data 的每一個匯出；引擎入口 `src`、`src/features` 匯出的常數；testkit 匯出的純資料）。改它當場丟 TypeError。只凍結整棵都是純資料的（功能、類別、Map 不動），已經凍結的跳過。
- 打亂檔案順序（`--sequence.shuffle.files`）整包跑一次，結果和改之前逐條一樣。
- 0kt 時找到一個真的污染：`tests/whitebox/battle-run.whitebox.test.ts` 直接改 `run.n.pierceOverflow`（`run.n` 沒有覆寫時就是核心的 `DEFAULT_NUMBERS`），害後面的 `tests/core/battle.test.ts` 紅；改成換一份複本（斷言不變）。

### 二、正式包只讀一次

1. **不改**（決定）：讀加解析合計約 15 秒 CPU（不到 0.5%），改 190 個檔的寫法、和其他工單衝突的風險不值得。`tests/helpers/0cs-pack.ts` 的 `packContent()` 本來就是一個 worker 讀一次，現在各檔共用，所以凍結。
2. globalSetup／`provide` 傳給 worker：每個檔還是要反序列化一份，不比讀檔快。

### 三、dataRules

1. **照「功能的物件身分（照順序）＋districtStates」快取**（決定）：結果只看這兩樣（CORE_PACK 是不變的常數）。每次回傳新的包、content 與陣列；筆照舊是 CORE_PACK 的那幾個物件（setup 凍結了），自己做出來的筆（行動種類拿掉沒人註冊的退路獎勵）凍結。
2. 照功能的 id 當鍵：同一個 id 的自訂功能會拿到別人的結果，不用。

### 四、worker 數

1. **照 vitest 的預設（核心數 − 1，這台是 3）**（決定）。
2. 開滿 4 個：實測整包只快 3%（13 分 40 秒 → 13 分 14 秒），每個測試跟著變慢（主行程也要一顆核心），CPU 多用約 15%，每個 worker 最多約 2 GB；這台還常有別的工單在跑，不值得。

## 後果

- 整包約 31 分鐘 → 約 14 分鐘（同一台機器、同樣 3 個 worker）；CPU 從約 103 分鐘降到約 44 分鐘。每次推送那一層的第一段（冒煙＋分層＋資料，104 檔）2 分 43 秒 → 1 分 33 秒。載入模組從 24% 降到 2%；`makeWorldGame` 這一系列一局快約四成。
- 寫測試多一條規矩：不改共用的東西，要改先複製（dev/test-harness.md 第 8.3 節）。凍結不到的（引擎內部沒有匯出的常數）照樣可能污染；一個檔單獨跑綠、整包跑紅時先用 `--isolate` 或打亂順序查。
- 每個 worker 的記憶體最多約 1.9 GB（以前每個檔一個新行程，最多約 1 GB）。
- 引擎那一邊（另開單）：帶正式包建一局的時間大多在內容檢查——`loadPack` 先整包檢查、裡面的 `load` 又檢查一遍；`underageAt` 每個節點都先組路徑字串；`readyFeatures` 的任務編譯與事件內文檢查。數字在 dev/test-harness.md 第 8.3 節最後一點。
