# M7-log-memory（總指揮 2026-12-05；M7-plan 9.32 ES、ET，使用者照建議）

- 交給：cpp-architect（引擎部分，**已做**）；介面部分（第四、五節）給 cpp-ui，另派一張（建議和 9.34 EZ「一次畫幾則／每次加幾則」放進設定合在同一張）。
- 目標：存檔只完整保留最近 N 則日誌、更舊的封存成精簡紀錄（ES）；共同記憶合併時 AI 在背景寫一句摘要（ET）。
- 規格出處：docs/GAME_DESIGN.md 第 9 節（`narration.usage`、「日誌的封存」）；docs/systems/NPC_SYSTEM.md 8.3 節；docs/plan/AI_TASKS.md 4.4、4.7 節；docs/systems/PROMPTS.md 5.8 節 `memory_merge`；dev/adr/0034。
- 可以改的路徑（引擎部分）：`engine/src/core/`、`engine/src/shell/`、`engine/src/features/npcs/`、`engine/src/features/social/`、`engine/data/prompts/`、`engine/tests/`。**不改 `ui/`**（cpp-ui 的 M7-log-ui 同時在改 LogView 與設定）；不碰 `engine/data/index.ts`（IMP-6）。
- 可以用的介面：見第二節與第四節。
- 驗收測試：`engine/tests/features/M7-log-memory.test.ts`（引擎，36 條，已過）；介面的驗收測試寫在第五節（程式碼，ui/ 這次不能動，由 cpp-ui 放進 `ui/tests/log/M7-log-memory-ui.test.ts`，做之前照預期失敗）。
- 不變式：2050～2063（2064～2069 保留），dev/invariants.md「M7-log-memory」。

## 一、範圍與不做的

- 做：存檔瘦身與封存（ES 的引擎那一半）、報告記 token 用量（封存要用）、合併記憶的 AI 摘要（ET）、填表可以宣告自己的變更（`FormDef.ops`，ET 寫回要用）。
- 不做：介面（封存的檢視、設定頁、用量顯示）；遊玩中自動整理（見 ADR 0034 第一節，先把畫面的位置切片改掉才能開）；舊存檔的遷移與測試（使用者 2026-12-05：匯入與白箱做完前不考慮舊存檔；第 5 版 → 第 6 版的遷移只是補一份空的封存，已寫，留著）。

## 二、做了什麼（引擎）

### ES：日誌的封存

- **型別**（`engine/src/core/types/log.ts`）：`TokenTally`、`LogArchiveEntry`、`LogArchive`；`GameState.logArchive`（必有，預設 `{ entries: [], usage: 0×4 }`）；`ReportNarration.usage?: TokenTally`。
- **核心**（`engine/src/core/state/archive.ts`，純函式）：`LOG_KEEP_DEFAULT` 200、`LOG_KEEP_MIN` 50、`LOG_KEEP_MAX` 5000、`ARCHIVE_BATCH` 50、`LOG_CONTEXT_KEEP` 50；`logKeepOf`、`archiveEntryOf`、`archiveKeepIds`、`archiveCandidates`、`archiveReports`、`carryArchive`、`logArchiveOf`、`logArchiveProblems`、`logKeepAnswers`、`logUsage`。token 的小工具在 `core/state/tokens.ts`（避免 import 迴圈）。
- **掛點** `log.keep`（`engine/src/core/state/hooks.ts`）：`{ state } → string[] | void`，功能說「這幾則我還要讀整份」。social 回答（`feedReportIds`：動態牆往回 `feed.days` 天裡沒被收回的報告）。
- **Game**（`engine/src/shell/game.ts`）：`save()` 寫的是整理過的複製（`savedState`），現在的狀態不動；`logKeep`、`setLogKeep`、`archiveLog`、`logArchive`、`logUsage`；回退、重試、回到快照時 `carryArchive`；外殼的保護名單 `archiveProtect`；整理擋住的情況 `archiveBlock`；探針 `log.archive`（`{ where, archived, kept, total }`）、`log.archive_skip`（`{ where, error }`）。
- **插圖**（`engine/src/shell/image/images.ts`）：`sceneKey` 報告不在時照封存的那一筆算；`pendingReports()`（還沒結束的插圖工作的報告 id，保護用）。
- **存檔**（`engine/src/shell/save.ts`）：`SAVE_VERSION`／`STATE_VERSION` 6；`validateState` 驗 `logArchive`。

