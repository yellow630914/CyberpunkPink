// M6-quest-start：任務線的七種開頭與牆報的接受（dev/work/M6-quest-start.md；DATA 14.3、14.11；dev/adr/0021 第四節「開頭」、W31～W35）。
// 內容與玩法都用測試自帶的最小替身（街區、設施種類、npc、條件 npc_here／in_party 等）；
// npcs.topics 與 director.pool 的「問的人」用真的功能（導演用真的 directorFeature；npcs 用真的 npcsFeature 列對話選單），其餘用 k.hooks.run 直接問。
// 一條測試線：fx_<名> 前綴、一個 story 任務點、走到就完成；開頭的種類由各測試自己寫。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GridUse, MarkerDef, Report, ReportDraft } from '../../src'
import { ActionBlocked, clone, openMap } from '../../src'
import { actionsFeature } from '../../src/features/actions'
import { directorFeature, directorOf } from '../../src/features/director'
import { TOPIC_KIND, interactions, npcsFeature } from '../../src/features/npcs'
import {
  BOARD_USE, INTRO_ACTION, KNOCK_USE, POOL_PREFIX, SKIP_ACTION, START_ACTION, START_TAG, TALK_ACT, TOPIC_PREFIX,
  acceptIntro, acceptPost, bondPool, boardPosts, introOf, introView, knockDoor, parseKnockId, questFeature, questLog, questMarkers, questOf, questUses, reopenIntro, skippedIntros, skipIntro, startBlock, storyFlag, talkQuest, topicRows, windowOf,
} from '../../src/features/quest'
import { makeGame, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const NPCS = [{ id: 'npc_lian', name: '連' }, { id: 'npc_joe', name: '喬' }]
/** 流竄 AI（內容種類 rogue_ai；B072：start.rogue、rogue_door 寫的是它的 id，不是 npc） */
const ROGUES = [{ id: 'rg_ai', name: '小零' }]
const BLOCKS = [
  { id: 'blk_home', district: 'd_old', name: '老街', facilities: { board: { type: 'notice', name: '牆報板' }, shop: { type: 'shop', name: '雜貨店' }, back: { type: 'notice', name: '後巷的牆報板' } } },
  { id: 'blk_pier', district: 'd_old', name: '碼頭', facilities: { board: { type: 'notice', name: '碼頭的牆報板' } } },
  { id: 'blk_alley', district: 'd_old', name: '後巷' },
  { id: 'blk_far', district: 'd_new', name: '新區', facilities: { board: { type: 'notice', name: '新區的牆報板' } } },
]
const DISTRICTS = [{ id: 'd_old', name: '舊城' }, { id: 'd_new', name: '新城' }]
const FACILITY_TYPES = [{ id: 'notice', name: '牆報板', board: true }, { id: 'shop', name: '店' }]
const SUPPORT: ContentPack = {
  id: 'qs_support',
  content: { npc: NPCS, rogue_ai: ROGUES, block: BLOCKS, district: DISTRICTS, facility_type: FACILITY_TYPES } as unknown as ContentPack['content'],
}

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'qs_stubs',
  install(k) {
    for (const kind of ['block', 'district', 'facility_type', 'enemy', 'commission', 'rogue_ai']) if (!k.content.hasKind(kind)) k.content.defineKind({ kind, owner: 'qs_stubs', ...INERT })
    k.meters.define({ kind: 'rep', owner: 'qs_stubs', name: '信譽', min: 0, max: 100, start: 0, keyed: 'none' })
    k.meters.define({ kind: 'affinity', owner: 'qs_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
    k.meters.define({ kind: 'favor', owner: 'qs_stubs', name: '人情', min: -100, max: 100, start: 0, keyed: 'faction' })
    k.meters.define({ kind: 'hostility', owner: 'qs_stubs', name: '敵意', min: 0, max: 100, start: 0, keyed: 'faction' })
    k.conditions.register({ kind: 'in_party', owner: 'qs_stubs', ...INERT, test: (c, { state }) => state.party.includes(String(c.who)) })
    k.conditions.register({ kind: 'in_roster', owner: 'qs_stubs', ...INERT, test: () => false })
    k.conditions.register({ kind: 'npc_here', owner: 'qs_stubs', ...INERT, test: (c, { state }) => state.ext.t_here === c.npc })
    k.conditions.register({ kind: 'tendency_tag', owner: 'qs_stubs', ...INERT, test: () => false })
    k.conditions.register({ kind: 'track', owner: 'qs_stubs', ...INERT, test: () => true })
  },
}

// ---- 組一局 ----

const START = { day: 3, hour: 6, minute: 0 }
interface Rig { quests: Rec[]; features?: Feature[]; extra?: ContentPack[]; patch?: Rec; seed?: number }
function rig(o: Rig) {
  const g = makeGame({
    features: [STUBS, questFeature, ...(o.features ?? [])],
    content: [SUPPORT, { id: 'qs_quests', content: { quest: o.quests } } as unknown as ContentPack, ...(o.extra ?? [])],
    seed: o.seed ?? 7, patch: { time: START, ...(o.patch ?? {}) } as never,
  }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  return g
}
type G = ReturnType<typeof rig>

const HOME = { where: 'block', block: 'blk_home' }
/** 開頭的 requires 不成立時的原因（核心的條件說明：旗標還沒立起來）。 */
const NOT_YET = '還沒有發生過需要的那件事'
/** 一條測試線：一個 story 任務點、走到就完成。 */
const mk = (id: string, start: Rec, o: Rec = {}): Rec => ({
  id, title: `線 ${id}`, summary: `${id} 的摘要。`, line: 'fixer', start,
  nodes: [{ id: 'n1', title: '第一點', kind: 'story', at: HOME, success: { complete: true } }], ...o,
})

const draftOf = (g: G, action: string, changes: Change[], o: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'system', action, location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' }, ...o,
})
const commit = (g: G, action: string, changes: Change[], o: Partial<ReportDraft> = {}): Report[] => g.commit(draftOf(g, action, changes, o))
const pass = (g: G, minutes: number): Report[] => commit(g, 'event.pass', [{ op: 'time', minutes }])
const flag = (g: G, name: string): Report[] => commit(g, 'event.flag', [{ op: 'flag', key: storyFlag(name), value: true }])
/** 走進一個地方：報告在動身之前的位置（location 照動身前的）、變更把位置換掉。 */
const walkTo = (g: G, to: Rec, from: Rec = { district: 'd_old', block: 'blk_pier' }): Report[] => {
  g.state.location = from as never
  return commit(g, 'world.arrive', [{ op: 'location', to: to as never }], { kind: 'action' })
}
const status = (g: G, id: string): string | null => questOf(g.state, id)?.status ?? null
const store = (g: G) => g.state.ext.quest as { active: Record<string, { via: string }>; skipped: Record<string, number>; log: Array<{ quest: string; kind: string }>; intro?: { quest: string; queue: string[] } } | undefined
const startLog = (g: G, id: string): number => (store(g)?.log ?? []).filter((x) => x.quest === id && x.kind === 'start').length
const quests = (rs: Report[], action: string): Report[] => rs.filter((r) => r.action === action)
const actives = (g: G): string[] => g.k.activity.active(g.state).map((a) => a.kind)

// ===================================================================================================================
describe('auto：建角完成那一刻與每天 08:00（DATA 14.3）', () => {
  const A = mk('fx_auto', { kind: 'auto', notice: '有人在找你。' })

  it('建角完成那一份報告之後開頭（via: auto）：報告 quest.start 帶那一拍與 start.notice 的一句通知', () => {
    const g = rig({ quests: [A] })
    expect(status(g, 'fx_auto')).toBeNull()
    const rs = commit(g, 'creation.commit', [])
    expect(status(g, 'fx_auto')).toBe('active')
    expect(store(g)!.active.fx_auto!.via).toBe('auto')
    const r = quests(rs, START_ACTION)
    expect(r).toHaveLength(1)
    expect(r[0]!.timeline[0]).toMatchObject({ tag: START_TAG, data: { quest: 'fx_auto', via: 'auto' } })
    expect(r[0]!.outcome.summary).toContain('有人在找你。')
    expect(r[0]!.narration?.results).toEqual(['有人在找你'])
  })

  it('條件在建角那一刻還不成立：不開；沒有 start.notice 的不帶通知', () => {
    const g = rig({ quests: [mk('fx_wait', { kind: 'auto', requires: { flags: ['fx_ready'] } })] })
    commit(g, 'creation.commit', [])
    expect(status(g, 'fx_wait')).toBeNull()
    const h = rig({ quests: [mk('fx_plain', { kind: 'auto' })] })
    const rs = commit(h, 'creation.commit', [])
    expect(quests(rs, START_ACTION)[0]!.narration).toBeUndefined()
  })

  it('每天 08:00 檢查：條件剛成立的線在隔天 08:00 開頭；立旗標那一刻不開（沒有觸發）', () => {
    const g = rig({ quests: [mk('fx_day', { kind: 'auto', requires: { flags: ['fx_ready'] } })] })
    flag(g, 'fx_ready')
    expect(status(g, 'fx_day')).toBeNull()
    pass(g, 60)
    expect(status(g, 'fx_day')).toBeNull() // 07:00
    const rs = pass(g, 120) // 09:00：跨過 08:00
    expect(status(g, 'fx_day')).toBe('active')
    expect(quests(rs, START_ACTION)).toHaveLength(1)
  })

  it('一次跨好幾天只檢查一次；同一條線只開頭一次', () => {
    const g = rig({ quests: [mk('fx_a', { kind: 'auto' }), mk('fx_b', { kind: 'auto' })] })
    const rs = pass(g, 72 * 60)
    expect(quests(rs, START_ACTION)).toHaveLength(1)
    expect(quests(rs, START_ACTION)[0]!.timeline.map((b) => (b.data as { quest: string }).quest)).toEqual(['fx_a', 'fx_b'])
    expect([startLog(g, 'fx_a'), startLog(g, 'fx_b')]).toEqual([1, 1])
    // 之後每天 08:00 都不會再開
    expect(quests(pass(g, 24 * 60), START_ACTION)).toHaveLength(0)
    expect(startLog(g, 'fx_a')).toBe(1)
  })

  it('開過的（進行中、完成、錯過）不再開；開頭之後不再檢查條件', () => {
    const g = rig({ quests: [mk('fx_x', { kind: 'auto', requires: { flags: ['fx_ready'] } })] })
    flag(g, 'fx_ready')
    pass(g, 180)
    expect(status(g, 'fx_x')).toBe('active')
    // 旗標沒辦法收回，但就算收回也不影響進行中的線（開頭之後不再檢查）；隔天不會重複開
    pass(g, 24 * 60)
    expect(startLog(g, 'fx_x')).toBe(1)
  })

  it('同一份報告 tick 的變更不會被開頭蓋掉：開頭那一刻進行中的線照樣把第一個點記成開著', () => {
    const g = rig({ quests: [mk('fx_old', { kind: 'event' }), mk('fx_new', { kind: 'auto' })] })
    const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_old' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    commit(g, 'event.start', r.changes)
    expect(Object.keys((g.state.ext.quest as { active: Record<string, { nodes: Rec }> }).active.fx_old!.nodes)).toEqual(['n1'])
    // 在舊的線上又累積一點進度，再跨 08:00：新的開頭與舊的進度都在
    pass(g, 3 * 60)
    const s = g.state.ext.quest as { active: Record<string, { nodes: Rec }> }
    expect(Object.keys(s.active).sort()).toEqual(['fx_new', 'fx_old'])
    expect(s.active.fx_old!.nodes).toEqual({ n1: 'open' })
    expect(s.active.fx_new!.nodes).toEqual({ n1: 'open' })
  })
})

// ===================================================================================================================
describe('npc：對話選單的「談那件事」（回答 npcs.topics）', () => {
  const N = mk('fx_npc', { kind: 'npc', npc: 'npc_lian', requires: { flags: ['fx_ok'] } })

  it('掛點回答 { id, label, act }；條件不成立灰掉帶原因；成立之後能談', () => {
    const g = rig({ quests: [N] })
    const ask = (id = 'npc_lian') => g.k.hooks.run('npcs.topics', { state: g.state, npc: id }).flatMap((r) => r.result as unknown as Rec[])
    expect(ask()).toEqual([{ id: `${TOPIC_PREFIX}fx_npc`, label: '談那件事', act: TALK_ACT, block: NOT_YET }])
    expect(ask('npc_joe')).toEqual([])
    flag(g, 'fx_ok')
    expect(ask()).toEqual([{ id: `${TOPIC_PREFIX}fx_npc`, label: '談那件事', act: TALK_ACT }])
  })

  it('選了開頭（via: npc）：第一個點不在這個人身上時只開頭，不開視窗', () => {
    const g = rig({ quests: [N] })
    flag(g, 'fx_ok')
    g.state.ext.t_here = 'npc_lian'
    const rs = g.commit(talkQuest(g.k, g.state, 'fx_npc'))
    expect(status(g, 'fx_npc')).toBe('active')
    expect(store(g)!.active.fx_npc!.via).toBe('npc')
    expect(quests(rs, START_ACTION)).toHaveLength(1)
    expect(windowOf(g.state)).toBeNull()
    // 開過就不再列
    expect(g.k.hooks.run('npcs.topics', { state: g.state, npc: 'npc_lian' })).toEqual([])
  })

  it('第一個任務點的 at 是這個人時，直接開那一點的視窗', () => {
    const quest = mk('fx_npc', { kind: 'npc', npc: 'npc_lian' }, {
      nodes: [
        { id: 'n1', title: '回話', kind: 'choice', at: { where: 'npc', npc: 'npc_lian' }, options: [{ label: '好', success: { set_flags: ['fx_yes'] } }, { label: '不好', success: { set_flags: ['fx_no'] } }] },
        { id: 'n2', title: '收尾', kind: 'story', at: HOME, requires: { flags: ['fx_yes'] }, success: { complete: true } },
      ],
      exclusive: [['fx_yes', 'fx_no']],
    })
    const g = rig({ quests: [quest] })
    g.state.ext.t_here = 'npc_lian'
    const rs = g.commit(talkQuest(g.k, g.state, 'fx_npc'))
    expect(status(g, 'fx_npc')).toBe('active')
    expect(windowOf(g.state)).toMatchObject({ quest: 'fx_npc', node: 'n1', step: 'open' })
    expect(rs.map((r) => r.action)).toContain('quest.open')
    expect(actives(g)).toContain('quest')
  })

  it('不成立丟 ActionBlocked（句子完整）：條件、不在場、不是談話開頭、已經開過、不存在', () => {
    const g = rig({ quests: [N, mk('fx_blk', { kind: 'block', block: 'blk_home' })] })
    expect(() => talkQuest(g.k, g.state, 'fx_npc')).toThrow('那個人現在不在這裡。')
    g.state.ext.t_here = 'npc_lian'
    expect(() => talkQuest(g.k, g.state, 'fx_npc')).toThrow(NOT_YET)
    expect(() => talkQuest(g.k, g.state, 'fx_blk')).toThrow('這件事不是找人談就能開始的。')
    expect(() => talkQuest(g.k, g.state, 'fx_none')).toThrow('找不到這條任務線。')
    flag(g, 'fx_ok')
    g.commit(talkQuest(g.k, g.state, 'fx_npc'))
    expect(() => talkQuest(g.k, g.state, 'fx_npc')).toThrow(ActionBlocked)
  })

  it('where 對不上的不列、不能談', () => {
    const g = rig({ quests: [mk('fx_w', { kind: 'npc', npc: 'npc_lian', where: { where: 'block', block: 'blk_pier' } })] })
    g.state.ext.t_here = 'npc_lian'
    expect(topicRows(g.k, g.state, 'npc_lian')).toEqual([])
    expect(() => talkQuest(g.k, g.state, 'fx_w')).toThrow('這裡不是談這件事的地方。')
    g.state.location = { district: 'd_old', block: 'blk_pier' } as never
    expect(topicRows(g.k, g.state, 'npc_lian')).toHaveLength(1)
    expect(() => talkQuest(g.k, g.state, 'fx_w')).not.toThrow()
  })
})

// ===================================================================================================================
describe('block：走進街區彈出開頭那一幕（W31）', () => {
  const B = mk('fx_blk', { kind: 'block', block: 'blk_pier', text: '碼頭上有人在喊你。' })

  it('走進那個街區：彈出開頭那一幕（start.text），活動 quest 進行中，等回答', () => {
    const g = rig({ quests: [B] })
    const rs = walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(quests(rs, INTRO_ACTION)).toHaveLength(1)
    expect(introOf(g.k, g.state)).toMatchObject({ quest: 'fx_blk' })
    expect(actives(g)).toContain('quest')
    const v = introView(g.k, g.state)!
    expect(v).toMatchObject({ quest: 'fx_blk', title: '線 fx_blk', text: '碼頭上有人在喊你。', remaining: 0 })
    expect(v.options).toEqual([{ id: 'accept', label: '接下來', locked: null }, { id: 'skip', label: '現在不管', locked: null }])
    // 先答完才能做別的
    expect(() => walkTo(g, { district: 'd_old', block: 'blk_home' }, { district: 'd_old', block: 'blk_pier' })).toThrow(ActionBlocked)
  })

  it('沒寫 start.text 用線的 summary；答「接下來」開頭（via: block）、intro 拿掉', () => {
    const g = rig({ quests: [mk('fx_blk', { kind: 'block', block: 'blk_pier' })] })
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(introView(g.k, g.state)!.text).toBe('fx_blk 的摘要。')
    const rs = g.commit(acceptIntro(g.k, g.state))
    expect(status(g, 'fx_blk')).toBe('active')
    expect(store(g)!.active.fx_blk!.via).toBe('block')
    expect(store(g)!.intro).toBeUndefined()
    expect(quests(rs, START_ACTION)).toHaveLength(1)
    expect(actives(g)).not.toContain('quest')
    expect(introView(g.k, g.state)).toBeNull()
  })

  it('答「現在不管」：記 skipped[線] ＝ 走進來那一刻；當天不再問，隔天走進來才再問（v0.1.7 F16）', () => {
    const g = rig({ quests: [B] })
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    const at = (g.state.ext.quest as { intro: { at: number } }).intro.at
    const rs = g.commit(skipIntro(g.k, g.state))
    expect(rs[0]!.action).toBe(SKIP_ACTION)
    expect(status(g, 'fx_blk')).toBeNull()
    expect(store(g)!.skipped.fx_blk).toBe(at)
    expect(introOf(g.k, g.state)).toBeNull()
    // 同一次停留：做別的事（時間、設施、換設施）都不再問
    pass(g, 30)
    commit(g, 'event.flag', [{ op: 'location', to: { district: 'd_old', block: 'blk_pier', facility: 'board' } as never }])
    expect(store(g)!.intro).toBeUndefined()
    // 同一天出去再進來：不問
    walkTo(g, { district: 'd_old', block: 'blk_home' }, { district: 'd_old', block: 'blk_pier' })
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(store(g)!.intro).toBeUndefined()
    // 隔天走進來：再問
    walkTo(g, { district: 'd_old', block: 'blk_home' }, { district: 'd_old', block: 'blk_pier' })
    pass(g, 24 * 60)
    expect(store(g)!.intro).toBeUndefined()
    const back = walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(quests(back, INTRO_ACTION)).toHaveLength(1)
    expect(introOf(g.k, g.state)).toMatchObject({ quest: 'fx_blk' })
    expect(store(g)!.skipped.fx_blk).toBeUndefined()
  })

  it('條件不成立不彈；設施（facility）要走進那個設施才彈；已經開頭的不彈', () => {
    const g = rig({ quests: [mk('fx_need', { kind: 'block', block: 'blk_pier', requires: { flags: ['fx_ok'] } }), mk('fx_fac', { kind: 'block', block: 'blk_pier', facility: 'board' })] })
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(store(g)?.intro).toBeUndefined()
    // 走進設施：彈出設施那一條
    const rs = commit(g, 'grid.move', [{ op: 'location', to: { district: 'd_old', block: 'blk_pier', facility: 'board' } as never }], { kind: 'action' })
    expect(quests(rs, INTRO_ACTION)).toHaveLength(1)
    expect(introOf(g.k, g.state)!.quest).toBe('fx_fac')
    g.commit(acceptIntro(g.k, g.state))
    walkTo(g, { district: 'd_old', block: 'blk_home' }, { district: 'd_old', block: 'blk_pier', facility: 'board' })
    flag(g, 'fx_ok')
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(introOf(g.k, g.state)!.quest).toBe('fx_need')
    g.commit(acceptIntro(g.k, g.state))
    walkTo(g, { district: 'd_old', block: 'blk_home' }, { district: 'd_old', block: 'blk_pier' })
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(store(g)!.intro).toBeUndefined()
  })

  it('同一次走進來有好幾條：一條一條問（排隊）；答完才問下一條', () => {
    const g = rig({ quests: [mk('fx_one', { kind: 'block', block: 'blk_pier' }), mk('fx_two', { kind: 'block', block: 'blk_pier' })] })
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(introView(g.k, g.state)).toMatchObject({ quest: 'fx_one', remaining: 1 })
    g.commit(skipIntro(g.k, g.state))
    expect(introView(g.k, g.state)).toMatchObject({ quest: 'fx_two', remaining: 0 })
    g.commit(acceptIntro(g.k, g.state))
    expect([status(g, 'fx_one'), status(g, 'fx_two')]).toEqual([null, 'active'])
    expect(introView(g.k, g.state)).toBeNull()
  })

  it('開頭的條件在回答之前變了：「接下來」灰掉帶原因、丟 ActionBlocked，還是可以選「現在不管」', () => {
    const g = rig({ quests: [mk('fx_cond', { kind: 'block', block: 'blk_pier', requires: { flags: ['fx_ok'] } })] })
    flag(g, 'fx_ok')
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(introView(g.k, g.state)!.options[0]!.locked).toBeNull()
    g.state.flags[storyFlag('fx_ok')] = false as never
    expect(introView(g.k, g.state)!.options[0]!.locked).toBe(NOT_YET)
    expect(() => acceptIntro(g.k, g.state)).toThrow(NOT_YET)
    expect(() => g.commit(skipIntro(g.k, g.state))).not.toThrow()
  })

  it('沒有在等的時候答：丟 ActionBlocked；報告沒有位置變更（只是花時間）不彈', () => {
    const g = rig({ quests: [mk('fx_blk', { kind: 'block', block: 'blk_home' })] })
    expect(() => acceptIntro(g.k, g.state)).toThrow('現在沒有等著你回答的任務。')
    expect(() => skipIntro(g.k, g.state)).toThrow('現在沒有等著你回答的任務。')
    // 人本來就站在那個街區：只過時間不彈
    pass(g, 30)
    expect(store(g)?.intro).toBeUndefined()
  })

  it('已經開著別的活動（任務點的視窗）時不彈', () => {
    const g = rig({ quests: [B, mk('fx_win', { kind: 'event' }, { nodes: [{ id: 'w1', title: '視窗', kind: 'choice', at: HOME, options: [{ label: '甲', success: {} }, { label: '乙', success: {} }] }, { id: 'w2', title: '尾', kind: 'story', at: HOME, success: { complete: true } }] })] })
    const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_win' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    commit(g, 'event.start', r.changes)
    g.launch('quest', { quest: 'fx_win', node: 'w1' })
    expect(windowOf(g.state)).not.toBeNull()
    g.state.location = { district: 'd_old', block: 'blk_home' } as never
    commit(g, 'event.move', [{ op: 'location', to: { district: 'd_old', block: 'blk_pier' } as never }])
    expect(store(g)!.intro).toBeUndefined()
  })
})

// ===================================================================================================================
describe('0i8：「現在不管」放著的開頭找得回來', () => {
  const B = mk('fx_blk', { kind: 'block', block: 'blk_pier', text: '碼頭上有人在喊你。' })

  it('放著之後列得出來；「現在開」彈出和當初一樣的開頭，答「接下來」才開頭', () => {
    const g = rig({ quests: [B] })
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(skippedIntros(g.k, g.state)).toEqual([])
    g.commit(skipIntro(g.k, g.state))
    const list = skippedIntros(g.k, g.state)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ quest: 'fx_blk', title: '線 fx_blk', block: null })
    // 離開碼頭之後也還在、拿得出來
    walkTo(g, { district: 'd_old', block: 'blk_home' }, { district: 'd_old', block: 'blk_pier' })
    const rs = g.commit(reopenIntro(g.k, g.state, 'fx_blk'))
    expect(rs[0]!.action).toBe(INTRO_ACTION)
    expect(introView(g.k, g.state)).toMatchObject({ quest: 'fx_blk', text: '碼頭上有人在喊你。' })
    expect(skippedIntros(g.k, g.state)).toEqual([])
    g.commit(acceptIntro(g.k, g.state))
    expect(status(g, 'fx_blk')).toBe('active')
  })

  it('再答「現在不管」又放回去；已經開了的不列', () => {
    const g = rig({ quests: [B] })
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    g.commit(skipIntro(g.k, g.state))
    g.commit(reopenIntro(g.k, g.state, 'fx_blk'))
    g.commit(skipIntro(g.k, g.state))
    expect(skippedIntros(g.k, g.state).map((x) => x.quest)).toEqual(['fx_blk'])
    g.commit(reopenIntro(g.k, g.state, 'fx_blk'))
    g.commit(acceptIntro(g.k, g.state))
    expect(skippedIntros(g.k, g.state)).toEqual([])
  })

  it('不能的丟 ActionBlocked：沒放著、有一件等著回答、現在開不了', () => {
    const g = rig({ quests: [mk('fx_cond', { kind: 'block', block: 'blk_pier', requires: { flags: ['fx_ok'] } }), B] })
    expect(() => reopenIntro(g.k, g.state, 'fx_blk')).toThrow('這件事沒有先放著。')
    flag(g, 'fx_ok')
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    g.commit(skipIntro(g.k, g.state))
    g.commit(skipIntro(g.k, g.state))
    expect(skippedIntros(g.k, g.state)).toHaveLength(2)
    // 條件又不成立了：列得出來，帶原因；拿不出來
    g.state.flags[storyFlag('fx_ok')] = false as never
    expect(skippedIntros(g.k, g.state).find((x) => x.quest === 'fx_cond')!.block).toBe(NOT_YET)
    expect(() => reopenIntro(g.k, g.state, 'fx_cond')).toThrow(NOT_YET)
    // 有一件等著回答時，先答它
    g.commit(reopenIntro(g.k, g.state, 'fx_blk'))
    expect(() => reopenIntro(g.k, g.state, 'fx_cond')).toThrow('現在有一件事等著你回答，先答它。')
  })
})

