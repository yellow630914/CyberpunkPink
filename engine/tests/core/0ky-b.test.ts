// 驗收測試：dev/work/0ky-B.md（核心小改；dev/adr/0132）。r41 的三件紀錄措辭（使用者 2026-12-19）：
//   一、擋下（negate）的一擊可以帶自己的說法（attack.hit 的 out.negateLine），沒帶照舊通用句；被擋下的一擊不算要害。
//       干擾武器（靜電）命中：「命中。」接「…的武器構裝被干擾，停用一個回合。」，不寫「要害！」「擋下了這一擊」。
//   二、紀錄的動詞：近身的武器（melee 特性，或最遠射程 ≤ 2：電擊爪、鞭）寫「攻擊」，其餘「射擊」；規則照舊只看 melee 特性。
//   三、同名的敵人在開打、增援進來時接上編號（甲、乙……），紀錄、選項都讀得到；讀檔不重編。
// 內容都是測試自帶的最小假資料（正式包只讀規則表 weapon_classes.json 對照射程）。

import { describe, expect, it } from 'vitest'
import type { BattleState, BattleUnit, BattleWeapon, ContentEntry, ContentPack, Feature, Kernel } from '../../src'
import { BattleRun, NAME_MARKS, abortBattle, clone, createKernel, endBattle, markSameNames, markedName, readyFeatures, setupBattle, strikeVerb, unitBaseName, unitTag } from '../../src'
import { battleLineup } from '../../src/shell/battle'
import { abilitiesFeature } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { BIND_STATUS, enemiesFeature, formFor, rollCaptures, treatEvent, unitFormView } from '../../src/features/enemies'
import { netcombatFeature } from '../../src/features/netcombat'
import { TEST_COMBAT, fixDice, laceUnit, makeActor, makeBattleGame, makeState, netAvatar, netWeapon, playOut, testWeapon } from '../../src/testkit'
import realStatuses from '../../data/rules/battle_statuses.json'
import weaponClasses from '../../data/rules/weapon_classes.json'
import { arena, duel, foe, one, raw } from '../helpers/battle'

type Rec = Record<string, unknown>

/** 骰面：給的先出，之後都是 1。 */
const pad = (...v: number[]) => [...v, ...Array(80).fill(1)]
const texts = (r: BattleRun, from = 0) => r.beats.slice(from).map((b) => b.text)
/** 命中 30、三顆骰的手槍，射程 1～8（距離不加減）。 */
const gun = (o: Partial<BattleWeapon> = {}): BattleWeapon => ({ ...testWeapon('pistol', 30), range: [1, 8], ...o })

// ===================================================================================================================
// 一、擋下的說法與要害
// ===================================================================================================================

