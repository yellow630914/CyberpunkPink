// 驗收測試：dev/work/M6-ui-outside.md（cpp-ui）。牆外的畫面：買水道圖、暗礁的通路、沉船帶與深海的地圖與抬頭、沉溺條放在畫面正中、海域最後的三選一、群落與渡口。
// 引擎用真的（示意世界包的蚌殼市、暗礁的水道口、沉船帶、深海八個海域、門町與渡口）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；
// 「點按鈕」就是呼叫 store 的 reef／wreck／deep／colony／net 動作（元件的 onclick 只是接上它們）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { DIVE_SHOP } from '../../src/data/demo/net'
import { CLAM_SITE, REEF_SITE } from '../../src/data/demo'
import SubnetScreen from '../../src/screens/SubnetScreen.vue'
import OutsideScreen from '../../src/screens/OutsideScreen.vue'
import ReefDialog from '../../src/dialogs/ReefDialog.vue'
import { chanceText, rollChance } from '../../src/lib/outsideView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
const router = () => createRouter({ history: createMemoryHistory(), routes: ['/', '/subnet', '/outside'].map((path) => ({ path, component: { render: () => null } })) })
async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}, path = '/outside'): Promise<string> {
  const r = router()
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}

async function setup(demo: { sink?: boolean } = { sink: true }, seed = 5): Promise<{ pinia: Pinia; e: Eng }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed, draft: DRAFT, demo: { on: true, ...demo } })).toEqual([])
  e.setAi({ useAi: false })
  return { pinia, e }
}
async function diveIn(e: Eng): Promise<void> {
  const shop = e.world.entry<{ block: string; facility: string }>('shop', DIVE_SHOP)!
  expect((await e.world.arrive(shop.block, shop.facility)).status).toBe('applied')
  const r = await e.dive.enter()
  expect(r.status, r.reason).toBe('applied')
}

/** 0eg：0cu（20a7760）之後 launch 開出來的報告也交給導演，進沉船帶那一步會開出「網內被追蹤」的事件（cm_net_trace30）擋住後面的提交；
 *  這裡的測試要看的是牆外的畫面，不是那個事件，所以先照引擎的選項把它答掉 */
async function clearEvents(e: Eng): Promise<void> {
  for (let i = 0; i < 10 && e.event.view(); i++) await e.event.choose(e.event.view()!.options.find((x) => !x.locked)!.id)
  expect(e.event.view()).toBeNull()
}

/** 買圖 → 過三段（固定種子 5）→ 進沉船帶；回傳換了頁面的渲染與結果 */
async function toWreck(e: Eng): Promise<void> {
  await diveIn(e)
  expect((await e.dive.go(CLAM_SITE)).status).toBe('applied')
  expect((await e.reef.buy()).status).toBe('applied')
  expect((await e.dive.go(REEF_SITE)).status).toBe('applied')
  expect(e.reef.start()).toBeNull()
  for (let i = 0; i < 12 && e.reef.view().passage; i++) {
    const p = e.reef.view().passage!
    expect(p.event, '固定種子 5：三段都過，不該有事件').toBeNull()
    const best = p.rollers[0]!.options.slice().sort((a, b) => b.chance - a.chance)[0]!
    { const rr = await e.reef.leg({ actor: p.rollers[0]!.id, attr: best.attr }); expect(rr.status, String(rr.reason)).toBe('applied') }
  }
  await clearEvents(e)
}
type St = { maps: { at: { map: string; sheet: string; x: number; y: number }; instances: Record<string, { gen?: { map: { sheets: Array<{ id: string; cells?: Array<{ mark: string; at: [number, number] }> }> } } }> } }
/** 走到船心的接縫：沉船帶四層是生成的、有遭遇；測試把人直接放到最後一層的接縫那一格（引擎的 map.at），再走引擎的「穿過接縫」 */
async function toSeam(e: Eng): Promise<void> {
  const st = e.state as unknown as St
  const sheets = st.maps.instances[st.maps.at.map]!.gen!.map.sheets
  const last = sheets[sheets.length - 1]!
  const seam = last.cells!.find((c) => c.mark === 'p')!
  expect(e.commit({ summary: '走到船心', action: 'netrun.test', changes: [{ op: 'map.at', to: { map: st.maps.at.map, sheet: last.id, x: seam.at[0], y: seam.at[1] } }] as never })).toBeNull()
}

