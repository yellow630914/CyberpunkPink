// 測試基礎建設：M6 冒煙的機甲假資料（dev/work/M6-smoke.md 第 1 點；dev/adr/0021 第二、三節）。只給測試用，不放進 engine/data。
//
//   敵方    女武神（精英，mf_tw6_valkyrie_4）、戰姬機「咲」（首領，mf_tw6_saki_4：粒子刃加主砲）：ENEMIES 11.4 的兩款，數字照 tests/features/M6-mech-enemy.test.ts
//   己方    標準機（mf_tw6_std_1，I 級；示意的骨架）與兩把示意的武器（雙聯機槍、刃臂）；示意線結局的 mech_grant 也給這一款
//   機師樹  路數 pilot 與招牌技能「編隊」（sk_pilot_formation：主角要學會才開得動；夥伴看 ext.paths 的機師階）
//   設施    整備坑（fac_tw6_yard：mech_service yard）、修車廠（fac_tw6_shop：mech_service shop）；街區 tw6_garage（F1 整備坑、F2 修車廠）
//   物品    機甲殘件（mech_scrap_<骨架>）、標準機的板材（大修與送修要的）

type Rec = Record<string, unknown>

export const M6_MECH = {
  valkyrie: 'mf_tw6_valkyrie_4', saki: 'mf_tw6_saki_4', std: 'mf_tw6_std_1',
  enemyValkyrie: 'en_tw6_valkyrie', enemySaki: 'en_tw6_saki',
  yardType: 'fac_tw6_yard', shopType: 'fac_tw6_shop', garage: 'tw6_garage',
  formation: 'sk_pilot_formation', path: 'pilot',
} as const

const weapon = (id: string, name: string, o: Rec): Rec => ({ id, name, class: 'lmg', grade: 3, dice: 4, type: 'physical', range: [3, 6], cover_mult: 1, ...o })

/** 機甲武器：敵方兩款用的四把、己方標準機的兩把。 */
export const MECH_WEAPONS: Rec[] = [
  weapon('mw_tw6_blade', '刃臂', { class: 'melee', range: [1, 1], cover_mult: 0, traits: ['melee', 'pierce'] }),
  weapon('mw_tw6_smg', '衝鋒機砲', { class: 'smg', dice: 3, range: [2, 5], mag: 3, cover_mult: 0.5 }),
  weapon('mw_tw6_particle', '粒子刃', { class: 'melee', grade: 4, type: 'thermal', range: [1, 1], cover_mult: 0, traits: ['melee', 'burn'] }),
  weapon('mw_tw6_cannon', '主砲', { class: 'heavy', grade: 4, dice: 8, type: 'thermal', range: [3, 7], mag: 1, cover_mult: 2, traits: ['blast', 'charge'], ap: 2 }),
  weapon('mw_tw6_gun', '雙聯機槍', { grade: 1, range: [1, 6], mag: 4, traits: ['sweep'] }),
  weapon('mw_tw6_arm', '刃臂（標準機）', { class: 'melee', grade: 1, range: [1, 1], cover_mult: 0, traits: ['melee'] }),
]

const frame = (id: string, name: string, o: Rec): Rec => ({
  id, name, grade: 4, durability: 55, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 2, 2], backlash: [10, 20, 30, 50], stock: ['mw_tw6_blade', 'mw_tw6_smg'], ...o,
})

export const MECH_FRAMES: Rec[] = [
  frame(M6_MECH.valkyrie, '女武神', { brand: 'hizakura', durability: 49, armor_bonus: 3, hardpoints: [2, 1, 2], traits: ['resonance'] }),
  frame(M6_MECH.saki, '戰姬機「咲」', { brand: 'hizakura', stock: ['mw_tw6_particle', 'mw_tw6_cannon'], traits: ['show', 'open_deep'] }),
  frame(M6_MECH.std, '標準機', { brand: 'tw6', frame_price: 2000, grade: 1, durability: 33, armor_bonus: 4, ap_bonus: 2, hardpoints: [2, 2, 1], stock: ['mw_tw6_gun', 'mw_tw6_arm'] }),
]

const foe = (id: string, rank: string, mech: Rec, more: Rec = {}): Rec => ({
  id, name: `測試${id}`, desc: '測試用的敵方機師。', faction: 'f_corp', rank, grades: [1, 5], kind: 'mech', mech, loot: [{ mech_scrap: String(mech.frame) }],
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0.3 }, ...more,
})

export const MECH_ENEMIES: Rec[] = [
  foe(M6_MECH.enemyValkyrie, 'elite', { frame: M6_MECH.valkyrie }),
  foe(M6_MECH.enemySaki, 'boss', { frame: M6_MECH.saki }, { mods: { layers: 1 } }),
]

const scrap = (frame: string, name: string, grade: number): Rec => ({ id: `mech_scrap_${frame}`, name, desc: `${name}。`, category: 'misc', grade, size: 1, legal: 'free', price: 100, kind: 'mech_scrap', frame })

/** 殘件（enemies 的 mech_scrap 掉落、修理時一件抵兩件板材）。 */
export const MECH_ITEMS: Rec[] = [
  scrap(M6_MECH.valkyrie, '女武神殘件', 4),
  scrap(M6_MECH.saki, '戰姬機殘件', 4),
  scrap(M6_MECH.std, '標準機殘件', 1),
]

const part = (id: string, type: string): Rec => ({ id, name: `標準機的${type}`, type, material: 'mech', brand: 'tw6', grade: 1, price: 100, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} })
/** 送修與大修要的零件（板材、致動器、電源、機械神經元；I 級、標準機的牌子）。 */
export const MECH_PARTS: Rec[] = [part('pl_tw6_1', 'plate'), part('ac_tw6_1', 'actuator'), part('pw_tw6_1', 'power'), part('nr_tw6_1', 'neuron')]

/** 機師樹（只要招牌「編隊」：主角學會了才開得動自己的機甲）。 */
export const PILOT_PATH: Rec = {
  id: M6_MECH.path, name: '機師', tree: '機師：編隊', category: 'meat', signature: M6_MECH.formation, domains: { meat: 'strong', net: 'weak', opinion: 'none' },
  resonance: [1, 2, 3, 4, 5].map((tier) => ({ tier, cells: 1, text: `機師第 ${tier} 階。`, effect: { mods: [{ kind: 'overlay_hp', value: 1 }] } })),
}
export const PILOT_ABILITIES: Rec[] = [{
  id: M6_MECH.formation, name: '編隊', path: M6_MECH.path, category: 'meat', tier: 1, layer: 'signature', kind: 'passive', cap: 3, xp: 20, cells: 1, text: '編隊。', net: null, opinion: null, meat: { tags: ['drone_link'] },
}]

/** 整備的兩種設施與一塊車庫街區（F1 整備坑、F2 修車廠）。 */
export const MECH_FACILITY_TYPES: Rec[] = [
  { id: M6_MECH.yardType, name: '整備坑', mech_service: 'yard' },
  { id: M6_MECH.shopType, name: '修車廠', mech_service: 'shop' },
]
