// 不變式 3914～3921。
// 驗收測試：dev/work/0km-plan.md 2 G11、3.24（急救凝膠、鎖橋器、醫療包）、3.27（鑰匙過閘門、防掃描、諦聽）、5.1 W12 列、附錄 D（道具列）；docs/log/DECISIONS.md 2026-12-18（工具先做）。工單 0km-W12（引擎部分）。
// 一、道具的用法分層：use 本身＋use.meat／use.net 覆蓋（useOf）；對別人用的條件 use.needs（諦聽打給失去回合的人，掛 listened：豁免 −4）。
// 二、一包可以用幾次（item.uses）：戰鬥中每用一次記一劑，用滿一包才少一包；戰後把劑數寫回背包的計數器（醫療包 kit_use:<id>、其餘 use:<id>）。
// 三、戴著的飾品與背包的工具的戰鬥動作 gear_use（item.battle_use）：項圈一場一次、掃描器每回合一次 0 點行動點。
// 四、急救凝膠的 treat：戰鬥結束時傷口算處理過（共用狀況 treated），之後又受傷的不算。
// 五、鎖橋器的 on_subdue：制伏時對被制伏的人做的效果（bridge_off），束帶與鎖橋器都有時可以選用哪一個；bridge_off 擋要走橋的快駭。
// 六、紙鶴（it_scout_drone_paper_crane_2）：資料本來就寫對了（see_dark、who: self）；核心的 who: slot 也認得。
// 七、防掃描 scan_block：身上戴著的東西的被動，掃描漏掉最小的 N 把小型武器。
// 八、格式錯誤載入時擋下（battle_use、uses、on_subdue、use.meat、needs）。
// 構裝後門鑰匙的 gate_pass 測在 M3-netrun-nodes.test.ts（那邊有閘門的測試網）。
// 內容一律用測試自帶的最小假資料；戰鬥狀態用 engine/data/rules/battle_statuses.json（真的）。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack, ItemEntry } from '../../src'
import type { Kernel } from '../../src'
import { BattleRun, clone, readyFeatures, statusRuleOf } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { useOf } from '../../src/features/combat/items'
import { characterFeature } from '../../src/features/character'
import { equip, gearFeature, gearOf, scanFinds } from '../../src/features/gear'
import { hackFeature } from '../../src/features/hack'
import { medicalFeature } from '../../src/features/medical'
import { enemyUnit, makeGame } from '../../src/testkit'
import { arena, duel, foe as foeUnit, one } from '../helpers/battle'

type Rec = Record<string, any>

const STATUSES = JSON.parse(readFileSync(new URL('../../data/rules/battle_statuses.json', import.meta.url), 'utf8')) as Rec[]
const PACK_JSON = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as Rec

// ---- 假資料 ----

