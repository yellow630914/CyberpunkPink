// 工單 0li-A（玩家第一波反饋）：立繪控制項不蓋圖並可放大、不在場不能換衣脫衣染色、區規矩摺起來、日誌預設新的在最下面（日誌的在 tests/log/M7-log-ui.test.ts）。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { reachBlock } from '@engine/src/features/gear'
import { oracle, startGame } from '../helpers/gapsWorld'
import PartnerDress from '../../src/dialogs/character/PartnerDress.vue'
import PortraitFrame from '../../src/components/image/PortraitFrame.vue'
import CustomsFold from '../../src/components/CustomsFold.vue'
import frameSrc from '../../src/components/image/PortraitFrame.vue?raw'
import { customsLines } from '../../src/lib/worldView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Pinia = ReturnType<typeof createPinia>
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')
beforeEach(() => setActivePinia(createPinia()))

describe('0li-A-2 不在場不能換衣、脫衣、染色（規則在引擎的 reachBlock；不變式 4352）', () => {
  // 正式世界有格子圖；小隊只有主角。startGame 的 near 把人放在主角同一格（同一處）
  it('不在隊上、也不和主角同一處：引擎擋下換、脫、染，原因是「<她／他>不在你身邊。」；穿著仍可看，畫面按鈕灰掉', async () => {
    const { e, pinia } = startGame()
    const away = e.gear.reach('npc_ray')
    expect(away).toMatch(/不在你身邊。$/)
    expect(e.gear.equipBlock('it_cy_scarf', undefined, 'npc_ray')).toBe(away)
    expect(e.gear.unequipBlock('neck', 'npc_ray')).toBe(away)
    expect(e.gear.equip('it_cy_scarf', undefined, 'npc_ray')).toBe(away)
    expect(e.gear.unequip('it_cy_scarf', 'npc_ray')).toBe(away)
    expect(e.dye.block({ uid: 'x', by: 'shop', actor: 'npc_ray' })).toBe(away)
    expect(e.gear.dress('npc_ray')).not.toBeNull() // 穿著仍可看
    const h = await render(pinia, PartnerDress, { actor: 'npc_ray' })
    expect(h).toContain('data-pd-away')
    expect(text(h)).toContain(away!)
    expect(h).toMatch(/data-pd-puton/)
    expect(h).toMatch(/aria-disabled="true"[^>]*data-pd-puton|data-pd-puton[^>]*aria-disabled="true"/)
    // 主角自己永遠在場
    expect(e.gear.reach(e.pc!.id)).toBeNull()
  })
  it('和主角同一處（站在同一格）、或在隊上：不擋', async () => {
    const near = startGame({ near: ['npc_ray'] })
    expect(near.e.gear.reach('npc_ray')).toBeNull()
    expect(near.e.gear.equipBlock('it_cy_scarf', undefined, 'npc_ray')).not.toMatch(/不在你身邊/)
    expect(text(await render(near.pinia, PartnerDress, { actor: 'npc_ray' }))).not.toContain('不在你身邊')
    const party = startGame()
    expect(party.e.ledger([{ op: 'party', id: 'npc_ray' } as never])).toBeNull()
    expect(party.e.gear.reach('npc_ray')).toBeNull()
    expect(party.e.gear.reach('nobody')).toBeNull()
  })
  it('引擎層：reachBlock 直接問（不經 store）：同樣的答案', () => {
    const { e } = startGame()
    const g = oracle(e)
    expect(reachBlock(g.k, g.state, 'npc_ray')).toBe(e.gear.reach('npc_ray'))
    expect(reachBlock(g.k, g.state, g.state.pc!)).toBeNull()
  })
})

describe('0li-A-1 立繪：控制項在圖下面、點圖放大（不變式 4351）', () => {
  it('沒有玩家的圖：「生成」在圖框（figure）之外、之後；圖本身可以點（放大）', async () => {
    const { pinia, e } = startGame()
    const subject = { kind: 'npc', id: 'npc_lian' }
    void e
    const h = await render(pinia, PortraitFrame, { subject, name: '連' })
    const fig = h.indexOf('</figure>')
    expect(fig).toBeGreaterThan(0)
    expect(h.indexOf('data-generate')).toBeGreaterThan(fig)
    expect(h.indexOf('data-portrait-ctl')).toBeGreaterThan(fig)
    // 圖框裡沒有按鈕
    expect(h.slice(h.indexOf('<figure'), fig)).not.toContain('data-generate')
    if (h.includes('data-default-art')) expect(h).toContain('title="點一下放大"')
  })
  it('預設圖點了開大圖、Esc 與點背景關：有放大層、Esc 的處理與關閉鈕', () => {
    expect(frameSrc).toContain('data-portrait-zoom')
    // Esc、點外面、焦點歸還在共用的薄底 Overlay
    expect(frameSrc).toMatch(/<Overlay v-if="zoomed && defaultUrl" class="pf-zoom" close-on="any"[^>]*@close="zoomed = false"/)
    expect(frameSrc).toContain('data-portrait-zoom-close')
  })
})

describe('0li-A-3 區的規矩摺起來（不變式 4353）', () => {
  it('customsLines 一行一條、空行不留', () => {
    expect(customsLines('甲：一\n\n乙：二\r\n 丙：三 ')).toEqual(['甲：一', '乙：二', '丙：三'])
    expect(customsLines('')).toEqual([])
  })
  it('畫成 details：預設不開，標題一行，全文分條在裡面', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const h = await render(pinia, CustomsFold, { text: '沒人會來：沒有治安。\n天使急救加收費：帳單加倍。' })
    expect(h).toContain('<details')
    expect(h).not.toMatch(/<details[^>]*\sopen/)
    expect(h).toContain('<summary')
    expect(text(h.slice(h.indexOf('<summary'), h.indexOf('</summary>')))).toBe('這一區的規矩')
    expect(h.match(/<li[ >]/g)).toHaveLength(2)
    expect(h).toContain('data-customs')
    expect(await render(pinia, CustomsFold, { text: '' })).not.toContain('<details')
  })
})