### 報告記用量（`narration.usage`）

- `usageOfAttempts`（`engine/src/shell/ai/tasks.ts`）：一步每一次嘗試的用量加起來。
- 任務鏈套用時記套用之前每一步的；寫正文挪到後面的，寫完 Game 往上加（`narration` 變更的 usage 是加，不是換）；續寫、從報告重寫照樣加；填表與文字槽寫回的那一份 system 報告帶這一次的用量（`engine/src/shell/filler.ts`）。AI 全關時報告沒有這個鍵。

### ET：合併記憶的 AI 摘要

- `engine/src/features/npcs/memory.ts`：合併照舊（`compactMemories` 多一個 `onMerge` 回呼）；合併出來的排進 `ext.npcs.merges`（`MemoryMerge { id, texts, who }`，最多 8 筆、每筆最多 20 句）；`report.before` 在這一次會合併時宣告 `{ form: 'memory_merge', ref: 'queue' }`；新變更 `npcs.memory.summary { id, text }`（原樣寫回、離開佇列）；`editMemory` 改字、刪掉時離開佇列；`npcs.memory.keep` 帶 `merges`。
- `engine/src/features/npcs/ai.ts`：表 `memory_merge`（on_demand、S、`submit_memory_summary`；輸入只有 `<merged>`、`<people>`；`fallback` 是 null；`refine` 擋同一筆寫兩次；`ops: ['npcs.memory.summary']`）。
- `engine/src/core/action/forms.ts`：`FormDef.ops`（只能是自己的變更，`define` 時檢查）；`formChangeProblems(changes, ops)`。
- 預設資料：`engine/data/prompts/tasks/memory_merge.json`、`engine/data/prompts/samples/memory_merge.json`（兩組），登記在 `engine/data/prompts/index.ts`。

### 順手修的舊測試（不是這張單造成的紅燈）

M7-live-text（寫正文挪到套用之後）與 EP (c)（沒過格式檢查照存）之後沒跟著改的三條，在改這張單之前的版本就紅（另開工作樹確認過）：

- `engine/tests/core/shell-m2.test.ts`「FakeProvider 的對抗模式……」：寫了 HP 數字的正文現在照存、標 `unchecked`（`UNCHECKED_STATUS_BAR`），`textStatus` 是 done。
- `engine/tests/boundary/M6-ai-adversarial.boundary.test.ts` 兩條十種對抗模式與「少交 `<covered>`」：先 `await g.textIdle()` 再看寫正文那一步；寫正文那一步失敗是允許的（結果已經套用，正文留著等重寫）。
- `engine/tests/boundary/decisions-1122.boundary.test.ts`「擋下」十五條：EP (c) 之後擋下是「照存、標 unchecked」，改成驗 `unchecked` 有字、放行的沒有。

這張單造成、跟著改的：

- `engine/tests/boundary/combat-battle.boundary.test.ts`、`engine/tests/boundary/ai-battle-end.boundary.test.ts` 的「結算的結果和 AI 關閉時一模一樣」：比較前多拿掉 `narration.usage`（問了 AI 才有的紀錄，不是結算的結果）與 `narration.unchecked`（跟著正文，EP (c)；ai-battle-end 的性質測試偶爾抽到才紅）。
- `engine/tests/core/save.test.ts`、`meters.test.ts`、`M6-fix-core.test.ts` 的存檔版本 6；`engine/tests/core/chain.test.ts` 的 narration 多 `usage`。

## 三、`state.reports` 盤點（誰讀舊報告、封存之後還對不對）

「保護」是封存時不動的（核心 `archiveKeepIds`／外殼 `archiveProtect`／功能 `log.keep`）。

### 核心與外殼