const item = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'consumable', grade: 1, size: 1, legal: 'free', ...more })
const ITEMS: Rec[] = [
  // 一、分層：內海一半是 use 本身，現實一半是 use.meat
  item('it_script', '干擾腳本', {
    use: {
      ap: 1, target: 'foe', modes: ['net'], effects: [{ op: 'status', status: 'marked' }],
      meat: { ap: 2, target: 'foe', range: [1, 4], effects: [{ op: 'status', status: 'suppressed' }] },
    },
  }),
  // 諦聽：對失去回合的敵人用，掛 listened
  item('drug_listener', '諦聽', { use: { ap: 1, target: 'foe', range: [1, 1], modes: ['meat'], needs: { status: ['lose_turn'] }, effects: [{ op: 'status', status: 'listened' }] } }),
  // 二、一包好幾次
  item('it_kit', '醫療包', { tags: ['medkit'], uses: 3, use: { ap: 1, target: 'self', modes: ['meat'], effects: [{ op: 'heal', amount: 2 }] } }),
  item('it_bottle', '一瓶五劑', { uses: 2, use: { ap: 1, target: 'self', modes: ['meat'], effects: [{ op: 'heal', amount: 1 }] } }),
  // 四、急救凝膠
  // 五、束帶與鎖橋器
  item('it_zip_tie', '束帶', { tags: ['restraint'] }),
  item('it_bridge_lock', '鎖橋器', { tags: ['restraint'], on_subdue: [{ op: 'status', status: 'bridge_off' }] }),
  // 三、戴著的飾品與背包的工具
  item('acc_collar', '費洛蒙項圈', { category: 'accessory', tags: ['acc:neck'], battle_use: { ap: 1, per_battle: 1, range: [1, 4], do: [{ op: 'status', status: 'suppressed' }] } }),
  item('tool_scanner', '手持掃描器', { category: 'tool', size: 0, battle_use: { ap: 0, per_turn: 1, target: 'foe', do: [{ op: 'status', status: 'scanned' }] } }),
  // 七、防掃描
  item('acc_pouch', '屏蔽袋', { category: 'accessory', tags: ['acc:leg'], effects: [{ stat: 'scan_block', amount: 1 }] }),
]
const bp = (id: string, kind: string, more: Rec): Rec => ({ id, kind, name: id, desc: `${id}。`, brand: 'starbelle', grade: 1, legal: 'register', price: 100, size: 1, weight: 1, require: [], optional: [], ...more })
const WEAPON_CLASSES = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
const SKILLS = ['firearms', 'brawl'].map((id) => ({ id, name: id, attr: id === 'firearms' ? 'reflex' : 'body', desc: `${id}。` }))
const PACK = (extra: Rec[] = []): ContentPack => ({
  id: 'w12_test',
  content: {
    skill: SKILLS, weapon_class: WEAPON_CLASSES,
    blueprint: [bp('bp_pistol', 'weapon', { class: 'pistol', carry: 'side' }), bp('bp_pistol_b', 'weapon', { class: 'pistol', carry: 'main' })],
    item: clone([...ITEMS, ...extra]), battle_status: clone(STATUSES),
  } as unknown as ContentPack['content'],
})

const MEDGEL = item('it_medgel', '急救凝膠', { use: { ap: 1, ap_other: 2, target: 'ally', modes: ['meat'], effects: [{ op: 'heal', amount: 8 }, { op: 'treat', who: 'target' }] } })
const FEATURES = [characterFeature, combatFeature, gearFeature, medicalFeature]
const made = (uid: string, blueprint: string): Rec => ({ id: blueprint, qty: 1, data: { uid, parts: {} } })
const quickOf = (q: Array<[string, number]>) => q.map(([item, qty]) => ({ item, qty }))

interface Opts { quick?: Array<[string, number]>; inventory?: Rec[]; extra?: Rec[]; gear?: Rec; hp?: number }
/** 主角（有角色）一個人對一個不動的雜兵；背包與快取格由測試給。 */
function make(o: Opts = {}) {
  const inventory = o.inventory ?? [...(o.quick ?? []).map(([id, qty]) => ({ id, qty }))]
  const { game } = makeGame({
    features: FEATURES, content: [PACK(o.extra)], seed: 7,
    pc: { hp: o.hp ?? 40, attrs: { reflex: 14 }, skills: { firearms: 2, brawl: 3 } },
    patch: { inventory: clone(inventory) as never },
  })
  if (o.quick) game.commit({ kind: 'system', action: 'gear.quick', location: {}, party: [], timeline: [], changes: [{ op: 'gear.quick', id: 'pc', items: quickOf(o.quick) }], outcome: { result: 'ok', summary: '整理快取格。' } })
  return game
}
type G = ReturnType<typeof make>

