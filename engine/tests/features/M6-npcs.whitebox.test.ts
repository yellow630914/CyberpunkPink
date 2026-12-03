// 白箱測試（M6 收尾・丙）：features/npcs 的 M6 新增與大改——NPC 的日子（life.ts 的變更、效果 npc_news／npc_state、設定）與生成時的身材帶（generate.ts 的 figure）。
// 規格：NPC_SYSTEM 13.9 節（身材帶與加權）、NPC 的日子（dev/work/M6-npc-life.md）；DATA npc_rule.figure（M6-data-seams 第 6 項）；dev/adr/0021 W41（npc_news、npc_state 是 ai: false）。
// 補的是覆蓋率報告上沒走到的分支：六種 npcs.life.* 變更的每一條驗證錯誤與 apply 的另一支（資料上的 NPC 寫 over、搬去有常去街區的那一區）、
// 效果查不到人時的夾值、設定的每一種壞值、身材帶全被排除時的退路與基本權重全是 0。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Game, GameState, Kernel } from '../../src'
import { clone, toMinutes } from '../../src'
import { lifeSettings, npcOf, npcRuleProblems, npcsFeature, readNpcs, setLifeSettings } from '../../src/features/npcs'
import { figureWeights, generateNpc } from '../../src/features/npcs/generate'
import { DEFAULT_NPC_RULES, npcRules } from '../../src/features/npcs/model'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const STUBS: Feature = {
  id: 'npcs_wb_stubs',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: () => false })
    k.conditions.register<{ kind: string; npc?: string }>({ kind: 'contract', owner: 'test', validate: () => [], test: () => false })
  },
}
const pack = (more: Rec = {}): ContentPack => ({
  id: 'npcs_wb',
  content: {
    district: [{ id: 'd_a', name: '甲區', grade: 1 }, { id: 'd_b', name: '乙區', grade: 1 }],
    block: [], path: [], faction: [],
    name_pool: [{ id: 'np', family: ['陸', '周'], given: ['守仁', '曉雯', '志明'] }],
    npc_gen: [{ id: 'ng_a', district: 'd_a', citizens: 2, runners: 0, occupations: [], factions: [], names: ['np'] }],
    npc: [{ id: 'npc_fixed', name: '固定的人', kind: 'citizen', age: 30, gender: 'female', wealth: 2, home: { district: 'd_a' }, haunts: [{ district: 'd_a' }, { district: 'd_b', block: 'b_b1' }] }],
    ...more,
  } as unknown as ContentPack['content'],
})
const game = (more: Rec = {}): Game => makeGame({ features: [STUBS, npcsFeature], content: [pack(more)], seed: 7, actors: [makeActor({ id: 'c1', name: '同伴', role: 'companion' })], patch: { location: { district: 'd_a' } } }).game

/** 一種變更的驗證（直接問登錄表；不經過提交）。 */
const problems = (g: Game, c: Rec, state: GameState = g.state): string[] => g.k.changes.get(c.op)!.validate(state, c as never)
/** 驗過再套在一份複本上，回傳套完的狀態。 */
function applied(g: Game, ...cs: Rec[]): GameState {
  const st = clone(g.state)
  g.k.changes.applyAll(st, cs as never)
  return st
}
const AT = { day: 3, hour: 10, minute: 0 }
const genNpc = (id: string, more: Rec = {}): Rec => ({ id, name: '新來的人', kind: 'citizen', age: 25, gender: 'female', wealth: 1, home: { district: 'd_a' }, haunts: [{ district: 'd_a' }], flags: [], ...more })

// ===================================================================================================================
// 變更 npcs.life.*
// ===================================================================================================================