| 讀的地方 | 讀什麼 | 封存之後 |
|---|---|---|
| `shell/ai/promptData.ts` continuity | 最新 50 則沒被收回、非 system、有簡述的；最新一則有正文的 | 保護（核心），整理前後一樣（不變式 2054） |
| `shell/ai/stchat.ts` 酒館模式的對話紀錄 | 最新 50 則有正文的 | 保護（核心） |
| `core/battle/step.ts:212`、`shell/battle.ts:120` | 進行中的戰鬥的每一步 | 保護（`battle.steps`）；戰鬥中也不整理 |
| `core/state/coreChanges.ts` 的 `narration` 變更、`core/action/texts.ts` | 照 id 找要寫回的那一份 | 會寫回的都保護（即時正文、先留著的、續寫中、文字槽與填表的 ref） |
| `shell/image/*`（`findReport`、`sceneKey`、對帳） | 照 id 找 | 還沒結束的工作保護；鍵照封存的那一筆算（不變式 2057）；封存的那一則不能再插圖（`REPORT_MISSING`） |
| `shell/game.ts` 的 `restoreFrom` 對齊、`rewind.keep` 的位置切片 | 快照的報告是現在的開頭一段 | `carryArchive` 先拿掉已封存的，位置對得上（不變式 2053、2055） |
| `shell/game.ts` 重試最新一樓、`textInfo`、`rewriteText` | 最新一條鏈的報告 | 保護（外殼）；封存的那一則 `textInfo` 照舊找不到 |

### 功能（L6）

| 讀的地方 | 讀什麼 | 封存之後 |
|---|---|---|
| channel、bills、tuning、sink、contract、roster、netrun、malware、home（weekly、peopleInstall）、curtain、bodywork、idol weekly、social weekly、character afterglow、security、director | 只讀「最新的那一則」（某種 action 的上一次） | 安全：每一種 action 最新的一則保護（核心） |
| `channel/weekly.ts` lastWeek | 某種 action 最新的一則 | 安全，同上 |
| `social/feed.ts` 動態牆 | 往回 `feed.days` 天的報告 | 保護（`log.keep`；不變式 2059） |
| `media/record.ts` 戰鬥的標記、`curtain/battle.ts` 精彩、`defeat/*` 綁住的人 | 戰鬥的每一步、同一次提交的報告 | 安全：戰鬥中不整理、同一次提交 |
| `idol/hooks.ts` 免費的支持者、`evergleam/trip.ts`、`live/open.ts`（前一份的位置）、`live/ai.ts` | 活動進行中的報告 | 安全：活動進行中不整理 |
| `work/uniform.ts` | 最新的一班 | 安全（每一種 action 最新的） |
| `opinion/refund.ts` | 回到快照時的位置切片 | 安全：`carryArchive` 在 `rewind.keep` 之前 |

### 介面（ui/；這張單沒改，第四節要接）

| 讀的地方 | 封存之後 |
|---|---|
| `ui/src/stores/engine.ts` 的 `log`（`state.reports` 全部轉成紀錄） | 只剩完整的報告；封存的要另外接（第四節第 2 項） |
| `ui/src/stores/engine.ts:1093～1100`（場景）、`1930～1935`（事件選項）、`ui/src/components/contract/HolderPanel.vue:33～36`：「做之前記 `reports.length`，做完 `slice(before)`」 | **現在安全**（遊玩中不整理）；遊玩中整理的那天之前要改成照 id（第四節第 5 項） |
| `engine.ts` 的 `textOf`、`uncheckedOf`、從後往前找的幾處（1910、1975）、照對象找（約 2473）、bodywork 最後一則、輿論戰紀錄（約 3661）、照 id 找（約 3919）、`lib/auctionView.ts`、`lib/afterBattleView.ts`、`useBattle` | 找最新的或照 id 找；封存的那幾則找不到時是 null／空，照舊畫得出來（最新的都保護） |

### 之後的新功能要讀舊報告

1. 只讀「某種 action 的最新一則」：不用做什麼（核心保護）。
2. 要讀一段期間或更舊的：回答掛點 `log.keep`，回傳還要讀整份的報告 id（照 `social/index.ts` 的寫法；純讀、不改狀態，嚴格模式下唯讀）。
3. 只要簡述或正文：讀 `logArchiveOf(state).entries`（欄位見 `LogArchiveEntry`）。