const target = (rank: 'minion' | 'elite' = 'minion') => ({ from: 'unit', unit: enemyUnit(rank, 1, { weapon: 'pistol', ap: { now: 0, max: 0, regen: 0 } }) as unknown as Rec })
const SETUP: BattleSetup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes: [target()] as never, origin: { escapable: true, place: '測試的巷子' } }
const fight = (g: G, setup: BattleSetup = SETUP): BattleUnit => {
  g.startBattle(setup)
  const b = g.state.battle!
  b.turn = b.order.indexOf('a1')
  const u = b.units.a1!
  u.ap.now = u.ap.max
  return u
}
const opt = (g: G, id: string) => g.battleOptions()!.actions.find((a) => a.id === id)!
const targetOpt = (g: G, action: string, unit: string) => opt(g, action).targets.find((t) => 'unit' in t.target && t.target.unit === unit)!
const act = (g: G, input: Parameters<G['battleAct']>[0]) => {
  const r = g.battleAct(input)
  expect(r.reasons ?? []).toEqual([])
  expect(r.status).toBe('applied')
  return r
}
const win = async (g: G) => {
  g.state.battle!.result = { outcome: 'win', text: '贏了。' }
  await g.finishBattle()
}
const invQty = (g: G, id: string) => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const hasStatus = (u: BattleUnit, id: string) => u.statuses.some((s) => s.id === id)

// ===================================================================================================================
// 一、用法分層與 use.needs（G11）
// ===================================================================================================================

describe('道具的用法分層（use.meat／use.net）與對別人用的條件（use.needs）', () => {
  it('use 本身是內海那一半、use.meat 是現實那一半：兩個戰場各用各的 ap、目標、效果；沒有這一層的用不了', () => {
    const g = make()
    const e = g.k.content.get<ItemEntry>('item', 'it_script')!
    const meat = useOf(g.k, e, 'meat')!
    expect(meat).toMatchObject({ ap: 2, target: 'foe', range: [1, 4], effects: [{ op: 'status', status: 'suppressed' }] })
    const net = useOf(g.k, e, 'net')!
    expect(net).toMatchObject({ ap: 1, effects: [{ op: 'status', status: 'marked' }] })
    // use 本身沒寫 modes 的一般道具兩邊都吃 use 本身；寫了 modes 的只吃那個戰場
    const kit = g.k.content.get<ItemEntry>('item', 'it_kit')!
    expect(useOf(g.k, kit, 'meat')).toBeDefined()
    expect(useOf(g.k, kit, 'net')).toBeUndefined()
    // 純分層的寫法（use 只有 { meat, net }）：核心放寬之後就能載入；解析器現在就認得
    const pure = { ...e, use: { meat: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 1 }] } } } as unknown as ItemEntry
    expect(useOf(g.k, pure, 'meat')).toMatchObject({ ap: 1 })
    expect(useOf(g.k, pure, 'net')).toBeUndefined()
  })

  it('現實的戰鬥用的是 use.meat：花 2 點、打在敵人身上掛壓制', () => {
    const g = make({ quick: [['it_script', 1]] })
    const u = fight(g)
    act(g, { action: 'item', target: { unit: 'f1' }, pick: { item: 'it_script' } })
    expect(hasStatus(g.battle!.units.f1!, 'suppressed')).toBe(true)
    expect(g.battle!.units.a1!.ap.now).toBe(u.ap.max - 2)
  })

  it('諦聽：只能打給失去回合的敵人，掛 listened（豁免 −4，到戰鬥結束）；沒失去回合的灰掉並寫出原因', () => {
    const g = make({ quick: [['drug_listener', 2]] })
    fight(g)
    const f1 = g.battle!.units.f1!
    expect(targetOpt(g, 'item', 'f1').blocks).toEqual(['對方要帶著「失去回合」才用得了。'])
    expect(g.battleAct({ action: 'item', target: { unit: 'f1' }, pick: { item: 'drug_listener' } })).toMatchObject({ status: 'refused', reasons: ['對方要帶著「失去回合」才用得了。'] })
    g.state.battle!.units.f1!.statuses.push({ id: 'lose_turn', until: { at: 'turn_start', of: 'f1', turns: 1 } })
    expect(targetOpt(g, 'item', 'f1').blocks).toEqual([])
    act(g, { action: 'item', target: { unit: 'f1' }, pick: { item: 'drug_listener' } })
    expect(hasStatus(g.battle!.units.f1!, 'listened')).toBe(true)
    const r = new BattleRun(g.k, g.state, clone(g.battle!))
    expect(r.mods('save', r.unit(f1.id)).reduce((n, p) => n + p.value, 0)).toBe(-4)
    expect(g.battle!.units.a1!.quick).toEqual([{ item: 'drug_listener', qty: 1 }])
  })

  it('資料：listened 是新的戰鬥狀態；bridge_off 帶 bridge_off 標籤；諦聽的 use 寫在 tools/import/dict/drugs.json', () => {
    const rule = (id: string) => STATUSES.find((s) => s.id === id)!
    expect(rule('listened')).toMatchObject({ mods: { save: -4 }, until: 'battle_end', kind: 'debuff' })
    expect(rule('bridge_off').tags).toContain('bridge_off')
    const drugs = JSON.parse(readFileSync(new URL('../../../tools/import/dict/drugs.json', import.meta.url), 'utf8')) as Rec
    expect(drugs.entries.drug_listener.use).toMatchObject({ target: 'foe', needs: { status: ['lose_turn'] }, effects: [{ op: 'status', status: 'listened' }] })
  })
})

