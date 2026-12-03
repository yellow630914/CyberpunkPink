// L7 外殼：文字槽的背景執行（dev/work/M5-core-ai.md；dev/adr/0020 第十一節；AI_TASKS 2.4～2.6 節）。
//
// 報告帶的 texts 代辦（或 Game.fillTexts）請外殼替某一格重寫字：AI 開著而且這一槽沒被設定關掉時，背景跑通用的任務 text；回來之後呼叫文字槽的 apply 拿變更，
// 用一份 system 的報告（action: text.fill）提交：不進回退步數、不推進亂數、不帶觸發點、不算一個回合。失敗不擋人：逾時、驗證不過、被拒絕、AI 關著都是「不寫回」，
// 原本的字留著；背景任務不佔任務鏈列（它不是一條前景的鏈）、不改亂數的游標、不碰回退的堆疊。
//
// - 同一槽同一格同時只跑一個：跑的時候又來一份報告的代辦，排成「跑完再跑一次」（後來的蓋掉排隊的）；Game.fillTexts 對正在跑或排著的格子不再排（「畫面打開時請外殼補字」是補，不是重寫）。
// - 回來時：被活動擋下（k.activity.blockOf 的 commit:text.fill）或那一格不在了（input 回 null）就丟掉；最新一條任務鏈還在跑（commit 會丟錯）就先留著，等下一次畫面更新（Game.notify）再套。
// - apply 回來的變更由外殼再驗一次：只收 ext、actor.ext、narration；整份提交在一次 commitAtomic 裡，前後把狀態裡所有的數字與布林攤平比對（numericDiff），
//   除了流水號與這一份報告自己，一個都不能變；變了整份丟掉、狀態不動、探針記 text.reject。
// - apply 回 []（沒有東西要寫）就直接丟掉（探針 text.drop，reason empty），不提交空報告。
// - limits 可以是照狀態與 ref 算的函式（limitsOf）：算不出來或格式不對，這一格當現在寫不了（探針 text.skip，reason bad_limits）。
// - 回退、讀檔、開新局、關掉 AI 時還在跑的被取消、排著的與留著的丟掉（drop）。

import type { GameState, Report, ReportDraft, ReportText } from '../core/types'
import type { Kernel } from '../core/kernel'
import type { TextOut, TextSlotDef } from '../core/action/texts'
import { TEXT_FILL_ACTION, limitsOf, numericDiff, textChangeProblems } from '../core/action/texts'
import { commitAtomic, guardHooks } from '../core/state/commit'
import { clone } from '../core/util/clone'
import type { AiSettings, ProviderHub } from './ai/settings'
import { textOn } from './ai/settings'
import type { TaskEnv, TaskRegistry } from './ai/tasks'
import { runTask } from './ai/tasks'
import type { TextInput } from './ai/textTask'
import { TEXT_TASK } from './ai/textTask'

/** Game 交給文字槽執行器的東西。 */
export interface TextHost {
  readonly k: Kernel
  readonly state: GameState
  readonly hub: ProviderHub
  readonly tasks: TaskRegistry
  readonly taskEnv: TaskEnv
  settings(): AiSettings
  /** 現在能不能提交一份 text.fill：擋住的原因（活動）；null 是可以 */
  blockOf(doing: string): string | null
  /** 最新一條任務鏈還在跑（這時提交會丟錯，先留著） */
  busy(): boolean
  /** 一份 text.fill 提交成功了：Game 補最新一樓的流水號、通知畫面 */
  filled(reports: Report[], seqBefore: number): void
}

/** 為什麼沒有寫回（探針 text.skip、text.drop、text.reject 的 reason）。 */
export type TextSkip = 'no_slot' | 'off' | 'gone' | 'no_provider' | 'failed' | 'blocked' | 'stale' | 'bad_apply' | 'bad_ops' | 'numbers' | 'rejected' | 'bad_limits' | 'empty'

class NumbersChanged extends Error {
  constructor(public readonly paths: string[]) {
    super(`文字槽的提交動到了數字：${paths.join('、')}`)
  }
}

interface Held {
  def: TextSlotDef
  ref: string
  out: TextOut
  epoch: number
}

const keyOf = (slot: string, ref: string): string => `${slot}\u0000${ref}`

