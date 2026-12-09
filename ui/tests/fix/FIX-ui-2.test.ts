// 驗收測試：dev/work/FIX-ui-2.md（cpp-ui）。待修清單 0x、0b、0d、0q、0t。不變式 2711～2715（dev/invariants.md）。
// 0x 住處沒寫版面時畫面拿得到引擎內建的版面；沒有地圖時側欄給睡覺與整理
// 0b 正式世界沒有金鑰：不接假的服務商，事件與行動走退路，正文裡沒有「（假的服務商）」
// 0d 成人場景的操作格固定、日誌自己捲動
// 0q 成人場景結束後整場的正文寫完仍留在戰報卡，按「繼續」才離開，主日誌那一條也有這段正文
// 0t 說話之後場景日誌顯示說的原文
import { useUi } from '../../src/stores/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { FakeProvider } from '@engine/src'
import type { CreationDraft } from '@engine/src/features/creation'
import { useEngine } from '../../src/stores/engine'
import HomeScreen from '../../src/screens/MainScreen.vue'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import SceneDebrief from '../../src/components/scene/SceneDebrief.vue'
import sceneSrc from '../../src/screens/AdultSceneScreen.vue?raw'
import { setup as sceneSetup, html as sceneHtml, text as sceneText } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>

const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')

// ---- 0x：住處沒寫版面 ----
const STREET: Rec = {
  id: 'm_street', kind: 'block', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E........E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '無版面的單位' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
  }],
}
const PACK_NOLAYOUT: ContentPack = {
  id: 'fix_ui_2_home',
  content: {
    special_map: [structuredClone(STREET)],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'd_t', name: '測試區', grade: 1, price_mult: 1, blocks: ['b_t'] }],
    block: [{ id: 'b_t', district: 'd_t', name: '測試街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '無版面的單位' } } }],
    residence: [{ id: 'r_none', name: '無版面的單位', district: 'd_t', block: 'b_t', facility: 'F1', level: 1, max_level: 1, rent: 100, conceal: 1 }],
  } as unknown as ContentPack['content'],
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
} as unknown as CreationDraft

async function homeSetup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK_NOLAYOUT] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.ledger([{ op: 'cred', delta: 50000 - e.money.cred }])
  expect((await e.home.rent('r_none')).status).toBe('applied')
  expect((await e.world.arrive('b_t', 'F1')).status).toBe('applied')
  return { pinia, e }
}
async function renderHome(pinia: ReturnType<typeof createPinia>): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/home')
  await r.isReady()
  useUi(pinia).homeOpen = true
  const app = createSSRApp(HomeScreen)
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}

beforeEach(() => setActivePinia(createPinia()))

describe('不變式 2711：住處沒寫版面時，畫面拿得到引擎內建的版面', () => {
  it('home.layout 走 homeLayout：沒寫 layouts 的住處拿到內建版面（有格子、有房間）；畫面畫得出地圖，沒有「沒畫好」', async () => {
    const { pinia, e } = await homeSetup()
    const base = e.home.baseId()!
    const layout = e.home.layout(base)
    expect(layout).not.toBeNull()
    expect(layout!.sheets[0]!.w).toBeGreaterThan(0)
    expect(layout!.sheets[0]!.kinds.flat().length).toBe(layout!.sheets[0]!.w * layout!.sheets[0]!.h)
    const h = await renderHome(pinia)
    expect(h).not.toContain('data-no-layout')
    expect(h).not.toContain('data-nomap-actions')
    expect(h.match(/data-x="/g)!.length).toBe(layout!.sheets[0]!.w * layout!.sheets[0]!.h)
  })

  it('真的沒有地圖（版面讀不到）：側欄有睡覺與整理，睡覺是引擎的 rest.sleepBlock 為 null 時可按', async () => {
    const { pinia, e } = await homeSetup()
    const spy = vi.spyOn(e.home, 'layout').mockReturnValue(null)
    const h = await renderHome(pinia)
    spy.mockRestore()
    expect(h).toContain('data-no-layout')
    expect(h).toContain('data-nomap-sleep')
    expect(h).toContain('data-nomap-tidy')
    expect(e.rest.sleepBlock()).toBeNull()
    const sleep = /<[^<>]*data-nomap-sleep[^<>]*>/.exec(h)![0]
    expect(sleep).not.toContain('aria-disabled="true"')
    const r = await e.rest.sleep('home')
    expect(r.status).toBe('applied')
  })
})

// ---- 0b：沒有金鑰 ----
describe('不變式 2712：正式世界沒有金鑰時不接假的服務商，走退路文字', () => {
  const formalDraft = (e: ReturnType<typeof useEngine>): CreationDraft => {
    const sg = e.creation.suggested(DRAFT)
    return { ...DRAFT, ...(sg.bridge !== undefined ? { bridge: sg.bridge } : {}), cyber: sg.cyber, gear: sg.gear } as CreationDraft
  }
  it('正式世界、AI 開著、沒設來源：行動做得成、日誌沒有「假的服務商」、寫正文那一步略過', async () => {
    const e = useEngine()
    e.setAi({ useAi: true })
    e.pickWorld('formal')
    expect(e.newGame({ seed: 7, run: 'r', draft: formalDraft(e), world: 'formal', demo: { on: false } })).toEqual([])
    await e.act({ kind: 'free', text: '我看看四周' })
    await e.textIdle()
    const all = e.log.flatMap((x) => x.prose).join('\n')
    expect(all).not.toContain('假的服務商')
    expect(['skipped', 'fallback']).toContain(e.chainSteps.find((s: { id: string }) => s.id === 'text')!.status)
    expect(e.log[0]!.prose.length).toBeGreaterThan(0)
  })
  it('示意世界（測試用）仍接假的服務商', async () => {
    const e = useEngine()
    e.setAi({ useAi: true })
    e.newGame({ seed: 7 })
    e.createCharacter(DRAFT)
    await e.act({ kind: 'free', text: '我看看四周' })
    await e.textIdle()
    expect(e.log[0]!.prose[0]).toContain('假的服務商')
  })
})

// ---- 0d：操作格固定 ----
describe('不變式 2713：成人場景的操作格固定、日誌自己捲動', () => {
  it('樣式：操作格 sticky 貼底，場景日誌有高度上限並自己捲動', () => {
    expect(sceneSrc).toMatch(/\.sc > :deep\(\.acts\)\s*\{[^}]*position:\s*sticky[^}]*bottom:\s*0/)
    expect(sceneSrc).toMatch(/\.log\s*\{[^}]*max-height[^}]*overflow-y:\s*auto/)
  })
})

