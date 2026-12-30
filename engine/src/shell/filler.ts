// L7 外殼：背景補的共用執行器（文字槽 shell/texts.ts 與填表 shell/forms.ts 共用；dev/adr/0020 第十一節、dev/adr/0027 第一節）。
//
// 報告帶的代辦（texts、forms）或畫面的請求（Game.fillTexts、Game.fillForms）請外殼替某一格背景跑一個 AI 任務：開著時跑，回來之後呼叫那一種的 apply 拿變更，
// 用一份 system 的報告提交（text.fill、form.fill）：不進回退步數、不推進亂數、不帶觸發點、不算一個回合。失敗不擋人：逾時、驗證不過、被拒絕、AI 關著都是「不寫回」。
// 背景任務不佔任務鏈列（它不是一條前景的鏈）、不改亂數的游標、不碰回退的堆疊。
//
// - 同一種同一格同時只跑一個：跑的時候又來一份報告的代辦，排成「跑完再跑一次」（後來的蓋掉排隊的）；畫面的請求對正在跑或排著的格子不再排（補，不是重寫）。
// - 回來時：被活動擋下（k.activity.blockOf 的 commit:<action>）或那一格不在了（alive 回 false）就丟掉；最新一條任務鏈還在跑（commit 會丟錯）就先留著，等下一次畫面更新（Game.notify）再套。
// - apply 回來的變更由外殼再驗一次（problems：只收 ext、actor.ext、narration）；整份提交在一次 commitAtomic 裡，沒宣告 numbers 的那一種，
//   前後把狀態裡所有的數字與布林攤平比對（numericDiff），除了流水號與這一份報告自己，一個都不能變；變了整份丟掉、狀態不動、探針記 <prefix>.reject。
// - apply 回 []（沒有東西要寫）就直接丟掉（探針 <prefix>.drop，reason empty），不提交空報告。
// - 回退、讀檔、開新局、關掉 AI 時還在跑的被取消、排著的與留著的丟掉（drop）。
// - 報告帶 rewind（委託失敗、撤退）做完之後只取消「報告被這次 rewind 收回」的（dropRetracted：alive 回 false 的）；入口之前的報告照常寫完寫回（0bz）。
// 探針的事件與欄位照以前的文字槽：<prefix>.skip、<prefix>.drop、<prefix>.reject、<prefix>.fill，資料是 { <key>: id, ref, reason, ... }。

import type { GameState, Report, ReportDraft, TokenTally } from '../core/types'
import type { Kernel } from '../core/kernel'
import { numericDiff } from '../core/action/texts'
import { numbersAllow } from '../core/action/forms'
import { commitAtomic, guardHooks } from '../core/state/commit'
import { clone } from '../core/util/clone'
import type { AiSettings, ProviderHub } from './ai/settings'
import type { TaskEnv, TaskRegistry, TaskStreamEvent } from './ai/tasks'
import { runTask, usageOfAttempts } from './ai/tasks'

/** Game 交給背景執行器的東西。 */
export interface FillHost {
  readonly k: Kernel
  readonly state: GameState
  readonly hub: ProviderHub
  readonly tasks: TaskRegistry
  readonly taskEnv: TaskEnv
  /** 送出一個任務（Game.ask：和 runTask 一樣，多把送出去的請求告訴記帳的人）；沒給就直接 runTask */
  ask?: typeof runTask
  settings(): AiSettings
  /** 現在能不能提交一份 <action>：擋住的原因（活動）；null 是可以 */
  blockOf(doing: string): string | null
  /** 最新一條任務鏈還在跑（這時提交會丟錯，先留著） */
  busy(): boolean
  /** 一份提交成功了：Game 補最新一樓的流水號、通知畫面 */
  filled(reports: Report[], seqBefore: number): void
  /**
   * 這一格開始在背景寫（只有宣告 live 的那一種：散文槽；M7-live-text）：回傳收串流與結果的回呼（Game 的日誌即時正文）。沒給、或回 undefined 就不追。
   */
  track?(job: { kind: string; id: string; ref: string }): FillTrack | undefined
  /**
   * 這一格問了 AI、用掉了 token，卻沒有寫回去（AI 沒寫成、寫回去時那一格不在了、被擋下、不合格；dev/adr/0088）：用量交給 Game 記（ref 是報告的 id 時記到那一份，
   * 被收掉了記到收它的那一份）。回退、讀檔、開新局、關掉 AI 丟掉的（drop 之後才回來的）不交。
   */
  spent?(job: { kind: string; id: string; ref: string }, usage: TokenTally): void
}

