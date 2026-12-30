// 驗收測試：0kq-XB B 組（角色）——「說明寫了機制、實際沒生效」的八棵樹技能（使用者 2026-12-18：照建議處理；單純刪效果的改補現有能實現的替代效果）。
// 不變式（3997～4003）見 dev/work/0kq-XB.md。內容一律是正式包（engine/packs/base/pack.json）：技能、規則表、戰鬥狀態都是正式的。
//   一、偽裝（戰鬥外姿態）與入骨（被動）：戰鬥前潛行／交涉類（標籤 infiltrate）的檢定加值，委託、街區與內海的潛行都算。
//   二、派工網、人脈、人面、黑市門路：技能的 stats（away_roll、roster_cap、aux_roll、income_pct.black_market）。
//   三、頂替、說服蕾絲、超頻：內海的追蹤度與義眼超頻。
//   四、說明裡不再有「未生效」，聚光燈的內海欄沒有 pending。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BattleRun, checkParts, clone, createKernel, performAction, readyFeatures, setupBattle } from '../../src'
import type { BattleInput, BattleSetup, GameState, Kernel } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { stance } from '../../src/features/abilities'
import { incomeMult } from '../../src/core/rules/income'
import { makeGame, makeState, fixDice, laceUnit, netAvatar } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'
import { listOf, packContent } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

const PACK = { id: 'base', content: structuredClone(packContent()) } as never
const rules = { id: 'rules', content: RULES_PACK.content } as never

const equipFor = (ids: string[], tiers: Record<string, number> = {}) => ({ abilities: { xp: 0, learned: ids, equipped: ids, spent: {}, tiers } })

function rig(ids: string[], extra: Rec = {}) {
  const { game } = makeGame({
    features: allFeatures(), content: [rules, PACK],
    pc: { attrs: { body: 12, charm: 12, reflex: 12, intellect: 12, resolve: 12 }, skills: { stealth: 2, perform: 2, negotiate: 2 }, ext: equipFor(ids, { socialite: 5, fixer: 5 }) },
    patch: { time: { day: 3, hour: 10, minute: 0 }, ...extra } as never,
  })
  return game
}
type G = ReturnType<typeof rig>
const AB = new Map(listOf('ability').map((a) => [a.id as string, a]))
const sum = (parts: Array<{ value: number }>): number => parts.reduce((s, p) => s + p.value, 0)