describe('一、attack.hit 的 negateLine：擋下的一擊用功能給的說法；被擋下的不算要害', () => {
  /** 一場一對一的現實戰鬥；negate 是 attack.hit 裡要做的事（沒給就不擋）。 */
  const fight = (negate?: (out: Rec) => void) =>
    arena(duel([one({ weapons: [gun()] })], [foe('minion', { evade: 0, armor: 0 })]), [TEST_COMBAT], (k) => {
      if (negate) k.battle.on('attack.hit', 'test_0kyb', ({ out }) => negate(out as Rec))
    })

  it('給了 negateLine：命中那一拍後面接它（tag、data 照給的，另帶 target、amount 0、negated），不寫通用的「擋下了這一擊」', () => {
    const a = fight((out) => {
      out.negate = true
      out.negateLine = { text: '敵・保全 的護盾吸收了這一擊。', tag: 'shield', data: { by: 'test' } }
    })
    const run = a.run(pad(10))
    const r = run.attack(a.ally(1), a.foe(1))
    expect(r).toMatchObject({ hit: true, negated: true, dealt: 0 })
    const [head, line] = run.beats.slice(-2)
    expect(head!.text).toBe(`${unitTag(a.ally(1))} 用手槍射擊 敵・保全：命中。`)
    expect(line).toMatchObject({ text: '敵・保全 的護盾吸收了這一擊。', tag: 'shield', data: { target: 'f1', amount: 0, negated: true, by: 'test' } })
    expect(texts(run).join('')).not.toContain('擋下了這一擊')
    expect(a.foe(1).hp!.now).toBe(a.foe(1).hp!.max)
  })

  it('negateLine 沒寫 tag 是 damage；沒給 negateLine 照舊通用句', () => {
    const a = fight((out) => {
      out.negate = true
      out.negateLine = { text: '敵・保全 沒事。' }
    })
    const run = a.run(pad(10))
    run.attack(a.ally(1), a.foe(1))
    expect(run.beats.at(-1)).toMatchObject({ text: '敵・保全 沒事。', tag: 'damage', data: { negated: true } })
    const b = fight((out) => { out.negate = true })
    const rb = b.run(pad(10))
    rb.attack(b.ally(1), b.foe(1))
    expect(rb.beats.at(-1)).toMatchObject({ text: '敵・保全 擋下了這一擊，沒有受到傷害。', tag: 'damage', data: { negated: true, amount: 0 } })
  })

  it('被擋下的一擊不算要害：超過迴避很多也寫「命中。」、tag 是 hit、crit 是 false、傷害骰不多擲那一顆；沒擋下的對照寫「要害！」、多擲一顆', () => {
    // 擋下：d20 之後剛好三顆 d6（手槍三顆）；要是多擲要害那一顆，fixDice 會說骰面用完了
    const a = fight((out) => { out.negate = true })
    const run = a.run([10, 1, 1, 1])
    const r = run.attack(a.ally(1), a.foe(1))
    expect(r).toMatchObject({ hit: true, crit: false, negated: true })
    const head = run.beats.find((b) => b.data?.attacker === 'a1')!
    expect(head).toMatchObject({ tag: 'hit', text: expect.stringMatching(/：命中。$/) })
    expect(head.roll?.degree).toBe('success')
    // 對照：沒擋下，同一份骰面要第四顆骰
    const b = fight()
    expect(() => b.run([10, 1, 1, 1]).attack(b.ally(1), b.foe(1))).toThrow(/骰面用完了/)
    const c = fight()
    const rc = c.run([10, 1, 1, 1, 1])
    expect(rc.attack(c.ally(1), c.foe(1))).toMatchObject({ hit: true, crit: true })
    expect(rc.beats.find((x) => x.data?.attacker === 'a1')).toMatchObject({ tag: 'crit', text: expect.stringMatching(/：要害！$/) })
  })

  it('自然 20 被擋下：照寫「自然 20！」（骰面的事實），不重創、不算要害', () => {
    const a = fight((out) => { out.negate = true })
    const run = a.run(pad(20))
    const r = run.attack(a.ally(1), a.foe(1))
    expect(r).toMatchObject({ hit: true, crit: false, wound: false, negated: true, natural: 20 })
    expect(texts(run).join('\n')).toContain('：自然 20！')
  })

  it('問 attack.hit 之前就擋下的（誘餌的 negate）：掛點拿到的 roll.crit 已經是 false，紀錄寫「命中。」接誘餌的通用句', () => {
    const seen: boolean[] = []
    const w = gun()
    const a = arena(duel([one({ evade: 0 })], [foe('minion', { weapons: [w] })]), [combatFeature], (k) => {
      k.content.loadPack({ id: 'real_statuses', content: { battle_status: realStatuses as unknown as ContentEntry[] } })
      k.battle.on('attack.hit', 'test_0kyb', ({ roll }) => void seen.push(roll.crit))
    })
    // 第一顆是誘餌的機率（擲中），第二顆是命中的 d20
    const run = a.run(pad(1, 15))
    run.applyStatus(a.ally(1), 'decoy_ready_2')
    const r = run.attack(a.foe(1), a.ally(1))
    expect(r).toMatchObject({ hit: true, crit: false, negated: true, negatedBy: '誘餌待命' })
    expect(seen).toEqual([false])
    const all = texts(run).join('\n')
    expect(all).toContain('：命中。')
    expect(all).not.toContain('要害')
    expect(all).toContain('：誘餌待命擋下了這一擊，沒有受到傷害。')
  })
})