/** 一格背景寫的即時追蹤（FillHost.track）：串流進來的事件、最後的結果（done：寫回去了；failed：沒寫成或寫不回去；cancelled：被丟掉）。 */
export interface FillTrack {
  stream(ev: TaskStreamEvent): void
  end(o: { status: 'done' | 'failed' | 'cancelled'; text?: string; thinking?: string; error?: string }): void
}

/** 為什麼沒有寫回（探針 <prefix>.skip、.drop、.reject 的 reason）。 */
export type FillSkip = 'no_slot' | 'off' | 'gone' | 'no_provider' | 'failed' | 'blocked' | 'stale' | 'bad_apply' | 'bad_ops' | 'numbers' | 'rejected' | 'bad_limits' | 'empty'

/** 這一格現在要跑的任務：任務的 id、輸入、走不走成人路由。 */
export interface FillJob {
  task: string
  input: unknown
  adult: boolean
}

/** 一種背景補的東西的接法（文字槽、填表）。D 是登錄的定義，O 是任務交回來的值。 */
export interface FillKind<D extends { id: string }> {
  /** 探針的前綴（text、form）、資料裡 id 的欄位名（slot、form）、探針的來源 */
  prefix: string
  key: string
  source: string
  /** 寫回去的那一份報告的 action（text.fill、form.fill） */
  action: string
  def(k: Kernel, id: string): D | undefined
  /** 設定開著（總開關、這一種的開關） */
  on(settings: AiSettings, d: D): boolean
  /** 這一格現在要跑的任務；問不了回 FillSkip（gone：那一格不在了；bad_limits：限制算不出來）。丟錯當 gone */
  prepare(host: FillHost, d: D, ref: string): FillJob | { skip: FillSkip; error?: string }
  /** 那一格還在不在（回來時再問一次）。丟錯當不在 */
  alive(host: FillHost, d: D, ref: string): boolean
  /** 任務交回來的值換成 apply 收的（散文槽：寫正文的 { text } → { text }）；null 是「沒有東西」，當 failed */
  value(d: D, out: unknown): unknown
  /** 把值寫回去的變更（功能的純函式） */
  apply(state: GameState, d: D, ref: string, value: unknown): unknown
  /** 變更的種類檢查（只收 ext、actor.ext、narration；填表另收那一張表自己宣告的 ops，FormDef.ops） */
  problems(changes: unknown, d: D): string[]
  /** 這一種可以動數字：true 哪裡都可以、路徑樣式的清單只有比對得上的地方可以（numbersAllow）、false 都不行（沒有宣告就是不行） */
  numbers(d: D): boolean | readonly string[]
  /**
   * 這一格要不要即時追蹤（FillHost.track；散文槽：日誌那一條的正文一段一段進來）。追蹤的那一種，模型回傳的思考也寫進 narration 變更的 thinking.text（跟著存檔；M7-live-text）。
   * 沒寫是不追
   */
  live?(d: D): boolean
}

class NumbersChanged extends Error {
  constructor(public readonly paths: string[]) {
    super(`背景補的提交動到了數字：${paths.join('、')}`)
  }
}

interface Held<D> {
  def: D
  ref: string
  value: unknown
  epoch: number
  thinking?: string
  /** 這一格的任務用掉的 token（每一次嘗試加起來；寫回去時跟著報告存，dev/adr/0034 第四節） */
  usage?: TokenTally
  track?: FillTrack
}