describe('0kq-XB 一：偽裝與入骨（戰鬥前的滲透）', () => {
  const DISGUISE = 'sk_socialite_disguise'
  const DEEP = 'sk_socialite_deep_in_role'
  const TAGS = { commission: ['commission', 'infiltrate', 'stealth'], explore: ['explore', 'sneak', 'infiltrate'], net: ['netrun', 'sneak', 'infiltrate'], talk: ['commission', 'infiltrate', 'talk'], plain: ['commission', 'combat'] }
  const roll = (g: G, tags: string[], skill = 'stealth') => checkParts(g.k.stats, g.state, 'pc', { attr: 'reflex' as never, skill, tags })
  /** 技能（偽裝、入骨）加的那幾筆；基本功自己的一筆（隱匿等）不算 */
  const skillPart = (g: G, tags: string[], skill = 'stealth') => roll(g, tags, skill).filter((p) => p.label === '偽裝' || p.label === '入骨')

  it('資料：偽裝的 meat.out 是 infiltrate +2（不限基本功）；入骨的 out_mods 是 infiltrate +4；說明寫的就是這個', () => {
    expect(AB.get(DISGUISE)!.meat).toMatchObject({ out: { check: { tags: ['infiltrate'], value: 2 } } })
    expect(AB.get(DISGUISE)!.meat.out.check.skill).toBeUndefined()
    expect(AB.get(DEEP)!.meat.out_mods).toEqual([{ tags: ['infiltrate'], value: 4 }])
    expect(AB.get(DISGUISE)!.text).toBe('戰鬥之前的滲透：冒充一個身分過門禁與盤問，潛行與交涉的檢定 +2。開打時還開著的話，你在第一回合的第一次攻擊命中 +2。')
    expect(AB.get(DEEP)!.text).toBe('開打前潛行與交涉的檢定 +4（委託、街區與內海的潛行都算）；第一回合迴避 +2。')
    expect(AB.get(DEEP)!.net.mods).toEqual([{ kind: 'save', value: 2, tags_any: ['perform', 'negotiate', 'seduce', 'tease'] }])   // 內海的戰鬥欄（seduce：說服蕾絲用誘惑的那一支）
  })
  it('偽裝：沒開沒有；開了之後委託的潛行與交涉、街區的潛行、內海的潛行都 +2（標籤上有 infiltrate 才算）；關掉就沒了', () => {
    const g = rig([DISGUISE])
    for (const tags of [TAGS.commission, TAGS.explore, TAGS.net, TAGS.talk]) expect(sum(skillPart(g, tags)), tags.join()).toBe(0)
    g.commit(stance(g.k, g.state, 'pc', DISGUISE))
    for (const tags of [TAGS.commission, TAGS.explore, TAGS.net]) expect(skillPart(g, tags), tags.join()).toEqual([{ label: '偽裝', value: 2, source: 'skill' }])
    // 交涉走的是談話那一支（基本功是交涉、誘惑），標籤一樣有 infiltrate，所以不分基本功都算
    expect(skillPart(g, TAGS.talk, 'negotiate')).toEqual([{ label: '偽裝', value: 2, source: 'skill' }])
    expect(skillPart(g, TAGS.talk, 'seduce')).toEqual([{ label: '偽裝', value: 2, source: 'skill' }])
    // 沒有 infiltrate 的檢定不算
    expect(sum(skillPart(g, TAGS.plain))).toBe(0)
    g.commit(stance(g.k, g.state, 'pc', DISGUISE))
    expect(sum(skillPart(g, TAGS.commission))).toBe(0)
  })
  it('入骨：裝著就 +4（不用開關）；沒裝沒有；和偽裝疊起來是 +6', () => {
    const only = rig([DEEP])
    expect(skillPart(only, TAGS.commission)).toEqual([{ label: '入骨', value: 4, source: 'skill' }])
    expect(skillPart(only, TAGS.net)).toEqual([{ label: '入骨', value: 4, source: 'skill' }])
    expect(sum(skillPart(only, TAGS.plain))).toBe(0)
    expect(sum(skillPart(rig([]), TAGS.commission))).toBe(0)
    const both = rig([DISGUISE, DEEP])
    both.commit(stance(both.k, both.state, 'pc', DISGUISE))
    expect(sum(skillPart(both, TAGS.commission))).toBe(6)
    expect(sum(skillPart(both, TAGS.explore))).toBe(6)
  })
  it('委託、街區、內海的潛行檢定真的帶 infiltrate 標籤（偽裝與入骨靠它）', () => {
    const src = (p: string): string => readFileSync(fileURLToPath(new URL(`../../src/features/${p}`, import.meta.url)), 'utf8')
    expect(src('commission/run.ts')).toContain("'infiltrate'")
    expect(src('explore/contact.ts')).toContain("'infiltrate'")
    expect(src('netrun/rounds.ts')).toContain("'infiltrate'")
  })
  it('戰鬥中不算（戰鬥外的修正只在戰鬥外問）', () => {
    const g = rig([DEEP])
    expect(sum(skillPart(g, TAGS.commission))).toBe(4)
    g.state.battle = {} as never
    expect(sum(skillPart(g, TAGS.commission))).toBe(0)
  })
})

