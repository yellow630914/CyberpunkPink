// 0dk：任務開的內海戰鬥只帶得進內海的人，隊上沒有人進得去時擋在開戰前；每回合一小段在僵持時不寫（測試 session 待修 N1）。
// dev/work/0dk-net-battle-no-deck.md；dev/adr/0097；CYBERSPACE 2.3 節（誰能進、委託的內海階段）；AI_TASKS 3.9 節第 4 步。不變式 2906～2907。
// 內容、條件、敵人都用測試自帶的最小替身：甲板只是一個衍生數值 deck_grade（讀 actor.ext.t_deck，和 features/deck 一樣是「有人註冊才看」）。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnitInit, Change, ContentPack, Feature, GameState, Report, TimelineBeat } from '../../src'
import { ActionBlocked, ROUND_PROSE_QUIET_MAX, battleEntrants, battleEntryBlock, clone, fromMinutes, modeOf, quietRounds, roundBeats, toMinutes } from '../../src'
import { actNode, openNode, questFeature, questUses, storyFlag, windowOf, windowView } from '../../src/features/quest'
import { TEST_COMBAT, TEST_NET_COMBAT, laceUnit, makeActor, makeGame, netAvatar, netWeapon, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 甲板的替身：deck_grade 讀 ext.t_deck ----

const DECK_STUB: Feature = {
  id: 'deck_stub',
  install(k) {
    k.stats.defineStat({ id: 'deck_grade', owner: 'deck_stub', name: '甲板等級', base: (state, actor) => Number(state.actors[actor]?.ext.t_deck ?? 0) })
  },
}

// ---- 任務的最小世界 ----

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'dk_stubs',
  install(k) {
    for (const kind of ['block', 'district', 'enemy', 'commission']) k.content.defineKind({ kind, owner: 'dk_stubs', ...INERT })
    k.meters.define({ kind: 'rep', owner: 'dk_stubs', name: '信譽', min: 0, max: 100, start: 0, keyed: 'none' })
    k.meters.define({ kind: 'affinity', owner: 'dk_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
    k.meters.define({ kind: 'favor', owner: 'dk_stubs', name: '人情', min: -100, max: 100, start: 0, keyed: 'faction' })
    k.meters.define({ kind: 'hostility', owner: 'dk_stubs', name: '敵意', min: 0, max: 100, start: 0, keyed: 'faction' })
    k.conditions.register({ kind: 'in_party', owner: 'dk_stubs', ...INERT, test: (c, { state }) => state.party.includes(String(c.who)) })
    // 網內的敵人：一隻雜兵蕾絲（現實的 combat 也用它當替身就夠了）
    k.battle.unitSource('enemy', 'dk_stubs', (ref, ctx) => laceUnit('minion', ctx.grade as 1, { name: String(ref.id) }))
  },
}
const SUPPORT: ContentPack = {
  id: 'dk_support',
  content: { npc: [{ id: 'npc_joe', name: '喬' }], block: [{ id: 'blk_home', name: '老街' }, { id: 'blk_none', name: '到不了的地方' }], district: [{ id: 'd_old', name: '舊城' }], enemy: [{ id: 'en_hound', name: '獵犬程式' }] } as unknown as ContentPack['content'],
}
const HOME = { where: 'block', block: 'blk_home' }
const ZZ: Rec = { id: 'zz', title: '終點', kind: 'story', at: { where: 'block', block: 'blk_none' }, requires: { flags: ['fx_zz_never'] }, success: { complete: true } }
const line = (nodes: Rec[]): Rec => ({
  id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' }, nodes: [...nodes, ZZ],
  endings: [{ id: 'done', title: '完成' }],
})
const NET_NODE: Rec = { id: 'n', title: '越牆者', kind: 'netfight', at: HOME, netfight: { foes: [{ en: 'en_hound', n: 2 }], grade: 1 }, success: { set_flags: ['fx_won'] } }
const MEAT_NODE: Rec = { id: 'm', title: '巷戰', kind: 'combat', at: HOME, combat: { foes: [{ en: 'en_hound' }], grade: 1 }, success: { set_flags: ['fx_won'] } }
const CHOICE_NODE: Rec = {
  id: 'c', title: '怎麼處理', kind: 'choice', at: HOME,
  options: [
    { label: '進網裡打', netfight: { foes: [{ en: 'en_hound' }], grade: 1 }, success: { set_flags: ['fx_net'] } },
    { label: '在外面等', success: { set_flags: ['fx_wait'] } },
  ],
}

interface Rig { nodes: Rec[]; deck?: boolean; pc?: Rec; joe?: Rec | false }
/** 一局：主角（ext 給 pc）、要不要裝甲板的替身、要不要帶隊友喬（ext 給 joe）。 */
function rig(o: Rig) {
  const features = [STUBS, questFeature, TEST_COMBAT, TEST_NET_COMBAT, ...(o.deck === false ? [] : [DECK_STUB])]
  const actors = o.joe === undefined || o.joe === false ? [] : [makeActor({ id: 'npc_joe', name: '喬', role: 'companion', ext: { ...o.joe } } as never)]
  const g = makeGame({ features, content: [SUPPORT, { id: 'dk_quests', content: { quest: [line(o.nodes)] } } as unknown as ContentPack], pc: { ext: { ...(o.pc ?? {}) } } as never, actors }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes as Change[], outcome: { result: 'ok', summary: '測試' } })
  return g
}
type G = ReturnType<typeof rig>
const useOf = (g: G, title: string) => questUses(g.k, g.state, 'block').find((u) => u.name === `任務：${title}`)
const open = (g: G, node: string): Report[] => g.launch('quest', { quest: 'fx_t', node })
const act = (g: G, option?: string): Report[] => g.commit(actNode(g.k, g.state, option))
const allyActors = (g: G): string[] => Object.values(g.state.battle!.units).filter((u) => u.side === 'ally').map((u) => u.actor ?? '')

const PC_NO_DECK = '你沒有甲板，不能在內海戰鬥。'

// =================================================================================================================================
describe('核心：誰上得了這個戰場（battleEntryBlock、battleEntrants；CYBERSPACE 2.3 節）', () => {
  const kOf = (deck: boolean, extra: Parameters<typeof makeActor>[0][] = []) => {
    const { game } = makeGame({ features: [TEST_COMBAT, ...(deck ? [DECK_STUB] : [])], actors: extra.map((a) => makeActor(a)) })
    return game
  }

  it('內海：有人註冊 deck_grade 時，數值不大於 0 是「沒有甲板」（主角寫「你」、別人寫名字）；大於 0 上得了', () => {
    const g = kOf(true, [{ id: 'npc_joe', name: '喬', role: 'companion' }])
    expect(battleEntryBlock(g.k, g.state, 'pc', 'net')).toEqual({ id: 'pc', lack: '沒有甲板', why: PC_NO_DECK })
    expect(battleEntryBlock(g.k, g.state, 'npc_joe', 'net')).toEqual({ id: 'npc_joe', lack: '沒有甲板', why: '喬沒有甲板，不能在內海戰鬥。' })
    g.state.actors.pc!.ext.t_deck = 1
    expect(battleEntryBlock(g.k, g.state, 'pc', 'net')).toBeNull()
  })

  it('內海：明寫沒有橋（ext.bridge 是 null，和 unitFromActor 同一條）是「沒有橋」，有甲板也一樣；沒寫 ext.bridge 照有橋算', () => {
    const g = kOf(true)
    g.state.actors.pc!.ext.t_deck = 2
    g.state.actors.pc!.ext.bridge = null
    expect(battleEntryBlock(g.k, g.state, 'pc', 'net')).toEqual({ id: 'pc', lack: '沒有橋', why: '你沒有橋，不能在內海戰鬥。' })
    delete g.state.actors.pc!.ext.bridge
    expect(battleEntryBlock(g.k, g.state, 'pc', 'net')).toBeNull()
  })

  it('沒有人註冊 deck_grade（沒裝甲板的世界）：只看橋', () => {
    const g = kOf(false)
    expect(battleEntryBlock(g.k, g.state, 'pc', 'net')).toBeNull()
    g.state.actors.pc!.ext.bridge = null
    expect(battleEntryBlock(g.k, g.state, 'pc', 'net')?.lack).toBe('沒有橋')
  })

  it('現實：誰都上得了（有生命那一條、沒有 entry）；查不到戰場或角色不擋', () => {
    const g = kOf(true)
    g.state.actors.pc!.ext.bridge = null
    expect(battleEntryBlock(g.k, g.state, 'pc', 'meat')).toBeNull()
    expect(battleEntryBlock(g.k, g.state, 'pc', 'no_such_mode')).toBeNull()
    expect(battleEntryBlock(g.k, g.state, 'nobody', 'net')).toBeNull()
    expect(modeOf(g.k.content, 'meat')?.entry).toBeUndefined()
    expect(modeOf(g.k.content, 'net')?.entry).toEqual({ stat: 'deck_grade', lack: '沒有甲板' })
  })

  it('battleEntrants：上得了的照原本的順序，上不了的一人一筆', () => {
    const g = kOf(true, [{ id: 'a', name: '甲', role: 'companion', ext: { t_deck: 1 } }, { id: 'b', name: '乙', role: 'companion', ext: { bridge: null } }, { id: 'c', name: '丙', role: 'companion', ext: { t_deck: 3 } }])
    const e = battleEntrants(g.k, g.state, ['pc', 'a', 'b', 'c'], 'net')
    expect(e.in).toEqual(['a', 'c'])
    expect(e.out.map((x) => [x.id, x.lack])).toEqual([['pc', '沒有甲板'], ['b', '沒有橋']])
    expect(battleEntrants(g.k, g.state, ['pc', 'a', 'b', 'c'], 'meat')).toEqual({ in: ['pc', 'a', 'b', 'c'], out: [] })
  })

  it('內海：身上有還沒過期的燒傷（net_burn）進不去，寫誰、還要多久；過期了照常；現實不看（v0.1.7 F13；不變式 4793）', () => {
    const g = kOf(true, [{ id: 'npc_joe', name: '喬', role: 'companion', ext: { t_deck: 1 } }])
    g.state.actors.pc!.ext.t_deck = 1
    const now = toMinutes(g.state.time)
    const burn = (id: string, until?: number) => { g.state.actors[id]!.conditions = [{ id: 'net_burn', ...(until === undefined ? {} : { until }) }] as never }
    burn('pc', now + 40)
    expect(battleEntryBlock(g.k, g.state, 'pc', 'net')).toEqual({ id: 'pc', lack: '剛在網內倒下，還在燒傷中（還要 40 分鐘）', why: '你剛在網內倒下，還在燒傷中（還要 40 分鐘），不能在內海戰鬥。' })
    expect(battleEntryBlock(g.k, g.state, 'pc', 'meat')).toBeNull()
    burn('npc_joe', now + 90)
    expect(battleEntryBlock(g.k, g.state, 'npc_joe', 'net')!.why).toBe('喬剛在網內倒下，還在燒傷中（還要 1 小時 30 分鐘），不能在內海戰鬥。')
    burn('npc_joe', now + 60)
    expect(battleEntryBlock(g.k, g.state, 'npc_joe', 'net')!.lack).toContain('（還要 1 小時）')
    burn('npc_joe', now)
    expect(battleEntrants(g.k, g.state, ['pc', 'npc_joe'], 'net').in).toEqual(['npc_joe'])
    burn('pc')
    expect(battleEntryBlock(g.k, g.state, 'pc', 'net')!.lack).toBe('剛在網內倒下，還在燒傷中')
  })
})

// =================================================================================================================================
describe('任務的 netfight：只帶進得了內海的人；一個都進不去時擋在開戰前', () => {
  it('單人、主角沒有甲板（N1）：任務點灰掉，原因「你沒有甲板，不能在內海戰鬥。」；開不了、狀態不變', () => {
    const g = rig({ nodes: [NET_NODE] })
    expect(useOf(g, '越牆者')?.block).toBe(PC_NO_DECK)
    const before = stateHash(g.state)
    expect(() => openNode(g.k, g.state, 'fx_t', 'n')).toThrow(PC_NO_DECK)
    expect(stateHash(g.state)).toBe(before)
    expect(g.state.battle).toBeFalsy()
  })

  it('主角有甲板：照舊開一場內海戰，我方是主角', () => {
    const g = rig({ nodes: [NET_NODE], pc: { t_deck: 1 } })
    expect(useOf(g, '越牆者')?.block).toBeNull()
    open(g, 'n')
    expect(windowView(g.k, g.state)?.action?.locked).toBeNull()
    act(g)
    expect(g.state.battle?.mode).toBe('net')
    expect(allyActors(g)).toEqual(['pc'])
  })

  it('主角沒有甲板、隊友有（帶潛或自己的）：開戰，我方只有隊友；開戰那一拍與摘要寫主角留在外面', () => {
    const g = rig({ nodes: [NET_NODE], joe: { t_deck: 2 } })
    expect(useOf(g, '越牆者')?.block).toBeNull()
    open(g, 'n')
    const rs = act(g)
    expect(allyActors(g)).toEqual(['npc_joe'])
    const r = rs.find((x) => x.action === 'quest.act')!
    expect(r.outcome.summary).toContain('你沒有甲板，這一場留在外面。')
    expect(r.timeline.some((b) => b.text.includes('你沒有甲板，這一場留在外面。'))).toBe(true)
    expect(windowOf(g.state)).toMatchObject({ node: 'n', step: 'wait', launched: 'battle' })
  })

  it('隊上都進不去：原因一人一句（沒有甲板、沒有橋）', () => {
    const g = rig({ nodes: [NET_NODE], joe: { bridge: null, t_deck: 2 } })
    expect(useOf(g, '越牆者')?.block).toBe(`${PC_NO_DECK}喬沒有橋，不能在內海戰鬥。`)
  })

  it('燒傷中的人留在外面、別人照打；只有一個人時這一步灰掉，過了那段時間又做得了，任務不會卡死（v0.1.7 F13；不變式 4793）', () => {
    const burn = (g: G, id: string) => { g.state.actors[id]!.conditions = [{ id: 'net_burn', until: toMinutes(g.state.time) + 60 }] as never }
    const two = rig({ nodes: [NET_NODE], pc: { t_deck: 1 }, joe: { t_deck: 1 } })
    burn(two, 'npc_joe')
    open(two, 'n')
    const rs = act(two)
    expect(allyActors(two)).toEqual(['pc'])
    expect(rs.find((x) => x.action === 'quest.act')!.outcome.summary).toContain('喬剛在網內倒下，還在燒傷中（還要 1 小時），這一場留在外面。')
    const g = rig({ nodes: [NET_NODE], pc: { t_deck: 1 } })
    burn(g, 'pc')
    const why = '你剛在網內倒下，還在燒傷中（還要 1 小時），不能在內海戰鬥。'
    expect(useOf(g, '越牆者')?.block).toBe(why)
    expect(() => openNode(g.k, g.state, 'fx_t', 'n')).toThrow(why)
    g.state.time = fromMinutes(toMinutes(g.state.time) + 60)
    expect(useOf(g, '越牆者')?.block).toBeNull()
    open(g, 'n')
    act(g)
    expect(allyActors(g)).toEqual(['pc'])
  })

  it('寫好的敵人照進場的人數縮（不算留在外面的），開戰那一拍說一句；現實戰照寫的（v0.1.7 F17；不變式 4794）', () => {
    const foesOf = (g: G): number => Object.values(g.state.battle!.units).filter((u) => u.side === 'foe').length
    const g = rig({ nodes: [{ ...NET_NODE, netfight: { foes: [{ en: 'en_hound', n: 4 }], grade: 1 } }], pc: { t_deck: 1 }, joe: {} })
    open(g, 'n')
    expect(act(g).find((x) => x.action === 'quest.act')!.outcome.summary).toContain('進網的只有 1 人，對手照人數縮減：4 個減成 1 個。')
    expect(foesOf(g)).toBe(1)
    const m = rig({ nodes: [{ ...MEAT_NODE, combat: { foes: [{ en: 'en_hound', n: 4 }], grade: 1 } }] })
    open(m, 'm')
    expect(act(m).find((x) => x.action === 'quest.act')!.outcome.summary).not.toContain('縮減')
    expect(foesOf(m)).toBe(4)
  })

  it('choice 的選項接 netfight：只有那個選項灰掉寫原因，別的選項照常；硬做丟 ActionBlocked、狀態不變', () => {
    const g = rig({ nodes: [CHOICE_NODE] })
    expect(useOf(g, '怎麼處理')?.block).toBeNull()
    open(g, 'c')
    const v = windowView(g.k, g.state)!
    expect(v.options.map((o) => [o.label, o.locked])).toEqual([['進網裡打', PC_NO_DECK], ['在外面等', null]])
    const before = stateHash(g.state)
    expect(() => actNode(g.k, g.state, '進網裡打')).toThrow(ActionBlocked)
    expect(() => actNode(g.k, g.state, '進網裡打')).toThrow(PC_NO_DECK)
    expect(stateHash(g.state)).toBe(before)
    act(g, '在外面等')
    expect(g.state.flags[storyFlag('fx_wait')]).toBe(true)
  })

  it('現實的 combat 照舊整隊（沒有甲板、沒有橋的人也上）', () => {
    const g = rig({ nodes: [MEAT_NODE], pc: { bridge: null }, joe: {} })
    expect(useOf(g, '巷戰')?.block).toBeNull()
    open(g, 'm')
    act(g)
    expect(g.state.battle?.mode).toBe('meat')
    expect(allyActors(g)).toEqual(['pc', 'npc_joe'])
  })

  it('沒裝甲板的世界（沒有人註冊 deck_grade）：照舊開內海戰（M6 的行為不變）', () => {
    const g = rig({ nodes: [NET_NODE], deck: false, joe: {} })
    expect(useOf(g, '越牆者')?.block).toBeNull()
    open(g, 'n')
    act(g)
    expect(allyActors(g)).toEqual(['pc', 'npc_joe'])
  })
})

// =================================================================================================================================
describe('每回合一小段：連著超過 ROUND_PROSE_QUIET_MAX 個沒有進展的回合不寫（雙方都打不動的保護）', () => {
  const unitRef = (u: BattleUnitInit) => ({ from: 'unit', unit: clone(u) as unknown as Rec })
  /** 內海、兩邊都沒有武器構裝：只能結束回合（N1 的樣子）。 */
  const stalemate = (): BattleSetup => ({
    mode: 'net', grade: 1, cover: 'medium',
    allies: [unitRef(netAvatar(0, 1, { weapons: [] }))], foes: [unitRef(laceUnit('minion', 1, { weapons: [], load: { now: 0, max: 999 } }))],
    origin: { escapable: true, place: '測試用的子網' },
  })
  const toRound = (game: ReturnType<typeof makeGame>['game'], n: number): void => {
    for (let i = 0; i < 400 && game.state.battle!.round < n; i++) game.battleNext({ anyone: true })
    expect(game.state.battle!.round).toBe(n)
    expect(game.state.battle!.result).toBeFalsy()
  }

  it('兩邊都打不動：打到第 9 回合，寫正文的請求不超過上限（以前每回合一次）', async () => {
    const { game, fake } = makeGame({ features: [TEST_NET_COMBAT], seed: 3, fake: true, ai: { ai: 1, combat_text: true } })
    game.startBattle(stalemate())
    toRound(game, 9)
    await game.textsIdle()
    expect(ROUND_PROSE_QUIET_MAX).toBe(2)
    expect(fake!.requestsFor('narrate').length).toBe(ROUND_PROSE_QUIET_MAX)
  })

  it('又有進展（打中了）就照寫：給雙方武器之後每一回合都有一段', async () => {
    const { game, fake } = makeGame({ features: [TEST_NET_COMBAT], seed: 3, fake: true, ai: { ai: 1, combat_text: true } })
    game.startBattle(stalemate())
    toRound(game, 6)
    await game.textsIdle()
    const quiet = fake!.requestsFor('narrate').length
    for (const u of Object.values(game.state.battle!.units)) {
      u.weapons = [netWeapon(40, 1)]
      u.evade = 0
      if (u.load) u.load.max = 999
    }
    toRound(game, 9)
    await game.textsIdle()
    expect(fake!.requestsFor('narrate').length).toBe(quiet + 3)
  })

  // ---- 純函式：照拍子算 ----
  const beat = (tag: string | undefined, round?: number): TimelineBeat => ({ layer: 'net', text: tag ?? '（沒有標籤）', ...(tag ? { tag } : {}), ...(round !== undefined ? { data: { round } } : {}) }) as TimelineBeat
  const R = (n: number) => beat('round', n)
  const step = (id: string, timeline: TimelineBeat[]): Report => ({ id, action: 'battle.step', timeline } as unknown as Report)
  const stateOf = (reports: Report[]): GameState => ({ battle: { steps: reports.map((r) => r.id) }, reports } as unknown as GameState)

  it('quietRounds：剛打完的那一回合往前連著幾個回合沒有進展；命中、傷害、沒有標籤的拍都算有進展', () => {
    const r1 = step('s1', [beat('battle.start'), R(1), beat('turn'), beat('hit'), beat('damage')])
    const r2 = step('s2', [beat('turn'), beat('miss'), R(2), beat('turn'), beat('watch')])
    const r3 = step('s3', [beat('turn'), beat('move'), R(3), beat('turn')])
    const r4 = step('s4', [beat('turn.skip'), beat('swap'), beat('reload'), beat('shift'), R(4), beat('turn')])
    const r5 = step('s5', [beat(undefined), R(5)])
    const r6 = step('s6', [R(6)])
    const s = stateOf([r1, r2, r3, r4, r5, r6])
    expect(quietRounds(s, r2)).toBe(0)
    expect(quietRounds(s, r3)).toBe(1)
    expect(quietRounds(s, r4)).toBe(2)
    expect(quietRounds(s, r5)).toBe(0)
    // 一拍都沒有的回合（第 5 回合）也算沒有進展
    expect(quietRounds(s, r6)).toBe(1)
    const r7 = step('s7', [R(7)])
    expect(quietRounds(stateOf([r1, r2, r3, r4, r5, r6, r7]), r7)).toBe(2)
  })

  it('roundBeats、quietRounds 只讀到開始新回合的那一步為止（之後已經提交的步不算進去）', () => {
    const r1 = step('s1', [R(1), beat('turn'), beat('watch')])
    const r2 = step('s2', [beat('miss'), R(2), beat('turn')])
    const later = step('s3', [beat('hit'), beat('damage'), R(3)])
    const s = stateOf([r1, r2, later])
    expect(roundBeats(s, r2)?.beats).toEqual(['turn', 'watch', 'miss'])
    expect(quietRounds(s, r2)).toBe(1)
  })
})
