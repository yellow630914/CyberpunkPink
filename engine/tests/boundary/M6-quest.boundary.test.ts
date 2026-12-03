// M6 收尾邊界（cpp-tester-boundary）：任務線的期限（DATA 14.5；dev/adr/0021 W30）與一條線只開頭一次。
// rig 抄自 tests/features/M6-quest-run.test.ts（測試檔之間不互相 import）。計數器、log、later 的邊界在 M6-story-later。
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | Q1 | days 期限的那一刻 | 立起後滿 days × 1440 分到期（≥） | DATA 14.5 | 2 天：2880−1 分還開著、2880 分到期 |
// | Q2 | remaining_days 與 urgent | 進位到整天；剩 ≤ urgent_days（3）標紅 | DATA 14.11 表 | 剩 3 天又 1 分（4、不紅）、剩 3 天整（3、紅）、剩 1 分（1、紅） |
// | Q3 | days 的資料檢查 | 大於 0 的整數 | DATA 14.12 | 0、−1、1.5、"2" 擋；1 收 |
// | Q4 | 性質 | 任意 days（1～6）與任意切法走時間：到期那一刻之前點開著、之後關掉；到期只結算一次 | DATA 14.5 | 隨機 |
// | Q5 | start_quest 一條線只開頭一次 | 第二次不重開、不重記 log | DATA 14.3 | 連開兩次 |

import { describe, expect, it, vi } from 'vitest'
import { questProblems } from '../../src/features/quest'
import fc from 'fast-check'
import type { Change, ContentPack, Feature, Report } from '../../src'
import { clone, storyCounter } from '../../src'
import {
  actNode, questFeature, questLog, questUses,
  storyFlag, 
} from '../../src/features/quest'
import { defeatFeature } from '../../src/features/defeat'
import { TEST_COMBAT, TEST_SERIALIZE, enemyUnit, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const NPCS = [{ id: 'npc_lian', name: '連' }, { id: 'npc_joe', name: '喬' }, { id: 'npc_mei', name: '美' }]
const FACTIONS = [{ id: 'f_hiz', name: '緋櫻會', short: '緋櫻', class: 'corp' }, { id: 'nora', name: '野良', short: '野良', class: 'street' }]
const BLOCKS = [
  { id: 'blk_home', name: '老街' },
  { id: 'blk_bridge', name: '橋頭', kind: 'bridge' },
  { id: 'blk_pier', name: '碼頭' },
  { id: 'blk_none', name: '到不了的地方' },
]
const DISTRICTS = [{ id: 'd_old', name: '舊城' }]
const ENEMIES = [{ id: 'en_thug', name: '打手' }]
const COMMISSIONS = [{ id: 'cm_lian', series: 'fx_t' }]
const SKILLS = [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }]
const DEFEATS = [{ id: 'df_any', name: '醒在巷子裡', kind: 'generic', factions: [], fails_commission: false, default: true, versions: { default: { text: '你醒來的時候人在巷子裡。', effects: [] } } }]
const SUPPORT: ContentPack = {
  id: 'run_support',
  content: { npc: NPCS, faction: FACTIONS, block: BLOCKS, district: DISTRICTS, enemy: ENEMIES, commission: COMMISSIONS, skill: SKILLS } as unknown as ContentPack['content'],
}
const DEFEAT_PACK = { id: 'run_defeat', content: { defeat_event: DEFEATS } } as unknown as ContentPack

const INERT = { validate: () => [] as string[] }
/** 記一份東西進 ext 的效果（xp、feed、later、dress）。 */
const recorder = (k: Parameters<NonNullable<Feature['install']>>[0], kind: string, key: string, line: (e: Rec) => string): void => {
  k.effects.register({
    kind, owner: 'run_stubs', ...INERT,
    toChanges: (e, ctx) => [{ op: 'ext', key, value: [...((ctx.state.ext[key] as unknown[] | undefined) ?? []), clone(e)] } as unknown as Change],
    describe: (e) => line(e as unknown as Rec),
  })
}