// ===================================================================================================================
// 二、一包可以用幾次（item.uses）
// ===================================================================================================================

describe('一包可以用幾次（item.uses）', () => {
  it('醫療包 uses 3：用兩次還是一包（快取格不少），第三次用滿才少一包；挑選列出剩幾次', () => {
    const g = make({ quick: [['it_kit', 2]] })
    fight(g)
    const hint = () => (opt(g, 'item').picks ?? []).find((p) => p.key === 'item')?.options?.find((o) => o.value === 'it_kit')?.hint
    expect(hint()).toMatchObject({ left: 3 })
    act(g, { action: 'item', target: { unit: 'a1' }, pick: { item: 'it_kit' } })
    act(g, { action: 'item', target: { unit: 'a1' }, pick: { item: 'it_kit' } })
    expect(g.battle!.units.a1!.quick).toEqual([{ item: 'it_kit', qty: 2 }])
    expect(hint()).toMatchObject({ left: 1 })
    g.state.battle!.units.a1!.ap.now = 3
    act(g, { action: 'item', target: { unit: 'a1' }, pick: { item: 'it_kit' } })
    expect(g.battle!.units.a1!.quick).toEqual([{ item: 'it_kit', qty: 1 }])
    expect(hint()).toMatchObject({ left: 3 })
  })

  it('戰後把用掉的劑數寫回計數器：醫療包是 kit_use:<id>（和戰鬥外的急救共用）、其餘是 use:<id>；用滿的那一包已經從背包扣掉', async () => {
    const g = make({ quick: [['it_kit', 1], ['it_bottle', 1]] })
    fight(g)
    g.state.battle!.units.a1!.ap.now = 3
    act(g, { action: 'item', target: { unit: 'a1' }, pick: { item: 'it_kit' } })
    act(g, { action: 'item', target: { unit: 'a1' }, pick: { item: 'it_kit' } })
    g.state.battle!.units.a1!.ap.now = 3
    act(g, { action: 'item', target: { unit: 'a1' }, pick: { item: 'it_bottle' } })
    await win(g)
    // 醫療包用了兩劑：還是一包，計數器 2；一瓶用了一劑：還是一瓶，計數器 1
    expect(invQty(g, 'it_kit')).toBe(1)
    expect(g.state.counters['kit_use:it_kit']).toBe(2)
    expect(invQty(g, 'it_bottle')).toBe(1)
    expect(g.state.counters['use:it_bottle']).toBe(1)
  })

  it('接著上一場：計數器本來是 2，這一場用一劑就用滿一包（背包少一包、計數器歸零）', async () => {
    const g = make({ quick: [['it_kit', 2]] })
    g.state.counters['kit_use:it_kit'] = 2
    fight(g)
    act(g, { action: 'item', target: { unit: 'a1' }, pick: { item: 'it_kit' } })
    expect(g.battle!.units.a1!.quick).toEqual([{ item: 'it_kit', qty: 1 }])
    await win(g)
    expect(invQty(g, 'it_kit')).toBe(1)
    expect(g.state.counters['kit_use:it_kit'] ?? 0).toBe(0)
  })
})

