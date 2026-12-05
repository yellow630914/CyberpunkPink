// 驗收測試：dev/work/M7-defeat-versions.md（不變式 2587、2588）。戰敗事件收 ADR 0056 的版本物件（驗收的四條在 M7-engine-I-defeat.test.ts），這裡補：
// GI-7（版本寫了 requires 就擋）、cast／patch／more 的形狀、「不演」的 swap／patch 的 add／more、載入後的效果檢查走到 patch 與 more、
// 戰敗開頭用 default 的 text、抽版本看合併之後的 cast。
// 規格：dev/adr/0056 第一節；dev/work/M7-engine-I.md 5.1 與 GI-7。

import { describe, expect, it } from 'vitest'
import type { Effect } from '../../src'
import { allFeatures } from '../../src/features'
import type { DefeatEventEntry } from '../../src/features/defeat'
import { inlineEvent, playSkipped } from '../../src/features/defeat'
import { effectProblems, flatStages } from '../../src/features/defeat/body'
import { pick } from '../../src/features/defeat/choose'
import { openPending } from '../../src/features/defeat/flow'
import { entryProblems } from '../../src/features/defeat/model'
import { resolveBody } from '../../src/features/director'
import type { EventBodyFields } from '../../src/features/director'
import { CORE_PACK } from '../../data'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const cash = (amount: number): Rec => ({ kind: 'cash', amount })

const base = (versions: Rec, extra: Rec = {}): Rec => ({
  id: 'df_dv', name: '版本的戰敗', kind: 'generic', factions: [], fails_commission: false, ...extra,
  versions: { default: { text: '開頭。', stages: [{ options: [{ id: 'a', text: '甲。', outcomes: { any: [cash(-10)] } }, { id: 'b', text: '乙。', outcomes: { any: [cash(-20)] } }] }] }, ...versions },
})

describe('2587 GI-7：戰敗事件的版本不收 requires', () => {
  it('default、masc、yuri 寫了 requires 都擋，訊息是一句完整的話、帶位置', () => {
    for (const key of ['default', 'masc', 'yuri']) {
      const e = base(key === 'default' ? {} : { [key]: { cast: [{ role: 'a', gen: { gender: 'male' } }] } })
      e.versions[key].requires = { kind: 'flag', key: 'x' }
      const p = entryProblems(e)
      expect(p).toHaveLength(1)
      expect(p[0]).toBe(`versions.${key}.requires：戰敗事件的版本不收 requires，抽版本只看主角的性別與內容篩選；要看條件的內容請改寫成一般事件（導演的事件）。`)
    }
  })
  it('沒寫 requires 的版本照常過', () => {
    expect(entryProblems(base({ masc: { cast: [{ role: 'a', gen: { gender: 'male' } }] } }))).toEqual([])
  })
})

describe('2588 版本物件的格式檢查', () => {
  it('cast 要是物件的陣列', () => {
    expect(entryProblems(base({ masc: { cast: 'x' } })).join()).toMatch(/versions\.masc\.cast/)
    expect(entryProblems(base({ masc: { cast: ['x'] } })).join()).toMatch(/versions\.masc\.cast/)
  })
  it('masc 的 text 寫了就要是敘事；沒寫照 default', () => {
    expect(entryProblems(base({ masc: { text: '  ' } })).join()).toMatch(/versions\.masc\.text/)
    expect(entryProblems(base({ masc: {} }))).toEqual([])
  })
  it('沒有 default 時每一版都要自己有 text 與段落（舊的規矩）', () => {
    const e = base({ masc: { cast: [] } })
    delete e.versions.default
    expect(entryProblems(e).join()).toMatch(/versions\.masc\.text/)
    expect(entryProblems(e).join()).toMatch(/versions\.masc\.effects/)
  })
  it('段落的 patch 要是物件的物件、more 要是物件的陣列；都要和 inherit 一起寫、不和 options 一起寫', () => {
    const st = (s: Rec): Rec => base({ yuri: { stages: [s] } })
    expect(entryProblems(st({ inherit: 'default.stages.0', patch: { a: { text: '改。' } }, more: [{ id: 'c', text: '丙。' }] }))).toEqual([])
    expect(entryProblems(st({ inherit: 'default.stages.0', patch: [] })).join()).toMatch(/patch 要是/)
    expect(entryProblems(st({ inherit: 'default.stages.0', patch: { a: 1 } })).join()).toMatch(/patch 要是/)
    expect(entryProblems(st({ inherit: 'default.stages.0', more: {} })).join()).toMatch(/more 要是/)
    expect(entryProblems(st({ options: [{ text: 'x' }], patch: {} })).join()).toMatch(/patch 只能和 inherit/)
    expect(entryProblems(st({ inherit: 'default.stages.0', options: [{ text: 'x' }], more: [{ text: 'y' }] })).join()).toMatch(/more 不能和 options/)
  })
})

