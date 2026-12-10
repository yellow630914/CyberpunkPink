# 0dw 踩點的邊界性質測試在負載高時偶發失敗

`engine/tests/features/M2-scout.boundary.test.ts` 的「性質：任何種子、任何手段：踩點的紀錄照規格……」在整套並行、機器負載高時失敗過兩次（2026-12-10），單獨重跑就過。

## 原因：逾時，不是特定種子的真錯

- fast-check 本來就固定 `{ numRuns: 80, seed: 31 }`，80 個案例每次都一樣，沒有「這次抽到壞種子」的可能。
- 每個案例都呼叫 `makeCommissionGame({ seed })`，每次都從頭建核心、載資料規則表與假世界，再走到站、接案、入隊、召集，一次約 270～700ms（中位數約 330ms），其中 `makeWorldGame` 本身就約 330ms。80 次加起來，單獨跑就貼著 vitest 的單條時限 30 秒（`engine/vitest.config.ts` 的 `testTimeout: 30_000`）。
- 重現：同時開 4 個佔滿 CPU 的 node 迴圈再跑這條，跑了 78 秒，結果是 `TestTimeoutError: Test timed out in 30000ms.`。性質本身 80 個案例全部跑完，沒有任何斷言失敗。
- 排除真錯：用下面的捷徑把整個定義域（種子 1～300 × 5 種手段，共 1,500 組）逐一跑過性質本體，0 個失敗；另外換 10 個 fast-check 種子（1、2、7、31、42、99、777、1234、4242、20261210）各跑 80 個案例，也全部通過。

## 改法（只改這個測試檔，沒有動被測程式）

- 新增檔內的輔助函式 `commissionAt(seed)`：整個檔案只建一次世界（`makeWorldGame`，選項和 `makeCommissionGame` 一樣：`STRONG_PC`、名冊上的行者、第 3 天 10:00、帳戶 500、現金 1,000）。每個案例在同一個 `Game` 上：
  1. `game.newGame({ seed })`：重新開局，空白狀態、從種子推出 run id、`game.new` 掛鉤照常執行，核心與內容包沿用。
  2. 照 `makeGame` 的做法放入工廠狀態（`makeState`），保留 reports、seq、rules，再清空回退。
  3. 照 `makeCommissionGame` 的順序提交到站（市場 E1）、接案（桌上第一件、付現金）、入隊（分紅）、召集。
- 性質測試改用 `commissionAt(seed)`。斷言內容、`numRuns: 80`、`seed: 31` 都沒有改，所以 80 個案例和原本完全相同，涵蓋範圍沒有縮小。
- 新增守門測試「守門：性質測試的捷徑……和 makeCommissionGame 的狀態逐欄相同」：種子 1、6、300 建好局後，整份 `GameState` 和 `makeCommissionGame({ seed })` 做 `toEqual` 比對，委託 id 也要相同；種子 1 與 300 各用第一個沒被擋的手段踩一次點，踩完的狀態也要逐欄相同。以後 `makeCommissionGame` 或開局流程改了，捷徑若跟著走偏，這條會先紅，不會讓性質測試默默測到別的局面。
- 開發時另外對 6 個種子 × 所有能用的手段做過同樣的逐欄比對，全部相同。
- 為什麼不採其他做法：
  - 調低 `numRuns`：會少掉案例，失去意義。
  - 調高 `timeout`：只是把問題延後，整套的總時間也不會變短。
  - 共用世界加開新局：原本的案例一個不少，時間降到約十分之一。

## 前後數據

本機 4 核，量測時的負載平均約 8～16（還有其他 session 在跑）。「加壓」指同時開 4 個佔滿 CPU 的 node 迴圈。

| 情況 | 改前 | 改後 |
| --- | --- | --- |
| 建一局（每個案例） | 266～708ms，中位數約 330ms | 平均 22.9ms，最慢 52.6ms（40 次） |
| 性質測試，單獨跑整個檔 | 3 次：21.5、29.7、27.6 秒，平均 26.3 秒 | 5 次：2.37、2.27、1.68、1.97、1.72 秒，平均 2.0 秒 |
| 性質測試，加壓 | 1 次：78.1 秒，TestTimeoutError | 3 次：3.56、3.22、4.28 秒，平均 3.7 秒，全過 |
| 守門測試（新增） | 無 | 單獨 1.8～2.5 秒；加壓 3.5～4.0 秒 |
| 整個檔的 Duration | 27.8～34.6 秒 | 單獨 8.3～12.2 秒；加壓 17.9～19.8 秒 |

## 同樣寫法有風險的其他邊界性質測試（這張單沒有改）

