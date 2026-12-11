// 0gl（dev/work/0gl-seduce-threshold-setting.md）：誘惑開成人場景前的親密度門檻放進設定頁（遊戲分頁的「成人相關」一列），預設 10。
// 設定存在這一局的 ext.npcs.seduceAt，經既有的 people.lifeSettings／setLifeSettings 讀寫（不動 stores/engine.ts）；引擎的判斷是 seduceGate（L6）。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查；「改了」就是呼叫 store 的 setLifeSettings（元件的 onchange 只是接上它）；
// 「生效」拿另一個獨立的引擎（讀同一份存檔）直接問 seduceGate。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { Change } from '@engine/src'
import { Game, FakeProvider } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { SCENE_AFFINITY, sceneAffinityOf, seduceGate } from '@engine/src/features/npcs'
import { useEngine } from '../../src/stores/engine'
import { demoPack, demoStartFeature, withDemoOrigins } from '../../src/data/demo'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'
import settingsSrc from '../../src/dialogs/SettingsDialog.vue?raw'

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
const NPC = 'npc_xiaomai'
const clean = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '')

async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
function start(seed = 5) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed, draft: DRAFT, demo: { on: true } })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
/** 另一個獨立的引擎讀同一份存檔（可以先改存檔的內容，模擬舊存檔） */
function oracle(e: Eng, edit?: (raw: { state: { ext: { npcs: Record<string, unknown> } } }) => void): Game {
  const pack = withDemoOrigins(demoPack())
  const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, pack], fakeProvider: new FakeProvider() })
  let raw = e.save()
  if (edit) { const o = JSON.parse(raw); edit(o); raw = JSON.stringify(o) }
  expect(g.load(raw)).toBeNull()
  return g
}
const ok = async (p: Promise<{ status: string; reason?: string }>) => { const r = await p; expect(r.reason ?? r.status).toBe('applied') }
/** 把小麥對主角的親密度設成某個值（量表照人分開記） */
function setAffinity(e: Eng, n: number): void {
  expect(e.ledger([{ op: 'meter', kind: 'affinity', key: NPC, set: n } as unknown as Change])).toBeNull()
}
/** 在獨立的引擎裡問：現在的親密度夠不夠誘惑去問 AI（傾向相合的路不在這裡測） */
const possible = (e: Eng): boolean | undefined => {
  const g = oracle(e)
  const gate = seduceGate(g.k, g.state, { kind: 'npc_seduce', target: NPC } as never)
  return gate?.possible
}
const inputOf = (dom: string): string => /<input[^>]*data-seduce-affinity-input[^>]*>/.exec(clean(dom))?.[0] ?? ''

beforeEach(() => setActivePinia(createPinia()))