describe('0kq-XB 二：派工網、人脈、人面、黑市門路（技能的 stats）', () => {
  const stat = (g: G, id: string): number => g.k.stats.stat(g.state, 'pc', id)
  it('資料：四個技能的 stats 與說明', () => {
    expect(AB.get('sk_fixer_dispatch_net')).toMatchObject({ stats: [{ stat: 'away_roll', amount: 2 }], daily: { text: '派工的擲骰 +2。' } })
    expect(AB.get('sk_fixer_connections')).toMatchObject({ stats: [{ stat: 'roster_cap', amount: 2 }], daily: { text: '名冊的容量 +2。' } })
    expect(AB.get('sk_fixer_face')).toMatchObject({ stats: [{ stat: 'aux_roll', amount: 1 }] })
    expect(AB.get('sk_fixer_black_market')).toMatchObject({ stats: [{ stat: 'income_pct.black_market', amount: 10 }], daily: { text: '在黑市賣東西的收入 +10%。' } })
  })
  it('派工網：派工的擲骰（away_roll）0 → 2，沒裝是 0', () => {
    expect(stat(rig([]), 'away_roll')).toBe(0)
    expect(stat(rig(['sk_fixer_dispatch_net']), 'away_roll')).toBe(2)
  })
  it('人脈：名冊容量（roster_cap）多 2', () => {
    const base = stat(rig([]), 'roster_cap')
    expect(stat(rig(['sk_fixer_connections']), 'roster_cap')).toBe(base + 2)
  })
  it('人面：輔助面的擲骰（aux_roll）+1；名冊容量照舊讀人面的階數', () => {
    expect(stat(rig([]), 'aux_roll')).toBe(0)
    expect(stat(rig(['sk_fixer_face']), 'aux_roll')).toBe(1)
  })
  it('黑市門路：黑市賣東西的收入 +10%（income_pct.black_market），一般的店不算；乘在收入上是 ×1.1', () => {
    const g = rig(['sk_fixer_black_market'])
    expect(stat(g, 'income_pct.black_market')).toBe(10)
    expect(stat(g, 'income_pct.trade')).toBe(0)
    expect(incomeMult(g.k.stats, g.state, 'pc', ['trade', 'black_market', 'black_market'])).toBeCloseTo(1.1, 5)
    expect(incomeMult(g.k.stats, g.state, 'pc', ['trade', 'shop'])).toBe(1)
    expect(stat(rig([]), 'income_pct.black_market')).toBe(0)
  })
})

// ===================================================================================================================
// 三、內海與現實的戰鬥：頂替、說服蕾絲、超頻
// ===================================================================================================================

type Rec2 = Record<string, any>
const NET_EXT = () => ({ net: { sync: 'standard', sync_max: 'full', broken: [] as string[] }, deck: { grade: 2, firewall: 12, slots: [] as string[], constructs: [] as unknown[] } })
const avatar = (i: number, ids: string[], o: Rec2 = {}) =>
  netAvatar(i, 1, { ap: { now: 20, max: 20, regen: 3 }, skills: { interface: 4, composure: 2, seduce: 2, negotiate: 2, perform: 2 }, ext: { abilities: { equipped: ids, tiers: { socialite: 5 } }, ...NET_EXT() }, ...o } as never)
const lace = (rank: 'minion' | 'elite' = 'minion', o: Rec2 = {}) => laceUnit(rank, 1, { evade: 0, ap: { now: 0, max: 0, regen: 0 }, ext: NET_EXT(), ...o } as never)
const pink = (o: Rec2 = {}) => lace('elite', { tags: ['lace', 'lace:pink', 'persona'], name: '粉蕾絲', ...o })
const netSetup = (allies: unknown[], foes: unknown[], trace = 20): BattleSetup =>
  ({ mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map((u) => ({ from: 'unit', unit: u as Rec2 })), foes: foes.map((u) => ({ from: 'unit', unit: u as Rec2 })), field: { trace }, origin: { escapable: true } }) as BattleSetup

