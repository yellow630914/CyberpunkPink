// 工單 0km-W5：構裝資料。依據 dev/work/0km-plan.md 第 3 節與附錄 A、DECISIONS 2026-12-18 的四批；
// 資料出處 docs/gear/ITEMS.md 11.2～11.4、11.6、13 節的「效果碼、進階碼、終極碼、武器碼」欄（tools/import/items.py 的 construct_codes）。
// 讀正式包；重建（build_all）前是紅的。新的不變式 3906～3910（dev/invariants.md）。
import { describe, expect, it } from 'vitest'
import type { BattleSetup } from '../../src'
import { BattleRun, clone, setupBattle } from '../../src'
import { constructProblems } from '../../src/features/deck/model'
import { constructWarnings } from '../../src/features/netcombat/construct'
import { noTagsBlock } from '../../src/core/battle/registry'
import { laceUnit, netAvatar } from '../../src/testkit'
import { byId, listOf, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

const C = byId('construct')
const get = (id: string): Rec => {
  const e = C.get(id)
  if (!e) throw new Error(`正式包沒有構裝 ${id}`)
  return e
}

describe('0km-W5：構裝資料整張', () => {
  it('共 139 筆；每一筆過格式檢查，載入沒有查不到的狀態或效果', () => {
    const g = packGame(7)
    expect(listOf('construct')).toHaveLength(139)
    const bad = listOf('construct').map((e) => ({ id: e.id, p: constructProblems(g.k, e) })).filter((x) => x.p.length)
    expect(bad).toEqual([])
    expect(constructWarnings(g.k)).toEqual([])
  })

  it('迷宮館的比賽版照抄 I 級的新鍵（效果碼沒有漏）', () => {
    const KEYS = ['do', 'mods', 'mod_tags', 'gear_mods', 'vs', 'subnet', 'start_status', 'on_attack', 'on_turn_start', 'on_overload', 'unit_tags', 'area', 'jam_immune', 'jam_turns', 'jam_count', 'vs_overlay', 'min_gear', 'target', 'advanced', 'ultimate']
    const FROM: Record<string, string> = { cs_maze_starter_pistol: 'cs_starter_pistol_1', cs_maze_heat_shroud: 'cs_heat_shroud_1', cs_maze_light_blade: 'cs_light_blade_1', cs_maze_probe: 'cs_probe_1' }
    for (const [id, from] of Object.entries(FROM)) {
      const m = get(id)
      const src = get(from)
      for (const k of KEYS) expect(m[k], `${id}.${k}`).toEqual(src[k])
    }
    expect(get('cs_maze_light_blade').do).toBeDefined()
    expect(get('cs_maze_starter_pistol').jam_immune).toBe(true)
  })
})

describe('0km-W5：武器構裝', () => {
  it('光刃：基本的無聲、進階換位、終極停用防護（差額，不是總數）', () => {
    const e = get('cs_light_blade_4')
    expect(e.do).toEqual([{ op: 'net.trace', amount: -3, who: 'self', if: 'downed' }])
    expect(e.advanced).toEqual({ do: [{ op: 'status', status: 'slow_move' }] })
    expect(e.ultimate).toEqual({ do: [{ op: 'net.jam', slot: 'defense', turns: 1 }] })
    expect(get('cs_light_blade_2').advanced).toBeUndefined()
    expect(get('cs_light_blade_3').ultimate).toBeUndefined()
  })
  it('祈禱刃與審判與懺悔：淺檔不能用', () => {
    for (const id of ['cs_prayer_blade_2', 'cs_confession_2', 'cs_judgment_3']) expect(get(id).min_gear, id).toBe('deep')
  })
  it('審判：打相鄰兩格、IV 級三格；自己因它過載沉溺 +1', () => {
    expect(get('cs_judgment_3').area).toEqual({ cells: 2 })
    expect(get('cs_judgment_4').ultimate).toEqual({ area: { cells: 3 } })
    expect(get('cs_judgment_3').on_overload).toEqual([{ op: 'sink', amount: 1, who: 'self' }])
  })
  it('靜電：停用兩回合（III）、一次兩個（IV）；不再有遮蔽倍率 ×2 的鍵', () => {
    expect(get('cs_static_3').advanced).toEqual({ jam_turns: 2 })
    expect(get('cs_static_4').ultimate).toEqual({ jam_count: 2 })
    for (const e of listOf('construct')) if (e.id === 'cs_static_4' || e.id === 'cs_static_1') expect(e.vs_overlay).toBeUndefined()
  })
  it('入門手槍：從不卡彈、命中 −1；聖歌只對快感型的敵人', () => {
    expect(get('cs_starter_pistol_1')).toMatchObject({ mods: { hit: -1 }, jam_immune: true })
    expect(get('cs_hymn_2')).toMatchObject({ mods: { dice: 1 }, vs: ['pleasure_foe'] })
  })
  it('夜巡與長夜：穿透防護來自原型，資料不重寫 pierce', () => {
    expect(JSON.stringify(get('cs_night_patrol_4'))).not.toContain('pierce')
    expect(get('cs_night_patrol_3').advanced).toEqual({ vs_overlay: { kinds: ['wall', 'node'], cover_mult: 2 } })
    expect(get('cs_long_night_3').advanced).toEqual({ mods: { action_ap: -1 }, mod_tags: ['weapon_attack'] })
    expect(get('cs_long_night_4').ultimate).toEqual({ mods: { crit_margin: -1 } })
  })
  it('洗版機：掃射才加追蹤度、IV 級掛 sweep_ram_2（W3 的 sweep 標籤做好之前不會觸發）', () => {
    expect(get('cs_spam_flooder_1').on_attack).toEqual([{ op: 'net.trace', amount: 2, who: 'self', when_tags: ['sweep'] }])
    expect(get('cs_spam_flooder_4').ultimate).toEqual({ on_attack: [{ op: 'status', status: 'sweep_ram_2', who: 'self', when_tags: ['sweep'] }] })
  })
})

describe('0km-W5：防護構裝', () => {
  it('散熱罩：III 級基本 −1 加進階 −1（合計 2）', () => {
    const e = get('cs_heat_shroud_3')
    expect(e.on_turn_start).toEqual([{ op: 'vent', amount: 1, who: 'self' }])
    expect(e.advanced).toEqual({ on_turn_start: [{ op: 'vent', amount: 1, who: 'self' }] })
    expect(get('cs_heat_shroud_2').advanced).toBeUndefined()
  })
  it('誘餌：每一級先收掉上一級的狀態再掛新的（不疊）', () => {
    expect(get('cs_decoy_1').on_turn_start).toEqual([{ op: 'status', status: 'decoy_ready_2', who: 'self' }])
    expect(get('cs_decoy_3').advanced.on_turn_start).toEqual([{ op: 'unstatus', status: 'decoy_ready_2', who: 'self' }, { op: 'status', status: 'decoy_ready_3', who: 'self' }])
    expect(get('cs_decoy_4').ultimate.on_turn_start).toEqual([{ op: 'unstatus', status: 'decoy_ready_3', who: 'self' }, { op: 'status', status: 'decoy_ready_4', who: 'self' }])
  })
  it('聖盾：II 級（防護 4）不加追蹤度，III、IV 才加；相鄰一格的隊友', () => {
    expect(get('cs_holy_shield_2').mods).toBeUndefined()
    expect(get('cs_holy_shield_3').mods).toEqual({ trace_round: 1 })
    expect(get('cs_holy_shield_3').advanced.on_turn_start).toEqual([{ op: 'status', status: 'shield_share_2', who: 'adjacent' }])
    expect(get('cs_holy_shield_4').ultimate.on_turn_start).toEqual([{ op: 'status', status: 'bodyguard', who: 'adjacent' }])
  })
  it('懺悔室：深檔防護 +2；快感傷害不扣防護（用負的防護抵掉）；IV 級全檔倍率 ×2', () => {
    for (const [id, g] of [['cs_confessional_2', 3], ['cs_confessional_3', 4], ['cs_confessional_4', 5]] as const) {
      const e = get(id)
      expect(e.min_gear).toBe('deep')
      expect(e.gear_mods).toEqual({ deep: { armor: 2 } })
      expect(e.advanced).toEqual({ mods: { armor: -(g + 2) }, mod_tags: ['type:pleasure'] })
    }
    expect(get('cs_confessional_2').mods).toBeUndefined()
    expect(get('cs_confessional_3').mods).toEqual({ load_taken_pct: 25 })
    expect(get('cs_confessional_4').mods).toEqual({ load_taken_pct: 25 })
    expect(get('cs_confessional_4').ultimate).toEqual({ mods: { load_taken_pct: 75 } })
  })
  it('貞潔鎖：開打掛 chaste、快感不加沉溺；III 被釘住的 DC +4、IV 釘不住', () => {
    for (const id of ['cs_chastity_lock_3', 'cs_chastity_lock_4']) expect(get(id)).toMatchObject({ start_status: ['chaste'], unit_tags: ['no_sink:pleasure'], advanced: { mods: { resist: 4 }, mod_tags: ['pin'] } })
    expect(get('cs_chastity_lock_4').ultimate).toEqual({ unit_tags: ['no_pin'] })
  })
  it('客服窗：夜鶯子網每回合追蹤度 +1；進階、終極各掛一個狀態', () => {
    expect(get('cs_support_window_1')).toMatchObject({ mods: { trace_round: 1 }, subnet: 'nightingale' })
    expect(get('cs_support_window_3').advanced).toEqual({ start_status: ['zero_once'] })
    expect(get('cs_support_window_4').ultimate).toEqual({ start_status: ['guard_up_2'] })
  })
})

describe('0km-W5：工具、構裝體、沉船帶', () => {
  it('光學迷彩三級的狀態與持續', () => {
    expect(get('cs_optical_camo_2').do).toEqual([{ op: 'status', status: 'cloak_light', who: 'self' }])
    expect(get('cs_optical_camo_3').do).toEqual([{ op: 'status', status: 'cloaked', who: 'self', turns: 1, until: 'own_turn_start' }])
    expect(get('cs_optical_camo_4').do).toEqual([{ op: 'status', status: 'cloaked', who: 'self', until: 'battle_end' }])
  })
  it('探針：IV 級 probed_3；夜鶯子網追蹤度 +1', () => {
    expect(get('cs_probe_1').target).toBe('foe')
    expect(get('cs_probe_3').do[0]).toEqual({ op: 'status', status: 'probed_2' })
    expect(get('cs_probe_4').do).toEqual([{ op: 'status', status: 'probed_3' }, { op: 'net.trace', amount: 1, who: 'self', subnet: 'nightingale' }])
  })
  it('冷卻扇 4／6／8／12、鏡像、雜訊產生器、回填器的數字照表', () => {
    expect([1, 2, 3, 4].map((g) => get(`cs_cooling_fan_${g}`).do[0].amount)).toEqual([4, 6, 8, 12])
    expect([1, 2, 3, 4].map((g) => get(`cs_mirror_image_${g}`).do[0].status)).toEqual(['evade_2', 'evade_2', 'evade_3', 'evade_3'])
    expect([1, 2, 3, 4].map((g) => get(`cs_noise_generator_${g}`).do[0].status)).toEqual(['trace_quiet_1', 'trace_quiet_1', 'trace_quiet_2', 'trace_quiet_2'])
    expect([2, 3, 4].map((g) => get(`cs_backfiller_${g}`).mods.refill)).toEqual([1, 1, 2])
  })
  it('拆釘鉗：I、II 拆了加 5 點感載，III 不加；熔斷保險 III 留一半、IV 留滿', () => {
    expect(get('cs_stud_remover_1').do.map((x: Rec) => x.op)).toEqual(['net.unpin', 'load'])
    expect(get('cs_stud_remover_3').do.map((x: Rec) => x.op)).toEqual(['net.unpin'])
    expect(get('cs_fuse_breaker_3').on_overload.do[0]).toEqual({ op: 'net.ram', amount: 'spent', pct: 50, who: 'self', end_flash: true })
    expect(get('cs_fuse_breaker_4').on_overload.do[0]).toEqual({ op: 'net.ram', amount: 'spent', who: 'self', end_flash: true })
  })
  it('後門鑰匙＝破解；鉤索換位（0km-FU3 補了 net.swap）', () => {
    expect(get('cs_backdoor_key_1').do).toEqual([{ op: 'net.crack' }])
    for (const g of [1, 2, 3]) expect(get(`cs_grapple_line_${g}`).do[0]).toEqual({ op: 'net.swap' })
  })
  it('構裝體：巨大少女啟動觀看數 +3、天使像打兩格、鐵處女自動釘住', () => {
    expect(get('cs_body_giant_girl_1').on_activate).toEqual([{ op: 'live.heat', amount: 3, who: 'self' }])
    expect(get('cs_body_angel_statue_3').weapon.area).toEqual({ cells: 2 })
    expect(get('cs_body_iron_maiden_3').weapon.do).toEqual([{ op: 'net.pin', auto: true }])
  })
  it('改寫與讀取中的管理動作（W4 才有效果；現在只認名字）', () => {
    expect(get('cs_rewrite_3').admin).toEqual({ rewrite: { ram: 3, slots: 1 } })
    expect(get('cs_rewrite_4').admin).toEqual({ rewrite: { ram: 3, slots: 2 } })
    expect(get('cs_loading').admin).toEqual({ crack: { bonus: 6 }, seize: { bonus: 2 }, scramble: { ram: 2 } })
  })
  it('沉船帶：服務中斷、最後一班、還原點', () => {
    expect(get('cs_service_down').do[0]).toMatchObject({ op: 'count', key: 'service_down', at: 1 })
    expect(get('cs_last_train').unit_tags).toEqual(['breaker_first'])
    expect(get('cs_restore_point')).toMatchObject({ target: 'ally_self', do: [{ op: 'vent', amount: 15, who: 'target' }, { op: 'net.cover_reset', who: 'target' }] })
  })
})

describe('0km-W5：貞潔鎖真的擋快感型技能與誘惑', () => {
  const NET = { sync: 'standard', sync_max: 'full', broken: [] as string[] }
  const DECK = (id: string) => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: [{ id, class: 'defense', grade: 3 }] })
  const raw = (u: unknown) => ({ from: 'unit', unit: u })

  it('開打時掛 chaste、帶 no_sink:pleasure；戴著它不能用技能的誘惑與快感攻擊，沒戴的可以', () => {
    const g = packGame(7)
    const mk = (withLock: boolean) => {
      const a = netAvatar(1, 1, { ext: { net: NET, deck: withLock ? DECK('cs_chastity_lock_3') : { grade: 2, firewall: 12, slots: [], constructs: [] } } } as never)
      const f = laceUnit('minion', 1, { ext: { net: NET, deck: { grade: 2, firewall: 12, slots: [], constructs: [] } } } as never)
      const s = { mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(a)], foes: [raw(f)] } as BattleSetup
      const state = clone(g.state)
      const battle = clone(setupBattle(g.k, state, s).battle)
      state.battle = battle
      return { run: new BattleRun(g.k, state, battle), u: battle.units.a1! }
    }
    const locked = mk(true)
    expect(locked.u.statuses.map((x) => x.id)).toContain('chaste')
    expect(locked.u.tags).toContain('no_sink:pleasure')
    const free = mk(false)
    expect(free.u.statuses.map((x) => x.id)).not.toContain('chaste')
    for (const id of ['sk_socialite_in_character.tease', 'sk_socialite_look_here', 'sk_socialite_stay', 'sk_socialite_swoon', 'sk_socialite_dizzy', 'sk_socialite_poke', 'sk_socialite_city_fall']) {
      const def = g.k.battle.getAction(id)
      expect(def, id).toBeDefined()
      expect(noTagsBlock(locked.run, locked.u, def!), id).toContain('貞潔')
      expect(noTagsBlock(free.run, free.u, def!), id).toBeNull()
    }
  })
})
