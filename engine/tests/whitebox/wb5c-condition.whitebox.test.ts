// 白箱第 5c 批（W5c-21～W5c-25）：features/condition 沒走到的分支（狀態表一列的格式、效果 condition 的每一條格式錯誤、AI 給的夾法、拿掉的退路、描述、
// has_condition、時間的白話與到期、讀 ext 的容錯、成人場景與休息的到期）。
// 不變式：見 dev/work/whitebox-5c.md「新不變式（4185～4232）」。範圍：dev/work/whitebox-plan.md 第 5 批「其餘」；起點 dev/reports/whitebox/coverage-0.md。
// 規格：EVENTS 2.4 節（condition 與 habit:<傾向> 兩行）、2.4.1 節（狀態一覽）；dev/adr/0038；dev/work/M7-engine-B.md；M7-DD7（vs）。
// 用假世界（makeWorldGame：資料的規則表含 condition_def），狀態的 id 用資料表的（cd_tipsy、cd_hungover、cd_weak_legs、cd_unbridged、cd_holding…）。

import { describe, expect, it } from 'vitest'
import type { Game, ReportDraft } from '../../src'
import { clone, effectCtx, hasLiveCondition, toMinutes } from '../../src'
import { durationText, endsAt, ifKnown, mainEffect, readExt, resolveRef, rowProblems } from '../../src/features/condition/model'
import { sceneEnded } from '../../src/features/condition/time'
import { makeActor, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, any>

const make = (): Game => makeWorldGame({
  seed: 5,
  actors: [makeActor({ id: 'mate', role: 'companion', name: '夥伴', hp: 30, ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 } } })],
  patch: { time: { day: 3, hour: 10, minute: 0 }, party: ['mate'] },
}).game
const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({ kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const resolve = (g: Game, effects: Rec[], source: 'builtin' | 'ai' = 'builtin', actor = 'pc') => g.k.effects.resolve(clone(effects) as never, effectCtx(g.k, g.state, { source, actor }))
const errs = (g: Game, e: Rec, actor = 'pc'): string => g.k.effects.validate([{ kind: 'condition', ...e }] as never, effectCtx(g.k, g.state, { source: 'builtin', actor })).map((m) => m.replace(/^effects\[0\]：/, '')).join('\n')
const fx = (g: Game, effects: Rec[], source: 'builtin' | 'ai' = 'builtin', actor = 'pc') => {
  const r = resolve(g, effects, source, actor)
  expect(r.errors).toEqual([])
  g.commit(draft(r.changes, 'test.effect'))
  return r
}
const live = (g: Game, id: string, actor = 'pc') => hasLiveCondition(g.state, actor, id, g.state.time)
const notices = (r: { clamps: Array<{ notice?: string }> }) => r.clamps.map((c) => c.notice ?? '').join('\n')

const ROW = { id: 'cd_x', name: '測試狀態', text: '說明。', duration: { hours: 1 } }

// ===================================================================================================================

describe('W5c-21 狀態表一列的格式（EVENTS 2.4.1；dev/adr/0038）', () => {
  it('合格的一列沒有問題；多的欄位、id 有冒號、name 用 habit: 開頭、沒有 text', () => {
    expect(rowProblems(ROW)).toEqual([])
    expect(rowProblems({ ...ROW, odd: 1, id: 'cd:x', name: 'habit:x', text: '' })).toEqual([
      'odd：沒有這個欄位', 'id 要是小寫英數與底線（不能有冒號）', 'name 不能用 habit: 開頭', 'text 要寫效果的說明（給 AI 與畫面讀）',
    ])
  })

  it('effects、once（不能是空的）、battle_status、on_gain、on_end、again（不能指自己）、approx、ai、tags、param（只有 habit 那一列）', () => {
    expect(rowProblems({ ...ROW, effects: 'x', once: [] })).toEqual(['effects 要是被動效果的陣列', 'once 不能是空的（沒有就不寫）'])
    expect(rowProblems({ ...ROW, once: [3] })).toEqual(['once 要是被動效果的陣列'])
    expect(rowProblems({ ...ROW, battle_status: 'A B', on_gain: [{}], on_end: 'x', again: 'cd_x' })).toEqual([
      'battle_status 要是戰鬥狀態的 id', 'on_gain 要是效果的陣列（每一筆 { kind, … }）', 'on_end 要是效果的陣列（每一筆 { kind, … }）', 'again 要是另一列的 id',
    ])
    expect(rowProblems({ ...ROW, approx: '', ai: true, tags: ['A B'], param: 'npc' })).toEqual([
      'approx 要是一句說明', 'ai 只能寫 false（AI 與玩家要的不能用）', 'tags 要是 id 的陣列', 'param 只能是 tendency_tag', '帶參數的只有 habit 那一列',
    ])
  })

  it('duration：多的欄位、hours、days、until 超出範圍、一個都沒寫', () => {
    const p = rowProblems({ ...ROW, duration: { weeks: 1, hours: 721, days: 61, until: 'never' } })
    expect(p).toEqual([
      'duration.weeks：沒有這個欄位（hours、days、until）', 'duration.hours 要是 1～720 的整數', 'duration.days 要是 1～60 的整數',
      'duration.until 要是 day_end、next_morning、rest、sleep、battle、scene、removed 其中一個',
    ])
    expect(rowProblems({ ...ROW, duration: {} })).toEqual(['duration 要寫 hours、days、until 至少一個'])
  })
})

describe('W5c-22 效果 condition 的格式錯誤一條一個原因（EVENTS 2.4；M7-DD7 的 vs）', () => {
  const g = make()
  it('多的欄位；查不到的狀態；只寫 habit 要寫成 habit:<傾向>；habit 的傾向查不到', () => {
    expect(errs(g, { id: 'cd_tipsy', odd: 1 })).toMatch(/odd：沒有這個欄位/)
    expect(errs(g, { id: '沒有這個狀態' })).toMatch(/id 要是狀態表裡的名字或 id/)
    expect(errs(g, { id: 'habit' })).toBe('習慣要寫成 habit:<傾向標籤>')
    expect(errs(g, { id: 'habit:tg_nosuch' })).toBe('id：查不到 tg_nosuch 這個傾向標籤')
    expect(errs(g, { id: 'habit:tg_tw_dom' })).toBe('')
  })

  it('end 只能寫 true、寫了 end 就只能有 id', () => {
    expect(errs(g, { id: 'cd_tipsy', end: 1 })).toBe('end 只能寫 true（拿掉這個狀態）')
    expect(errs(g, { id: 'cd_tipsy', end: true, hours: 1 })).toBe('寫了 end 就只能有 id')
  })

  it('hours、days、until、skills、amount 的範圍；表上沒有檢定效果的不能寫 skills、amount', () => {
    const p = errs(g, { id: 'cd_tipsy', hours: 0, days: 61, until: 'never', skills: [], amount: 0 })
    expect(p).toContain('hours 要是 1～720 的整數')
    expect(p).toContain('days 要是 1～60 的整數')
    expect(p).toContain('until 要是 day_end、next_morning、rest、sleep、battle、scene、removed 其中一個')
    expect(p).toContain('skills 要是基本功 id 的陣列')
    expect(p).toContain('amount 要是 -20～20、不是 0 的整數')
    expect(errs(g, { id: 'cd_pinned', amount: 1 })).toBe('「被壓住」沒有可以改基本功或數字的檢定效果（skills、amount 不能用；要改請寫 effects）')
  })

  it('vs：不是文字、查不到的人、落在的人自己、表上沒有檢定效果', () => {
    expect(errs(g, { id: 'cd_whisper', vs: '' })).toBe('vs 要是角色的 id（只對這個人的檢定）')
    expect(errs(g, { id: 'cd_whisper', vs: 'nobody' })).toBe('vs：查不到 nobody 這個角色')
    expect(errs(g, { id: 'cd_whisper', vs: 'pc' })).toBe('vs 不能是落在的那個人自己')
    expect(errs(g, { id: 'cd_whisper', vs: 'mate' })).toBe('')
    expect(errs(g, { id: 'cd_pinned', vs: 'mate' })).toMatch(/「被壓住」沒有檢定的效果/)
  })
})

describe('W5c-23 效果 condition 的夾法與描述（EVENTS 2.4：AI 一件事最多一個狀態、24 小時、±2；拿掉只有內建能做）', () => {
  it('AI 拿掉狀態不算；內建拿掉身上沒有的不算；落不到人身上的不算', () => {
    const g = make()
    const ai = resolve(g, [{ kind: 'condition', id: 'cd_tipsy', end: true }], 'ai')
    expect(ai.changes).toEqual([])
    const none = resolve(g, [{ kind: 'condition', id: 'cd_tipsy', end: true }])
    expect(none.changes).toEqual([])
    expect(notices(none)).toContain('身上本來就沒有「酒意」，這一筆沒有算。')
    const ghost = resolve(g, [{ kind: 'condition', id: 'cd_tipsy' }], 'builtin', 'nobody')
    expect(ghost.changes).toEqual([])
  })

  it('AI 給：ai: false 的不算；effects、once 拿掉照表；數字夾到 ±2；days 與超過 24 小時、until removed 換成最多 24 小時', () => {
    const g = make()
    const locked = resolve(g, [{ kind: 'condition', id: 'cd_unbridged' }], 'ai')
    expect(locked.changes).toEqual([])
    expect(notices(locked)).toContain('「拔橋」只有內建的事件能給，這一筆沒有算。')
    const r = resolve(g, [{ kind: 'condition', id: 'cd_tipsy', amount: 5, days: 3, effects: [{ check: { skills: ['negotiate'] }, amount: 1 }] }], 'ai')
    expect(notices(r)).toContain('「酒意」效果照狀態表、數字最多 ±2、最多持續 24 小時。')
    const add = r.changes.find((c) => c.op === 'actor.condition') as unknown as { until: number }
    expect(add.until).toBe(toMinutes(g.state.time) + 24 * 60)
    const r2 = resolve(g, [{ kind: 'condition', id: 'cd_tipsy', until: 'removed' }], 'ai')
    expect(notices(r2)).toContain('最多持續 24 小時')
  })

  it('描述：第一次得到、再得一次重算時間、會接下一個的再得一次、只對誰、拿掉（落在別人身上加名字）', () => {
    const g = make()
    expect(fx(g, [{ kind: 'condition', id: 'cd_lingering', hours: 48 }]).lines).toEqual(['狀態：回味（2 天）'])
    expect(fx(g, [{ kind: 'condition', id: 'cd_lingering' }]).lines).toEqual(['回味：重新算時間（4 小時）'])
    fx(g, [{ kind: 'condition', id: 'cd_tipsy' }])
    expect(fx(g, [{ kind: 'condition', id: 'cd_tipsy' }]).lines[0]).toBe('酒意又加深了（4 小時；之後會變成宿醉）')
    expect(fx(g, [{ kind: 'condition', id: 'cd_whisper', vs: 'mate' }]).lines).toEqual(['狀態：枕邊話（7 天；只對夥伴）'])
    expect(fx(g, [{ kind: 'condition', id: 'cd_lingering' }], 'builtin', 'mate').lines).toEqual(['夥伴的狀態：回味（4 小時）'])
    expect(fx(g, [{ kind: 'condition', id: 'cd_lingering', end: true }], 'builtin', 'mate').lines).toEqual(['夥伴的「回味」解除了'])
    expect(live(g, 'cd_lingering', 'mate')).toBe(false)
  })
})

describe('W5c-24 has_condition 與查表的小工具（EVENTS 2.4.1；dev/adr/0038）', () => {
  const g = make()
  const ctx = () => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

  it('has_condition：格式三條；人不存在不成立；說明句用名字，查不到的狀態沒有說明句', () => {
    expect(g.k.conditions.validate({ kind: 'has_condition', id: '', who: 3, odd: 1 } as never, 'when')).toEqual([
      'when：id 要是狀態的名字或 id（或 habit:<傾向>）', 'when：who 要是角色的 id', 'when：odd：沒有這個欄位（id、who）',
    ].map((m) => m.replace(/^when：/, '')).map((m) => expect.stringContaining(m)))
    expect(g.k.conditions.test({ kind: 'has_condition', id: 'cd_tipsy', who: 'nobody' } as never, ctx())).toBe(false)
    expect(g.k.conditions.explain({ kind: 'has_condition', id: '酒意' } as never, ctx())).toBe('身上要有「酒意」')
    expect(g.k.conditions.explain({ kind: 'has_condition', id: 'cd_nosuch' } as never, ctx())).toBeNull()
  })

  it('resolveRef：不是文字、habit:後面不是 id、habit 這一列本身都對不到；名字對得到', () => {
    expect(resolveRef(g.k, 3)).toBeNull()
    expect(resolveRef(g.k, 'habit:A B')).toBeNull()
    expect(resolveRef(g.k, 'habit:a:b')).toBeNull()
    expect(resolveRef(g.k, 'habit')).toBeNull()
    expect(resolveRef(g.k, '酒意')!.id).toBe('cd_tipsy')
  })

  it('durationText：整天的小時寫成天、好幾個用「或」接；endsAt：取先到的、沒有時間型的是 undefined', () => {
    expect(durationText({ hours: 48 })).toBe('2 天')
    expect(durationText({ hours: 5, days: 1, until: 'rest' })).toBe('5 小時或1 天或到下次休息')
    const t = { day: 3, hour: 10, minute: 0 }
    expect(endsAt(g.k, t, { until: 'rest' })).toBeUndefined()
    expect(endsAt(g.k, t, { hours: 2, days: 1 })).toBe(toMinutes(t) + 120)
  })

  it('ifKnown：沒寫成立、不是陣列不成立、all／any／not 往下看、不是物件或種類沒人登記不成立；mainEffect 沒有檢定是 null', () => {
    expect(ifKnown(g.k, undefined)).toBe(true)
    expect(ifKnown(g.k, 'x')).toBe(false)
    expect(ifKnown(g.k, [3])).toBe(false)
    expect(ifKnown(g.k, [{ kind: 'all', of: 'x' }])).toBe(false)
    expect(ifKnown(g.k, [{ kind: 'not', of: { kind: 'flag', key: 'a' } }, { kind: 'any', of: [{ kind: 'flag', key: 'b' }] }])).toBe(true)
    expect(ifKnown(g.k, [{ kind: 'no_such_kind' }])).toBe(false)
    expect(mainEffect({ effects: [{ mod: 'evade', amount: 1 } as never] })).toBeNull()
  })

  it('readExt：不是物件是空的；since 不是整數、dur 不是物件的那一筆丟掉', () => {
    const st = (v: unknown) => ({ actors: { pc: { ext: { condition: v } } } }) as never
    expect(readExt(st('x'), 'pc')).toEqual({})
    expect(readExt(st({ a: 'x', b: { since: 'x', dur: {} }, c: { since: 1, dur: 3 }, d: { since: 1, dur: { hours: 1 } } }), 'pc')).toEqual({ d: { since: 1, dur: { hours: 1 } } })
  })
})

describe('W5c-25 事件型的到期（EVENTS 2.4.1「到下一場成人場景」「到下次休息」）', () => {
  it('成人場景結束：主角與對象身上 until: scene 的拿掉、對象的那一行帶名字；沒有就不回', () => {
    const g = make()
    expect(sceneEnded(g.k, g.state, {})).toBeUndefined()
    fx(g, [{ kind: 'condition', id: 'cd_holding' }])
    fx(g, [{ kind: 'condition', id: 'cd_holding' }], 'builtin', 'mate')
    const r = sceneEnded(g.k, g.state, { with: 'mate' })!
    expect(r.changes.filter((c) => c.op === 'actor.condition' && (c as unknown as { remove?: boolean }).remove).map((c) => (c as unknown as { id: string }).id).sort()).toEqual(['mate', 'pc'])
    expect(r.lines).toContain('夥伴：忍著退了。')
  })

  it('時間到：同一個 id 還有一筆沒過期的不算到期；酒意記了 again 的到期換成宿醉', () => {
    const g = make()
    fx(g, [{ kind: 'condition', id: 'cd_tipsy' }])
    fx(g, [{ kind: 'condition', id: 'cd_tipsy' }])
    g.commit(draft([{ op: 'time', minutes: 5 * 60 }], 'test.wait'))
    expect(live(g, 'cd_tipsy')).toBe(false)
    expect(live(g, 'cd_hungover')).toBe(true)
    const end = g.state.reports.filter((r) => r.action === 'condition.end').at(-1)!
    expect(end.outcome.result).toBe('again')
    expect(end.outcome.summary).toContain('酒意退了，接著是宿醉。')
  })
})
