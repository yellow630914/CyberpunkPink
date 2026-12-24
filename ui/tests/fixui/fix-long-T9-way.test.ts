// fix-long T9（玩家回饋③，使用者 2026-12-24）：只指路，不代走。區域地圖選目的地，主畫面標出現在這張圖該走的出口；到了就清掉。
import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { wayArrived, wayView, type WayInside } from '../../src/lib/wayView'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import BlockPanel from '../../src/components/BlockPanel.vue'
import GridMap from '../../src/components/GridMap.vue'
import { cityMapView } from '../../src/lib/worldView'

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const render = (p: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown>) => { const app = createSSRApp(comp, props); app.use(p); return renderToString(app) }
let pinia: ReturnType<typeof createPinia>
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia) })
function start() {
  const e = useEngine()
  e.newGame({ seed: 7 })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return e
}
const now = (e: ReturnType<typeof useEngine>, inside: WayInside | null = null) => {
  const d = e.world.destination()!, w = e.world.view(), r = e.world.routeTo(d.block)
  return { view: wayView(d, r, w, w.exits, inside), arrived: wayArrived(d, r, w), w, r }
}

describe('T9 指路', () => {
  it('正式包：從天井市場照指的出口一塊一塊走，每一塊都指下一塊的那個出口，走得到目的地', async () => {
    const e = start()
    await e.world.arrive('b_hive_atrium')
    e.world.setDestination({ block: 'b_hive_rooftop', name: '屋頂村' })
    const seen: string[] = []
    for (let i = 0; i < 10; i++) {
      const { view, arrived, w } = now(e)
      if (arrived) { expect(view).toBeNull(); break }
      const x = w.exits.find(v => v.at && view!.at && v.at[0] === view!.at[0] && v.at[1] === view!.at[1])!
      expect(view!.text).toBe(`往 屋頂村：走 ${x.toName} 出口`)
      seen.push(x.toName)
      await e.world.arrive(x.to, x.arrive)
    }
    expect(seen).toEqual(['外牆樓梯', '屋頂村'])
    expect(now(e).arrived).toBe(true)
  })
  it('設定目的地不動主角、不花時間；開新局與讀檔清掉', async () => {
    const e = start()
    await e.world.arrive('b_hive_atrium')
    const at = JSON.stringify(e.state.location), time = JSON.stringify(e.state.time)
    e.world.setDestination({ block: 'b_hive_east', name: '東側' })
    expect(JSON.stringify(e.state.location)).toBe(at)
    expect(JSON.stringify(e.state.time)).toBe(time)
    expect(e.load(e.save())).toBeNull()
    expect(e.world.destination()).toBeNull()
    e.world.setDestination({ block: 'b_hive_east', name: '東側' })
    e.newGame({ seed: 8 })
    expect(e.world.destination()).toBeNull()
  })
  it('設施：到了那一塊改標設施，站上去才算到；在別間店裡標門口', async () => {
    const e = start()
    await e.world.arrive('b_hive_atrium')
    const f = e.world.view().facilities.find(x => x.at)!
    e.world.setDestination({ block: 'b_hive_atrium', marker: f.marker, name: f.name })
    const { w, r, view } = now(e)
    expect(view).toMatchObject({ text: `往 ${f.name}：就在這一塊`, at: f.at, why: null })
    const d = e.world.destination()!
    expect(wayArrived(d, r, { facility: { marker: f.marker } as never, room: null })).toBe(true)
    expect(wayView(d, r, { ...w, facility: null, room: { marker: 'other' } as never }, w.exits, { door: [1, 2] })!.at).toEqual([1, 2])
    // 這一層沒有門口：不標街上的座標
    expect(wayView(d, r, w, w.exits, { door: null })!.at).toBeNull()
  })
  it('出口走不了：寫引擎的原因；沒有路也說出來', async () => {
    const e = start()
    await e.world.arrive('b_hive_atrium')
    e.world.setDestination({ block: 'b_hive_east', name: '東側' })
    const { w, r } = now(e)
    const d = e.world.destination()!
    expect(wayView(d, r, w, w.exits.map(x => ({ ...x, blocked: '門鎖著。' })), null)!.why).toBe('門鎖著。')
    expect(wayView(d, r, w, w.exits.map(x => ({ ...x, closed: { reason: '橋封了。', state: 's', dc: 1, fee: null } })), null)!.why).toBe('橋封了。')
    expect(wayView(d, { ...r!, next: null, hops: null, path: [] }, w, w.exits, null)).toMatchObject({ text: '往 東側', at: null, why: '沒有路走得到那裡。' })
  })
  it('右欄：別塊有「指路到這裡」，設好之後是「取消指路」，人在的那一塊沒有', async () => {
    const e = start()
    await e.world.arrive('b_hive_atrium')
    const districts = cityMapView(e.world.graph(), (k, id) => e.world.entry(k, id))
    const html = (block: string) => render(pinia, BlockPanel, { districts, target: { district: 'hive', block }, extra: null })
    const hive = districts.find(d => d.blocks.some(b => b.id === 'b_hive_east'))!.id
    expect(hive).toBe('hive')
    expect(await html('b_hive_east')).toContain('指路到這裡</button>')
    expect(await html('b_hive_atrium')).not.toContain('data-way-set')
    e.world.setDestination({ block: 'b_hive_east', name: '東側' })
    expect(await html('b_hive_east')).toContain('取消指路</button>')
  })
  it('地圖：目標在視窗裡畫框，在視窗外在邊上畫箭頭', async () => {
    start()
    const html = (way: { x: number; y: number }) => render(pinia, GridMap, { w: 30, h: 30, cell: () => ({ kind: 'street' }), label: '圖', viewport: { w: 11, h: 9 }, center: { x: 15, y: 15 }, way })
    expect(await html({ x: 16, y: 15 })).toMatch(/data-way-mark[^>]*><i[^>]*><\/i>/)
    expect(await html({ x: 29, y: 15 })).toMatch(/data-way-mark[^>]*><i[^>]*>→<\/i>/)
    expect(await html({ x: 0, y: 0 })).toMatch(/data-way-mark[^>]*><i[^>]*>↖<\/i>/)
  })
  it('主畫面的指路只有標示與取消，沒有走路', () => {
    const s = readFileSync(new URL('../../src/screens/MainScreen.vue', import.meta.url), 'utf8')
    const body = s.slice(s.indexOf('const dest = computed'), s.indexOf('async function leaveShop'))
    expect(body).not.toMatch(/\bgo\(|goExit|walk\(/)
    expect(s).toMatch(/<WayLine[^>]*@cancel="e\.world\.setDestination\(null\)"/)
  })
})
