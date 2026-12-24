// 0kx-B 第 2 項：飾品的效果鍵沒有名字時，詳情不露 footage_cap +1 這種代號（說明本身已經用白話寫了）；有名字的照列。
import { describe, expect, it } from 'vitest'
import { itemInfoOf, type InfoNames } from '../../src/lib/itemInfo'

const NAMES: InfoNames = { attr: (a) => a, skill: (a) => a, status: () => undefined, brand: (b) => b, content: () => undefined, partType: (t) => t }
const acc = (effects: unknown[], desc = '戴著時，素材品質的上限 +1。') => ({ id: 'acc_x', name: '胸針鏡頭', desc, category: 'accessory', grade: 2, size: 0, legal: 'free', effects })

describe('0kx-B 飾品詳情不露效果代號', () => {
  it('footage_cap、live_record_quality 沒有名字：不列出代號行，也不寫「沒有額外的效果」', () => {
    for (const stat of ['footage_cap', 'live_record_quality']) {
      const info = itemInfoOf({ item: acc([{ stat, amount: 1 }]) as never }, NAMES)!
      expect(info.effects.join('\n')).not.toMatch(/footage_cap|live_record_quality/)
      expect(info.plain).toBe(false)
      expect(info.desc).toMatch(/\+1/)
    }
  })
  it('有名字的數值照列（生命上限）；沒有說明的物品，沒名字的鍵照舊列出（不吞資訊）', () => {
    expect(itemInfoOf({ item: acc([{ stat: 'max_hp', amount: 5 }]) as never }, NAMES)!.effects.join('\n')).toMatch(/生命上限 \+5/)
    expect(itemInfoOf({ item: acc([{ stat: 'no_name_stat', amount: 1 }], '') as never }, NAMES)!.effects.join('\n')).toMatch(/no_name_stat/)
  })
})