function world(setup: BattleSetup) {
  const k: Kernel = createKernel(allFeatures())
  k.content.loadPack(rules)
  k.content.loadPack(PACK)
  readyFeatures(k)
  const state: GameState = makeState()
  const battle = clone(setupBattle(k, state, setup).battle)
  state.battle = battle
  return { k, state, battle, run: (d?: number[]) => (d ? fixDice(new BattleRun(k, state, battle), d) : new BattleRun(k, state, battle)), a: (i: number) => battle.units[`a${i}`]!, f: (i: number) => battle.units[`f${i}`]! }
}
type W = ReturnType<typeof world>
const FILL = Array(300).fill(3)
function doAct(w: W, who: string, input: BattleInput, dice: number[] = []): void {
  const run = w.run([...dice, ...FILL])
  const def = w.k.battle.getAction(input.action)!
  expect(def, input.action).toBeDefined()
  w.battle.turn = w.battle.order.indexOf(who)
  const u = w.battle.units[who]!
  u.ap.now = u.ap.max
  u.control = 'player'
  performAction(run, run.unit(who), def, input.target ?? null, input)
  run.settle()
}
const round = (w: W, n: number): void => {
  w.battle.round = n
  w.k.battle.emit('round.start', { run: w.run(), round: n } as never)
}
const traceOf = (w: W): number => w.battle.field.trace as number
const SIG = 'sk_socialite_in_character'

describe('0kq-XB 三：頂替（內海）：追蹤度 −10，這場戰鬥每回合追蹤度再少 1', () => {
  const S = 'sk_socialite_stand_in_for'
  it('資料與說明', () => {
    expect(AB.get(S)!.net).toEqual({ target: 'none', do: [{ op: 'net.trace', amount: -10 }, { op: 'buff', who: 'self', id: 'stand_in_admin', name: '管理員的身分', turns: 1, until: 'battle_end', mods: [{ kind: 'trace_round', value: -1 }] }] })
    expect(AB.get(S)!.text).toContain('追蹤度 −10，到這場戰鬥結束前每回合追蹤度再少 1。')
    expect(String(AB.get(S)!.text)).not.toMatch(/閘門|看穿|未生效/)
  })
  it('用出：追蹤度 −10；之後每一輪追蹤度從 +3 變 +2（沒用的對照組照舊 +3）；到戰鬥結束都有', () => {
    const w = world(netSetup([avatar(1, [SIG, S])], [lace()], 30))
    const ctl = world(netSetup([avatar(1, [SIG])], [lace()], 30))
    round(ctl, 2)
    const per = traceOf(ctl) - 30
    expect(per).toBeGreaterThan(1)   // 對照組：基本的每輪追蹤度
    doAct(w, 'a1', { action: S })
    expect(traceOf(w)).toBe(20)
    expect((w.a(1).ext as Rec2).abilities.buffs.map((b: Rec2) => b.id)).toContain('stand_in_admin')
    round(w, 2)
    expect(traceOf(w) - 20).toBe(per - 1)
    round(w, 3)
    round(w, 4)
    expect(traceOf(w) - 20).toBe(3 * (per - 1))
  })
})

describe('0kq-XB 三：說服蕾絲（內海）：成功失去下一回合、追蹤度 −5', () => {
  const P = 'sk_socialite_persuade_lace'
  it('資料與說明', () => {
    for (const c of AB.get(P)!.net.choose) expect(c.do.at(-1)).toEqual({ op: 'net.trace', amount: -5, if: 'ok' })
    expect(AB.get(P)!.text).toBe('內海：對距離 3 以內一隻有人格的蕾絲擲誘惑或交涉，對 10＋它的等級×2（精英再 +2，首領再 +4，黑蕾絲再 +6）。成功的話它失去下一回合，追蹤度 −5。')
  })
  it('成功（誘惑、交涉都一樣）：它失去下一回合，追蹤度 −5；失敗：什麼都沒有，追蹤度不變', () => {
    for (const how of ['seduce', 'negotiate']) {
      const ok = world(netSetup([avatar(1, [SIG, P])], [pink()], 30))
      doAct(ok, 'a1', { action: P, target: { unit: 'f1' }, pick: { how } }, [20])
      expect(ok.f(1).statuses.map((s) => s.id), how).toContain('lose_turn')
      expect(traceOf(ok), how).toBe(25)
      const bad = world(netSetup([avatar(1, [SIG, P])], [pink()], 30))
      doAct(bad, 'a1', { action: P, target: { unit: 'f1' }, pick: { how } }, [1])
      expect(bad.f(1).statuses.map((s) => s.id), how).not.toContain('lose_turn')
      expect(traceOf(bad), how).toBe(30)
    }
  })
})

