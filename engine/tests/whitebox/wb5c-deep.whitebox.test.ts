// 白箱第 5c 批（W5c-31～W5c-38）：features/deep 沒走到的分支（規則表與海域的格式每一條、壞鍵退回預設、讀存檔的容錯、
// 倒影與等級照深度挑、海域的篩選、ai.net 與 report.where 的回答、開一趟的擋法）。
// 不變式：見 dev/work/whitebox-5c.md「新不變式（4185～4232）」。範圍：dev/work/whitebox-plan.md 第 5 批「其餘」；起點 dev/reports/whitebox/coverage-0.md。
// 規格：CYBERSPACE 8.6 節（一趟潛水、海域、海況、沉積）；DATA 第 10 節；dev/adr/0021 第十節、W64～W70；dev/work/M6-deep.md；M6-deep-seas（地形）；0cv（ai.net）。
// 內容用最小的假 k.content（只有 hasKind/get/list/has）；不讀 engine/data。

import { describe, expect, it } from 'vitest'
import type { Change, GameState, ReportDraft } from '../../src'
import { ActionBlocked } from '../../src'
import {
  DEFAULT_DEEP, DEFAULT_TERRAIN, deepAfter, deepChange, deepRuleProblems, deepRules, deepSeaProblems, gradeAt, mirrorFoeAt, mirrorFoes, readDeep, runOf, seaSediment, stateEffects, terrainRuleProblems,
} from '../../src/features/deep/model'
import { netPlace } from '../../src/features/deep/net'
import { fragmentsAll, fragmentsOpen, rollSea, seaOpen, sourceAllowed } from '../../src/features/deep/seas'
import { bossAlive, isLastSheet, layerOf, startTrip } from '../../src/features/deep/trip'
import { reportWhere } from '../../src/features/deep/where'
import { itemExists, itemName } from '../../src/features/deep/util'
import { makeState } from '../../src/testkit'

type Rec = Record<string, any>

/** 最小的假 k.content：kinds 是 種類 → id → 內容。 */
function fakeK(kinds: Record<string, Record<string, Rec>>): any {
  return {
    content: {
      hasKind: (kind: string) => kind in kinds,
      get: (kind: string, id: string) => kinds[kind]?.[id],
      has: (kind: string, id: string) => !!kinds[kind]?.[id],
      list: (kind: string) => Object.values(kinds[kind] ?? {}),
    },
  }
}

const RUN: Rec = { id: 'd1', since: 0, depth: 1, seas: ['sea_1'], sea: 'sea_1', state: 'calm', layer: 1, seed: 7, boss: 'whale', float1: false }