// ===================================================================================================================
// 三、戴著的飾品與背包的工具：gear_use（item.battle_use）
// ===================================================================================================================

describe('飾品與工具的戰鬥動作（item.battle_use）', () => {
  const dressed = (): G => {
    const g = make({ inventory: [{ id: 'acc_collar', qty: 1 }, { id: 'tool_scanner', qty: 1 }] })
    g.commit(equip(g.k, g.state, 'pc', 'acc_collar'))
    return g
  }

  it('沒戴也沒帶的人沒有這個行動；戴上項圈、背包裡有掃描器就有', () => {
    const none = make()
    fight(none)
    expect(none.battleOptions()!.actions.some((a) => a.id === 'gear_use')).toBe(false)
    const g = dressed()
    fight(g)
    const a = opt(g, 'gear_use')
    expect(a.group).toBe('supply')
    expect(a.ok).toBe(true)
    expect((a.picks ?? []).find((p) => p.key === 'item')?.options?.map((o) => o.value).sort()).toEqual(['acc_collar', 'tool_scanner'])
  })

  it('項圈一場一次：用了就灰掉、寫出原因；花 1 點、對敵人掛壓制', () => {
    const g = dressed()
    const u = fight(g)
    act(g, { action: 'gear_use', target: { unit: 'f1' }, pick: { item: 'acc_collar' } })
    expect(hasStatus(g.battle!.units.f1!, 'suppressed')).toBe(true)
    expect(g.battle!.units.a1!.ap.now).toBe(u.ap.max - 1)
    const again = g.battleAct({ action: 'gear_use', target: { unit: 'f1' }, pick: { item: 'acc_collar' } })
    expect(again).toMatchObject({ status: 'refused' })
    expect(again.reasons!.join('')).toContain('這一場已經用了 1 次')
  })

  it('掃描器每回合一次、0 點行動點：給目標掛 scanned；下一回合又能用', () => {
    const g = dressed()
    const u = fight(g)
    const ap = u.ap.now
    act(g, { action: 'gear_use', target: { unit: 'f1' }, pick: { item: 'tool_scanner' } })
    expect(hasStatus(g.battle!.units.f1!, 'scanned')).toBe(true)
    expect(g.battle!.units.a1!.ap.now).toBe(ap)
    expect(g.battleAct({ action: 'gear_use', target: { unit: 'f1' }, pick: { item: 'tool_scanner' } }).reasons!.join('')).toContain('這一回合已經用過了')
    // 回合開始時核心清掉 turn: 開頭的計數
    g.state.battle!.units.a1!.uses = Object.fromEntries(Object.entries(g.battle!.units.a1!.uses).filter(([k]) => !k.startsWith('turn:')))
    act(g, { action: 'gear_use', target: { unit: 'f1' }, pick: { item: 'tool_scanner' } })
  })

  it('背包的工具是隊伍共用的：一場的次數是我方每個人加起來；用在自己人身上要看 target', () => {
    const g = make({ inventory: [{ id: 'tool_scanner', qty: 1 }] })
    fight(g)
    expect(targetOpt(g, 'gear_use', 'a1').blocks.length).toBeGreaterThan(0)
    expect(targetOpt(g, 'gear_use', 'f1').blocks).toEqual([])
  })
})

