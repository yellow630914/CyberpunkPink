// 0kq-XA：裝備的「近似」與「補機制」，用正式包（engine/packs/base/pack.json）與正式的戰鬥狀態驗收。（不變式 3991～3996）
// 規格：docs/gear/ITEMS.md（甲殼背甲、貓之手、白銀出勤包、燭龍、電漿劍、最後一發、冷卻劑、抓鉤槍、迴圈攝影機、沉默的鉻）；dev/work/0kq-A.md。
// 做法：資料那一層直接看正式包的欄位；會動的（睡眠回復率、戰鬥動作、被動掛狀態、掃描）把真的設計圖放進一局跑。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, ContentPack } from '../../src'
import { clone } from '../../src'
import { RULES_PACK } from '../../data'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { cyberwareFeature } from '../../src/features/cyberware'
import { equip, gearFeature, wornPassives } from '../../src/features/gear'
import { medicalFeature } from '../../src/features/medical'
import { restFeature } from '../../src/features/rest'
import { enemyUnit, makeGame } from '../../src/testkit'
import { byId, listOf } from '../helpers/0cs-pack'

type Rec = Record<string, any>

const bps = byId('blueprint')
const items = byId('item')

/** 正式包的設計圖與零件 + 正式的規則（戰鬥狀態、傷害類型、技能、武器類別）；物品那一種不進這一局（它們要的功能太多），資料那一層的檢查直接讀正式包 */
const RULES = Object.fromEntries(['battle_status', 'damage_type', 'battle_mode', 'weapon_class', 'skill'].map((k) => [k, (RULES_PACK.content as Rec)[k]]))
const pack = (): ContentPack => ({
  id: 'xa_test',
  content: { ...clone(RULES), blueprint: clone(listOf('blueprint')).map(({ available: _a, ...b }: Rec) => b), part: clone(listOf('part')) },
}) as unknown as ContentPack
const PARAMS = { sensitivity: 50, tolerance: 30, craving: 30, docility: 30 }
const piece = (uid: string, bp: string, slot: string): Rec => ({ uid, bp, slot, parts: {}, sink: 3, at: 0 })
const BRIDGE = piece('b1', 'cyb_hive_generic_100', 'bridge')