describe('W5c-31 deep_rule 的格式（DATA 第 10 節；CYBERSPACE 8.6 節；每一條規則各自一句）', () => {
  it('region、比例、整數、dream_foe、bosses：每一種寫錯各一句', () => {
    expect(deepRuleProblems({ region: 3 })).toEqual(['region 要是 net_region 的那一筆（物件）'])
    expect(deepRuleProblems({ region: { map_kind: 'net', pressure: 'heat' } })).toEqual(["region.map_kind 要是 'deep'", "region.pressure 要是 'sink'（深海的壓力條是沉溺）"])
    expect(deepRuleProblems({ fragment_share: 1.5, axis_share: -0.1, float_layer1: '0.5' })).toEqual(['fragment_share 要是 0～1 的數字', 'axis_share 要是 0～1 的數字', 'float_layer1 要是 0～1 的數字'])
    expect(deepRuleProblems({ calm_at: 101, colony_sink: -1, down_sink: 21, habit_days: 1.5 })).toEqual(['calm_at 要是 0～100 的整數', 'colony_sink 要是 0～100 的整數', 'down_sink 要是 0～20 的整數', 'habit_days 要是 0～365 的整數'])
    expect(deepRuleProblems({ dream_foe: 3 })).toEqual(['dream_foe 要是敵人的 id'])
    expect(deepRuleProblems({ bosses: [] })).toEqual(['bosses 要是 { whale: [敵人 id], vortex: [敵人 id] }'])
    expect(deepRuleProblems({ bosses: { whale: 'en_a', kraken: [] } })).toEqual(['bosses.kraken 不是這個鍵（whale 鯨落、vortex 漩渦之心）', 'bosses.whale 要是 id 的陣列'])
    expect(deepRuleProblems({ bosses: { whale: ['en_a'] } })).toEqual([])
  })

  it('states：不是陣列或超過二十列、列不是物件、id 重複、名字、效果的鍵與值', () => {
    expect(deepRuleProblems({ states: [] })).toEqual(['states 要是一到二十列的海況（d8 是八列）'])
    expect(deepRuleProblems({ states: Array.from({ length: 21 }, (_, i) => ({ id: `s${i}` })) })).toEqual(['states 要是一到二十列的海況（d8 是八列）'])
    expect(deepRuleProblems({ states: [3, { id: 'a' }, { id: 'a', name: '' }] })).toEqual(['states[0] 要是 { id, effects, name? }', 'states[2].id a 重複', 'states[2].name 要有名字'])
    const p = deepRuleProblems({ states: [{ id: 'a', effects: { sink_plus: 7, grade_plus: 2, boss: 'kraken', event: 1, wat: true } }, { id: 'b', effects: 'x' }] })
    expect(p).toContain('states[0].effects.sink_plus 要是 0～6 的整數')
    expect(p).toContain('states[0].effects.boss 要是 whale、vortex')
    expect(p).toContain('states[0].effects.event 要是 true')
    expect(p.some((m) => m.startsWith('states[0].effects.wat 不是可以用的鍵'))).toBe(true)
    expect(p.some((m) => m.startsWith('states[1].effects 要是海況的效果'))).toBe(true)
    expect(p.some((m) => m.startsWith('states[0].effects.grade_plus'))).toBe(false)
  })

  it('sediment：要剛好六列；列不是物件、sea 不是 true、items 不是 id 陣列、名字、兩樣都沒寫', () => {
    expect(deepRuleProblems({ sediment: [{ sea: true }] })).toEqual(['sediment 要是六列（d6）'])
    const rows = [1, { sea: 1 }, { items: 'it_a' }, { sea: true, name: '' }, {}, { items: ['it_a'] }]
    expect(deepRuleProblems({ sediment: rows })).toEqual([
      'sediment[0] 要是 { sea?, items?, name? }', 'sediment[1].sea 要是 true', 'sediment[2].items 要是 id 的陣列', 'sediment[3].name 要有名字', 'sediment[4] 要寫 sea: true 或 items（物品 id 的陣列）',
    ])
  })

  it('terrain（M6-deep-seas）與 grade_by_depth：範圍、清單、比例、倒影、不認得的鍵', () => {
    expect(terrainRuleProblems([])).toEqual(['terrain 要是一個物件（八種地形的數字）'])
    expect(terrainRuleProblems({ silent_far: 5, shape_marks: [], mirror_share: 2, mirror_foe: [], wat: 1 })).toEqual([
      'terrain.silent_far 要是 2～4 的整數', 'terrain.shape_marks 要是一到二十個文字的陣列', 'terrain.mirror_share 要是 0～1 的數字',
      'terrain.mirror_foe 要是敵人的 id，或依深度的一到二十個敵人 id（第 1 項是深度 1，往後用最後一項）', 'terrain.wat 不是可以用的鍵',
    ])
    expect(terrainRuleProblems({ mirror_foe: ['en_a', 'en_b'], wardrobe_tags: ['social'] })).toEqual([])
    expect(deepRuleProblems({ terrain: 1 })).toEqual(['terrain 要是一個物件（八種地形的數字）'])
    expect(deepRuleProblems({ grade_by_depth: [4, 6] })).toEqual(['grade_by_depth 要是等級（1～5）的陣列，第一項是深度 1'])
    expect(deepRuleProblems({ grade_by_depth: [] })).toHaveLength(1)
  })
})

