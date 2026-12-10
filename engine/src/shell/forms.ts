// L7 外殼：填表的背景執行（dev/adr/0027 第一節；dev/work/M7-ai-wiring.md；AI_TASKS 3.19 節「背景執行，不擋玩家」）。
//
// 報告帶的 forms 代辦（或 Game.fillForms）請外殼替某一張表的某一格背景跑那張表自己的 AI 任務：AI 開著、這一張沒被設定關掉（formOn）、
// 表有 apply 時才跑；回來之後呼叫表的 apply（ctx 是 { ref }）拿變更，用一份 system 的報告（action: form.fill）提交。
// 執行的規矩（排隊、留著、丟掉、數字的比對、探針 form.skip、form.drop、form.reject、form.fill）在共用的執行器 shell/filler.ts。
// 沒寫 numbers: true 的表，寫回前後狀態的數字與布林一個都不能變；寫了的（例：今天的貨的價錢）不比，由表自己的 fields 範圍與 refine 管住；
// 寫路徑樣式清單的（例：npc_news）只有比對得上的路徑可以變（numbersAllow）。
// 沒有 apply 的表只能讀（Game.readForm）：代辦點到它記 form.skip（no_slot）。

import type { ReportForm } from '../core/types'
import type { FormDef, FormOut } from '../core/action/forms'
import { FORM_FILL_ACTION, formChangeProblems } from '../core/action/forms'
import type { FillHost, FillJob, FillKind, FillRef, FillSkip } from './filler'
import { Filler } from './filler'
import type { AiSettings } from './ai/settings'
import { formOn } from './ai/settings'
import { formTaskInput } from './ai/formTask'

/** 填表的接法（給共用的執行器）。 */
export const FORM_KIND: FillKind<FormDef> = {
  prefix: 'form', key: 'form', source: 'shell/forms', action: FORM_FILL_ACTION,
  // 沒有 apply 的表只能讀，不能填
  def: (k, id) => { const d = k.forms.get(id); return d && typeof d.apply === 'function' ? d : undefined },
  on: (settings: AiSettings, d) => settings.ai && formOn(settings, d.id),
  prepare(host, def, ref): FillJob | { skip: FillSkip; error?: string } {
    const ctx = { ref }
    let input: ReturnType<typeof formTaskInput>
    try {
      input = formTaskInput(def, host.state, ctx, null)
    } catch (e) {
      return { skip: 'gone', error: (e as Error)?.message ?? String(e) }
    }
    if (!input) return { skip: 'gone' }
    return { task: def.id, input, adult: def.adult?.(host.state, ctx) === true }
  },
  alive: (host, def, ref) => def.input(host.state, { ref }) !== null,
  value: (_def, out) => (out && typeof out === 'object' ? out as FormOut : null),
  apply: (state, def, ref, value) => def.apply!(state, ref, value as FormOut),
  problems: (changes, d) => formChangeProblems(changes, d.ops ?? []),
  numbers: (d) => (Array.isArray(d.numbers) ? d.numbers : d.numbers === true),
}

export class FormFiller {
  private filler: Filler<FormDef>

  constructor(host: FillHost) {
    this.filler = new Filler(host, FORM_KIND)
  }

  get pending(): number {
    return this.filler.pending
  }

  idle(): Promise<void> {
    return this.filler.idle()
  }

  /** 還沒寫完的格子的 ref（Filler.refs；整理日誌時先不封存）。 */
  refs(): string[] {
    return this.filler.refs()
  }

  /** 請外殼替這些格子照表填（how 同文字槽：report 正在跑的排成「跑完再跑一次」、screen 正在跑或排著的不再排）。 */
  request(forms: readonly ReportForm[], how: 'report' | 'screen'): void {
    const list = (Array.isArray(forms) ? forms : []).map((t): FillRef | { bad: unknown } => (t && typeof t.form === 'string' && typeof t.ref === 'string' ? { id: t.form, ref: t.ref } : { bad: t }))
    this.filler.request(list, how)
  }

  drop(): void {
    this.filler.drop()
  }

  /** 報告帶的 rewind 做完之後：只取消那一格已經不在了（被收回的報告）的；還在的照常寫完（Filler.dropRetracted）。 */
  dropRetracted(): void {
    this.filler.dropRetracted()
  }

  flush(): void {
    this.filler.flush()
  }
}