// ===================================================================================================================
describe('board：牆報（W32）', () => {
  const D = mk('fx_dist', { kind: 'board', text: '舊城的告示。', district: 'd_old' })
  const BK = mk('fx_blkpost', { kind: 'board', text: '老街的告示。', block: 'blk_home' })
  const onBoard = (g: G, block: string, facility: string, district = 'd_old'): void => { g.state.location = { district, block, facility } as never }
  const marker = (id: string): MarkerDef => ({ id, at: [0, 0], mark: 'F', name: '牆報板' })
  const uses = (g: G, id: string): GridUse[] => g.k.grid.listUses({ k: g.k, state: g.state, map: { kind: 'block' }, at: { x: 0, y: 0 }, step: 0, last: true } as never, marker(id))

  it('兩種張貼範圍：district 的每一塊板都貼、block 的只貼那一塊', () => {
    const g = rig({ quests: [D, BK] })
    const posts = (block: string, district = 'd_old') => boardPosts(g.k, g.state, { block, district }).map((p) => p.quest).sort()
    expect(posts('blk_home')).toEqual(['fx_blkpost', 'fx_dist'])
    expect(posts('blk_pier')).toEqual(['fx_dist'])
    expect(posts('blk_far', 'd_new')).toEqual([])
  })

  it('站在 board: true 的設施上列「看牆報」；不是牆報板的設施、沒站在設施上不列；沒有貼文時灰掉', () => {
    const g = rig({ quests: [D] })
    onBoard(g, 'blk_home', 'board')
    expect(uses(g, 'board').filter((u) => u.id === BOARD_USE)).toEqual([{ id: BOARD_USE, name: '看牆報', block: null }])
    onBoard(g, 'blk_home', 'shop')
    expect(uses(g, 'shop').filter((u) => u.id === BOARD_USE)).toEqual([])
    g.state.location = { district: 'd_old', block: 'blk_home' } as never
    expect(uses(g, 'board').filter((u) => u.id === BOARD_USE)).toEqual([])
    onBoard(g, 'blk_far', 'board', 'd_new')
    expect(uses(g, 'board').filter((u) => u.id === BOARD_USE)).toEqual([{ id: BOARD_USE, name: '看牆報', block: '牆報板上現在沒有新的貼文。' }])
  })

  it('接了：開頭（via: board）、貼文撤下、日誌一筆', () => {
    const g = rig({ quests: [D, BK] })
    onBoard(g, 'blk_home', 'board')
    const rs = g.commit(acceptPost(g.k, g.state, 'fx_dist'))
    expect(status(g, 'fx_dist')).toBe('active')
    expect(store(g)!.active.fx_dist!.via).toBe('board')
    expect(boardPosts(g.k, g.state, { block: 'blk_home', district: 'd_old' }).map((p) => p.quest)).toEqual(['fx_blkpost'])
    expect(startLog(g, 'fx_dist')).toBe(1)
    expect(questLog(g.k, g.state)[0]!.quests.map((x) => x.id)).toEqual(['fx_dist'])
    expect(quests(rs, START_ACTION)).toHaveLength(1)
    // 接過的不能再接
    expect(() => acceptPost(g.k, g.state, 'fx_dist')).toThrow('「線 fx_dist」已經在進行中了。')
  })

  it('條件不成立不貼、接不了；不在牆報板前接不了；貼在別塊板的接不了', () => {
    const g = rig({ quests: [mk('fx_cond', { kind: 'board', text: '要條件。', district: 'd_old', requires: { flags: ['fx_ok'] } }), BK] })
    onBoard(g, 'blk_home', 'board')
    expect(boardPosts(g.k, g.state, { block: 'blk_home', district: 'd_old' }).map((p) => p.quest)).toEqual(['fx_blkpost'])
    expect(() => acceptPost(g.k, g.state, 'fx_cond')).toThrow(NOT_YET)
    flag(g, 'fx_ok')
    expect(boardPosts(g.k, g.state, { block: 'blk_home', district: 'd_old' }).map((p) => p.quest).sort()).toEqual(['fx_blkpost', 'fx_cond'])
    onBoard(g, 'blk_pier', 'board')
    expect(() => acceptPost(g.k, g.state, 'fx_blkpost')).toThrow('這塊板上沒有這則貼文。')
    g.state.location = { district: 'd_old', block: 'blk_home' } as never
    expect(() => acceptPost(g.k, g.state, 'fx_cond')).toThrow('你不在牆報板前。')
    onBoard(g, 'blk_home', 'board')
    expect(() => acceptPost(g.k, g.state, 'fx_nope')).toThrow('找不到這條任務線。')
  })
})

