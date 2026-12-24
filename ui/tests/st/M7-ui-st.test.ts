// 驗收測試：dev/work/M7-ui-st.md（第 29 張，cpp-ui）。AI 工坊的酒館預設與世界書匯入：Worker 與逾時、匯入報告、條目的開關與 radio 分組、整份的開關、預覽的標示。
// 引擎用真的（importSt、applyStImport、setStEntry、setStImported、game.prompts.preview）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）。
// 最高準則：匯入的東西原樣顯示、原樣用，介面不加任何內容檢查；HTML 與 <script> 一律當文字。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, ST_LIMITS, importSt, readImported } from '@engine/src'
import type { StImportInput } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { ST_IMPORT_TIMEOUT_MS, runStImport } from '../../src/lib/stImport'
import type { StWorkerLike } from '../../src/lib/stImport'
import { DRAFT, PACK } from '../commission/fixtures'
import StPanel from '../../src/components/workshop/StPanel.vue'
import PreviewPane from '../../src/components/workshop/PreviewPane.vue'
import SharedPage from '../../src/components/workshop/SharedPage.vue'
import SetsPage from '../../src/components/workshop/SetsPage.vue'
import setsSource from '../../src/components/workshop/SetsPage.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

/** 原始碼（掃描用；不用 node:fs，走 vite 的 raw 匯入）與兩份樣本（檔案不在就空的，對應的測試跳過） */
const SRC = import.meta.glob(['../../src/**/*.{ts,vue,css}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const SAMPLES = import.meta.glob('../../../dev/fixtures-external/st/*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const sample = (name: string): string | undefined => Object.entries(SAMPLES).find(([p]) => p.endsWith(name))?.[1]
const IZUMI = sample('Izumi_1029.json')
const MEOW = sample('Meowssiah-2.1.7.json')

type Rec = Record<string, unknown>
type Pinia = ReturnType<typeof createPinia>
const routerOf = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = routerOf()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const count = (h: string, re: RegExp): number => (h.match(re) ?? []).length

// ---- 假的 Worker：在同一個執行緒裡呼叫真的 importSt（測試沒有瀏覽器），訊息格式和真的 Worker 一樣 ----
function inlineWorker(): StWorkerLike & { terminated: boolean } {
  const w: StWorkerLike & { terminated: boolean } = {
    terminated: false, onmessage: null, onerror: null,
    postMessage(m: unknown) {
      queueMicrotask(() => {
        if (w.terminated) return
        try { w.onmessage?.({ data: { ok: true, result: importSt(m as StImportInput) } }) } catch (e) { w.onmessage?.({ data: { ok: false, why: String((e as Error).message) } }) }
      })
    },
    terminate() { w.terminated = true },
  }
  return w
}
/** 永遠不回答的 Worker */
function hangingWorker(): StWorkerLike & { terminated: boolean; sent: unknown[] } {
  const w = { terminated: false, sent: [] as unknown[], onmessage: null, onerror: null, postMessage(m: unknown) { w.sent.push(m) }, terminate() { w.terminated = true } }
  return w as never
}

// ---- 一份自己寫的小預設：開頭的 HTML 與 <script>、兩個單選、一個複選、前段的亂數、槽位、深度、腳本、有 HTML 的正則 ----
const SCRIPT_NAME = 'SECRET_SCRIPT_NAME_XYZ'
const SCRIPT_URL = 'https://evil.example/boot.js'
const mini = (): Rec => ({
  temperature: 0.8, top_p: 0.9, top_k: 40, openai_max_tokens: 2000,
  prompts: [
    { identifier: 'main', name: '主要', role: 'system', content: '你是說書人。<b>粗</b><script>alert(1)</script>{{user}} 遇見 {{char}}。', marker: false, injection_position: 0 },
    { identifier: 'worldInfoBefore', name: 'World Info (before)', marker: true },
    { identifier: 'front_rand', name: '前段亂數', role: 'system', content: '開頭：{{random:晴,雨}}。', marker: false, injection_position: 0 },
    { identifier: 'menu_rain', name: '雨', role: 'system', content: '<<<|catgodml|menu:天氣:多一點雨>>>\n場景裡常常下雨。', marker: false, injection_position: 0 },
    { identifier: 'radio_cold', name: '冷', role: 'system', content: '<<<|catgodml|radio:主文風:冷硬>>>\n句子短。', marker: false, injection_position: 0 },
    { identifier: 'radio_warm', name: '暖', role: 'system', content: '<<<|catgodml|radio:主文風:溫柔>>>\n句子長。', marker: false, injection_position: 0 },
    { identifier: 'chatHistory', name: 'Chat History', marker: true },
    { identifier: 'late_note', name: '後段提醒', role: 'user', content: '收尾要有餘韻。', marker: false, injection_position: 0 },
    { identifier: 'deep', name: '深度注入', role: 'system', content: '記得天氣。', marker: false, injection_position: 1, injection_depth: 2 },
  ],
  prompt_order: [{ character_id: 100001, order: [
    { identifier: 'main', enabled: true }, { identifier: 'worldInfoBefore', enabled: true }, { identifier: 'front_rand', enabled: true },
    { identifier: 'menu_rain', enabled: true }, { identifier: 'radio_cold', enabled: true }, { identifier: 'radio_warm', enabled: false },
    { identifier: 'chatHistory', enabled: true }, { identifier: 'late_note', enabled: true }, { identifier: 'deep', enabled: false },
  ] }],
  extensions: {
    tavern_helper: { scripts: [{ name: SCRIPT_NAME, content: `fetch("${SCRIPT_URL}")` }, { name: 'second', content: 'x' }] },
    regex_scripts: [
      { id: 'ui1', scriptName: '介面美化', findRegex: '/<end>/g', replaceString: '<div class="ui" onclick="x()"><script>alert(2)</script></div>$1', placement: [2], disabled: false },
      { id: 'plain', scriptName: '換字', findRegex: '/foo/g', replaceString: 'bar', placement: [2], disabled: false },
    ],
  },
})
const MINI = JSON.stringify(mini())
const entryIds = (h: string): string[] => [...h.matchAll(/data-st-entry="([^"]+)"/g)].map((m) => m[1]!)

/** 引擎加上 AI 工坊的 store；跑過一次自由行動，所以預覽有最近的輸入。匯入用假的 Worker。 */
async function setup(o: { act?: boolean } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  if (o.act !== false) expect((await e.act({ kind: 'free', text: '我看看四周的霓虹招牌' })).status).toBe('applied')
  const ws = useWorkshop()
  ws.useStorage(memoryPromptsets())
  await ws.load()
  ws.useStWorker(() => inlineWorker())
  return { e, ws, pinia }
}
/** 匯入並放進草稿 */
async function importAndApply(ws: ReturnType<typeof useWorkshop>, text: string, file = 'mini.json'): Promise<void> {
  await ws.stImportFile(file, text)
  expect(ws.stRun.phase).toBe('done')
  ws.stApply()
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
})

// =====================================================================================================================
describe('Worker 與逾時（lib/stImport.ts）', () => {
  it('逾時預設 10 秒（常數；暫定，等使用者）', () => {
    expect(ST_IMPORT_TIMEOUT_MS).toBe(10_000)
  })
  it('正常：把 { file, text, at } 交給 Worker、拿回 importSt 的結果；做完把 Worker 收掉', async () => {
    const w = inlineWorker()
    const run = await runStImport({ file: 'a.json', text: MINI, at: '2026-12-04T00:00:00Z' }, { make: () => w })
    expect(run.kind).toBe('ok')
    if (run.kind !== 'ok') return
    expect(run.result).toEqual(importSt({ file: 'a.json', text: MINI, at: '2026-12-04T00:00:00Z' }))
    expect(w.terminated).toBe(true)
  })
  it('逾時：不回答就在時限到了中止（terminate）、回 timeout；晚到的回答不算', async () => {
    const w = hangingWorker()
    const t0 = Date.now()
    const run = await runStImport({ file: 'a.json', text: MINI }, { make: () => w, timeoutMs: 30 })
    expect(run).toEqual({ kind: 'timeout', ms: 30 })
    expect(Date.now() - t0).toBeLessThan(2000)
    expect(w.terminated).toBe(true)
    expect(w.sent).toHaveLength(1)
    w.onmessage?.({ data: { ok: true, result: importSt({ file: 'x', text: MINI }) } })
    // 已經結案，不會再有東西
  })
  it('Worker 出錯（onerror 或回 ok: false）：回 error 與原因，Worker 收掉', async () => {
    const a = hangingWorker()
    const p = runStImport({ file: 'a.json', text: '{}' }, { make: () => a, timeoutMs: 5000 })
    a.onerror?.({ message: 'boom' })
    const ra = await p
    expect(ra.kind).toBe('error')
    expect(a.terminated).toBe(true)
    const b = hangingWorker()
    const q = runStImport({ file: 'a.json', text: '{}' }, { make: () => b, timeoutMs: 5000 })
    b.onmessage?.({ data: { ok: false, why: 'bad' } })
    expect(await q).toEqual({ kind: 'error', why: 'bad' })
  })
  it('沒有 Worker：回 unsupported，不在主執行緒補跑', async () => {
    expect(await runStImport({ file: 'a.json', text: MINI }, { make: () => null })).toEqual({ kind: 'unsupported' })
  })
  it('預設的工廠在沒有 Worker 的環境（這裡是 node）回 unsupported', async () => {
    expect(await runStImport({ file: 'a.json', text: MINI })).toEqual({ kind: 'unsupported' })
  })
  it('Worker 檔只收文字、只回結果：沒有 eval、new Function、import()、網路', () => {
    const text = SRC['../../src/lib/stImport.worker.ts']
    expect(text, 'lib/stImport.worker.ts 不存在').toBeTruthy()
    expect(text).toMatch(/importSt/)
    for (const bad of [/\beval\s*\(/, /new\s+Function/, /\bimport\s*\(/, /\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /importScripts/]) expect(text, String(bad)).not.toMatch(bad)
    expect(SRC['../../vite.config.ts'] ?? '').toBeDefined()
  })
  it('主執行緒的檔不直接呼叫 importSt（匯入只在 Worker 裡）', () => {
    for (const [p, t] of Object.entries(SRC)) {
      if (!p.startsWith('../../src/') || p.endsWith('stImport.worker.ts')) continue
      expect(t, p).not.toMatch(/\bimportSt\s*\(/)
    }
  })
})

// =====================================================================================================================
describe('store 的流程（stores/workshop.ts）', () => {
  it('匯入先出報告、不動草稿；按「放進這一組」才進草稿（imported 開著、正則來自 SillyTavern）', async () => {
    const { ws } = await setup()
    const before = JSON.stringify(ws.draft)
    await ws.stImportFile('我的預設.json', MINI)
    expect(ws.stRun.phase).toBe('done')
    if (ws.stRun.phase !== 'done') return
    expect(ws.stRun.result.ok).toBe(true)
    expect(JSON.stringify(ws.draft)).toBe(before)
    expect(ws.dirty).toBe(false)
    const r = ws.stApply()
    expect(r.ok).toBe(true)
    expect(ws.dirty).toBe(true)
    const imp = readImported(ws.draft.imported)
    expect(imp?.on).toBe(true)
    expect(imp?.name).toBe('我的預設')
    expect(ws.draft.regex.some((x) => x.from === 'SillyTavern')).toBe(true)
  })
  it('放進之後換成引擎的結果一模一樣（介面不改內容）', async () => {
    const { ws } = await setup()
    await ws.stImportFile('mini.json', MINI)
    if (ws.stRun.phase !== 'done') throw new Error('phase')
    const res = ws.stRun.result
    expect(res.block?.entries.length).toBeGreaterThan(5)
    ws.stApply()
    const imported = ws.draft.imported as { entries: unknown[] }
    expect(imported.entries).toEqual(res.block!.entries)
  })
  it('這一組已經有匯入：放進去換掉它，回傳被換掉的名字（提醒，不擋）', async () => {
    const { ws } = await setup()
    await importAndApply(ws, MINI, 'first.json')
    await ws.stImportFile('second.json', MINI)
    const r = ws.stApply()
    expect(r.ok).toBe(true)
    expect(r.replaced).toBe('first')
    expect(readImported(ws.draft.imported)?.name).toBe('second')
  })
  it('radio：打開一條，同組其他條由引擎關掉（介面只呼叫 stEntry）；menu 可複選', async () => {
    const { ws } = await setup()
    await importAndApply(ws, MINI)
    const on = (id: string) => readImported(ws.draft.imported)!.entries.find((e) => e.id === id)!.on
    expect(on('radio_cold')).toBe(true)
    expect(on('radio_warm')).toBe(false)
    ws.stEntry('radio_warm', true)
    expect(on('radio_warm')).toBe(true)
    expect(on('radio_cold')).toBe(false)
    ws.stEntry('menu_rain', false)
    ws.stEntry('menu_rain', true)
    expect(on('menu_rain')).toBe(true)
    expect(on('radio_warm')).toBe(true)
  })
  it('整份開關：關掉之後 narrate 的預覽沒有 st.* 的塊、和沒有匯入一樣；開回來又有', async () => {
    const { ws } = await setup()
    const names = (): string[] => (ws.preview.ok ? ws.preview.view.rows.map((r) => r.id) : [])
    const plain = names()
    expect(ws.preview.ok).toBe(true)
    expect(plain.some((id) => id.startsWith('st.'))).toBe(false)
    await importAndApply(ws, MINI)
    expect(names().some((id) => id.startsWith('st.entry:'))).toBe(true)
    expect(names()).toContain('st.bridge')
    ws.stOn(false)
    expect(names()).toEqual(plain)
    ws.stOn(true)
    expect(names().some((id) => id.startsWith('st.entry:'))).toBe(true)
  })
  it('逾時：狀態是 failed（timeout），草稿原封不動', async () => {
    const { ws } = await setup()
    ws.useStWorker(() => hangingWorker(), 25)
    const before = JSON.stringify(ws.draft)
    await ws.stImportFile('big.json', MINI)
    expect(ws.stRun.phase).toBe('failed')
    if (ws.stRun.phase !== 'failed') return
    expect(ws.stRun.kind).toBe('timeout')
    expect(JSON.stringify(ws.draft)).toBe(before)
    expect(ws.stApply().ok).toBe(false)
  })
  it('不是能認得的檔：phase 是 done、result.ok 是 false，放不進去', async () => {
    const { ws } = await setup()
    await ws.stImportFile('x.json', '{"hello":1}')
    expect(ws.stRun.phase).toBe('done')
    if (ws.stRun.phase !== 'done') return
    expect(ws.stRun.result.ok).toBe(false)
    expect(ws.stApply().ok).toBe(false)
    expect(ws.dirty).toBe(false)
  })
  it('世界書檔：放進 Promptset.lore.added，不動 imported', async () => {
    const { ws } = await setup()
    const book = JSON.stringify({ entries: { 0: { uid: 0, key: ['霓虹'], content: '街上的霓虹到處都是。', comment: '霓虹', constant: false, order: 100 } } })
    await ws.stImportFile('book.json', book)
    if (ws.stRun.phase !== 'done') throw new Error('phase')
    expect(ws.stRun.result.kind).toBe('worldbook')
    ws.stApply()
    expect((ws.draft.lore as { added: unknown[] }).added.length).toBeGreaterThan(0)
    expect(ws.draft.imported).toBeUndefined()
  })
  it('取消：執行中取消，Worker 收掉、狀態回 idle', async () => {
    const { ws } = await setup()
    const w = hangingWorker()
    ws.useStWorker(() => w, 5000)
    const p = ws.stImportFile('x.json', MINI)
    expect(ws.stRun.phase).toBe('running')
    ws.stCancel()
    await p
    expect(w.terminated).toBe(true)
    expect(ws.stRun.phase).toBe('idle')
  })
  it('檔案太大：不讀進記憶體，直接說明（用引擎的上限）', async () => {
    const { ws } = await setup()
    const why = ws.stTooBig(ST_LIMITS.fileBytes + 1)
    expect(why).toMatch(/8/)
    expect(ws.stTooBig(1024)).toBeNull()
  })
})

// =====================================================================================================================
describe('畫面：匯入視窗與報告（StPanel.vue）', () => {
  it('頂端固定那段話；按「我知道了」之前沒有選檔與貼上', async () => {
    const { pinia } = await setup()
    const h = await render(pinia, StPanel)
    expect(h).toContain('data-st-ack')
    expect(h).toContain('這個功能匯入 SillyTavern 預設裡的提示詞條目')
    expect(h).toContain('不保證效果和在 SillyTavern 裡完全相同')
    expect(h).toContain('我知道了')
    expect(h).not.toContain('data-st-pick')
    expect(h).not.toContain('data-st-paste')
  })
  it('按了「我知道了」之後才有選檔與貼上', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    const h = await render(pinia, StPanel)
    expect(h).toContain('data-st-pick')
    expect(h).toContain('data-st-paste')
  })
  it('報告：四段都在、每一項是引擎給的（數量一模一樣）；腳本只有「有 N 個腳本，未執行。」，沒有名字、網址', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    await ws.stImportFile('mini.json', MINI)
    if (ws.stRun.phase !== 'done') throw new Error('phase')
    const rep = ws.stRun.result.report
    const h = await render(pinia, StPanel)
    expect(h).toContain('data-st-report')
    const total = rep.kept.length + rep.adapted.length + rep.skipped.length + rep.warnings.length
    expect(count(h, /data-st-item/g)).toBe(total)
    expect(h).toContain('有 2 個腳本，未執行。')
    expect(h).not.toContain(SCRIPT_NAME)
    expect(h).not.toContain(SCRIPT_URL)
    expect(h).not.toContain('evil.example')
    expect(h).not.toContain('fetch(')
  })
  it('快取的提醒（前段有每次都不同的巨集）照引擎的報告顯示、不擋', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    await ws.stImportFile('mini.json', MINI)
    if (ws.stRun.phase !== 'done') throw new Error('phase')
    const w = ws.stRun.result.report.warnings.find((x) => x.what === 'macro' && /快取/.test(x.why))
    expect(w, '引擎的報告沒有快取提醒').toBeTruthy()
    const h = await render(pinia, StPanel)
    expect(h).toContain('會讓快取失效')
    // 沒有擋：放進去的按鈕可以按
    expect(h).toContain('data-st-apply')
    expect(h).not.toMatch(/data-st-apply[^>]*aria-disabled/)
  })
  it('HTML 與 <script> 一律當文字：正則的替換字串、條目文字、報告都被跳脫，頁面上沒有真的 script 或事件屬性', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    await importAndApply(ws, MINI)
    const h = await render(pinia, StPanel)
    expect(h).toContain('&lt;script&gt;alert(2)&lt;/script&gt;')
    expect(h).not.toMatch(/<script/i)
    expect(h).not.toMatch(/<div class="ui"/)
    expect(h).not.toMatch(/<[^>]*\sonclick=/i)
    // 條目文字（展開看）也是文字
    ws.stOpen = 'main'
    const h2 = await render(pinia, StPanel)
    expect(h2).toContain('&lt;b&gt;粗&lt;/b&gt;&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(h2).not.toMatch(/<script/i)
    expect(h2).not.toMatch(/<b>粗/)
  })
  it('很長的替換字串預設折起來', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    const big = mini()
    ;(big.extensions as Rec).regex_scripts = [{ id: 'big', scriptName: '很長', findRegex: '/zz/g', replaceString: `<div>${'長'.repeat(5000)}</div>`, placement: [2], disabled: false }]
    await importAndApply(ws, JSON.stringify(big))
    const h = await render(pinia, StPanel)
    expect(h).toContain('data-st-regex')
    expect(h).toContain('展開')
    expect(h.length).toBeLessThan(60_000)
    expect(count(h, /長/g)).toBeLessThan(1000)
  })
  it('逾時的畫面：說超過幾秒、沒有東西放進提示詞組', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    ws.useStWorker(() => hangingWorker(), 20)
    await ws.stImportFile('big.json', MINI)
    const h = await render(pinia, StPanel)
    expect(h).toContain('data-st-failed')
    expect(h).toContain('沒有任何東西放進提示詞組')
    expect(h).not.toContain('data-st-apply')
  })
  it('沒有 Worker 的畫面：說這個瀏覽器不能匯入', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    ws.useStWorker(() => null)
    await ws.stImportFile('a.json', MINI)
    const h = await render(pinia, StPanel)
    expect(h).toContain('data-st-failed')
    expect(h).toMatch(/Worker/)
  })
})