describe('0kq-XB 三：超頻（現實）：義眼超頻也有 +2 命中，用一次攻擊就沒了', () => {
  const O = 'sk_medic_overclock'
  const meat = (implants: Rec2[]) => {
    const a = arena(duel([one({ weapon: 'pistol', implants, ap: { now: 20, max: 20, regen: 3 } } as never), one({ weapon: 'pistol' }, 2)], [foe('minion', { weapon: 'knife', ap: { now: 0, max: 0, regen: 0 } })]), allFeatures(), (k) => { k.content.loadPack(rules); k.content.loadPack(PACK); readyFeatures(k) })
    return a
  }
  const cast = (a: ReturnType<typeof meat>): void => void a.run().effects(AB.get(O)!.meat.do, { user: a.ally(1), target: { unit: 'a1' }, source: { kind: 'ability', id: O, name: '超頻' } } as never)
  const hit = (a: ReturnType<typeof meat>): number => { const r = a.run(); return sum(r.mods('hit', r.unit('a1'), r.unit('f1'))) }
  it('資料與說明：boost_eye 命中 +2、到他下一回合結束；說明三種義體', () => {
    const st = ((RULES_PACK.content as Rec2).battle_status as Rec2[]).find((s) => s.id === 'boost_eye')!
    expect(st).toMatchObject({ mods: { hit: 2 }, until: 'own_turn_end', turns: 1, kind: 'buff' })
    expect(AB.get(O)!.text).toContain('義肢、智慧槍或義眼：他下一次攻擊命中 +2。')
    expect(String(AB.get(O)!.text)).not.toMatch(/遮蔽|未生效/)
  })
  it('有義眼：超頻之後命中 +2（狀態 boost_eye）；打出一次攻擊後狀態拿掉、命中回到 0', () => {
    const a = meat([{ kind: 'eye', name: '義眼' }])
    expect(hit(a)).toBe(0)
    cast(a)
    expect(a.ally(1).statuses.map((s) => s.id)).toEqual(['boost_eye'])
    expect(hit(a)).toBe(2)
    a.run([10, 1, 1, 1, ...FILL]).attack(a.ally(1), a.foe(1))
    expect(a.ally(1).statuses.map((s) => s.id)).toEqual([])
    expect(hit(a)).toBe(0)
  })
  it('義肢照舊 boost_limb +2；沒有對應狀態的（例如腦機）退回 boost_generic，沒有數字', () => {
    const limb = meat([{ kind: 'limb', name: '義肢' }])
    cast(limb)
    expect(limb.ally(1).statuses.map((s) => s.id)).toEqual(['boost_limb'])
    expect(hit(limb)).toBe(2)
    const odd = meat([{ kind: 'brain', name: '腦機' }])
    cast(odd)
    expect(odd.ally(1).statuses.map((s) => s.id)).toEqual(['boost_generic'])
    expect(hit(odd)).toBe(0)
  })
})

describe('0kq-XB 四：說明裡沒有「未生效」；聚光燈的內海欄沒有 pending', () => {
  it('八棵樹的技能：任何一欄的字裡都沒有「未生效」', () => {
    expect(JSON.stringify([...AB.values()])).not.toContain('未生效')
  })
  it('聚光燈（主播）內海欄只剩一句說明，沒有 pending', () => {
    const sp = AB.get('sk_streamer_spotlight')!
    expect(sp.net).toEqual({ text: expect.any(String) })
    expect(JSON.stringify(sp)).not.toContain('pending')
  })
  it('八棵樹的技能 216 個、黑市門路沒有被刪掉效果以外的東西（仍是被動、後層、3 階）', () => {
    expect([...AB.values()].filter((a) => !(a as { enemy?: boolean }).enemy).length).toBe(216)
    expect(AB.get('sk_fixer_black_market')).toMatchObject({ kind: 'passive', layer: 'back', tier: 2, cap: 3 })
  })
})