// ===================================================================================================================
describe('rogue：敲門與 start_quest（W33）', () => {
  const R = mk('fx_rogue', { kind: 'rogue', rogue: 'rg_ai', requires: { flags: ['fx_ok'] } })
  const door = (id: string, rogue?: string): MarkerDef => ({ id, at: [1, 1], mark: '$', name: '門', ...(rogue ? { rogue_door: rogue } : {}) } as MarkerDef)
  const uses = (g: G, m: MarkerDef): GridUse[] => g.k.grid.listUses({ k: g.k, state: g.state, map: { kind: 'subnet' }, at: { x: 1, y: 1 }, step: 0, last: true } as never, m)
  const knocks = (g: G, m: MarkerDef): GridUse[] => uses(g, m).filter((u) => u.id.startsWith(KNOCK_USE))

  it('門的格子（標記 rogue_door 對得上、條件成立、沒開頭）列「敲門」；條件還沒成立列灰掉的一項帶原因（0in）；其他的格子、別的流竄 AI 的門不列', () => {
    const g = rig({ quests: [R] })
    expect(knocks(g, door('g1', 'rg_ai'))).toEqual([{ id: `${KNOCK_USE}:fx_rogue`, name: '敲門', block: '小零還不打算對你開口：還沒有發生過需要的那件事。' }])
    flag(g, 'fx_ok')
    expect(knocks(g, door('g1', 'rg_ai'))).toEqual([{ id: `${KNOCK_USE}:fx_rogue`, name: '敲門', block: null }])
    expect(knocks(g, door('g2', 'npc_other'))).toEqual([])
    expect(knocks(g, door('g3'))).toEqual([])
    expect(parseKnockId(`${KNOCK_USE}:fx_rogue`)).toBe('fx_rogue')
    expect(parseKnockId('quest.open:a:b')).toBeNull()
  })

  it('敲門開頭（via: rogue）：要真的站在那一格', () => {
    const g = rig({ quests: [R] })
    flag(g, 'fx_ok')
    // 不在格子地圖上、站在別的標記上：敲不了
    expect(() => knockDoor(g.k, g.state, 'fx_rogue')).toThrow('你不在那扇門前。')
    const sheet = {
      id: 's1', name: '小廳', size: [5, 3], layout: ['#####', 'E.$.#', '#####'],
      cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }, { id: '$1', at: [2, 1], mark: '$', name: '居民的門', rogue_door: 'rg_ai' }],
    }
    const opened = openMap(g.k, g.state, { id: 'map_door', kind: 'site', size: [5, 3], sheets: [sheet] } as never, {})
    commit(g, 'map.open', opened.changes)
    const at = g.state.maps.at!
    expect(() => knockDoor(g.k, g.state, 'fx_rogue')).toThrow('你不在那扇門前。') // 站在入口
    g.state.maps.at = { ...at, x: 2, y: 1 }
    const rs = g.commit(knockDoor(g.k, g.state, 'fx_rogue'))
    expect(status(g, 'fx_rogue')).toBe('active')
    expect(store(g)!.active.fx_rogue!.via).toBe('rogue')
    expect(quests(rs, START_ACTION)).toHaveLength(1)
    expect(() => knockDoor(g.k, g.state, 'fx_rogue')).toThrow(ActionBlocked)
  })

  it('LURE 的事件給的 start_quest 也開得了；只差開頭的條件時不改狀態，結果留一句「<名字>還不打算對你開口：…」（0cr；SPEC-0cl 決定 11）', () => {
    const g = rig({ quests: [R] })
    const go = () => g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_rogue' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    expect(go().changes).toEqual([])
    expect(go().clamps).toEqual([])
    expect(go().lines).toEqual([`小零還不打算對你開口：${NOT_YET}。`])
    flag(g, 'fx_ok')
    commit(g, 'event.start', go().changes)
    expect(status(g, 'fx_rogue')).toBe('active')
    expect(store(g)!.active.fx_rogue!.via).toBe('rogue')
  })
})