export class TextFiller {
  /** 每次 drop 加一：舊的任務回來時發現換了世代就丟掉 */
  private epoch = 0
  private aborts = new Set<AbortController>()
  private running = new Set<string>()
  private queued = new Map<string, ReportText>()
  private held: Held[] = []
  private jobs = new Set<Promise<void>>()

  constructor(private host: TextHost) {}

  /** 還在跑的任務數（測試與畫面看）。 */
  get pending(): number {
    return this.jobs.size
  }

  /** 全部背景的任務都結束了（含排著的）。永遠不丟錯。 */
  async idle(): Promise<void> {
    while (this.jobs.size > 0) await Promise.allSettled([...this.jobs])
  }

  private probe(type: string, data: Record<string, unknown>): void {
    this.host.k.probe.emit('shell/texts', type, data)
  }

  /**
   * 請外殼替這些格子寫字。how：report 是報告的代辦（正在跑的格子排成「跑完再跑一次」）、screen 是 Game.fillTexts（正在跑或排著的就不再排）。
   * 同步標好「在跑」，所以連叫兩次只跑一次。
   */
  request(texts: readonly ReportText[], how: 'report' | 'screen'): void {
    for (const t of Array.isArray(texts) ? texts : []) {
      // 功能寫壞的代辦（不是 { slot, ref } 兩個字串）：記一筆，不丟錯（報告已經提交了）
      if (!t || typeof t.slot !== 'string' || typeof t.ref !== 'string') { this.probe('text.skip', { texts: t, reason: 'no_slot' satisfies TextSkip }); continue }
      const key = keyOf(t.slot, t.ref)
      const def = this.host.k.texts.get(t.slot)
      if (!def) { this.probe('text.skip', { slot: t.slot, ref: t.ref, reason: 'no_slot' satisfies TextSkip }); continue }
      if (this.running.has(key)) {
        if (how === 'report') this.queued.set(key, t)
        continue
      }
      this.start(key, def, t.ref)
    }
  }

  /** 回退、讀檔、開新局、關掉 AI：還在跑的取消、排著的與留著的丟掉。 */
  drop(): void {
    this.epoch++
    for (const ac of this.aborts) ac.abort()
    this.aborts.clear()
    this.queued.clear()
    this.held = []
  }

  /** 最新一條鏈不跑了：把留著的結果套上去（Game 在每次通知畫面時呼叫）。 */
  flush(): void {
    if (this.held.length === 0 || this.host.busy()) return
    const held = this.held.splice(0)
    for (const h of held) if (h.epoch === this.epoch) this.settle(h.def, h.ref, h.out)
  }

  private start(key: string, def: TextSlotDef, ref: string): void {
    const settings = this.host.settings()
    const state = this.host.state
    if (!settings.ai || !textOn(settings, def.id)) return void this.probe('text.skip', { slot: def.id, ref, reason: 'off' satisfies TextSkip })
    const inp = this.inputOf(def, ref)
    if (!inp) return void this.probe('text.skip', { slot: def.id, ref, reason: 'gone' satisfies TextSkip })
    // 這一格現在的限制（limits 可以是照狀態算的函式）：算不出來或格式不對，這一格現在寫不了
    let limits: ReturnType<typeof limitsOf>
    try {
      limits = guardHooks(this.host.k, state, 'text.limits', () => limitsOf(def, state, ref))
    } catch (e) {
      return void this.probe('text.skip', { slot: def.id, ref, reason: 'bad_limits' satisfies TextSkip, error: (e as Error)?.message ?? String(e) })
    }
    const adult = def.adult?.(state, ref) === true
    if (this.host.hub.resolve(settings, TEXT_TASK, { adult }) === null) return void this.probe('text.skip', { slot: def.id, ref, reason: 'no_provider' satisfies TextSkip })
    const task = this.host.tasks.get(TEXT_TASK)
    if (!task) throw new Error('沒有註冊 text 這個 AI 任務')
    const input: TextInput = {
      slot: def.id, describe: def.describe, limits: clone(limits), context: clone(inp.context), names: [...inp.names],
      roster: Object.values(state.actors).map((a) => a.name),
    }
    const ac = new AbortController()
    const epoch = this.epoch
    this.aborts.add(ac)
    this.running.add(key)
    const job: Promise<void> = (async () => {
      try {
        const out = await runTask(this.host.taskEnv, task, input, { settings, ...(adult ? { adult: true } : {}) }, { signal: ac.signal, softFail: true })
        if (epoch !== this.epoch) return void this.probe('text.drop', { slot: def.id, ref, reason: 'stale' satisfies TextSkip })
        if (out.status !== 'done' || !out.value) return void this.probe('text.skip', { slot: def.id, ref, reason: 'failed' satisfies TextSkip, status: out.status, ...(out.error ? { error: out.error.kind } : {}) })
        if (this.host.busy()) this.held.push({ def, ref, out: out.value as TextOut, epoch })
        else this.settle(def, ref, out.value as TextOut)
      } catch (e) {
        this.probe('text.skip', { slot: def.id, ref, reason: 'failed' satisfies TextSkip, error: (e as Error)?.message ?? String(e) })
      } finally {
        this.aborts.delete(ac)
        this.running.delete(key)
        // 跑的時候又來了一份報告的代辦：跑完再跑一次（在這個任務結束之前就排好，idle 才等得到）
        const next = this.queued.get(key)
        if (next && epoch === this.epoch) {
          this.queued.delete(key)
          this.start(key, def, next.ref)
        }
      }
    })().finally(() => { this.jobs.delete(job) })
    this.jobs.add(job)
  }