describe('W5c-32 deep_sea 的格式（M6-deep-seas：地形是封閉的八個鍵，值是 true；sediment、habit、creatures）', () => {
  it('每一欄寫錯各一句；axis 收 costume（等於 look）', () => {
    expect(deepSeaProblems({ name: '海', axis: 'costume' })).toEqual([])
    const p = deepSeaProblems({ name: '', axis: 'mind', terrain: { tether: 1, lava: true }, sediment: [3], habit: 'Bad Tag', creatures: 'en_a' })
    expect(p[0]).toBe('name 要有海域的名字')
    expect(p[1]).toMatch(/^axis 要是 /)
    expect(p).toContain('terrain.tether 要是 true')
    expect(p.some((m) => m.startsWith('terrain.lava 不是可以用的地形'))).toBe(true)
    expect(p).toContain('sediment 要是物品 id，或物品 id 的陣列（這個海域特有的沉積）')
    expect(p.some((m) => m.startsWith('habit 要是習慣標籤'))).toBe(true)
    expect(p).toContain('creatures 要是 id 的陣列')
    expect(deepSeaProblems({ name: '海', axis: 'body', terrain: [] })[0]).toMatch(/^terrain 要是一個物件/)
    expect(deepSeaProblems({ name: '海', axis: 'body', sediment: 'it_a' })).toEqual([])
  })
})

describe('W5c-33 規則表蓋在預設上（dev/adr/0021 第十節：壞的鍵退回預設；物件往下合併一層）', () => {
  it('沒有 deep_rule 這個種類是預設；壞的頂層鍵退回預設、好的照用', () => {
    expect(deepRules(fakeK({}))).toEqual(DEFAULT_DEEP)
    const r = deepRules(fakeK({ deep_rule: { default: { id: 'default', calm_at: 999, down_sink: 3, grade_by_depth: [9] } } }))
    expect(r.calm_at).toBe(DEFAULT_DEEP.calm_at)
    expect(r.down_sink).toBe(3)
    expect(r.grade_by_depth).toEqual(DEFAULT_DEEP.grade_by_depth)
  })

  it('region 寫了的欄位蓋在預設的區上（sink、layer 往下合併）；bosses 只寫一種時另一種是空的；terrain 合併一層', () => {
    const r = deepRules(fakeK({ deep_rule: { default: { id: 'default', region: { name: '別的深海', sink: { rate: 9 } }, bosses: { whale: ['en_w'] }, terrain: { tether_hit: 3 } } } }))
    expect(r.region.name).toBe('別的深海')
    expect((r.region as Rec).sink).toEqual({ ...((DEFAULT_DEEP.region as Rec).sink ?? {}), rate: 9 })
    expect(r.bosses).toEqual({ whale: ['en_w'], vortex: [] })
    expect(r.terrain).toEqual({ ...DEFAULT_TERRAIN, tether_hit: 3 })
    // region 壞了：整個退回預設
    expect(deepRules(fakeK({ deep_rule: { default: { id: 'default', region: { map_kind: 'net' } } } })).region).toEqual(DEFAULT_DEEP.region)
  })
})