describe('一之二、干擾武器（靜電）命中：寫停用了哪一類構裝，不寫「要害！」「擋下了」（CYBERSPACE 6.5 節）', () => {
  const STATUSES = (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' }))
  const cs = (id: string, o: Rec = {}) => ({ id, class: 'weapon', name: id, grade: 1, legal: 'free', archetype: 'jam', type: 'jam', ram: 1, ...o })
  const PACK = {
    id: 'kyb_jam',
    content: {
      battle_status: STATUSES,
      skill: [{ id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }],
      weapon_class: [{ id: 'jam', name: '干擾', dice: 2, type: 'neural', range: [2, 5], cover_mult: 0, pierce: 0, traits: ['jam'], attr: 'reflex', skill: 'firearms' }],
      construct: [cs('cs_static_1', { name: '靜電' }), cs('cs_static_4', { name: '靜電', grade: 4, advanced: { jam_turns: 2 }, ultimate: { jam_count: 2 } })],
    },
  } as unknown as ContentPack
  const NET = (sync = 'standard') => ({ sync, sync_max: 'full', broken: [] as string[] })
  const DECK = () => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: [] })
  /** 內海一對一：我方拿著靜電（命中 30，一定超過迴避很多），敵方一隻蕾絲。 */
  function net(id = 'cs_static_1', sync = 'standard') {
    const k = createKernel([deckFeature, netcombatFeature, combatFeature])
    k.content.loadPack(PACK)
    readyFeatures(k)
    const state = makeState()
    const jam = netWeapon(30, 2, { id, name: '靜電', class: 'jam', traits: ['jam'], range: [1, 7], coverMult: 0 })
    const battle = clone(setupBattle(k, state, {
      mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] },
      allies: [raw(netAvatar(1, 1, { weapons: [jam], ext: { net: NET(sync), deck: DECK() } } as never))],
      foes: [raw(laceUnit('minion', 1, { ext: { net: NET(), deck: DECK() } } as never))],
    }).battle)
    state.battle = battle
    return { k, state, battle, a1: battle.units.a1!, f1: battle.units.f1! }
  }

  it('標準檔：「命中。」接「敵・雜兵蕾絲 的武器構裝被干擾，停用一個回合。」（tag jam，帶 slot、by、negated）；沒有要害、沒有「擋下了」、感載不變', () => {
    const w = net()
    const run = fixDice(new BattleRun(w.k, w.state, w.battle), pad(15))
    const from = run.beats.length
    const r = run.attack(w.a1, w.f1, { tags: ['jam:weapon'] })
    expect(r).toMatchObject({ hit: true, crit: false, negated: true, dealt: 0 })
    expect(texts(run, from)).toEqual([`${unitTag(w.a1)} 用靜電射擊 敵・雜兵蕾絲：命中。`, '敵・雜兵蕾絲 的武器構裝被干擾，停用一個回合。'])
    expect(run.beats.at(-1)).toMatchObject({ tag: 'jam', data: { target: 'f1', slot: 'weapon', by: 'a1', negated: true, amount: 0 } })
    expect(w.f1.statuses.map((s) => s.id)).toEqual(['jam_weapon'])
    expect(w.f1.load!.now).toBe(0)
  })

  it('全檔的 IV 級（jam_count 2、jam_turns 2）：兩類寫成一句「武器、防護構裝被干擾，停用 2 個回合。」，data.slots 列兩類', () => {
    const w = net('cs_static_4', 'full')
    const run = fixDice(new BattleRun(w.k, w.state, w.battle), pad(15))
    const from = run.beats.length
    run.attack(w.a1, w.f1, { tags: ['jam:weapon', 'jam:defense'] })
    expect(texts(run, from)).toEqual([`${unitTag(w.a1)} 用靜電射擊 敵・雜兵蕾絲：命中。`, '敵・雜兵蕾絲 的武器、防護構裝被干擾，停用 2 個回合。'])
    expect(run.beats.at(-1)).toMatchObject({ tag: 'jam', data: { slot: 'weapon', slots: ['weapon', 'defense'] } })
    expect(w.f1.statuses.map((s) => s.id).sort()).toEqual(['jam_defense', 'jam_weapon'])
  })

  it('沒打中照舊「沒打中。」；效果 net.jam（不是攻擊）照舊自己寫停用那一句', () => {
    const w = net()
    const run = fixDice(new BattleRun(w.k, w.state, w.battle), pad(1))
    const from = run.beats.length
    expect(run.attack(w.a1, w.f1).hit).toBe(false)
    expect(texts(run, from)).toEqual([`${unitTag(w.a1)} 用靜電射擊 敵・雜兵蕾絲：自然 1，失手。`])
    const r2 = new BattleRun(w.k, w.state, w.battle)
    r2.effects([{ op: 'net.jam', slot: 'tool', who: 'target' }], { user: w.a1, target: { unit: 'f1' }, source: { kind: 'item', id: 'x', name: 'x' } })
    expect(r2.beats.at(-1)).toMatchObject({ tag: 'jam', text: '敵・雜兵蕾絲 的工具構裝被干擾，停用一個回合。' })
  })
})

