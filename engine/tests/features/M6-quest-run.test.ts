// M6-quest-run：任務線的執行器（dev/work/M6-quest-run.md；DATA 14.4～14.6、14.10；dev/adr/0021 第四節「執行器」、W22～W30、W36、W95）。
// 內容、條件、效果與玩法活動都用測試自帶的最小替身：
//   效果 xp、feed、later、dress 只把收到的東西記進 ext（t_xp、t_feed、t_later、t_dress）；敵人只有一個來源（enemy → 小兵）；
//   輿論戰（opinion）與委託（commission）是玩具活動：開始時記 ext，結束照 endActivity 交回（和真的一樣發 activity.end）。
//   戰敗用真的 defeatFeature 加一筆通用的戰敗事件。
// 一個任務點用 g.launch('quest', { quest, node }) 開（quest.open／story 直接結算），視窗裡用 actNode、leaveNode 提交。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Report } from '../../src'
import { attachActivityEnd, clone, endActivity, storyCounter } from '../../src'
import {
  ACT_ACTION, NO_PLAY, NODE_ACTION, NODE_TAG, END_TAG, OPEN_ACTION, actNode, availability, deadlineView, hereMatches, leaveNode, openNode, parseUseId, questFeature, questLog, questMarkers, questUses,
  storyFlag, tick, useId, windowOf, windowView,
} from '../../src/features/quest'
import { acceptDefeat, defeatFeature } from '../../src/features/defeat'
import { NET_LEGEND, NET_TAG } from '../../src'
import { TEST_COMBAT, TEST_SERIALIZE, enemyUnit, makeGame, stateHash } from '../../src/testkit'
import { questEntry } from '../../src/features/quest/model'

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
const flagOn = (g: G, name: string): boolean => g.state.flags[storyFlag(name)] === true
const nodes = (g: G, quest = 'fx_t'): Record<string, string> => ((g.state.ext.quest as { active: Record<string, { nodes: Record<string, string> }> }).active[quest]?.nodes ?? {})
const store = (g: G) => g.state.ext.quest as { active: Record<string, { nodes: Record<string, string>; clocks: Record<string, number>; expired?: Record<string, number>; dressed?: string[]; picks: Record<string, string> }>; done: Record<string, { ending: string }>; closed: Record<string, { why: string }>; log: Array<Rec>; window?: Rec }
const open = (g: G, node: string, quest = 'fx_t'): Report[] => g.launch('quest', { quest, node })
const act = (g: G, option?: string): Report[] => g.commit(actNode(g.k, g.state, option))
const tags = (rs: Report[], tag: string) => rs.flatMap((r) => r.timeline.filter((b) => b.tag === tag))
const uses = (g: G, mapKind: string | null = 'block') => questUses(g.k, g.state, mapKind)
const useNames = (g: G, mapKind: string | null = 'block'): string[] => uses(g, mapKind).map((u) => u.name)
const joe = (g: G): void => {
  g.state.actors.npc_joe = { ...clone(g.state.actors[g.state.pc!]!), id: 'npc_joe', name: '喬', role: 'companion' } as never
  g.state.party.push('npc_joe')
}
const pass = (g: G, minutes: number): Report[] => commit(g, [{ op: 'time', minutes }])
/** 用不同的種子找出「這一次擲出來是 want」的一局（用草稿的結果判斷，不提交）。 */
function seedFor(build: (seed: number) => G, want: string, pre?: (g: G) => void): G {
  for (let seed = 1; seed < 400; seed++) {
    const g = build(seed)
    pre?.(g)
    if (actNode(g.k, g.state, undefined).outcome.result === want) return g
  }
  throw new Error(`找不到種子擲出 ${want}`)
}
const ending = (g: G): string | undefined => store(g).done.fx_t?.ending

// ===================================================================================================================
describe('「這裡」的任務項目與去哪裡做（DATA 14.4、14.5；W22、W95）', () => {
  const quests = [line([
    story('a', { at: { where: 'block', block: 'blk_pier' } }),
    story('b', { at: { where: 'bridge', bridge: 'blk_bridge' } }),
    story('c', { at: { where: 'npc', npc: 'npc_lian' } }),
    story('d', { at: undefined }),
  ])]

  it('站的地方對得上才列：碼頭的點在老街不列、在碼頭才列；項目 id 是 quest.open:<線>:<點>，名稱是「任務：<標題>」', () => {
    const g = rig({ quests })
    begin(g)
    expect(useNames(g)).toEqual(['任務：點d'])
    g.state.location = { district: 'd_old', block: 'blk_pier' } as never
    expect(uses(g).map((u) => u.id)).toEqual([useId('fx_t', 'a'), useId('fx_t', 'd')])
    expect(useId('fx_t', 'a')).toBe('quest.open:fx_t:a')
    expect(parseUseId('quest.open:fx_t:a')).toEqual({ quest: 'fx_t', node: 'a' })
    expect(parseUseId('quest.open:fx_t')).toBeNull()
    expect(uses(g).every((u) => u.block === null)).toBe(true)
  })

  it('npc 的點：那個人在隊上或 npc_here 成立才列；block 與 bridge 的點只在街區地圖上列（W95），其餘地圖不列', () => {
    const g = rig({ quests })
    begin(g)
    expect(useNames(g)).not.toContain('任務：點c')
    g.state.ext.t_here = 'npc_lian'
    expect(useNames(g)).toContain('任務：點c')
    g.state.ext.t_here = null
    expect(useNames(g)).not.toContain('任務：點c')
    g.state.location = { district: 'd_old', block: 'blk_bridge' } as never
    expect(useNames(g)).toContain('任務：點b')
    expect(useNames(g, 'site')).toEqual([])
    expect(useNames(g, 'net')).toEqual([])
    expect(useNames(g, 'bridge')).toContain('任務：點b')
    // 沒寫 at 的點也只在街區地圖
    expect(useNames(g, 'site')).not.toContain('任務：點d')
  })

  it('site、area、net 的 at 照核心的 placeMatch 比，不寫死成到不了：站在那個地點（地圖實例的 place）就對得上；街區的點在要地裡不對', () => {
    const g = rig({ quests: [line([story('a')])] })
    g.state.maps = { ...g.state.maps, at: { map: 'm1', sheet: 's1' }, instances: { m1: { place: { where: 'site', id: 'x_site', sheets: ['s1', 's2'] } } } } as never
    expect(hereMatches(g.k, g.state, { where: 'site', site: 'x_site' }, 'site')).toBe(true)
    expect(hereMatches(g.k, g.state, { where: 'site', site: 'x_site', floor: 1 }, 'site')).toBe(true)
    expect(hereMatches(g.k, g.state, { where: 'site', site: 'x_site', floor: 2 }, 'site')).toBe(false)
    expect(hereMatches(g.k, g.state, { where: 'site', site: 'other' }, 'site')).toBe(false)
    expect(hereMatches(g.k, g.state, { where: 'area', area: 'x_site' }, 'site')).toBe(false)
    // 沒寫 at、block、bridge 的點只在街區地圖上對（W95）
    expect(hereMatches(g.k, g.state, undefined, 'site')).toBe(false)
    expect(hereMatches(g.k, g.state, { where: 'block', block: 'blk_home' }, 'site')).toBe(false)
  })

  it('隊友沒到齊：項目列出來但灰掉，原因是「要帶著…。」；到齊就能開', () => {
    const g = rig({ quests: [line([story('a', { allies: ['npc_joe'] })])] })
    begin(g)
    expect(uses(g)[0]!.block).toBe('要帶著喬。')
    expect(() => openNode(g.k, g.state, 'fx_t', 'a')).toThrow('要帶著喬。')
    joe(g)
    expect(uses(g)[0]!.block).toBeNull()
  })

  it('不在這個地方開不了：丟 ActionBlocked；沒有這條線、沒有這個點、線沒在進行都有一句話', () => {
    const g = rig({ quests: [line([story('a', { at: { where: 'block', block: 'blk_pier' } })])] })
    expect(() => openNode(g.k, g.state, 'fx_t', 'a')).toThrow('這條任務線現在沒有在進行。')
    begin(g)
    expect(() => openNode(g.k, g.state, 'fx_t', 'a')).toThrow('你不在這個任務點的地方。')
    expect(() => openNode(g.k, g.state, 'fx_t', 'nope')).toThrow('這條線上沒有這個任務點。')
    expect(() => openNode(g.k, g.state, 'fx_none', 'a')).toThrow('找不到這條任務線。')
  })

  it('requires 沒成立的點不列；成立後列', () => {
    const g = rig({ quests: [line([story('a', { requires: { flags: ['fx_go'] } })])] })
    begin(g)
    expect(useNames(g)).toEqual([])
    commit(g, [{ op: 'flag', key: storyFlag('fx_go'), value: true }])
    expect(useNames(g)).toEqual(['任務：點a'])
  })

  it('內容篩選關掉題材的線整條不列（W35）', () => {
    const g = rig({ quests: [line([story('a')], { tags: ['ntr'] })] })
    begin(g)
    expect(useNames(g)).toEqual(['任務：點a'])
    g.state.rules.contentOff = ['ntr']
    expect(useNames(g)).toEqual([])
    expect(availability(g.k, g.state, questEntry(g.k, 'fx_t')!, store(g).active.fx_t as never, (questEntry(g.k, 'fx_t')!.nodes as Rec[])[0]!).open).toBe(false)
  })

  it('k.grid.listUses 問得到：任務的項目掛在核心的格子地圖「這裡」之下（usesOf 由 quest 登記）', () => {
    const g = rig({ quests })
    begin(g)
    const asked = g.k.grid.listUses({ k: g.k, state: g.state, map: { id: 'm', kind: 'block' }, pos: [0, 0] } as never, { kind: 'x', id: 'x', pos: [0, 0] } as never)
    expect(asked.map((u) => u.name)).toContain('任務：點d')
  })
})

