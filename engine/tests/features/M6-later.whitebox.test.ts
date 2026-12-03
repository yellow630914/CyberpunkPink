// 白箱測試（M6 收尾・丙）：features/later（效果 later、feed；model.ts 的格式與存檔讀回）。
// 規格：DATA 第 4 節「later」「feed」兩張表（約 450～545 行）；dev/work/M6-later.md；dev/adr/0021 第九節。
// 補的是覆蓋率報告上沒走到的分支：later 的每一條格式錯誤（at 不是物件、feed 超過 10 則、state 與 event 的形狀、effects 不是陣列、requires 的旗標簡寫）、
// later_rule 的每一條、requires 簡寫展開的邊角、存檔裡形狀不對的列與貼文。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Kernel } from '../../src'
import { effectCtx } from '../../src'
import { directorFeature } from '../../src/features/director'
import { laterConditionsOf, laterFeature, readLater } from '../../src/features/later'
import { ruleProblems } from '../../src/features/later/model'
import { npcsFeature } from '../../src/features/npcs'
import { socialFeature } from '../../src/features/social'
import { makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, unknown>

const STUBS: Feature = {
  id: 'later_wb_stubs',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: () => false })
    k.changes.register<Change & { who: string }>({ op: 'roster.leave', owner: 'test', validate: () => [], apply: () => undefined })
  },
}
const PACK: ContentPack = {
  id: 'later_wb',
  content: {
    faction: [{ id: 'f_x', name: '甲幫', short: '甲', class: 'street' }],
    district: [{ id: 'd_a', name: '甲區', grade: 1 }], block: [], path: [],
    name_pool: [{ id: 'np', family: ['陸'], given: ['守仁'] }],
    npc_gen: [{ id: 'ng_a', district: 'd_a', citizens: 0, runners: 0, occupations: [], factions: [], names: ['np'] }],
    npc: [{ id: 'npc_ann', name: '安', kind: 'citizen', age: 28, wealth: 3, gender: 'female', home: { district: 'd_a' }, haunts: [{ district: 'd_a' }] }],
    event_scope: [{ id: 'rare', triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
    event: [{ id: 'ev_guilt', scope: 'rare', triggers: ['enter_block'], blocking: false, text: '通知' }],
  } as unknown as ContentPack['content'],
}
const game = () => makeGame({ features: [STUBS, meterFeature(testMeter({ kind: 'hostility', name: '敵對值', keyed: 'faction' })), npcsFeature, socialFeature, directorFeature, laterFeature], content: [PACK], seed: 7, actors: [], patch: { location: { district: 'd_a' } } }).game
const check = (later: Rec): string[] => {
  const g = game()
  return g.k.effects.validate([{ kind: 'later', npc: 'npc_ann', after_hours: 2, life: '搬家了', ...later }], effectCtx(g.k, g.state, { source: 'builtin' }))
}
const has = (p: string[], re: RegExp): boolean => p.some((m) => re.test(m))

describe('效果 later 的格式（DATA 第 4 節 later 表）每一條錯誤', () => {
  it('after_hours 與 at 都寫、都不寫', () => {
    expect(has(check({ at: { day_offset: 1, slot: 'night' } }), /after_hours 與 at 要寫其中一個/)).toBe(true)
    expect(has(check({ after_hours: undefined }), /after_hours 與 at 要寫其中一個/)).toBe(true)
  })

  it('at 不是物件、day_offset 超出、slot 不認得、多了別的鍵', () => {
    expect(has(check({ after_hours: undefined, at: 'tomorrow' }), /at 要是 \{ day_offset, slot \}/)).toBe(true)
    const p = check({ after_hours: undefined, at: { day_offset: 400, slot: 'lunch', hour: 3 } })
    expect(has(p, /at\.day_offset 要是 0～365 的整數/)).toBe(true)
    expect(has(p, /at\.slot 要是時段 id/)).toBe(true)
    expect(has(p, /at\.hour：只有 day_offset、slot/)).toBe(true)
  })

  it('feed 超過 10 則、裡面有不是物件的', () => {
    const post = { who: 'npc_ann', as: 'party', text: '好' }
    expect(has(check({ feed: Array.from({ length: 11 }, () => post) }), /feed 要是貼文（物件）的陣列，最多 10 則/)).toBe(true)
    expect(has(check({ feed: [post, 'x'] }), /feed 要是貼文/)).toBe(true)
  })

  it('state 不是物件、多了別的鍵；event 不是物件、沒有 id、多了別的鍵、p 超出', () => {
    expect(has(check({ state: '忙' }), /state 要是 \{ name, hours \}/)).toBe(true)
    expect(has(check({ state: { name: '忙', hours: 2, mood: 1 } }), /state\.mood：只有 name、hours/)).toBe(true)
    expect(has(check({ event: 'ev_guilt' }), /event 要是 \{ id, p\? \}/)).toBe(true)
    expect(has(check({ event: { p: 0.5 } }), /event 要是 \{ id, p\? \}/)).toBe(true)
    const p = check({ event: { id: 'ev_guilt', p: 2, when: 'x' } })
    expect(has(p, /event\.p 要是 0～1 的數字/)).toBe(true)
    expect(has(p, /event\.when：只有 id、p/)).toBe(true)
  })

  it('effects 不是陣列（帶了 repeat_days）；requires 的旗標簡寫寫成字串', () => {
    expect(has(check({ repeat_days: 7, effects: { kind: 'affinity' } }), /effects 要是效果（物件）的陣列/)).toBe(true)
    expect(has(check({ requires: { flags_any: 'met_ann' } }), /requires\.flags_any 要是旗標的陣列/)).toBe(true)
    expect(has(check({ requires: [{ flags: ['a'] }, 3] }), /requires\[1\]：要是條件（物件）/)).toBe(true)
  })

  it('寫對的不報錯（對照）', () => {
    expect(check({ requires: { flags: ['a'], flags_none: ['b'] }, state: { name: '忙', hours: 2 }, event: { id: 'ev_guilt', p: 0.5 } })).toEqual([])
  })
})

describe('later_rule（DATA later_rule 表）', () => {
  it('id 不是 default、passerby 空的或太長、名字超過 20 字、feed_max 與 knows_affinity 超出', () => {
    expect(ruleProblems({ id: 'x' })).toEqual(['id 要是 default（later_rule 只有一份規則）'])
    expect(ruleProblems({ id: 'default', passerby: [] })).toEqual(['passerby 要是 1～50 個名字的陣列'])
    expect(ruleProblems({ id: 'default', passerby: ['名'.repeat(21)] })).toEqual(['passerby 的每個名字要是 20 字以內的字串'])
    expect(ruleProblems({ id: 'default', feed_max: 0, knows_affinity: 101 })).toEqual(['feed_max 要是 1～500 的整數', 'knows_affinity 要是 −100～100 的整數'])
  })
})

describe('requires 的展開與存檔讀回', () => {
  it('laterConditionsOf：flags_any 是空陣列不產生 any；寫了 kind 的條件原樣；不是物件、null 略過', () => {
    expect(laterConditionsOf(null)).toEqual([])
    expect(laterConditionsOf({ flags_any: [] })).toEqual([])
    expect(laterConditionsOf([{ flags_any: ['a', 'b'] }, { kind: 'flag', key: 'c' }, 3])).toEqual([
      { kind: 'any', of: [{ kind: 'flag', key: 'a' }, { kind: 'flag', key: 'b' }] },
      { kind: 'flag', key: 'c' },
    ])
  })

  it('readLater：形狀不對的列與貼文拿掉；列裡壞的貼文、旗標、state、event 各自拿掉；__proto__ 旗標不收', () => {
    const flags = JSON.parse('{"ok": true, "__proto__": true, "bad": {"x": 1}}')
    const s = readLater({ ext: { later: {
      queue: [
        { seq: 1, at: 10, npc: 'npc_ann', feed: [{ who: 'npc_ann', as: 'party', text: 'a', delay_hours: 0, audience: { knows: '' } }, { who: 'x' }], flags, state: { name: '忙', hours: 0 }, event: { id: 'ev', p: 'x' } },
        { seq: 'x', at: 1, npc: 'n' },
      ],
      posts: [{ seq: 2, at: 1, who: 'npc_ann', as: 'witness', text: 't', audience: { district: 'd_a', knows: 3 }, tags: [] }, { seq: 3 }],
      seq: -5,
    } } })
    expect(s.queue).toHaveLength(1)
    const row = s.queue[0]!
    expect(row.feed).toEqual([{ who: 'npc_ann', as: 'party', text: 'a' }])
    expect(row.flags).toEqual({ ok: true })
    expect(row.state).toBeUndefined()
    expect(row.event).toEqual({ id: 'ev' })
    expect(s.posts).toEqual([{ seq: 2, at: 1, who: 'npc_ann', as: 'witness', text: 't', audience: { district: 'd_a' } }])
    expect(s.seq).toBe(2)
  })
})