describe('npcs.life.join（搬來一個人）', () => {
  it('驗證：district 不是 id、npc 不是物件或已經在生成名單裡、未成年、seq 是負的——各一句', () => {
    const g = game()
    expect(problems(g, { op: 'npcs.life.join', district: '', npc: genNpc('gen_x'), seq: 1 })).toEqual(['district 要是 id'])
    expect(problems(g, { op: 'npcs.life.join', district: 'd_a', npc: 'gen_x', seq: 1 })).toEqual(['npc 要是新的生成的人', '所有 NPC 都是成年人：age 要 18 以上'])
    expect(problems(g, { op: 'npcs.life.join', district: 'd_a', npc: genNpc('gen_x', { age: 17 }), seq: 1 })).toEqual(['所有 NPC 都是成年人：age 要 18 以上'])
    expect(problems(g, { op: 'npcs.life.join', district: 'd_a', npc: genNpc('gen_x'), seq: -1 })).toEqual(['seq 要是 0 以上的整數'])
    const st = applied(g, { op: 'npcs.life.join', district: 'd_a', npc: genNpc('gen_x'), seq: 4 })
    expect(problems(g, { op: 'npcs.life.join', district: 'd_a', npc: genNpc('gen_x'), seq: 5 }, st)).toEqual(['npc 要是新的生成的人'])
  })

  it('apply：名單裡已經有同一個 id 不重複放；seq 只往上走（比現在小的不改）', () => {
    const g = game()
    const st = applied(g, { op: 'npcs.life.join', district: 'd_c', npc: genNpc('gen_y'), seq: 9 })
    g.k.changes.applyAll(st, [{ op: 'npcs.life.join', district: 'd_c', npc: genNpc('gen_z'), seq: 3 } as never])
    expect(readNpcs(st).seq.d_c).toBe(9)
    expect(readNpcs(st).rosters.d_c!.ids).toEqual(['gen_y', 'gen_z'])
  })
})

describe('npcs.life.leave（搬走或死了）', () => {
  it('驗證：why 不是 left／died、drop 不是布林、查不到人、要整筆丟掉的人有關係條目或已經是角色', () => {
    const g = game()
    expect(problems(g, { op: 'npcs.life.leave', npc: 'npc_fixed', district: 'd_a', why: 'gone', drop: false })).toEqual(['why 要是 left 或 died'])
    expect(problems(g, { op: 'npcs.life.leave', npc: 'npc_fixed', district: 'd_a', why: 'left', drop: 'no' })).toEqual(['drop 要是 true 或 false'])
    expect(problems(g, { op: 'npcs.life.leave', npc: 'npc_none', district: 'd_a', why: 'left', drop: false })).toEqual(['查不到 npc_none 這個人'])
    // 資料上的固定 NPC 不是生成的人：不能整筆丟掉
    expect(problems(g, { op: 'npcs.life.leave', npc: 'npc_fixed', district: 'd_a', why: 'left', drop: true })).toEqual(['npc_fixed 有關係條目或已經是角色，不能整筆丟掉'])
    // 已經是角色的生成的人：也不能丟
    const st = applied(g, { op: 'npcs.life.join', district: 'd_a', npc: genNpc('gen_c1'), seq: 1 })
    st.actors.gen_c1 = makeActor({ id: 'gen_c1', name: '新來的人' })
    expect(problems(g, { op: 'npcs.life.leave', npc: 'gen_c1', district: 'd_a', why: 'left', drop: true }, st)).toEqual(['gen_c1 有關係條目或已經是角色，不能整筆丟掉'])
  })

  it('apply：資料上的 NPC 死了，dead 記在 over（不重複）；那一區沒有名單也不出錯；drop 從每一區的名單拿掉', () => {
    const g = game()
    const st = applied(g,
      { op: 'npcs.life.leave', npc: 'npc_fixed', district: 'd_zz', why: 'died', drop: false },
      { op: 'npcs.life.leave', npc: 'npc_fixed', district: 'd_zz', why: 'died', drop: false })
    expect(readNpcs(st).over.npc_fixed!.flags).toEqual(['dead'])
    expect(npcOf(g.k, st, 'npc_fixed')!.flags).toEqual(['dead'])
    const s2 = applied(g,
      { op: 'npcs.life.join', district: 'd_a', npc: genNpc('gen_d'), seq: 1 },
      { op: 'npcs.life.join', district: 'd_b', npc: genNpc('gen_d2'), seq: 1 },
      { op: 'npcs.life.move', npc: 'gen_d', from: 'd_a', to: 'd_b' },
      { op: 'npcs.life.leave', npc: 'gen_d', district: 'd_a', why: 'left', drop: true })
    expect(readNpcs(s2).gen.gen_d).toBeUndefined()
    expect(readNpcs(s2).rosters.d_b!.ids).toEqual(['gen_d2'])
  })
})