describe('設定頁：誘惑開成人場景要的親密度（0gl）', () => {
  it('遊戲分頁看得到：成人相關的一組、輸入格（預設 10、範圍 0～100、步進 5）、預設值', async () => {
    const { pinia } = start()
    const dom = clean(await render(pinia, SettingsDialog, { tab: 'game' }))
    expect(dom).toMatch(/data-seduce-group/)
    expect(dom).toMatch(/data-seduce-affinity/)
    const inp = inputOf(dom)
    expect(inp).toMatch(/value="10"/)
    expect(inp).toMatch(/min="0"/)
    expect(inp).toMatch(/max="100"/)
    expect(inp).toMatch(/step="5"/)
    expect(dom).toContain('誘惑開成人場景要的親密度')
    expect(dom).toMatch(/預設 <b[^>]*>10<\/b>/)
    // 預設值沒有「已改」的記號
    expect(/<div[^>]*data-seduce-affinity[^>]*>/.exec(dom)![0]).not.toMatch(/chg/)
  })

  it('說明講清楚作用：親密度到門檻或傾向對得上才去問 AI、只決定問不問、可略過（說明在「?」裡，平常不畫，看原始碼）', () => {
    const hint = /<Hint>(誘惑成功之後[^<]*)<\/Hint>/.exec(settingsSrc)?.[1] ?? ''
    for (const w of ['親密度', '傾向對得上', '去問 AI', '日誌寫沒進的原因', '這一次行動開始之前', '你也可以在場景開始前略過', '範圍', '每次', '預設']) expect(hint, w).toContain(w)
  })

  it('改了就生效：30 之後輸入格是 30、引擎的值是 30，親密度 25 不可能、30 可能；改回 10 又可能', async () => {
    const { e, pinia } = start()
    setAffinity(e, 11)
    expect(possible(e)).toBe(true) // 預設 10：11 夠
    await ok(e.people.setLifeSettings({ seduceAffinity: 30 }))
    expect(e.people.lifeSettings().seduceAffinity).toBe(30)
    expect(sceneAffinityOf(oracle(e).state)).toBe(30)
    const dom = clean(await render(pinia, SettingsDialog, { tab: 'game' }))
    expect(inputOf(dom)).toMatch(/value="30"/)
    expect(/<div[^>]*data-seduce-affinity[^>]*>/.exec(dom)![0]).toMatch(/chg/) // 和預設不同：標示已改
    setAffinity(e, 25)
    expect(possible(e)).toBe(false)
    setAffinity(e, 30)
    expect(possible(e)).toBe(true)
    await ok(e.people.setLifeSettings({ seduceAffinity: SCENE_AFFINITY }))
    setAffinity(e, 10)
    expect(possible(e)).toBe(true)
  })

  it('夾值是引擎的（999 → 100、不是數字拒絕）；調日子的其他數字不會動到它', async () => {
    const { e } = start()
    await ok(e.people.setLifeSettings({ seduceAffinity: 999 }))
    expect(e.people.lifeSettings().seduceAffinity).toBe(100)
    await ok(e.people.setLifeSettings({ npcLifeEvery: 5 }))
    expect(e.people.lifeSettings()).toMatchObject({ npcLifeEvery: 5, seduceAffinity: 100 })
    expect((await e.people.setLifeSettings({ seduceAffinity: Number.NaN })).status).toBe('refused')
    expect(e.people.lifeSettings().seduceAffinity).toBe(100)
  })

  it('舊存檔沒有這個欄位：輸入格是 10、引擎用 10；存了讀回來還是調過的值', async () => {
    const { e, pinia } = start()
    await ok(e.people.setLifeSettings({ seduceAffinity: 40 }))
    expect(sceneAffinityOf(oracle(e).state)).toBe(40) // 存檔帶著
    const old = oracle(e, (raw) => { delete raw.state.ext.npcs.seduceAt })
    expect(sceneAffinityOf(old.state)).toBe(10)
    // 沒調過的局（等同舊存檔）：lifeSettings 沒有這個欄位，畫面是預設
    const fresh = start(6)
    expect(fresh.e.people.lifeSettings().seduceAffinity).toBeUndefined()
    expect(inputOf(await render(fresh.pinia, SettingsDialog, { tab: 'game' }))).toMatch(/value="10"/)
    void pinia
  })

  it('還沒開始一局（沒有主角）時不顯示輸入格，寫「開始一局之後才能調」', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useEngine()
    const dom = clean(await render(pinia, SettingsDialog, { tab: 'game' }))
    expect(dom).toMatch(/data-seduce-none/)
    expect(dom).not.toMatch(/data-seduce-affinity-input/)
  })

  it('原始碼：走既有的 setLifeSettings，沒有自己判斷門檻、也沒有動 stores/engine.ts 的介面', () => {
    expect(settingsSrc).toMatch(/setLife\(\{ seduceAffinity/)
    expect(settingsSrc).toMatch(/SCENE_AFFINITY/)
    expect(settingsSrc).not.toMatch(/seduceGate/)
  })
})