// ===================================================================================================================
describe('story：開了就結算（DATA 14.6；W36）', () => {
  it('story 開了就結算：旗標、計數器、效果、歷練點、feed、later 依序；報告是 quest.node，一拍帶 quest、node、branch、outcome；沒有留視窗', () => {
    const g = rig({
      quests: [line([story('a', {
        success: { set_flags: ['fx_a'], counters: { wall: 1 }, effects: [['cash', 50]], xp: 20, feed: { text: '風聲' }, later: { text: '晚點' }, text: '你見到了連。' },
      })])],
    })
    begin(g)
    const cash = g.state.money.cash
    const rs = open(g, 'a')
    expect(rs[0]!.action).toBe(NODE_ACTION)
    expect(flagOn(g, 'fx_a')).toBe(true)
    expect(storyCounter(g.state, 'wall')).toBe(1)
    expect(g.state.money.cash).toBe(cash + 50)
    expect((g.state.ext.t_xp as Rec[])[0]).toMatchObject({ kind: 'xp', amount: 20 })
    expect((g.state.ext.t_feed as Rec[])[0]).toMatchObject({ text: '風聲' })
    expect((g.state.ext.t_later as Rec[])[0]).toMatchObject({ text: '晚點' })
    // 順序：旗標 → 計數器 → 效果（現金）→ 歷練點 → feed → later
    const order = rs[0]!.changes.map((c) => (c.op === 'flag' ? 'flag' : c.op === 'story_counter' ? 'counter' : c.op === 'ext' && (c as unknown as { key: string }).key !== 'quest' ? (c as unknown as { key: string }).key : c.op === 'cash' ? 'cash' : null)).filter((x) => x !== null)
    expect(order).toEqual(['flag', 'counter', 'cash', 't_xp', 't_feed', 't_later'])
    const beat = tags(rs, NODE_TAG)
    expect(beat).toHaveLength(1)
    expect(beat[0]!.data).toEqual({ quest: 'fx_t', node: 'a', branch: null, outcome: 'success' })
    expect(beat[0]!.text).toBe('你見到了連。')
    expect(nodes(g).a).toBe('done')
    expect(windowOf(g.state)).toBeNull()
    expect(g.k.activity.active(g.state).some((x) => x.kind === 'quest')).toBe(false)
  })

  it('任務點自己的 feed、later 欄位也在結算時給；沒人登記 feed 效果時略過、不丟錯', () => {
    const g = rig({ quests: [line([story('a', { feed: { text: '點上的消息' }, later: [{ text: '點上的之後' }] })])] })
    begin(g)
    open(g, 'a')
    expect((g.state.ext.t_feed as Rec[])[0]).toMatchObject({ text: '點上的消息' })
    expect((g.state.ext.t_later as Rec[])[0]).toMatchObject({ text: '點上的之後' })
  })

  it('一個點做完後，下一個 requires 的點才列；日誌留一筆 node', () => {
    const g = rig({ quests: [line([story('a', { success: { set_flags: ['fx_a'] } }), story('b', { requires: { flags: ['fx_a'] } })])] })
    begin(g)
    expect(useNames(g)).toEqual(['任務：點a'])
    open(g, 'a')
    expect(useNames(g)).toEqual(['任務：點b'])
    expect(nodes(g)).toEqual({ a: 'done', b: 'open' })
    expect(store(g).log.some((x) => x.kind === 'node' && x.node === 'a')).toBe(true)
  })

  it('complete：走完整條線，結局的 reward 結算、線轉 done、日誌留結局，報告有 quest.end 一拍（quest、ending）', () => {
    const g = rig({ quests: [line([story('a', { success: { complete: 'good' } })])] })
    begin(g)
    const rs = open(g, 'a')
    expect(ending(g)).toBe('good')
    expect(flagOn(g, 'fx_end_good')).toBe(true)
    expect(storyCounter(g.state, 'truth')).toBe(1)
    expect(store(g).active.fx_t).toBeUndefined()
    expect(tags(rs, END_TAG)[0]!.data).toEqual({ quest: 'fx_t', ending: 'good' })
    expect(rs[0]!.outcome.result).toBe('success:good')
    expect(questLog(g.k, g.state)[0]!.quests[0]!.status).toBe('done')
  })

  it('結局寫 failed: true：線記成 closed、why 是 failed（不是 done），日誌是 closed／failed，報酬照給；quest.end 一拍帶 failed', () => {
    const g = rig({ quests: [line([story('a', { success: { complete: 'lost' } })], { endings: [{ id: 'done' }, { id: 'lost', title: '敗了', failed: true, reward: { set_flags: ['fx_end_lost'] } }] })] })
    begin(g)
    const rs = open(g, 'a')
    expect(ending(g)).toBeUndefined()
    expect(store(g).closed.fx_t).toMatchObject({ why: 'failed' })
    expect(store(g).active.fx_t).toBeUndefined()
    expect(flagOn(g, 'fx_end_lost')).toBe(true)
    expect(store(g).log.at(-1)).toMatchObject({ kind: 'closed', branch: 'failed' })
    expect(tags(rs, END_TAG)[0]!.data).toEqual({ quest: 'fx_t', ending: 'lost', failed: true })
    expect(JSON.stringify(questLog(g.k, g.state))).toContain('任務失敗')
  })

  it('alt：選項寫 goes: alt 才走第三種結果（沒寫的選項照走 success）；alt 可以帶 complete', () => {
    const node = (): Rec => ({
      id: 'c', title: '岔路', kind: 'choice', at: HOME,
      options: [
        { label: '照做', success: { set_flags: ['fx_plain'] }, alt: { set_flags: ['fx_alt_no'] } },
        { label: '另闢', goes: 'alt', success: { set_flags: ['fx_plain'] }, alt: { set_flags: ['fx_alt'], complete: 'bad' } },
      ],
    })
    const g = rig({ quests: [line([node()])] })
    begin(g)
    open(g, 'c')
    act(g, '照做')
    expect(flagOn(g, 'fx_plain')).toBe(true)
    expect(flagOn(g, 'fx_alt_no')).toBe(false)
    const h = rig({ quests: [line([node()])] })
    begin(h)
    open(h, 'c')
    act(h, '另闢')
    expect(flagOn(h, 'fx_alt')).toBe(true)
    expect(flagOn(h, 'fx_plain')).toBe(false)
    expect(ending(h)).toBe('bad')
  })

  it('complete: true 走預設結局（id 叫 done、沒有就第一個）', () => {
    const g = rig({ quests: [line([story('a', { success: { complete: true } })])] })
    begin(g)
    open(g, 'a')
    expect(ending(g)).toBe('done')
  })

  it('extra：成功與失敗兩支結算完之後都再套一次（requires 與標籤合格的）；不合格的不套', () => {
    const g = rig({
      quests: [line([story('a', {
        success: { set_flags: ['fx_s'] },
        extra: [{ requires: { flags: ['fx_s'] }, set_flags: ['fx_x1'] }, { requires: { flags: ['fx_none'] }, set_flags: ['fx_x2'] }, { tags: ['ntr'], set_flags: ['fx_x3'] }],
      })])],
      patch: { rules: { contentOff: ['ntr'] } },
    })
    begin(g)
    open(g, 'a')
    expect(flagOn(g, 'fx_x1')).toBe(true)
    expect(flagOn(g, 'fx_x2')).toBe(false)
    expect(flagOn(g, 'fx_x3')).toBe(false)
  })

  it('extra 在失敗那一支也套（檢定失敗寫了 fail）', () => {
    const node: Rec = {
      id: 'k', title: '說服', kind: 'check', at: HOME, check: { skill: 'persuade', attr: 'charm', dc: 100 }, success: { set_flags: ['fx_ok'] }, fail: { set_flags: ['fx_bad'] },
      extra: [{ requires: { flags: ['fx_bad'] }, set_flags: ['fx_extra'] }],
    }
    const g = seedFor((seed) => { const x = rig({ quests: [line([node])], seed }); begin(x); open(x, 'k'); return x }, 'fail')
    act(g)
    expect(flagOn(g, 'fx_bad')).toBe(true)
    expect(flagOn(g, 'fx_extra')).toBe(true)
  })

  it('windowView：隊友沒到齊時動作灰掉、列出還缺的人；到齊後可做', () => {
    const g = rig({ quests: [line([{ id: 'c', title: '選', kind: 'choice', at: HOME, allies: ['npc_joe'], options: [{ label: '甲', success: { set_flags: ['fx_j'] } }, { label: '乙', success: { set_flags: ['fx_j2'] } }] }])] })
    begin(g)
    expect(uses(g)[0]!.block).toBe('要帶著喬。')
    joe(g)
    open(g, 'c')
    expect(windowView(g.k, g.state)).toMatchObject({ allies_missing: [], quest_title: '測試線', title: '選', where: { kind: 'block', id: 'blk_home' } })
    g.state.party = g.state.party.filter((x) => x !== 'npc_joe')
    const v = windowView(g.k, g.state)!
    expect(v.allies_missing).toEqual(['npc_joe'])
    expect(v.options.every((o) => o.locked === '要帶著喬。')).toBe(true)
    expect(() => act(g, '甲')).toThrow('要帶著喬。')
  })

  it('node 的 dress：第一次開這一點時套上（until 固定是 node），只套一次；沒人登記 dress 就略過', () => {
    const g = rig({ quests: [line([{ id: 'c', title: '選', kind: 'choice', at: HOME, dress: { items: ['coat'] }, options: [{ label: '甲', success: { set_flags: ['fx_j'] } }, { label: '乙', success: { set_flags: ['fx_j2'] } }] }])] })
    begin(g)
    open(g, 'c')
    const d = (g.state.ext.t_dress as Rec[])
    expect(d).toHaveLength(1)
    expect(d[0]).toMatchObject({ kind: 'dress', id: 'quest:fx_t:c', until: 'node', items: ['coat'] })
    expect(store(g).active.fx_t!.dressed).toEqual(['c'])
    // 先放下再開一次：不重複套
    g.commit(leaveNode(g.k, g.state))
    open(g, 'c')
    expect(g.state.ext.t_dress as Rec[]).toHaveLength(1)
  })

  it('adult_scene：標籤沒被關且 scene 有人登記才開；沒登記或標籤被關時不進場景，結果照給', () => {
    const quests = [line([story('a', { tags: ['ntr'], adult_scene: { scene: 'x', when: 'success' }, success: { set_flags: ['fx_a'] } })])]
    // 沒有人登記 scene：結果照給
    const g1 = rig({ quests })
    begin(g1)
    const rs = open(g1, 'a')
    expect(flagOn(g1, 'fx_a')).toBe(true)
    expect(rs.some((r) => r.launch?.some((l) => l.kind === 'scene'))).toBe(false)
    // 有登記 scene：報告帶 launch（scene 的 setup 是 adult_scene 原樣）
    const toyScene: Feature = { id: 'toy_scene', install: (k) => { k.activity.define({ kind: 'scene', owner: 'toy_scene', order: 26, active: (s) => (s.ext.qr_scene ? { id: 's1', label: '場景' } : null), allow: ['scene.', 'commit:scene.'], reason: () => '場景中。', start: (_k, state, setup, origin) => [{ kind: 'event', action: 'scene.start', location: clone(state.location), party: [], timeline: [], changes: [{ op: 'ext', key: 'qr_scene', value: { setup, origin } } as unknown as Change], outcome: { result: 'started', summary: '場景開始。' } }] }) } }
    const g2 = rig({ quests, features: [toyScene] })
    begin(g2)
    const r2 = open(g2, 'a')
    expect((g2.state.ext.qr_scene as { setup: Rec }).setup).toEqual({ scene: 'x', when: 'success' })
    expect(r2[0]!.adult).toBe(true)
    // 標籤被關：不進場景
    const g3 = rig({ quests, features: [toyScene], patch: { rules: { contentOff: ['ntr'] } } })
    begin(g3)
    open(g3, 'a')
    expect(flagOn(g3, 'fx_a')).toBe(true)
    expect(g3.state.ext.qr_scene).toBeUndefined()
    // when 對不上（只在失敗時）：不進場景
    const g4 = rig({ quests: [line([story('a', { tags: ['ntr'], adult_scene: { scene: 'x', when: 'fail' } })])], features: [toyScene] })
    begin(g4)
    open(g4, 'a')
    expect(g4.state.ext.qr_scene).toBeUndefined()
  })
})

