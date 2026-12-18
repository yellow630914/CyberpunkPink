// 0kq-XA2：裝備餘項用現有效果補上（使用者 2026-12-18「照建議補上」），用正式包（engine/packs/base/pack.json）驗收。（不變式 待編號）
// 規格：docs/gear/ITEMS.md（濾心 3.1／3.6、喉當／藏刃／急救帶 7.2、白手套裝甲女僕服 3.3／3.6、機甲 14.2、3.28 熱能與電磁投擲物）；dev/work/0kq-A.md、dev/work/0kq-XA2.md。
// 做法：資料那一層直接看正式包的欄位；會動的（成癮、要害門檻、每場第一次免行動點、掃描、骰數）把真的設計圖與物品放進一局跑。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, ContentPack } from '../../src'
import { BattleRun, clone } from '../../src'
import { RULES_PACK } from '../../data'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { cyberwareFeature } from '../../src/features/cyberware'
import { doseResult, drugsFeature } from '../../src/features/drugs'
import { equip, gearFeature, wornPassives } from '../../src/features/gear'
import { medicalFeature } from '../../src/features/medical'
import { enemyUnit, makeGame } from '../../src/testkit'
import { byId, listOf } from '../helpers/0cs-pack'

type Rec = Record<string, any>

const bps = byId('blueprint')
const items = byId('item')
const frames = byId('mech_frame')

const RULES = Object.fromEntries(['battle_status', 'damage_type', 'battle_mode', 'weapon_class', 'skill'].map((k) => [k, (RULES_PACK.content as Rec)[k]]))
/** 這一局要的真實物品：三件飾品、急救凝膠（用道具）、兩件測試用的藥 */
const USED_ITEMS = ['acc_cutproof_collar', 'acc_sheath_leg_band', 'acc_injector_leg_band', 'it_medgel_1']
const TEST_DRUG = { id: 'dr_xa2', name: '測試藥', desc: '測試。', category: 'consumable', grade: 1, size: 1, legal: 'free', drug: { addiction: { per_dose: 3, withdrawal: { days: 3, effects: [] } } } }
const TEST_DRUG_1 = { ...TEST_DRUG, id: 'dr_xa2_1', drug: { addiction: { per_dose: 1, withdrawal: { days: 3, effects: [] } } } }
const pack = (): ContentPack => ({
  id: 'xa2_test',
  content: {
    ...clone(RULES), blueprint: clone(listOf('blueprint')).map(({ available: _a, ...b }: Rec) => b), part: clone(listOf('part')),
    item: [...USED_ITEMS.map((id) => clone(items.get(id)!)), TEST_DRUG, TEST_DRUG_1],
  },
}) as unknown as ContentPack
const PARAMS = { sensitivity: 50, tolerance: 30, craving: 30, docility: 30 }
const piece = (uid: string, bp: string, slot: string): Rec => ({ uid, bp, slot, parts: {}, sink: 3, at: 0 })
const BRIDGE = piece('b1', 'cyb_hive_generic_100', 'bridge')

function make(pieces: Rec[] = [BRIDGE], more: Rec = {}) {
  const { game } = makeGame({
    features: [characterFeature, combatFeature, cyberwareFeature, drugsFeature, gearFeature, medicalFeature], content: [pack()], seed: 7,
    pc: { hp: 30, attrs: { reflex: 14 }, skills: { firearms: 2, brawl: 3, athletics: 2 }, ext: { bridge: PARAMS, cyber: { pieces } } },
    ...more,
  })
  return game
}
type G = ReturnType<typeof make>

const SETUP: BattleSetup = {
  mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }],
  foes: [{ from: 'unit', unit: enemyUnit('minion', 1, { weapon: 'pistol', ap: { now: 0, max: 0, regen: 0 } }) as unknown as Rec }] as never,
  origin: { escapable: true, place: '測試的巷子' },
}
function fight(g: G) {
  g.startBattle(SETUP)
  const b = g.state.battle!
  b.turn = b.order.indexOf('a1')
  const u = b.units.a1!
  u.ap.now = u.ap.max
  return u
}
const hasStatus = (u: Rec, id: string): boolean => u.statuses.some((s: Rec) => s.id === id)
const sumOf = (parts: Array<{ value: number }>): number => parts.reduce((n, p) => n + p.value, 0)