// ===================================================================================================================
describe('bond：導演的 bond 觸發點（回答 director.pool；W34）', () => {
  const BQ = mk('bq_nana', { kind: 'bond', where: { block: 'blk_home' }, when: { time: ['night'] } as Rec, requires: { flags: ['fx_ok'] }, notice: '奈奈在找你。' }, { line: 'bond', tags: [] })
  const SCOPES = [{ id: 'street', triggers: { bond: 1 }, cooldown_hours: 0, repeat_days: 5, lost: 'drop' }]
  const dir = (qs: Rec[], o: { seed?: number; patch?: Rec } = {}) =>
    rig({ quests: qs, features: [directorFeature], extra: [{ id: 'qs_dir', content: { event_scope: SCOPES, event: [] } } as unknown as ContentPack], ...o })
  const bond = (g: G, where?: Rec): Report[] => commit(g, 'test.step', [{ op: 'time', minutes: 5 }], where ? { triggers: [{ point: 'bond', where }] as never } : { triggers: [{ point: 'bond' }] as never })

  it('只在 bond 觸發點回答：每條 bond 線一筆，id、權重 4、triggers、requires（轉好的）、where、when、通知句子', () => {
    const g = rig({ quests: [BQ] })
    expect(bondPool(g.k, g.state, 'street', 'enter_block')).toBeUndefined()
    const rows = bondPool(g.k, g.state, 'street', 'bond')!
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: `${POOL_PREFIX}bq_nana`, scope: 'street', triggers: ['bond'], weight: 4, where: { block: 'blk_home' }, when: { time: ['night'] },
      text: '奈奈在找你。', notice: [{ kind: 'start_quest', quest: 'bq_nana' }],
    })
    expect(Array.isArray(rows[0]!.requires)).toBe(true)
    // 沒寫權重是 4、寫了照寫；不寫冷卻
    const h = rig({ quests: [mk('bq_x', { kind: 'bond', weight: 9 }, { line: 'bond' }), mk('bq_y', { kind: 'bond' }, { line: 'bond' })] })
    const both = bondPool(h.k, h.state, 'street', 'bond')!
    expect(both.map((r) => r.weight)).toEqual([9, 4])
    expect(both.every((r) => r.repeat_days === undefined)).toBe(true)
  })

  it('導演的 bond 觸發點擲到：合成候選進候選池、走完開頭（效果 start_quest）；一個存檔只走一次', () => {
    const g = dir([mk('bq_nana', { kind: 'bond' }, { line: 'bond' })])
    const rs = bond(g)
    expect(rs.filter((r) => r.action === 'event.notice')).toHaveLength(1)
    expect(status(g, 'bq_nana')).toBe('active')
    expect(startLog(g, 'bq_nana')).toBe(1)
    expect(directorOf(g.state).seen[`${POOL_PREFIX}bq_nana`]).toBe(3)
    // 不受同一個人 5 天的間隔、但開過就不再給：再擲幾次都不會再開
    for (let i = 0; i < 4; i++) expect(bond(g).filter((r) => r.action === 'event.notice')).toHaveLength(0)
    expect(startLog(g, 'bq_nana')).toBe(1)
    expect(bondPool(g.k, g.state, 'street', 'bond')).toBeUndefined()
  })

  it('requires、where 照導演的流程過：條件不成立、地方不對不開；成立才開', () => {
    const g = dir([BQ])
    expect(bond(g).filter((r) => r.action === 'event.notice')).toHaveLength(0)
    flag(g, 'fx_ok')
    expect(bond(g, { block: 'blk_pier' }).filter((r) => r.action === 'event.notice')).toHaveLength(0)
    expect(status(g, 'bq_nana')).toBeNull()
  })

  it('沒裝 director：bond 線不會自己開頭（沒有人問）；其餘開頭照常', () => {
    const g = rig({ quests: [mk('bq_nana', { kind: 'bond' }, { line: 'bond' }), mk('fx_auto', { kind: 'auto' })] })
    pass(g, 3 * 60)
    commit(g, 'test.step', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'bond' }] as never })
    expect(status(g, 'bq_nana')).toBeNull()
    expect(status(g, 'fx_auto')).toBe('active')
  })
})