const STUBS: Feature = {
  id: 'run_stubs',
  install(k) {
    for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'run_stubs', ...INERT })
    k.content.defineKind({ kind: 'enemy', owner: 'run_stubs', ...INERT })
    k.content.defineKind({ kind: 'commission', owner: 'run_stubs', ...INERT })
    k.meters.define({ kind: 'rep', owner: 'run_stubs', name: '信譽', min: 0, max: 100, start: 0, keyed: 'none' })
    k.meters.define({ kind: 'affinity', owner: 'run_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
    k.meters.define({ kind: 'favor', owner: 'run_stubs', name: '人情', min: -100, max: 100, start: 0, keyed: 'faction' })
    k.meters.define({ kind: 'hostility', owner: 'run_stubs', name: '敵意', min: 0, max: 100, start: 0, keyed: 'faction' })
    k.conditions.register({ kind: 'in_party', owner: 'run_stubs', ...INERT, test: (c, { state }) => state.party.includes(String(c.who)) })
    k.conditions.register({ kind: 'in_roster', owner: 'run_stubs', ...INERT, test: () => false })
    k.conditions.register({ kind: 'npc_here', owner: 'run_stubs', ...INERT, test: (c, { state }) => state.ext.t_here === c.npc })
    k.conditions.register({ kind: 'tendency_tag', owner: 'run_stubs', ...INERT, test: () => false })
    k.conditions.register({ kind: 'track', owner: 'run_stubs', ...INERT, test: () => true })
    k.conditions.register({ kind: 'city_event', owner: 'run_stubs', ...INERT, test: (c, { state }) => Array.isArray(state.ext.t_city) && (state.ext.t_city as string[]).includes(String(c.event)) })
    k.battle.unitSource('enemy', 'run_stubs', (ref, ctx) => enemyUnit('minion', ctx.grade as 1, { name: String(ref.id) }))
    recorder(k, 'xp', 't_xp', (e) => `歷練 +${String(e.amount)}`)
    recorder(k, 'feed', 't_feed', (e) => `消息：${String(e.text ?? '')}`)
    recorder(k, 'later', 't_later', (e) => `之後：${String(e.text ?? '')}`)
    recorder(k, 'dress', 't_dress', (e) => `換裝：${String(e.id)}`)
  },
}

// ---- 玩具活動：輿論戰與委託 ----

const TOY_STATE: Record<string, string> = { opinion: 'qr_opinion', commission: 'qr_commission' }
const toyActivity = (kind: 'opinion' | 'commission'): Feature => ({
  id: `toy_${kind}`,
  install(k) {
    const key = TOY_STATE[kind]!
    k.activity.define({
      kind, owner: `toy_${kind}`, order: 25,
      active: (s) => (s.ext[key] ? { id: `${kind}1`, label: kind } : null),
      allow: [`${kind}.`, `commit:${kind}.`],
      reason: () => `${kind} 進行中，先做完。`,
      start: (_k, state, setup, origin) => {
        const changes: Change[] = [{ op: 'ext', key, value: { setup: clone(setup), origin: clone(origin) } } as unknown as Change]
        // 委託開始時存「入口」的快照（失敗與撤退回到這裡）
        if (kind === 'commission') changes.push({ op: 'snapshot.add', slot: { id: `entry${state.seq.uid}`, kind: 'entry', label: '委託入口', raw: TEST_SERIALIZE(state) } } as unknown as Change)
        return [{ kind: 'event', action: `${kind}.start`, location: clone(state.location), party: [], timeline: [], changes, outcome: { result: 'started', summary: `${kind} 開始。` } }]
      },
    })
  },
})

// ---- 組一局 ----

