// v0.1.9 H10-1。不變式 5177：內海的自動戰鬥看追蹤度（COMBAT_SYSTEM 第 10 節「自動戰鬥」）。
//   我方代打：會加追蹤度的管理行動，檢定沒過也還在第一個門檻（30）底下才做；過了第二個門檻（60）就擦痕跡（擦了平均划算才擦），到了定位門檻（90）一定擦。
//   敵方、被操控的人、沒有追蹤度的場地照原本的打法。
// 單位直接給（from: 'unit'），內容是測試自帶的最小假資料。
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack } from '../../src'
import { BattleRun, aiStep, clone, createKernel, readyFeatures, setupBattle } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { netcombatFeature } from '../../src/features/netcombat'
import { fixDice, laceUnit, makeState, netAvatar } from '../../src/testkit'

type Rec = Record<string, unknown>
const PACK = { id: 'h10_test', content: {
  battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '停用。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
  skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }, { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }, { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' }],
  construct: [{ id: 'cs_blur', class: 'hack', name: '改寫器', grade: 1, legal: 'banned', admin: { rewrite: {} } }],
} } as unknown as ContentPack

const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const NET = { sync: 'standard', sync_max: 'full', broken: [] as string[], admin: 2 }
const DECK = { grade: 2, firewall: 12, slots: [], constructs: [{ id: 'cs_blur', class: 'hack', grade: 1 }] }
const SMART = { attrs: { intellect: 20, resolve: 14, reflex: 14, body: 10, tech: 10, charm: 10 }, skills: { interface: 5 } }
const runner = (o: Rec = {}) => netAvatar(1, 1, { weapons: [], tags: ['netrunner', 'admin'], pools: { ram: { now: 10, max: 10, regen: 2 } }, ext: { net: NET, deck: DECK }, ...SMART, ...o } as never)
const lace = (o: Rec = {}) => laceUnit('minion', 1, { weapons: [], ext: { net: NET, deck: DECK }, ...o } as never)

/** 開一場，追蹤度 trace（undefined 是沒有追蹤度的場地）；敵人站在掩體後面、我方那一格沒有遮蔽，造牆、拆牆、標記、改寫地形都有理由做 */
function arena(trace: number | undefined, o: { me?: Rec; foe?: Rec; dc?: number; located?: number } = {}) {
  const k = createKernel([deckFeature, netcombatFeature, combatFeature])
  k.content.loadPack(PACK)
  readyFeatures(k)
  const state = makeState()
  const battle = clone(setupBattle(k, state, {
    mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [2, 2, 2, 2] }, allies: [raw(runner(o.me))], foes: [raw(lace(o.foe))],
    ...(trace === undefined ? {} : { field: { trace } }), origin: { escapable: true, ext: { net: { dc: o.dc ?? 10 } } },
  } as BattleSetup).battle)
  if (o.located !== undefined) battle.field.located = o.located
  state.battle = battle
  const run = new BattleRun(k, state, battle)
  const me = battle.units.a1!
  const foe = battle.units.f1!
  battle.turn = battle.order.indexOf(me.id)
  me.ap.now = me.ap.max
  const score = (id: string, u: BattleUnit = me, t: BattleUnit = foe) => k.battle.getAction(id)!.aiScore!(run, u, t)
  /** 讓他自己走一步（檢定都過），回傳這一步做了哪個管理行動 */
  const step = (): string | undefined => {
    const n = run.beats.length
    aiStep(fixDice(run, Array(80).fill(20)), me)
    return run.beats.slice(n).find((b) => b.tag === 'admin')?.data?.admin as string | undefined
  }
  return { k, run, battle, me, foe, score, step }
}
const LOUD = ['adm_wall', 'adm_breach', 'adm_mark', 'adm_rewrite'] as const

describe('v0.1.9 H10 自動戰鬥看追蹤度', () => {
  it('追蹤度過了第二個門檻：先擦痕跡，不做會加追蹤度的管理行動；擦到門檻以下就停', () => {
    const a = arena(63)
    for (const id of LOUD) expect(a.score(id), id).toBeNull()
    expect(a.step()).toBe('wipe')
    expect(a.battle.field.trace).toBe(59)
    expect(a.score('adm_wipe')).toBeNull()
    const b = arena(80)
    expect([b.step(), b.step()]).toEqual(['wipe', 'wipe'])
    expect(b.battle.field.trace).toBe(72)
    expect(b.step()).toBeUndefined() // 一回合兩次用完了
  })

  it('RAM 不夠、沒有主控：不擦；介面太差（擦了多半倒賠）也不擦，但倒數已經開始時一定試', () => {
    const poor = arena(70, { me: { pools: { ram: { now: 0, max: 10, regen: 2 } } } })
    expect(poor.step()).toBeUndefined()
    expect(poor.battle.field.trace).toBe(70)
    const plain = arena(70, { me: { tags: ['netrunner'] } })
    expect(plain.step()).toBeUndefined()
    const bad = { dc: 24 }
    expect(arena(70, bad).score('adm_wipe')).toBeNull()
    expect(arena(92, { ...bad, located: 2 }).score('adm_wipe')).toBeGreaterThan(0)
  })

  it('平常：檢定沒過也不會碰到第一個門檻才做會加追蹤度的；改寫地形不擲檢定，只看 +1', () => {
    const low = arena(20)
    for (const id of LOUD) expect(low.score(id), id).toBeGreaterThan(0)
    expect(low.score('adm_wipe')).toBeNull()
    const near = arena(25) // 25 ＋ 1 ＋ 5 = 31
    for (const id of ['adm_wall', 'adm_breach', 'adm_mark']) expect(near.score(id), id).toBeNull()
    expect(near.score('adm_rewrite')).toBeGreaterThan(0)
    expect(arena(29).score('adm_rewrite')).toBeNull()
  })

  it('敵方、被操控的人、沒有追蹤度的場地：照原本的打法，也不會去擦', () => {
    const a = arena(80)
    const quiet = arena(undefined)
    a.battle.cover.foe[0]!.level = 0
    const foe = LOUD.map((id) => a.score(id, a.foe, a.me))
    const puppet = arena(80)
    puppet.me.puppet = { control: 'ai' }
    for (const id of LOUD) {
      expect(quiet.score(id), id).toBeGreaterThan(0)
      expect(puppet.score(id), id).toBe(quiet.score(id))
    }
    expect(foe).toEqual([3, null, 1.5, 2])
    expect(a.score('adm_wipe', a.foe, a.me)).toBeNull()
    expect(puppet.score('adm_wipe')).toBeNull()
    expect(quiet.score('adm_wipe')).toBeNull()
  })
})