// ===================================================================================================================
describe('choice：選項、隱藏與互斥（DATA 14.4、14.5；W29）', () => {
  const choice = (o: Rec = {}): Rec => ({
    id: 'c', title: '選一邊', kind: 'choice', at: HOME,
    options: [
      { label: '幫連', success: { set_flags: ['fx_help'], counters: { contract: -1 } } },
      { label: '拒絕', success: { set_flags: ['fx_refuse'] } },
      { label: '要有旗標', requires: { flags: ['fx_key'] }, success: { set_flags: ['fx_key_used'] } },
      { label: '要帶喬', allies: ['npc_joe'], success: { set_flags: ['fx_joe_used'] } },
    ], ...o,
  })

  it('開視窗後 windowView 只列看得到的選項（requires、allies 沒到的不出現）；選一個結算，picks 記 label，報告 quest.node 的 branch 是 label', () => {
    const g = rig({ quests: [line([choice()], { exclusive: [['fx_help', 'fx_refuse']] })] })
    begin(g)
    const rs = open(g, 'c')
    expect(rs[0]!.action).toBe(OPEN_ACTION)
    expect(windowOf(g.state)).toMatchObject({ quest: 'fx_t', node: 'c', step: 'open' })
    expect(g.k.activity.active(g.state).map((x) => x.kind)).toContain('quest')
    const v = windowView(g.k, g.state)!
    expect(v.options.map((o) => o.label)).toEqual(['幫連', '拒絕'])
    expect(v.can_leave).toBe(true)
    const rs2 = act(g, '幫連')
    expect(rs2[0]!.action).toBe(NODE_ACTION)
    expect(flagOn(g, 'fx_help')).toBe(true)
    expect(storyCounter(g.state, 'contract')).toBe(-1)
    expect(store(g).active.fx_t!.picks.c).toBe('幫連')
    expect(tags(rs2, NODE_TAG)[0]!.data).toEqual({ quest: 'fx_t', node: 'c', branch: '幫連', outcome: 'success' })
    expect(windowOf(g.state)).toBeNull()
  })

  it('旗標立起、隊友到齊後選項才出現；選不在清單裡的選項丟 ActionBlocked', () => {
    const g = rig({ quests: [line([choice()])] })
    begin(g)
    open(g, 'c')
    expect(() => act(g, '要有旗標')).toThrow('現在沒有這個選項。')
    commit(g, [{ op: 'flag', key: storyFlag('fx_key'), value: true }])
    joe(g)
    expect(windowView(g.k, g.state)!.options.map((o) => o.label)).toEqual(['幫連', '拒絕', '要有旗標', '要帶喬'])
    act(g, '要帶喬')
    expect(flagOn(g, 'fx_joe_used')).toBe(true)
    expect(() => act(g, '幫連')).toThrow('現在沒有開著的任務點。')
  })

  it('exclusive：同一組的一個旗標立起之後，會立起另一個旗標的選項在別的點不再出現；全部選項都被關的點是 closed，日誌標已錯過', () => {
    const quests = [line([
      choice({ id: 'c1', options: [{ label: '幫連', success: { set_flags: ['fx_help'] } }, { label: '拒絕', success: { set_flags: ['fx_refuse'] } }] }),
      { id: 'c2', title: '再選', kind: 'choice', at: HOME, options: [{ label: '再幫', success: { set_flags: ['fx_help'] } }, { label: '再拒', success: { set_flags: ['fx_refuse'] } }] },
      { id: 'c3', title: '只能幫', kind: 'choice', at: HOME, options: [{ label: '只幫', success: { set_flags: ['fx_help', 'fx_x'] } }, { label: '也幫', success: { set_flags: ['fx_help'] } }] },
    ], { exclusive: [['fx_help', 'fx_refuse']] })]
    const g = rig({ quests })
    begin(g)
    open(g, 'c1')
    act(g, '拒絕')
    // c2：「再幫」被關；c3 唯一的選項會立起 fx_help，整個點 closed
    expect(nodes(g).c3).toBe('closed')
    expect(useNames(g)).toEqual(['任務：再選'])
    open(g, 'c2')
    expect(windowView(g.k, g.state)!.options.map((o) => o.label)).toEqual(['再拒'])
    const log = questLog(g.k, g.state)[0]!.quests[0]!
    expect(log.missed).toEqual([{ node: 'c3', title: '只能幫', why: '已錯過' }])
  })

  it('missable：closed_by 的旗標立起後，會立起那個旗標的點被關；整條線都做完或關掉而沒走到結局時，線轉 closed（why: missed）', () => {
    const quests = [line([
      story('a', { success: { set_flags: ['fx_gone'] } }),
      story('b', { requires: { flags: ['fx_gone'] }, success: { set_flags: ['fx_b'] } }),
      story('c', { requires: { flags: ['fx_gone'] }, success: { set_flags: ['fx_late'], complete: 'good' } }),
    ], { missable: [{ flag: 'fx_late', closed_by: ['fx_b'] }] })]
    const g = rig({ quests })
    begin(g)
    open(g, 'a')
    open(g, 'b')
    // fx_b 立起 → c 會立起的 fx_late 被關 → c closed → 全部 done/closed 又沒結局 → 線 closed
    expect(store(g).closed.fx_t).toMatchObject({ why: 'missed' })
    expect(store(g).active.fx_t).toBeUndefined()
    const row = questLog(g.k, g.state)[0]!.quests[0]!
    expect(row).toMatchObject({ status: 'closed', why: '已錯過' })
  })

  it('missable.node：直接關掉一個點', () => {
    const quests = [line([story('a', { success: { set_flags: ['fx_k'] } }), story('b')], { missable: [{ node: 'b', closed_by: ['fx_k'] }] })]
    const g = rig({ quests })
    begin(g)
    open(g, 'a')
    expect(nodes(g).b).toBe('closed')
  })
})