// ===================================================================================================================
// 四、急救凝膠的 treat
// ===================================================================================================================

describe('急救凝膠：傷口算處理過（效果 treat）', () => {
  const run = async (hpAfter?: number) => {
    const g = make({ quick: [['it_medgel', 1]], hp: 40, extra: [MEDGEL] })
    const u = fight(g)
    u.hp!.now = 20
    act(g, { action: 'item', target: { unit: 'a1' }, pick: { item: 'it_medgel' } })
    expect(g.battle!.units.a1!.hp!.now).toBe(28)
    expect(g.battle!.units.a1!.ext.medical).toMatchObject({ treated: true })
    if (hpAfter !== undefined) g.state.battle!.units.a1!.hp!.now = hpAfter
    await win(g)
    return g
  }

  it('戰鬥結束時掛上 treated（共用狀況）；結束時的生命值下降不會把它拿掉', async () => {
    const g = await run()
    expect(g.state.actors.pc!.conditions.some((c) => c.id === 'treated')).toBe(true)
  })

  it('處理過之後又挨了傷：不算處理過', async () => {
    const g = await run(10)
    expect(g.state.actors.pc!.conditions.some((c) => c.id === 'treated')).toBe(false)
  })

  it('treat 只有現實的戰場；效果的格式錯誤載入時擋下', () => {
    expect(() => makeGame({ features: FEATURES, content: [PACK([item('it_bad_treat', '壞凝膠', { use: { ap: 1, target: 'self', effects: [{ op: 'treat', amount: 3 }] } })])] })).toThrow(/it_bad_treat/)
  })
})

// ===================================================================================================================
// 五、鎖橋器的 on_subdue
// ===================================================================================================================

