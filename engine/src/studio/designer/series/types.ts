// 系列設計師的 studio 那一半（dev/adr/0141；規格 dev/work/quest-designer-v2.md 第 3.7～3.9 與第 4 節）：大綱的修改、哪些要重寫、分批、接線、整組檢查、錯誤分回哪一件。
// 分層同 studio/designer 的其他檔：只 import core 與 shell，不碰瀏覽器。
// 這個檔只有型別（介面，SD-4 定的）；函式是 SD-6：catalog、plan、run、assemble、check、draft，從 ./index.ts 匯出。
//
// 稿和接線分開存：稿裡只有大綱的代號（key）與內容，id、旗標、條件都在 assembleSeries 才算。所以調先後、改門檻、刪一件都不會讓別件的稿壞掉。

import type { ContentEntry, GameState } from '../../../core'
import type { Game } from '../../../shell'
import type { AiErrorKind } from '../../../shell/ai/provider'
import type { DesignerStage } from '../../../shell/ai/questDesigner'
import type { SeriesCatalog, SeriesEventDraft, SeriesPerson, SeriesPlan, SeriesPlanItem, SeriesSettings } from '../../../shell/ai/seriesDesigner'
import type { UsageRecord } from '../../prompts/usage'
import type { WorldContext, WorldProblem, WorldView } from '../../world/types'
import type { DesignerOutcome, QuestDesign } from '../types'

/** 每一件最多自動回送幾次（整組檢查之後）。 */
export const SERIES_FEEDBACK_MAX = 1
/** 接在事件後面、不分成功失敗的：前一件沒答過時，好感到「自己的門檻＋這麼多」也算數；沒寫門檻的用 SERIES_SKIP_AFFINITY。 */
export const SERIES_SKIP_EXTRA = 20
export const SERIES_SKIP_AFFINITY = 40
/** 系列的事件在隨機池裡的權重（玩家選了「做別的」之後，保底已經用掉，靠它再遇到）。 */
export const SERIES_EVENT_WEIGHT = 100

/** 為什麼建議重寫：item 這一件的標題、說明、地點、時機或人改過；person 人物改過；before 它接著的任務重寫過。只是建議，稿照樣能用。 */
export type SeriesStale = 'item' | 'person' | 'before'

/** 沒用到的稿（整份大綱重寫之後代號對不上的），可以拖回去（restoreDraft）。 */
export type SeriesUnused = { item: SeriesPlanItem } & ({ kind: 'quest'; draft: QuestDesign } | { kind: 'event'; draft: SeriesEventDraft })

/** 放進世界包的 id：系列一筆、每一件一筆、照線索遇到的事件另外一筆線索。放過就留著，再放一次是更新同一筆。 */
export interface SeriesIds {
  series: string
  items: Record<string, string>
  leads: Record<string, string>
}

/** 整組檢查的一條，分到哪一件。 */
export interface SeriesProblem {
  problem: WorldProblem
  /** 大綱的 key；null 是整個系列的（系列那一筆、程式寫的欄位），不回送 */
  key: string | null
  /** 回送給 AI 的一句 */
  line: string
  /** 給玩家看的一句：標題與中文欄位名，不出現 key 與英文欄位 */
  shown: string
}

/** 一個系列的全部狀態（純資料，可以 JSON 化；函式都回新的一份，不改傳進來的）。每一格的 key 都是大綱的 key。 */
export interface SeriesDesign {
  settings: SeriesSettings
  catalog: SeriesCatalog
  /** 新的人物（SD-8）；用世界裡的人是 null */
  person: SeriesPerson | null
  plan: SeriesPlan | null
  /** 指到已經有的任務線的那幾件：key → 任務線的 id。不跑 AI、不改那條線 */
  links: Record<string, string>
  /** 任務的稿：第一版的一份設計（settings、catalog 由系列的換算過去，series 是 seriesBrief） */
  quests: Record<string, QuestDesign>
  events: Record<string, SeriesEventDraft>
  unused: SeriesUnused[]
  /** 建議重寫的理由；沒有的不在裡面 */
  stale: Record<string, SeriesStale[]>
  /** 沒拿到合格的稿的那幾件（一條一句）；大綱那一步的在 planErrors */
  errors: Record<string, string[]>
  planErrors: string[]
  /** 整組檢查的結果（錯誤與警告都在）；還沒檢查或稿改過是空的 */
  problems: SeriesProblem[]
  /** 現在這一份稿在整組檢查之後回送了幾次；換上新的稿（重寫、玩家改過）就歸零 */
  feedback: Record<string, number>
  /** 放進世界包過才有 */
  ids: SeriesIds | null
  outcome: DesignerOutcome
  error?: { kind: AiErrorKind; message: string; details: string[] }
  records: UsageRecord[]
}

/** 一件現在是什麼樣子（畫面的卡片）：link 指到已經有的任務線；todo 還沒寫；partial 任務寫到一半；done 有稿；failed 這一次沒拿到。 */
export type SeriesItemStatus = 'link' | 'todo' | 'partial' | 'done' | 'failed'