describe('npcs.life.move（搬去另一區）', () => {
  it('驗證：同一區、查不到人', () => {
    const g = game()
    expect(problems(g, { op: 'npcs.life.move', npc: 'npc_fixed', from: 'd_a', to: 'd_a' })).toEqual(['from 與 to 不能是同一區'])
    expect(problems(g, { op: 'npcs.life.move', npc: 'npc_none', from: 'd_a', to: 'd_b' })).toEqual(['查不到 npc_none 這個人'])
    expect(problems(g, { op: 'npcs.life.move', npc: 3, from: 'd_a', to: 'd_b' })).toEqual(['npc 要是 id'])
  })

  it('apply：資料上的 NPC 搬家寫在 over；新住處用他在那一區常去的街區；from 沒有名單也不出錯；to 名單裡已經有他不重複', () => {
    const g = game()
    const st = applied(g,
      { op: 'npcs.life.move', npc: 'npc_fixed', from: 'd_none', to: 'd_b' },
      { op: 'npcs.life.move', npc: 'npc_fixed', from: 'd_none', to: 'd_b' })
    expect(readNpcs(st).over.npc_fixed!.home).toEqual({ district: 'd_b', block: 'b_b1' })
    expect(readNpcs(st).rosters.d_b!.ids).toEqual(['npc_fixed'])
    // 搬去沒有常去街區的那一區：只有 district
    const s2 = applied(g, { op: 'npcs.life.move', npc: 'npc_fixed', from: 'd_a', to: 'd_c' })
    expect(readNpcs(s2).over.npc_fixed!.home).toEqual({ district: 'd_c' })
  })
})