// ===================================================================================================================
// 二、近身武器的動詞
// ===================================================================================================================

describe('二、紀錄的動詞：melee 特性或最遠射程 ≤ 2 寫「攻擊」，其餘「射擊」', () => {
  it('strikeVerb：melee、[1, 1]、[1, 2] 是攻擊；[1, 3]、[2, 5] 是射擊', () => {
    expect(strikeVerb({ traits: ['melee'], range: [1, 1] })).toBe('攻擊')
    expect(strikeVerb({ traits: [], range: [1, 1] })).toBe('攻擊')
    expect(strikeVerb({ traits: ['pull'], range: [1, 2] })).toBe('攻擊')
    expect(strikeVerb({ traits: ['push'], range: [1, 3] })).toBe('射擊')
    expect(strikeVerb({ traits: [], range: [2, 5] })).toBe('射擊')
  })

  it('規則表的武器類別：近戰、電擊鞭與費洛蒙霧（neural_melee）、鞭（whip）寫攻擊；霰彈槍（[1, 3]）以外的槍都寫射擊；不帶 melee 而寫攻擊的只有那兩類', () => {
    const classes = weaponClasses as unknown as Array<{ id: string; range: [number, number]; traits: string[] }>
    const verbs = Object.fromEntries(classes.map((c) => [c.id, strikeVerb(c)]))
    expect(verbs).toMatchObject({ melee: '攻擊', neural_melee: '攻擊', whip: '攻擊', shotgun: '射擊', pistol: '射擊', smg: '射擊', rifle: '射擊', jam: '射擊' })
    const close = classes.filter((c) => !c.traits.includes('melee') && strikeVerb(c) === '攻擊').map((c) => c.id)
    expect(close.sort()).toEqual(['neural_melee', 'whip'])
  })

  it('扒手的電擊爪（neural_melee、range [1, 2]、沒有 melee 特性）：紀錄寫「用電擊爪攻擊」；命中那一拍不帶 melee（特效與規則照舊）；opts.label 照樣優先', () => {
    const claw = { ...testWeapon('stun', 30), id: 'claw', name: '電擊爪', class: 'neural_melee', range: [1, 2] as [number, number], traits: [] }
    const a = arena(duel([one({ evade: 0 })], [foe('minion', { name: '扒手', weapons: [claw] })]))
    const run = a.run(pad(10))
    run.attack(a.foe(1), a.ally(1))
    const head = run.beats.find((b) => b.data?.attacker === 'f1')!
    expect(head.text).toBe(`敵・扒手 用電擊爪攻擊 ${unitTag(a.ally(1))}：要害！`)
    expect(head.data?.melee).toBeUndefined()
    const r2 = a.run(pad(10))
    r2.attack(a.foe(1), a.ally(1), { label: '監視射擊' })
    expect(r2.beats.find((b) => b.data?.attacker === 'f1')!.text).toContain('用電擊爪監視射擊')
  })

  it('打和人重疊的東西（無人機）也一樣：鞭寫攻擊、手槍寫射擊', () => {
    const whip = { ...testWeapon('knife', 30), id: 'whip', name: '鞭', class: 'whip', range: [1, 2] as [number, number], traits: ['pull'] }
    const a = arena(duel([one({ weapons: [whip, gun()] })], [foe()]))
    const run = a.run(pad(10, 3, 3, 3, 10, 3, 3, 3))
    const o = run.addOverlay({ side: 'foe', slot: 1, kind: 'attack', name: '無人機', hp: { now: 99, max: 99 }, armor: 0, evade: 0 })
    run.attackOverlay(a.ally(1), o, { weapon: whip })
    run.attackOverlay(a.ally(1), o, { weapon: gun() })
    const heads = run.beats.filter((b) => b.data?.overlay === o.id && b.data?.attacker === 'a1').map((b) => b.text)
    expect(heads[0]).toContain('用鞭攻擊 無人機：')
    expect(heads[1]).toContain('用手槍射擊 無人機：')
  })
})

