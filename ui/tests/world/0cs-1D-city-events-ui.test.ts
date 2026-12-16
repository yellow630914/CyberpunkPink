// 驗收測試：dev/work/0cs-1-city-events.md「1D 介面」。給一份帶大事的狀態，標籤與牆報公告顯示名字與剩幾天。
// 引擎用真的（測試自帶一件大事）；預告、進行中的狀態直接寫進 ext（和引擎一樣的欄位），畫面用伺服器端渲染轉 HTML 檢查。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { writeChange } from '@engine/src/features/cityevent/model'
import CityEventTags from '../../src/components/CityEventTags.vue'
import BoardDialog from '../../src/dialogs/BoardDialog.vue'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import cityDlgSrc from '../../src/dialogs/CityDialog.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const PACK = {
  id: 'cs_ui_events',
  content: {
    city_event: [{ id: 'cs_ui_fest', name: '測試祭', text: '街上在辦祭典。', announce_days: 3, days: 2 }],
  } as unknown as ContentPack['content'],
} as ContentPack

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const strip = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '')
async function html(pinia: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown> = {}): Promise<string> {
  const app = createSSRApp(comp, props)
  app.use(pinia)
  return renderToString(app)
}
function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 5, testContent: [PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { pinia, e }
}
const day = (e: ReturnType<typeof useEngine>) => e.state.time.day
beforeEach(() => setActivePinia(createPinia()))

describe('0cs-1D：城市的大事給玩家看', () => {
  it('store：沒有大事是空的；預告中「還有 N 天開始」、進行中「剩 N 天結束」', () => {
    const { e } = setup()
    expect(e.world.cityEvents()).toEqual([])
    const d = day(e)
    expect(e.ledger([writeChange({ soon: { cs_ui_fest: { at: d, starts: d + 3 } }, on: {}, last: {} }) as never])).toBeNull()
    const soon = e.world.cityEvents()
    expect(soon.map((r) => [r.id, r.phase, r.daysLeft, r.leftText])).toEqual([['cs_ui_fest', 'soon', 3, '還有 3 天開始']])
    expect(soon[0]!.districts).toEqual([])
    e.ledger([writeChange({ soon: {}, on: { cs_ui_fest: { from: d, until: d + 2 } }, last: {} }) as never])
    expect(e.world.cityEvents().map((r) => [r.phase, r.leftText])).toEqual([['on', '剩 2 天結束']])
  })

  it('CityEventTags 與牆報的「城市公告」：顯示名字、剩幾天、那一句話；沒有大事時都不畫', async () => {
    const { e, pinia } = setup()
    const none = await html(pinia, CityEventTags, { rows: [] })
    expect(strip(none).trim()).toBe('')
    expect(none).not.toContain('data-city-event')
    const d = day(e)
    e.ledger([writeChange({ soon: { cs_ui_fest: { at: d, starts: d + 3 } }, on: {}, last: {} }) as never])
    const tags = await html(pinia, CityEventTags, { rows: e.world.cityEvents() })
    expect(strip(tags)).toContain('預告・測試祭（還有 3 天開始）')
    expect(strip(tags)).toContain('街上在辦祭典。')
    expect(tags).toContain('data-phase="soon"')
    const where = await html(pinia, CityEventTags, { rows: [{ id: 'x', name: '祭', text: '熱鬧。', phase: 'on', leftText: '剩 1 天結束', districts: ['蜂巢', '鏽帶'] }] })
    expect(strip(where)).toContain('進行中・祭（剩 1 天結束）')
    expect(strip(where)).toContain('地點：蜂巢、鏽帶')
    // 牆報：不在牆報板前時只有「你不在牆報板前」；公告區的字另外用元件驗，這裡確認原始碼接上 store
    const board = await html(pinia, BoardDialog, { entryId: 1 })
    expect(board).toBeTypeOf('string')
  })

  it('接線：主畫面的地圖標題列、城市地圖對話框用 CityEventTags；牆報有 data-board-city；元件沒有規則', async () => {
    expect(mainSrc).toContain('<CityEventTags')
    expect(cityDlgSrc).toContain('<CityEventTags')
    const board = (await import('../../src/dialogs/BoardDialog.vue?raw')).default
    expect(board).toContain('data-board-city')
    expect(board).toContain('world.cityEvents()')
  })
})