describe('鎖橋器：制伏時關掉對方的橋（on_subdue）', () => {
  const game = (quick: Array<{ item: string; qty: number }>) => {
    const { game: g } = makeGame({
      features: [combatFeature], content: [PACK()], seed: 7,
    })
    g.startBattle(duel([one({ weapon: 'knife', quick, skills: { brawl: 40, firearms: 2 } })], [foeUnit('minion')]))
    const b = g.state.battle!
    b.turn = b.order.indexOf('a1')
    b.units.a1!.ap.now = b.units.a1!.ap.max
    b.units.f1!.statuses.push({ id: 'lose_turn', until: { at: 'turn_start', of: 'f1', turns: 1 } })
    return g
  }
  const subdue = (g: ReturnType<typeof game>, pick?: Rec) => {
    const r = g.battleAct({ action: 'subdue', target: { unit: 'f1' }, ...(pick ? { pick } : {}) })
    expect(r.status).toBe('applied')
    return r
  }

  it('只有鎖橋器：制伏成功時被制伏的人帶著 bridge_off', () => {
    const g = game([{ item: 'it_bridge_lock', qty: 1 }])
    const r = subdue(g)
    const roll = r.reports[0]!.timeline.find((b) => b.roll)!.roll!
    if (roll.natural !== 1) {
      expect(g.battle!.units.f1!.out).toBe('subdued')
      expect(hasStatus(g.battle!.units.f1!, 'bridge_off')).toBe(true)
    }
  })

  it('束帶與鎖橋器都有：多一個選用哪一個的選項（pick.restraint）；選束帶就不關橋', () => {
    const g = game([{ item: 'it_zip_tie', qty: 1 }, { item: 'it_bridge_lock', qty: 1 }])
    const pick = opt(g, 'subdue').picks!.find((p) => p.key === 'restraint')!
    expect(pick.required).toBe(false)
    expect(pick.options!.map((o) => o.value).sort()).toEqual(['it_bridge_lock', 'it_zip_tie'])
    const r = subdue(g, { restraint: 'it_zip_tie' })
    const roll = r.reports[0]!.timeline.find((b) => b.roll)!.roll!
    if (roll.natural !== 1) {
      expect(g.battle!.units.f1!.out).toBe('subdued')
      expect(hasStatus(g.battle!.units.f1!, 'bridge_off')).toBe(false)
    }
  })

  it('on_subdue 只有帶 restraint 標籤的物品能寫；格式錯誤載入時擋下', () => {
    for (const bad of [item('it_bad_a', '壞的甲', { on_subdue: [{ op: 'status', status: 'bridge_off' }] }), item('it_bad_b', '壞的乙', { tags: ['restraint'], on_subdue: [] }), item('it_bad_c', '壞的丙', { tags: ['restraint'], on_subdue: [{ op: 'nope' }] })]) {
      expect(() => makeGame({ features: [combatFeature], content: [PACK([bad])] }), String(bad.id)).toThrow(new RegExp(String(bad.id)))
    }
  })

  it('bridge_off 狀態帶 bridge_off 標籤；帶著它的人，要走橋的快駭（神經類）打不到：灰掉並寫出「他的橋被關掉了」，裝置類不受影響', () => {
    const { game: g } = makeGame({ features: [combatFeature], content: [PACK()] })
    expect(statusRuleOf(g.k.content, 'bridge_off')?.tags).toContain('bridge_off')
    const prog = (id: string, cls: string): Rec => ({ id, name: id, desc: `${id}。`, class: cls, grades: [1, 2, 3, 4], ram: 2, ap: 1, target: 'foe', do: [{ op: 'load', amount: 4, type: 'neural' }] })
    const pack = { id: 'w12_hack', content: { skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }], battle_status: clone(STATUSES), quickhack: [prog('qh_neural', 'neural'), prog('qh_device', 'device')] } } as unknown as ContentPack
    const hacker = one({
      tags: ['quickhack'], attrs: { body: 10, reflex: 15, tech: 10, intellect: 14, resolve: 12, charm: 10 }, skills: { interface: 3, firearms: 2, composure: 1 },
      ap: { now: 30, max: 30, regen: 3 }, pools: { ram: { now: 60, max: 60, regen: 2 } },
      ext: { deck: { grade: 3, firewall: 12, slots: ['qh_neural', 'qh_device'] }, abilities: { equipped: [], tiers: { netrunner: 2 } } },
    } as never)
    const a = arena(duel([hacker], [foeUnit('minion', { ap: { now: 0, max: 0, regen: 0 } } as never)]), [combatFeature, hackFeature], (k: Kernel) => { k.content.loadPack(pack); readyFeatures(k) })
    const view = a.run()
    const ids = a.k.battle.actionsFor('meat').map((x) => x.id).filter((x) => x.includes('qh_'))
    expect(ids.length).toBe(2)
    const neural = ids.find((x) => x.includes('neural'))!
    const device = ids.find((x) => x.includes('device'))!
    const blk = (id: string) => a.k.battle.getAction(id)!.targets!(view, a.ally(1)).find((t) => 'unit' in t.target && t.target.unit === 'f1')!.blocks
    expect(blk(neural)).toEqual([])
    a.foe(1).statuses.push({ id: 'bridge_off', until: { at: 'battle_end' } } as never)
    expect(blk(neural)).toEqual(['他的橋被關掉了。'])
    expect(blk(device)).toEqual([])
  })
})

// ===================================================================================================================
// 六、紙鶴
// ===================================================================================================================

describe('紙鶴：同一格的人不受黑暗影響', () => {
  it('資料寫 who: self 的 see_dark（一格一個人，就是同一格）；who: slot 核心也認得', () => {
    const crane = (PACK_JSON.content?.item ?? PACK_JSON.item ?? []).find((e: Rec) => e.id === 'it_scout_drone_paper_crane_2')
    expect(JSON.stringify(crane)).toContain('see_dark')
    const g = make({ extra: [item('it_slot_dark', '同格的光', { use: { ap: 1, target: 'self', effects: [{ op: 'status', status: 'see_dark', who: 'slot', until: 'battle_end' }] } })] })
    expect(g.k.content.get('item', 'it_slot_dark')).toBeDefined()
  })
})

