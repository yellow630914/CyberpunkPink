// 0cy 2B-2：夥伴換裝、脫下、染色的畫面測試用的小夾具：兩件掛在脖子上的配件（圍巾、店裡發的圍裙）。
import type { ContentPack } from '@engine/src'

export const CY_SCARF = 'it_cy_scarf'
export const CY_APRON = 'it_cy_apron'

export const CY_WEAR_PACK: ContentPack = {
  id: 'cy2b2_wear',
  content: {
    item: [
      { id: CY_SCARF, name: '樓裡的紅圍巾', desc: '測試用的圍巾。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], weight: 0.1, price: 10 },
      { id: CY_APRON, name: '店裡的圍裙', desc: '店裡發的圍裙，掛在脖子上。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], weight: 0.1, price: 0 },
    ],
  } as unknown as ContentPack['content'],
}