// ===================================================================================================================
describe('check：檢定、重試與 dc_if（DATA 14.4；W23）', () => {
  const chk = (o: Rec = {}, c: Rec = {}): Rec => ({ id: 'k', title: '說服', kind: 'check', at: HOME, check: { skill: 'persuade', attr: 'charm', dc: 15, ...c }, success: { set_flags: ['fx_ok'] }, ...o })
  const build = (node: Rec, extra: Rec = {}) => (seed: number): G => { const g = rig({ quests: [line([node], extra)], seed }); begin(g); open(g, 'k'); return g }

  it('成功走 success；失敗走 fail（寫了 fail）：旗標、報告的 outcome 與 quest.node 的 data 對得上；擲骰那一拍 tag 是 quest.roll', () => {
    const win = seedFor(build(chk({ fail: { set_flags: ['fx_bad'] } }, { dc: -100 })), 'success')
    const rs = act(win)
    expect(flagOn(win, 'fx_ok')).toBe(true)
    expect(tags(rs, NODE_TAG)[0]!.data).toEqual({ quest: 'fx_t', node: 'k', branch: null, outcome: 'success' })
    expect(tags(rs, 'quest.roll')).toHaveLength(1)
    expect(tags(rs, 'quest.roll')[0]!.roll).toBeTruthy()
    const lose = seedFor(build(chk({ fail: { set_flags: ['fx_bad'], text: '搞砸了。' } }, { dc: 100 })), 'fail')
    const rs2 = act(lose)
    expect(flagOn(lose, 'fx_bad')).toBe(true)
    expect(flagOn(lose, 'fx_ok')).toBe(false)
    expect(tags(rs2, NODE_TAG)[0]!.data).toEqual({ quest: 'fx_t', node: 'k', branch: null, outcome: 'fail' })
    expect(nodes(lose).k).toBe('done')
  })

  it('沒寫 fail 的失敗：點還開著，花 retry_hours 小時（預設 1），視窗還在，windowView 寫「再試一次要花 1 小時。」，可以再試', () => {
    const g = seedFor(build(chk({}, { dc: 100 })), 'retry')
    expect(windowView(g.k, g.state)!.action!.retry).toBe('再試一次要花 1 小時。')
    const t0 = g.state.time.hour * 60 + g.state.time.minute
    const rs = act(g)
    expect(rs[0]!.action).toBe(ACT_ACTION)
    expect(rs[0]!.outcome.result).toBe('retry')
    expect((g.state.time.hour * 60 + g.state.time.minute) - t0).toBe(60)
    expect(nodes(g).k).toBe('open')
    expect(windowOf(g.state)).toMatchObject({ node: 'k', step: 'open' })
    expect(flagOn(g, 'fx_ok')).toBe(false)
  })

  it('寫了 fail 就不重試；DC 看 dc_if 由上而下第一個成立的（沒有就是 dc）；window 的 check 給 DC、成功率與誰擲', () => {
    const g = rig({ quests: [line([chk({}, { dc: 12, dc_if: [{ requires: { flags: ['fx_hard'] }, dc: 22 }, { requires: { flags: ['fx_easy'] }, dc: 8 }] })])] })
    begin(g)
    open(g, 'k')
    const dcOf = () => windowView(g.k, g.state)!.action!.check!.dc
    const base = dcOf()
    expect(base).toBe(12 + g.state.rules.dcOffset)
    commit(g, [{ op: 'flag', key: storyFlag('fx_easy'), value: true }])
    expect(dcOf()).toBe(8 + g.state.rules.dcOffset)
    commit(g, [{ op: 'flag', key: storyFlag('fx_hard'), value: true }])
    expect(dcOf()).toBe(22 + g.state.rules.dcOffset)
    const v = windowView(g.k, g.state)!.action!.check!
    expect(v).toMatchObject({ skill: 'persuade', skill_name: '說服', attr: 'charm', roller: g.state.pc, assist: false })
    expect(v.chance).toBeGreaterThanOrEqual(5)
    expect(v.chance).toBeLessThanOrEqual(95)
  })

  it('隊友：寫了 allies 時隊上這一項最好的人擲；另一位有 2 級以上協力 +2（W23）', () => {
    const g = rig({ quests: [line([chk({ allies: ['npc_joe'] })])] })
    begin(g)
    joe(g)
    g.state.actors.npc_joe!.skills.persuade = 3
    g.state.actors.npc_joe!.attrs.charm = 14
    g.state.actors[g.state.pc!]!.skills.persuade = 2
    open(g, 'k')
    const v = windowView(g.k, g.state)!.action!.check!
    expect(v.roller).toBe('npc_joe')
    expect(v.assist).toBe(true)
    // 沒寫 allies：主角自己擲
    const g2 = rig({ quests: [line([chk()])] })
    begin(g2)
    joe(g2)
    g2.state.actors.npc_joe!.skills.persuade = 5
    open(g2, 'k')
    expect(windowView(g2.k, g2.state)!.action!.check!.roller).toBe(g2.state.pc)
  })

  it('隊友：主角人在網內時，沒跟進去的隊友（檢定沒有 net 標籤）不擲也不協力；有跟進去的照舊（fix-long T3 第 2 條）', () => {
    const inside = new Set<string>()
    const net: Feature = { id: 'toy_net', install: (k) => k.stats.addCheckTags('toy_net', (_s, actor) => (inside.has(actor) ? [NET_TAG] : [])) }
    const g = rig({ quests: [line([chk({ allies: ['npc_joe'] })])], features: [net] })
    begin(g)
    joe(g)
    g.state.actors.npc_joe!.skills.persuade = 5
    g.state.actors[g.state.pc!]!.skills.persuade = 2
    open(g, 'k')
    const check = () => windowView(g.k, g.state)!.action!.check!
    expect(check()).toMatchObject({ roller: 'npc_joe', assist: true })
    inside.add(g.state.pc!)
    expect(check()).toMatchObject({ roller: g.state.pc, assist: false })
    inside.add('npc_joe')
    expect(check()).toMatchObject({ roller: 'npc_joe', assist: true })
  })

  it('檢定的選項（choice 的一個選項帶 check）：結算走選項的 success／fail，picks 記 label', () => {
    const node: Rec = { id: 'k', title: '選', kind: 'choice', at: HOME, options: [{ label: '硬說', check: { skill: 'persuade', attr: 'charm', dc: -100 }, success: { set_flags: ['fx_win' ] }, fail: { set_flags: ['fx_lose'] } }, { label: '算了', success: { set_flags: ['fx_skip'] } }] }
    const g2 = rig({ quests: [line([node])] })
    begin(g2)
    open(g2, 'k')
    expect(windowView(g2.k, g2.state)!.options[0]!.check!.dc).toBe(-100 + g2.state.rules.dcOffset)
    let done = false
    for (let seed = 1; seed < 100 && !done; seed++) {
      const x = rig({ quests: [line([node])], seed })
      begin(x); open(x, 'k')
      const d = actNode(x.k, x.state, '硬說')
      if (d.outcome.result !== 'success') continue
      x.commit(d)
      expect(flagOn(x, 'fx_win')).toBe(true)
      expect(store(x).active.fx_t!.picks.k).toBe('硬說')
      done = true
    }
    expect(done).toBe(true)
  })

  it('擲骰會推進亂數（rng）：同一個視窗提交兩次會擲出不同的骰面', () => {
    const g = seedFor(build(chk({}, { dc: 100 })), 'retry')
    const a = g.state.rng
    act(g)
    expect(g.state.rng).not.toEqual(a)
  })
})