// =====================================================================================================================
describe('畫面：條目清單與開關', () => {
  it('每一條一列、順序照匯入；槽位顯示「由遊戲提供」（開關照樣有：聊天紀錄槽位開著才帶對話紀錄）；位置與角色標出來', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    await importAndApply(ws, MINI)
    const h = await render(pinia, StPanel)
    const imp = readImported(ws.draft.imported)!
    expect(entryIds(h)).toEqual(imp.entries.map((e) => e.id))
    expect(h).toMatch(/data-st-entry="worldInfoBefore"[\s\S]*?由遊戲提供/)
    expect(count(h, /data-st-marker/g)).toBe(imp.entries.filter((e) => e.marker).length)
    expect(h).toContain('聊天紀錄之後')
    expect(h).toContain('深度 2')
    expect(h).toMatch(/data-st-toggle="main"/)
    expect(h).toMatch(/data-st-toggle="chatHistory"/)
  })
  it('單選的分組：一個框、標「單選」、每一列 role="radio"、開著的 aria-checked；複選標「可複選」', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    await importAndApply(ws, MINI)
    const h = await render(pinia, StPanel)
    expect(h).toMatch(/data-st-group="主文風"[^>]*>[\s\S]*?單選/)
    expect(h).toMatch(/data-st-group="天氣"[^>]*>[\s\S]*?可複選/)
    expect(h).toMatch(/role="radio"[^>]*data-st-toggle="radio_cold"|data-st-toggle="radio_cold"[^>]*role="radio"/)
    expect(h).toMatch(/data-st-toggle="radio_cold"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-st-toggle="radio_cold"/)
    expect(h).toMatch(/data-st-toggle="radio_warm"[^>]*aria-checked="false"|aria-checked="false"[^>]*data-st-toggle="radio_warm"/)
    ws.stEntry('radio_warm', true)
    const h2 = await render(pinia, StPanel)
    expect(h2).toMatch(/data-st-toggle="radio_cold"[^>]*aria-checked="false"|aria-checked="false"[^>]*data-st-toggle="radio_cold"/)
  })
  it('前段每次都不同的巨集：那一列標「會讓快取失效」，只提醒、開關照樣可以按；從存下來的條目重算（不靠報告）', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    await importAndApply(ws, MINI)
    ws.stDismiss()
    const h = await render(pinia, StPanel)
    expect(h).not.toContain('data-st-report')
    expect(h).toMatch(/data-st-entry="front_rand"[\s\S]*?會讓快取失效/)
    expect(h).not.toMatch(/data-st-entry="main"[^>]*>[^]*?會讓快取失效[^]*?data-st-entry="worldInfoBefore"/)
  })
  it('整份開關：頂端顯示名字、開著幾條、取樣、說明；關著時說明和沒有匯入一樣', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    await importAndApply(ws, MINI)
    let h = await render(pinia, StPanel)
    expect(h).toContain('data-st-imported')
    expect(h).toContain('mini')
    expect(h).toMatch(/data-st-on[^>]*aria-checked="true"|aria-checked="true"[^>]*data-st-on/)
    ws.stOn(false)
    h = await render(pinia, StPanel)
    expect(h).toMatch(/data-st-on[^>]*aria-checked="false"|aria-checked="false"[^>]*data-st-on/)
    expect(h).toContain('和沒有匯入一樣')
  })
  it('沒有匯入時：不顯示條目清單，只有匯入的入口', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    const h = await render(pinia, StPanel)
    expect(h).not.toContain('data-st-imported')
    expect(h).not.toContain('data-st-entry')
  })
})