beforeEach(() => setActivePinia(createPinia()))

describe('暗礁', () => {
  it('蚌殼市的水道圖：地點、價錢、幾天失效；買了之後圖的狀態與引擎一樣', async () => {
    const { e, pinia } = await setup()
    await diveIn(e)
    expect((await e.dive.go(CLAM_SITE)).status).toBe('applied')
    const v = e.reef.view()
    expect(v.buy).toMatchObject({ price: 600, block: null })
    const h = clean(await render(pinia, ReefDialog, { entryId: 1 }, '/'))
    expect(h).toContain('data-buy')
    expect(text(h)).toContain(v.buy!.name)
    expect(text(h)).toContain('手上沒有水道圖')
    expect((await e.reef.buy()).status).toBe('applied')
    expect(e.reef.view().chart!.minutesLeft).toBeGreaterThan(0)
    const h2 = text(clean(await render(pinia, ReefDialog, { entryId: 1 }, '/')))
    expect(h2).toContain('貼牆的水道圖，還剩')
    // 已經有圖：再買灰掉，原因是引擎的
    expect(e.reef.view().buy!.block).toBe('你手上已經有一張有效的水道圖了。')
  })

  it('過礁的頁面：這一段、DC、每個人三種擲法與成功率、協助的人都照引擎的 reefView', async () => {
    const { e, pinia } = await setup()
    await diveIn(e)
    expect((await e.dive.go(CLAM_SITE)).status).toBe('applied')
    expect((await e.reef.buy()).status).toBe('applied')
    expect((await e.dive.go(REEF_SITE)).status).toBe('applied')
    expect(e.reef.view().start.block).toBeNull()
    expect(e.reef.start()).toBeNull()
    expect(e.outside.where()).toBe('reef')
    const p = e.reef.view().passage!
    const h = clean(await render(pinia, OutsideScreen))
    expect(h).toContain('data-reef-passage')
    expect(text(h)).toContain(`第 1／${p.legs} 段`)
    expect(text(h)).toContain(`DC ${p.dc}`)
    for (const r of p.rollers) for (const o of r.options) {
      expect(h).toContain(`data-roll="${r.id}:${o.attr}"`)
      expect(text(h)).toContain(`${Math.round(o.chance * 100)}%`)
    }
    expect(h).toContain('data-assist')
    // 選了協助的人之後顯示引擎的 chance_with（不再「另加」）：沒選是 chance、選了是 chance_with
    expect(text(h)).not.toContain('成功率另加')
    const helped = p.rollers.find((r) => r.assisters.length > 0)
    if (helped) {
      for (const o of helped.options) {
        expect(o.chance_with).not.toBeNull()
        expect(rollChance(o, helped, '')).toBe(o.chance)
        expect(rollChance(o, helped, helped.assisters[0]!)).toBe(o.chance_with)
        expect(rollChance(o, helped, helped.id)).toBe(o.chance)
      }
    }
    expect(chanceText(0.5)).toBe('50%')
    expect(chanceText(1)).toBe('100%')
  })
})

