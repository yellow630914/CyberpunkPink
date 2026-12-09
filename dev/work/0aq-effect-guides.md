# 0aq-effect-guides：L6 功能的效果補上寫法（EffectDef.guide）

- 交給：**cpp-feature**（sonnet 可以做）。
- 目標：每一種 AI 可以用的效果都在註冊時寫 `guide`（中文名字與每一個欄位的白話說明），算回報（reward）的輸出那一句才列得出每一種的寫法（待修 #23）。
- 規格出處：dev/adr/0087 第一、二節；dev/work/0aq-ai-quality.md 第 1 節。只讀這兩份與下面列的檔案。
- 可以改的路徑：下表的檔案（只在效果註冊的那一筆加 `guide`，不改 validate、clamp、toChanges、describe）；把 `engine/tests/pending/0aq-effect-guides.test.ts` 搬到 `engine/tests/features/0aq-effect-guides.test.ts`。
- 可以用的介面：`EffectGuide`（`engine/src/core/rules/effects.ts`：`{ name: string; fields: Record<string, string> }`）。照著寫的例子：`engine/src/core/rules/coreEffects.ts`（cash、time、flag、item）、`buzz.ts`、`district.ts`、`meters.ts` 的 `meterGuide`。
- 不可以做的事：改核心、外殼、資料、提示詞；改任何效果的行為；把效果的 `ai` 開關打開或關掉；寫英文的名字。

## 要補的效果（`engine/tests/pending/0aq-effect-guides.test.ts` 第一條會列出還沒寫的）

| 效果 | 功能 | 檔案（找 `kind: '<效果>'` 那一筆註冊） |
|---|---|---|
| hp、load、sink、afterglow | character | `engine/src/features/character/effects.ts`（`toDef` 從 `TrackSpec` 產生：在 TrackSpec 加名字與欄位，或 toDef 裡照 spec 組） |
| xp | abilities | `engine/src/features/abilities/xp.ts` |
| owed_to_pc、owed | favors | `engine/src/features/favors/index.ts` |
| move | world | `engine/src/features/world/index.ts` |
| rumor | director | `engine/src/features/director/rumor.ts` |
| bridge、tendency | lewd | `engine/src/features/lewd/index.ts` |
| relation_tag | npcs | `engine/src/features/npcs/rel.ts` |
| memory | npcs | `engine/src/features/npcs/memory.ts` |
| meet、npc_known | npcs | `engine/src/features/npcs/index.ts` |
| roster_add | roster | `engine/src/features/roster/index.ts` |
| bill、grace | bills | `engine/src/features/bills/index.ts` |
| commission_link | commission | `engine/src/features/commission/link.ts` |
| record_leak | medical | `engine/src/features/medical/leak.ts` |
| condition | condition | `engine/src/features/condition/effect.ts` |
| footage | media | `engine/src/features/media/effects.ts`（或 grep） |
| heat、highlight | live | `engine/src/features/live/`（grep `'heat'`、`'highlight'`） |

## 寫法

- `name`：中文，最多 12 個字（例：生命、感載、親密度、旗標）。
- `fields`：只列 AI 交的時候要寫的欄位（看那一筆的 `validate` 收哪些鍵；內部記號如 `adjusted`、`final` 不列，`from` 不列）。每一條 1～60 個字，寫「是什麼、什麼格式、必填或選填」。人寫「人的 id（必填）」、勢力寫「勢力的 id（必填）」、數量寫「整數，正的加、負的減」，和量表一致。
- 例：`guide: { name: '生命', fields: { amount: '整數，正的回復、負的受傷' } }`。

## 驗收測試

- `engine/tests/pending/0aq-effect-guides.test.ts`（四條）：每一筆都有名字與欄位；名字中文、≤12 字；欄位說明 1～60 字、不寫 from；說明裡的欄位 validate 不會說「沒有這個欄位」；輸出那一句的種類表每一行都是「kind（名字）：欄位 說明」。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts 0aq-effect-guides`。

## 完成時回報

- 改了哪些檔、每一種寫的名字與欄位（列一張表）、測試結果、拿不準的欄位（例：某個效果的欄位 AI 寫了也會被擋）。