describe('2588 inlineEvent 與「不演」', () => {
  const NO_LIMIT = { money: 1_000_000, gear: null }
  const game = () => makeGame({ features: allFeatures(), content: [CORE_PACK] } as never).game

  it('舊寫法 effects 的 default 照舊補「接受這個結果」；text 沒寫的版本不帶 text', () => {
    const e = { id: 'df_old', name: 'o', kind: 'generic', factions: [], fails_commission: false, versions: { default: { text: '舊。', effects: [cash(-5)] }, masc: { cast: [] } } } as unknown as DefeatEventEntry
    const inline = inlineEvent(e, 'default', NO_LIMIT) as Rec
    expect(inline.versions.default.stages[0].options[0].text).toBe('接受這個結果。')
    expect(inline.versions.masc).toEqual({ cast: [] })
  })

  it('swap → patch → more：add 接在繼承來的那一格後面，more 接在選項後面（不演走第一個選項）', () => {
    const e = base({
      yuri: { stages: [{ inherit: 'default.stages.0', patch: { a: { add: { any: [cash(-5)] } } }, more: [{ id: 'c', text: '丙。', outcomes: { any: [cash(-1)] } }] }] },
    }) as unknown as DefeatEventEntry
    const g = game()
    const r = playSkipped(g.k, g.state, e, 'yuri', { roll: false, purpose: 'dv' })
    if (typeof r === 'string') throw new Error(r)
    expect(r.path).toEqual(['a'])
    expect(r.effects as Effect[]).toEqual([cash(-10), cash(-5)])
    const inline = inlineEvent(e, 'yuri', NO_LIMIT) as Rec
    const body = resolveBody(inline as EventBodyFields, 'yuri')
    if (typeof body === 'string') throw new Error(body)
    expect(body.stages[0]!.options.map((o) => o.id)).toEqual(['a', 'b', 'c'])
  })

  it('swap 只換繼承來的正文與選項裡的代號', () => {
    const e = base({
      yuri: { stages: [{ inherit: 'default.stages.0', swap: { a: 'b' }, patch: { b: { remove: true } } }] },
    }, { cast: [{ role: 'a', gen: {} }, { role: 'b', gen: {} }] }) as Rec
    e.versions.default.stages[0].options[0].outcomes = { any: [{ kind: 'affinity', key: '$a', amount: 1 }] }
    const flat = flatStages(e as DefeatEventEntry, 'yuri')
    if (typeof flat === 'string') throw new Error(flat)
    expect(flat[0]!.options.map((o) => o.id)).toEqual(['a'])
    expect(flat[0]!.options[0]!.outcomes).toEqual({ any: [{ kind: 'affinity', key: '$b', amount: 1 }] })
    // default 自己的不受影響
    const def = flatStages(e as DefeatEventEntry, 'default')
    if (typeof def === 'string') throw new Error(def)
    expect(def[0]!.options[0]!.outcomes).toEqual({ any: [{ kind: 'affinity', key: '$a', amount: 1 }] })
  })

  it('patch 指到沒有的選項、改完一個不剩：不演回傳原因', () => {
    const g = game()
    const bad = base({ yuri: { stages: [{ inherit: 'default.stages.0', patch: { zzz: { text: 'x' } } }] } }) as unknown as DefeatEventEntry
    expect(playSkipped(g.k, g.state, bad, 'yuri', { roll: false, purpose: 'dv' })).toMatch(/patch 的 zzz/)
    const none = base({ yuri: { stages: [{ inherit: 'default.stages.0', patch: { a: { remove: true }, b: { remove: true } } }] } }) as unknown as DefeatEventEntry
    expect(playSkipped(g.k, g.state, none, 'yuri', { roll: false, purpose: 'dv' })).toMatch(/一個選項都不剩/)
  })

  it('扣錢上限也套在 patch 的 add 上', () => {
    const e = base({ yuri: { stages: [{ inherit: 'default.stages.0', patch: { a: { add: { any: [cash(-500)] } } } }] } }) as unknown as DefeatEventEntry
    const inline = inlineEvent(e, 'yuri', { money: 100, gear: null }) as Rec
    expect(inline.versions.yuri.stages[0].patch.a.add.any).toEqual([cash(-100)])
  })
})