describe('W5c-34 讀存檔的容錯（state.ext.deep：壞的欄位當沒有；寫回什麼都沒有是清掉）', () => {
  it('不是物件、seq 是負的、last 的結法不認得或 depth 不是整數：當沒有；since 壞了是 0；reported 只收 true', () => {
    expect(readDeep({ ext: { deep: 'x' } } as never)).toEqual({ seq: 0 })
    expect(readDeep({ ext: { deep: { seq: -2, last: { how: 'drown', depth: 1 } } } } as never)).toEqual({ seq: 0 })
    expect(readDeep({ ext: { deep: { seq: 3, last: { how: 'surface', depth: 2.5 } } } } as never)).toEqual({ seq: 3 })
    expect(readDeep({ ext: { deep: { last: { how: 'colony', depth: 2, seas: ['a', 3], since: 'x', reported: 'yes' } } } } as never).last).toEqual({ how: 'colony', depth: 2, seas: ['a'], since: 0 })
    expect(readDeep({ ext: { deep: { last: { how: 'defeat', depth: 1, since: 60, reported: true } } } } as never).last).toEqual({ how: 'defeat', depth: 1, seas: [], since: 60, reported: true })
  })

  it('塑形的累計：每人只留文字；全部空的沒有 marks 這一欄', () => {
    expect(readDeep({ ext: { deep: { marks: { pc: ['花紋', 3], npc: [] } } } } as never).marks).toEqual({ pc: ['花紋'] })
    expect(readDeep({ ext: { deep: { marks: { npc: [1] } } } } as never).marks).toBeUndefined()
  })

  it('一趟：缺必要欄位當沒有；boss 不認得當鯨落、float1 只收 true、pending/leaving/map/net/downed 壞了拿掉', () => {
    expect(readDeep({ ext: { deep: { run: { ...RUN, layer: 'x' } } } } as never).run).toBeUndefined()
    const run = readDeep({ ext: { deep: { run: { ...RUN, seas: 'x', boss: 'kraken', float1: 1, pending: 'other', leaving: 'down', map: 3, net: null, downed: 'pc', terrain_x: 1 } } } } as never).run!
    expect(run.seas).toEqual([])
    expect(run.boss).toBe('whale')
    expect(run.float1).toBe(false)
    for (const key of ['pending', 'leaving', 'map', 'net', 'downed']) expect(key in run).toBe(false)
    expect(run.terrain_x).toBe(1)
    const ok = readDeep({ ext: { deep: { run: { ...RUN, boss: 'vortex', float1: true, pending: 'current', leaving: 'surface', map: 'm', net: 'n', downed: ['pc', 4] } } } } as never).run!
    expect([ok.boss, ok.float1, ok.pending, ok.leaving, ok.map, ok.net, ok.downed]).toEqual(['vortex', true, 'current', 'surface', 'm', 'n', ['pc']])
    expect(runOf({ ext: {} } as never)).toBeNull()
  })

  it('deepChange：什麼都沒有寫 null（清掉）；有 seq 就寫；deepAfter 用草稿最後一筆，沒有就是現在的', () => {
    expect(deepChange({ seq: 0 })).toEqual({ op: 'ext', key: 'deep', value: null })
    expect(deepChange({ seq: 1 }).value).toEqual({ seq: 1 })
    const state = { ext: { deep: { seq: 5 } } } as unknown as GameState
    expect(deepAfter(state, []).seq).toBe(5)
    const changes: Change[] = [{ op: 'ext', key: 'deep', value: { seq: 6 } }, { op: 'ext', key: 'other', value: { seq: 1 } } as Change, { op: 'ext', key: 'deep', value: null }]
    expect(deepAfter(state, changes)).toEqual({ seq: 0 })
  })
})

describe('W5c-35 照深度挑（倒影、敵人等級）與海域特有的沉積（M6-deep-seas 鏡面；CYBERSPACE 8.6 節 grade_by_depth）', () => {
  it('mirrorFoeAt：文字原樣；陣列照深度、深度 0 當 1、超過用最後一項；空陣列是空字串；mirrorFoes 不重複', () => {
    expect(mirrorFoeAt({ mirror_foe: 'en_a' }, 9)).toBe('en_a')
    expect(mirrorFoeAt({ mirror_foe: ['en_a', 'en_b'] }, 0)).toBe('en_a')
    expect(mirrorFoeAt({ mirror_foe: ['en_a', 'en_b'] }, 5)).toBe('en_b')
    expect(mirrorFoeAt({ mirror_foe: [] }, 1)).toBe('')
    expect(mirrorFoes({ mirror_foe: ['en_a', 'en_a', 'en_b'] })).toEqual(['en_a', 'en_b'])
    expect(mirrorFoes({ mirror_foe: 'en_a' })).toEqual(['en_a'])
  })

  it('gradeAt：深度超過清單用最後一項、深度 0 當 1；清單是空的退回 4', () => {
    const r = { ...DEFAULT_DEEP, grade_by_depth: [2, 3] }
    expect(gradeAt(r, 0)).toBe(2)
    expect(gradeAt(r, 7)).toBe(3)
    expect(gradeAt({ ...DEFAULT_DEEP, grade_by_depth: [] }, 1)).toBe(4)
  })

  it('seaSediment：沒有海域或沒寫是空的；文字一件；陣列只留文字；stateEffects 查不到是空的', () => {
    expect(seaSediment(undefined)).toEqual([])
    expect(seaSediment({})).toEqual([])
    expect(seaSediment({ sediment: 'it_a' })).toEqual(['it_a'])
    expect(seaSediment({ sediment: ['it_a', 3 as never] })).toEqual(['it_a'])
    expect(seaSediment({ sediment: 3 as never })).toEqual([])
    expect(stateEffects(DEFAULT_DEEP, 'zz')).toEqual({})
  })

  it('itemName／itemExists：沒有物品這個種類用 id、當作不在', () => {
    expect(itemName(fakeK({}), 'it_a')).toBe('it_a')
    expect(itemExists(fakeK({}), 'it_a')).toBe(false)
    expect(itemName(fakeK({ item: { it_a: { id: 'it_a' } } }), 'it_a')).toBe('it_a')
  })
})