## 四、介面要接的（給 cpp-ui；這張單沒動 `ui/`）

引擎的介面都從 `@engine/src` 匯入：型別 `LogArchive`、`LogArchiveEntry`、`TokenTally`、`LogUsage`，常數 `LOG_KEEP_DEFAULT`、`LOG_KEEP_MIN`、`LOG_KEEP_MAX`，函式 `logKeepOf`。

```ts
game.logKeep: number                 // 現在的設定（預設 200）
game.setLogKeep(n: unknown): number  // 夾在 50～5000，回夾過的值；下一次 save 照新的值整理
game.logArchive(): LogArchive        // { entries（舊到新）, usage }；每次回新的一份
game.logUsage(): LogUsage            // { reports, archived, total }，各是 TokenTally
game.archiveLog(): number            // 馬上整理現在的狀態——平常不要叫（第 5 項做完之前絕對不要）
```

1. **設定「完整保留最近幾則日誌」**：設定「顯示」頁（`ui/src/dialogs/SettingsDialog.vue`），和 M7-log-ui 的「日誌方向」放一起；範圍 50～5000、預設 200，步進建議 50。存在這台機器（和其他設定一樣），**每一次建構 Game 之後**（`build()`：開新局、讀檔重建、換包）都要 `game.setLogKeep(settings.logKeep)` 再設一次，改設定時馬上設。說明一句：「存檔時，比這更舊的紀錄整理成只有文字的精簡紀錄（插圖、續寫不能再用）。」
2. **封存的紀錄**：日誌在「載入更早的紀錄」畫完所有完整的報告之後，最舊那一頭接一段「封存的紀錄（N 則）」，一樣分頁載入，照 `entries` 由新到舊（或照日誌方向）。每一則畫時間、地點（`placeName`）、簡述、玩家那一句、正文（`text`；有 `unchecked` 照 2073 的標記，但沒有「重寫」）、思考（收起來）、成人與收回的標記（和完整的報告同一套樣式）。**不畫**：插圖、續寫、重寫、變更列表、隊伍。過濾和 `log` 一樣照 `action` 拿掉 `game.new`、`ui.money`、`ui.time`、`grid.move`、`text.fill`、`guide.mark`。已經畫過的插圖照舊可以看（`game.images.scenesOf(id)` 對封存的那一則照樣找得到），不能新畫。
3. **用量**：AI 設定（或用量統計那一頁）多一行「本局存檔記得到的用量」：`logUsage().total` 的四種 token；註明完整的帳在用量統計（失敗的請求不在存檔裡）。每一則紀錄的思考區可以選擇顯示那一則的 `narration.usage`（選做）。
4. **合併記憶的摘要**：不用接新東西。記憶清單照舊讀 `memoriesOf`；AI 寫回之後字就換了（`form.fill` 是 system 報告，紀錄裡本來就不畫）。玩家照舊可以用「改寫」（`editMemory`）。選做：記憶那一筆 `merged` 有值而且字還是「合併 N 筆：」開頭時，標「等摘要」。
5. **位置切片改成照 id**（之後要在遊玩中整理才需要；這張單的做法不需要，但建議一起改，風險低）：`stores/engine.ts` 的場景（約 1093～1100）、事件選項（約 1930～1935）與 `components/contract/HolderPanel.vue`（33～36）改成記下「做之前最新一則的 id」，做完取它之後的那幾則（或直接用引擎回傳的 `reports`）。
6. **EZ（9.34 使用者）**：「一次畫幾則／每次加幾則」做成同一頁的兩項，放在第 1 項旁邊（範圍與預設由 cpp-ui 提，暫定 10～200、預設 30）。

## 五、給介面的驗收測試（程式碼；cpp-ui 放進 `ui/tests/log/M7-log-memory-ui.test.ts`）

名字（設定的 `logKeep`、`logPage`、`logMore`，store 的 `logKeepNow`、`archived`、`usage`，`lib/engineView.ts` 的 `archiveRows`，屬性 `data-log-archived`）是建議；改名時測試跟著改，測的行為不能少。做之前照預期失敗。

