// 0fe：城市地圖點不到別區（W1）。dev/work/0fe-city-map.md。
// 根因：正式包的 district 沒有 map_x／map_y，cityMapView 缺值時一律退回 (800, 500)，八個熱點疊在同一點。
// 修法：缺位置的區 x、y 是 null、不畫熱點；地圖底下永遠有一排「區」的按鈕，每一區都點得到。
import { describe, expect, it } from 'vitest'
import { createPinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import CityMap from '../../src/components/CityMap.vue'
import citySrc from '../../src/components/CityMap.vue?raw'
import moveHintSrc from '../../src/components/MoveHint.vue?raw'
import dialogSrc from '../../src/components/BlockPanel.vue?raw'  // 0dt：右欄從 CityDialog 拆成 BlockPanel
import { cityMapView } from '../../src/lib/worldView'

// CityMap 裡的區域狀態標籤（DistrictStateTags）讀引擎 store（0js-B），所以要裝 pinia
const html = (props: Record<string, unknown>) => renderToString(createSSRApp(CityMap, props).use(createPinia()))
const IDS = ['hive', 'oldport', 'kabuki42', 'sakuramachi', 'rustbelt', 'under', 'glass_shore', 'crown']
const graph = {
  districts: IDS.map((id) => ({ id, name: `區${id}`, grade: 1, blocks: [`b_${id}`] })),
  blocks: IDS.map((id) => ({ id: `b_${id}`, name: `街${id}`, district: id, kind: 'block' as const })),
} as never

describe('0fe 城市地圖', () => {
  it('資料沒寫位置的區：x、y 是 null，不編 (800, 500)', () => {
    const ds = cityMapView(graph, () => undefined)
    expect(ds).toHaveLength(8)
    expect(ds.every((d) => d.x === null && d.y === null)).toBe(true)
    expect(cityMapView(graph, (_k, id) => (id === 'hive' ? { map_x: 1085, map_y: 640 } : { map_x: 'x' }))[0]).toMatchObject({ x: 1085, y: 640 })
  })

  it('沒寫位置：沒有熱點疊在一起，但八個區都有按鈕，點哪個就選哪個區（列出那一區的街區）', async () => {
    const ds = cityMapView(graph, () => undefined)
    const out = await html({ districts: ds, current: 'hive', currentBlock: 'b_hive' })
    expect(out).not.toContain('data-spot')
    expect((out.match(/data-district/g) ?? []).length).toBe(8)
    for (const id of IDS) expect(out).toContain(`data-id="${id}"`)
    expect(out).toContain('（你在這）')
  })

  it('有寫位置：每一區一個熱點，位置各自照 map_x／map_y 換成百分比（不會全在同一點）', async () => {
    const pos: Record<string, [number, number]> = { hive: [1085, 640], oldport: [880, 895], kabuki42: [860, 520], sakuramachi: [520, 640], rustbelt: [1420, 330], under: [990, 760], glass_shore: [640, 100], crown: [490, 380] }
    const ds = cityMapView(graph, (_k, id) => ({ map_x: pos[id]![0], map_y: pos[id]![1] }))
    const out = await html({ districts: ds, current: 'hive', currentBlock: 'b_hive' })
    expect((out.match(/data-spot/g) ?? []).length).toBe(8)
    const lefts = new Set([...out.matchAll(/style="left:\s*([\d.]+)%;\s*top:\s*([\d.]+)%/g)].map((m) => `${m[1]},${m[2]}`))
    expect(lefts.size).toBe(8)
  })

  it('原始碼：元件沒有寫死的預設位置；城市地圖對話框說明走路要回街區圖走出口（規格沒有從城市地圖走過去）', () => {
    expect(citySrc).not.toMatch(/\b800\b.*\b500\b/)
    // 0lk-E：走路說明收進共用的「怎麼移動」「?」
    expect(dialogSrc).toContain('<MoveHint />')
    expect(moveHintSrc).toContain('data-walk-note')
  })

  // 正式包八個區各自有 map_x／map_y 且位置互不相同：資料單（cpp-data）補上之後打開
  it.todo('正式包的八個區都有 map_x／map_y，位置互不相同')
})