/** 追蹤的回呼丟錯不影響背景的寫（觀察者）。 */
function tell(fn: () => void): void {
  try { fn() } catch { /* 觀察者的錯不算 */ }
}

const keyOf = (id: string, ref: string): string => `${id}\u0000${ref}`

/** 一筆代辦：哪一種的哪一格（文字槽的 { slot, ref }、填表的 { form, ref } 換成這個）。 */
export interface FillRef {
  id: string
  ref: string
}

export class Filler<D extends { id: string }> {
  /** 每次 drop 加一：舊的任務回來時發現換了世代就丟掉 */
  private epoch = 0
  /** 在跑的任務：取消用的 controller、哪一格、這一格被 dropRetracted 作廢了沒（回退之後那一份不在了） */
  private aborts = new Map<AbortController, { def: D; ref: string; dead: boolean }>()
  /** 正在跑的格子（鍵 → 佔著它的那一個工作）。丟掉（drop、dropRetracted）時馬上讓出來，同一格才寫得了新的 */
  private running = new Map<string, { def: D; ref: string; dead: boolean }>()
  private queued = new Map<string, FillRef>()
  private held: Held<D>[] = []
  private jobs = new Set<Promise<void>>()

  constructor(private host: FillHost, private kind: FillKind<D>) {}

  /** 還在跑的任務數（測試與畫面看）。 */
  get pending(): number {
    return this.jobs.size
  }

  /** 還沒寫完的格子的 ref（在跑的、排著的、先留著的）：Game 整理日誌時這幾份報告先不封存（dev/adr/0034 第二節）。 */
  refs(): string[] {
    return [...[...this.running.keys()].map((key) => key.slice(key.indexOf('\u0000') + 1)), ...[...this.queued.values()].map((t) => t.ref), ...this.held.map((h) => h.ref)]
  }

  /** 全部背景的任務都結束了（含排著的）。永遠不丟錯。 */
  async idle(): Promise<void> {
    while (this.jobs.size > 0) await Promise.allSettled([...this.jobs])
  }

  private probe(type: string, data: Record<string, unknown>): void {
    this.host.k.probe.emit(this.kind.source, `${this.kind.prefix}.${type}`, data)
  }

  private tag(id: unknown, ref: unknown, more: Record<string, unknown> = {}): Record<string, unknown> {
    return { [this.kind.key]: id, ref, ...more }
  }

  /**
   * 請外殼替這些格子跑。how：report 是報告的代辦（正在跑的格子排成「跑完再跑一次」）、screen 是畫面的請求（正在跑或排著的就不再排）。
   * 同步標好「在跑」，所以連叫兩次只跑一次。bad 是功能寫壞的代辦（不是兩個字串）：記一筆 no_slot，不丟錯（報告已經提交了）。
   */
  request(list: ReadonlyArray<FillRef | { bad: unknown }>, how: 'report' | 'screen'): void {
    for (const t of list) {
      if ('bad' in t) { this.probe('skip', { [`${this.kind.prefix}s`]: t.bad, reason: 'no_slot' satisfies FillSkip }); continue }
      const key = keyOf(t.id, t.ref)
      const def = this.kind.def(this.host.k, t.id)
      if (!def) { this.probe('skip', this.tag(t.id, t.ref, { reason: 'no_slot' satisfies FillSkip })); continue }
      if (this.running.has(key)) {
        if (how === 'report') this.queued.set(key, t)
        continue
      }
      // 寫好了、判定中先留著的也算有了：畫面再問不再送一次
      if (how === 'screen' && this.held.some((h) => keyOf(h.def.id, h.ref) === key)) continue
      this.start(key, def, t.ref)
    }
  }