describe('npcs.life.news／cooldown／state／attr／settings 的驗證', () => {
  it('news：時間不對、text 超過 200 字', () => {
    const g = game()
    expect(problems(g, { op: 'npcs.life.news', npc: 'npc_fixed', at: { day: 'x' }, what: 'news', text: '好' })).toEqual(['at 要是時間'])
    expect(problems(g, { op: 'npcs.life.news', npc: 'npc_fixed', at: AT, what: 'news', text: '好'.repeat(201) })).toEqual(['text 要是 200 字以內的字串'])
  })

  it('cooldown、state：until 不是整數', () => {
    const g = game()
    expect(problems(g, { op: 'npcs.life.cooldown', npc: 'npc_fixed', row: 'r', until: 1.5 })).toEqual(['until 要是整數（總分鐘）'])
    expect(problems(g, { op: 'npcs.life.state', npc: 'npc_fixed', name: '忙', until: 'x' })).toEqual(['until 要是整數（總分鐘）'])
  })

  it('attr：還不是角色、屬性不認得、delta 不是整數；apply 最少夾在 1', () => {
    const g = game()
    expect(problems(g, { op: 'npcs.life.attr', npc: 'npc_fixed', attr: 'body', delta: 1 })).toEqual(['npc_fixed 還不是角色'])
    expect(problems(g, { op: 'npcs.life.attr', npc: 'c1', attr: 'luck', delta: 1 })[0]).toMatch(/^attr 要是 /)
    expect(problems(g, { op: 'npcs.life.attr', npc: 'c1', attr: 'body', delta: 0.5 })).toEqual(['delta 要是整數'])
    const st = applied(g, { op: 'npcs.life.attr', npc: 'c1', attr: 'body', delta: -99 })
    expect(st.actors.c1!.attrs.body).toBe(1)
  })

  it('settings：patch 不是物件、不認得的鍵、三個值各自超出範圍', () => {
    const g = game()
    expect(problems(g, { op: 'npcs.life.settings', patch: 3 })).toEqual(['patch 要是物件'])
    expect(problems(g, { op: 'npcs.life.settings', patch: { npcLifeSpeed: 1 } })).toEqual(['patch.npcLifeSpeed：沒有這項規則'])
    expect(problems(g, { op: 'npcs.life.settings', patch: { npcLifeEvery: 15 } })).toEqual(['npcLifeEvery 要是 0（關）或 1～14 的整數'])
    expect(problems(g, { op: 'npcs.life.settings', patch: { npcLifeCatchup: 31 } })).toEqual(['npcLifeCatchup 要是 0～30 的整數'])
    expect(problems(g, { op: 'npcs.life.settings', patch: { npcLifeIntimate: 101 } })).toEqual(['npcLifeIntimate 要是 0～100 的整數，或 null（關）'])
    expect(problems(g, { op: 'npcs.life.settings', patch: { npcLifeEvery: 0, npcLifeCatchup: 0, npcLifeIntimate: null } })).toEqual([])
  })

  it('lifeSettings：玩家調過的壞值不算，退回 state.rules；state.rules 也壞的退回預設', () => {
    const g = game()
    const st = clone(g.state)
    st.ext.npcs = { ...(st.ext.npcs as Rec), life: { npcLifeEvery: 99, npcLifeIntimate: 'x' } }
    ;(st.rules as Rec).npcLifeEvery = 5
    ;(st.rules as Rec).npcLifeCatchup = -1
    expect(lifeSettings(st, g.k)).toMatchObject({ npcLifeEvery: 5, npcLifeCatchup: 10 })
  })

  it('setLifeSettings：小數四捨五入後 ≤ 0 是關掉；超出夾在範圍；不是數字丟擋下的原因', () => {
    const g = game()
    expect(setLifeSettings(g.k, g.state, { npcLifeEvery: 0.4 }).changes).toEqual([{ op: 'npcs.life.settings', patch: { npcLifeEvery: 0 } }])
    expect(setLifeSettings(g.k, g.state, { npcLifeEvery: 40, npcLifeCatchup: 99, npcLifeIntimate: -5 }).changes).toEqual([{ op: 'npcs.life.settings', patch: { npcLifeEvery: 14, npcLifeCatchup: 30, npcLifeIntimate: 0 } }])
    expect(() => setLifeSettings(g.k, g.state, { npcLifeCatchup: Number.NaN })).toThrow('最多補擲幾次要是數字。')
    expect(() => setLifeSettings(g.k, g.state, { npcLifeIntimate: 'x' as never })).toThrow('專情的門檻要是數字，或關掉（null）。')
    expect(() => setLifeSettings(g.k, g.state, { npcLifeSpeed: 1 } as never)).toThrow(/沒有「npcLifeSpeed」這項日子的規則/)
  })
})

describe('效果 npc_news、npc_state（W41：ai: false）：查不到人時整筆夾掉、留一句說明', () => {
  it('查不到的人：沒有變更、clamps 留一句；查得到的（資料上的 NPC）照寫', () => {
    const g = game()
    const ctx = { state: g.state, actor: 'pc', grade: 1, source: 'builtin', content: g.k.content } as never
    const miss = g.k.effects.resolve([{ kind: 'npc_news', npc: 'npc_none', text: '搬走了' }, { kind: 'npc_state', npc: 'npc_none', name: '忙', hours: 3 }], ctx)
    expect(miss.errors).toEqual([])
    expect(miss.changes).toEqual([])
    expect(miss.clamps.map((c) => c.notice)).toEqual(['查不到 npc_none 這個人，這則近況沒有記下來。', '查不到 npc_none 這個人，這個狀況沒有記下來。'])
    const hit = g.k.effects.resolve([{ kind: 'npc_state', npc: 'npc_fixed', name: '忙', hours: 1.5 }], ctx)
    // 1.5 小時 → 90 分鐘（四捨五入到分鐘），從現在算
    expect(hit.changes).toEqual([{ op: 'npcs.life.state', npc: 'npc_fixed', name: '忙', until: toMinutes(g.state.time) + 90 }])
    expect(hit.lines).toEqual(['固定的人：忙（1.5 小時）'])
  })

  it('格式：npc 不是 id、name 超過 20 字、hours 是 0 或超過一年', () => {
    const g = game()
    const ctx = { state: g.state, actor: 'pc', grade: 1, source: 'builtin', content: g.k.content } as never
    const v = (e: Rec) => g.k.effects.validate([e], ctx)
    expect(v({ kind: 'npc_news', npc: '', text: '好' })).toEqual(['effects[0]：npc 要是人的 id'])
    expect(v({ kind: 'npc_state', npc: 'npc_fixed', name: '忙'.repeat(21), hours: 1 })).toEqual(['effects[0]：name 要是 20 字以內的字串'])
    expect(v({ kind: 'npc_state', npc: 'npc_fixed', name: '忙', hours: 0 })).toEqual(['effects[0]：hours 要是大於 0、不超過一年的小時數'])
    expect(v({ kind: 'npc_state', npc: 'npc_fixed', name: '忙', hours: 24 * 366 })).toEqual(['effects[0]：hours 要是大於 0、不超過一年的小時數'])
  })
})