/** 玩家改大綱的一步。after、on、affinity 改了不用重寫；標題、說明、地點、時機、人改了只有那一件標 item。 */
export type SeriesPlanEdit =
  | { op: 'meta'; title?: string; summary?: string }
  | { op: 'item'; key: string; patch: Partial<Omit<SeriesPlanItem, 'key' | 'kind'>> }
  /** 刪一件：接在它後面的改接在它前面那幾件（它的 after）；沒有前面的變成一開始就能遇到、on 改成 any。它的稿收進 unused */
  | { op: 'remove'; key: string }
  /** 加一件（插在第幾個；沒寫是最後）。key 撞到就不加 */
  | { op: 'add'; item: SeriesPlanItem; at?: number }
  /** 把一件任務指到已經有的任務線；null 是取消（變回要寫的一件） */
  | { op: 'link'; key: string; quest: string | null }

export interface SeriesRunOpts {
  signal?: AbortSignal
  save?: string
  /** 每寫好一件（任務的每一階段、每一批事件）就交一份目前的稿 */
  onDraft?: (d: SeriesDesign) => void
  /** 每一次送出前通知。quest 只有正在寫任務時才有：第一版的哪一階段、第幾批（介面寫「正在寫任務點（第 2／3 批）」） */
  onProgress?: (p: {
    step: 'plan' | 'quest' | 'events'; keys: string[]; done: number; total: number; feedback: boolean
    quest?: { stage: DesignerStage; batch: number; batches: number }
  }) => void
}

/** 要放進世界包的一筆。key 是大綱的哪一件；系列那一筆是 null */
export interface SeriesPackEntry { kind: 'series' | 'quest' | 'event' | 'lead'; key: string | null; entry: ContentEntry }

/** 系列那一半的函式（從 studio/designer/series/index.ts 匯出，照這個樣子）。都不丟錯、不改傳進來的。 */
export interface SeriesDesigner {
  /** 切目錄：第一版的 designerCatalog（點名主要人物）加路數與起始裝備候選 */
  seriesCatalog(view: WorldView, settings: SeriesSettings, state?: GameState | null): SeriesCatalog
  startSeries(view: WorldView, settings: SeriesSettings, state?: GameState | null): SeriesDesign
  /** 跑大綱。已經有稿時代號與種類對得上的留著，對不上的收進 unused */
  runSeriesPlan(game: Game, design: SeriesDesign, o?: SeriesRunOpts): Promise<SeriesDesign>
  editPlan(design: SeriesDesign, edit: SeriesPlanEdit): SeriesDesign
  /** 大綱本身的問題（checkSeriesPlan 的同一套，玩家改過之後再驗；一條一句），加上接不起來的：線索接在已經有的任務線後面、接在沒有失敗結局的任務或沒有檢定的事件的失敗之後。給玩家看的：寫標題與中文欄位名；件數只看整個系列的上限 */
  planProblems(design: SeriesDesign): string[]
  itemStatus(design: SeriesDesign, key: string): SeriesItemStatus
  /** 還沒寫好的，照大綱的順序：任務在前、事件在後（事件要看任務的結局）。重寫沒成功、原本的稿還在的不算 */
  pendingItems(design: SeriesDesign): string[]
  /** 寫這幾件（沒給是還沒寫好的全部）：任務一條一條照第一版的三個階段，事件每批最多 3 件。停在失敗的那一件，之前的都留著；再跑一次從那裡接 */
  runItems(game: Game, ctx: WorldContext, packId: string, design: SeriesDesign, keys?: readonly string[], o?: SeriesRunOpts): Promise<SeriesDesign>
  /** 玩家改了一件的稿：換上去，不跑 AI；那一件的建議重寫拿掉 */
  editItem(design: SeriesDesign, key: string, draft: QuestDesign | SeriesEventDraft): SeriesDesign
  /** 把沒用到的稿放回某一件（種類要一樣；那一件原本的稿換到沒用到的那一堆） */
  restoreDraft(design: SeriesDesign, index: number, key: string): SeriesDesign
  /** 接線：系列、任務、事件、線索各一筆或多筆。還沒寫好的那幾件不在裡面。ids 有就沿用；回傳的 ids 只有還在大綱裡的，design.ids 有、這裡沒有的就是上次放過、現在刪掉的 */
  assembleSeries(view: WorldView, design: SeriesDesign): { ids: SeriesIds; entries: SeriesPackEntry[] }
  /** 組起來疊上世界整組檢查，錯誤分回哪一件（填 problems） */
  checkSeries(ctx: WorldContext, packId: string, design: SeriesDesign): SeriesDesign
  /** 整組檢查，有錯的那幾件各回送一次（SERIES_FEEDBACK_MAX），再檢查。玩家按「請 AI 再修一次」時先把 feedback 清空再呼叫 */
  runSeriesFix(game: Game, ctx: WorldContext, packId: string, design: SeriesDesign, o?: SeriesRunOpts): Promise<SeriesDesign>
  /** 草稿：目錄、請求紀錄、錯誤的技術細節不存，讀回來照現在的世界重切；讀不懂是 null */
  packSeries(design: SeriesDesign): unknown
  unpackSeries(view: WorldView, raw: unknown, state?: GameState | null): SeriesDesign | null
}