  /** 回退、讀檔、開新局、關掉 AI：還在跑的取消、排著的與留著的丟掉。 */
  drop(): void {
    this.epoch++
    for (const ac of this.aborts.keys()) ac.abort()
    this.aborts.clear()
    this.running.clear()
    this.queued.clear()
    for (const h of this.held) if (h.track) tell(() => h.track!.end({ status: 'cancelled' }))
    this.held = []
  }

  /**
   * 報告帶的 rewind 做完之後（狀態已經回到快照）：只取消「那一格已經不在了」的（被這次 rewind 收回的報告；alive 回 false），
   * 還在的（入口之前的報告，例：commission_pitch）照常寫完、寫回去。在跑的取消、排著的與留著的不在了就丟掉，其餘不動（世代不變）。
   * 被收回的報告照 dev/adr/0027 不寫，它們的請求照樣取消；被取消的不記用量（和 drop 一樣）。
   */
  dropRetracted(): void {
    for (const [ac, job] of this.aborts) {
      if (job.dead || this.alive(job.def, job.ref)) continue
      job.dead = true
      ac.abort()
      const key = keyOf(job.def.id, job.ref)
      if (this.running.get(key) === job) this.running.delete(key)
    }
    for (const [key, t] of [...this.queued]) {
      const def = this.kind.def(this.host.k, t.id)
      if (!def || !this.alive(def, t.ref)) this.queued.delete(key)
    }
    this.held = this.held.filter((h) => {
      if (this.alive(h.def, h.ref)) return true
      if (h.track) tell(() => h.track!.end({ status: 'cancelled' }))
      return false
    })
  }

  /** 最新一條鏈不跑了：把留著的結果套上去（Game 在每次通知畫面時呼叫）。 */
  flush(): void {
    if (this.held.length === 0 || this.host.busy()) return
    const held = this.held.splice(0)
    for (const h of held) {
      if (h.epoch !== this.epoch) {
        if (h.track) tell(() => h.track!.end({ status: 'cancelled' }))
        continue
      }
      this.finish(h.def, h.ref, h.value, h.thinking, h.track, h.usage)
    }
  }

  /** 寫回去，告訴追蹤的人結果。沒寫回去的，用掉的 token 交給 Game（FillHost.spent）。 */
  private finish(def: D, ref: string, value: unknown, thinking: string | undefined, track: FillTrack | undefined, usage?: TokenTally): void {
    const why = this.settle(def, ref, value, thinking, usage)
    if (why !== null && usage) this.spent(def, ref, usage)
    if (!track) return
    const text = isText(value) ? value.text : undefined
    const th = thinking !== undefined ? { thinking } : {}
    tell(() => track.end(why === null ? { status: 'done', ...(text !== undefined ? { text } : {}), ...th } : { status: 'failed', error: why, ...th }))
  }

