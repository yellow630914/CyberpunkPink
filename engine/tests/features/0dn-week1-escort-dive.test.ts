// 0dn：第一週 ④ 沒有甲板的出身由導師帶潛（netfight 的 escort：借來的位置只在這一場算有甲板）；④ 分兩個選項（有橋下去打接 ④a、沒有橋在旁邊看）；地下層出身線 ③ 用條件 has_deck 分支。
// dev/work/0dn-week1-escort-dive.md；dev/adr/0099；使用者 2026-12-10 裁決；CYBERSPACE 2.3 節（被帶潛：借用對方的構裝槽；任務開的內海戰鬥）；DATA 14.4 節 netfight 列。
// 不變式 2918～2921（工單第四節）。
// 內容都用測試自帶的最小替身：任務的世界照 0dk 的那一套；甲板先用替身（deck_grade 讀 actor.ext.t_deck），「借來的位置真的裝上」那一段裝真的 features/deck。
// 正式包那一段讀 engine/packs/base/pack.json（環境變數 CPP_0DN_PACK 可以換成別的包，例如建到 scratchpad 的）：總指揮重建之前包裡還沒有 escort／has_deck，
// 照 skipIf 跳過（重建之後就跑）。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Change, ContentEntry, ContentPack, Feature } from '../../src'
import { ESCORT_EXT, Game, battleEntrants, battleEscortOf, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { deckFeature, deckOf } from '../../src/features/deck'
import { QUEST_ACTIVITY, actNode, openNode, questFeature, questProblems, questUses, storyFlag, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { arrive } from '../../src/features/world'
import { TEST_COMBAT, TEST_NET_COMBAT, laceUnit, makeActor, makeGame, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 甲板的替身：deck_grade 讀 ext.t_deck ----

const DECK_STUB: Feature = {
  id: 'deck_stub',
  install(k) {
    k.stats.defineStat({ id: 'deck_grade', owner: 'deck_stub', name: '甲板等級', base: (state, actor) => Number(state.actors[actor]?.ext.t_deck ?? 0) })
    k.content.defineKind({ kind: 'construct', owner: 'deck_stub', validate: () => [] })
  },
}

// ---- 任務的最小世界（同 0dk）；director.role 的替身替主角答出身的中間人（$pc.fixer_npc） ----

const INERT = { validate: () => [] as string[] }
function stubs(fixerNpc: string | null): Feature {
  return {
    id: 'dn_stubs',
    install(k) {
      for (const kind of ['block', 'district', 'enemy', 'commission']) k.content.defineKind({ kind, owner: 'dn_stubs', ...INERT })
      k.meters.define({ kind: 'rep', owner: 'dn_stubs', name: '信譽', min: 0, max: 100, start: 0, keyed: 'none' })
      k.meters.define({ kind: 'affinity', owner: 'dn_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
      k.meters.define({ kind: 'favor', owner: 'dn_stubs', name: '人情', min: -100, max: 100, start: 0, keyed: 'faction' })
      k.meters.define({ kind: 'hostility', owner: 'dn_stubs', name: '敵意', min: 0, max: 100, start: 0, keyed: 'faction' })
      k.conditions.register({ kind: 'in_party', owner: 'dn_stubs', ...INERT, test: (c, { state }) => state.party.includes(String(c.who)) })
      // has_bridge 的替身（正式的由 features/lewd 註冊：ext.bridge 是一筆橋參數才算有橋）：明寫 null 是沒有橋
      k.conditions.register({ kind: 'has_bridge', owner: 'dn_stubs', ...INERT, test: (_c, { state }) => !!state.pc && state.actors[state.pc]?.ext.bridge !== null })
      k.battle.unitSource('enemy', 'dn_stubs', (ref, ctx) => laceUnit('minion', ctx.grade as 1, { name: String(ref.id) }))
      if (fixerNpc) {
        const on = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (p: { actor: string; state: { pc?: string | null } }) => unknown) => void
        on('director.role', 'dn_stubs', ({ actor, state }) => (actor === state.pc ? { fixer_npc: fixerNpc } : undefined))
      }
    },
  }
}
const SUPPORT: ContentPack = {
  id: 'dn_support',
  content: {
    npc: [{ id: 'npc_joe', name: '喬' }, { id: 'npc_monroe', name: '夢露' }],
    block: [{ id: 'blk_home', name: '老街' }, { id: 'blk_none', name: '到不了的地方' }], district: [{ id: 'd_old', name: '舊城' }], enemy: [{ id: 'en_hound', name: '獵犬程式' }],
  } as unknown as ContentPack['content'],
}
const STUB_CONSTRUCTS: ContentPack = {
  id: 'dn_cs',
  content: { construct: [{ id: 'cs_blade', class: 'weapon', name: '光刃' }, { id: 'cs_window', class: 'defense', name: '客服窗' }, { id: 'cs_admin', class: 'hack', name: '破城槌' }, { id: 'cs_giant', class: 'body', name: '巨人' }] } as unknown as ContentPack['content'],
}

const HOME = { where: 'block', block: 'blk_home' }
const ZZ: Rec = { id: 'zz', title: '終點', kind: 'story', at: { where: 'block', block: 'blk_none' }, requires: { flags: ['fx_zz_never'] }, success: { complete: true } }
const line = (nodes: Rec[]): Rec => ({
  id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' }, nodes: [...nodes, ZZ],
  endings: [{ id: 'done', title: '完成' }],
})
const ESCORT_JOE = { by: 'npc_joe', constructs: ['cs_blade', 'cs_window'] }
const ESCORT_FIXER = { by: '$pc.fixer_npc', grade: 1, firewall: 10, constructs: ['cs_blade', 'cs_window'] }
const netNode = (escort: Rec | null): Rec => ({
  id: 'n', title: '第一場內海的仗', kind: 'netfight', at: HOME, netfight: { foes: [{ en: 'en_hound' }], grade: 1, ...(escort ? { escort } : {}) }, success: { set_flags: ['fx_won'] },
})

interface Rig { nodes: Rec[]; pc?: Rec; joe?: Rec | false; fixer?: string | null; deck?: 'stub' | 'real'; extra?: ContentPack[]; patch?: Rec }
function rig(o: Rig) {
  const real = o.deck === 'real'
  const features = [stubs(o.fixer === undefined ? 'npc_monroe' : o.fixer), questFeature, TEST_COMBAT, TEST_NET_COMBAT, real ? deckFeature : DECK_STUB]
  const actors = o.joe === undefined || o.joe === false ? [] : [makeActor({ id: 'npc_joe', name: '喬', role: 'companion', ext: { ...o.joe } } as never)]
  const content = [SUPPORT, ...(real ? [] : [STUB_CONSTRUCTS]), ...(o.extra ?? []), { id: 'dn_quests', content: { quest: [line(o.nodes)] } } as unknown as ContentPack]
  const g = makeGame({ features, content, pc: { ext: { ...(o.pc ?? {}) } } as never, actors, ...(o.patch ? { patch: o.patch as never } : {}) }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes as Change[], outcome: { result: 'ok', summary: '測試' } })
  return g
}
type G = ReturnType<typeof rig>
const useOf = (g: G, title: string) => questUses(g.k, g.state, 'block').find((u) => u.name === `任務：${title}`)
const open = (g: G, node: string) => g.launch('quest', { quest: 'fx_t', node })
const act = (g: G, option?: string) => g.commit(actNode(g.k, g.state, option))
const allyActors = (g: G): string[] => Object.values(g.state.battle!.units).filter((u) => u.side === 'ally').map((u) => u.actor ?? '')
const actBeat = (rs: ReturnType<typeof act>) => rs.find((x) => x.action === 'quest.act')!

const PC_NO_DECK = '你沒有甲板，不能在內海戰鬥。'

// =================================================================================================================================
describe('核心：battleEntrants 的 escort（一場的帶潛；CYBERSPACE 2.3 節「被帶潛」）', () => {
  const kOf = (extra: Parameters<typeof makeActor>[0][] = []) => makeGame({ features: [TEST_COMBAT, DECK_STUB], actors: extra.map((a) => makeActor(a)) }).game

  it('escort 列的人缺的只是甲板：照樣上場，記在 escorted；沒列的照舊留在外面', () => {
    const g = kOf([{ id: 'npc_joe', name: '喬', role: 'companion' }])
    const e = battleEntrants(g.k, g.state, ['pc', 'npc_joe'], 'net', { escort: ['pc'] })
    expect(e.in).toEqual(['pc'])
    expect(e.escorted).toEqual(['pc'])
    expect(e.out.map((x) => [x.id, x.lack])).toEqual([['npc_joe', '沒有甲板']])
  })

  it('沒有橋的人帶潛也進不來（借的是構裝槽，不是橋）；本來就有甲板的不算被帶', () => {
    const g = kOf([{ id: 'a', name: '甲', role: 'companion', ext: { t_deck: 2 } }])
    g.state.actors.pc!.ext.bridge = null
    const e = battleEntrants(g.k, g.state, ['pc', 'a'], 'net', { escort: ['pc', 'a'] })
    expect(e.in).toEqual(['a'])
    expect(e.escorted).toEqual([])
    expect(e.out.map((x) => [x.id, x.lack])).toEqual([['pc', '沒有橋']])
  })

  it('還在燒傷中（net_burn 沒過期）的人帶潛也進不來，有沒有甲板都一樣；過期了照樣被帶（v0.1.7 F13；不變式 4793）', () => {
    const g = kOf()
    const now = toMinutes(g.state.time)
    const burn = (until: number) => { g.state.actors.pc!.conditions = [{ id: 'net_burn', until }] as never }
    burn(now + 25)
    expect(battleEntrants(g.k, g.state, ['pc'], 'net', { escort: ['pc'] })).toEqual({ in: [], escorted: [], out: [{ id: 'pc', lack: '剛在網內倒下，還在燒傷中（還要 25 分鐘）', why: '你剛在網內倒下，還在燒傷中（還要 25 分鐘），不能在內海戰鬥。' }] })
    burn(now)
    expect(battleEntrants(g.k, g.state, ['pc'], 'net', { escort: ['pc'] }).escorted).toEqual(['pc'])
  })

  it('沒給 escort：回傳和 0dk 一樣（沒有 escorted）；現實不看甲板，escort 給了也沒有人被帶', () => {
    const g = kOf()
    expect(battleEntrants(g.k, g.state, ['pc'], 'net')).toEqual({ in: [], out: [{ id: 'pc', lack: '沒有甲板', why: PC_NO_DECK }] })
    expect(battleEntrants(g.k, g.state, ['pc'], 'meat', { escort: ['pc'] })).toEqual({ in: ['pc'], out: [], escorted: [] })
  })

  it('battleEscortOf 讀 origin.ext.escort（鍵 ESCORT_EXT）：格式對才回，沒有人被帶、等級出界、防火牆是負的都是 null', () => {
    const ok = { by: '夢露', to: ['pc'], grade: 1, firewall: 10, constructs: ['cs_blade'] }
    expect(ESCORT_EXT).toBe('escort')
    expect(battleEscortOf({ ext: { escort: ok } })).toEqual(ok)
    expect(battleEscortOf({ ext: { escort: { ...ok, to: [] } } })).toBeNull()
    expect(battleEscortOf({ ext: { escort: { ...ok, grade: 6 } } })).toBeNull()
    expect(battleEscortOf({ ext: { escort: { ...ok, firewall: -1 } } })).toBeNull()
    expect(battleEscortOf({ ext: {} })).toBeNull()
    expect(battleEscortOf(undefined)).toBeNull()
  })
})

// =================================================================================================================================
describe('任務的 netfight.escort：沒有甲板的主角由帶的人帶潛（借來的位置只在這一場）', () => {
  it('單人、主角沒有甲板、寫了 escort：不灰掉、開戰，我方是主角；開戰那一拍寫誰帶；戰鬥的 origin.ext.escort 帶借來的位置', () => {
    const g = rig({ nodes: [netNode(ESCORT_JOE)] })
    expect(useOf(g, '第一場內海的仗')?.block).toBeNull()
    open(g, 'n')
    expect(windowView(g.k, g.state)?.action?.locked).toBeNull()
    const rs = act(g)
    expect(g.state.battle?.mode).toBe('net')
    expect(allyActors(g)).toEqual(['pc'])
    const r = actBeat(rs)
    expect(r.outcome.summary).toContain('喬帶你潛，借來的構裝槽只在這一場算數。')
    expect(r.timeline.some((b) => b.text.includes('喬帶你潛'))).toBe(true)
    expect(r.outcome.summary).not.toContain('留在外面')
    expect(battleEscortOf(g.state.battle!.origin)).toEqual({ by: '喬', to: ['pc'], grade: 1, firewall: 10, constructs: ['cs_blade', 'cs_window'] })
  })

  it('by 寫 $pc.fixer_npc：換成出身的中間人（問 director.role），名字照 NPC 的資料；grade、firewall 照寫的', () => {
    const g = rig({ nodes: [netNode({ ...ESCORT_FIXER, grade: 2, firewall: 12 })] })
    open(g, 'n')
    const rs = act(g)
    expect(actBeat(rs).outcome.summary).toContain('夢露帶你潛')
    expect(battleEscortOf(g.state.battle!.origin)).toMatchObject({ by: '夢露', to: ['pc'], grade: 2, firewall: 12 })
  })

  it('by 的代號換不到（沒有出身的中間人）：帶潛不成立，照 0dk 灰掉，狀態不變', () => {
    const g = rig({ nodes: [netNode(ESCORT_FIXER)], fixer: null })
    expect(useOf(g, '第一場內海的仗')?.block).toBe(PC_NO_DECK)
    const before = stateHash(g.state)
    expect(() => openNode(g.k, g.state, 'fx_t', 'n')).toThrow(PC_NO_DECK)
    expect(stateHash(g.state)).toBe(before)
  })

  it('主角有甲板：照自己的上，不帶潛（拍裡沒有帶潛那一句、origin 沒有 escort）', () => {
    const g = rig({ nodes: [netNode(ESCORT_JOE)], pc: { t_deck: 1 } })
    open(g, 'n')
    const rs = act(g)
    expect(allyActors(g)).toEqual(['pc'])
    expect(actBeat(rs).outcome.summary).not.toContain('帶你潛')
    expect(battleEscortOf(g.state.battle!.origin)).toBeNull()
  })

  it('沒有橋的主角：帶潛也進不去，灰掉的原因是沒有橋', () => {
    const g = rig({ nodes: [netNode(ESCORT_JOE)], pc: { bridge: null } })
    expect(useOf(g, '第一場內海的仗')?.block).toBe('你沒有橋，不能在內海戰鬥。')
  })

  it('只帶主角：沒有甲板的隊友照 0dk 留在外面（開戰那一拍先寫帶潛、再寫誰留在外面）', () => {
    const g = rig({ nodes: [netNode(ESCORT_JOE)], joe: {} })
    open(g, 'n')
    const rs = act(g)
    expect(allyActors(g)).toEqual(['pc'])
    const s = actBeat(rs).outcome.summary
    expect(s).toContain('喬帶你潛')
    expect(s).toContain('喬沒有甲板，這一場留在外面。')
    expect(s.indexOf('帶你潛')).toBeLessThan(s.indexOf('留在外面'))
  })

  it('choice 的選項接 netfight.escort：那個選項不灰掉，選了照樣開戰', () => {
    const node: Rec = {
      id: 'c', title: '怎麼處理', kind: 'choice', at: HOME,
      options: [
        { label: '跟著潛下去', netfight: { foes: [{ en: 'en_hound' }], grade: 1, escort: ESCORT_JOE }, success: { set_flags: ['fx_net'] } },
        { label: '在外面等', success: { set_flags: ['fx_wait'] } },
      ],
    }
    const g = rig({ nodes: [node] })
    open(g, 'c')
    expect(windowView(g.k, g.state)!.options.map((o) => [o.label, o.locked])).toEqual([['跟著潛下去', null], ['在外面等', null]])
    act(g, '跟著潛下去')
    expect(allyActors(g)).toEqual(['pc'])
    expect(battleEscortOf(g.state.battle!.origin)?.to).toEqual(['pc'])
  })
})

// =================================================================================================================================
describe('載入檢查：netfight.escort 的格式', () => {
  const problemsOf = (escort: unknown, kind: 'netfight' | 'combat' = 'netfight'): string[] => {
    const g = rig({ nodes: [] })
    const entry = line([{ id: 'n', title: '打', kind, at: HOME, [kind]: { foes: [{ en: 'en_hound' }], escort }, success: { set_flags: ['fx_won'] } }])
    return questProblems(g.k, entry as never, 'ready')
  }
  it('寫對的沒有問題（grade、firewall 選填）', () => {
    expect(problemsOf(ESCORT_JOE)).toEqual([])
    expect(problemsOf(ESCORT_FIXER)).toEqual([])
  })
  it('by 空的、查不到的 NPC、grade 出界、firewall 負的、constructs 空的或查不到、多的鍵都報', () => {
    const has = (escort: unknown, frag: string): void => expect(problemsOf(escort).some((p) => p.includes('escort') && p.includes(frag)), JSON.stringify(escort)).toBe(true)
    has({ constructs: ['cs_blade'] }, 'by')
    has({ by: 'npc_nobody', constructs: ['cs_blade'] }, 'npc_nobody')
    has({ ...ESCORT_JOE, grade: 6 }, 'grade')
    has({ ...ESCORT_JOE, firewall: -1 }, 'firewall')
    has({ by: 'npc_joe', constructs: [] }, 'constructs')
    has({ by: 'npc_joe', constructs: ['cs_nothing'] }, 'cs_nothing')
    has({ ...ESCORT_JOE, slots: 2 }, 'slots')
    has({ by: 'npc_joe', constructs: ['cs_admin'] }, '快駭類')
    has({ by: 'npc_joe', constructs: ['cs_giant'] }, '構裝體')
    has({ by: '$fixer', constructs: ['cs_blade'] }, '$pc.<屬性>')
  })
  it('combat 不收 escort（現實沒有帶潛）', () => {
    expect(problemsOf(ESCORT_JOE, 'combat').some((p) => p.includes('escort'))).toBe(true)
  })
})

// =================================================================================================================================
// 真的 features/deck：借來的位置裝到單位上、只在這一場；條件 has_deck
const weapon = (id: string, o: Rec = {}) => ({ id, class: 'weapon', name: id, grade: 1, legal: 'register', type: 'neural', ram: 1, archetype: 'melee', ...o })
const DECK_PACK: ContentPack = {
  id: 'dn_deck',
  content: {
    skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }, { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' }],
    weapon_class: [{ id: 'melee', name: '近戰', dice: 3, type: 'physical', range: [1, 1], cover_mult: 0, pierce: 0, traits: ['melee'], attr: 'body', skill: 'brawl' }],
    deck: [{ id: 'dk_rent', name: '租用甲板', desc: '租的。', grade: 1, slots: 2, firewall: 8, legal: 'free' }],
    construct: [
      weapon('cs_blade', { name: '光刃' }),
      { id: 'cs_window', class: 'defense', name: '客服窗', grade: 1, legal: 'free', guard: 2 },
      weapon('cs_blade_b', { name: '第三把' }),
      { id: 'cs_admin', class: 'hack', name: '破城槌', grade: 1, legal: 'banned', admin: { crack: 2 } },
    ],
  },
} as unknown as ContentPack

describe('features/deck：借來的位置（origin.ext.escort）只在這一場裝上', () => {
  it('被帶的主角：單位有借來的武器構裝、ext.deck（等級、防火牆、構裝）、RAM 那一池、防護照防護構裝；角色身上沒有甲板', () => {
    const g = rig({ nodes: [netNode(ESCORT_FIXER)], deck: 'real', extra: [DECK_PACK] })
    const before = JSON.stringify(g.state.actors.pc!.ext.deck ?? null)
    expect(deckOf(g.k, g.state, 'pc').has).toBe(false)
    open(g, 'n')
    act(g)
    const u = Object.values(g.state.battle!.units).find((x) => x.actor === 'pc')!
    expect(u.weapons.map((w) => w.id)).toEqual(['cs_blade'])
    expect(u.ext.deck).toMatchObject({ grade: 1, firewall: 10, slots: [], constructs: [{ id: 'cs_blade', class: 'weapon' }, { id: 'cs_window', class: 'defense' }] })
    expect(u.pools.ram).toBeTruthy()
    expect(u.armor).toBe(2)
    expect(deckOf(g.k, g.state, 'pc').has).toBe(false)
    expect(JSON.stringify(g.state.actors.pc!.ext.deck ?? null)).toBe(before)
  })

  it('打完回到任務點：贏了照常結算，主角身上照舊沒有甲板（借來的位置不留）', async () => {
    const g = rig({ nodes: [netNode(ESCORT_FIXER)], deck: 'real', extra: [DECK_PACK] })
    open(g, 'n')
    act(g)
    g.state.battle!.result = { outcome: 'win', text: '' } as never
    await g.finishBattle()
    expect(g.state.flags[storyFlag('fx_won')]).toBe(true)
    expect(g.state.battle).toBeFalsy()
    expect(deckOf(g.k, g.state, 'pc').has).toBe(false)
  })

  it('件數照 deck_rule 的 carry_slots（預設 2）：超過的後面不裝', () => {
    const g = rig({ nodes: [netNode({ by: 'npc_joe', constructs: ['cs_blade', 'cs_window', 'cs_blade_b'] })], deck: 'real', extra: [DECK_PACK] })
    open(g, 'n')
    act(g)
    const u = Object.values(g.state.battle!.units).find((x) => x.actor === 'pc')!
    expect((u.ext.deck as Rec).constructs).toEqual([expect.objectContaining({ id: 'cs_blade' }), expect.objectContaining({ id: 'cs_window' })])
    expect(u.weapons.map((w) => w.id)).toEqual(['cs_blade'])
  })

  it('主角有自己的甲板（租的）、沒裝武器構裝：照自己的那一副，只多借武器構裝，打完不留（v0.1.6 S4）', () => {
    const g = rig({ nodes: [netNode(ESCORT_FIXER)], deck: 'real', extra: [DECK_PACK], pc: { deck: { rental: { deck: 'dk_rent' }, slots: [] } } })
    open(g, 'n')
    act(g)
    const u = Object.values(g.state.battle!.units).find((x) => x.actor === 'pc')!
    expect(u.ext.deck).toMatchObject({ grade: 1, firewall: 8 })
    const lent = (u.ext.deck as { constructs: Array<{ id: string; class: string }> }).constructs
    expect(lent.length).toBeGreaterThan(0)
    expect(lent.every((c) => c.class === 'weapon')).toBe(true)
    expect(u.weapons.map((w) => w.id)).toEqual(lent.map((c) => c.id))
    expect(battleEscortOf(g.state.battle!.origin)).toMatchObject({ to: ['pc'] })
    expect(JSON.stringify(g.state.reports.at(-2)) + JSON.stringify(g.state.reports.at(-1))).toContain('武器構裝，只在這一場算數。')
    expect(g.state.actors.pc!.ext.deck).toEqual({ rental: { deck: 'dk_rent' }, slots: [] })
  })
})

describe('條件 has_deck（features/deck；地下層出身線 ③「跟她下去」用它）', () => {
  const UNDER: Rec = {
    id: 'u', title: '舊網節點', kind: 'choice', at: HOME,
    options: [
      { label: '跟她下去', requires: { has_deck: true }, success: { set_flags: ['fx_pick_net'] } },
      { label: '守著身體', success: { set_flags: ['fx_pick_guard'] } },
    ],
  }
  const test = (g: G): boolean => g.k.conditions.test({ kind: 'has_deck' }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: 'pc' } as never)

  it('沒有甲板不成立；租的、自己的成立', () => {
    const none = rig({ nodes: [UNDER], deck: 'real', extra: [DECK_PACK] })
    expect(test(none)).toBe(false)
    const rent = rig({ nodes: [UNDER], deck: 'real', extra: [DECK_PACK], pc: { deck: { rental: { deck: 'dk_rent' }, slots: [] } } })
    expect(test(rent)).toBe(true)
    const own = rig({ nodes: [UNDER], deck: 'real', extra: [DECK_PACK], pc: { deck: { uid: 'D1', slots: [] } }, patch: { inventory: [{ id: 'dk_rent', qty: 1, data: { uid: 'D1' } }] } })
    expect(test(own)).toBe(true)
  })

  it('借來的（隊友帶潛 deck.lend）也算有甲板', () => {
    const g = rig({ nodes: [UNDER], deck: 'real', extra: [DECK_PACK], joe: { deck: { uid: 'D1', slots: ['cs_blade'], lend: { to: 'pc', ids: ['cs_blade'] } } }, patch: { inventory: [{ id: 'dk_rent', qty: 1, data: { uid: 'D1' } }, { id: 'cs_blade', qty: 1 }] } })
    expect(deckOf(g.k, g.state, 'pc').source).toBe('borrowed')
    expect(test(g)).toBe(true)
  })

  it('選項寫 requires { has_deck: true }：沒有甲板時看不到「跟她下去」，只剩「守著身體」；有甲板時兩個都在', () => {
    const none = rig({ nodes: [UNDER], deck: 'real', extra: [DECK_PACK] })
    open(none, 'u')
    expect(windowView(none.k, none.state)!.options.map((o) => o.label)).toEqual(['守著身體'])
    const rent = rig({ nodes: [UNDER], deck: 'real', extra: [DECK_PACK], pc: { deck: { rental: { deck: 'dk_rent' }, slots: [] } } })
    open(rent, 'u')
    expect(windowView(rent.k, rent.state)!.options.map((o) => o.label)).toEqual(['跟她下去', '守著身體'])
  })
})

// =================================================================================================================================
// 第一週 ④ 的形狀（0dn 追加，使用者 2026-12-10 裁決）：choice 兩個選項互斥——有橋「下去打」接 ④a 的 netfight（帶潛）；沒有橋「在旁邊看中間人打」直接成功
describe('第一週 ④ 的形狀：有橋下去打（④a 帶潛）、沒有橋在旁邊看（has_bridge 互斥）', () => {
  const W4: Rec = {
    id: 'w4', title: '第一場內海的仗', kind: 'choice', at: HOME,
    options: [
      { label: '下去打', requires: { has_bridge: true }, success: { set_flags: ['fx_pick_net'] } },
      { label: '在旁邊看中間人打', requires: { has_bridge: false }, success: { set_flags: ['fx_net'], text: '中間人一邊打一邊講感載、閃斷與拔線。' } },
    ],
  }
  const W4A: Rec = {
    id: 'w4a', title: '第一場內海的仗：下去打', kind: 'netfight', at: HOME, requires: { flags: ['fx_pick_net'] },
    netfight: { foes: [{ en: 'en_hound' }], grade: 1, escort: ESCORT_FIXER }, success: { set_flags: ['fx_net'] },
  }
  const labels = (g: G): string[] => windowView(g.k, g.state)!.options.map((o) => o.label)

  it('有橋、沒有甲板：④ 只看得到「下去打」；選了之後 ④a 開著、不灰，開戰由出身的中間人帶潛', () => {
    const g = rig({ nodes: [W4, W4A] })
    expect(useOf(g, '第一場內海的仗：下去打')).toBeUndefined()
    open(g, 'w4')
    expect(labels(g)).toEqual(['下去打'])
    act(g, '下去打')
    expect(g.state.flags[storyFlag('fx_pick_net')]).toBe(true)
    expect(g.state.flags[storyFlag('fx_net')]).toBeUndefined()
    expect(useOf(g, '第一場內海的仗：下去打')?.block).toBeNull()
    open(g, 'w4a')
    const rs = act(g)
    expect(g.state.battle?.mode).toBe('net')
    expect(actBeat(rs).outcome.summary).toContain('夢露帶你潛')
    expect(battleEscortOf(g.state.battle!.origin)?.to).toEqual(['pc'])
  })

  it('沒有橋：④ 只看得到「在旁邊看中間人打」；選了直接成功（設旗標、敘述照寫），不開戰，④a 不出現', () => {
    const g = rig({ nodes: [W4, W4A], pc: { bridge: null } })
    open(g, 'w4')
    expect(labels(g)).toEqual(['在旁邊看中間人打'])
    const rs = act(g, '在旁邊看中間人打')
    expect(g.state.battle ?? null).toBeNull()
    expect(g.state.flags[storyFlag('fx_net')]).toBe(true)
    expect(g.state.flags[storyFlag('fx_pick_net')]).toBeUndefined()
    expect(rs.some((r) => r.timeline.some((b) => b.text.includes('中間人一邊打一邊講感載、閃斷與拔線。')))).toBe(true)
    expect(useOf(g, '第一場內海的仗：下去打')).toBeUndefined()
  })

  it('有橋、有甲板：照樣只看得到「下去打」；④a 照自己的甲板上，不帶潛', () => {
    const g = rig({ nodes: [W4, W4A], pc: { t_deck: 1 } })
    open(g, 'w4')
    expect(labels(g)).toEqual(['下去打'])
    act(g, '下去打')
    open(g, 'w4a')
    const rs = act(g)
    expect(actBeat(rs).outcome.summary).not.toContain('帶你潛')
    expect(battleEscortOf(g.state.battle!.origin)).toBeNull()
  })
})

// =================================================================================================================================
// 正式包（總指揮重建之後）：第一週 ④ 寫帶潛、地下層 ③ 的「跟她下去」寫 has_deck
const PACK_PATH = process.env.CPP_0DN_PACK || new URL('../../packs/base/pack.json', import.meta.url)
const pack = JSON.parse(readFileSync(PACK_PATH, 'utf-8')) as { content: Record<string, Rec[]> & { quest: Rec[] } }
const questOf = (id: string): Rec | undefined => pack.content.quest.find((q) => q.id === id)
const nodeOf = (q: Rec | undefined, id: string): Rec | undefined => (q?.nodes as Rec[] | undefined)?.find((n) => n.id === id)
const week4 = nodeOf(questOf('org_week1'), '4')
const week4a = nodeOf(questOf('org_week1'), '4a')
const rebuilt = !!(week4a?.netfight as Rec | undefined)?.escort

describe.skipIf(!rebuilt)('正式包：org_week1 ④ 兩個選項與 ④a 帶潛、org_under ③ has_deck（重建之後才跑）', () => {
  it('org_week1 ④a：netfight.escort 由出身的中間人帶（$pc.fixer_npc），借來的位置 I 級、防火牆 10，裝入門手槍與客服窗；要 ④ 選了「下去打」', () => {
    const escort = (week4a!.netfight as Rec).escort as Rec
    expect(escort).toMatchObject({ by: '$pc.fixer_npc', grade: 1, firewall: 10 })
    // 0e0：借的兩件從「入門手槍＋客服窗」改成「入門手槍＋客服專線」（兩把武器，破損可以換）；重建正式包之前是舊的，兩種都收（新的由 0e0 的測試守）
    expect([['cs_starter_pistol_1', 'cs_support_window_1'], ['cs_starter_pistol_1', 'cs_support_hotline_1']]).toContainEqual(escort.constructs)
    expect(week4a!.requires).toEqual({ flags: ['org_week1_pick_net'] })
    expect(week4a!.success).toEqual({ set_flags: ['org_week1_net'], xp: 5 })
  })
  it('org_week1 ④：choice，「下去打」要有橋、「在旁邊看中間人打」要沒有橋（互斥），後者直接成功：設 org_week1_net、歷練點 5，敘述講內海戰鬥的重點', () => {
    expect(week4!.kind).toBe('choice')
    const opts = week4!.options as Rec[]
    expect(opts.map((o) => [o.label, o.requires])).toEqual([['下去打', { has_bridge: true }], ['在旁邊看中間人打', { has_bridge: false }]])
    expect(opts[0]!.success).toEqual({ set_flags: ['org_week1_pick_net'] })
    const watch = opts[1]!.success as Rec
    expect(watch.set_flags).toEqual(['org_week1_net'])
    expect(watch.xp).toBe(5)
    for (const w of ['感載', '餘韻', '閃斷', '同步檔位', '追蹤度', '拔線']) expect(String(watch.text)).toContain(w)
  })
  it('org_under ③：「跟她下去」要 has_deck，「守著身體」沒有條件', () => {
    const opts = nodeOf(questOf('org_under'), '3')!.options as Rec[]
    expect(opts.find((o) => o.label === '跟她下去')?.requires).toEqual({ has_deck: true })
    expect(opts.find((o) => o.label === '守著身體')?.requires).toBeUndefined()
  })
})

// ---- 正式世界：歡場出身（起始沒有甲板）、有橋，第一週 ④ ----
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game, origin: string, bridge: 'keep' | 'none'): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get<ContentEntry & { favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  // keep：不給第 6 步（橋與義體）與裝備的選擇（舊的草稿：橋照預設的橋參數，身上沒有甲板）；none：選「沒有橋」（這三種出身的建議配置）
  const cyber = bridge === 'none' ? { bridge: null, cyber: [] } : {}
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [], ...cyber } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formalGame(origin: string, bridge: 'keep' | 'none' = 'keep'): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: pack.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 7, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin, bridge)) })
  clearEvents(g)
  return g
}
/** 走到家門外的街區（④、④a 不寫 at：哪一個街區都行），第一週寫成進行中、前三點做完（繞過開頭與前三天），開第 ④ 點。 */
function openWeek4(g: Game) {
  g.commit(arrive(g.k, g.state, g.state.location.block!))
  clearEvents(g)
  const store = readStore(g.state)
  delete store.window
  delete store.intro
  store.active.org_week1 = { since: toMinutes(g.state.time), via: 'test', nodes: { 1: 'done', 2: 'done', 3: 'done' }, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）第一週寫成進行中。' } })
  g.launch(QUEST_ACTIVITY, { quest: 'org_week1', node: '4' })
  return windowView(g.k, g.state)!
}

describe.skipIf(!rebuilt)('正式世界：歡場出身（起始沒有甲板），第一週 ④（重建之後才跑）', () => {
  it('有橋：④ 只看得到「下去打」；選了之後 ④a 開戰，origin.ext.escort 帶主角一人，開戰那一則寫「{中間人}帶你潛」；主角裝著入門手槍；角色照舊沒有甲板', () => {
    const g = formalGame('pleasure')
    const pc = g.state.pc!
    expect(g.state.actors[pc]!.ext.bridge).not.toBe(null)
    expect(deckOf(g.k, g.state, pc).has).toBe(false)
    expect(openWeek4(g).options.map((o) => [o.label, o.locked])).toEqual([['下去打', null]])
    g.commit(actNode(g.k, g.state, '下去打'))
    g.launch(QUEST_ACTIVITY, { quest: 'org_week1', node: '4a' })
    expect(windowView(g.k, g.state)!.action?.locked ?? null).toBeNull()
    const rs = g.commit(actNode(g.k, g.state))
    expect(g.state.battle?.mode).toBe('net')
    const escort = battleEscortOf(g.state.battle!.origin)
    expect(escort).toMatchObject({ to: [pc], grade: 1, firewall: 10, constructs: ['cs_starter_pistol_1', 'cs_support_hotline_1'] }) // 0e0：帶潛借兩把武器（使用者裁決，拿掉客服窗）
    expect(escort!.by).toBe(g.k.content.get<ContentEntry & { name: string }>('npc', 'npc_monroe')!.name) // 歡場出身的中間人 fx_monroe 的 NPC
    expect(rs.find((x) => x.action === 'quest.act')!.outcome.summary).toContain(`${escort!.by}帶你潛，借來的構裝槽只在這一場算數。`)
    const me = Object.values(g.state.battle!.units).find((u) => u.actor === pc)!
    expect(me.weapons.map((w) => w.id)).toContain('cs_starter_pistol_1')
    expect(deckOf(g.k, g.state, pc).has).toBe(false)
  })

  it('沒有橋（建議配置）：④ 只看得到「在旁邊看中間人打」；選了直接成功，設 org_week1_net，不開戰；④a 不出現', () => {
    const g = formalGame('pleasure', 'none')
    const pc = g.state.pc!
    expect(g.state.actors[pc]!.ext.bridge).toBe(null)
    expect(openWeek4(g).options.map((o) => [o.label, o.locked])).toEqual([['在旁邊看中間人打', null]])
    const rs = g.commit(actNode(g.k, g.state, '在旁邊看中間人打'))
    expect(g.state.battle ?? null).toBeNull()
    expect(g.state.flags[storyFlag('org_week1_net')]).toBe(true)
    expect(g.state.flags[storyFlag('org_week1_pick_net')]).toBeUndefined()
    expect(rs.some((r) => r.timeline.some((b) => b.text.includes('拔線')))).toBe(true)
    expect(questUses(g.k, g.state, 'block').some((u) => u.name === '任務：第一場內海的仗：下去打')).toBe(false)
  })
})
