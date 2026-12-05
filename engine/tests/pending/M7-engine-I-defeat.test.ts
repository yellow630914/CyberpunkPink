// dev/work/M7-engine-I.md 第 5 節「給下游」的驗收測試（L6 defeat）：戰敗事件的版本物件照 dev/adr/0056 第一節繼承 default、覆寫欄位。
// 事件視窗（director）已經會了；defeat 的格式檢查、inlineEvent（交給事件視窗的內嵌事件）、「不演」（playSkipped）要跟上。
// 做完搬到 engine/tests/features/M7-engine-I-defeat.test.ts（import 的相對路徑不變）。
// 跑法：npx vitest run --config vitest.pending.config.ts tests/pending/M7-engine-I-defeat.test.ts

import { describe, expect, it } from 'vitest'
import type { Effect } from '../../src'
import { allFeatures } from '../../src/features'
import type { DefeatEventEntry } from '../../src/features/defeat'
import { inlineEvent, playSkipped } from '../../src/features/defeat'
import { entryProblems } from '../../src/features/defeat/model'
import { resolveBody } from '../../src/features/director'
import type { EventBodyFields } from '../../src/features/director'
import { CORE_PACK } from '../../data'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const cash = (amount: number): Rec => ({ kind: 'cash', amount })
const NO_LIMIT = { money: 1_000_000, gear: null }

/** DEFEAT_EVENTS 的「選項同 default 第一段；……改成……」寫成版本物件（ADR 0056 第一節的對照表）。 */
const ENTRY = (): DefeatEventEntry => ({
  id: 'df_eit_demo', name: '示範的戰敗事件', kind: 'generic', factions: [], fails_commission: false,
  cast: [{ role: 'a', gen: { gender: 'female' } }],
  versions: {
    default: {
      text: '你倒在地上，$a 蹲下來看你。',
      stages: [{ options: [{ id: 'beg', text: '求她放過你。', outcomes: { any: [cash(-100)] } }, { id: 'stare', text: '瞪回去。', outcomes: { any: [cash(-300)] } }] }],
    },
    // 只換登場角色：text、段落都照 default
    masc: { cast: [{ role: 'a', gen: { gender: 'male' } }] },
    // 段落照 default 第一段，改一個選項、拿掉一個、多一個
    yuri: {
      text: '你倒在地上，$a 笑著蹲下來。',
      stages: [{ inherit: 'default.stages.0', patch: { beg: { text: '求她溫柔一點。', outcomes: { any: [cash(-50)] } }, stare: { remove: true } }, more: [{ id: 'kiss', text: '吻她。', outcomes: { any: [cash(-400)] } }] }],
    },
  },
} as unknown as DefeatEventEntry)

describe('defeat 收版本物件的繼承與覆寫（ADR 0056 第一節）', () => {
  it('格式檢查：default 以外的版本可以不寫 text、段落；可以寫 cast、requires；段落可以寫 inherit ＋ patch、more', () => {
    expect(entryProblems(ENTRY() as unknown as Rec)).toEqual([])
    const bad = ENTRY() as unknown as Rec
    bad.versions.default = { cast: [] }
    expect(entryProblems(bad).join()).toMatch(/versions\.default\.text/)
  })

  it('inlineEvent：沒寫段落的版本不補「接受這個結果」，交給事件視窗照 default；cast、requires 原樣帶過去', () => {
    const e = ENTRY() as unknown as Rec
    e.versions.masc.requires = { kind: 'flag', key: 'eit_masc' }
    const inline = inlineEvent(e as DefeatEventEntry, 'masc', NO_LIMIT) as Rec
    expect(inline.versions.masc.cast).toEqual([{ role: 'a', gen: { gender: 'male' } }])
    expect(inline.versions.masc.requires).toEqual({ kind: 'flag', key: 'eit_masc' })
    expect(JSON.stringify(inline.versions.masc)).not.toContain('接受這個結果')
    const r = resolveBody(inline as EventBodyFields, 'masc')
    if (typeof r === 'string') throw new Error(r)
    expect(r.text).toBe('你倒在地上，$a 蹲下來看你。')
    expect(r.stages[0]!.options.map((o) => o.id)).toEqual(['beg', 'stare'])
  })

  it('inlineEvent 的扣錢上限也套在 patch 的 outcomes、add 與 more 的選項上', () => {
    const inline = inlineEvent(ENTRY(), 'yuri', { money: 60, gear: null }) as Rec
    const r = resolveBody(inline as EventBodyFields, 'yuri')
    if (typeof r === 'string') throw new Error(r)
    const opts = r.stages[0]!.options as Rec[]
    expect(opts.map((o) => o.id)).toEqual(['beg', 'kiss'])
    expect(opts[0]!.outcomes.any).toEqual([cash(-50)])
    expect(opts[1]!.outcomes.any).toEqual([cash(-60)])
  })

  it('不演：走 patch 改過的那一段（第一個選項是改過的 beg）；沒寫段落的版本走 default 的', () => {
    const g = makeGame({ features: allFeatures(), content: [CORE_PACK] } as never).game
    const yuri = playSkipped(g.k, g.state, ENTRY(), 'yuri', { roll: false, purpose: 'eit' })
    if (typeof yuri === 'string') throw new Error(yuri)
    expect(yuri.path).toEqual(['beg'])
    expect(yuri.effects as Effect[]).toEqual([cash(-50)])
    const masc = playSkipped(g.k, g.state, ENTRY(), 'masc', { roll: false, purpose: 'eit' })
    if (typeof masc === 'string') throw new Error(masc)
    expect(masc.path).toEqual(['beg'])
    expect(masc.effects as Effect[]).toEqual([cash(-100)])
  })
})