  private start(key: string, def: D, ref: string): void {
    const settings = this.host.settings()
    if (!this.kind.on(settings, def)) return void this.probe('skip', this.tag(def.id, ref, { reason: 'off' satisfies FillSkip }))
    let job: ReturnType<FillKind<D>['prepare']>
    try {
      job = this.kind.prepare(this.host, def, ref)
    } catch (e) {
      return void this.probe('skip', this.tag(def.id, ref, { reason: 'gone' satisfies FillSkip, error: (e as Error)?.message ?? String(e) }))
    }
    if ('skip' in job) return void this.probe('skip', this.tag(def.id, ref, { reason: job.skip, ...(job.error ? { error: job.error } : {}) }))
    if (this.host.hub.resolve(settings, job.task, { adult: job.adult }) === null) return void this.probe('skip', this.tag(def.id, ref, { reason: 'no_provider' satisfies FillSkip }))
    const task = this.host.tasks.get(job.task)
    if (!task) throw new Error(`沒有註冊 ${job.task} 這個 AI 任務`)
    const ac = new AbortController()
    const epoch = this.epoch
    const mine = { def, ref, dead: false }
    this.aborts.set(ac, mine)
    this.running.set(key, mine)
    // 即時追蹤（散文槽；M7-live-text）：串流進來的正文與思考交給 Game
    let track: FillTrack | undefined
    if (this.kind.live?.(def)) {
      try { track = this.host.track?.({ kind: this.kind.prefix, id: def.id, ref }) } catch { track = undefined }
    }
    const onStream = track ? (ev: TaskStreamEvent) => tell(() => track!.stream(ev)) : undefined
    const run: Promise<void> = (async () => {
      try {
        const out = await (this.host.ask ?? runTask)(this.host.taskEnv, task, job.input, { settings, ...(job.adult ? { adult: true } : {}) }, { signal: ac.signal, softFail: true, ...(onStream ? { onStream } : {}) })
        const thinking = this.kind.live?.(def) ? out.thinking : undefined
        const th = thinking !== undefined ? { thinking } : {}
        const usage = usageOfAttempts(out.attempts) ?? undefined
        if (epoch !== this.epoch || mine.dead) {
          if (track) tell(() => track!.end({ status: 'cancelled', ...th }))
          return void this.probe('drop', this.tag(def.id, ref, { reason: 'stale' satisfies FillSkip }))
        }
        const value = out.status === 'done' && out.value ? this.kind.value(def, out.value) : null
        if (value === null || value === undefined) {
          if (usage) this.spent(def, ref, usage)
          if (track) tell(() => track!.end({ status: ac.signal.aborted ? 'cancelled' : 'failed', ...(out.error ? { error: out.error.message } : {}), ...th }))
          return void this.probe('skip', this.tag(def.id, ref, { reason: 'failed' satisfies FillSkip, status: out.status, ...(out.error ? { error: out.error.kind } : {}) }))
        }
        if (this.host.busy()) this.held.push({ def, ref, value, epoch, ...th, ...(usage ? { usage } : {}), ...(track ? { track } : {}) })
        else this.finish(def, ref, value, thinking, track, usage)
      } catch (e) {
        if (track) tell(() => track!.end({ status: 'failed', error: (e as Error)?.message ?? String(e) }))
        this.probe('skip', this.tag(def.id, ref, { reason: 'failed' satisfies FillSkip, error: (e as Error)?.message ?? String(e) }))
      } finally {
        this.aborts.delete(ac)
        // 被丟掉的早就讓出這一格了：之後同一格開的新工作、它排著的，不歸這一個管
        if (this.running.get(key) === mine) {
          this.running.delete(key)
          // 跑的時候又來了一份報告的代辦：跑完再跑一次（在這個任務結束之前就排好，idle 才等得到）
          const next = this.queued.get(key)
          if (next && epoch === this.epoch) {
            this.queued.delete(key)
            this.start(key, def, next.ref)
          }
        }
      }
    })().finally(() => { this.jobs.delete(run) })
    this.jobs.add(run)
  }

  private alive(def: D, ref: string): boolean {
    try {
      return this.kind.alive(this.host, def, ref)
    } catch (e) {
      this.probe('skip', this.tag(def.id, ref, { reason: 'gone' satisfies FillSkip, error: (e as Error).message }))
      return false
    }
  }