function make(pieces: Rec[] = [BRIDGE], more: Rec = {}) {
  const { game } = makeGame({
    features: [characterFeature, combatFeature, cyberwareFeature, gearFeature, medicalFeature, restFeature], content: [pack()], seed: 7,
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
const act = (g: G, input: Parameters<G['battleAct']>[0]) => {
  const r = g.battleAct(input)
  expect(r.reasons ?? []).toEqual([])
  expect(r.status).toBe('applied')
  return r
}

describe('0kq-XA 甲殼背甲：睡一覺回復率 +5 個百分點', () => {
  it('兩個等級的設計圖都帶 sleep_recover_pct +5，裝上之後衍生數值 +5', () => {
    for (const id of ['cyb_shell_backplate_sprout', 'cyb_shell_backplate_bloom']) {
      expect(bps.get(id)!.effects).toContainEqual({ stat: 'sleep_recover_pct', amount: 5, label: '甲殼癒合' })
      expect(bps.get(id)!.desc).not.toMatch(/未生效/)
    }
    const g = make([BRIDGE, piece('s1', 'cyb_shell_backplate_sprout', 'torso')])
    expect(g.k.stats.stat(g.state, 'pc', 'sleep_recover_pct')).toBe(5)
    expect(g.k.stats.stat(make().state, 'pc', 'sleep_recover_pct')).toBe(0)
  })
})

describe('0kq-XA 貓之手：每場一次的爆發', () => {
  it('動作：0 點行動點、每場一次；用了之後下一次攻擊多一顆傷害骰（狀態 claw_burst），自己感載 +4', () => {
    for (const id of ['cyb_cat_paw_mod1', 'cyb_cat_paw_mod2', 'cyb_cat_paw_mod3']) {
      const a = bps.get(id)!.battle.actions[0]
      expect(a).toMatchObject({ ap: 0, uses: { battle: 1 }, do: [{ op: 'status', status: 'claw_burst' }, { op: 'load', amount: 4, type: 'neural', exact: true }] })
    }
    const g = make([BRIDGE, piece('c1', 'cyb_cat_paw_mod1', 'arm_l')])
    const u = fight(g)
    const id = 'cyber_claw_burst_cat_paw_mod1'
    const ap = u.ap.now
    const load0 = u.load?.now ?? 0
    act(g, { action: id })
    const after = g.state.battle!.units.a1!
    expect(after.ap.now).toBe(ap)
    expect(after.statuses.some((s) => s.id === 'claw_burst')).toBe(true)
    expect(after.load!.now).toBe(load0 + 4)
    // 每場一次
    expect(g.battleAct({ action: id }).status).toBe('refused')
  })

  it('狀態資料：傷害骰 +1、到下一次攻擊結束', () => {
    const st = (RULES_PACK.content.battle_status as Rec[]).find((s) => s.id === 'claw_burst')!
    expect(st).toMatchObject({ mods: { dice: 1 }, until: 'next_attack', kind: 'buff' })
  })
})

describe('0kq-XA 白銀出勤包：戰鬥中替自己急救一次', () => {
  it('動作：2 點行動點、每場一次，回 8 點生命（同急救凝膠 I）', () => {
    const a = bps.get('cyb_silver_duty_pack')!.battle.actions[0]
    expect(a).toMatchObject({ ap: 2, uses: { battle: 1 }, do: [{ op: 'heal', amount: 8 }, { op: 'cleanse', by: 'first_aid' }, { op: 'treat' }] })
    const g = make([BRIDGE, piece('w1', 'cyb_silver_duty_pack', 'torso')])
    const u = fight(g)
    u.hp!.now = 10
    const ap = u.ap.now
    act(g, { action: 'cyber_silver_aid' })
    const after = g.state.battle!.units.a1!
    expect(after.hp!.now).toBe(18)
    expect(after.ap.now).toBe(ap - 2)
    after.ap.now = after.ap.max
    expect(g.battleAct({ action: 'cyber_silver_aid' }).status).toBe('refused')
  })
})

describe('0kq-XA 燭龍與電漿劍：熱能傷害', () => {
  it('四張設計圖都帶 fx thermal；熱能的定義是無視一半護甲、命中燃燒', () => {
    for (const id of ['wpn_torch_dragon_3', 'wpn_torch_dragon_4', 'wpn_plasma_sword_knight', 'wpn_plasma_sword_lord']) expect(bps.get(id)!.fx).toEqual({ type: 'thermal' })
    const t = (RULES_PACK.content.damage_type as Rec[] | undefined)?.find((d) => d.id === 'thermal')
    expect(JSON.stringify(t ?? {})).toMatch(/burning/)
  })
})

describe('0kq-XA 最後一發：每場戰鬥的第一發特別準', () => {
  it('設計圖帶被動 battle_status last_shot_aim；拿在手上時被動清單裡有它，狀態資料是命中 +1、到下一次攻擊', () => {
    expect(bps.get('wpn_last_shot')!.effects).toEqual([{ battle_status: 'last_shot_aim' }])
    const st = (RULES_PACK.content.battle_status as Rec[]).find((s) => s.id === 'last_shot_aim')!
    expect(st).toMatchObject({ mods: { hit: 1 }, until: 'next_attack' })
    const g = make([BRIDGE], { patch: { inventory: [{ id: 'wpn_last_shot', qty: 1, data: { uid: 'ls1', parts: {} } }] } })
    g.commit(equip(g.k, g.state, 'pc', 'ls1'))
    expect(wornPassives(g.k, g.state, 'pc')).toContainEqual(expect.objectContaining({ battle_status: 'last_shot_aim' }))
    const u = fight(g)
    expect(u.statuses.some((s) => s.id === 'last_shot_aim')).toBe(true)
  })
})

describe('0kq-XA 冷卻劑：同步開不到深檔與全檔', () => {
  it('四個等級的藥都在副作用裡壓 sync_cap_max −2（與敏感度 −20）', () => {
    for (const n of [1, 2, 3, 4]) {
      const side = items.get(`it_coolant_${n}`)!.drug.side as Rec[]
      expect(side).toContainEqual({ stat: 'sync_cap_max', amount: -2 })
      expect(side).toContainEqual({ stat: 'bridge_sensitivity', amount: -20 })
      expect(items.get(`it_coolant_${n}`)!.desc).not.toMatch(/未生效/)
    }
  })
})

describe('0kq-XA 抓鉤槍：運動檢定 +2', () => {
  it('物品帶運動技能的檢定加值 +2（工具，最高一件）', () => {
    expect(items.get('tool_grapple_gun')!.effects).toEqual([{ check: { skills: ['athletics'] }, amount: 2, best: 'tool:grapple_gun', label: '抓鉤槍' }])
  })
})

describe('0kq-XA 迴圈攝影機：讓一個敵人看不到你', () => {
  it('內海的用法：先過防火牆檢定，過了掛 lost_track；I 一回合、II 兩回合', () => {
    for (const [n, turns] of [[1, undefined], [2, 2]] as const) {
      const eff = items.get(`it_script_loop_camera_${n}`)!.use.effects as Rec[]
      expect(eff[0]).toMatchObject({ op: 'check', stop: true })
      expect(eff[1]).toEqual({ op: 'status', status: 'lost_track', ...(turns ? { turns } : {}) })
    }
    const st = (RULES_PACK.content.battle_status as Rec[]).find((s) => s.id === 'lost_track')!
    expect(st).toMatchObject({ turns: 1 })
  })
})

describe('0kq-XA 沉默的鉻：防掃描', () => {
  it('戴著時 scan_block 1（掃描讀不到最小的一件義體）', () => {
    expect(items.get('acc_port_cover_choker')!.effects).toContainEqual({ stat: 'scan_block', amount: 1 })
  })
})

describe('0kq-XA 說明裡不留「未生效」', () => {
  it('設計圖與物品的說明都沒有「未生效」', () => {
    for (const e of [...listOf('blueprint'), ...listOf('item')]) expect(String(e.desc ?? '')).not.toMatch(/未生效/)
  })
})
