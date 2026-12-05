// M7-tuning-core 給資料與轉換器的驗收（pending；交 DATA-3〔cpp-data〕，dev/work/M7-tuning-core.md 第 4 節 A；dev/adr/0061 第五、七節）。
// 引擎這一半已經做完：物品的 style_pick（拿到的時候選風格，寫進實例的 data.style／data.styles）、效果 subdue 的 waive（放掉「對方過載、失去回合」）。
// 這裡驗轉換器的產出（tools/import/out/）照下面寫。轉換器改完、重跑之後這個檔全綠，搬到 tests/data/。
//
// 要做的：
// - 物品（ITEMS 第 9 節）：一夜限定的換裝包 it_toy_costume_swap_pack 寫 style_pick { count: 1, from: 十四款的風格 }（STYLE_14，LEWD_SYSTEM 第 2 節的 id）；
//   快速換裝 it_toy_hologram_wardrobe 寫 style_pick { count: 3 }（任何風格）。
// - 夜課 牽著走（nt_rel_leash_3）的 outside.meat.do 寫 { op: subdue, bonus: 4, waive: [lose_turn] }（DATA 3.1 的範例已改）。
// - 「最後一段」的期望本身載得進引擎（現在就綠）：要改寫法先改這裡、確認綠，再改轉換器。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createKernel, readyFeatures } from '../../src'
import { combatFeature } from '../../src/features/combat'

type Rec = Record<string, any>
const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const json = (name: string): any => JSON.parse(readFileSync(`${ROOT}tools/import/out/${name}`, 'utf8'))
const listOf = (d: any, kind: string): Rec[] => (Array.isArray(d) ? d : (d.content?.[kind] ?? d[kind] ?? [])) as Rec[]
const item = (id: string): Rec => {
  const it = listOf(json('item.json'), 'item').find((x) => x.id === id)
  if (!it) throw new Error(`轉換器的產出沒有 ${id}`)
  return it
}

/** 一夜限定的十四款（ITEMS 第 9 節）對 LEWD_SYSTEM 第 2 節的風格 id。 */
const STYLE_14 = ['maid', 'idol', 'pictorial', 'xianxia', 'nurse', 'nun', 'knight', 'miko', 'magical_girl', 'vtuber', 'nightlife', 'tokko', 'goth', 'cosplay']
const EXPECTED_PICK: Record<string, Rec> = {
  it_toy_costume_swap_pack: { count: 1, from: STYLE_14 },
  it_toy_hologram_wardrobe: { count: 3 },
}
const LEASH_DO = [{ op: 'subdue', bonus: 4, waive: ['lose_turn'] }]

describe('M7-tuning-core（轉換器）：換裝道具的 style_pick', () => {
  for (const [id, pick] of Object.entries(EXPECTED_PICK)) {
    it(`${id} 的 style_pick`, () => {
      expect(item(id).style_pick).toEqual(pick)
    })
  }
})

describe('M7-tuning-core（轉換器）：牽著走的制伏放掉失去回合', () => {
  it('nt_rel_leash_3 的 outside.meat.do', () => {
    const leash = listOf(json('night_skill.json'), 'night_skill').find((x) => x.id === 'nt_rel_leash_3')
    expect(leash, '轉換器的產出沒有 nt_rel_leash_3').toBeTruthy()
    expect(leash!.outside.meat.do).toEqual(LEASH_DO)
  })
})

describe('M7-tuning-core（轉換器）：期望本身載得進引擎', () => {
  it('style_pick 的期望過得了物品的格式；subdue 的期望過得了戰鬥效果的格式', () => {
    const k = createKernel([combatFeature])
    readyFeatures(k)
    const base = { name: 'x', desc: 'x。', category: 'toy', grade: 1, size: 0, legal: 'free', price: 100 }
    for (const [id, pick] of Object.entries(EXPECTED_PICK)) expect(k.content.validate('item', [{ id, ...base, style_pick: pick }])).toEqual([])
    expect(k.battle.effectProblems(LEASH_DO)).toEqual([])
  })
})
