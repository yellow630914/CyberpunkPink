// 0ep：正式包的飾品（style、effects、conceal）與護甲設計圖（quick、conceal、conceal_add、long、免疫的 unit_tag）。
// 規格：ITEMS 7.2、3.3 節；dev/work/盤點-道具效果落差.md 第 11～13、22 項；dev/work/0eo-0ep-items.md。對照表：tools/import/accessories.py、armor_extra.py。
// 內容用正式包 engine/packs/base/pack.json（疊在規則包上）；穿上之後的數字走引擎真正的 concealment、quickCapacity、wornPassives、styleOf。
// 不變式 3114：正式包的每一件飾品，規格有風格標籤的都有 style（另 9 件規格寫「—」）；背心的快取格、外套的藏匿量與免疫標籤穿上就算數。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Change, ItemEntry, ReportDraft } from '../../src'
import { RULES_PACK } from '../../data'
import { characterFeature } from '../../src/features/character'
import { concealment, equip, equipBlock, gearFeature, gearOf, styleOf } from '../../src/features/gear'
import { quickCapacity } from '../../src/features/gear/model'
import { wornPassives } from '../../src/features/gear/passive'
import type { Feature } from '../../src'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ITEMS = FORMAL.content.item as unknown as Array<ItemEntry & Rec>
const ACC = ITEMS.filter((i) => i.category === 'accessory')
const BPS = new Map((FORMAL.content.blueprint as Rec[]).map((b) => [b.id as string, b]))
const ARMOR = [...BPS.values()].filter((b) => b.kind === 'armor')

// 規格（ITEMS 7.2 節）「風格」欄寫「—」的 9 件：沒有風格標籤，不寫 style
const NO_STYLE = ['acc_barcode_cover_choker', 'acc_masterless_collar', 'acc_port_cover_choker', 'acc_holster_leg_strap', 'acc_brooch_camera', 'acc_shield_arm_band', 'acc_clockwork_key', 'acc_couple_ring', 'acc_intimate_piercing']

/** 正式包的戰鬥動作（飾品與工具的 battle_use，0km-W12／W14）要查得到效果；這裡只要名字，不執行。 */
const STUB_OPS: Feature = { id: 'stub_ops', install(k) { for (const op of ['status', 'load', 'damage']) k.battle.effect(op, 'stub_ops', () => {}) } }

function rig(inventory: Rec[]) {
  const { game } = makeGame({
    features: [characterFeature, gearFeature, TEST_COMBAT, STUB_OPS],
    // 規則包只取這幾種（其餘的規則表要全部功能才裝得下）；物品、設計圖、零件整份用正式包的
    content: [{ id: 'rules', content: { ...Object.fromEntries(['skill', 'style_tag', 'gear_rule'].map((k) => [k, (RULES_PACK.content as Rec)[k] ?? []])),
      // 0mn：護士服的被動掛 free_item_once，引用檢查要查得到（整份狀態表要戰鬥效果全裝上，只取這一筆）
      battle_status: (RULES_PACK.content as Rec).battle_status.filter((s: Rec) => s.id === 'free_item_once') } } as never, { id: 'formal', content: { item: FORMAL.content.item, blueprint: ARMOR.map(({ available: _a, ...b }) => b), part: FORMAL.content.part } } as never],
    pc: { attrs: { body: 12 } },
    patch: { inventory, time: { day: 3, hour: 10, minute: 0 } } as never,
  })
  return game
}
const step = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'test.step', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const made = (uid: string, bp: string): Rec => ({ id: bp, qty: 1, data: { uid, parts: structuredClone(BPS.get(bp)!.stock), state: 'new' } })
const wear = (g: ReturnType<typeof rig>, id: string): void => {
  expect(equipBlock(g.k, g.state, 'pc', id), id).toBeNull()
  g.commit(equip(g.k, g.state, 'pc', id))
}