  /**
   * 回來了：問放行、問那一格還在不在、問 apply、驗變更、提交並檢查數字。任何一關不過就丟掉（記探針），不丟錯。
   * 回傳沒寫回去的原因（FillSkip）；寫回去了是 null。thinking 是追蹤的那一種的思考：併進 narration 變更的 thinking.text。
   * usage 是這一格的任務用掉的 token：加在第一個 narration 變更上（散文槽：算在寫的那一份報告），沒有 narration 變更的（填表）記在寫回去的這一份報告自己身上。
   */
  private settle(def: D, ref: string, value: unknown, thinking?: string, usage?: TokenTally): FillSkip | null {
    const { k, state } = this.host
    const block = this.host.blockOf(`commit:${this.kind.action}`)
    if (block) return this.skip('drop', def, ref, 'blocked', { why: block })
    if (!this.alive(def, ref)) return this.skip('drop', def, ref, 'gone')
    let changes: unknown
    try {
      changes = guardHooks(k, state, `${this.kind.prefix}.apply`, () => this.kind.apply(state, def, ref, clone(value)))
    } catch (e) {
      return this.skip('reject', def, ref, 'bad_apply', { error: (e as Error).message })
    }
    const bad = this.kind.problems(changes, def)
    if (bad.length > 0) return this.skip('reject', def, ref, 'bad_ops', { problems: bad })
    // 沒有東西要寫（apply 回 []）：不提交空報告、不推進流水號
    if ((changes as unknown[]).length === 0) return this.skip('drop', def, ref, 'empty')
    // 思考跟著正文存（M7-live-text）：只加在 narration 變更上
    let withThinking = thinking ? (changes as Array<Record<string, unknown>>).map((c) => (c.op === 'narration' ? { ...c, thinking: { text: thinking } } : c)) : changes
    // 用掉的 token（dev/adr/0034 第四節）：第一個 narration 變更往上加；沒有的話記在這一份自己的 narration
    const narrated = usage ? (withThinking as Array<Record<string, unknown>>).findIndex((c) => c.op === 'narration') : -1
    if (usage && narrated >= 0) withThinking = (withThinking as Array<Record<string, unknown>>).map((c, i) => (i === narrated ? { ...c, usage: clone(usage) } : c))
    const draft: ReportDraft = {
      kind: 'system', action: this.kind.action, location: clone(state.location), party: [], timeline: [],
      changes: clone(withThinking as ReportDraft['changes']),
      outcome: { result: 'filled', summary: `${this.kind.prefix === 'text' ? '文字換成新寫的' : '照表補上了'}（${def.id}）。` },
      ...(usage && narrated < 0 ? { narration: { usage: clone(usage) } } : {}),
    }
    const kept = state.reports.length, seqBefore = state.seq.report
    const numbers = this.kind.numbers(def)
    try {
      // 一次提交（不進回退、不跑回合流程）：提交完（連同掛鉤接著提交的）在換進正式的狀態之前比對數字，變了就丟掉整份
      const reports = commitAtomic(k, state, (tx) => {
        const made = tx.commit(draft)
        if (numbers !== true) {
          // 窄版放行：放行範圍裡的路徑不算（數完整份再過濾，免得前幾條都是放行的、把真正的違規擠掉）
          const allow = Array.isArray(numbers) ? numbersAllow(numbers, ref) : null
          const changed = allow ? numericDiff(state, tx.work, kept, Infinity).filter((p) => !allow(p)).slice(0, 8) : numericDiff(state, tx.work, kept)
          if (changed.length > 0) throw new NumbersChanged(changed)
        }
        return made
      })
      this.probe('fill', this.tag(def.id, ref, { report: reports[0]!.id }))
      this.host.filled(reports, seqBefore)
      return null
    } catch (e) {
      if (e instanceof NumbersChanged) return this.skip('reject', def, ref, 'numbers', { paths: e.paths })
      return this.skip('reject', def, ref, 'rejected', { error: (e as Error)?.message ?? String(e) })
    }
  }

  /** 沒寫回去的這一格用掉的 token 交給 Game（FillHost.spent；Game 的錯不影響背景）。 */
  private spent(def: D, ref: string, usage: TokenTally): void {
    tell(() => this.host.spent?.({ kind: this.kind.prefix, id: def.id, ref }, clone(usage)))
  }

  /** 記一筆沒寫回去（探針 <prefix>.drop 或 .reject），回傳原因。 */
  private skip(type: 'drop' | 'reject', def: D, ref: string, reason: FillSkip, more: Record<string, unknown> = {}): FillSkip {
    this.probe(type, this.tag(def.id, ref, { reason, ...more }))
    return reason
  }
}

/** 散文槽交回來的值（{ text }）。 */
function isText(v: unknown): v is { text: string } {
  return typeof v === 'object' && v !== null && typeof (v as { text?: unknown }).text === 'string'
}
