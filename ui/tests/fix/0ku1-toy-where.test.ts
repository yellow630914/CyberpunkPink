// 0ku-1 第 11 項：成人道具只在場景裡用，背包的詳情要說在哪裡用；掛載道具另說掛在他身上、下一場接回。
import { describe, expect, it } from 'vitest'
import { itemInfoOf, type InfoNames } from '../../src/lib/itemInfo'

const NAMES: InfoNames = { attr: (a) => a, skill: (a) => a, status: () => undefined, brand: (b) => b, content: () => undefined, partType: (t) => t }
const toy = (scene: Record<string, unknown>) => ({ id: 'it_x', name: '測試道具', desc: '一個道具。', category: 'toy', grade: 1, size: 1, legal: 'free', scene })
const base = { ap: 1, my_part: ['hand_l'], their_part: ['back'] }

describe('0ku-1 成人道具的詳情說在哪裡用', () => {
  it('一般的成人道具：說在成人場景的「道具」選單用，背包與角色頁沒有另外的入口', () => {
    const info = itemInfoOf({ item: toy(base) as never }, NAMES)!
    expect(info.uses.join('\n')).toMatch(/在成人場景裡用（場景的「道具」選單）/)
    expect(info.uses.join('\n')).not.toMatch(/掛在他的部位/)
  })
  it('掛載的道具：多說掛在他的部位上、場景結束後留在他身上', () => {
    const info = itemInfoOf({ item: toy({ ...base, mount: true }) as never }, NAMES)!
    expect(info.uses.join('\n')).toMatch(/掛在他的部位上.*下一場自動接回/)
  })
  it('不是成人道具的物品沒有這兩句', () => {
    const plain = { id: 'it_y', name: '繩', desc: '繩。', category: 'misc', grade: 1, size: 1, legal: 'free' }
    expect(itemInfoOf({ item: plain as never }, NAMES)!.uses.join('\n')).not.toMatch(/成人場景/)
  })
})