describe('沉船帶到深海', () => {
  it('買圖 → 過三段 → 進沉船帶 → 走到船心 → 穿過接縫 → 渡口 → 潛入深海：抬頭出現、沉溺條在畫面正中', async () => {
    const { e, pinia } = await setup()
    await toWreck(e)
    expect(e.reef.view().passage).toBeNull()
    // 沉船帶：網內地圖照舊（子網頁），抬頭是第幾層、錨點、大件；有追蹤度條，沒有沉溺條
    expect(e.outside.where()).toBeNull()
    const w = e.wreck.view()!
    expect(w.layer).toMatchObject({ index: 1, total: 4 })
    let h = clean(await render(pinia, SubnetScreen, {}, '/subnet'))
    expect(h).toContain('data-wreck-head')
    expect(text(h)).toContain(`第 1／4 層・${w.layer.name}`)
    expect(text(h)).toContain(`錨點 ${w.anchors.used}／${w.anchors.total} 用過`)
    expect(h).toContain('data-trace-panel')
    expect(h).not.toContain('data-sink-strip')
    // 船心：接縫在格子上列出，是引擎的 wreck.seam
    await toSeam(e)
    expect(e.wreck.view()!.seam.here).toBe(true)
    const uses = e.net.grid()!.here.uses
    expect(uses.find((u) => u.id === 'wreck.seam')).toMatchObject({ name: '穿過接縫', block: null })
    h = clean(await render(pinia, SubnetScreen, {}, '/subnet'))
    expect(h).toContain('data-opt="wreck.seam"')
    // 穿過接縫（示意的沉溺 65，過牆要 50）：先到牆邊的渡口
    const r = await e.wreck.use('wreck.seam')
    expect(r.status, r.reason).toBe('applied')
    expect(e.outside.where()).toBe('colony')
    const c = e.colony.view()!
    expect(c.wall).toBe(true)
    h = clean(await render(pinia, OutsideScreen))
    expect(h).toContain('data-outside="colony"')
    expect(h).toContain('data-colony-wall')
    expect(h).toContain('data-sink-strip')
    for (const a of c.ferry!.ais) expect(text(h)).toContain(a.name)
    // 渡口的入口：潛入深海、拔線（引擎的 colony.dive、colony.unplug）
    const here = e.net.grid()!.here.uses
    expect(here.map((u) => u.id)).toEqual(expect.arrayContaining(['colony.dive', 'colony.unplug']))
    expect((await e.colony.use('colony.dive')).status).toBe('applied')
    expect(e.net.view()).not.toBeNull()
    const d = e.deep.view()
    expect(d.active).toBe(true)
    h = clean(await render(pinia, SubnetScreen, {}, '/subnet'))
    expect(h).toContain('data-deep-head')
    expect(text(h)).toContain(d.sea!.name)
    expect(text(h)).toContain(`海況：${d.state!.name}`)
    expect(text(h)).toContain(`深度 ${d.depth}`)
    // 沉溺條在畫面正中：在地圖之前、地圖卡的上方正中；沒有追蹤度條
    expect(h).toContain('data-sink-strip')
    expect(h.indexOf('data-sink-strip')).toBeLessThan(h.indexOf('的子網圖'))
    expect(h).not.toContain('data-trace-panel')
    expect(h).not.toContain('data-trace-value')
    for (const p of d.party) expect(h).toContain(`data-sink="${p.id}"`)
  })

  it('沉溺超過 100 顯示「100＋N」（條夾在 0～100）', async () => {
    const { e, pinia } = await setup()
    await toWreck(e)
    await toSeam(e)
    expect((await e.wreck.use('wreck.seam')).status).toBe('applied')
    expect((await e.colony.use('colony.dive')).status).toBe('applied')
    const pc = e.state.pc!
    const now = e.state.actors[pc]!.sink
    expect(e.commit({ summary: '沉得更深', action: 'netrun.test', changes: [{ op: 'actor.track', id: pc, track: 'sink', delta: 112 - now }] as never })).toBeNull()
    const row = e.deep.view().party.find((p) => p.id === pc)!
    expect(row.over100).toBe(e.state.actors[pc]!.sink - 100)
    expect(row.over100).toBeGreaterThan(0)
    const h = clean(await render(pinia, SubnetScreen, {}, '/subnet'))
    expect(text(h)).toContain(`100＋${row.over100}`)
    expect(h).toMatch(/data-sink-value[^>]*>100＋/)
  })
})

