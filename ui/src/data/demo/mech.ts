import type { ContentEntry } from '@engine/src'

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

export function mechContent(): Record<string, ContentEntry[]> {
  return { mech_weapon, mech_frame, enemy, encounter } as unknown as Record<string, ContentEntry[]>
}
