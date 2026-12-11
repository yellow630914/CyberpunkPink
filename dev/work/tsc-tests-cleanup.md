# tsc 測試檔型別錯誤清理

- 做法：在 `engine` 跑 `NODE_OPTIONS=--max-old-space-size=3072 npx tsc --noEmit`，只改測試，不改 `src` 的型別。用最小的改法（`as unknown as`、非空斷言、補 `id` 欄位、刪沒用到的東西），不改測試的意思。
- 起點：33 個錯誤（HEAD 就有）。結束：0 個。
- 沒有發現 `src` 真的有型別問題：每一個都是測試自己的斷言太窄或過期。

## 改的地方

| 檔案 | 錯誤 | 改法 |
|---|---|---|
| `tests/features/0ba-move-lag.test.ts` | TS2352 | `as unknown as` |
| `tests/features/0bh-move-lag-2.test.ts` | TS2352、TS2345、TS2344 | `content.get<never>` 改 `get<QuestEntry>(…)!`（補 `import type { QuestEntry }`）；`as unknown as`；`get<Rec & { id: string; … }>` |
| `tests/features/0br-quest-scene-target.test.ts` | TS2344 | `get<{ id: string; favor?… }>` |
| `tests/features/0bv-start-position.test.ts` | TS2538、TS2322 | `g.state.pc!` |
| `tests/features/0by-quest-text-if.test.ts` | TS6196、TS2352 | 刪沒用到的 `GameState` import；`as unknown as` |
| `tests/features/0ce-summary-sentences.test.ts` | TS2724、TS2571、TS7006 | `PartnerShiftInput` 沒有從 `features/work` 匯出（`partner.ts` 有，index 沒有），改用 `Parameters<typeof partnerShift>[3]`；`resolve` 的第一個參數是 `unknown`，轉成 `Array<{ kind?: string }>` |
| `tests/features/0dc-partner-kit.test.ts` | TS6133 | 沒用到的參數 `g` 改 `_g` |
| `tests/features/0dc-support-pick.test.ts` | TS2322 | `foes: … as never` |
| `tests/features/0ds-whalefall-arrive.test.ts` | TS6133、TS2344 | 刪沒用到的 `sys` 與只給它用的 `Report`、`ReportDraft` import；`get<Rec>` 改 `get<Ent>`（`Ent = Rec & { id: string }`） |
| `tests/features/0fa-lifepath-names.test.ts` | TS2339 | `GameState` 沒有 `log`，轉成 `{ log?: unknown }` 讀（行為不變：讀不到就用整個 state） |
| `tests/features/0g9-amber-table.test.ts` | TS2352 | `as unknown as` |
| `tests/features/M7-ai-wiring-a.test.ts` | TS2339 | strip 的解構參數標明 `{ name?; line?; faces }`（`Job` 的段沒有 `line` 欄位，這行只是把它丟掉） |
| `tests/long/formal-full-game.test.ts` | TS2339 | 兩處 `at?` 的型別補 `where?`、`site?`（628 行那一處需要；268 行同樣的寫法一併補，只是型別放寬） |
| `tests/probe/commission-defeat.probe.test.ts` | TS2344 | `get<{ id: string; suggested?… }>` |
| `tests/shell/0ds-free-move-blocked.test.ts` | TS2344 | `register<Rec & { kind: string }>` |

## 驗證

- tsc：0 個錯誤。
- vitest（我改到的測試）：`tests/features` 那 12 個檔加 `tests/shell/0ds-free-move-blocked.test.ts`，13 檔 168 個測試全過；`tests/probe/commission-defeat.probe.test.ts` 36 個全過。
- `tests/long/formal-full-game.test.ts`（用 `vitest.long.config.ts`）7 個失敗，**不是這次的型別改動造成**（只動了兩個型別標註）：每個出身都斷在「移動到別的區（計程車）」——「沒有去過別的街區的站（去過的：無）」。工作區裡有別人未提交的 `world`、`maps.json` 等改動，疑似和那一批有關，留給改的人看。
