// 0cy 2B-2：感官擂台的畫面測試用的小夾具（取代示意包的黑拳報名處）：一條街、一處擂台（fac_arena）、五位常客（arena_foe）。
// 今天誰上場、押多少、能不能報名全是引擎的（features/arena）。
import type { ContentPack } from '@engine/src'

export const ARENA_BLOCK = 'b_cy_arena'
export const ARENA_MARKER = 'F1'
export const ARENA_FOE_IDS = ['en_rouge_thug', 'en_hz_hk_maid', 'en_sb_mustang', 'en_kl_senior', 'en_honey_head']

export const CY_ARENA_PACK: ContentPack = {
  id: 'cy2b2_arena',
  content: {
    special_map: [{
      id: 'm_cy_arena', kind: 'block', size: [10, 5],
      sheets: [{ id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '擂台的報名處' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }] }],
    }],
    facility_type: [{ id: 'fac_arena', name: '感官擂台', arena: { grades: [1, 2, 3], stake_max: 2000 } }],
    district: [{ id: 'd_cy_arena', name: '測試區', grade: 1, price_mult: 1, blocks: [ARENA_BLOCK] }],
    block: [{ id: ARENA_BLOCK, district: 'd_cy_arena', name: '擂台街', kind: 'block', map: 'm_cy_arena', exits: {}, facilities: { F1: { type: 'fac_arena', name: '擂台的報名處' } } }],
    arena_foe: ARENA_FOE_IDS.map((foe, i) => ({ id: `af_cy_${i + 1}`, foe, name: ['胭脂幫的打手', '港區的女僕', '野馬', '老街的學姐', '蜜糖館的頭牌'][i], venues: ['fac_arena'] })),
  } as unknown as ContentPack['content'],
}
