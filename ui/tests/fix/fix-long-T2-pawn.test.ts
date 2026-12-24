// fix-long T2-26（dev/work/fix-long.md；SITES 16.1）：只收不賣的店（當舖）一開就停在「賣」，不寫「今天沒有上架的東西」；一般的店照舊停在「買」。
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import ShopDialog from '../../src/dialogs/ShopDialog.vue'

const PACK = {
  id: 'pawn_ui_test',
  content: {
    special_map: [{
      id: 'm_a', kind: 'street', size: [8, 3],
      sheets: [{ id: 'street', name: '街', size: [8, 3], layout: ['########', '#.1..2.E', '########'], cells: [{ id: 'E1', at: [7, 1], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 1], cover: 'sparse' }, { id: '!2', at: [5, 1], cover: 'dense' }] }],
    }],
    district: [{ id: 'd_a', name: '甲區', grade: 1, price_mult: 1, blocks: ['b_a'] }],
    block: [{ id: 'b_a', district: 'd_a', name: '甲街', kind: 'block', map: 'm_a', exits: { E1: { to: 'b_a', arrive: 'E1' } }, facilities: {} }],
    item: [{ id: 't_bun', name: '糰糧', desc: '糰糧。', category: 'consumable', grade: 1, size: 0, legal: 'free', price: 10, tags: ['stock_t'] }],
    shop_type: [
      { id: 'st_pawn', name: '當舖', catalog: [], buys: ['stock_t'], grade_max: 3, cash: true, scan_registered: false, shop_mult: 1 },
      { id: 'st_shop', name: '雜貨', catalog: ['stock_t'], buys: ['stock_t'], grade_max: 3, cash: true, scan_registered: false, shop_mult: 1 },
    ],
    shop: [{ id: 'pawn', type: 'st_pawn', name: '二手店', district: 'd_a' }, { id: 'shop', type: 'st_shop', name: '雜貨店', district: 'd_a' }],
  },
} as unknown as ContentPack

async function open(shopId: string): Promise<string> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 11, testContent: [PACK] })
  e.setAi({ useAi: false })
  const app = createSSRApp(ShopDialog, { entryId: 1, shopId })
  app.use(pinia)
  return renderToString(app)
}

describe('fix-long T2-26：只收不賣的店', () => {
  it('當舖停在「賣」分頁', async () => {
    const h = await open('pawn')
    expect(h).toContain('data-sell')
    expect(h).not.toContain('data-shelf')
    expect(h).not.toContain('今天沒有上架的東西')
  })
  it('一般的店停在「買」分頁', async () => {
    const h = await open('shop')
    expect(h).toContain('data-shelf')
    expect(h).toContain('糰糧')
  })
})