// ===================================================================================================================
describe('標籤被關掉：七種開頭都不出現，重新打開之後出現（W35）', () => {
  const T = (id: string, start: Rec, o: Rec = {}): Rec => mk(id, start, { tags: ['ntr'], ...o })
  const QS = [
    T('fx_ta', { kind: 'auto' }),
    T('fx_tn', { kind: 'npc', npc: 'npc_lian' }),
    T('fx_tb', { kind: 'block', block: 'blk_pier' }),
    T('fx_tp', { kind: 'board', text: '貼文。', district: 'd_old' }),
    T('fx_tr', { kind: 'rogue', rogue: 'rg_ai' }),
    T('bq_tq', { kind: 'bond' }, { line: 'bond' }),
  ]
  const probe = (g: G): { topics: number; intro: boolean; posts: number; knocks: number; pool: number; markers: number } => {
    const place = { district: 'd_old', block: 'blk_pier', facility: 'board', rogue_doors: ['rg_ai'] }
    g.state.ext.t_here = 'npc_lian'
    return {
      topics: topicRows(g.k, g.state, 'npc_lian').length,
      intro: introOf(g.k, g.state) !== null,
      posts: boardPosts(g.k, g.state, place).length,
      knocks: g.k.grid.listUses({ k: g.k, state: g.state, map: { kind: 'subnet' }, at: { x: 0, y: 0 }, step: 0, last: true } as never, { id: 'g1', at: [0, 0], mark: '$', name: '門', rogue_door: 'rg_ai' } as MarkerDef).filter((u) => u.id.startsWith(KNOCK_USE)).length,
      pool: bondPool(g.k, g.state, 'street', 'bond')?.length ?? 0,
      markers: questMarkers(g.k, g.state, place).length,
    }
  }

  it('關掉：auto 不開、npc 不列、block 不彈、board 不貼、rogue 不敲、bond 不進候選、地圖不標', () => {
    const g = rig({ quests: QS, patch: { rules: { contentOff: ['ntr'] } } })
    const rs = commit(g, 'creation.commit', [])
    expect(quests(rs, START_ACTION)).toHaveLength(0)
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect(probe(g)).toEqual({ topics: 0, intro: false, posts: 0, knocks: 0, pool: 0, markers: 0 })
    expect(() => talkQuest(g.k, g.state, 'fx_tn')).toThrow('這條任務線的題材被你的內容篩選關掉了，沒有開始。')
    expect(Object.keys(store(g)?.active ?? {})).toEqual([])
  })

  it('打開之後：各自出現', () => {
    const g = rig({ quests: QS })
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    // markers 4→3（M6-people P9）：沒寫 where 的 npc 開頭標在人身上，只在問街區時給；這裡問的是設施（facility: board），npc 那一個不重複給
    expect(probe(g)).toEqual({ topics: 1, intro: true, posts: 1, knocks: 1, pool: 1, markers: 3 })
    // 重新打開：同一組檢查在關掉的局裡是 0，打開的局裡不是 0（上面兩條互為對照）；auto 在建角那一刻開
    const h = rig({ quests: QS })
    expect(quests(commit(h, 'creation.commit', []), START_ACTION)).toHaveLength(1)
    expect(status(h, 'fx_ta')).toBe('active')
  })

  it('玩到一半打開：先前被關掉沒有開頭的線，打開之後下一個 08:00 開頭', () => {
    const g = rig({ quests: [T('fx_ta', { kind: 'auto' })], patch: { rules: { contentOff: ['ntr'] } } })
    pass(g, 3 * 60)
    expect(status(g, 'fx_ta')).toBeNull()
    commit(g, 'rules.patch', [{ op: 'rules', patch: { contentOff: [] } } as never])
    pass(g, 24 * 60)
    expect(status(g, 'fx_ta')).toBe('active')
  })
})