// ===================================================================================================================
// 七、防掃描 scan_block
// ===================================================================================================================

describe('防掃描（被動的數值 scan_block）', () => {
  const setup = () => {
    const inventory = [made('p1', 'bp_pistol'), made('p2', 'bp_pistol_b'), { id: 'acc_pouch', qty: 1 }]
    const g = make({ inventory })
    g.commit(equip(g.k, g.state, 'pc', 'p1'))
    g.commit(equip(g.k, g.state, 'pc', 'p2'))
    return g
  }

  it('沒戴屏蔽袋：掃得到兩把；戴上之後掃描漏掉一把最小的小型武器（大小一樣照 uid）', () => {
    const g = setup()
    expect(g.k.stats.stat(g.state, 'pc', 'scan_block')).toBe(0)
    expect(scanFinds(g.k, g.state, 'pc', 2)).toEqual(['p1', 'p2'])
    g.commit(equip(g.k, g.state, 'pc', 'acc_pouch'))
    expect(gearOf(g.state, 'pc').acc.leg).toBe('acc_pouch')
    expect(g.k.stats.stat(g.state, 'pc', 'scan_block')).toBe(1)
    expect(scanFinds(g.k, g.state, 'pc', 2)).toEqual(['p2'])
  })
})

// ===================================================================================================================
// 八、格式錯誤
// ===================================================================================================================

describe('格式錯誤載入時擋下', () => {
  const bad = (name: string, e: Rec, features = FEATURES) => it(name, () => {
    expect(() => makeGame({ features, content: [PACK([e])] })).toThrow(new RegExp(String(e.id)))
  })
  bad('battle_use：ap 超過 3', item('it_x1', 'x', { category: 'accessory', battle_use: { ap: 5, do: [{ op: 'status', status: 'marked' }] } }))
  bad('battle_use：沒有 do', item('it_x2', 'x', { category: 'accessory', battle_use: { ap: 1 } }))
  bad('battle_use：不認得的欄位', item('it_x3', 'x', { category: 'accessory', battle_use: { ap: 1, oops: 1, do: [{ op: 'status', status: 'marked' }] } }))
  bad('battle_use：do 裡有不存在的效果', item('it_x4', 'x', { category: 'tool', battle_use: { ap: 1, do: [{ op: 'nope' }] } }))
  bad('battle_use：消耗品不能寫', item('it_x5', 'x', { battle_use: { ap: 1, do: [{ op: 'status', status: 'marked' }] } }))
  bad('battle_use：per_battle 要是整數', item('it_x6', 'x', { category: 'tool', battle_use: { ap: 1, per_battle: 0, do: [{ op: 'status', status: 'marked' }] } }))
  bad('uses：太大', item('it_x7', 'x', { uses: 500, use: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 1 }] } }), [characterFeature, combatFeature])
  bad('use.meat：沒有 effects', item('it_x8', 'x', { use: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 1 }], meat: { ap: 1, target: 'self' } } }), [combatFeature])
  bad('use.meat：ap 超過 3', item('it_x9', 'x', { use: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 1 }], meat: { ap: 9, target: 'self', effects: [{ op: 'heal', amount: 1 }] } } }), [combatFeature])
  bad('use.needs：目標是自己', item('it_x10', 'x', { use: { ap: 1, target: 'self', needs: { status: ['lose_turn'] }, effects: [{ op: 'heal', amount: 1 }] } }), [combatFeature])
  bad('use.needs：沒有狀態', item('it_x11', 'x', { use: { ap: 1, target: 'foe', needs: { status: [] }, effects: [{ op: 'status', status: 'marked' }] } }), [combatFeature])
})
