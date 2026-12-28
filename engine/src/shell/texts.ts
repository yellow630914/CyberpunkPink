// L7 外殼：文字槽的背景執行（dev/work/M5-core-ai.md；dev/adr/0020 第十一節；AI_TASKS 2.4～2.6 節）。
//
// 報告帶的 texts 代辦（或 Game.fillTexts）請外殼替某一格重寫字：AI 開著而且這一槽沒被設定關掉時，背景跑通用的任務 text；回來之後呼叫文字槽的 apply 拿變更，
// 用一份 system 的報告（action: text.fill）提交。執行的規矩（排隊、留著、丟掉、數字的比對、探針）在共用的執行器 shell/filler.ts。
//
// 散文槽（文字槽寫了 narrate；dev/adr/0027 第三節）：不跑 text，改跑寫正文（narrate）的那個模式——input 的 context 當 <report>、results 是空的、
// 字數上限是 limits.text.max（超過算驗證不過，會重試）；寫正文被設定關掉時散文槽也不寫。交回來的正文當成 { text } 交給 apply。
// 散文槽不比對名字（寫正文本來就照報告寫人；和一般的正文同一條規矩）。
//
// - limits 可以是照狀態與 ref 算的函式（limitsOf）：算不出來或格式不對，這一格當現在寫不了（探針 text.skip，reason bad_limits）。

import type { GameState, ReportText } from '../core/types'
import type { TextOut, TextSlotDef } from '../core/action/texts'
import { TEXT_FILL_ACTION, limitsOf, proseLimitsOk, textChangeProblems } from '../core/action/texts'
import { guardHooks } from '../core/state/commit'
import { clone } from '../core/util/clone'
import { PLAIN_NAMES } from '../features/social'
import type { FillHost, FillJob, FillKind, FillRef, FillSkip } from './filler'
import { Filler } from './filler'
import type { AiSettings } from './ai/settings'
import { textOn } from './ai/settings'
import type { TextInput } from './ai/textTask'
import { TEXT_TASK } from './ai/textTask'
import type { NarrateInput, NarrateOutput } from './ai/freeAction'

/** Game 交給文字槽執行器的東西（和填表共用同一份）。 */
export type TextHost = FillHost
/** 為什麼沒有寫回（探針 text.skip、text.drop、text.reject 的 reason）。 */
export type TextSkip = FillSkip

/** 散文槽走的任務。 */
export const PROSE_TASK = 'narrate'

const inputOf = (host: FillHost, def: TextSlotDef, ref: string): { context: Record<string, unknown>; names: string[] } | null => def.input(host.state, ref)

/** 文字槽的接法（給共用的執行器）。 */
export const TEXT_KIND: FillKind<TextSlotDef> = {
  prefix: 'text', key: 'slot', source: 'shell/texts', action: TEXT_FILL_ACTION,
  def: (k, id) => k.texts.get(id),
  on: (settings: AiSettings, d) => settings.ai && textOn(settings, d.id) && (d.narrate === undefined || settings.narrate),
  prepare(host, def, ref): FillJob | { skip: FillSkip; error?: string } {
    const state: GameState = host.state
    let inp: ReturnType<typeof inputOf>
    try {
      inp = inputOf(host, def, ref)
    } catch (e) {
      return { skip: 'gone', error: (e as Error)?.message ?? String(e) }
    }
    if (!inp) return { skip: 'gone' }
    // 這一格現在的限制（limits 可以是照狀態算的函式）：算不出來或格式不對，這一格現在寫不了
    let limits: ReturnType<typeof limitsOf>
    try {
      limits = guardHooks(host.k, state, 'text.limits', () => limitsOf(def, state, ref))
    } catch (e) {
      return { skip: 'bad_limits', error: (e as Error)?.message ?? String(e) }
    }
    const adult = def.adult?.(state, ref) === true
    if (def.narrate) {
      if (!proseLimitsOk(limits)) return { skip: 'bad_limits', error: `文字槽 ${def.id}：散文槽的 limits 只能有一欄 text，而且不能有 lines` }
      // at：這一格寫的那一份報告（reportProse 的 ref 是報告的 id）；前文只到它之前（r54 R1-3）
      const input: NarrateInput = { mode: def.narrate.mode, report: clone(inp.context), results: [], max: limits.text!.max, at: ref }
      return { task: PROSE_TASK, input, adult }
    }
    const input: TextInput = {
      slot: def.id, describe: def.describe, limits: clone(limits), context: clone(inp.context), names: [...inp.names],
      // 名字就是平常說話的字詞的（「大家」）不拿來擋：寫到「大家」多半不是在說他
      roster: Object.values(state.actors).map((a) => a.name).filter((n) => !PLAIN_NAMES.has(n)),
    }
    return { task: TEXT_TASK, input, adult }
  },
  alive: (host, def, ref) => inputOf(host, def, ref) !== null,
  value: (def, out) => {
    if (!def.narrate) return out as TextOut
    const text = (out as NarrateOutput).text
    return typeof text === 'string' && text !== '' ? ({ text } satisfies TextOut) : null
  },
  apply: (state, def, ref, value) => def.apply(state, ref, value as TextOut),
  problems: textChangeProblems,
  numbers: () => false,
  // 散文槽（寫正文的那一種）即時追蹤：日誌那一條的正文一段一段進來，思考跟著存（M7-live-text）
  live: (d) => d.narrate !== undefined,
}

export class TextFiller {
  private filler: Filler<TextSlotDef>

  constructor(host: TextHost) {
    this.filler = new Filler(host, TEXT_KIND)
  }

  /** 還在跑的任務數（測試與畫面看）。 */
  get pending(): number {
    return this.filler.pending
  }

  /** 全部背景的任務都結束了（含排著的）。永遠不丟錯。 */
  idle(): Promise<void> {
    return this.filler.idle()
  }

  /** 還沒寫完的格子的 ref（Filler.refs；整理日誌時先不封存）。 */
  refs(): string[] {
    return this.filler.refs()
  }

  /**
   * 請外殼替這些格子寫字。how：report 是報告的代辦（正在跑的格子排成「跑完再跑一次」）、screen 是 Game.fillTexts（正在跑或排著的就不再排）。
   * 同步標好「在跑」，所以連叫兩次只跑一次。
   */
  request(texts: readonly ReportText[], how: 'report' | 'screen'): void {
    const list = (Array.isArray(texts) ? texts : []).map((t): FillRef | { bad: unknown } => (t && typeof t.slot === 'string' && typeof t.ref === 'string' ? { id: t.slot, ref: t.ref } : { bad: t }))
    this.filler.request(list, how)
  }

  /** 回退、讀檔、開新局、關掉 AI：還在跑的取消、排著的與留著的丟掉。 */
  drop(): void {
    this.filler.drop()
  }

  /** 報告帶的 rewind 做完之後：只取消那一格已經不在了（被收回的報告）的；還在的照常寫完（Filler.dropRetracted）。 */
  dropRetracted(): void {
    this.filler.dropRetracted()
  }

  /** 最新一條鏈不跑了：把留著的結果套上去（Game 在每次通知畫面時呼叫）。 */
  flush(): void {
    this.filler.flush()
  }
}
