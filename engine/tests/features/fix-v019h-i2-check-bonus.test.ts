// v0.1.9-hotfix I2 第二輪：寫了檢定加值的技能與共鳴，真的擲檢定時要加得到（戰鬥內、戰鬥外、夥伴、預覽同一個數字），而且同一次只加一次。
// 內容是正式包（packs/base/pack.json）加規則表；技能、共鳴、特質、裝備的資料都是正式的。
import { describe, expect, it } from 'vitest'
import { BattleRun, checkParts, clone, createKernel, performAction, prepareAction, readyFeatures, setupBattle } from '../../src'
import type { BattleInput, BattleSetup, CheckRoll, GameState, Kernel } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { TREE_XP } from '../../src/features/abilities/types'
import { aidDraft, aidQuote } from '../../src/features/medical'
import { fixDice, laceUnit, makeActor, makeGame, makeState, netAvatar } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'
import { listOf, packContent } from '../helpers/0cs-pack'

type Rec = Record<string, any>
const PACK = { id: 'base', content: structuredClone(packContent()) } as never
const rules = { id: 'rules', content: RULES_PACK.content } as never

const SOC = 'sk_socialite_in_character'
const ACTOR = 'sk_socialite_good_actor'
const DEEP = 'sk_socialite_deep_in_role'
const READ = 'sk_socialite_read_people'
const MED = 'sk_medic_scalpel'
const NET = 'sk_netrunner_master'
const SOOTHE = 'sk_idol_soothe'
const LURE = 'sk_socialite_persuade_lace'
/** 樹階照累計花的歷練點算：開到第 n 階要花多少。 */
const spentFor = (tier: number): number => TREE_XP[tier - 1]!

const equipped = (ids: string[], tiers: Rec = {}): Rec => ({ abilities: { xp: 0, learned: ids, equipped: ids, spent: Object.fromEntries(Object.entries(tiers).map(([p, t]) => [p, spentFor(t as number)])), tiers } })
const SKILLS = { seduce: 2, perform: 2, negotiate: 2, medicine: 2, interface: 2, stealth: 2 }

function rig(ids: string[], tiers: Rec = {}, extra: Rec = {}, mates: unknown[] = []) {
  return makeGame({
    features: allFeatures(), content: [rules, PACK], actors: mates as never,
    pc: { attrs: { body: 12, charm: 12, reflex: 12, intellect: 12, resolve: 12, tech: 12 }, skills: SKILLS, ext: equipped(ids, tiers) },
    patch: { time: { day: 3, hour: 10, minute: 0 }, ...extra } as never,
  }).game
}
type G = ReturnType<typeof rig>
const ATTR: Rec = { seduce: 'charm', perform: 'charm', negotiate: 'charm', medicine: 'tech', interface: 'intellect', stealth: 'reflex' }
/** 戰鬥外的一次檢定：技能與共鳴加的那幾筆（屬性與基本功自己的不算）。 */
const outside = (g: G, skill: string, actor = 'pc', tags: string[] = []): Array<[string, number]> =>
  checkParts(g.k.stats, g.state, actor, { attr: ATTR[skill], skill, tags }).filter((p) => p.source === 'skill' && p.label !== g.k.stats.skillName(skill)).map((p) => [p.label, p.value])

// ---- 戰鬥 ----