  private inputOf(def: TextSlotDef, ref: string): { context: Record<string, unknown>; names: string[] } | null {
    try {
      return def.input(this.host.state, ref)
    } catch (e) {
      this.probe('text.skip', { slot: def.id, ref, reason: 'gone' satisfies TextSkip, error: (e as Error).message })
      return null
    }
  }

  /** 回來了：問放行、問那一格還在不在、問 apply、驗變更、提交並檢查數字。任何一關不過就丟掉（記探針），不丟錯。 */
  private settle(def: TextSlotDef, ref: string, out: TextOut): void {
    const { k, state } = this.host
    const block = this.host.blockOf(`commit:${TEXT_FILL_ACTION}`)
    if (block) return void this.probe('text.drop', { slot: def.id, ref, reason: 'blocked' satisfies TextSkip, why: block })
    if (!this.inputOf(def, ref)) return void this.probe('text.drop', { slot: def.id, ref, reason: 'gone' satisfies TextSkip })
    let changes: unknown
    try {
      changes = guardHooks(k, state, 'text.apply', () => def.apply(state, ref, clone(out)))
    } catch (e) {
      return void this.probe('text.reject', { slot: def.id, ref, reason: 'bad_apply' satisfies TextSkip, error: (e as Error).message })
    }
    const bad = textChangeProblems(changes)
    if (bad.length > 0) return void this.probe('text.reject', { slot: def.id, ref, reason: 'bad_ops' satisfies TextSkip, problems: bad })
    // 沒有東西要寫（apply 回 []：例如這一次沒有句子可補）：不提交空報告、不推進流水號
    if ((changes as unknown[]).length === 0) return void this.probe('text.drop', { slot: def.id, ref, reason: 'empty' satisfies TextSkip })
    const draft: ReportDraft = {
      kind: 'system', action: TEXT_FILL_ACTION, location: clone(state.location), party: [], timeline: [],
      changes: clone(changes as ReportDraft['changes']),
      outcome: { result: 'filled', summary: `文字換成新寫的（${def.id}）。` },
    }
    const kept = state.reports.length, seqBefore = state.seq.report
    try {
      // 一次提交（不進回退、不跑回合流程）：提交完（連同掛鉤接著提交的）在換進正式的狀態之前比對數字，變了就丟掉整份
      const reports = commitAtomic(k, state, (tx) => {
        const made = tx.commit(draft)
        const changed = numericDiff(state, tx.work, kept)
        if (changed.length > 0) throw new NumbersChanged(changed)
        return made
      })
      this.probe('text.fill', { slot: def.id, ref, report: reports[0]!.id })
      this.host.filled(reports, seqBefore)
    } catch (e) {
      if (e instanceof NumbersChanged) return void this.probe('text.reject', { slot: def.id, ref, reason: 'numbers' satisfies TextSkip, paths: e.paths })
      this.probe('text.reject', { slot: def.id, ref, reason: 'rejected' satisfies TextSkip, error: (e as Error)?.message ?? String(e) })
    }
  }
}