量法：把 67 個 `*.boundary.test.ts` 用預設並行（4 個 worker）跑一次，看每條測試的耗時（負載平均約 8～12）。下面這些都是在性質裡每個案例重建一整局。這次踩點的測試改前單獨跑約 26 秒，加壓後變成 78 秒；照這個倍率，並行時超過約 10 秒的都可能在負載高時碰到 30 秒的時限。

高風險（並行時 20 秒以上）：

| 檔案:行 | 並行時耗時 | numRuns | 每個案例建的局 |
| --- | --- | --- | --- |
| `engine/tests/boundary/M4-auction-fuzz.boundary.test.ts:64` | 30.1 秒（已經到時限邊緣） | 40 | `makeBodyGame`（第 19 行的輔助函式），另外最多走 60 步 |
| `engine/tests/boundary/M5-idol.boundary.test.ts:136` | 27.7 秒 | 80 | `fresh()` |
| `engine/tests/boundary/m2-meters-ai.boundary.test.ts:147` | 每種量表各一條，20.1～26.5 秒 | 40 | `fresh()` = `makeCommissionGame()` |
| `engine/tests/boundary/M5-channel-live.boundary.test.ts:371` | 26.2 秒 | 60 | `MEDIA_SETUPS.recorder()` |
| `engine/tests/boundary/M5-home.boundary.test.ts:182` | 24.1 秒 | 25 | 每個案例一局，加最多 60 步 |
| `engine/tests/boundary/ai-tasks-2.5-effects.boundary.test.ts:410` | 23.1 秒 | 40 | `fresh()` = `makeCityGame()` |
| `engine/tests/boundary/M5-idol.boundary.test.ts:86` | 22.3 秒 | 60 | `fresh()` |
| `engine/tests/features/M2-roster.boundary.test.ts:87` | 20.0 秒 | 60 | `setup()` = `makeCityGame()` |

中風險（並行時 10～20 秒）：

- `engine/tests/boundary/M4-contract-props.boundary.test.ts:19`：19.8 秒，40 次 `makeBodyGame`。
- `engine/tests/boundary/m2-meters-ai.boundary.test.ts:165`：每種量表各一條，16.8～19.1 秒，30 次 `fresh()`。
- `engine/tests/boundary/M5-home.boundary.test.ts:297`：19.0 秒，20 次 `boxGame()`。
- `engine/tests/boundary/ai-tasks-2.5-effects.boundary.test.ts`「AI 的三條路：任意 1～6 筆……」：17.4 秒。
- `engine/tests/boundary/M5-social.boundary.test.ts:180`：17.3 秒。
- `engine/tests/boundary/ai-tasks-2.5-effects.boundary.test.ts:437`：17.0 秒，60 次 `makeCityGame`。
- `engine/tests/boundary/M5-world-ranges.boundary.test.ts:128`：16.0 秒，20 次。
- `engine/tests/features/M2-transit.boundary.test.ts:83`：15.9 秒，40 次 `makeCityGame({ seed })`。
- `engine/tests/boundary/m2-meters-ai.boundary.test.ts:132`：15.2 秒，40 次 `fresh()`。
- `engine/tests/features/M3-fixer.boundary.test.ts:87`：15.2 秒，20 次 `setup()` = `makeNetCommissionGame()`。
- `engine/tests/boundary/M5-media-uses.boundary.test.ts:198`：14.5 秒，25 次。

建議的通用改法：

- 種子不影響局面的，世界建一次，每個案例從 `clone(state)` 開始（或用 `replaceInPlace` 換回）。
- 種子會影響局面的，照這張單的做法共用 `Game`、用 `newGame({ seed })` 重開，再加一條和原本建局函式逐欄比對的守門測試。

更根本的做法是在 testkit 提供一個共用核心的建局函式（例如 `makeCommissionGame` 接受既有的 `Game`），但那要改 `engine/src/testkit`，不在這張單的範圍。

## 順帶發現（和這張單無關，沒有改）

- `engine/tests/boundary/ai-battle-end.boundary.test.ts` 的兩條（「邊：0、1、60（剛好）全給……」和「性質：任何拍數，收到的拍數 ≤ 61……」）每次跑都失敗，和負載無關：`TypeError: Cannot read properties of undefined (reading 'hooks')`，位置在 `engine/src/shell/ai/net.ts:131` 的 `narrateNetOf`，由 `engine/src/shell/battle.ts:86` 的 `aiInput` 呼叫。
- 0cv（`7ee1c7c`）讓戰鬥寫正文的 `aiInput` 開始讀 `k.hooks`，但這個測試的 `inputFor` 傳給 `aiInput` 的內容裡沒有 `k`。看起來是測試沒有跟著 0cv 更新，或 `aiInput` 需要在沒有 `k` 時退回空的網內框架。需要另開一張單判斷。

## 不變式

無。

## 改動的檔案

- `engine/tests/features/M2-scout.boundary.test.ts`（只改這個檔）