const NET_EXT = () => ({ net: { sync: 'standard', sync_max: 'full', broken: [] as string[] }, deck: { grade: 2, firewall: 12, slots: [] as string[], constructs: [] as unknown[] } })
function world(setup: BattleSetup) {
  const k: Kernel = createKernel(allFeatures())
  k.content.loadPack(rules)
  k.content.loadPack(PACK)
  readyFeatures(k)
  const state: GameState = makeState()
  const battle = clone(setupBattle(k, state, setup).battle)
  state.battle = battle
  return { k, state, battle }
}
/** 真的用一個行動，回傳擲出來的那一次檢定裡，技能與共鳴加的那幾筆。 */
function rolled(w: ReturnType<typeof world>, input: BattleInput): Array<[string, number]> {
  const run = fixDice(new BattleRun(w.k, w.state, w.battle), [15, ...Array(300).fill(3)])
  const say = run.say.bind(run)
  const rolls: CheckRoll[] = []
  run.say = ((...a: Parameters<typeof say>) => { if (a[4]) rolls.push(a[4] as CheckRoll); return say(...a) }) as typeof run.say
  w.battle.turn = w.battle.order.indexOf('a1')
  const u = w.battle.units.a1!
  u.ap.now = u.ap.max
  u.control = 'player'
  performAction(run, run.unit('a1'), w.k.battle.getAction(input.action)!, input.target ?? null, input)
  const r = rolls.find((x) => x.skill && x.skill in ATTR)
  expect(r, `${input.action} 要擲一次檢定`).toBeDefined()
  return r!.parts.filter((p) => p.source === 'skill' && p.label !== w.k.stats.skillName(r!.skill!)).map((p) => [p.label, p.value])
}
const net = (ids: string[], tiers: Rec) => world({
  mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, field: { trace: 20 }, origin: { escapable: true },
  allies: [{ from: 'unit', unit: netAvatar(0, 1, { ap: { now: 20, max: 20, regen: 3 }, pools: { ram: { now: 9, max: 9, regen: 1 } }, skills: SKILLS, ext: { abilities: { equipped: ids, tiers }, ...NET_EXT() } } as never) as unknown as Rec }],
  foes: [{ from: 'unit', unit: laceUnit('elite', 1, { evade: 0, tags: ['lace', 'lace:pink', 'persona'], ap: { now: 0, max: 0, regen: 0 }, ext: NET_EXT() } as never) as unknown as Rec }],
} as unknown as BattleSetup)
const meat = (ids: string[], tiers: Rec, foeRank: 'minion' | 'elite' = 'elite', foeExt: Rec = {}) => {
  const a = arena(duel([one({ skills: SKILLS, ap: { now: 20, max: 20, regen: 3 }, ext: { abilities: { equipped: ids, tiers } } } as never)], [foe(foeRank, { ap: { now: 0, max: 0, regen: 0 }, load: { now: 0, max: 20 }, ...foeExt } as never)]), allFeatures(), (k) => { k.content.loadPack(rules); k.content.loadPack(PACK); readyFeatures(k) })
  a.state.battle = a.battle
  return a as unknown as ReturnType<typeof world>
}

describe('不變式 5193：說明寫「某某檢定 +N」的技能與共鳴，戰鬥外擲那一項基本功時加得到', () => {
  it('名媛 1 階共鳴：誘惑與表演 +2，交涉不加；沒裝招牌不加', () => {
    const g = rig([SOC], { socialite: 1 })
    expect(outside(g, 'seduce')).toEqual([['名媛：入戲', 2]])
    expect(outside(g, 'perform')).toEqual([['名媛：入戲', 2]])
    expect(outside(g, 'negotiate')).toEqual([])
    expect(outside(rig([], { socialite: 5 }), 'seduce')).toEqual([])
  })
  it('演技派：表演 +2，誘惑不加', () => {
    const g = rig([ACTOR])
    expect(outside(g, 'perform')).toEqual([['演技派', 2]])
    expect(outside(g, 'seduce')).toEqual([])
  })
  it('改造師 3 階共鳴：醫療 +2；只開到 2 階不加', () => {
    expect(outside(rig([MED], { medic: 3 }), 'medicine')).toEqual([['改造師：手術刀', 2]])
    expect(outside(rig([MED], { medic: 2 }), 'medicine')).toEqual([])
  })
  it('潛網者 1 階共鳴：介面 +2', () => {
    expect(outside(rig([NET], { netrunner: 1 }), 'interface')).toEqual([['主控', 2]])
  })
  it('夥伴照自己的路數與階數算，主角的不算到他身上', () => {
    const mate = (tier: number) => rig([SOC, ACTOR], { socialite: 1 }, {}, [makeActor({ id: 'npc_mate', role: 'companion', name: '阿渡', attrs: { tech: 12 }, skills: SKILLS, ext: { paths: [{ path: 'medic', slot: 'main', tier }] } } as never)])
    const g = mate(3)
    expect(outside(g, 'medicine', 'npc_mate')).toEqual([['改造師：手術刀', 2]])
    expect(outside(g, 'perform', 'npc_mate')).toEqual([])
    expect(outside(g, 'medicine')).toEqual([])
    expect(outside(mate(2), 'medicine', 'npc_mate')).toEqual([])
  })
  it('預覽、檢定卡與真的擲是同一份加值：自由行動（街頭表演）與急救', () => {
    const g = rig([SOC, ACTOR, MED], { socialite: 1, medic: 3 })
    const busk = prepareAction(g.k, g.state, { kind: 'busk', text: '唱一首歌。' } as never)
    expect(busk.roll.parts.filter((p) => ['名媛：入戲', '演技派'].includes(p.label)).map((p) => p.value)).toEqual([2, 2])
    g.state.actors.pc!.hp = 1
    const o = { by: 'pc', target: 'pc' } as never
    const quote = aidQuote(g.k, g.state, o) as Rec
    const line = (x: unknown): number => [...JSON.stringify(x).matchAll(/"label":"改造師：手術刀","value":2/g)].length
    expect(quote).toBeTruthy()
    expect(line(quote.parts)).toBe(1)
    const draft = aidDraft(g.k, g.state, o)
    expect((draft.timeline ?? []).filter((b) => b.roll).map((b) => line(b.roll!.parts))).toEqual([1])
  })
})