// ===================================================================================================================
describe('視窗：離開、進行中不能做別的、自癒（DATA 14.6）', () => {
  const quests = [line([{ id: 'c', title: '選', kind: 'choice', at: HOME, options: [{ label: '甲', success: { set_flags: ['fx_j'] } }, { label: '乙', success: { set_flags: ['fx_j2'] } }] }, story('s')])]

  it('quest.leave 把視窗關掉、任務點還開著；視窗開著時開別的點丟「正在進行」', () => {
    const g = rig({ quests })
    begin(g)
    open(g, 'c')
    expect(() => openNode(g.k, g.state, 'fx_t', 'c')).toThrow('這一步已經開著了。')
    expect(() => openNode(g.k, g.state, 'fx_t', 's')).toThrow('「測試線」正在進行，先把這一步做完。')
    expect(() => open(g, 's')).toThrow('測試線正在進行，先把這一步做完。')
    const rs = g.commit(leaveNode(g.k, g.state))
    expect(rs[0]!.action).toBe('quest.leave')
    expect(windowOf(g.state)).toBeNull()
    expect(nodes(g).c).toBe('open')
    expect(() => leaveNode(g.k, g.state)).toThrow('現在沒有開著的任務點。')
    open(g, 's')
    expect(nodes(g).s).toBe('done')
  })

  it('視窗開著時活動 quest 在進行中：只放行 quest 與玩法的報告；別的事被擋，原因是一句話', () => {
    const g = rig({ quests })
    begin(g)
    open(g, 'c')
    expect(g.blockOf('commit:quest.act')).toBeNull()
    expect(g.blockOf('commit:shop.buy')).toMatch(/測試線正在進行，先把這一步做完/)
    expect(g.blockOf('battle.start')).toBeNull()
  })

  it('讀存檔回來：視窗還在，windowView 一樣', () => {
    const g = rig({ quests })
    begin(g)
    open(g, 'c')
    const before = windowView(g.k, g.state)
    const raw = g.save('manual')
    expect(g.load(raw)).toBeNull()
    expect(windowView(g.k, g.state)).toEqual(before)
  })

  it('視窗的線不在進行了（被收回、孤兒）：視窗當作沒有，tick 清掉', () => {
    const g = rig({ quests })
    begin(g)
    open(g, 'c')
    const s = clone(store(g)) as Rec
    delete (s.active as Rec).fx_t
    g.state.ext.quest = s
    expect(windowOf(g.state)).toBeNull()
    expect(windowView(g.k, g.state)).toBeNull()
  })
})

// ===================================================================================================================
describe('combat：開戰、交回、戰敗（DATA 14.4；ADR 0021；dev/adr/0016）', () => {
  const fight = (o: Rec = {}, c: Rec = {}): Rec => ({ id: 'f', title: '打一場', kind: 'combat', at: HOME, combat: { foes: [{ en: 'en_thug', n: 2 }], grade: 1, ...c }, success: { set_flags: ['fx_won'] }, ...o })

  it('開戰：視窗變 wait，戰鬥的 origin.by 是 quest、ext 對回任務點；敵人照 foes 與 n 展開；setup 可以逃跑', () => {
    const g = rig({ quests: [line([fight()])] })
    begin(g)
    open(g, 'f')
    const rs = act(g)
    expect(rs[0]!.action).toBe(ACT_ACTION)
    expect(windowOf(g.state)).toMatchObject({ node: 'f', step: 'wait', launched: 'battle' })
    const b = g.state.battle!
    expect(b.origin.ext).toMatchObject({ by: 'quest', quest: 'fx_t', node: 'f' })
    expect(Object.values(b.units).filter((u) => u.side === 'foe')).toHaveLength(2)
    expect(b.origin.escapable).toBe(true)
    expect(windowView(g.k, g.state)).toMatchObject({ step: 'wait', can_leave: false })
    expect(() => act(g)).toThrow('這一步已經開出去了，先把它做完。')
    expect(() => leaveNode(g.k, g.state)).toThrow('這一步已經開出去了，先把它做完。')
  })

  it('打贏：在戰鬥結束那一份報告裡結算 success（旗標、quest.node 一拍、視窗關掉）', async () => {
    const g = rig({ quests: [line([fight()])] })
    begin(g)
    open(g, 'f')
    act(g)
    g.state.battle!.result = { outcome: 'win', text: '' } as never
    const r = await g.finishBattle()
    expect(flagOn(g, 'fx_won')).toBe(true)
    expect(nodes(g).f).toBe('done')
    expect(windowOf(g.state)).toBeNull()
    expect(tags(r.reports, NODE_TAG)[0]!.data).toEqual({ quest: 'fx_t', node: 'f', branch: null, outcome: 'success' })
  })

  it('逃跑：視窗關掉、任務點還開著、不結算', async () => {
    const g = rig({ quests: [line([fight({ fail: { set_flags: ['fx_lost'] } })])] })
    begin(g)
    open(g, 'f')
    act(g)
    g.state.battle!.result = { outcome: 'fled', text: '' } as never
    await g.finishBattle()
    expect(windowOf(g.state)).toBeNull()
    expect(nodes(g).f).toBe('open')
    expect(flagOn(g, 'fx_lost')).toBe(false)
    expect(flagOn(g, 'fx_won')).toBe(false)
  })

  it('打輸：先走戰敗，接受結果之後才結算 fail（寫了 fail）；combat.defeat 帶進戰敗的選事件', async () => {
    const g = rig({ quests: [line([fight({ fail: { set_flags: ['fx_lost'] } }, { defeat: 'df_any' })])], defeat: true })
    begin(g)
    open(g, 'f')
    act(g)
    expect(g.state.battle!.origin.ext).toMatchObject({ defeat_event: 'df_any' })
    g.state.battle!.result = { outcome: 'lose', text: '' } as never
    await g.finishBattle()
    // 戰敗還沒接受：fail 還沒結算，視窗還在 wait
    expect(flagOn(g, 'fx_lost')).toBe(false)
    expect(nodes(g).f).toBe('open')
    g.commit(acceptDefeat(g.k, g.state))
    expect(flagOn(g, 'fx_lost')).toBe(true)
    expect(nodes(g).f).toBe('done')
    expect(windowOf(g.state)).toBeNull()
    expect(flagOn(g, 'fx_won')).toBe(false)
  })

  it('combat.defeat 的載入檢查查戰敗事件（defeat_event）：事件（event）種類同時裝著也不受影響', () => {
    const both = { id: 'run_event_kind', content: { event: [{ id: 'ev_other' }] } } as unknown as ContentPack
    const stub: Feature = { id: 'run_event_stub', install: (k) => k.content.defineKind({ kind: 'event', owner: 'run_event_stub', ...INERT }) }
    const load = (defeat: string) => () => makeGame({
      features: [STUBS, stub, questFeature, TEST_COMBAT, defeatFeature],
      content: [SUPPORT, DEFEAT_PACK, both, { id: 'run_quests', content: { quest: [line([fight({}, { defeat })])] } } as unknown as ContentPack],
    })
    // 只在 defeat_event 裡有的 id：兩種內容都裝時照樣載入
    expect(load('df_any')).not.toThrow()
    // 只在事件（event）裡有的 id：戰敗那邊讀不到，要擋下
    expect(load('ev_other')).toThrow('查不到戰敗事件 ev_other')
    expect(load('df_nope')).toThrow('查不到戰敗事件 df_nope')
  })

  it('打輸而沒寫 fail：接受戰敗之後回到任務點（視窗關掉、點還開著）', async () => {
    const g = rig({ quests: [line([fight()])], defeat: true })
    begin(g)
    open(g, 'f')
    act(g)
    g.state.battle!.result = { outcome: 'lose', text: '' } as never
    await g.finishBattle()
    g.commit(acceptDefeat(g.k, g.state))
    expect(windowOf(g.state)).toBeNull()
    expect(nodes(g).f).toBe('open')
    expect(useNames(g)).toContain('任務：打一場')
  })

  it('choice 選項帶 combat：結算走選項的 success，picks 記 label；ext 帶 option', async () => {
    const node: Rec = { id: 'f', title: '選', kind: 'choice', at: HOME, options: [{ label: '動手', combat: { foes: [{ en: 'en_thug' }] }, success: { set_flags: ['fx_won'] } }, { label: '不動手', success: { set_flags: ['fx_peace'] } }] }
    const g = rig({ quests: [line([node])] })
    begin(g)
    open(g, 'f')
    act(g, '動手')
    expect(g.state.battle!.origin.ext).toMatchObject({ option: '動手' })
    g.state.battle!.result = { outcome: 'win', text: '' } as never
    await g.finishBattle()
    expect(flagOn(g, 'fx_won')).toBe(true)
    expect(store(g).active.fx_t!.picks.f).toBe('動手')
  })

  it('別人開的戰鬥（origin.by 不是 quest）打贏，quest 不插手', async () => {
    const g = rig({ quests: [line([fight()])] })
    begin(g)
    open(g, 'f')
    // 視窗還開著（step open），來一場別人的戰鬥
    g.startBattle({ mode: 'meat', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }], foes: [{ from: 'enemy', id: 'en_thug' }] } as never)
    g.state.battle!.result = { outcome: 'win', text: '' } as never
    await g.finishBattle()
    expect(nodes(g).f).toBe('open')
    expect(flagOn(g, 'fx_won')).toBe(false)
  })
})

