import type { Change, ContentEntry, GameState, Kernel } from '@engine/src'
import { grantChanges } from '@engine/src/features/mech'
import { coreRow, patchCore } from './core'

/**
 * 示意世界包的機甲部分（M6-ui-mech；dev/work/M6-ui-mech.md 第 6 項）：一場「徒步小隊對女武神」的戰鬥情境——我方沒有機甲，對面是穿著機甲的精英機師，
 * 機甲啟動、換檔、主砲充能、停機、開艙、部位瞄準都打得出來。
 * 整份是資料（敵人、骨架、機甲武器、遭遇），沒有任何規則；數字是示意的，正式內容等潤色後經世界編輯器匯入。不放進 engine/data。測試自帶更小的一份。
 * 開新局的選項「機甲的示範戰鬥」只有示意模式開著才出現：開局之後直接進這一場（見 NewGameScreen）。
 */
type Rec = Record<string, unknown>

export const DEMO_MECH_ENCOUNTER = 'enc_demo_valkyrie'
export const DEMO_MECH_FRAME = 'mf_demo_valkyrie_4'

const mech_weapon: Rec[] = [
  { id: 'mw_demo_gun', name: '雙聯機槍', class: 'lmg', grade: 4, dice: 6, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'] },
  { id: 'mw_demo_blade', name: '高頻刃臂', class: 'melee', grade: 4, dice: 6, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee', 'pierce'] },
  { id: 'mw_demo_cannon', name: '主砲', class: 'heavy', grade: 4, dice: 10, type: 'thermal', range: [3, 7], mag: 1, cover_mult: 2, traits: ['blast', 'charge'], ap: 2 },
]
const mech_frame: Rec[] = [
  { id: DEMO_MECH_FRAME, name: '女武神', grade: 4, durability: 70, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 2, 1], backlash: [10, 20, 30, 50], stock: ['mw_demo_gun', 'mw_demo_cannon'] },
]
const enemy: Rec[] = [{
  id: 'en_demo_valkyrie', name: '女武神的機師', faction: 'hizakura', rank: 'elite', grades: [3, 5], kind: 'mech', mode: 'lethal',
  mech: { frame: DEMO_MECH_FRAME }, position: { prefer: [2, 3] }, weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 },
  desc: '她把機甲停在巷口：停機坪上的一具示意用的戰姬。精英第 2 輪就會穿上它。',
}]
const encounter: Rec[] = [{
  id: DEMO_MECH_ENCOUNTER, name: '示範的戰鬥：徒步小隊對女武神', grade: 4, kind: 'normal', cover: 'medium', traits: false,
  foes: [{ enemy: 'en_demo_valkyrie' }],
}]

