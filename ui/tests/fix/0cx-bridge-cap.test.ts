// 驗收測試：dev/work/0cx-bridge-cap-title.md（cpp-ui）。還沒裝的橋（設計圖、產品）在物品資訊顯示容量：gear.info 帶引擎的 capacityOfProduct。
// 不變式 2901：還沒裝的橋的容量讀引擎（原廠組合、cap_min 取自規則表），UI 不算；不是橋沒有容量列。
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import ItemInfo from '../../src/components/ItemInfo.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
type Rec = Record<string, unknown>
const part = (id: string, type: string, o: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'hz', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...o })
const bp = (id: string, o: Rec = {}): Rec => ({ id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'hz', grade: 1, legal: 'register', price: 900, require: [], optional: [], ...o })
const PACK = {
  id: 'cx_test',
  content: {
    part: [part('pt_chip52', 'chip', { bridge: { capacity: 52 } }), part('pt_sw_even', 'software', { bridge: { split: { meat: 1, net: 1, social: 1, media: 1 } } }), part('pt_plate', 'plate')],
    blueprint: [
      bp('bp_bridge', { name: '通用橋', slot: 'bridge', invasiveness: 'invasive', sink_cost: 4, grade: 2, bridge: { tuning_slots: 2 }, require: [{ type: 'chip' }, { type: 'software' }], stock: { chip: 'pt_chip52', software: 'pt_sw_even' } }),
      bp('bp_arm', { name: '義臂', slot: 'arm', invasiveness: 'invasive', sink_cost: 6, require: [{ type: 'plate' }], stock: { plate: 'pt_plate' } }),
    ],
    cyber_rule: [{ id: 'default', self_requires: [] }],
  },
} as unknown as ContentPack

describe('還沒裝的橋在物品資訊有容量', () => {
  it('gear.info：橋的設計圖多晶片總量與四類容量列，數字是引擎的；義臂沒有', () => {
    setActivePinia(createPinia())
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK] })
    expect(e.body.bridge()).toBeNull()
    const info = e.gear.info('bp_bridge')!
    expect(info.isBridge).toBe(true)
    const keys = info.rows.map((r) => r.key).filter((k) => k.startsWith('bridge.'))
    expect(keys).toEqual(['bridge.chip', 'bridge.meat', 'bridge.net', 'bridge.social', 'bridge.media'])
    expect(info.rows.find((r) => r.key === 'bridge.chip')?.value).toBe('52')
    expect(e.gear.info('bp_arm')!.rows.some((r) => r.key.startsWith('bridge.'))).toBe(false)
  })
  it('畫面：ItemInfo 看得到容量那幾列', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK] })
    const app = createSSRApp(ItemInfo, { id: 'bp_bridge' })
    app.use(pinia)
    const h = (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
    expect(h).toContain('data-key="bridge.chip"')
    expect(h).toContain('data-key="bridge.media"')
  })
})