interface Rig { quests: Rec[]; defeat?: boolean; seed?: number; patch?: Rec; actors?: unknown[]; extra?: ContentPack[]; features?: Feature[] }
function rig(o: Rig) {
  const features = [STUBS, questFeature, TEST_COMBAT, toyActivity('opinion'), toyActivity('commission'), ...(o.defeat ? [defeatFeature] : []), ...(o.features ?? [])]
  const content = [SUPPORT, ...(o.defeat ? [DEFEAT_PACK] : []), { id: 'run_quests', content: { quest: o.quests } } as unknown as ContentPack, ...(o.extra ?? [])]
  const g = makeGame({ features, content, ...(o.seed !== undefined ? { seed: o.seed } : {}), ...(o.patch ? { patch: o.patch as never } : {}), ...(o.actors ? { actors: o.actors as never } : {}) }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  return g
}
type G = ReturnType<typeof rig>

const HOME = { where: 'block', block: 'blk_home' }
/** 一條測試線：fixer 線（旗標前綴 fx_）、一個結局 good。 */
const ZZ: Rec = { id: 'zz', title: '終點', kind: 'story', at: { where: 'block', block: 'blk_none' }, requires: { flags: ['fx_zz_never'] }, success: { complete: true } }
/** 載入檢查要求線走得完（至少一個點寫了 complete）：沒有自己寫 complete 的測試，補一個永遠到不了的終點 zz（不列、不標、不影響別的點）。 */
const line = (nodes: Rec[], o: Rec = {}): Rec => {
  const ends = JSON.stringify(nodes).includes('"complete"') || JSON.stringify(o).includes('"complete"')
  return {
    id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' }, nodes: ends ? nodes : [...nodes, ZZ],
    endings: [{ id: 'good', title: '好結局', reward: { set_flags: ['fx_end_good'], counters: { truth: 1 }, text: '結局。' } }, { id: 'bad', title: '壞結局' }, { id: 'done', title: '完成' }], ...o,
  }
}
const story = (id: string, o: Rec = {}): Rec => ({ id, title: `點${id}`, kind: 'story', at: HOME, success: { text: '做完了。' }, ...o })

const commit = (g: G, changes: Change[]): Report[] => g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
/** 開始這條線（用效果，和真的一樣）：tick 會把第一個開著的點記成 open。 */
const begin = (g: G, quest = 'fx_t'): void => {
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  commit(g, r.changes)
}
export const flagOn = (g: G, name: string): boolean => g.state.flags[storyFlag(name)] === true
const nodes = (g: G, quest = 'fx_t'): Record<string, string> => ((g.state.ext.quest as { active: Record<string, { nodes: Record<string, string> }> }).active[quest]?.nodes ?? {})
const store = (g: G) => g.state.ext.quest as { active: Record<string, { nodes: Record<string, string>; clocks: Record<string, number>; expired?: Record<string, number>; dressed?: string[]; picks: Record<string, string> }>; done: Record<string, { ending: string }>; closed: Record<string, { why: string }>; log: Array<Rec>; window?: Rec }
export const open = (g: G, node: string, quest = 'fx_t'): Report[] => g.launch('quest', { quest, node })
export const act = (g: G, option?: string): Report[] => g.commit(actNode(g.k, g.state, option))
export const tags = (rs: Report[], tag: string) => rs.flatMap((r) => r.timeline.filter((b) => b.tag === tag))
const uses = (g: G, mapKind: string | null = 'block') => questUses(g.k, g.state, mapKind)
export const useNames = (g: G, mapKind: string | null = 'block'): string[] => uses(g, mapKind).map((u) => u.name)
export const joe = (g: G): void => {
  g.state.actors.npc_joe = { ...clone(g.state.actors[g.state.pc!]!), id: 'npc_joe', name: '喬', role: 'companion' } as never
  g.state.party.push('npc_joe')
}
const pass = (g: G, minutes: number): Report[] => commit(g, [{ op: 'time', minutes }])
/** 用不同的種子找出「這一次擲出來是 want」的一局（用草稿的結果判斷，不提交）。 */
export function seedFor(build: (seed: number) => G, want: string, pre?: (g: G) => void): G {
  for (let seed = 1; seed < 400; seed++) {
    const g = build(seed)
    pre?.(g)
    if (actNode(g.k, g.state, undefined).outcome.result === want) return g
  }
  throw new Error(`找不到種子擲出 ${want}`)
}
export const ending = (g: G): string | undefined => store(g).done.fx_t?.ending

vi.setConfig({ testTimeout: 120_000 })
const DAY = 1440
const dl = (deadline: Rec, o: Rec = {}): Rec => story('d', { deadline, requires: { flags: ['fx_go'] }, success: { set_flags: ['fx_d_ok'] }, ...o })
const startLine = (nodes: Rec[]): G => { const g = rig({ quests: [line(nodes)] }); begin(g); return g }
const go = (g: G): void => { commit(g, [{ op: 'flag', key: storyFlag('fx_go'), value: true }]) }

describe('邊界 Q1、Q2：days 期限的那一刻與剩幾天', () => {
  it('2 天：2880−1 分還開著、2880 分到期（點 closed、expired 記下）', () => {
    const g = startLine([dl({ kind: 'days', from: 'fx_go', days: 2, on_expire: 'wait' })])
    go(g)
    pass(g, 2 * DAY - 1)
    expect(nodes(g).d).not.toBe('closed')
    expect(store(g).active.fx_t!.expired?.d).toBeUndefined()
    pass(g, 1)
    expect(nodes(g).d).toBe('closed')
    expect(store(g).active.fx_t!.expired!.d).toBe(store(g).active.fx_t!.clocks.fx_go! + 2 * DAY)
  })
  it('5 天：剩 3 天又 1 分 → 4、不紅；剩 3 天整 → 3、紅；剩 1 分 → 1、紅', () => {
    const g = startLine([dl({ kind: 'days', from: 'fx_go', days: 5, on_expire: 'wait' })])
    go(g)
    const row = () => questLog(g.k, g.state)[0]!.quests[0]!.open[0]!.deadline
    pass(g, 2 * DAY - 1)
    expect(row()).toEqual({ kind: 'days', remaining_days: 4, urgent: false })
    pass(g, 1)
    expect(row()).toEqual({ kind: 'days', remaining_days: 3, urgent: true })
    pass(g, 3 * DAY - 2)
    expect(row()).toEqual({ kind: 'days', remaining_days: 1, urgent: true })
  })
})

describe('邊界 Q3：days 的資料檢查', () => {
  const probs = (days: unknown) => questProblems(rig({ quests: [] }).k, line([dl({ kind: 'days', from: 'fx_go', days, on_expire: 'wait' })]), 'load')
  it('1 收；0、−1、1.5、"2"、NaN 擋下（點名 days）', () => {
    expect(probs(1).filter((p) => p.includes('days'))).toEqual([])
    for (const d of [0, -1, 1.5, '2', Number.NaN]) expect(probs(d).some((p) => p.includes('.days')), String(d)).toBe(true)
  })
})

describe('邊界 Q4：期限的性質', () => {
  it('任意 days（1～6）、任意切法走時間：到期前點開著、到期之後關掉；on_expire 的結果只結算一次（計數器只 −1）', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 6 }), fc.array(fc.integer({ min: 1, max: 3 * DAY }), { minLength: 1, maxLength: 8 }), (days, steps) => {
      const g = startLine([dl({ kind: 'days', from: 'fx_go', days, on_expire: { counters: { wall: -1 }, close: true } })])
      go(g)
      let t = 0
      for (const m of [...steps, days * DAY]) {
        pass(g, m)
        t += m
        expect(nodes(g).d === 'closed', `days=${days} t=${t}`).toBe(t >= days * DAY)
        expect(storyCounter(g.state, 'wall')).toBe(t >= days * DAY ? -1 : 0)
      }
    }), { numRuns: 30 })
  })
})

describe('邊界 Q5：一條線只開頭一次', () => {
  it('start_quest 連兩次：第二次不重開、log 的 start 只有一筆', () => {
    const g = startLine([story('a', { requires: { flags: ['fx_never'] } })])
    const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    if (r.errors.length === 0 && r.changes.length) commit(g, r.changes)
    expect(store(g).log.filter((x) => x.kind === 'start')).toHaveLength(1)
  })
})