// ---- 己方的機甲（M6-ui-garage）：野馬一個系列（II～IV，升級用）、偵察機與獵犬各一副（備援路線的墳場與標售抽得到）、板材與四種輔助零件、機甲殘件 ----
export const DEMO_OWN_FRAME = 'mf_demo_mustang_2'
const own_frame = (id: string, name: string, grade: number, o: Rec): Rec => ({
  id, name, grade, armor_bonus: 3, ap_bonus: 2, duration: '2+sync', backlash: [10, 20, 30, 50], repair_coef: 0.7, stock: ['mw_demo_smg'], ...o,
})
const own_frames: Rec[] = [
  own_frame('mf_demo_scout_1', '偵察機', 1, { durability: 33, hardpoints: [1, 2, 1], frame_price: 1800, repair_coef: 1 }),
  own_frame('mf_demo_mustang_2', '野馬', 2, { series: 'mustang', durability: 43, hardpoints: [2, 3, 1], frame_price: 5040 }),
  own_frame('mf_demo_mustang_3', '野馬', 3, { series: 'mustang', durability: 54, hardpoints: [2, 3, 2], frame_price: 6480 }),
  own_frame('mf_demo_mustang_4', '野馬', 4, { series: 'mustang', durability: 68, hardpoints: [2, 3, 3], frame_price: 8280 }),
  own_frame('mf_demo_hound_2', '獵犬', 2, { durability: 40, hardpoints: [2, 2, 2], frame_price: 4800, repair_coef: 1 }),
]
const own_weapons: Rec[] = [
  { id: 'mw_demo_smg', name: '衝鋒機砲', class: 'lmg', grade: 2, dice: 4, type: 'physical', range: [2, 5], mag: 3, cover_mult: 1, traits: [], price: 3600 },
  { id: 'mw_demo_ram', name: '撞角', class: 'melee', grade: 2, dice: 3, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'], price: 4000 },
]
const own_part = (id: string, name: string, type: string, grade: number): Rec => ({
  id, name, type, material: 'mech', brand: '星旗', grade, price: 150 * grade, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {},
})
const own_parts: Rec[] = [
  own_part('pt_mech_plate_2', '機甲板材 II', 'plate', 2), own_part('pt_mech_plate_3', '機甲板材 III', 'plate', 3),
  own_part('pt_mech_sensor_2', '機甲感測器 II', 'sensor', 2), own_part('pt_mech_power_2', '機甲電源 II', 'power', 2),
  own_part('pt_mech_actuator_2', '機甲致動器 II', 'actuator', 2), own_part('pt_mech_neuron_2', '機甲機械神經元 II', 'neuron', 2),
  own_part('pt_mech_power_3', '機甲電源 III', 'power', 3), own_part('pt_mech_actuator_3', '機甲致動器 III', 'actuator', 3),
]
const own_items: Rec[] = [
  { id: 'mech_scrap_mf_demo_mustang_2', name: '野馬的機甲殘件', desc: '一件機甲殘件，一件抵兩件零件。', category: 'misc', grade: 2, size: 1, legal: 'free', kind: 'mech_scrap', frame: 'mf_demo_mustang_2' },
]
/** 規則表只補備援路線的清單（其餘照 engine/data 的 default）：墳場抽哪幾副、標售有哪幾副 */
const own_rule: Rec[] = (() => {
  const base = coreRow('mech_rule') as { routes?: Record<string, Record<string, unknown>> }
  const routes = base.routes ?? {}
  return [patchCore('mech_rule', 'default', {
    routes: {
      ...routes,
      yard: { ...(routes.yard ?? {}), pool: ['mf_demo_scout_1', 'mf_demo_mustang_2', 'mf_demo_mustang_3', 'mf_demo_hound_2'] },
      retire: { ...(routes.retire ?? {}), pool: ['mf_demo_mustang_3', 'mf_demo_hound_2'], guarantors: [] },
      exclude: [],
    },
  })]
})()

export function mechContent(): Record<string, ContentEntry[]> {
  return {
    mech_weapon: [...mech_weapon, ...own_weapons], mech_frame: [...mech_frame, ...own_frames], enemy, encounter,
    mech_rule: own_rule, part: own_parts, item: own_items,
  } as unknown as Record<string, ContentEntry[]>
}

/** 開新局的選項「開局給一具機甲」：主角拿到一具 II 級的野馬（背在身上，大修過），背包裡帶板材與零件。給的是引擎的 mech_grant 的變更。 */
const OWN_BAG: Array<[string, number]> = [
  ['pt_mech_plate_2', 6], ['pt_mech_plate_3', 3], ['pt_mech_sensor_2', 1], ['pt_mech_power_2', 1], ['pt_mech_actuator_2', 2], ['pt_mech_neuron_2', 2],
  ['pt_mech_power_3', 1], ['pt_mech_actuator_3', 1], ['mech_scrap_mf_demo_mustang_2', 1], ['mw_demo_ram', 1],
]
export function demoMechOwnChanges(k: Kernel, state: GameState): Change[] {
  const pc = state.pc
  if (!pc) return []
  const grant = grantChanges(k, state, { kind: 'mech_grant', frame: DEMO_OWN_FRAME, pilot: pc, where: 'carried' })
  return [...grant, ...OWN_BAG.map(([id, qty]) => ({ op: 'item', id, qty }) as unknown as Change)]
}