describe('深海的地形', () => {
  it('抬頭寫海域的名字與地形；換裝中的人顯示臨時外觀與「換回」；塑形的處數與繫線照 deepView', async () => {
    const { e, pinia } = await setup()
    await toWreck(e)
    await toSeam(e)
    expect((await e.wreck.use('wreck.seam')).status).toBe('applied')
    expect((await e.colony.use('colony.dive')).status).toBe('applied')
    const pc = e.state.pc!
    const ext = (e.state.ext as unknown as { deep: { run: Record<string, unknown> } & Record<string, unknown> }).deep
    const run = { ...ext.run, costume: { [pc]: { style: '舞衣', value: 4 } }, tether: [pc, 'c9'] }
    expect(e.commit({ summary: '地形', action: 'netrun.test', changes: [{ op: 'ext', key: 'deep', value: { ...ext, run, marks: { [pc]: ['一圈花紋', '一對鰭'] } } }] as never })).toBeNull()
    const d = e.deep.view()
    expect(d.party.find((p) => p.id === pc)).toMatchObject({ costume: '舞衣', marks: 2 })
    let h = clean(await render(pinia, SubnetScreen, {}, '/subnet'))
    expect(text(h)).toContain(d.sea!.name)
    if (d.terrain.keys.length) expect(h).toContain('data-deep-terrain')
    expect(text(h)).toContain('穿著「舞衣」')
    expect(text(h)).toContain('塑形 2 處')
    expect(h).toContain('data-change-back')
    expect(h).toContain('data-sink-costume')
    // 換回：引擎的 deep.change_back；之後沒有人穿著
    expect(e.deep.changeBackBlock()).toBeNull()
    const r = await e.deep.changeBack()
    expect(r.status, r.reason).toBe('applied')
    expect(e.deep.view().party.every((p) => p.costume === null)).toBe(true)
    h = clean(await render(pinia, SubnetScreen, {}, '/subnet'))
    expect(h).not.toContain('data-change-back')
    // SKIN 店的重設：人在深海裡灰掉，原因是引擎的
    expect(e.deep.resetShapeBlock()).toBe('你還在深海裡，要先上浮。')
  })

  it('角色的內海分頁有「重設塑形」：只在有記號時列，能不能做是引擎的', async () => {
    const src = (await import('../../src/dialogs/character/NetTab.vue?raw')).default as string
    expect(src).toContain('data-reset-shape')
    expect(src).toContain('eng.deep.resetShapeBlock()')
    expect(src).toContain('hasMarks(')
  })
})

/** 把一趟深海直接放在「海域走完、等著三選一」（引擎的 ext.deep；走完兩層要打首領，畫面測試不重打一次） */
function pendingDeep(e: Eng, sea = 'sea_1') {
  const run = { id: 'd1', since: 0, depth: 1, seas: [sea], sea, state: 'calm', layer: 2, boss: null, float1: false, seed: 7, pending: 'current' }
  expect(e.commit({ summary: '海域走完', action: 'deep.test', changes: [{ op: 'ext', key: 'deep', value: { seq: 1, run } }] as never })).toBeNull()
}