// ===================================================================================================================
describe('地圖標記的開啟點（W32、W33；DATA 14.11）', () => {
  it('npc、block、board、rogue 四種標得出來；event、auto、bond 不標；開頭之後不標', () => {
    const g = rig({
      quests: [
        mk('fx_n', { kind: 'npc', npc: 'npc_lian', where: { where: 'block', block: 'blk_home' } }),
        mk('fx_b', { kind: 'block', block: 'blk_home', facility: 'shop' }),
        mk('fx_p', { kind: 'board', text: '貼文。', block: 'blk_home' }),
        mk('fx_r', { kind: 'rogue', rogue: 'rg_ai' }),
        mk('fx_e', { kind: 'event' }), mk('fx_a', { kind: 'auto', requires: { flags: ['fx_never'] } }), mk('bq_o', { kind: 'bond' }, { line: 'bond' }),
      ],
    })
    const markers = (place: Rec) => questMarkers(g.k, g.state, place as never).map((m) => [m.quest, m.where.kind]).sort()
    expect(markers({ district: 'd_old', block: 'blk_home', facility: 'shop' })).toEqual([['fx_b', 'block'], ['fx_n', 'block'], ['fx_p', 'board']])
    // 只問街區（沒給 facility）：設施上的開啟點 fx_b 也回（M7-gaps-feature 第 3 項）
    expect(markers({ district: 'd_old', block: 'blk_home', rogue_doors: ['rg_ai'] })).toEqual([['fx_b', 'block'], ['fx_n', 'block'], ['fx_p', 'board'], ['fx_r', 'rogue']])
    expect(markers({ district: 'd_old', block: 'blk_pier' })).toEqual([])
    expect(questMarkers(g.k, g.state, { district: 'd_old', block: 'blk_home', facility: 'shop' }).every((m) => m.role === 'start' && m.status === 'available' && m.priority === 'quest')).toBe(true)
  })

  it('只寫了區的牆報任務，標記只給這一區真的有牆報板的街區（v016-S6）', () => {
    const g = rig({ quests: [mk('fx_p', { kind: 'board', text: '貼文。', district: 'd_old' })] })
    expect(questMarkers(g.k, g.state, { district: 'd_old', block: 'blk_pier' }).map((m) => m.where.id)).toEqual(['blk_pier'])
    expect(questMarkers(g.k, g.state, { district: 'd_old', block: 'blk_alley' })).toEqual([])
  })

  it('開頭只在幾點到幾點成立的，標記寫出時間；沒有時段的不寫（v0.1.4 C1）', () => {
    const where = { where: 'block', block: 'blk_home' }
    const g = rig({ quests: [mk('fx_h', { kind: 'npc', npc: 'npc_lian', where, requires: { hours: [0, 23] } }), mk('fx_n', { kind: 'npc', npc: 'npc_lian', where })] })
    const hint = Object.fromEntries(questMarkers(g.k, g.state, { block: 'blk_home' }).map((m) => [m.quest, m.where.hint]))
    expect(hint).toEqual({ fx_h: '只在 0 點到 23 點', fx_n: undefined })
  })

  it('跟著 npc 的 npc 線（沒寫 where）標在那個人所在的格子：要有人（npc_here）在這裡', () => {
    const g = rig({ quests: [mk('fx_n', { kind: 'npc', npc: 'npc_lian' })] })
    expect(questMarkers(g.k, g.state, { block: 'blk_home' })).toEqual([])
    g.state.ext.t_here = 'npc_lian'
    expect(questMarkers(g.k, g.state, { block: 'blk_home' }).map((m) => m.quest)).toEqual(['fx_n'])
    // M6-people P9：開啟點蓋在人身上（where.kind 是 npc）；問設施時不重複給
    expect(questMarkers(g.k, g.state, { block: 'blk_home' })[0]!.where).toMatchObject({ kind: 'npc', id: 'npc_lian' })
    expect(questMarkers(g.k, g.state, { block: 'blk_home', facility: 'shop' })).toEqual([])
  })
})