describe('2588 載入後的效果檢查走到 patch 與 more', () => {
  it('patch 的 outcomes、add 與 more 的選項裡認不得的效果都查得到；只換 cast 的版本不報', () => {
    const g = game()
    const e = base({
      masc: { cast: [] },
      yuri: { stages: [{ inherit: 'default.stages.0', patch: { a: { outcomes: { any: [{ kind: 'nonsense1' }] }, add: { any: [{ kind: 'nonsense2' }] } } }, more: [{ id: 'c', text: '丙。', outcomes: { any: [{ kind: 'nonsense3' }] } }] }] },
    }) as unknown as DefeatEventEntry
    const p = effectProblems(g.k, e).join('\n')
    expect(p).toMatch(/patch\.a\.outcomes\.any\[0\]/)
    expect(p).toMatch(/patch\.a\.add\.any\[0\]/)
    expect(p).toMatch(/more\[0\]\.outcomes\.any\[0\]/)
    expect(effectProblems(g.k, base({ masc: { cast: [] } }) as unknown as DefeatEventEntry)).toEqual([])
  })
  function game() {
    return makeGame({ features: allFeatures(), content: [CORE_PACK] } as never).game
  }
})

describe('2588 抽版本看合併之後的 cast', () => {
  const e = base({ yuri: { cast: [{ role: 'a', gen: { gender: 'male' } }] } }, { cast: [{ role: 'a', gen: { gender: 'female' } }], default: true })
  const k = { content: { get: () => e, list: () => [e] } } as never
  const state = (contentOff: string[]) => ({ rules: { contentOff }, flags: {}, pc: 'pc', actors: { pc: { gender: 'female' } } }) as never

  it('yuri 的版本 cast 換成男性：男性對象開著時抽得到 yuri；被關掉就只剩 default', () => {
    expect(pick(k, state([]), { roll: 0.99 })?.version).toBe('yuri')
    expect(pick(k, state(['male_partner']), { roll: 0.99 })?.version).toBe('default')
  })
})

describe('2588 戰敗開頭的敘事', () => {
  it('抽到的版本沒寫 text（只換登場角色）時用 default 的開頭', () => {
    const e = base({ masc: { cast: [{ role: 'a', gen: { gender: 'male' } }] } })
    const pack = { id: 'dv', content: { defeat_event: [e] } } as never
    const g = makeGame({ features: allFeatures(), content: [CORE_PACK, pack] } as never).game
    const pending = (version: string) => ({ event: 'df_dv', version, outcome: 'lose', fails_commission: false, lines: [], choices: ['accept', 'retry', 'stage'], view: 'skippable', skipped: false, battle: 'b1', stage: 'ask' }) as unknown as import('../../src/features/defeat').PendingDefeat
    expect(openPending(g.k, g.state, pending('masc')).out.outcome.summary).toBe('開頭。')
    expect(openPending(g.k, g.state, pending('default')).out.outcome.summary).toBe('開頭。')
  })
})