// ===================================================================================================================
describe('opinion 與 commission：玩法活動的交回（DATA 14.4）', () => {
  const op = (o: Rec = {}): Rec => ({ id: 'o', title: '輿論戰', kind: 'opinion', at: HOME, opinion: { setup: { topic: 'x' } }, success: { set_flags: ['fx_op_ok'] }, ...o })
  const cm = (o: Rec = {}): Rec => ({ id: 'm', title: '委託', kind: 'commission', at: HOME, commission: 'cm_lian', success: { set_flags: ['fx_cm_ok'] }, ...o })
  const endOf = (g: G, kind: 'opinion' | 'commission', outcome: string, action = `${kind}.end`): Report[] => {
    const key = TOY_STATE[kind]!
    const toy = g.state.ext[key] as { origin: never }
    const end = endActivity(g.k, { state: g.state, kind, id: `${kind}1`, origin: toy.origin, outcome, result: {} })
    const d = { kind: 'event' as const, action, location: clone(g.state.location), party: [], timeline: [], changes: [{ op: 'ext', key, value: null } as unknown as Change, ...end.changes], outcome: { result: outcome, summary: `${kind} 結束。` } }
    return g.commit(attachActivityEnd(d, end))
  }

  it('opinion：開出去帶 setup 與 origin（by quest）；贏（major、minor）結算 success；平手與輸走 fail，沒寫 fail 就回到任務點', () => {
    for (const [outcome, want] of [['major', true], ['minor', true], ['draw', false], ['lost', false]] as const) {
      const g = rig({ quests: [line([op({ fail: { set_flags: ['fx_op_bad'] } })])] })
      begin(g)
      open(g, 'o')
      act(g)
      expect(g.state.ext.qr_opinion).toMatchObject({ setup: { topic: 'x' }, origin: { by: 'quest', ext: { quest: 'fx_t', node: 'o' } } })
      expect(windowOf(g.state)).toMatchObject({ step: 'wait', launched: 'opinion' })
      endOf(g, 'opinion', outcome)
      expect(flagOn(g, 'fx_op_ok')).toBe(want)
      expect(flagOn(g, 'fx_op_bad')).toBe(!want)
      expect(nodes(g).o).toBe('done')
      expect(windowOf(g.state)).toBeNull()
    }
    const g = rig({ quests: [line([op()])] })
    begin(g)
    open(g, 'o')
    act(g)
    endOf(g, 'opinion', 'lost')
    expect(nodes(g).o).toBe('open')
    expect(windowOf(g.state)).toBeNull()
  })

  it('commission：開出去的 setup 是 { def: <委託 id> }；done 結算 success；failed 走 fail（沒寫 fail 就回到點）', () => {
    const g = rig({ quests: [line([cm({ fail: { set_flags: ['fx_cm_bad'] } })])] })
    begin(g)
    open(g, 'm')
    act(g)
    expect((g.state.ext.qr_commission as { setup: Rec }).setup).toEqual({ def: 'cm_lian' })
    endOf(g, 'commission', 'done')
    expect(flagOn(g, 'fx_cm_ok')).toBe(true)
    expect(nodes(g).m).toBe('done')
  })

  it('commission 失敗：委託退回入口快照之後才發 failed；任務點結算 fail（旗標在，視窗關）', () => {
    const g = rig({ quests: [line([cm({ fail: { set_flags: ['fx_cm_bad'] } })])] })
    begin(g)
    open(g, 'm')
    act(g)
    const origin = (g.state.ext.qr_commission as { origin: never }).origin
    expect(g.rewindTo(g.state.snapshots.find((x) => x.kind === 'entry')!.id, { summary: '委託失敗，回到入口。' })).toBeNull()
    expect(g.state.ext.qr_commission).toBeUndefined()
    // 回到入口那一刻：視窗還是 wait，但活動不在了，視窗退回「還沒做」
    expect(windowView(g.k, g.state)!.step).toBe('open')
    const end = endActivity(g.k, { state: g.state, kind: 'commission', id: 'commission1', origin, outcome: 'failed', result: {} })
    g.commit(attachActivityEnd({ kind: 'event', action: 'commission.failed', location: clone(g.state.location), party: [], timeline: [], changes: [...end.changes], outcome: { result: 'failed', summary: '委託失敗。' } }, end))
    expect(flagOn(g, 'fx_cm_bad')).toBe(true)
    expect(nodes(g).m).toBe('done')
    expect(windowOf(g.state)).toBeNull()
  })

  it('commission 撤退：回到入口、點還開著；視窗自癒成 open，可以離開也可以再開出去', () => {
    const g = rig({ quests: [line([cm()])] })
    begin(g)
    open(g, 'm')
    act(g)
    const origin = (g.state.ext.qr_commission as { origin: never }).origin
    g.rewindTo(g.state.snapshots.find((x) => x.kind === 'entry')!.id, { summary: '撤退。' })
    const end = endActivity(g.k, { state: g.state, kind: 'commission', id: 'commission1', origin, outcome: 'retreat', result: {} })
    g.commit(attachActivityEnd({ kind: 'event', action: 'commission.retreat', location: clone(g.state.location), party: [], timeline: [], changes: [...end.changes], outcome: { result: 'retreat', summary: '撤退。' } }, end))
    expect(nodes(g).m).toBe('open')
    expect(windowView(g.k, g.state)).toMatchObject({ step: 'open', can_leave: true })
    // 再做一次：沒有被「已經開出去了」擋住
    const rs = act(g)
    expect(rs[0]!.action).toBe(ACT_ACTION)
    expect(g.state.ext.qr_commission).toBeTruthy()
  })

  it('netfight：直接開一場內海戰（mode net、ext 對回任務點）；打贏結算 success、逃跑／拔線視窗關掉任務點還開著', async () => {
    const g = rig({ quests: [line([{ id: 'n', title: '內海', kind: 'netfight', at: HOME, netfight: { foes: [{ en: 'en_thug', n: 2 }], grade: 1 }, success: { set_flags: ['fx_won'] } }])] })
    begin(g)
    open(g, 'n')
    act(g)
    const b = g.state.battle!
    expect(b.mode).toBe('net')
    expect(b.origin.ext).toMatchObject({ by: 'quest', quest: 'fx_t', node: 'n' })
    expect(windowOf(g.state)).toMatchObject({ node: 'n', step: 'wait', launched: 'battle' })
    g.state.battle!.result = { outcome: 'win', text: '' } as never
    await g.finishBattle()
    expect(flagOn(g, 'fx_won')).toBe(true)
    expect(nodes(g).n).toBe('done')
    expect(windowOf(g.state)).toBeNull()
    const h = rig({ quests: [line([{ id: 'n', title: '內海', kind: 'netfight', at: HOME, netfight: { foes: [{ en: 'en_thug' }], grade: 1 }, success: { set_flags: ['fx_won'] } }])] })
    begin(h)
    open(h, 'n')
    act(h)
    h.state.battle!.result = { outcome: 'jack_out', text: '' } as never
    await h.finishBattle()
    expect(windowOf(h.state)).toBeNull()
    expect(nodes(h).n).toBe('open')
  })

  it('combat.map：special_map 的名字進戰鬥的 place，地圖定義的 battle { cover, field } 成為開戰的遮蔽與場地；查不到的地圖載入就擋', () => {
    const map = { id: 'sm_dock', name: '碼頭', kind: 'subnet', size: [3, 3], sheets: [{ id: 's', name: '圖', size: [3, 3], layout: ['###', '#E#', '###'], legend: { ...NET_LEGEND }, cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '入口' }] }], battle: { cover: 'dense', field: { dark: true } } }
    const stub: ContentPack = { id: 'sm', content: { special_map: [map] } } as unknown as ContentPack
    const features = [STUBS, questFeature, TEST_COMBAT, toyActivity('opinion'), toyActivity('commission')]
    const g = makeGame({ features, content: [SUPPORT, stub, { id: 'q', content: { quest: [line([op(), { id: 'f', title: '打一場', kind: 'combat', at: HOME, combat: { foes: [{ en: 'en_thug' }], grade: 1, map: 'sm_dock' }, success: { set_flags: ['fx_won'] } }])] } } as unknown as ContentPack] }).game
    g.state.location = { district: 'd_old', block: 'blk_home' } as never
    begin(g)
    open(g, 'f')
    act(g)
    expect(g.state.battle!.origin.place).toBe('碼頭')
    expect(g.state.battle!.field).toMatchObject({ dark: true })
    expect(g.state.battle!.origin.ext).toMatchObject({ map: 'sm_dock' })
  })

  it('玩法沒有裝：點灰掉，原因「這一步要的玩法沒有裝。」；開得了視窗的 choice 也一樣；netfight 不再灰掉（直接開內海戰，M6 收尾修正批・丙）；commission 的 variants 由 M6-legend 做（這裡只看它列得出來）', () => {
    const g = rig({
      quests: [line([
        op({ id: 'o' }), cm({ id: 'm' }),
        { id: 'n', title: '內海', kind: 'netfight', at: HOME, netfight: { foes: [{ en: 'en_thug' }] }, success: { set_flags: ['fx_n'] } },
        cm({ id: 'v', title: '傳奇', commission: undefined, variants: [{ id: 'a', commission: 'cm_lian', ending: 'good' }] }),
      ])],
    })
    begin(g)
    const reasons = Object.fromEntries(uses(g).map((u) => [u.name, u.block]))
    expect(reasons['任務：內海']).toBeNull()
    expect(reasons['任務：委託']).toBeNull()
    expect(reasons['任務：輿論戰']).toBeNull()
    expect(reasons['任務：傳奇']).toBeNull()
  })

  it('opinion、commission 沒人登記：點灰掉，原因 NO_PLAY；開不了', () => {
    // 不裝玩具活動
    const feats = [STUBS, questFeature, TEST_COMBAT]
    const g = makeGame({ features: feats, content: [SUPPORT, { id: 'q', content: { quest: [line([op(), cm()])] } } as unknown as ContentPack] }).game
    g.state.location = { district: 'd_old', block: 'blk_home' } as never
    begin(g)
    expect(uses(g).map((u) => u.block)).toEqual([NO_PLAY, NO_PLAY])
    expect(() => openNode(g.k, g.state, 'fx_t', 'o')).toThrow(NO_PLAY)
  })
})