describe('0kq-XA2 濾心：每一劑藥的成癮少 1 點', () => {
  it('兩個等級的設計圖都帶 addiction_gain −1，說明寫出實際效果', () => {
    for (const id of ['cyb_filter_core_200', 'cyb_filter_core_300']) {
      expect(bps.get(id)!.effects).toContainEqual({ stat: 'addiction_gain', amount: -1, label: '合成的肝與腎' })
      expect(bps.get(id)!.desc).toMatch(/成癮的增加少 1 點/)
    }
  })

  it('裝上之後衍生數值 addiction_gain −1（沒裝是 0）；每一劑 max(1, per_dose −1)', () => {
    const none = make()
    const g = make([BRIDGE, piece('f1', 'cyb_filter_core_200', 'torso')])
    expect(none.k.stats.stat(none.state, 'pc', 'addiction_gain')).toBe(0)
    expect(g.k.stats.stat(g.state, 'pc', 'addiction_gain')).toBe(-1)
    const after = (game: G, id: string) => doseResult(game.k as never, game.state, 'pc', [{ id, count: 1 }]).addiction[id]!.after
    expect([after(none, 'dr_xa2'), after(g, 'dr_xa2')]).toEqual([3, 2])
    expect(after(g, 'dr_xa2_1')).toBe(1)
  })
})

describe('0kq-XA2 喉當：近戰打你的人，要害門檻 +2', () => {
  it('飾品帶 crit_margin_against +2（只對近戰），說明寫出來', () => {
    expect(items.get('acc_cutproof_collar')!.effects).toEqual([{ mod: 'crit_margin_against', amount: 2, tags: ['melee'] }])
    expect(items.get('acc_cutproof_collar')!.desc).toMatch(/近戰打你的人，要害的門檻 \+2/)
  })

  it('戴著時：近戰的一擊 +2，其他的一擊不加；沒戴是 0', () => {
    const g = make([BRIDGE], { patch: { inventory: [{ id: 'acc_cutproof_collar', qty: 1 }] } })
    const crit = (game: G, tags: string[]): number => {
      fight(game)
      const r = new BattleRun(game.k, game.state, clone(game.battle!))
      return sumOf(r.mods('crit_margin_against', r.unit('a1'), r.unit('f1'), undefined, tags))
    }
    expect(crit(g, ['melee'])).toBe(0)
    const worn = make([BRIDGE], { patch: { inventory: [{ id: 'acc_cutproof_collar', qty: 1 }] } })
    worn.commit(equip(worn.k, worn.state, 'pc', 'acc_cutproof_collar'))
    expect(crit(worn, ['melee'])).toBe(2)
    const worn2 = make([BRIDGE], { patch: { inventory: [{ id: 'acc_cutproof_collar', qty: 1 }] } })
    worn2.commit(equip(worn2.k, worn2.state, 'pc', 'acc_cutproof_collar'))
    expect(crit(worn2, ['physical'])).toBe(0)
  })
})

