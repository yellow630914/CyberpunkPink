# M7-scan-block：掃描認得 scan_block 與 scan_immune

- 交給：cpp-feature
- 目標：掃描（攜帶的武器、身上的義體）照 ITEMS 第 9 節的寫法認防掃描：零件的 `stats.scan_block` 大於 0、或 `traits` 有 `scan_immune`，和原本的 `scan_proof`、生體件一樣掃不到。
- 規格出處：EQUIPMENT 6.3 節（掃得到嗎的表；一件東西只要有一個掃得到的零件，整件就掃得到）；ITEMS 第 9 節的屬性對照（「防掃描」→ `scan_block`、「掃不到」→ `traits.scan_immune`）；dev/adr/0065 第三節。
- 起因：M7-small-10 查「防掃描怎麼認」時發現。總包（`tools/import/out/all.pack.json`）裡帶防掃描的 10 件零件（陶瓷夾層、消光、屏蔽襯裡）寫的是 `stats.scan_block`，沒有一件寫 `scan_proof`；引擎的掃描只認 `scan_proof`，所以這 10 件在遊戲裡照樣掃得到。

## 可以改的路徑

- `engine/src/features/gear/numbers.ts`：`scanFinds` 裡判斷零件掃不掃得到的那一行（現在是 `p.part.material === 'bio' || p.part.traits?.includes('scan_proof')`），與上面的註解。
- `engine/src/features/cyberware/lock.ts`：`scanAnswer` 裡同樣的那一行，與函式上面的註解。
- 測試：`engine/tests/pending/M7-scan-block.test.ts` 做完搬到 `engine/tests/features/M7-scan-block.test.ts`（import 的相對路徑不變）。

## 可以用的介面

- 核心的 `partUnscannable(part)`（`engine/src/core/content/legal.ts`，從 `'../../core'` 匯入）：生體件（`material: 'bio'`），或 `partAntiScan(part)`（`stats.scan_block` 大於 0，或 `traits` 有 `scan_immune`、`scan_proof`）。兩處的判斷都換成 `parts.every((p) => partUnscannable(p.part))`，「沒有零件的當成掃得到」照舊（`parts.length > 0 &&` 留著）。

## 不可以做的事

- 不改「一件東西只要有一個掃得到的零件就整件掃得到」的規則，不改強度與大小的門檻。
- 不改 `scan_proof` 的意思（照舊認）；不改合法性（那是 M7-small-10，已經做完）。
- 不碰 `engine/src/core`、`ui/`、`tools/`、`engine/src/features/scene/`。

## 驗收測試

- `engine/tests/pending/M7-scan-block.test.ts`（3 條，現在 2 條紅）：
  - gear：每個零件都帶防掃描（`scan_block` 1 加 `scan_immune`，或 `scan_block` 加 `scan_proof`）的爪，強度 3 掃不到；對照：混一個沒帶的、或 `scan_block: 0` 的，整件掃得到（這一條現在就是綠的）。
  - cyberware：`scan.person` 的回答不列每個零件都帶防掃描的那一件，列有一個沒帶的。
- 跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-scan-block`。另跑 `tests/boundary/B013-bio-parts-not-scanned.test.ts`、`tests/boundary/gear-concealment.boundary.test.ts`、`tests/features/M4-cyber-lock.test.ts`、`tests/features/M2-security.test.ts` 確認沒變，與 `npx tsc --noEmit`。

## 完成時回報

改了哪些檔、測試結果、遇到的規格問題。