describe('海域最後的三選一與群落', () => {
  it('三選一照引擎的 options：灰掉的原因一樣；去群落 → 群落地圖 → 回到海流 → 三選一還在', async () => {
    const { e, pinia } = await setup({ sink: true })
    await diveIn(e)
    pendingDeep(e)
    expect(e.outside.where()).toBe('deep')
    const opts = e.deep.view().options
    expect(opts.map((o) => o.id)).toEqual(expect.arrayContaining(['surface', 'current', 'colony', 'ferry']))
    let h = clean(await render(pinia, OutsideScreen))
    expect(h).toContain('data-deep-choice')
    for (const o of opts) expect(h).toContain(`data-choice="${o.id}"`)
    expect(h).toContain('data-sink-strip')
    // 灰掉的原因：全隊沉溺不到 50 時「去群落」灰掉，原因與引擎一樣
    const pc = e.state.pc!
    const sink = e.state.actors[pc]!.sink
    expect(e.commit({ summary: '沉溺降一點', action: 'deep.test', changes: [{ op: 'actor.track', id: pc, track: 'sink', delta: -(sink - 20) }] as never })).toBeNull()
    const low = e.deep.view().options.find((o) => o.id === 'colony')!
    expect(low.block).toContain('沉溺要到')
    h = clean(await render(pinia, OutsideScreen))
    expect(text(h)).toContain(low.block!)
    expect(e.state.actors[pc]!.sink).toBe(20)
    expect(e.commit({ summary: '再沉下去', action: 'deep.test', changes: [{ op: 'actor.track', id: pc, track: 'sink', delta: 40 }] as never })).toBeNull()
    expect(e.deep.view().options.find((o) => o.id === 'colony')!.block).toBeNull()
    // 去群落
    const r = await e.deep.use('deep.colony')
    expect(r.status, r.reason).toBe('applied')
    expect(e.outside.where()).toBe('colony')
    const c = e.colony.view()!
    expect(c.wall).toBeUndefined()
    expect(c.doors.length).toBeGreaterThan(0)
    h = clean(await render(pinia, OutsideScreen))
    expect(h).toContain('data-doors')
    expect(text(h)).toContain(c.doors[0]!.zoneName)
    expect(h).toContain('data-resident')
    // 回到海流（站在入口）
    expect(e.net.grid()!.here.uses.map((u) => u.id)).toContain('colony.leave')
    expect((await e.colony.use('colony.leave')).status).toBe('applied')
    expect(e.outside.where()).toBe('deep')
    expect(e.deep.view().options.map((o) => o.id)).toEqual(opts.map((o) => o.id))
    h = clean(await render(pinia, OutsideScreen))
    expect(h).toContain('data-deep-choice')
  })
})

describe('示意模式', () => {
  it('「示意：沉溺 65」只在示意模式開著才出現；開了，主角開局的沉溺是 65（M6-ui-evergleam 從 50 改成 65）', async () => {
    const src = (await import('../../src/screens/NewGameScreen.vue?raw')).default as string
    expect(src.indexOf('data-demo-sink')).toBeGreaterThan(src.indexOf('<template v-if="demoOn">'))
    expect(src).toContain('sink: demoOn.value && demoSink.value')
    const off = await setup({ sink: false })
    expect(off.e.state.actors[off.e.state.pc!]!.sink).toBeLessThan(65)
    const on = await setup({ sink: true })
    expect(on.e.state.actors[on.e.state.pc!]!.sink).toBe(65)
  })

  it('示意包有蚌殼市與暗礁的水道口兩個去處（潛入之後選），群落不在清單裡直接去（渡口 ns_wall_ferry 是 engine/data 的，目前沒有 when，會列在清單裡，已回報）', async () => {
    const { e } = await setup()
    await diveIn(e)
    const ids = e.dive.view().sites.map((s) => s.id)
    expect(ids).toEqual(expect.arrayContaining([CLAM_SITE, REEF_SITE]))
    expect(ids).not.toContain('site_col_rel')
  })
})

describe('掃原始碼', () => {
  it('元件沒有沉溺、DC、門的判斷（只排引擎給的欄位）', async () => {
    const files = import.meta.glob(['../../src/components/outside/*.vue', '../../src/screens/OutsideScreen.vue', '../../src/dialogs/ReefDialog.vue', '../../src/lib/outsideView.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    expect(Object.keys(files).length).toBeGreaterThanOrEqual(7)
    for (const [name, src] of Object.entries(files)) {
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '')
      expect(code, name).not.toMatch(/sink_min|calm_at|colony_sink|unplug_trace|checkPassChance|chanceOf|rules\./)
      expect(code, name).not.toMatch(/(?:\.|\b)(?:sink|value|dc)\s*(?:>=|<=|>|<)\s*\d/)
      expect(code, name).not.toMatch(/\bdc\s*[+\-*]/i)
    }
  })

  it('追蹤度條只在有追蹤度的一趟畫：子網頁看 trace.value 是不是 null', async () => {
    const src = (await import('../../src/screens/SubnetScreen.vue?raw')).default as string
    expect(src).toContain("view.value.trace.value !== null")
    expect(src).toContain('data-trace-panel')
    expect(src).not.toContain('這一區沒有追蹤度')
  })
})