// ---- 0q：結束之後的正文 ----
describe('不變式 2714：成人場景結束後正文寫完仍留在戰報卡，按「繼續」才離開，主日誌也有這段', () => {
  it('結束（略過）→ 背景寫完 → debrief 的文字從沒有變成有；主日誌那一條的正文相同；離開鈕寫「繼續」', async () => {
    const s = await sceneSetup({ provider: new FakeProvider() })
    s.e.setAi({ useAi: true, sceneAi: 'off' })
    expect((await s.e.scene.skip()).status).toBe('applied')
    const id = s.e.scene.debrief()!.report
    await s.e.textIdle()
    const d = s.e.scene.debrief()!
    expect(d.report).toBe(id)
    expect(d.text.length).toBeGreaterThan(0)
    // 主日誌：同一份報告的那一條正文就是這一段
    const entry = s.e.log.find((x) => (x as Rec).id === id || (x as Rec).report === id) ?? s.e.log.find((x) => x.prose.join('\n').includes(d.text[0]!))
    expect(entry).toBeTruthy()
    expect(entry!.prose.join('\n')).toContain(d.text[0]!)
    // 畫面：戰報卡有這段字，離開鈕是「繼續」，且戰報卡本身沒有自己把人送走（離開靠按鈕）
    const card = clean(await sceneHtml(s.pinia, AdultSceneScreen, {}, '/scene?gate=0'))
    expect(card).toContain('data-report')
    expect(sceneText(card)).toContain(d.text[0]!.slice(0, 6))
    expect(sceneText(card)).toContain('繼續')
    expect(s.e.scene.debrief()).not.toBeNull()
    const lone = clean(await sceneHtml(s.pinia, SceneDebrief, { debrief: d, fold: false, leaveText: '繼續' }))
    expect(lone).toContain('data-leave')
  })
})

// ---- 0t：說話的原文 ----
describe('不變式 2715：說話之後場景日誌顯示說的原文', () => {
  it('lines 帶 said（玩家輸入的原文，逐字）；畫面的日誌每一句下面寫出原文；沒說話的行沒有', async () => {
    const s = await sceneSetup()
    const said = '今晚留下來，好嗎？'
    const r = await s.e.scene.act({ kind: 'talk', text: said } as never)
    expect(r.reason ?? '').toBe('')
    expect(r.status).toBe('applied')
    const lines = s.e.scene.lines()
    const talk = lines.filter((l) => l.said !== undefined)
    expect(talk).toHaveLength(1)
    expect(talk[0]!.said).toBe(said)
    expect(talk[0]!.who).toBe(s.e.state.pc)
    for (const l of lines) if (l.said === undefined) expect(l.text).not.toContain(said)
    const h = clean(await sceneHtml(s.pinia, AdultSceneScreen, {}, '/scene?gate=0'))
    expect(h).toContain('data-said')
    expect(sceneText(h)).toContain(said)
  })
})