describe('0kq-XA2 藏刃、急救帶：每場第一次拔刀、用藥不花行動點', () => {
  it('飾品的被動是 battle_status（free_draw_once／free_item_once），說明寫出每場第一次', () => {
    expect(items.get('acc_sheath_leg_band')!.effects).toEqual([{ battle_status: 'free_draw_once' }])
    expect(items.get('acc_injector_leg_band')!.effects).toEqual([{ battle_status: 'free_item_once' }])
    expect(items.get('acc_sheath_leg_band')!.desc).toMatch(/每場戰鬥第一次換武器（拔刀）不花行動點/)
    expect(items.get('acc_injector_leg_band')!.desc).toMatch(/每場戰鬥第一次用道具（用藥）不花行動點/)
  })

  it('藏刃：戴著時戰鬥一開始單位就有 free_draw_once，換武器的行動點 −99（不扣到負數）；沒戴沒有', () => {
    const g = make([BRIDGE], { patch: { inventory: [{ id: 'acc_sheath_leg_band', qty: 1 }] } })
    g.commit(equip(g.k, g.state, 'pc', 'acc_sheath_leg_band'))
    expect(wornPassives(g.k, g.state, 'pc')).toContainEqual(expect.objectContaining({ battle_status: 'free_draw_once' }))
    const u = fight(g)
    expect(hasStatus(u, 'free_draw_once')).toBe(true)
    const r = new BattleRun(g.k, g.state, clone(g.battle!))
    expect(sumOf(r.mods('action_ap', r.unit('a1'), undefined, undefined, ['swap']))).toBe(-99)
    expect(hasStatus(fight(make()), 'free_draw_once')).toBe(false)
  })

  it('急救帶：第一次用道具不花行動點、狀態用掉就沒了；第二次照常花 1 點', () => {
    const g = make([BRIDGE], { patch: { inventory: [{ id: 'acc_injector_leg_band', qty: 1 }, { id: 'it_medgel_1', qty: 2 }] } })
    g.commit(equip(g.k, g.state, 'pc', 'acc_injector_leg_band'))
    g.commit({ kind: 'system', action: 'gear.quick', location: {}, party: [], timeline: [], changes: [{ op: 'gear.quick', id: 'pc', items: [{ item: 'it_medgel_1', qty: 2 }] }], outcome: { result: 'ok', summary: '整理快取格。' } })
    const u = fight(g)
    expect(hasStatus(u, 'free_item_once')).toBe(true)
    u.hp!.now = 10
    const ap = u.ap.now
    const use = () => g.battleAct({ action: 'item', target: { unit: 'a1' }, pick: { item: 'it_medgel_1' } })
    expect(use().status).toBe('applied')
    const after = g.state.battle!.units.a1!
    expect(after.ap.now).toBe(ap)
    expect(hasStatus(after, 'free_item_once')).toBe(false)
    expect(use().status).toBe('applied')
    expect(g.state.battle!.units.a1!.ap.now).toBe(ap - 1)
  })
})

describe('0kq-XA2 白手套裝甲女僕服：防掃描 1', () => {
  it('兩個等級的設計圖都帶 scan_block 1，說明寫出實際效果；緋櫻的不帶', () => {
    for (const id of ['arm_whiteglove_armored_maid_3', 'arm_whiteglove_armored_maid_4']) {
      expect(bps.get(id)!.effects).toEqual([{ stat: 'scan_block', amount: 1, label: '裝甲制服' }])
      expect(bps.get(id)!.desc).toMatch(/掃描掃不到身上最小的一把小型武器/)
      expect(bps.get(id)!.desc).not.toMatch(/過得了/)
    }
    for (const id of ['arm_hizakura_armored_maid_3', 'arm_hizakura_armored_maid_4']) expect(bps.get(id)!.effects).toBeUndefined()
  })

  it('穿著時衍生數值 scan_block 1（沒穿是 0）', () => {
    const g = make([BRIDGE], { patch: { inventory: [{ id: 'arm_whiteglove_armored_maid_3', qty: 1, data: { uid: 'm1', parts: {} } }] } })
    expect(g.k.stats.stat(g.state, 'pc', 'scan_block')).toBe(0)
    g.commit(equip(g.k, g.state, 'pc', 'm1'))
    expect(g.k.stats.stat(g.state, 'pc', 'scan_block')).toBe(1)
  })
})

