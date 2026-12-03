// M6-legend：傳奇終幕的選版（dev/work/M6-legend.md；DATA 14.9、14.7、14.12；STORY_QUESTS 第 2 節；SERIES 第 6 節；dev/adr/0021 第四節「傳奇的選版」、W37）。
// 內容、條件、量表與玩法活動都用測試自帶的最小假資料（和 M6-quest-run 同一套替身）：
//   委託（commission）是玩具活動：開始時記 ext、存「入口」與「階段」兩份快照，結束照 endActivity 交回（和真的一樣發 activity.end）。
//   撤退與失敗用帶 reason 的 rewindTo（真的委託也是這樣：撤退 retreat、失敗 fail）；副本內的重來沒有 reason。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Report } from '../../src'
import { attachActivityEnd, clone, endActivity } from '../../src'
import {
  NO_VARIANT, actNode, legendHint, openNode, pickVariant, pickedOf, questFeature, questLog, questProblems, questUses, storyFlag, variantsOf, windowOf, windowView,
} from '../../src/features/quest'
import { compiledNode } from '../../src/features/quest/nodes'
import { TEST_SERIALIZE, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const NPCS = [{ id: 'npc_joe', name: '喬' }]
const BLOCKS = [{ id: 'blk_home', name: '老街' }]
const DISTRICTS = [{ id: 'd_old', name: '舊城' }]
const FACTIONS = [{ id: 'nora', name: '野良', short: '野良', class: 'street' }]
const COMMISSIONS = ['seal', 'open', 'shut', 'wide', 'low', 'high', 'sink', 'rise'].map((x) => ({ id: `cm_${x}`, series: 'end_x' }))
const SUPPORT: ContentPack = { id: 'legend_support', content: { npc: NPCS, block: BLOCKS, district: DISTRICTS, faction: FACTIONS, commission: COMMISSIONS } as unknown as ContentPack['content'] }

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'legend_stubs',
  install(k) {
    for (const kind of ['block', 'district', 'enemy', 'commission']) k.content.defineKind({ kind, owner: 'legend_stubs', ...INERT })
    k.meters.define({ kind: 'rep', owner: 'legend_stubs', name: '信譽', min: 0, max: 100, start: 0, keyed: 'none' })
    k.meters.define({ kind: 'affinity', owner: 'legend_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
    k.meters.define({ kind: 'favor', owner: 'legend_stubs', name: '人情', min: -100, max: 100, start: 0, keyed: 'faction' })
    k.meters.define({ kind: 'hostility', owner: 'legend_stubs', name: '敵意', min: 0, max: 100, start: 0, keyed: 'faction' })
    k.conditions.register({ kind: 'in_party', owner: 'legend_stubs', ...INERT, test: (c, { state }) => state.party.includes(String(c.who)) })
    k.conditions.register({ kind: 'in_roster', owner: 'legend_stubs', ...INERT, test: () => false })
    k.conditions.register({ kind: 'npc_here', owner: 'legend_stubs', ...INERT, test: () => false })
    k.conditions.register({ kind: 'tendency_tag', owner: 'legend_stubs', ...INERT, test: () => false })
    k.conditions.register({ kind: 'track', owner: 'legend_stubs', ...INERT, test: () => true })
  },
}

/** 玩具委託：開始時記 ext、存入口與階段兩份快照；結束交回照 endActivity。 */
const TOY: Feature = {
  id: 'legend_toy',
  install(k) {
    k.activity.define({
      kind: 'commission', owner: 'legend_toy', order: 25,
      active: (s) => (s.ext.lg_commission ? { id: 'commission1', label: 'commission' } : null),
      allow: ['commission.', 'commit:commission.'],
      reason: () => '委託進行中，先做完。',
      start: (_k, state, setup, origin) => {
        const run = { setup: clone(setup), origin: clone(origin) }
        // 入口：進去之前；階段：委託已經開著（和真的一樣，階段快照裡有委託的進度）
        const inRun = clone(state)
        inRun.ext.lg_commission = clone(run)
        const changes = [
          { op: 'ext', key: 'lg_commission', value: run },
          { op: 'snapshot.add', slot: { id: `entry${state.seq.uid}`, kind: 'entry', label: '委託入口', raw: TEST_SERIALIZE(state) } },
          { op: 'snapshot.add', slot: { id: `stage${state.seq.uid}`, kind: 'stage', label: '第一階段', raw: TEST_SERIALIZE(inRun) } },
        ] as unknown as Change[]
        return [{ kind: 'event', action: 'commission.start', location: clone(state.location), party: [], timeline: [], changes, outcome: { result: 'started', summary: '委託開始。' } }]
      },
    })
  },
}

// ---- 傳奇線 ----

const HOME = { where: 'block', block: 'blk_home' }
const WALL_VARIANTS = [
  { id: 'seal', when: { counters: { wall: { max: 4 } } }, commission: 'cm_seal', ending: 'seal' },
  { id: 'open', when: { counters: { wall: { min: 5 } } }, commission: 'cm_open', ending: 'open' },
]
/** 一條傳奇線：一個一般的點，加上終幕（commission 的 variants）。 */
function legend(id: string, variants: unknown[], o: Rec = {}): Rec {
  const flag = `${id}_1_done`
  const names = (variants as Array<{ ending?: string }>).map((v) => v.ending).filter((x): x is string => typeof x === 'string')
  return {
    id, title: '傳奇', summary: '一條傳奇。', line: 'legend', start: { kind: 'auto' },
    nodes: [
      { id: 'first', title: '第一個', kind: 'story', at: HOME, success: { set_flags: [flag] } },
      { id: 'finale', title: '終幕', kind: 'commission', at: HOME, requires: { flags: [flag] }, variants },
    ],
    endings: [...new Set(names)].map((n) => ({ id: n, title: `結局${n}`, reward: { set_flags: [`${id}_${n}`] } })),
    ...o,
  }
}
const WALL = (o: Rec = {}): Rec => legend('end_wall', WALL_VARIANTS, o)

// ---- 組一局 ----

interface Rig { quests: Rec[]; extra?: ContentPack[]; seed?: number }
function rig(o: Rig) {
  const content = [SUPPORT, { id: 'legend_quests', content: { quest: o.quests } } as unknown as ContentPack, ...(o.extra ?? [])]
  const g = makeGame({ features: [STUBS, questFeature, TOY], content, ...(o.seed !== undefined ? { seed: o.seed } : {}) }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  return g
}
type G = ReturnType<typeof rig>

const commit = (g: G, changes: Change[]): Report[] => g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const begin = (g: G, quest = 'end_wall'): void => {
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  commit(g, r.changes)
}
/** 把計數器放到指定的值（用核心的 story_counter 變更，帶範圍）。 */
const setCounter = (g: G, id: string, value: number, min = -6, max = 12): void => {
  const now = g.state.counters[`story:${id}`] ?? 0
  commit(g, [{ op: 'story_counter', id, delta: value - now, applied: value - now, min, max } as unknown as Change])
}
const flagOn = (g: G, name: string): boolean => g.state.flags[storyFlag(name)] === true
type Store = { active: Record<string, { nodes: Record<string, string>; picked: Record<string, string> }>; done: Record<string, { ending: string }>; window?: Rec; log: Rec[] }
const store = (g: G): Store => g.state.ext.quest as Store
const picked = (g: G, quest = 'end_wall'): Record<string, string> => store(g).active[quest]?.picked ?? {}
const open = (g: G, node: string, quest = 'end_wall'): Report[] => g.launch('quest', { quest, node })
const act = (g: G): Report[] => g.commit(actNode(g.k, g.state))
/** 走到終幕的入口：開始、做第一個點、開終幕的視窗（還沒按「進去」）。 */
function toFinale(g: G, quest = 'end_wall'): void {
  begin(g, quest)
  open(g, 'first', quest)
  open(g, 'finale', quest)
}
const endOf = (g: G, outcome: string, action = 'commission.end'): Report[] => {
  const toy = g.state.ext.lg_commission as { origin: never }
  const end = endActivity(g.k, { state: g.state, kind: 'commission', id: 'commission1', origin: toy.origin, outcome, result: {} })
  const d = { kind: 'event' as const, action, location: clone(g.state.location), party: [], timeline: [], changes: [{ op: 'ext', key: 'lg_commission', value: null } as unknown as Change, ...end.changes], outcome: { result: outcome, summary: '委託結束。' } }
  return g.commit(attachActivityEnd(d, end))
}
const entry = (g: G) => g.state.snapshots.find((x) => x.kind === 'entry')!
const stage = (g: G) => g.state.snapshots.find((x) => x.kind === 'stage')!

/** 一個物件裡所有字串值與數字值（鍵不算）。 */
function leaves(x: unknown, out: { s: string[]; n: number[] } = { s: [], n: [] }): { s: string[]; n: number[] } {
  if (typeof x === 'string') out.s.push(x)
  else if (typeof x === 'number') out.n.push(x)
  else if (Array.isArray(x)) x.forEach((y) => leaves(y, out))
  else if (x && typeof x === 'object') Object.values(x).forEach((y) => leaves(y, out))
  return out
}

// ===================================================================================================================
describe('選版：進入口那一刻照計數器挑（DATA 14.9）', () => {
  it('wall 4 → 封、5 → 開；−6～12 的每一個整數各選一次（邊界 4、5 前後都對）', () => {
    const g = rig({ quests: [WALL()] })
    const list = variantsOf(g.k, WALL_VARIANTS)!
    for (let v = -6; v <= 12; v++) {
      g.state.counters['story:wall'] = v
      expect(pickVariant(g.k, g.state, list)!.id, `wall=${v}`).toBe(v <= 4 ? 'seal' : 'open')
    }
  })

  it('由上而下第一個成立的；沒有成立的走預設版（不寫 when 的那一個）；都沒有是 null', () => {
    const g = rig({ quests: [] })
    const list = variantsOf(g.k, [
      { id: 'a', when: { counters: { truth: { max: 3 } } }, commission: 'c', ending: 'x' },
      { id: 'b', when: { counters: { truth: { max: 5 } } }, commission: 'c', ending: 'x' },
      { id: 'def', commission: 'c', ending: 'x' },
    ])!
    const at = (v: number): string | undefined => { g.state.counters['story:truth'] = v; return pickVariant(g.k, g.state, list)?.id }
    expect([at(0), at(3), at(4), at(5), at(6)]).toEqual(['a', 'a', 'b', 'b', 'def'])
    const noDefault = variantsOf(g.k, [{ id: 'a', when: { counters: { truth: { max: 1 } } }, commission: 'c', ending: 'x' }])!
    g.state.counters['story:truth'] = 4
    expect(pickVariant(g.k, g.state, noDefault)).toBeNull()
  })

  it('四條內建計數器的對照都寫得出來、載得進來、每個整數都選得到：wall ≤4／≥5、hizakura ≤0／≥1、contract ≤0／≥1、truth 0～3／4～6', () => {
    const pair = (id: string, lo: number, hi: number, a: string, b: string): Rec => legend(`end_${id}`, [
      { id: a, when: { counters: { [id]: { max: lo } } }, commission: `cm_${a === 'seal' ? 'seal' : 'low'}`, ending: a },
      { id: b, when: { counters: { [id]: { min: hi } } }, commission: `cm_${b === 'open' ? 'open' : 'high'}`, ending: b },
    ])
    const g = rig({ quests: [pair('wall', 4, 5, 'seal', 'open'), pair('hizakura', 0, 1, 'loose', 'firm'), pair('contract', 0, 1, 'free', 'wide'), pair('truth', 3, 4, 'sunk', 'seen')] })
    const range: Record<string, [number, number, number]> = { wall: [-6, 12, 4], hizakura: [-3, 3, 0], contract: [-3, 3, 0], truth: [0, 6, 3] }
    for (const [id, [min, max, cut]] of Object.entries(range)) {
      const node = (g.k.content.get('quest', `end_${id}`) as unknown as { nodes: Rec[] }).nodes[1]!
      const c = compiledNode(g.k, node)
      for (let v = min; v <= max; v++) {
        g.state.counters[`story:${id}`] = v
        const want = v <= cut ? 0 : 1
        expect(pickVariant(g.k, g.state, c.variants!)!.id, `${id}=${v}`).toBe(c.variants![want]!.id)
      }
    }
  })

  it('進入那一步：picked 與 launch 在同一份報告；委託開的是選到的那一版', () => {
    const g = rig({ quests: [WALL()] })
    toFinale(g)
    setCounter(g, 'wall', 4)
    const rs = act(g)
    expect(rs[0]!.launch).toEqual([expect.objectContaining({ kind: 'commission', setup: { def: 'cm_seal' } })])
    const ext = rs[0]!.changes.find((c) => (c as unknown as { op: string; key?: string }).op === 'ext' && (c as unknown as { key: string }).key === 'quest') as unknown as { value: Store }
    expect(ext.value.active.end_wall!.picked).toEqual({ finale: 'seal' })
    expect(picked(g)).toEqual({ finale: 'seal' })
    expect(pickedOf(g.state, 'end_wall', 'finale')).toBe('seal')
    expect((g.state.ext.lg_commission as { setup: Rec }).setup).toEqual({ def: 'cm_seal' })
    expect(windowOf(g.state)).toMatchObject({ step: 'wait', launched: 'commission' })
  })

  it('wall 5 走 open 那一版；兩邊各一整趟，結局立 story:end_wall_seal／story:end_wall_open', () => {
    for (const [wall, ver, other] of [[4, 'seal', 'open'], [5, 'open', 'seal']] as const) {
      const g = rig({ quests: [WALL()] })
      toFinale(g)
      setCounter(g, 'wall', wall)
      act(g)
      expect((g.state.ext.lg_commission as { setup: Rec }).setup).toEqual({ def: `cm_${ver}` })
      const rs = endOf(g, 'done')
      expect(flagOn(g, `end_wall_${ver}`)).toBe(true)
      expect(flagOn(g, `end_wall_${other}`)).toBe(false)
      expect(storyFlag(`end_wall_${ver}`)).toBe(`story:end_wall_${ver}`)
      expect(store(g).done.end_wall!.ending).toBe(ver)
      expect(store(g).active.end_wall).toBeUndefined()
      expect(rs.flatMap((r) => r.timeline).some((b) => b.tag === 'quest.end' && (b.data as Rec).ending === ver)).toBe(true)
    }
  })

  it('終幕的結局只走一次：走完之後線是 done，不能再開', () => {
    const g = rig({ quests: [WALL()] })
    toFinale(g)
    act(g)
    endOf(g, 'done')
    expect(store(g).done.end_wall).toBeTruthy()
    expect(() => openNode(g.k, g.state, 'end_wall', 'finale')).toThrow(/沒有在進行/)
  })

  it('節點自己寫了 success 也照結算，結局以選到的版本為準', () => {
    const q = WALL()
    ;(q.nodes as Rec[])[1]!.success = { set_flags: ['end_wall_extra'], complete: 'seal' }
    const g = rig({ quests: [q] })
    toFinale(g)
    setCounter(g, 'wall', 8)
    act(g)
    endOf(g, 'done')
    expect(flagOn(g, 'end_wall_extra')).toBe(true)
    expect(store(g).done.end_wall!.ending).toBe('open')
  })

  it('選不出版本（when 讀旗標、剛好都不成立又沒有預設版）：這一步灰掉，原因 NO_VARIANT；硬做丟 ActionBlocked，狀態不變', () => {
    const g = rig({ quests: [legend('end_wall', [{ id: 'seal', when: { flags: ['end_wall_nope'] }, commission: 'cm_seal', ending: 'seal' }])] })
    begin(g)
    open(g, 'first')
    expect(questUses(g.k, g.state, 'block').find((u) => u.name === '任務：終幕')!.block).toBe(NO_VARIANT)
    expect(() => openNode(g.k, g.state, 'end_wall', 'finale')).toThrow(NO_VARIANT)
    expect(windowOf(g.state)).toBeNull()
    expect(g.state.ext.lg_commission).toBeUndefined()
    expect(picked(g)).toEqual({})
  })
})

// ===================================================================================================================
describe('入口的預告：只有一句話，不給數字、不列版本', () => {
  it('視窗只有 hint（story_rule.legend_hint）；一般的任務點沒有這個欄位', () => {
    const g = rig({ quests: [WALL()] })
    toFinale(g)
    setCounter(g, 'wall', 9)
    expect(legendHint(g.k)).toBe('這一趟會照你走到哪裡而不同。')
    const v = windowView(g.k, g.state)!
    expect(v.hint).toBe('這一趟會照你走到哪裡而不同。')
    expect(v.action).toMatchObject({ kind: 'commission', locked: null })
    const g2 = rig({ quests: [WALL()] })
    begin(g2)
    g2.launch('quest', { quest: 'end_wall', node: 'first' })
    expect('hint' in (windowView(g2.k, g2.state) ?? {})).toBe(false)
  })

  it('視窗與日誌（開著、進行中）沒有數字、沒有版本名、沒有委託 id', () => {
    // 版本 id 取不會和別的欄位值（step: open）撞的名字
    const g = rig({ quests: [legend('end_wall', [
      { id: 'shut', when: { counters: { wall: { max: 4 } } }, commission: 'cm_shut', ending: 'shut' },
      { id: 'wide', when: { counters: { wall: { min: 5 } } }, commission: 'cm_wide', ending: 'wide' },
    ])] })
    toFinale(g)
    setCounter(g, 'wall', 9)
    const check = (): void => {
      const all = [windowView(g.k, g.state), questLog(g.k, g.state), questUses(g.k, g.state, 'block')]
      const { s, n } = leaves(all)
      for (const bad of ['shut', 'wide', 'cm_shut', 'cm_wide', 'wall']) expect(s, `不該出現 ${bad}`).not.toContain(bad)
      expect(s.some((x) => /版本|variant|picked/.test(x))).toBe(false)
      expect(n, '不該有計數器的值 9').not.toContain(9)
    }
    check()
    act(g)
    expect(windowView(g.k, g.state)!.step).toBe('wait')
    check()
    // 報告卡的文字（時間線）也沒有版本名與數字
    const texts = g.state.reports.flatMap((r) => r.timeline.map((b) => b.text ?? '')).join('\n')
    expect(texts).not.toMatch(/shut|wide|cm_|wall|牆/)
  })
})

// ===================================================================================================================
describe('撤退、失敗與副本內的重來', () => {
  it('撤退回入口：picked 不在；推了計數器再進入選到另一版', () => {
    const g = rig({ quests: [WALL()] })
    toFinale(g)
    setCounter(g, 'wall', 4)
    act(g)
    expect(picked(g)).toEqual({ finale: 'seal' })
    expect(g.rewindTo(entry(g).id, { summary: '撤退。', reason: 'retreat', fresh: true })).toBeNull()
    expect(g.state.ext.lg_commission).toBeUndefined()
    expect(picked(g)).toEqual({})
    expect(pickedOf(g.state, 'end_wall', 'finale')).toBeNull()
    // 回到入口那一刻：視窗還是 wait，但活動不在了，退回「還沒做」
    expect(windowView(g.k, g.state)!.step).toBe('open')
    expect(store(g).active.end_wall!.nodes.finale).toBe('open')
    setCounter(g, 'wall', 5)
    const rs = act(g)
    expect(rs[0]!.launch).toEqual([expect.objectContaining({ setup: { def: 'cm_open' } })])
    expect(picked(g)).toEqual({ finale: 'open' })
    endOf(g, 'done')
    expect(flagOn(g, 'end_wall_open')).toBe(true)
    expect(flagOn(g, 'end_wall_seal')).toBe(false)
  })

  it('撤退之後計數器沒變也重新讀（重進一次照樣選得出來）；再撤退一次也乾淨', () => {
    const g = rig({ quests: [WALL()] })
    toFinale(g)
    for (let i = 0; i < 2; i++) {
      act(g)
      expect(picked(g)).toEqual({ finale: 'seal' })
      g.rewindTo(entry(g).id, { summary: '撤退。', reason: 'retreat' })
      expect(picked(g)).toEqual({})
    }
  })

  it('副本內戰敗重來（回到階段開始，沒有 reason）：picked 還在、不重選，做完照原本那一版結算', () => {
    const g = rig({ quests: [WALL()] })
    toFinale(g)
    setCounter(g, 'wall', 4)
    act(g)
    expect(g.rewindTo(stage(g).id, { summary: '回到這個階段開始的時候。' })).toBeNull()
    expect(picked(g)).toEqual({ finale: 'seal' })
    // 狀態在階段開始的那一刻，委託還在（快照裡有 ext）；從這裡走完，結局還是封
    expect(g.state.ext.lg_commission).toBeTruthy()
    endOf(g, 'done')
    expect(flagOn(g, 'end_wall_seal')).toBe(true)
    expect(store(g).done.end_wall!.ending).toBe('seal')
  })

  it('委託失敗（回到入口、reason fail，沒寫 fail）：視窗關掉、picked 不留，點還開著；再進入重選', () => {
    const g = rig({ quests: [WALL()] })
    toFinale(g)
    setCounter(g, 'wall', 4)
    act(g)
    const origin = (g.state.ext.lg_commission as { origin: never }).origin
    expect(g.rewindTo(entry(g).id, { summary: '委託失敗，回到入口。', reason: 'fail' })).toBeNull()
    expect(picked(g)).toEqual({})
    const end = endActivity(g.k, { state: g.state, kind: 'commission', id: 'commission1', origin, outcome: 'failed', result: {} })
    g.commit(attachActivityEnd({ kind: 'event', action: 'commission.failed', location: clone(g.state.location), party: [], timeline: [], changes: [...end.changes], outcome: { result: 'failed', summary: '委託失敗。' } }, end))
    expect(windowOf(g.state)).toBeNull()
    expect(store(g).active.end_wall!.nodes.finale).toBe('open')
    expect(picked(g)).toEqual({})
    setCounter(g, 'wall', 6)
    open(g, 'finale')
    act(g)
    expect(picked(g)).toEqual({ finale: 'open' })
  })

  it('委託失敗而節點寫了 fail：照 fail 結算，不走結局', () => {
    const q = WALL()
    ;(q.nodes as Rec[])[1]!.fail = { set_flags: ['end_wall_failed'] }
    const g = rig({ quests: [q] })
    toFinale(g)
    act(g)
    const origin = (g.state.ext.lg_commission as { origin: never }).origin
    g.rewindTo(entry(g).id, { summary: '失敗。', reason: 'fail' })
    const end = endActivity(g.k, { state: g.state, kind: 'commission', id: 'commission1', origin, outcome: 'failed', result: {} })
    g.commit(attachActivityEnd({ kind: 'event', action: 'commission.failed', location: clone(g.state.location), party: [], timeline: [], changes: [...end.changes], outcome: { result: 'failed', summary: '失敗。' } }, end))
    expect(flagOn(g, 'end_wall_failed')).toBe(true)
    expect(store(g).done.end_wall).toBeUndefined()
    expect(store(g).active.end_wall!.nodes.finale).toBe('done')
  })
})

// ===================================================================================================================
describe('載入檢查（DATA 14.12 的 variants 列）', () => {
  const g = rig({ quests: [WALL()] })
  const problems = (variants: unknown[], o: Rec = {}): string => questProblems(g.k, legend('end_x', variants, o), 'ready').join('\n')
  const seal = (when?: Rec): Rec => ({ id: 'seal', ...(when ? { when } : {}), commission: 'cm_seal', ending: 'seal' })
  const open_ = (when?: Rec): Rec => ({ id: 'open', ...(when ? { when } : {}), commission: 'cm_open', ending: 'open' })
  const wall = (r: Rec): Rec => ({ counters: { wall: r } })

  it('內建四條的對照寫法載得進來（沒有任何問題）', () => {
    expect(problems([seal(wall({ max: 4 })), open_(wall({ min: 5 }))])).toBe('')
    expect(questProblems(g.k, WALL(), 'ready')).toEqual([])
  })

  it('漏：沒有預設版時每個整數都要落在一個版本；寫出漏的值', () => {
    const p = problems([seal(wall({ max: 3 })), open_(wall({ min: 5 }))])
    expect(p).toMatch(/版本有漏：wall＝4/)
    const q = problems([seal(wall({ max: 4 })), open_(wall({ min: 6 }))])
    expect(q).toMatch(/版本有漏：wall＝5/)
    // 兩端也要涵蓋：−6～12 的最小與最大
    expect(problems([seal(wall({ min: -5, max: 4 })), open_(wall({ min: 5 }))])).toMatch(/wall＝-6/)
    expect(problems([seal(wall({ max: 4 })), open_(wall({ min: 5, max: 11 }))])).toMatch(/wall＝12/)
  })

  it('重疊：兩個版本同時成立的值被擋；有預設版也照擋', () => {
    expect(problems([seal(wall({ max: 5 })), open_(wall({ min: 5 }))])).toMatch(/版本有重疊：wall＝5 時 seal、open 同時成立/)
    const def = { id: 'def', commission: 'cm_seal', ending: 'seal' }
    expect(problems([seal(wall({ max: 5 })), open_(wall({ min: 5 })), def])).toMatch(/版本有重疊/)
  })

  it('有預設版：只擋重疊，不擋漏（沒有成立的都歸預設版）', () => {
    const def = { id: 'def', commission: 'cm_open', ending: 'open' }
    expect(problems([seal(wall({ max: 4 })), def])).toBe('')
    expect(problems([seal(wall({ max: 4 })), open_(wall({ min: 8 })), def])).toBe('')
  })

  it('預設版只能一個、只能放最後', () => {
    const d1 = { id: 'd1', commission: 'cm_seal', ending: 'seal' }
    const d2 = { id: 'd2', commission: 'cm_open', ending: 'open' }
    expect(problems([d1, open_(wall({ min: 5 }))])).toMatch(/預設版（不寫 when 的那一個）只能放最後一個（現在在第 1 個）/)
    expect(problems([seal(wall({ max: 4 })), d1, d2])).toMatch(/預設版（不寫 when 的那一個）只能有一個（拿到 2 個）/)
    // load 階段（內容還沒都進來）也擋
    expect(questProblems(g.k, legend('end_x', [d1, open_(wall({ min: 5 }))]), 'load').join()).toMatch(/只能放最後一個/)
  })

  it('commission、ending 查得到：查不到各自被擋（句子寫出哪一個）', () => {
    expect(problems([{ ...seal(wall({ max: 4 })), commission: 'cm_nobody' }, open_(wall({ min: 5 }))])).toMatch(/variants\[0\]\.commission：查不到委託 cm_nobody/)
    expect(problems([seal(wall({ max: 4 })), { ...open_(wall({ min: 5 })), ending: 'nowhere' }], { endings: [{ id: 'seal' }, { id: 'open' }] })).toMatch(/variants\[1\]\.ending：查不到結局 nowhere/)
    expect(problems([{ id: 'seal', when: wall({ max: 4 }), commission: 'cm_seal' }, open_(wall({ min: 5 }))])).toMatch(/variants\[0\]\.ending：要是結局的 id/)
  })

  it('傳奇線（end_ 前綴）不准寫 exclusive、missable、deadline、repeatable，各自被擋', () => {
    const base = [seal(wall({ max: 4 })), open_(wall({ min: 5 }))]
    expect(problems(base, { exclusive: [['a', 'b']] })).toMatch(/exclusive、missable：傳奇線不寫/)
    expect(problems(base, { missable: [{ flag: 'x', closed_by: ['y'] }] })).toMatch(/exclusive、missable：傳奇線不寫/)
    expect(problems(base, { repeatable: true })).toMatch(/repeatable：傳奇一律不能重複/)
    const withDeadline = legend('end_x', base)
    ;(withDeadline.nodes as Rec[])[0]!.deadline = { kind: 'days', from: 'x', days: 3, on_expire: 'wait' }
    expect(questProblems(g.k, withDeadline, 'ready').join()).toMatch(/傳奇線不寫 deadline/)
  })

  it('counters_any、not 這類組合的條件也算得出涵蓋；讀了旗標就算不出來、不亂擋', () => {
    const anyOf = { counters_any: [{ wall: { max: 2 } }, { wall: { min: 8 } }] }
    // 中間 3～7 沒有人接
    expect(problems([seal(anyOf), open_(wall({ min: 3, max: 7 }))])).toBe('')
    expect(problems([seal(anyOf), open_(wall({ min: 4, max: 7 }))])).toMatch(/版本有漏：wall＝3/)
    const flagged = problems([seal({ flags: ['end_x_a'] }), open_({ flags_none: ['end_x_a'] })])
    expect(flagged).toBe('')
  })

  it('讀兩個計數器：每一種組合都要恰好落在一個版本', () => {
    const both = (a: Rec, b: Rec): Rec => ({ counters: { wall: a, truth: b } })
    const ok = [seal({ counters_any: [{ wall: { max: 4 } }, { truth: { max: 3 } }] }), { id: 'rest', commission: 'cm_open', ending: 'open' }]
    expect(problems(ok)).toBe('')
    const gap = problems([seal(both({ max: 4 }, { max: 3 })), open_(both({ min: 5 }, { min: 4 }))])
    expect(gap).toMatch(/版本有漏：truth＝0、wall＝5/)
  })

  it('世界包改了計數器的範圍之後重新檢查（ready）：原本剛好涵蓋的線，範圍變大就載不進來', () => {
    const wider: ContentPack = { id: 'wide_counter', content: { counter: [{ id: 'wall', name: '牆', min: -6, max: 20 }] } as unknown as ContentPack['content'] }
    // 版本寫死了上限 12：範圍放寬到 20 之後 13～20 沒有人接
    const capped = legend('end_wall', [{ ...WALL_VARIANTS[0] }, { id: 'open', when: { counters: { wall: { min: 5, max: 12 } } }, commission: 'cm_open', ending: 'open' }])
    expect(() => rig({ quests: [capped] })).not.toThrow()
    expect(() => rig({ quests: [capped], extra: [wider] })).toThrow(/版本有漏：wall＝13/)
    // 開口的 min 5 到範圍的最大都算，放寬不會漏
    expect(() => rig({ quests: [WALL()], extra: [wider] })).not.toThrow()
    const narrower: ContentPack = { id: 'narrow_counter', content: { counter: [{ id: 'wall', name: '牆', min: 5, max: 12 }] } as unknown as ContentPack['content'] }
    // 範圍縮小到只剩「開」那一邊：seal 的條件整個落在範圍外 → 條件本身不可能成立，是錯誤
    expect(() => rig({ quests: [WALL()], extra: [narrower] })).toThrow(/不可能成立/)
  })

  it('沒有預設版又有漏的線整批擋下，錯誤帶線與欄位位置', () => {
    const bad = legend('end_wall', [seal(wall({ max: 3 })), open_(wall({ min: 5 }))])
    expect(() => rig({ quests: [bad] })).toThrow(/quest\/end_wall：nodes\[1\]\.variants：版本有漏/)
  })
})

// ===================================================================================================================
describe('存檔與載入', () => {
  it('在委託裡存檔再讀：picked 與視窗原樣；讀回之後照原本那一版結算', async () => {
    const g = rig({ quests: [WALL()] })
    toFinale(g)
    setCounter(g, 'wall', 6)
    act(g)
    const copy = clone(g.state)
    expect(store({ state: copy } as unknown as G).active.end_wall!.picked).toEqual({ finale: 'open' })
    // 結局以進入時記的版本為準：計數器之後怎麼動都不改
    g.state.counters['story:wall'] = -3
    endOf(g, 'done')
    expect(store(g).done.end_wall!.ending).toBe('open')
  })

  it('讀檔時進度裡記的版本已經不在資料裡（世界包改過）：結算時照現在的計數器重選', () => {
    const g = rig({ quests: [WALL()] })
    toFinale(g)
    setCounter(g, 'wall', 2)
    act(g)
    const s = clone(store(g))
    s.active.end_wall!.picked.finale = 'gone'
    g.state.ext.quest = s as never
    endOf(g, 'done')
    expect(store(g).done.end_wall!.ending).toBe('seal')
  })
})
