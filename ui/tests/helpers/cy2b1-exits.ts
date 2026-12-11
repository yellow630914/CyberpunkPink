// 2B-1：兩個相鄰街區的小包（甲的東口通乙的西口，乙的西口通回甲的東口），給「站在出口那一格上能走回隔壁」這類測試用。
// 用法：e.newGame({ seed, testContent: [exitsPack()] })；用 e.world.arrive(EXIT_A, 'E1') 站上去（testContent 沒有預設起點）。
import type { ContentPack } from '@engine/src'

export const EXIT_A = 'b_cy_a'
export const EXIT_B = 'b_cy_b'

const map = (id: string, name: string): Record<string, unknown> => ({
  id, kind: 'block', size: [14, 5],
  sheets: [{
    id: 'street', name, size: [14, 5],
    layout: ['##############', '#............#', 'E.1........2.E', '#............#', '##############'],
    cells: [{ id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
})

/** 每次給新的複本 */
export const exitsPack = (): ContentPack => structuredClone({
  id: 'cy2b1_exits',
  content: {
    special_map: [map('m_cy_a', '甲街'), map('m_cy_b', '乙街')],
    district: [{ id: 'd_cy_x', name: '測試區', grade: 1, price_mult: 1, blocks: [EXIT_A, EXIT_B], factions: [] }],
    block: [
      { id: EXIT_A, district: 'd_cy_x', name: '甲街', kind: 'block', map: 'm_cy_a', exits: { E2: { to: EXIT_B, arrive: 'E1' } }, facilities: {} },
      { id: EXIT_B, district: 'd_cy_x', name: '乙街', kind: 'block', map: 'm_cy_b', exits: { E1: { to: EXIT_A, arrive: 'E2' } }, facilities: {} },
    ],
  },
} as unknown as ContentPack)