describe('0kq-XA2 機甲骨架：特性與說明', () => {
  const traitIds = (f: Rec): string[] => (f.traits ?? []).flatMap((t: Rec | string) => (typeof t === 'string' ? [t] : typeof t.id === 'string' ? [t.id] : Object.keys(t)))

  it('每一筆骨架都有說明（完整句）；特性照 ITEMS 14.2 節的「特性」欄', () => {
    for (const f of listOf('mech_frame')) {
      expect(typeof f.desc, f.id).toBe('string')
      expect(f.desc, f.id).toMatch(/。$/)
      expect(f.desc, f.id).not.toMatch(/未生效/)
    }
    const want: Record<string, string[]> = {
      mf_mustang: ['tough', 'unhackable_frame'], mf_idol_warrior_mech: ['show', 'open_deep'], mf_sword: ['spirit'], mf_paladin: ['external_link'],
      mf_jury_mech: ['unstable', 'overspec'], mf_salvager: ['echo_takeover'], mf_proto_zero: ['overspec'], mf_chick: ['show', 'open_deep', 'twin_seat'],
      mf_m_40_wartime_type: [], mf_valkyrie: [], mf_magpie_bridge: [], mf_itasha_armor: [], mf_old_seven: [],
    }
    for (const f of listOf('mech_frame')) {
      const series = (f.series as string | undefined) ?? f.id
      expect(traitIds(f), f.id).toEqual(want[series])
    }
  })

  it('耐操的參數寫成 DATA 7.6 節範例的樣子；鵲橋的輕連結是 links 1', () => {
    for (const id of ['mf_mustang_2', 'mf_mustang_3', 'mf_mustang_4']) expect(frames.get(id)!.traits).toEqual([{ id: 'tough', per_battle: 1, effect: 'crit_to_hit' }, { unhackable_frame: true }])
    for (const id of ['mf_magpie_bridge_2', 'mf_magpie_bridge_3']) expect(frames.get(id)!.links).toBe(1)
    expect(listOf('mech_frame').filter((f) => f.links !== undefined).map((f) => f.id)).toEqual(['mf_magpie_bridge_2', 'mf_magpie_bridge_3'])
  })

  it('說明只寫引擎做得到的：沒有戰時零件、同步加成較高、觀看數', () => {
    for (const f of listOf('mech_frame')) expect(f.desc, f.id).not.toMatch(/戰時零件|同步的加成較高|觀看數|資料回傳/)
  })
})

describe('0kq-XA2 零件的死鍵說明', () => {
  it('物品說明裡沒有「電量」的句子（引擎沒有電量機制）', () => {
    for (const e of listOf('item')) expect(String(e.desc ?? ''), e.id).not.toMatch(/電量/)
  })
})

describe('0kq-XA2 熱能與電磁投擲物：說明的骰數是實際擲的', () => {
  /** 資料的 dice 減 1（熱能與電磁類型少一顆），最少 1 顆 */
  const actual = (id: string): number => {
    const e = (items.get(id)!.use.effects as Rec[])[0]
    return Math.max(1, e.dice + (RULES_PACK.content.damage_type as Rec[]).find((d) => d.id === e.type)!.dice)
  }

  it('傷害類型 thermal、em 的骰數是 −1', () => {
    for (const t of ['thermal', 'em']) expect((RULES_PACK.content.damage_type as Rec[]).find((d) => d.id === t)!.dice).toBe(-1)
  })

  it('祝融、EG-1、一綑炸藥共 9 件：說明的 NdN 等於實際擲的骰數', () => {
    const expected: Record<string, string> = {
      it_incendiary_zhurong_1: '1d6', it_incendiary_zhurong_2: '1d6', it_incendiary_zhurong_3: '2d6', it_incendiary_zhurong_4: '3d6',
      it_em_grenade_eg1_1: '1d6', it_em_grenade_eg1_2: '1d6', it_em_grenade_eg1_3: '2d6', it_em_grenade_eg1_4: '2d6', it_dynamite_bundle: '2d6',
    }
    expect(Object.keys(expected)).toHaveLength(9)
    for (const [id, dice] of Object.entries(expected)) {
      expect(`${actual(id)}d6`, id).toBe(dice)
      const desc = String(items.get(id)!.desc)
      const grade = /_(\d)$/.exec(id)
      if (grade) {
        const roman = ['I', 'II', 'III', 'IV'][Number(grade[1]) - 1]
        expect(desc, id).toMatch(new RegExp(`(?<!I)${roman} ${dice}`))
      } else expect(desc, id).toContain(`熱能 ${dice}`)
    }
  })
})