describe('W5c-36 海域的篩選（CYBERSPACE 8.6 節「海域」；dev/adr/0021 W64：一軸的流竄 AI 全被篩掉，那一軸的海域不出現）', () => {
  const rules = (off: string[]) => ({ contentOff: off }) as never
  it('sourceAllowed：null 一律出現；查不到流竄 AI 看 source 字串；查得到看 filter 與 tag', () => {
    const k = fakeK({ rogue_ai: { ai_a: { id: 'ai_a', filter: 'f_a', tag: 't_a' } } })
    expect(sourceAllowed(k, { rules: rules(['x']) } as never, null)).toBe(true)
    expect(sourceAllowed(k, { rules: rules(['ai_z']) } as never, 'ai_z')).toBe(false)
    expect(sourceAllowed(k, { rules: rules(['t_a']) } as never, 'ai_a')).toBe(false)
    expect(sourceAllowed(k, { rules: rules(['ai_a']) } as never, 'ai_a')).toBe(true)
    expect(sourceAllowed(fakeK({}), { rules: rules([]) } as never, 'ai_z')).toBe(true)
  })

  it('fragmentsAll：沒有敵人種類是空的；source 不是文字當 null、rank 預設 minion、zone 預設空字串；照 id 排', () => {
    expect(fragmentsAll(fakeK({}))).toEqual([])
    const k = fakeK({ enemy: { z: { id: 'z', fragment: { axis: 'body', source: 3 } }, a: { id: 'a', rank: 'elite', fragment: { axis: 'costume', source: 'ai_a', zone: 'welcome', lord: true } }, n: { id: 'n' } } })
    expect(fragmentsAll(k)).toEqual([
      { id: 'a', axis: 'look', source: 'ai_a', lord: true, rank: 'elite', zone: 'welcome' },
      { id: 'z', axis: 'body', source: null, lord: false, rank: 'minion', zone: '' },
    ])
    expect(fragmentsOpen(k, { rules: rules(['ai_a']) } as never).map((f) => f.id)).toEqual(['z'])
  })

  it('seaOpen：axis 壞了不出現；沒有那一軸的碎片照樣出現；有但全被篩掉不出現', () => {
    const k = fakeK({ enemy: { a: { id: 'a', fragment: { axis: 'body', source: 'ai_a' } } } })
    expect(seaOpen(k, { rules: rules([]) } as never, { axis: 'mind' })).toBe(false)
    expect(seaOpen(k, { rules: rules([]) } as never, { axis: 'sense' })).toBe(true)
    expect(seaOpen(k, { rules: rules(['ai_a']) } as never, { axis: 'body' })).toBe(false)
  })

  it('rollSea：沒有擲得到的海域、或海況是空的：null', () => {
    const state = makeState()
    expect(rollSea(fakeK({}), state, DEFAULT_DEEP, 'd1', 1, [])).toBeNull()
    const k = fakeK({ deep_sea: { s1: { id: 's1', name: '海', axis: 'body' } } })
    expect(rollSea(k, state, { ...DEFAULT_DEEP, states: [] }, 'd1', 1, [])).toBeNull()
    expect(rollSea(k, state, DEFAULT_DEEP, 'd1', 1, ['s1'])).toBeNull()
    expect(rollSea(k, state, DEFAULT_DEEP, 'd1', 1, [])?.sea.id).toBe('s1')
  })
})