// ===================================================================================================================
describe('期限（DATA 14.5；W30）', () => {
  const dl = (deadline: Rec, o: Rec = {}): Rec => story('d', { deadline, requires: { flags: ['fx_go'] }, success: { set_flags: ['fx_d_ok'] }, ...o })
  const start = (nodes: Rec[]): G => { const g = rig({ quests: [line(nodes)] }); begin(g); return g }
  const go = (g: G): void => { commit(g, [{ op: 'flag', key: storyFlag('fx_go'), value: true }]) }
  const DAY = 1440

  it('days：計時從 from 旗標第一次被看到的那一刻起算（clocks[from]）；沒立起之前沒有壓力；到期那一份報告之後點不再開', () => {
    const g = start([dl({ kind: 'days', from: 'fx_go', days: 2, on_expire: 'wait' }), story('x', { requires: { flags: ['fx_x'] } })])
    expect(store(g).active.fx_t!.clocks.fx_go).toBeUndefined()
    pass(g, 3 * DAY)
    go(g)
    const clock = store(g).active.fx_t!.clocks.fx_go
    expect(clock).toBeDefined()
    expect(useNames(g)).toEqual(['任務：點d'])
    pass(g, DAY)
    expect(useNames(g)).toEqual(['任務：點d'])
    pass(g, DAY)
    // 到期：on_expire wait → 這一次作廢，點 closed，expired 記下時間
    expect(nodes(g).d).toBe('closed')
    expect(store(g).active.fx_t!.expired!.d).toBeGreaterThanOrEqual(clock + 2 * DAY)
    expect(useNames(g)).toEqual([])
    expect(store(g).log.some((x) => x.kind === 'deadline' && x.node === 'd')).toBe(true)
  })

  it('days + 結果（on_expire 寫結果）：到期結算一次（旗標、計數器），expired 記下；沒寫 close 點還開著但期限已過，不會再結算；close: true 才關掉', () => {
    const g = start([dl({ kind: 'days', from: 'fx_go', days: 1, on_expire: { set_flags: ['fx_late'], counters: { wall: -1 } } })])
    go(g)
    const rs = pass(g, DAY)
    expect(flagOn(g, 'fx_late')).toBe(true)
    expect(storyCounter(g.state, 'wall')).toBe(-1)
    expect(tags(rs, 'quest.deadline')[0]!.data).toEqual({ quest: 'fx_t', node: 'd', close: false })
    expect(nodes(g).d).not.toBe('closed')
    expect(useNames(g)).toEqual([])
    pass(g, DAY)
    expect(storyCounter(g.state, 'wall')).toBe(-1)
    // close: true
    const g2 = start([dl({ kind: 'days', from: 'fx_go', days: 1, on_expire: { set_flags: ['fx_late'], close: true } })])
    go(g2)
    pass(g2, DAY)
    expect(nodes(g2).d).toBe('closed')
  })

  it('期限的結果可以走結局（complete）：結算 reward、線轉 done', () => {
    const g = start([dl({ kind: 'days', from: 'fx_go', days: 1, on_expire: { complete: 'bad', close: true } }), story('z', { requires: { flags: ['fx_never'] }, success: { complete: 'good' } })])
    go(g)
    pass(g, DAY)
    expect(ending(g)).toBe('bad')
  })

  it('只剩 urgent_days（3）天起標紅：questLog 的 open 帶 deadline { remaining_days, urgent }，questMarkers 的報告點 status 是 urgent', () => {
    const g = start([dl({ kind: 'days', from: 'fx_go', days: 5, on_expire: 'wait' }, { at: HOME })])
    go(g)
    const row = () => questLog(g.k, g.state)[0]!.quests[0]!.open[0]!
    expect(row().deadline).toEqual({ kind: 'days', remaining_days: 5, urgent: false })
    expect(questMarkers(g.k, g.state, { block: 'blk_home', district: 'd_old' }).find((m) => m.role === 'report')).toMatchObject({ node: 'd', status: 'active', title: '測試線：點d' })
    pass(g, 2 * DAY)
    expect(row().deadline).toEqual({ kind: 'days', remaining_days: 3, urgent: true })
    expect(questMarkers(g.k, g.state, { block: 'blk_home', district: 'd_old' }).find((m) => m.role === 'report')!.status).toBe('urgent')
    pass(g, 2 * DAY + 600)
    expect(row().deadline).toEqual({ kind: 'days', remaining_days: 1, urgent: true })
  })

  it('city_event：大事在的時候開著（clocks["city:<點>"] 記下開始）；大事結束沒做完：wait 清掉記號（下一次大事再開）；結果型結算一次', () => {
    const g = start([dl({ kind: 'city_event', event: 'ev_riot', on_expire: 'wait' }, { requires: undefined })])
    expect(useNames(g)).toEqual([])
    g.state.ext.t_city = ['ev_riot']
    pass(g, 10)
    expect(useNames(g)).toEqual(['任務：點d'])
    expect(store(g).active.fx_t!.clocks['city:d']).toBeDefined()
    g.state.ext.t_city = []
    pass(g, 10)
    expect(store(g).active.fx_t!.clocks['city:d']).toBeUndefined()
    expect(nodes(g).d).not.toBe('closed')
    expect(useNames(g)).toEqual([])
    g.state.ext.t_city = ['ev_riot']
    pass(g, 10)
    expect(useNames(g)).toEqual(['任務：點d'])
    // 結果型：大事結束就結算
    const h = start([dl({ kind: 'city_event', event: 'ev_riot', on_expire: { set_flags: ['fx_riot_over'], close: true } }, { requires: undefined })])
    h.state.ext.t_city = ['ev_riot']
    pass(h, 10)
    h.state.ext.t_city = []
    pass(h, 10)
    expect(flagOn(h, 'fx_riot_over')).toBe(true)
    expect(nodes(h).d).toBe('closed')
  })

  it('deadlineView：還沒開始計時的 days、已經過了的不給', () => {
    const g = start([dl({ kind: 'days', from: 'fx_go', days: 2, on_expire: 'wait' })])
    const entry = questEntry(g.k, 'fx_t')!
    const a = store(g).active.fx_t as never
    const c = (entry.nodes as Rec[])[0]!
    const d = { kind: 'days' as const, from: 'fx_go', days: 2, wait: true, outcome: null }
    expect(deadlineView(g.k, g.state, a, 'd', d)).toBeNull()
    void c
    go(g)
    expect(deadlineView(g.k, g.state, store(g).active.fx_t as never, 'd', d)).toMatchObject({ kind: 'days', remaining_days: 2 })
    pass(g, 2 * DAY)
    expect(deadlineView(g.k, g.state, store(g).active.fx_t as never, 'd', d)).toBeNull()
  })

  it('期限到的時候這一點的視窗開著：先不動（先做完那一步）', () => {
    const node: Rec = { id: 'c', title: '選', kind: 'choice', at: HOME, requires: { flags: ['fx_go'] }, deadline: { kind: 'days', from: 'fx_go', days: 1, on_expire: 'wait' }, options: [{ label: '甲', success: { set_flags: ['fx_j'] } }, { label: '乙', success: { set_flags: ['fx_j2'] } }] }
    const g = start([node])
    go(g)
    // 開視窗後時間過了期限
    open(g, 'c')
    pass(g, 2 * DAY)
    expect(nodes(g).c).toBe('open')
    expect(windowOf(g.state)).toMatchObject({ node: 'c' })
  })

  it('整條線停住：期限關掉了最後一個點而沒走到結局，why 是 expired；日誌標「期限到了，沒趕上」', () => {
    const g = start([dl({ kind: 'days', from: 'fx_go', days: 1, on_expire: 'wait' }, { success: { set_flags: ['fx_d_ok'], complete: 'good' } })])
    go(g)
    pass(g, DAY)
    expect(store(g).closed.fx_t).toMatchObject({ why: 'expired' })
    expect(questLog(g.k, g.state)[0]!.quests[0]).toMatchObject({ status: 'closed', why: '期限到了，沒趕上' })
  })
})

