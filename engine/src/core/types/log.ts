// L0 型別：日誌的封存（ES；M7-log-memory；dev/adr/0034；GAME_DESIGN 第 9 節「日誌的封存」）。
//
// 完整的報告只留最近幾則（Game 的 logKeep，預設 200）；更舊的整理成一筆精簡的紀錄放在 state.logArchive。
// 一筆封存的紀錄只留給玩家看的東西：時間、地點、簡述、玩家寫的那一句、AI 寫的正文與思考、用掉的 token；
// 隊伍快照、經過的拍子、變更都拿掉（那些已經套用在狀態裡了）。

import type { ReportId } from './ids'
import type { ReportKind, ReportLocation, ReportThinking } from './report'
import type { GameTime } from './time'

/**
 * token 用量（一則報告的 AI 請求合計）。四種分開記，和用量統計（PROMPTS 2.11）同一個算法：input 是沒有命中快取的輸入。
 * 這是存檔裡的「日誌與封存」的合計；完整的統計（每一次請求一筆）照舊在瀏覽器（studio/prompts/usage.ts），封存碰不到它。
 */
export interface TokenTally {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

/** 封存的一則：照原報告的 id。欄位都是從原報告照抄（AI 寫的字原樣留，不篩選）。 */
export interface LogArchiveEntry {
  id: ReportId
  kind: ReportKind
  /** 原報告的 action（畫面照它分類、篩選，和現在的日誌一樣） */
  action?: string
  time: { start: GameTime; end: GameTime }
  location: ReportLocation
  /** 原報告的 outcome.summary */
  summary: string
  /** 玩家這一回合寫的原文（有才有） */
  input?: string
  /** 原報告的任務鏈 id（插圖的鍵要用：reportStamp 讀 time、action、input、chain） */
  chain?: string
  /** AI 寫的正文（寫過才有） */
  text?: string
  /** 正文沒過格式檢查的原因（跟著 text；ReportNarration.unchecked） */
  unchecked?: string[]
  /** 這一段正文也代表的報告的 id（跟著 text；ReportNarration.covers 的 reports，0cw 開場白）：封存的畫面在這一則有正文時不另列它們 */
  covers?: ReportId[]
  /** 模型的思考（ReportNarration.thinking；有才有） */
  thinking?: ReportThinking
  /** 這一則用掉的 token（ReportNarration.usage；有才有） */
  usage?: TokenTally
  /** 原報告是成人場景（畫面的評級與插圖照它） */
  adult?: true
  /** 原報告是被收回的經歷（或封存之後才因為回到快照而被收回） */
  retracted?: true
}

/** state.logArchive：封存的紀錄（舊到新）與它們用掉的 token 的合計。 */
export interface LogArchive {
  entries: LogArchiveEntry[]
  /**
   * 封存進來的每一則的 usage 加起來。封存只是把用量從日誌搬到這裡，「日誌＋封存」的合計不變（logUsage）；
   * 回退撤銷的那幾筆連同用量一起拿掉（和沒封存的報告一樣），回到快照收回的照舊算。完整的帳（失敗的請求、背景沒寫回去的）在瀏覽器的用量統計
   */
  usage: TokenTally
  /** 只有快照存成的文字裡有（entries 是空的）：那一刻封存到第幾筆（core/state/archive.ts 的 holdArchive） */
  held?: number
}