describe('0ep：飾品', () => {
  it('71 件飾品（0km-CV 刪了翻譯耳夾與防錄耳釘）：規格有風格標籤的 62 件都有 style（{ tag, value }），風格欄寫「—」的 9 件沒有', () => {
    expect(ACC.length).toBe(71)
    for (const a of ACC) {
      if (NO_STYLE.includes(a.id)) expect(a.style, a.id).toBeUndefined()
      else {
        expect(a.style, a.id).toBeTruthy()
        expect(typeof a.style!.tag, a.id).toBe('string')
        expect(Number.isFinite(a.style!.value), a.id).toBe(true)
      }
    }
    expect(ACC.filter((a) => a.style).length).toBe(62)
  })

  it('說明寫「風格 +1」的（沒有條件的）style.value 是 1；公會銅章、換臉戒（有條件）是 0', () => {
    for (const a of ACC) {
      const plain = /(^|。|；)風格 \+1/.test(a.desc ?? '')
      if (plain && a.style) expect(a.style.value, a.id).toBe(1)
    }
    expect(ACC.find((a) => a.id === 'acc_guild_bronze_badge')!.style).toEqual({ tag: 'maid', value: 0 })
    expect(ACC.find((a) => a.id === 'acc_leather_collar')!.style).toEqual({ tag: 'goth', value: 1 })
  })

  it('effects：0ep 的那七件，照規格的數字；0km-W14 另外加了條件、親和、飾品的條件被動；0km-CV 加了胸針鏡頭與髮飾麥克風的 stat；0kq-XA2 加了喉當的要害門檻與藏刃、急救帶的被動狀態（表上有條件的那幾件，細節在 0km-W14 的測試）', () => {
    const withEffects = ACC.filter((a) => a.effects).map((a) => a.id).sort()
    const W14 = ['acc_coin_waist_chain', 'acc_collab_thigh_highs', 'acc_couture_garter_belt', 'acc_gold_cufflinks', 'acc_guild_bronze_badge', 'acc_hologram_bowtie', 'acc_hologram_ring', 'acc_idol_hairpin', 'acc_kunlun_yingluo', 'acc_masterless_collar', 'acc_oldport_pearl', 'acc_port_cover_choker', 'acc_shield_arm_band', 'acc_streamer_bracelet', 'acc_tokkou_armband']
    expect(withEffects).toEqual([...W14, 'acc_wristwatch_board', 'acc_ankle_bell_chain', 'acc_bell_choker', 'acc_brooch_camera', 'acc_hair_clip_mic', 'acc_clockwork_key', 'acc_emg_leg_band', 'acc_pheromone_collar', 'acc_posture_collar', 'acc_spiked_collar', 'acc_cutproof_collar', 'acc_sheath_leg_band', 'acc_injector_leg_band', 'acc_contract_collar'].sort())   // 0kq-XA2：喉當、藏刃、急救帶用現有效果補上；0mn：誓約交涉 +1
    const e = (id: string) => ACC.find((a) => a.id === id)!.effects
    expect(e('acc_emg_leg_band')).toEqual([{ mod: 'initiative', amount: 3 }]) // 先攻 +3
    expect(e('acc_pheromone_collar')).toEqual([{ check: { skills: ['seduce'] }, amount: 1 }]) // 誘惑 +1
    expect(e('acc_spiked_collar')).toEqual([{ check: { skills: ['intimidate'] }, amount: 1 }]) // 威嚇 +1
    expect(e('acc_bell_choker')).toEqual([{ check: { skills: ['stealth'] }, amount: -1 }]) // 會響：隱匿 −1
    expect(ACC.find((a) => a.id === 'acc_holster_leg_strap')!.conceal).toBe(1) // 藏匿量 +1
  })

  it('戴上之後引擎真的算：疾風（先攻 +3）進被動效果、刺頭（風格 +1、威嚇 +1）進風格與被動效果、槍套腿帶藏匿量 +1', () => {
    const g = rig([{ id: 'acc_emg_leg_band', qty: 1 }, { id: 'acc_spiked_collar', qty: 1 }, { id: 'acc_holster_leg_strap', qty: 1 }])
    const base = concealment(g.k, g.state, 'pc').capacity
    wear(g, 'acc_emg_leg_band')
    wear(g, 'acc_spiked_collar')
    expect(gearOf(g.state, 'pc').acc).toMatchObject({ leg: 'acc_emg_leg_band', neck: 'acc_spiked_collar' }) // 頸、腿兩小節的飾品戴在頸格、腿格
    const passives = wornPassives(g.k, g.state, 'pc')
    expect(passives).toContainEqual(expect.objectContaining({ mod: 'initiative', amount: 3 }))
    expect(passives).toContainEqual(expect.objectContaining({ check: { skills: ['intimidate'] }, amount: 1 }))
    wear(g, 'acc_holster_leg_strap') // 腿格只有一格，換下疾風
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(base + 1)
    expect(styleOf(g.k, g.state, 'pc').tags).toContainEqual([ACC.find((a) => a.id === 'acc_spiked_collar')!.style!.tag, 1])
  })
})