// =====================================================================================================================
describe('預覽的標示（PreviewPane.vue）', () => {
  it('有匯入時標明照「不收預填」排、列出這一次送了哪些條目（用條目的名字）、每一塊標角色', async () => {
    const { pinia, ws } = await setup()
    await importAndApply(ws, MINI)
    ws.cat = 'shared'
    ws.sub = 'st'
    const h = await render(pinia, PreviewPane)
    expect(h).toContain('data-st-preview-note')
    expect(h).toContain('不收預填')
    expect(h).toContain('data-st-sent')
    expect(h).toContain('主要')
    expect(h).toContain('前段亂數')
    expect(h).not.toMatch(/data-st-sent-item="deep"/)
    expect(h).toMatch(/data-block="st\.bridge"/)
    expect(h).toMatch(/data-block="st\.entry:main"[\s\S]*?(system|user|assistant)/)
    expect(h).toContain('匯入的酒館預設')
  })
  it('沒有匯入時沒有這一段', async () => {
    const { pinia } = await setup()
    const h = await render(pinia, PreviewPane)
    expect(h).not.toContain('data-st-preview-note')
    expect(h).not.toContain('data-st-sent')
  })
  it('整份關掉時預覽沒有這一段（寫正文和沒有匯入一樣）', async () => {
    const { pinia, ws } = await setup()
    await importAndApply(ws, MINI)
    ws.stOn(false)
    const h = await render(pinia, PreviewPane)
    expect(h).not.toContain('data-st-preview-note')
  })
  it('預設有預填時預覽說有預填、照指示排在本次要求最後', async () => {
    const { pinia, ws } = await setup()
    const p = mini()
    ;(p.prompts as Rec[]).push({ identifier: 'pf', name: '預填', role: 'assistant', content: '（雨聲）', marker: false, injection_position: 0 })
    ;((p.prompt_order as Rec[])[0]!.order as Rec[]).push({ identifier: 'pf', enabled: true })
    await importAndApply(ws, JSON.stringify(p))
    const h = await render(pinia, PreviewPane)
    expect(h).toContain('data-st-preview-note')
    expect(h).toContain('預填')
  })
})

