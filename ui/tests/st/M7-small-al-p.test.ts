// 驗收測試：dev/work/M7-small-al-p.md（P：匯入的酒館預設條目在工坊能直接改字、還原；不變式 1920～1923 的介面端）。
// 引擎用真的（importSt、editStEntry、restoreStEntry）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）。
// 最高準則：改字不加任何內容檢查；HTML 與 <script> 一律當文字。AL（先不管）停在核心的介面，這裡沒有它的測試。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, ST_LIMITS, importSt, readImported, stEditedIds } from '@engine/src'
import type { StImportInput } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import type { StWorkerLike } from '../../src/lib/stImport'
import { stInfo } from '../../src/lib/stView'
import { DRAFT, PACK } from '../commission/fixtures'
import StPanel from '../../src/components/workshop/StPanel.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
const SRC = import.meta.glob(['../../src/components/workshop/StPanel.vue', '../../src/lib/stView.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

const MAIN_TEXT = '你是說書人。<b>粗</b><script>alert(1)</script>{{user}} 遇見 {{char}}。'
const MINI = JSON.stringify({
  temperature: 0.8,
  prompts: [
    { identifier: 'main', name: '主要', role: 'system', content: MAIN_TEXT, marker: false, injection_position: 0 },
    { identifier: 'chatHistory', name: 'Chat History', marker: true },
    { identifier: 'radio_cold', name: '冷', role: 'system', content: '<<<|catgodml|radio:主文風:冷硬>>>\n句子短。', marker: false, injection_position: 0 },
    { identifier: 'radio_warm', name: '暖', role: 'system', content: '<<<|catgodml|radio:主文風:溫柔>>>\n句子長。', marker: false, injection_position: 0 },
  ],
  prompt_order: [{ character_id: 100001, order: [
    { identifier: 'main', enabled: true }, { identifier: 'chatHistory', enabled: true }, { identifier: 'radio_cold', enabled: true }, { identifier: 'radio_warm', enabled: false },
  ] }],
})

const routerOf = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>): Promise<string> {
  const r = routerOf()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(StPanel)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
function inlineWorker(): StWorkerLike & { terminated: boolean } {
  const w: StWorkerLike & { terminated: boolean } = {
    terminated: false, onmessage: null, onerror: null,
    postMessage(m: unknown) { queueMicrotask(() => { w.onmessage?.({ data: { ok: true, result: importSt(m as StImportInput) } }) }) },
    terminate() { w.terminated = true },
  }
  return w
}
async function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const ws = useWorkshop()
  ws.useStorage(memoryPromptsets())
  await ws.load()
  ws.useStWorker(() => inlineWorker())
  ws.stAck = true
  await ws.stImportFile('mini.json', MINI)
  expect(ws.stRun.phase).toBe('done')
  ws.stApply()
  return { ws, pinia }
}
const textOf = (ws: ReturnType<typeof useWorkshop>, id: string): string | undefined => readImported(ws.draft.imported)?.entries.find((e) => e.id === id)?.text

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
})

describe('P：匯入的條目改字（store）', () => {
  it('stText 改草稿、記原文；ok 回 null；草稿變髒、存下來之後存進提示詞組', async () => {
    const { ws } = await setup()
    const dirtyBefore = ws.dirty
    expect(ws.stText('main', '改過的主要提示')).toBeNull()
    expect(textOf(ws, 'main')).toBe('改過的主要提示')
    expect(stEditedIds(ws.draft)).toEqual(['main'])
    expect(ws.dirty).toBe(true)
    expect(dirtyBefore).toBe(true) // 匯入放進草稿本來就算有改；重點是下面存下來之後來回不丟
    await ws.save()
    expect(ws.dirty).toBe(false)
    expect(textOf(ws, 'main')).toBe('改過的主要提示')
    expect(stEditedIds(ws.draft)).toEqual(['main'])
  })
  it('不做內容檢查：HTML、script、巨集、空字串原樣收；只擋格式（槽位、超過上限）', async () => {
    const { ws } = await setup()
    for (const t of ['<b>x</b><script>alert(2)</script>', '{{user}}{{random::a::b}}', '']) {
      expect(ws.stText('main', t)).toBeNull()
      expect(textOf(ws, 'main')).toBe(t)
    }
    expect(ws.stText('chatHistory', '字')).toEqual(expect.any(String))
    const before = textOf(ws, 'main')
    expect(ws.stText('main', 'x'.repeat(ST_LIMITS.entryChars + 1))).toEqual(expect.any(String))
    expect(textOf(ws, 'main')).toBe(before)
  })
  it('stRestore 換回匯入的原文；改字不動別條與開關', async () => {
    const { ws } = await setup()
    const offBefore = readImported(ws.draft.imported)!.entries.map((e) => e.on)
    ws.stText('main', '改')
    expect(readImported(ws.draft.imported)!.entries.map((e) => e.on)).toEqual(offBefore)
    ws.stRestore('main')
    expect(textOf(ws, 'main')).toBe(MAIN_TEXT)
    expect(stEditedIds(ws.draft)).toEqual([])
  })
  it('整理給畫面的列：改過的標 edited', async () => {
    const { ws } = await setup()
    ws.stText('radio_cold', '冷硬一點')
    const rows = stInfo(ws.draft.imported)!.rows
    expect(rows.filter((r) => r.edited).map((r) => r.id)).toEqual(['radio_cold'])
  })
})

describe('P：匯入的條目改字（畫面）', () => {
  it('展開的條目是文字框（原文當文字、HTML 被跳脫）；槽位沒有；沒改過沒有還原鈕', async () => {
    const { ws, pinia } = await setup()
    ws.stOpen = 'main'
    const h = await render(pinia)
    expect(h).toMatch(/<textarea[^>]*data-st-edit/)
    expect(h).toContain('&lt;b&gt;粗&lt;/b&gt;&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(h).not.toMatch(/<script/i)
    expect(h).not.toContain('data-st-restore')
    expect(h).not.toContain('data-st-edited')
    expect(h).toMatch(new RegExp(`maxlength="${ST_LIMITS.entryChars}"`))
    ws.stOpen = 'chatHistory'
    expect(await render(pinia)).not.toContain('data-st-edit')
  })
  it('改過的條目標「改過」，展開有「還原成匯入的原文」，還原之後都消失（單選組裡的條目也一樣）', async () => {
    const { ws, pinia } = await setup()
    ws.stText('main', '新的字')
    ws.stText('radio_cold', '冷硬一點')
    ws.stOpen = 'radio_cold'
    const h = await render(pinia)
    expect((h.match(/data-st-edited/g) ?? []).length).toBe(2)
    expect(h).toMatch(/data-st-restore/)
    expect(h).toContain('還原成匯入的原文')
    expect(h).toContain('冷硬一點')
    ws.stRestore('radio_cold')
    ws.stRestore('main')
    const h2 = await render(pinia)
    expect(h2).not.toContain('data-st-edited')
    expect(h2).not.toContain('data-st-restore')
  })
  it('原始碼：文字框用插值與 value 綁定，沒有 v-html、沒有任何內容檢查；引擎規則不寫在元件', () => {
    const src = Object.values(SRC).join('\n')
    expect(src).not.toMatch(/v-html|innerHTML/)
    expect(src).toContain('ws.stText')
    expect(src).toContain('ws.stRestore')
    expect(src).not.toMatch(/(?:editStEntry|restoreStEntry)\(/) // 規則在引擎，元件只經 store 呼叫（不呼叫引擎的函式）
  })
})