// ===================================================================================================================
// generate.ts：身材帶
// ===================================================================================================================

describe('身材帶的權重（NPC_SYSTEM 13.9 節；M6-data-seams 第 6 項 npc_rule.figure）', () => {
  const rules = (figure: Rec) => ({ figure: { weights: { 纖細: 30, 勻稱: 45, 豐腴: 25 }, mods: [], ...figure } }) as never

  it('對上的加權把三帶都排除：退回基本權重（不讓人生不出來）', () => {
    const r = rules({ mods: [{ factions: ['f_a'], exclude: ['纖細', '勻稱', '豐腴'] }] })
    expect(figureWeights(r, 'f_a', undefined)).toEqual([['纖細', 30], ['勻稱', 45], ['豐腴', 25]])
  })

  it('職業是自由文字：含 occupations 的任一段字就算；兩條都對上照順序疊乘；權重 0 的帶拿掉', () => {
    const r = rules({ mods: [{ occupations: ['碼頭工'], mult: { 豐腴: 2 } }, { factions: ['f_a'], mult: { 豐腴: 1.5 }, exclude: ['纖細'] }] })
    expect(figureWeights(r, 'f_a', '碼頭工與漁工')).toEqual([['勻稱', 45], ['豐腴', 75]])
    expect(figureWeights(r, undefined, '漁工')).toEqual([['纖細', 30], ['勻稱', 45], ['豐腴', 25]])
  })

  it('基本權重只寫兩帶（第三帶沒寫當 0）：只剩兩帶', () => {
    const r = { figure: { weights: { 纖細: 1, 豐腴: 1 }, mods: [] } } as never
    expect(figureWeights(r, undefined, undefined)).toEqual([['纖細', 1], ['豐腴', 1]])
  })

  it.fails('B080：npc_rule.figure.weights 三帶都寫 0 要在載入時擋下（現在載入得進來，生成的時候丟錯）', () => {
    expect(npcRuleProblems({ id: 'default', figure: { weights: { 纖細: 0, 勻稱: 0, 豐腴: 0 } } })).not.toEqual([])
  })

  it('B080 的現況：三帶都寫 0 過得了載入檢查、整局建得起來；figureWeights 回空的，generateNpc 丟「weighted pick: no positive weight」', () => {
    const bad = { id: 'default', figure: { weights: { 纖細: 0, 勻稱: 0, 豐腴: 0 } } }
    expect(npcRuleProblems(bad)).toEqual([])
    const g = game({ npc_rule: [bad] })
    expect(figureWeights(npcRules(g.k), undefined, undefined)).toEqual([])
    expect(() => generateNpc(g.k, g.state, 'd_a', 1)).toThrow('weighted pick: no positive weight')
    // 預設的規則照生得出來（對照）
    expect(generateNpc(game().k, game().state, 'd_a', 1)?.look.figure).toBeTypeOf('string')
    expect(DEFAULT_NPC_RULES.figure.weights).toMatchObject({ 纖細: 30, 勻稱: 45, 豐腴: 25 })
  })
})
