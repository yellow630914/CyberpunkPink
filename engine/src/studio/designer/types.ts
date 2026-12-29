// 任務設計師的 studio 那一半（不用工具版；dev/adr/0125；QD-2）：切目錄、組任務線、整條檢查與回送、三個階段的編排。
// 分層：只 import core 與 shell（同 studio 的其他檔）；不碰瀏覽器。
// QD-0 只定了型別與常數；函式是 QD-2（dev/work/QD-2.md），從 ./index.ts 匯出。

import type { ContentEntry } from '../../core'
import type { AiErrorKind } from '../../shell/ai/provider'
import type {
  DesignerCatalog, DesignerNode, DesignerOutline, DesignerSettings, DesignerSlot, DesignerSlotReward, DesignerStage,
} from '../../shell/ai/questDesigner'
import type { UsageRecord } from '../prompts/usage'
import type { WorldProblem } from '../world/types'

/** 整條檢查之後自動回送幾輪（之後交給玩家按「請 AI 再修一次」）。 */
export const DESIGNER_FEEDBACK_MAX = 1
/** 目錄裡敵人、候選物品最多幾筆（敵人先放一般雜兵再截，物品各分類平均；catalog.ts 的 enemyRows、itemRows）。 */
export const DESIGNER_ENEMIES_MAX = 30
export const DESIGNER_ITEMS_MAX = 30
/**
 * 點名的人的介紹最多幾個字（SD-1；拿正式世界量過）：第一位 2,200（最長的內建條目 2,064 字，全文都放得下）；
 * 其他人 900（內建的條目前兩段是外貌與穿著，900 字讓八成的人讀得到個性、想要什麼、怕什麼）。
 */
export const DESIGNER_INTRO_FIRST = 2200
export const DESIGNER_INTRO_REST = 900
/** 點名的人已經有的任務線最多列幾條（正式世界最多的人是 8 條），名稱與摘要各最多幾個字。 */
export const DESIGNER_PERSON_QUESTS = 8
export const DESIGNER_QUEST_LINE = 60
/** 候選物品的分類（v1 不讓 AI 挑零件；dev/work/quest-designer-eval.md 第 2 節）。 */
export const DESIGNER_ITEM_CATEGORIES: readonly string[] = ['consumable', 'misc', 'accessory']

/** 一個階段的狀態：todo 還沒跑；done 有稿；failed 這一次沒拿到合格的稿（errors 有原因）；stale 前面的稿改過，要重跑。 */
export type DesignerStageStatus = 'todo' | 'done' | 'failed' | 'stale'

/** 最後一次跑的結果：unavailable 是 AI 關著或這個任務沒有來源（退路，沒有稿）；cancelled 取消（之前的稿留著）。 */
export type DesignerOutcome = 'none' | 'done' | 'unavailable' | 'failed' | 'cancelled'

/** 整條檢查的一條，歸到哪一階段。 */
export interface DesignerProblem {
  /** 原本的檢查結果（checkEntryInPack 的 self） */
  problem: WorldProblem
  /** 歸到哪一階段（回送給它）；null 是程式寫的欄位（旗標、complete、tags、line）出的錯，只列給玩家看、不回送 */
  stage: DesignerStage | null
  /** 白話的一句（一條一句；任務點寫成大綱的 key；「查不到」後面附目錄裡最像的幾個） */
  line: string
  /** 給玩家看的一句（QD-8）：任務點寫成標題或「第 n 點」、欄位名是中文；不回送給AI（回送用 line） */
  shown: string
}

/** 一次設計的全部狀態（純資料，可以 JSON 化；函式都回新的一份，不改傳進來的）。 */
export interface QuestDesign {
  /** 上次放進世界包的那一筆的 id（v0.1.9 E4）：之後組出來的沿用它，再放一次是更新同一筆。前綴和現在的線的種類對不上就照新的取。沒放過沒有這一格；草稿不存它，讀回來時介面照放過的那一筆補 */
  id?: string
  settings: DesignerSettings
  /** 照玩家選的區切好的目錄（startDesign 切；之後每一階段都用同一份） */
  catalog: DesignerCatalog
  /** 在系列裡的任務線：請求的 <series>（shell 的 seriesBrief；dev/adr/0141）。單獨起草沒有這一格；草稿不存它，系列那邊每次跑之前照最新的大綱放 */
  series?: string
  /** 在系列裡、有別件接在這條任務失敗之後：失敗的結局走不到算錯（沒有這一格只提醒）。和 series 一樣，跑之前才放、草稿不存 */
  needsFail?: boolean
  outline: DesignerOutline | null
  nodes: DesignerNode[] | null
  /** 任務點那一階段跑到一半（分批時前幾批寫好了、後面的還沒）：這一輪寫好的那幾點；接著跑時只送剩下的批。整階段跑完或大綱換了就沒有 */
  partial?: DesignerNode[]
  /** 報酬那一階段列出的結果格（照大綱與任務點算） */
  slots: DesignerSlot[]
  rewards: DesignerSlotReward[] | null
  status: Record<DesignerStage, DesignerStageStatus>
  /** 每一階段最後一次的錯誤（一條一句）：自動重試都沒過的驗證錯誤 */
  errors: Record<DesignerStage, string[]>
  /** 組好的任務線（DATA 第 14 節的一筆）；還沒組是 null */
  quest: ContentEntry | null
  /** 組好之後整條檢查的結果（錯誤與警告都在；警告不回送） */
  problems: DesignerProblem[]
  /** 回送了幾輪（自動的與玩家按的都算） */
  feedback: number
  /** 最後一次跑的結果 */
  outcome: DesignerOutcome
  /** 最後一次失敗的原因（金鑰錯、被拒絕、取消……） */
  error?: { kind: AiErrorKind; message: string; details: string[] }
  /** 失敗的那一階段是哪一種錯（validation、format 的 errors 是要回送的錯誤行；其他種類 errors 只有一句白話，重跑時不當成 previous_error 送） */
  kinds?: Partial<Record<DesignerStage, AiErrorKind>>
  /** 這一次設計累積的請求紀錄（不算試跑）：交給用量統計 */
  records: UsageRecord[]
}

/** 跑的選項。 */
export interface DesignerRunOpts {
  signal?: AbortSignal
  /** 用量紀錄的存檔 id（同 runPromptReview） */
  save?: string
  /** runRest 只跑報酬（任務點一個字都不動） */
  only?: 'rewards'
  /**
   * 重寫（runOutline、runRest）：每一階段的請求附上一版與玩家想怎麼改（原樣送；空的就是單純換一個寫法）。
   * last 是上一版在哪裡；沒給就是傳進來的這一份。沒有這一格是第一次寫。
   */
  rewrite?: { wish: string; last?: Pick<QuestDesign, 'outline' | 'nodes' | 'rewards'> }
  /** 每寫好一段（大綱、一批任務點、報酬）就交一份目前的稿：介面存草稿，關掉頁面也不會丟掉已經寫好的 */
  onDraft?: (d: QuestDesign) => void
  /** 每一次送出前通知（介面顯示「正在寫任務點（第 2／3 批）」） */
  onProgress?: (p: { stage: DesignerStage; batch: number; batches: number; feedback: boolean }) => void
}