describe('0ep：護甲設計圖', () => {
  it('三種背心多的快取格：戰術 2、獵兵 3、槍靈 2（兩個等級都有）；其他護甲沒有 quick', () => {
    for (const id of ['arm_tactical_vest_2', 'arm_tactical_vest_3', 'arm_gunspirit_vest_3', 'arm_gunspirit_vest_4']) expect(BPS.get(id)!.quick, id).toBe(2)
    for (const id of ['arm_ranger_vest_3', 'arm_ranger_vest_4']) expect(BPS.get(id)!.quick, id).toBe(3)
    expect(ARMOR.filter((b) => b.quick !== undefined).length).toBe(6)
  })

  it('藏匿量：夾克 3、長外套 5（扣上時 long）、特攻服 5、軍裝外套 3、荒地斗篷 5、修女服 3、巫女 2、哥德 2；裝甲制服類是 conceal_add（+2／+4）', () => {
    const c = (id: string) => BPS.get(id)!.conceal
    expect([c('arm_jacket_1'), c('arm_long_coat_2'), c('arm_tokkou_uniform_2'), c('arm_uniform_coat_2'), c('arm_wasteland_cloak_1'), c('arm_heaven_and_earth_3'), c('arm_nun_habit_2'), c('arm_miko_outfit_2'), c('arm_gothic_dress_2')]).toEqual([3, 5, 5, 3, 5, 5, 3, 2, 2])
    const a = (id: string) => BPS.get(id)!.conceal_add
    expect([a('arm_hizakura_armored_maid_3'), a('arm_whiteglove_armored_maid_3'), a('arm_headmaid_gown_3'), a('arm_butler_tailcoat_3'), a('arm_armored_suit_3'), a('arm_qipao_2')]).toEqual([2, 2, 4, 2, 2, 2])
    expect(ARMOR.filter((b) => b.long).map((b) => b.id).sort()).toEqual(['arm_long_coat_2', 'arm_long_coat_3'])
    for (const b of ARMOR) expect(b.conceal !== undefined && b.conceal_add !== undefined, b.id).toBe(false)
  })

  it('免疫：濾毒面罩、密封服、蛛絲密封服寫了 immune: 單位標籤；荒地斗篷（有裝電源才有）沒有寫', () => {
    const tags = (id: string) => (BPS.get(id)!.effects as Rec[] | undefined)?.map((e) => e.unit_tag)
    expect(tags('arm_gas_mask_2')).toEqual(['immune:poison', 'immune:suffocation'])
    expect(tags('arm_sealed_suit_3')).toEqual(['immune:poison_gas', 'immune:dust', 'immune:cold', 'immune:heat', 'immune:radiation'])
    expect(tags('arm_spidersilk_sealed_suit_4')).toEqual(tags('arm_sealed_suit_3'))
    expect(tags('arm_wasteland_cloak_1')).toBeUndefined()
  })

  it('穿上之後引擎真的算：戰術背心 M2 快取格 +2、長外套扣上的藏匿量 5（敞開減半）、面罩的免疫標籤進被動效果', () => {
    const g = rig([made('u_vest', 'arm_tactical_vest_2'), made('u_coat', 'arm_long_coat_2'), made('u_mask', 'arm_gas_mask_2')])
    const q0 = quickCapacity(g.k, g.state, gearOf(g.state, 'pc'))
    wear(g, 'u_vest')
    expect(quickCapacity(g.k, g.state, gearOf(g.state, 'pc'))).toBe(q0 + 2)
    wear(g, 'u_coat')
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(2) // 敞開：floor(5 / 2)
    g.commit(step([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]))
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(5)
    wear(g, 'u_mask')
    expect(wornPassives(g.k, g.state, 'pc').filter((e) => 'unit_tag' in e).map((e) => (e as Rec).unit_tag)).toEqual(['immune:poison', 'immune:suffocation'])
  })
})