describe('不變式 5194：同一次檢定同一個來源只加一次；戰鬥裡由戰鬥的修正管', () => {
  it('戰鬥中，戰鬥外的那一份不算', () => {
    const w = meat([SOC, ACTOR], { socialite: 1 })
    w.state.actors.pc!.ext = equipped([SOC, ACTOR], { socialite: 1 }) as never
    expect(checkParts(w.k.stats, w.state, 'pc', { attr: 'charm', skill: 'perform', tags: [] }).filter((p) => ['名媛：入戲', '演技派'].includes(p.label))).toEqual([])
  })
  it('現實：誘惑攻擊照舊 +2，只有一筆', () => {
    expect(rolled(meat([SOC], { socialite: 1 }), { action: `${SOC}.tease`, target: { unit: 'f1' } } as never)).toEqual([['名媛：入戲', 2]])
  })
  it('內海：安撫（表演）吃得到名媛共鳴、演技派與入骨的內海欄', () => {
    const got = rolled(net([SOC, ACTOR, DEEP, SOOTHE], { socialite: 1, idol: 2 }), { action: SOOTHE, target: { unit: 'f1' } } as never)
    expect(Object.fromEntries(got)).toEqual({ '名媛：入戲': 2, 演技派: 1, 入骨: 2 })
    expect(got.length).toBe(3)
  })
  it('內海：說服蕾絲用誘惑吃得到共鳴與入骨；用交涉只吃入骨', () => {
    const ids = [SOC, DEEP, LURE]
    expect(Object.fromEntries(rolled(net(ids, { socialite: 1 }), { action: LURE, target: { unit: 'f1' }, pick: { how: 'seduce' } } as never))).toEqual({ '名媛：入戲': 2, 入骨: 2 })
    expect(Object.fromEntries(rolled(net(ids, { socialite: 1 }), { action: LURE, target: { unit: 'f1' }, pick: { how: 'negotiate' } } as never))).toEqual({ 入骨: 2 })
  })
  it('現實：讀人第一回合的交涉 +2，勸降與有話好好說也算', () => {
    expect(rolled(meat([READ, 'sk_fixer_lets_talk'], {}), { action: 'sk_fixer_lets_talk', target: { unit: 'f1' } } as never)).toEqual([['讀人', 2]])
    expect(rolled(meat([READ, 'sk_fixer_talk_down'], {}, 'minion', { hp: { now: 1, max: 20 } }), { action: 'sk_fixer_talk_down', target: { unit: 'f1' } } as never)).toEqual([['讀人', 2]])
  })
})

describe('不變式 5195：共鳴的 out_mods 載入時查格式', () => {
  const load = (part: Rec): void => {
    const k = createKernel(allFeatures())
    const path = clone(listOf('path').find((p) => p.id === 'medic')!) as Rec
    Object.assign(path.resonance[2], part)
    k.content.loadPack({ id: 'x', content: { path: [path] } } as never)
  }
  it('每一筆要有 tags 或 skill，加多少不能是 0；內海那一份不收', () => {
    expect(() => load({ effect: { out_mods: [{ skill: 'medicine', value: 2 }] } })).not.toThrow()
    expect(() => load({ effect: { out_mods: [{ value: 2 }] } })).toThrow(/resonance\[2\]\.effect\.out_mods\[0\]/)
    expect(() => load({ effect: { out_mods: [{ skill: 'medicine', value: 0 }] } })).toThrow(/不能是 0/)
    expect(() => load({ net: { out_mods: [{ skill: 'medicine', value: 2 }] } })).toThrow(/net\.out_mods 在內海沒有意義/)
  })
})