// ===================================================================================================================
// 三、同名敵人的編號
// ===================================================================================================================

describe('三、同名的敵人接上編號（甲、乙……）', () => {
  it('開打：三個保全照 id 的順序是「保全 甲／乙／丙」（nameMark），不同名的打手不編；開場與攻擊的紀錄讀編過的名字', () => {
    const { game } = makeBattleGame({ battle: 'encounter' })
    const b = game.battle!
    expect(['f1', 'f2', 'f3', 'f4'].map((id) => [b.units[id]!.name, b.units[id]!.nameMark])).toEqual([['打手', undefined], ['保全 甲', '甲'], ['保全 乙', '乙'], ['保全 丙', '丙']])
    expect(Object.values(b.units).filter((u) => u.side === 'ally').every((u) => u.nameMark === undefined)).toBe(true)
    const run = fixDice(new BattleRun(game.k, game.state, clone(b)), pad(15))
    run.attack(run.unit('a1'), run.unit('f3'), { weapon: gun() })
    expect(texts(run).join('\n')).toContain('敵・保全 乙：')
  })

  it('只有一個的不編；我方同名也不編（只編敵方）', () => {
    const a = arena(duel([one({ name: '阿蓮' }, 1), one({ name: '阿蓮' }, 2)], [foe(), foe('minion', { name: '打手' })]))
    expect(Object.values(a.battle.units).map((u) => u.name)).toEqual(['阿蓮', '阿蓮', '保全', '打手'])
    expect(Object.values(a.battle.units).some((u) => u.nameMark)).toBe(false)
  })

  it('增援：場上有一個沒編號的保全，叫來第二個保全時原本那個補上「甲」、新來的是「乙」，叫人那一拍寫「敵・保全 乙」；再叫一個是「丙」，前面的不變；不同名的不編', () => {
    const a = arena(duel([one()], [foe()]))
    const run = a.run()
    expect(a.foe(1).name).toBe('保全')
    const second = run.callIn('foe', raw(foe()))!
    expect([a.foe(1).name, a.foe(1).nameMark, second.name, second.nameMark]).toEqual(['保全 甲', '甲', '保全 乙', '乙'])
    expect(run.beats.at(-1)).toMatchObject({ tag: 'call_in', text: '敵・保全 乙 被叫來支援，下一輪開頭進場。' })
    const third = run.callIn('foe', raw(foe()))!
    const other = run.callIn('foe', raw(foe('minion', { name: '打手' })))!
    expect([a.foe(1).name, second.name, third.name, other.name]).toEqual(['保全 甲', '保全 乙', '保全 丙', '打手'])
  })

  it('倒下的同名敵人也算：先倒下的保全補上「甲」，增援是「乙」（編號不重複使用）', () => {
    const a = arena(duel([one()], [foe(), foe('minion', { name: '打手' })]))
    const run = a.run()
    run.setOut(a.foe(1), 'down')
    const next = run.callIn('foe', raw(foe()))!
    expect([a.foe(1).name, next.name]).toEqual(['保全 甲', '保全 乙'])
  })

  it('markSameNames：照 id 的自然順序（f2 在 f10 前面）；再叫一次什麼都不變；同一組兩個人帶著同一個編號時後面的重編；超過十個接著用數字', () => {
    const u = (id: string, name: string, more: Partial<BattleUnit> = {}) => ({ id, side: 'foe', name, ...more }) as BattleUnit
    const b = { units: { f10: u('f10', '保全'), f2: u('f2', '保全'), f1: u('f1', '保全'), a1: u('a1', '保全', { side: 'ally' }) } } as unknown as BattleState
    markSameNames(b)
    expect([b.units.f1!.name, b.units.f2!.name, b.units.f10!.name, b.units.a1!.name]).toEqual(['保全 甲', '保全 乙', '保全 丙', '保全'])
    const before = clone(b)
    markSameNames(b)
    expect(b).toEqual(before)
    const dup = { units: { f1: u('f1', '保全 甲', { nameMark: '甲' }), f2: u('f2', '保全 甲', { nameMark: '甲' }) } } as unknown as BattleState
    markSameNames(dup)
    expect([dup.units.f1!.name, dup.units.f2!.name]).toEqual(['保全 甲', '保全 乙'])
    const many = { units: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`f${i + 1}`, u(`f${i + 1}`, '無人機')])) } as unknown as BattleState
    markSameNames(many)
    expect(Object.values(many.units).map((x) => x.nameMark)).toEqual([...NAME_MARKS, '11', '12'])
  })

  it('unitBaseName、markedName：編號前的名字與接回編號；名字被換成不帶編號的時候 base 就是 name', () => {
    expect(unitBaseName({ name: '保全 甲', nameMark: '甲' })).toBe('保全')
    expect(unitBaseName({ name: '保全' })).toBe('保全')
    expect(unitBaseName({ name: '形象乙', nameMark: '甲' })).toBe('形象乙')
    expect(markedName({ nameMark: '乙' }, '形象甲')).toBe('形象甲 乙')
    expect(markedName({}, '形象甲')).toBe('形象甲')
  })

  it('摘要寫編號前的名字、同名的只寫一次：結束與中止的報告「和打手、保全……」，給 AI 的對陣表「保全 ×3」', () => {
    const { game } = makeBattleGame({ battle: 'encounter' })
    expect(battleLineup(game.state)!.foes).toEqual(['打手', '保全 ×3'])
    expect(abortBattle(game.k, game.state).outcome.summary).toMatch(/和打手、保全打到第 1 回合，沒有打完。/)
    playOut(game)
    expect(endBattle(game.k, game.state).outcome.summary).toMatch(/和打手、保全打了 \d+ 回合，/)
  })

  it('存檔與讀檔：編過的名字原樣回來；舊存檔裡沒編號的同名敵人讀進來也不重編', () => {
    const { game } = makeBattleGame({ battle: 'encounter' })
    const names = () => Object.values(game.battle!.units).map((x) => x.name)
    const before = names()
    const text = game.save('manual', 'now')
    expect(game.load(text)).toBeNull()
    expect(names()).toEqual(before)
    // 舊存檔：同名的三個保全沒有編號
    const file = JSON.parse(text) as { state: { battle: BattleState } }
    for (const x of Object.values(file.state.battle.units)) {
      if (!x.nameMark) continue
      x.name = unitBaseName(x)
      delete x.nameMark
    }
    expect(game.load(JSON.stringify(file))).toBeNull()
    expect(Object.values(game.battle!.units).filter((x) => x.side === 'foe').map((x) => x.name)).toEqual(['打手', '保全', '保全', '保全'])
  })
})

