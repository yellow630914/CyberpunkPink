// 驗收測試：dev/work/UI-STYLE-2.md。介面的風格清單與名字全部讀引擎的 styleList／styleChoices／styleName（風格表 style_tag），不讀 tendency_tag。
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ContentPack } from '@engine/src'
import { styleChoices, styleName } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import ShopDialog from '../../src/dialogs/ShopDialog.vue'
import storeSrc from '../../src/stores/engine.ts?raw'
import { mountHeadless } from '../helpers/headlessMount'

const PACK = {
  id: 'ui_style2',
  content: {
    // 只有風格表有 nova；tendency_tag 的 costume 軸故意寫不同的名字與 id，介面若還讀它就會對不上
    style_tag: [{ id: 'maid', name: '女僕' }, { id: 'nova', name: '新星' }],
    tendency_tag: [{ id: 'maid', name: '錯的名字', axis: 'costume' }, { id: 'ghost', name: '幽靈', axis: 'costume' }],
    item: [{ id: 't_ward', name: '全息衣櫥', desc: '衣櫥。', category: 'toy', grade: 1, size: 0, legal: 'free', price: 100, style_pick: { count: 2 } }],
  } as unknown as ContentPack['content'],
}

describe('UI-STYLE-2 風格清單讀引擎', () => {
  it('store 的 styleChoices 與引擎的 styleChoices 一致；名字退回 id', () => {
    setActivePinia(createPinia())
    const e = useEngine()
    e.newGame({ seed: 1, testContent: [PACK] })
    const k = e.world as unknown
    void k
    const rows = e.trade.styleChoices({})
    expect(rows.map((r) => r.id)).toContain('nova')
    expect(rows.map((r) => r.id)).not.toContain('ghost')
    expect(rows.find((r) => r.id === 'maid')!.name).toBe('女僕')
    expect(e.trade.styleChoices({ from: ['nova', 'zzz'] })).toEqual([{ id: 'nova', name: '新星' }, { id: 'zzz', name: 'zzz' }])
    expect(e.gear.look.styleName?.('nova')).toBe('新星')
    expect(e.gear.look.styleName?.('zzz')).toBe('zzz')
    // 與引擎函式同源
    expect(typeof styleChoices).toBe('function')
    expect(typeof styleName).toBe('function')
  })

  it('掛載選風格的商店元件：畫面用的清單就是引擎給的風格表', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 1, testContent: [PACK] })
    const m = mountHeadless(ShopDialog, { entryId: 1, shopId: 'none' }, [pinia])
    const s = m.setup()
    s.picking = { item: 't_ward', deal: false, count: 2 }
    const choices = (s.pickChoices?.value ?? s.pickChoices) as Array<{ id: string; name: string }>
    expect(choices.find((c) => c.id === 'nova')?.name).toBe('新星')
    expect(choices.some((c) => c.id === 'ghost')).toBe(false)
    m.unmount()
  })

  it('原始碼：不再從 tendency_tag 取風格，也沒有寫死的名單', () => {
    expect(storeSrc).toContain('engineStyleChoices')
    expect(storeSrc).toContain('engineStyleName')
    expect(storeSrc).not.toMatch(/axis === 'costume'/)
    expect(storeSrc).not.toMatch(/styleName: \(id\) => nameIn/)
  })
})