describe('W5c-37 ai.net 與 report.where 的回答（0cv：說這是網內；CYBERSPACE 8.6 節每個海域兩層）', () => {
  const withRun = (run: Rec | null): GameState => {
    const s = makeState()
    if (run) s.ext.deep = { seq: 1, run }
    return s
  }

  it('netPlace：不在潛水裡不回答；海域查不到用 id、沒有軸的說明；pending 說停在分岔；層數壞了夾在兩層之內', () => {
    expect(netPlace(fakeK({}), withRun(null))).toBeUndefined()
    const a = netPlace(fakeK({}), withRun({ ...RUN, layer: 9 }))!
    expect(a.place!.name).toBe('sea_1')
    expect(a.place!.what).toBe('網內，牆外深海的一片海域；現在在海域的中心')
    const b = netPlace(fakeK({ deep_sea: { sea_1: { id: 'sea_1', name: '暖流', axis: 'sense' } } }), withRun({ ...RUN, pending: 'current' }))!
    expect(b.place!.what).toBe('網內，牆外深海的一片海域（偏向感官這一軸）；這一片走完了，停在海流分岔的地方')
    expect(netPlace(fakeK({}), withRun({ ...RUN, layer: 0 }))!.place!.what).toContain('現在在海域的外圍')
  })

  it('reportWhere：沒有一趟、草稿也不是開一趟的：不回答；開一趟的草稿讀它最後一筆 ext；pending 只寫海域；層數超過兩層只寫海域', () => {
    const k = fakeK({})
    expect(reportWhere(k, withRun(null))).toBeUndefined()
    expect(reportWhere(k, withRun(null), { action: 'deep.choice', changes: [] } as unknown as ReportDraft)).toBeUndefined()
    expect(reportWhere(k, withRun(null), { action: 'deep.sea', changes: [{ op: 'flag', key: 'x', value: true }] } as unknown as ReportDraft)).toBeUndefined()
    const draft = { action: 'deep.sea', changes: [{ op: 'ext', key: 'deep', value: { seq: 1, run: { ...RUN, sea: 'sea_old' } } }, { op: 'ext', key: 'deep', value: { seq: 1, run: RUN } }] } as unknown as ReportDraft
    expect(reportWhere(k, withRun(null), draft)).toEqual({ rank: 30, label: ['深海', 'sea_1・海域的外圍'] })
    expect(reportWhere(k, withRun({ ...RUN, pending: 'current' }))).toEqual({ rank: 30, label: ['深海', 'sea_1'] })
    expect(reportWhere(k, withRun({ ...RUN, layer: 3 }))).toEqual({ rank: 30, label: ['深海', 'sea_1'] })
  })

  it('地圖實例沒有 ext.net：首領不算活著、不是最後一層、層數用記著的', () => {
    const s = withRun(RUN)
    expect(bossAlive(s, 'm_none', 'a')).toBe(false)
    expect(isLastSheet(s, 'm_none', 'a')).toBe(false)
    expect(layerOf(s, { ...RUN, map: 'm_none', layer: 2 } as never)).toBe(2)
  })
})

describe('W5c-38 開一趟的擋法（dev/work/M6-deep.md：setup.from 只收 wall 或 colony；已經在深海、戰鬥中、沒有海域）', () => {
  const blocked = (fn: () => unknown): string => {
    try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
    return ''
  }
  const origin = { by: 'test', ref: 'x' } as never
  it('每一條擋法各一句；都不改狀態', () => {
    const k = fakeK({})
    const s = makeState()
    const before = JSON.stringify(s)
    expect(blocked(() => startTrip(k, s, { from: 'sky' }, origin))).toBe("深海現在只從牆或渡口進來（setup.from 要是 'wall' 或 'colony'）。")
    expect(blocked(() => startTrip(k, s, null, origin))).toContain('setup.from')
    expect(blocked(() => startTrip(k, { ...s, ext: { deep: { seq: 1, run: RUN } } } as GameState, { from: 'wall' }, origin))).toBe('你已經在深海裡了。')
    expect(blocked(() => startTrip(k, { ...s, battle: {} } as unknown as GameState, { from: 'wall' }, origin))).toBe('正在戰鬥，先把這一場打完。')
    expect(blocked(() => startTrip(k, s, { from: 'colony' }, origin))).toBe('深海裡沒有可以去的海域（內容裡沒有海域，或對應的流竄 AI 都被內容篩選關掉了）。')
    expect(JSON.stringify(s)).toBe(before)
  })
})