// ===================================================================================================================
describe('拿掉別的功能照樣跑；純函式；真的 npcs 的對話選單', () => {
  it('開頭的視圖是純函式：呼叫前後狀態相同', () => {
    const g = rig({ quests: [mk('fx_b', { kind: 'block', block: 'blk_pier' }), mk('fx_n', { kind: 'npc', npc: 'npc_lian' }), mk('fx_p', { kind: 'board', text: '貼文。', district: 'd_old' })] })
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    const before = stateHash(g.state)
    introView(g.k, g.state)
    topicRows(g.k, g.state, 'npc_lian')
    bondPool(g.k, g.state, 'street', 'bond')
    boardPosts(g.k, g.state, { block: 'blk_pier', district: 'd_old' })
    questUses(g.k, g.state, 'block')
    expect(stateHash(g.state)).toBe(before)
  })

  it('沒有 npcs、director：載入照常，npc、bond 兩種不出現（沒有人問），其餘三種照常', () => {
    const g = rig({
      quests: [mk('fx_n', { kind: 'npc', npc: 'npc_lian' }), mk('bq_o', { kind: 'bond' }, { line: 'bond' }), mk('fx_a', { kind: 'auto' }), mk('fx_b', { kind: 'block', block: 'blk_pier' })],
    })
    expect(g.k.hooks.owners('npcs.topics')).toEqual(['quest'])
    expect(g.k.hooks.owners('director.pool')).toEqual(['quest'])
    commit(g, 'creation.commit', [])
    walkTo(g, { district: 'd_old', block: 'blk_pier' }, { district: 'd_old', block: 'blk_home' })
    expect([status(g, 'fx_n'), status(g, 'bq_o'), status(g, 'fx_a')]).toEqual([null, null, 'active'])
    expect(introOf(g.k, g.state)).toMatchObject({ quest: 'fx_b' })
  })

  describe('真的 npcs：對話選單多「談那件事」', () => {
    const HERE = { district: 'd_hive', block: 'b_market' }
    const ANN = { id: 'npc_ann', name: '安', kind: 'runner', gender: 'female', age: 30, guard: 13, wealth: 1, home: HERE, haunts: [HERE], paths: [{ path: 'p_gun', slot: 'main', tier: 2 }] }
    const ATTRS = ['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'].map((id) => ({ id, name: id, desc: `${id}。` }))
    const content = {
      attribute: ATTRS, skill: [{ id: 'negotiate', name: 'negotiate', attr: 'charm', desc: '談判。' }],
      faction: [{ id: 'f_alpha', name: '阿爾法公司', short: '阿爾法', class: 'corp' }],
      district: [{ id: 'd_hive', name: '蜂巢', grade: 1 }],
      block: [{ id: 'b_market', district: 'd_hive', name: '市場', facilities: {} }],
      path: [{ id: 'p_gun', name: '槍手' }],
      npc: [ANN],
      action_kind: ['npc_chat', 'npc_gift'].map((id) => ({ id, name: id, attr: 'charm', skill: 'negotiate', dc: 'normal', minutes: 10, max_minutes: 30, owner: 'npcs' })),
    }
    const quest = {
      quest: [{
        id: 'fx_ann', title: '安的請求', summary: '安想請你幫個忙。', line: 'fixer', start: { kind: 'npc', npc: 'npc_ann', requires: { flags: ['fx_ok'] } },
        nodes: [{ id: 'n1', title: '去見安', kind: 'story', at: { where: 'block', block: 'b_market' }, success: { complete: true } }],
      }],
    }
    const make = (extra: Feature[] = []) => {
      const g = makeGame({
        features: [{ id: 'qs_kinds', install: (k) => ['district', 'block', 'path', 'commission', 'enemy'].forEach((kind) => { if (!k.content.hasKind(kind)) k.content.defineKind({ kind, owner: 'qs_kinds', ...INERT }) }) }, actionsFeature, npcsFeature, ...extra],
        content: [{ id: 'qs_npcs', content: extra.includes(questFeature) ? { ...content, ...quest } : content } as unknown as ContentPack],
        patch: { time: START } as never,
      }).game
      g.state.location = { ...HERE } as never
      return g
    }

    it('裝了 quest：「談那件事」列在對話選單最後，條件不成立灰掉帶原因；沒裝 quest：清單不變', () => {
      const plain = make()
      const without = interactions(plain.k, plain.state, 'npc_ann')
      const g = make([questFeature])
      let rows = interactions(g.k, g.state, 'npc_ann')
      expect(rows.slice(0, -1)).toEqual(without)
      expect(rows[rows.length - 1]).toMatchObject({ kind: TOPIC_KIND, name: '談那件事', ok: false, reason: NOT_YET, topic: { id: `${TOPIC_PREFIX}fx_ann`, act: TALK_ACT } })
      g.commit({ kind: 'event', action: 'event.flag', location: {}, party: [], timeline: [], changes: [{ op: 'flag', key: storyFlag('fx_ok'), value: true }], outcome: { result: 'ok', summary: '旗標' } })
      rows = interactions(g.k, g.state, 'npc_ann')
      expect(rows[rows.length - 1]).toMatchObject({ kind: TOPIC_KIND, name: '談那件事', ok: true, reason: null })
      expect(startBlock(g.k, g.state, 'fx_ann')).toBeNull()
    })
  })
})