```ts
// M7-log-memory 的介面：設定「完整保留最近幾則日誌」與一次畫幾則、封存的紀錄、用量、位置切片照 id。
// 引擎的部分見 engine/tests/features/M7-log-memory.test.ts（不變式 2050～2063）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { LogArchiveEntry } from '@engine/src'
import { LOG_KEEP_DEFAULT } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { archiveRows } from '../../src/lib/engineView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const src = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')
const mem = new Map<string, string>()
beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) },
  }
  ;(globalThis as { document?: unknown }).document = { documentElement: { dataset: {} } }
  setActivePinia(createPinia())
})
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; delete (globalThis as { document?: unknown }).document })

const entry = (id: string, extra: Partial<LogArchiveEntry> = {}): LogArchiveEntry => ({
  id, kind: 'action', action: 'free', time: { start: { day: 1, hour: 9, minute: 0 }, end: { day: 1, hour: 10, minute: 0 } },
  location: { district: 'hive' }, summary: `摘要 ${id}`, ...extra,
})

describe('ES 設定：完整保留最近幾則日誌', () => {
  it('預設 200；改了馬上設進引擎（引擎夾在 50～5000）；存在這台機器', async () => {
    const s = useSettings()
    const e = useEngine()
    expect(s.logKeep).toBe(LOG_KEEP_DEFAULT)
    expect(e.logKeepNow()).toBe(200)
    s.logKeep = 30
    await nextTick()
    expect(e.logKeepNow()).toBe(50)
    s.logKeep = 800
    await nextTick()
    expect(e.logKeepNow()).toBe(800)
    expect([...mem.values()].join('')).toContain('800')
  })
  it('重建 Game（讀檔）之後設定照樣在引擎裡', async () => {
    const s = useSettings()
    const e = useEngine()
    s.logKeep = 600
    await nextTick()
    expect(e.load(e.save())).toBeNull()
    expect(e.logKeepNow()).toBe(600)
  })
})

describe('EZ 設定：一次畫幾則、每次加幾則', () => {
  it('預設 30、30；設定「顯示」頁和「完整保留最近幾則日誌」放在一起', () => {
    const s = useSettings()
    expect(s.logPage).toBe(30)
    expect(s.logMore).toBe(30)
    const page = src('dialogs/SettingsDialog.vue')
    expect(page).toMatch(/完整保留最近幾則日誌/)
    expect(page).toMatch(/一次畫幾則/)
    expect(page).toMatch(/每次加幾則/)
  })
})

describe('ES 封存的紀錄', () => {
  it('archiveRows：時間、地點、簡述、玩家那一句、正文原樣；標 archived；沒有變更；新的在前', () => {
    const rows = archiveRows([entry('r6'), entry('r7', { input: '我想問路', text: '第一段\n\n第二段' })], () => '蜂巢')
    expect(rows.map((r) => r.id)).toEqual(['r7', 'r6'])
    const row = rows[0]!
    expect(row.archived).toBe(true)
    expect(row.place).toBe('蜂巢')
    expect(JSON.stringify(row)).toContain('摘要 r7')
    expect(JSON.stringify(row)).toContain('我想問路')
    expect(row.prose).toEqual(['第一段', '第二段'])
    expect(row.changes).toEqual([])
  })
  it('archiveRows 的過濾和 log 一樣：game.new、ui.money、ui.time、grid.move、text.fill、guide.mark 不畫', () => {
    const list = [entry('r1', { action: 'game.new', kind: 'system' }), entry('r2'), entry('r3', { action: 'grid.move' }), entry('r4', { action: 'text.fill', kind: 'system' }), entry('r5', { action: 'ui.money' })]
    expect(archiveRows(list, () => '').map((r) => r.id)).toEqual(['r2'])
  })
  it('store 的 archived 讀 game.logArchive()；剛開局是空的', () => {
    const e = useEngine()
    expect(e.archived).toEqual([])
    expect(src('stores/engine.ts')).toMatch(/logArchive\(\)/)
  })
  it('LogView 畫封存的那一段（data-log-archived、「封存的紀錄」）', () => {
    const view = src('components/LogView.vue')
    expect(view).toMatch(/data-log-archived/)
    expect(view).toMatch(/封存的紀錄/)
  })
})

describe('ES 用量', () => {
  it('store 的 usage 讀 game.logUsage()：剛開局四種都是 0', () => {
    const e = useEngine()
    expect(e.usage.total).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })
  })
})

describe('位置切片照 id（之後才能在遊玩中整理）', () => {
  it('stores/engine.ts 與 HolderPanel 不再用「做之前的報告數」切這一次的報告', () => {
    expect(src('stores/engine.ts')).not.toMatch(/reports\.slice\(before\)/)
    expect(src('components/contract/HolderPanel.vue')).not.toMatch(/reports\.slice\(before\)/)
  })
})
```