// ===================================================================================================================
describe('tick：第一次被看到、牆報、純函式與回收（DATA 14.10；W20）', () => {
  it('開始一條線之後，第一個開著的點被記成 open（第一次被看到）；requires 沒成立的不記，成立後下一份報告才記', () => {
    const g = rig({ quests: [line([story('a'), story('b', { requires: { flags: ['fx_go'] } })])] })
    begin(g)
    expect(nodes(g)).toEqual({ a: 'open' })
    commit(g, [{ op: 'flag', key: storyFlag('fx_go'), value: true }])
    expect(nodes(g)).toEqual({ a: 'open', b: 'open' })
  })

  it('沒有任何變化就沒有草稿：tick 純函式，呼叫前後狀態逐位元組相同', () => {
    const g = rig({ quests: [line([story('a')])] })
    begin(g)
    const h = stateHash(g.state)
    const out = tick(g.k, g.state, { time: { start: g.state.time, end: g.state.time } } as never)
    expect(out).toEqual([])
    expect(stateHash(g.state)).toBe(h)
    questLog(g.k, g.state); questMarkers(g.k, g.state, { block: 'blk_home' }); uses(g); windowView(g.k, g.state)
    expect(stateHash(g.state)).toBe(h)
  })

  it('被收回的報告、回到快照的報告不掃（rewind、retracted）', () => {
    const g = rig({ quests: [line([story('a')])] })
    begin(g)
    expect(tick(g.k, g.state, { time: { start: g.state.time, end: g.state.time }, rewind: { reason: 'x' } } as never)).toEqual([])
    expect(tick(g.k, g.state, { time: { start: g.state.time, end: g.state.time }, retracted: true } as never)).toEqual([])
  })

  it('回到快照：任務進度跟著回去（視窗、nodes、旗標）', () => {
    const g = rig({ quests: [line([{ id: 'c', title: '選', kind: 'choice', at: HOME, options: [{ label: '甲', success: { set_flags: ['fx_j'] } }, { label: '乙', success: { set_flags: ['fx_j2'] } }] }])] })
    begin(g)
    open(g, 'c')
    const snap = g.save('manual')
    act(g, '甲')
    expect(nodes(g).c).toBe('done')
    expect(g.load(snap)).toBeNull()
    expect(nodes(g).c).toBe('open')
    expect(windowOf(g.state)).toMatchObject({ node: 'c' })
    expect(flagOn(g, 'fx_j')).toBe(false)
  })

  it('報告的 action 對得上：期限到是 quest.deadline、整條線停住是 quest.closed、第一次看到是 quest.seen', () => {
    const g = rig({ quests: [line([story('a', { requires: { flags: ['fx_go'] }, deadline: { kind: 'days', from: 'fx_go', days: 1, on_expire: 'wait' } })])] })
    begin(g)
    const seen = commit(g, [{ op: 'flag', key: storyFlag('fx_go'), value: true }])
    expect(seen.some((r) => r.action === 'quest.seen')).toBe(true)
    const rs = pass(g, 1440)
    expect(rs.some((r) => r.action === 'quest.deadline')).toBe(true)
  })
})

// ===================================================================================================================
describe('地圖標記：報告點（DATA 14.11）', () => {
  it('開著的點在這個街區（或橋）、這個人在身邊才標；npc 在隊上不標；net、site、area 不標；status active', () => {
    const g = rig({ quests: [line([
      story('a'),
      story('b', { at: { where: 'block', block: 'blk_pier' } }),
      story('c', { at: { where: 'npc', npc: 'npc_lian' } }),
      story('d', { at: { where: 'net', net: 'blk_pier' } }),
    ])] })
    begin(g)
    const rep = (p: Rec) => questMarkers(g.k, g.state, p as never).filter((m) => m.role === 'report').map((m) => m.node)
    expect(rep({ block: 'blk_home', district: 'd_old' })).toEqual(['a'])
    expect(rep({ block: 'blk_pier', district: 'd_old' })).toEqual(['b'])
    g.state.ext.t_here = 'npc_lian'
    expect(rep({ block: 'blk_home', district: 'd_old' })).toEqual(['a', 'c'])
    g.state.party.push('npc_lian')
    expect(rep({ block: 'blk_home', district: 'd_old' })).toEqual(['a'])
    const m = questMarkers(g.k, g.state, { block: 'blk_home' }).find((x) => x.role === 'report')!
    expect(m).toMatchObject({ quest: 'fx_t', status: 'active', priority: 'quest', title: '測試線：點a', where: { kind: 'block', id: 'blk_home' } })
  })

  it('線不在進行、點已經做完、題材被關的不標', () => {
    const g = rig({ quests: [line([story('a', { success: { set_flags: ['fx_a'] } }), story('b', { requires: { flags: ['fx_a'] } })], { tags: ['ntr'] })] })
    expect(questMarkers(g.k, g.state, { block: 'blk_home' }).filter((m) => m.role === 'report')).toEqual([])
    begin(g)
    open(g, 'a')
    expect(questMarkers(g.k, g.state, { block: 'blk_home' }).filter((m) => m.role === 'report').map((m) => m.node)).toEqual(['b'])
    g.state.rules.contentOff = ['ntr']
    expect(questMarkers(g.k, g.state, { block: 'blk_home' }).filter((m) => m.role === 'report')).toEqual([])
  })
})

// ===================================================================================================================
describe('日誌：進行中的點與錯過（DATA 14.11）', () => {
  it('questLog 的 open 帶 where 與還沒到的隊友；做完的點進 done（branch 是選的 label）', () => {
    const g = rig({ quests: [line([
      { id: 'c', title: '選', kind: 'choice', at: HOME, allies: ['npc_joe'], options: [{ label: '甲', success: { set_flags: ['fx_j'] } }, { label: '乙', success: { set_flags: ['fx_j2'] } }] },
    ])] })
    begin(g)
    const row = () => questLog(g.k, g.state)[0]!.quests[0]!
    expect(row().open[0]).toMatchObject({ node: 'c', where: { kind: 'block', id: 'blk_home' }, allies: [{ id: 'npc_joe', name: '喬' }] })
    joe(g)
    expect(row().open[0]!.allies).toBeUndefined()
    open(g, 'c')
    act(g, '甲')
    expect(row().done).toEqual([{ node: 'c', title: '選', day: g.state.time.day, branch: '甲' }])
  })
})