describe('三之二、功能那一邊：雙形象的名字接回編號；俘虜生成的人用編號前的名字', () => {
  const SKILLS = ['firearms', 'composure'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : 'reflex', desc: `${id}。` }))
  const STATUSES = [
    { id: BIND_STATUS.ap, name: '被縛・行動點', desc: '被綁住。', mods: { ap_regen: -1 }, until: 'battle_end', kind: 'debuff' },
    { id: BIND_STATUS.no_move, name: '被縛・不能換位', desc: '被綁住。', no_move: true, until: 'battle_end', kind: 'debuff' },
  ]
  const ABILITY = { id: 'ab_single', name: '原名一', text: '原名一。', enemy: true, kind: 'active', use: { ap: 1 }, meat: { target: 'enemy', do: [{ op: 'load', amount: 4, type: 'pleasure' }] }, ai: { score: 3 } }
  const FEMALE_SIDE = ['female', 'femboy', 'trans_f', 'futa']
  const ENEMY = {
    id: 'en_single', name: '測試敵人', desc: '測試用的敵人。', faction: 'f_a', rank: 'elite', grades: [1, 5], kind: 'human',
    position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'neural', weapons: [], ai: { focus: 1, flee_below: 0 }, signature: ['ab_single'],
    forms: {
      a: { name: '形象一', look: '一的外觀。', moves: { ab_single: { name: '一的招式', text: '一。' } } },
      b: { name: '形象二', look: '二的外觀。', moves: { ab_single: { name: '二的招式', text: '二。' } }, points_at: FEMALE_SIDE },
    },
  }
  const PACK = {
    id: 'kyb_forms',
    content: {
      skill: SKILLS, weapon_class: [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }],
      faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }], battle_status: STATUSES, ability: [ABILITY], enemy: [ENEMY],
      net_enemy_rule: [{ id: 'default', form_b_chance: 1 }],
    },
  } as unknown as ContentPack
  const FEATURES: Feature[] = [combatFeature, abilitiesFeature, enemiesFeature]

  function world(): { k: Kernel; foes: BattleUnit[]; pc: BattleUnit; mate: BattleUnit; state: ReturnType<typeof makeState> } {
    const k = createKernel(FEATURES)
    k.content.loadPack(PACK)
    readyFeatures(k)
    const state = makeState({ pc: false, actors: [makeActor({ id: 'pc', name: '主角', gender: 'female' }), makeActor({ id: 'mate', name: '隊友', role: 'companion', gender: 'male' })] })
    state.pc = 'pc'
    state.party = ['pc', 'mate']
    const run = setupBattle(k, state, {
      mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] },
      allies: [raw({ ...one({ weapon: 'pistol' }, 1), actor: 'pc', name: '主角' }), raw({ ...one({ weapon: 'pistol' }, 2), actor: 'mate', name: '隊友' })],
      foes: [{ from: 'enemy', id: 'en_single' }, { from: 'enemy', id: 'en_single' }] as never,
    })
    state.battle = clone(run.battle)
    const u = state.battle.units
    return { k, state, foes: [u.f1!, u.f2!], pc: u.a1!, mate: u.a2! }
  }

  it('兩個雙形象的同名敵人：名字照對主角的形象編號（「形象二 甲」「形象二 乙」）；對男性隊友的形象接回同一個編號（「形象一 甲」）；名牌（unitFormView）也帶編號', () => {
    const w = world()
    expect(w.foes.map((f) => f.name)).toEqual(['形象二 甲', '形象二 乙'])
    expect(formFor(w.k, w.state, w.foes[0]!, w.mate)!.name).toBe('形象一 甲')
    expect(formFor(w.k, w.state, w.foes[1]!, w.pc)!.name).toBe('形象二 乙')
    expect(unitFormView(w.k, w.state, w.foes[1]!, w.mate)!.current.name).toBe('形象一 乙')
  })

  it('俘虜：候選的 name 是戰鬥裡的名字（帶編號），base 是編號前的；處置事件生成的人用 base，不把「甲」帶進名冊', () => {
    const u = { id: 'f2', side: 'foe', name: '保全 乙', nameMark: '乙', enemy: 'en_x', rank: 'minion', grade: 1 } as unknown as BattleUnit
    const [c] = rollCaptures({ int: () => 1 }, [{ u, e: { faction: 'f_a', adult: [] } as never }], 0)
    expect(c).toMatchObject({ unit: 'f2', name: '保全 乙', base: '保全' })
    const plain = rollCaptures({ int: () => 1 }, [{ u: { ...u, name: '保全', nameMark: undefined }, e: { faction: 'f_a', adult: [] } as never }], 0)[0]!
    expect(plain.base).toBeUndefined()
    const w = world()
    const ev = treatEvent(w.k, w.state, c!)
    expect(ev.cast).toEqual([{ role: 'a', gen: { kind: 'captive', name: '保全', enemy: 'en_x', faction: 'f_a' } }])
    expect(String(ev.text)).toContain('保全 乙被你制伏了')
  })
})