## 六、要使用者決定的（都照建議先做了）

- **GH. 什麼時候整理**：(a) 只在存檔時（現在；遊玩中的狀態不動，讀檔回來是瘦的）／(b) 遊玩中每走一步就整理。建議 (a)：效果幾乎一樣，(b) 要先改畫面的三處位置切片（第四節第 5 項），而且遊玩中多留的只佔記憶體。
- **GI. 封存留不留模型的思考**：(a) 留（現在；原樣照抄）／(b) 拿掉（存檔更小）。建議 (a)：規格的「思考」在精簡紀錄裡，而且是玩家的東西。
- **GJ. 存檔裡的用量只算寫進報告的**：寫正文失敗、被停掉、背景結果被回退丟掉的請求不在存檔裡；完整的帳照舊在瀏覽器的用量統計。(a) 維持／(b) 存檔另開一份完整的用量帳。建議 (a)。
- **GK. 回退的快照不瘦身**：`state.snapshots` 裡的狀態照原樣存（進副本之前、開打之前那幾份），報告照舊完整。(a) 維持／(b) 快照也瘦身。建議 (a)：快照是回到那一刻要的完整狀態，瘦身要另外證明每個功能的回到快照都不受影響；快照通常只有一兩份。
- **GL. `memory_merge` 的世界書**：系統前段（規則、文風、常駐與觸發的世界書）和所有填表一樣；觸發的條目照被合併的字觸發。(a) 維持／(b) 這張表不帶世界書，只看那幾句。建議 (a)：世界書只給名詞的寫法，不會帶進別的記憶。
- **GM. 等摘要的佇列最多 8 筆**：一次合併出超過 8 筆（例：一次匯入很多記憶）時，擠出去的那幾筆留程式的字、不再問。(a) 維持／(b) 不設上限（一次請求可能很長）。建議 (a)。
- **GN. 摘要去掉頭尾空白**：通用的填表檢查對所有文字欄都這樣做（不是篩選內容）。(a) 維持／(b) 這張表連空白都原樣。建議 (a)。
- **GO. 每一種報告都可以封存**：包括走路（`grid.move`）、背景補字（`text.fill`、`form.fill`）、指南（`guide.mark`）；它們在封存裡照樣有一筆（畫面照 action 過濾）。(a) 維持／(b) 這幾種直接丟掉、不進封存。建議 (a)：有疑慮就留。

## 七、完成筆記（2026-12-05，cpp-architect）

- 引擎部分全部完成；`engine/tests/features/M7-log-memory.test.ts` 36 條通過；相關的 83 個檔案 2,856 條全過（中途紅的舊測試已改，見第二節最後）；`npx tsc --noEmit` 沒有錯；`python3 tools/docs/check.py` 0 個問題。介面順手跑了 `ui/src/stores/saves.test.ts`、`ui/tests/log/M7-log-ui.test.ts`、`ui/src/stores/engine.whitebox.test.ts`（78 條全過）。紅 0。
- 存檔版本升到 6；舊存檔照 N2 不另外處理。
- 文件同步：GAME_DESIGN 第 9 節、NPC_SYSTEM 8.3 節、AI_TASKS 4.4、4.7 節、PROMPTS 5.8 節、DECISIONS、dev/adr/0034、dev/invariants.md。