// =====================================================================================================================
describe('入口與接線', () => {
  it('共用的提示詞頁有「酒館預設」分頁，選了就畫 StPanel', async () => {
    const { pinia, ws } = await setup()
    ws.cat = 'shared'
    ws.sub = 'st'
    const h = await render(pinia, SharedPage)
    expect(h).toContain('酒館預設')
    expect(h).toContain('data-st-page')
  })
  it('提示詞組頁不再說「第 28 張補」，改指到這裡', async () => {
    const { pinia } = await setup()
    const h = await render(pinia, SetsPage)
    expect(h).not.toContain('第 28 張')
    // 0lk-E：長說明收進「匯入」旁的「?」（按開才畫出來），指路的字在元件裡
    expect(h).toContain('aria-label="說明"')
    expect(setsSource).not.toContain('第 28 張')
    expect(setsSource).toMatch(/<Hint title="匯入">[^<]*「酒館預設」匯入。<\/Hint>/)
  })
  it('檢查指到 imported 開頭的路徑時，跳到「酒館預設」', async () => {
    const { ws } = await setup()
    ws.jumpTo({ task: undefined, section: undefined, path: 'imported.entries[0]' } as never)
    expect(ws.cat).toBe('shared')
    expect(ws.sub).toBe('st')
  })
})

