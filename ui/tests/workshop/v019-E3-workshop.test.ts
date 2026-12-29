// 不變式 5129～5131：dev/work/v019-editor-ux.md 的 E3 與減量方案 4、5（AI 工坊先看到常用的，其餘收進「進階」；功能不拿掉，改過的一定看得到）。
// 引擎用真的，畫面用 Vue 的伺服器端渲染轉成 HTML 檢查。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { withHard, withNewStyle, withSection } from '../../src/lib/promptEdit'
import { COMMON_TASKS, sectionName } from '../../src/lib/workshopView'
import { DRAFT, PACK } from '../commission/fixtures'
import AiWorkshopScreen from '../../src/screens/AiWorkshopScreen.vue'
import TaskPage from '../../src/components/workshop/TaskPage.vue'
import TaskTree from '../../src/components/workshop/TaskTree.vue'
import SetsPage from '../../src/components/workshop/SetsPage.vue'
import LorePane from '../../src/components/workshop/LorePane.vue'
import PreviewPane from '../../src/components/workshop/PreviewPane.vue'
import RoutePage from '../../src/components/workshop/RoutePage.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const SRC = import.meta.glob(['../../src/components/workshop/*.vue', '../../src/screens/AiWorkshopScreen.vue', '../../src/stores/workshop.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
type Pinia = ReturnType<typeof createPinia>
async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const count = (h: string, re: RegExp): number => (h.match(re) ?? []).length
const LORE = { id: 'wb_test', content: { lore_entry: [
  { id: 'lore_t_const', uid: 7001, comment: '測試常駐', key: [], content: '這座城市永遠下著雨。', order: 1, constant: true, extensions: { cpp: { mode: 'constant', topics: [], tasks: [] } } },
  { id: 'lore_t_key', uid: 7002, comment: '測試關鍵字', key: ['霓虹招牌'], content: '招牌的光是粉紅色的。', order: 20, extensions: { cpp: { mode: 'keyword', topics: [], tasks: [] } } },
] } }

async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK, LORE as never], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const ws = useWorkshop()
  ws.useStorage(memoryPromptsets())
  await ws.load()
  return { e, ws, pinia }
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  const kv = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kv.get(k) ?? null, setItem: (k: string, v: string) => { kv.set(k, v) }, removeItem: (k: string) => { kv.delete(k) } })
})

describe('左欄：先看到常用的，其餘收進「進階」', () => {
  it('平常只有文風、常用任務、模型、世界書；沒有英文代號；常用任務都是引擎認得的，寫正文在內', async () => {
    const { ws, pinia } = await setup()
    const all = ws.groups.flatMap((g) => g.keys)
    for (const k of COMMON_TASKS) expect(all, k).toContain(k)
    expect(COMMON_TASKS).toContain('narrate')
    const h = await render(pinia, TaskTree)
    expect(count(h, /data-key="/g)).toBe(COMMON_TASKS.length)
    for (const c of ['style', 'route', 'lore']) expect(h).toContain(`data-cat="${c}"`)
    for (const c of ['chains', 'shared', 'image', 'usage', 'log']) expect(h).not.toContain(`data-cat="${c}"`)
    expect(h).not.toContain('>narrate<')
  })
  it('展開進階：每個鍵、每一類都在，一個都沒少；展開過就記住', async () => {
    const { ws, pinia } = await setup()
    ws.setAdvanced(true)
    const h = await render(pinia, TaskTree)
    const keys = [...h.matchAll(/data-key="([^"]+)"/g)].map((m) => m[1]!)
    expect([...keys].sort()).toEqual(ws.groups.flatMap((g) => g.keys).sort())
    for (const c of ['style', 'route', 'lore', 'chains', 'shared', 'image', 'usage', 'log']) expect(h).toContain(`data-cat="${c}"`)
    setActivePinia(createPinia())
    expect(useWorkshop().advanced).toBe(true)
  })
  it('收著的時候，進階裡改過的照樣列出來、有記號；正在看的也列出來', async () => {
    const { ws, pinia } = await setup()
    ws.edit((s) => withSection(s, 'relate', 'role', '我改的'))
    ws.edit((s) => withHard(s, 'H1', false))
    const h = await render(pinia, TaskTree)
    expect(h).toMatch(/data-key="relate"[^>]*>\s*<i[^>]*data-changed-dot/)
    expect(h).toMatch(/data-cat="shared"[^>]*>\s*<i[^>]*data-changed-dot/)
    ws.selectTask('text:post_text')
    expect(await render(pinia, TaskTree)).toContain('data-key="text:post_text"')
    ws.edit((s) => withNewStyle(s, ws.ctx.defaults).set)
    expect(await render(pinia, TaskTree)).toMatch(/data-cat="style"[^>]*>\s*<i[^>]*data-changed-dot/)
  })
  it('找任務：名字與代號都找得到，簡體也找得到', async () => {
    const { ws, pinia } = await setup()
    ws.setAdvanced(true)
    ws.taskQuery = '贴文'
    let h = await render(pinia, TaskTree)
    expect([...h.matchAll(/data-key="([^"]+)"/g)].map((m) => m[1])).toEqual(['text:post_text'])
    ws.taskQuery = 'narrate'
    h = await render(pinia, TaskTree)
    expect(h).toContain('data-key="narrate"')
  })
})

describe('任務頁', () => {
  it('順序是自訂、試跑、任務規則、其餘；沒改過的規則收成一列，改過的打開，只顯示能改的那一格', async () => {
    const { ws, pinia } = await setup()
    const h = await render(pinia, TaskPage, { tkey: 'narrate' })
    const at = ['data-fix="post"', 'data-trial-panel', 'data-section="role"', 'data-recipe-panel'].map((x) => h.indexOf(x))
    expect(at.every((x) => x >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(h).not.toContain('data-section-text')
    ws.edit((s) => withSection(s, 'narrate', 'role', '我改的角色'))
    const h2 = await render(pinia, TaskPage, { tkey: 'narrate' })
    expect(count(h2, /data-section-text/g)).toBe(1)
    expect(h2).not.toContain('data-section-default')
    expect(h2).toContain('data-section-compare')
  })
  it('跳到收著的那一段會打開', async () => {
    const { ws, pinia } = await setup()
    ws.focus = 'sec-narrate-story'
    expect(count(await render(pinia, TaskPage, { tkey: 'narrate' }), /data-section-text/g)).toBe(1)
  })
  it('每個任務的每一段都有中文名', async () => {
    const { ws } = await setup()
    for (const t of ws.ctx.tasks.values()) for (const s of t.sections) expect(sectionName(s), `${t.id}.${s}`).toMatch(/[一-鿿]/)
  })
  it('「用在哪」收著，內容還在', async () => {
    const { pinia } = await setup()
    const h = await render(pinia, TaskPage, { tkey: 'narrate' })
    expect(h).toMatch(/<details[^>]*data-used-box(?![^>]*\sopen)[^>]*>/)
    expect(h).toContain('data-used')
  })
})

describe('預覽沒有紀錄時用樣本排', () => {
  it('標明是樣本；沒有紀錄也沒有樣本的說一句，不提開發用語；做過行動之後用真的紀錄', async () => {
    const { e, ws, pinia } = await setup()
    ws.selectTask('narrate')
    const p = ws.preview
    expect(p.ok && p.sample).toBe(true)
    expect(await render(pinia, PreviewPane)).toContain('data-preview-sample')
    ws.selectTask('prompt_review')
    const none = ws.preview
    expect(none.ok).toBe(false)
    if (!none.ok) expect(none.why).not.toMatch(/第 ?\d+ ?張|樣本情境在/)
    e.setAi({ useAi: true })
    expect((await e.act({ kind: 'free', text: '我看看四周' })).status).toBe('applied')
    ws.selectTask('narrate')
    const real = ws.preview
    expect(real.ok && !real.sample).toBe(true)
    expect(await render(pinia, PreviewPane)).not.toContain('data-preview-sample')
  })
  it('文字槽只用自己那一格的樣本', async () => {
    const { ws } = await setup()
    ws.selectTask('text:post_text')
    const p = ws.preview
    expect(p.ok && p.sample && p.view.target === 'text:post_text').toBe(true)
  })
})

describe('世界書', () => {
  it('一開始沒有打開任何一條；點了就在那一列底下打開', async () => {
    const { ws, pinia } = await setup()
    expect(await render(pinia, LorePane)).not.toContain('data-lore-content')
    ws.loreSelId = 'lore_t_const'
    const h = await render(pinia, LorePane)
    const row = h.indexOf('data-lore="lore_t_const"'), edit = h.indexOf('data-lore-content'), next = h.indexOf('data-lore="lore_t_key"')
    expect(row).toBeGreaterThan(-1)
    expect(edit).toBeGreaterThan(row)
    expect(edit).toBeLessThan(next)
  })
  it('搜尋名字、關鍵字、內容；簡體找得到繁體；新增時清掉搜尋', async () => {
    const { ws } = await setup()
    ws.loreQuery = '测试常驻'
    expect(ws.loreShown.map((r) => r.id)).toEqual(['lore_t_const'])
    ws.loreQuery = '霓虹'
    expect(ws.loreShown.map((r) => r.id)).toContain('lore_t_key')
    ws.loreQuery = '沒有這種字'
    expect(ws.loreShown).toEqual([])
    ws.addLore()
    expect(ws.loreShown.some((r) => r.id === ws.loreSelId)).toBe(true)
  })
})

describe('提示詞組', () => {
  it('有沒存的改動時換組：先問；留著就不動、丟掉就換、存下來再換就存', async () => {
    const { ws, pinia } = await setup()
    const first = ws.activeId
    const edit = (t: string) => ws.edit((s) => withSection(s, 'narrate', 'role', t))
    edit('甲')
    expect(await ws.attempt(() => ws.create())).toBe('asked')
    expect(ws.sets).toHaveLength(1)
    expect(await render(pinia, SetsPage)).toContain('data-leave-confirm')
    await ws.leaveWith('keep')
    expect(ws.pendingLeave).toBeNull()
    expect(ws.dirty).toBe(true)
    await ws.attempt(() => ws.create())
    await ws.leaveWith('save')
    expect(ws.sets).toHaveLength(2)
    expect(ws.activeId).not.toBe(first)
    expect(ws.sets.find((r) => r.id === first)!.set.tasks.narrate).toBeDefined()
    edit('乙')
    expect(await ws.attempt(async () => ws.switchTo(first))).toBe('asked')
    await ws.leaveWith('drop')
    expect(ws.activeId).toBe(first)
    expect(ws.sets.find((r) => r.id !== first)!.set.tasks.narrate).toBeUndefined()
  })
  it('壞掉的 JSON 先說，不會先丟掉沒存的改動', async () => {
    const { ws } = await setup()
    ws.edit((s) => withSection(s, 'narrate', 'role', '甲'))
    expect(await ws.attempt(() => ws.importText('{'))).toContain('JSON')
    expect(ws.pendingLeave).toBeNull()
  })
  it('按鈕不借用加減鈕的樣式；刪掉要再按一次', () => {
    const src = SRC['../../src/components/workshop/SetsPage.vue']!
    expect(src).not.toContain('stepper')
    expect(src).toContain('再按一次刪掉')
    expect(SRC['../../src/components/workshop/RegexPanel.vue']!).not.toContain('stepper')
  })
})

describe('模型與路由、整頁', () => {
  it('預設只列改過的任務；顯示全部之後每個都在，而且記住', async () => {
    const { ws, pinia } = await setup()
    const st = useSettings()
    expect(count(await render(pinia, RoutePage), /data-route-row=/g)).toBe(1)
    st.s.taskSource = { relate: '主力' }
    expect(await render(pinia, RoutePage)).toContain('data-route-row="relate"')
    ws.setRouteAll(true)
    expect(count(await render(pinia, RoutePage), /data-route-row=/g)).toBe(ws.ctx.tasks.size + 1)
    setActivePinia(createPinia())
    expect(useWorkshop().routeAll).toBe(true)
  })
  it('平常沒有 LOCK 橫條、沒有「錯誤 0」這種數字，沒改時沒有存與還原', async () => {
    const { ws, pinia } = await setup()
    const h = await render(pinia, AiWorkshopScreen)
    expect(h).not.toContain('LOCK')
    expect(h).not.toContain('data-head-counts')
    expect(h).not.toContain('data-revert')
    ws.edit((s) => withSection(s, 'narrate', 'role', '甲'))
    const h2 = await render(pinia, AiWorkshopScreen)
    expect(h2).toContain('存下來')
    expect(h2).toContain('data-revert')
  })
  it('玩家看得到的字沒有開發用語', () => {
    for (const [f, src] of Object.entries(SRC)) {
      const text = src.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '')
      for (const line of text.split('\n')) if (/[一-鿿]/.test(line)) expect(line, f).not.toMatch(/第 ?\d+ ?張|IndexedDB|開 Worker|引擎|LOCK|工單|M\d-/)
    }
  })
})