// =====================================================================================================================
describe('原始碼掃描（最高準則、設計代幣）', () => {
  const MINE = Object.entries(SRC).filter(([p]) => /stImport|stView|StPanel|stImport\.worker/.test(p))
  it('新檔都存在', () => {
    for (const f of ['lib/stImport.ts', 'lib/stImport.worker.ts', 'lib/stView.ts', 'components/workshop/StPanel.vue']) expect(SRC[`../../src/${f}`], f).toBeTruthy()
  })
  it('整個 ui/src 沒有 v-html、innerHTML、insertAdjacentHTML、document.write', () => {
    for (const [p, t] of Object.entries(SRC)) {
      if (p.endsWith('.css')) continue
      expect(t, p).not.toMatch(/v-html|\binnerHTML\b|insertAdjacentHTML|document\.write/)
    }
  })
  it('新檔不內建詞表、不檢查匯入的內容（沒有任何字串比對條目文字的規則）', () => {
    for (const [p, t] of MINE) {
      expect(t, p).not.toMatch(/blacklist|blocklist|banned|forbidden|敏感詞|禁詞|詞表|審核|過濾/i)
    }
  })
  it('新檔不自己判 radio（只呼叫引擎）：沒有對條目的 .on 賦值', () => {
    for (const [p, t] of MINE) expect(t, p).not.toMatch(/\.on\s*=[^=]/)
    expect(SRC['../../src/stores/workshop.ts']).toMatch(/setStEntry/)
    expect(SRC['../../src/stores/workshop.ts']).toMatch(/setStImported/)
    expect(SRC['../../src/stores/workshop.ts']).toMatch(/applyStImport/)
  })
  it('樣式用設計代幣：新檔與它們的樣式沒有寫死的色碼', () => {
    for (const [p, t] of MINE) expect(t.replace(/&#\d+;|&#x[0-9a-f]+;/gi, ''), p).not.toMatch(/(^|[^&\w-])#[0-9a-fA-F]{3,8}\b(?![\w-])/)
    const vue = SRC['../../src/components/workshop/StPanel.vue'] ?? ''
    const style = /<style[^>]*>([\s\S]*?)<\/style>/.exec(vue)?.[1] ?? ''
    expect(style).toMatch(/var\(--/)
    expect(style).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })
  it('工坊的檔沒有檢查匯入文字的規則：StPanel 與 stView 不 import 任何 studio 的檢查', () => {
    for (const [p, t] of MINE) expect(t, p).not.toMatch(/checkPrompts|sanitize/)
  })
})

// =====================================================================================================================
describe('兩份樣本（檔案不在就跳過）', () => {
  it.skipIf(!IZUMI)('Izumi：匯入、放進、預覽排得出來；頁面上沒有真的 script；報告的腳本只有一條個數', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    await ws.stImportFile('Izumi_1029.json', IZUMI!)
    if (ws.stRun.phase !== 'done') throw new Error(`phase ${ws.stRun.phase}`)
    expect(ws.stRun.result.ok).toBe(true)
    const scripts = ws.stRun.result.report.skipped.filter((x) => x.what === 'script')
    expect(scripts).toHaveLength(1)
    ws.stApply()
    let h = await render(pinia, StPanel)
    expect(h).not.toMatch(/<script/i)
    expect(h).toContain('data-st-imported')
    expect(count(h, /data-st-entry=/g)).toBe(readImported(ws.draft.imported)!.entries.length)
    expect(count(h, /data-st-item/g)).toBe(ws.stRun.result.report.kept.length + ws.stRun.result.report.adapted.length + ws.stRun.result.report.skipped.length + ws.stRun.result.report.warnings.length)
    expect(ws.preview.ok).toBe(true)
    h = await render(pinia, PreviewPane)
    expect(h).toContain('data-st-preview-note')
  })
  it.skipIf(!MEOW)('Meowssiah：四組單選都分好組；開一條，同組其他條關掉（引擎判）；報告沒有網址', async () => {
    const { pinia, ws } = await setup()
    ws.stAck = true
    await ws.stImportFile('Meowssiah-2.1.7.json', MEOW!)
    if (ws.stRun.phase !== 'done') throw new Error(`phase ${ws.stRun.phase}`)
    expect(ws.stRun.result.ok).toBe(true)
    ws.stApply()
    const h = await render(pinia, StPanel)
    expect(count(h, /data-st-group="[^"]+"[^>]*data-st-kind="radio"|data-st-kind="radio"[^>]*data-st-group="[^"]+"/g)).toBe(4)
    expect(h).not.toMatch(/<script/i)
    // 正則的替換字串裡的網址是玩家自己的內容，當文字顯示；頁面上不會有真的會載入東西的元素
    expect(h).not.toMatch(/<(link|img|iframe|style|object|embed)\b/i)
    const radios = readImported(ws.draft.imported)!.entries.filter((e) => e.group?.exclusive)
    const g0 = radios[0]!.group!.name
    const same = radios.filter((e) => e.group!.name === g0)
    expect(same.length).toBeGreaterThan(1)
    const off = same.find((e) => !e.on)!
    ws.stEntry(off.id, true)
    const after = readImported(ws.draft.imported)!.entries.filter((e) => e.group?.name === g0 && e.on)
    expect(after.map((e) => e.id)).toEqual([off.id])
  })
})
