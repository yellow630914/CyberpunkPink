// 驗收測試：dev/work/M7-context-ui.md（cpp-ui）。服務商把 user 分段送、標場景斷點；世界編輯器的描述一組與字數提示；預覽分三層與斷點；
// 配方與世界書的開關；用量多三欄。不變式 2235～2239。規則（上限、建議字數、命中率）都是引擎的，這裡只確認介面照引擎給的畫。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, h as vh } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { AiRequest, FormField, PreviewRow, ProviderSource, UsageRecord } from '@engine/src'
import { DESC_GROUP_LABEL, FakeProvider, MAX_CACHE_BREAKPOINTS, SCENE_KIND_NAMES, formModel, taskLoreOf } from '@engine/src'
import { FIELD_TABLES } from '@engine/data/schemas'
import { buildAnthropicBody } from '../../src/ai/providers/anthropic'
import { buildOpenAiBody } from '../../src/ai/providers/openai'
import { buildGeminiBody } from '../../src/ai/providers/gemini'
import { withRecipe, withTaskLore } from '../../src/lib/promptEdit'
import { layerSections, breakMark, sceneMark, REBUILT_NOTE } from '../../src/lib/previewLayers'
import { recipeRows, toggledFields, tunesOf } from '../../src/lib/recipeView'
import { DESC_GROUP_NOTE, descCountOf } from '../../src/lib/descView'
import { useEngine } from '../../src/stores/engine'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { memoryUsage } from '../../src/lib/usageStore'
import { blankPromptset } from '@engine/src'
import { DRAFT, PACK } from '../commission/fixtures'
import RecipePanel from '../../src/components/workshop/RecipePanel.vue'
import TaskPage from '../../src/components/workshop/TaskPage.vue'
import UsagePane from '../../src/components/workshop/UsagePane.vue'
import PreviewPane from '../../src/components/workshop/PreviewPane.vue'
import FieldRow from '../../src/components/editor/FieldRow.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>

const src = (o: Partial<ProviderSource> = {}): ProviderSource => ({ name: 's', provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k', ...o })
const parts = [{ text: '場景甲' }, { text: '場景乙' }, { text: '場景丙', cache: true }, { text: '本次要求' }]
const req = (o: Partial<AiRequest> = {}): AiRequest => ({
  system: 'S1\n\nS2', systemParts: [{ text: 'S1', cache: true }, { text: 'S2', cache: true }],
  messages: [{ role: 'user', content: parts.map((p) => p.text).join('\n\n'), parts }], ...o,
}) as AiRequest
const cacheCount = (v: unknown): number => JSON.stringify(v).split('cache_control').length - 1

beforeEach(() => { setActivePinia(createPinia()); vi.stubGlobal('document', { documentElement: { dataset: {} } }) })

// =============================================================================================
describe('2235 Anthropic：user 分段', () => {
  it('有 parts 時送成四個 text 區塊、只有第三個帶 cache_control（不帶 ttl）', () => {
    const { body } = buildAnthropicBody(src(), req(), { structured: true })
    const c = (body.messages as Rec[])[0]!.content as Rec[]
    expect(c.map((b) => b.text)).toEqual(['場景甲', '場景乙', '場景丙', '本次要求'])
    expect(c.map((b) => b.type)).toEqual(['text', 'text', 'text', 'text'])
    expect(c.map((b) => 'cache_control' in b)).toEqual([false, false, true, false])
    expect(c[2]!.cache_control).toEqual({ type: 'ephemeral' })
  })
  it('沒有 parts 時照舊是字串；system 照舊', () => {
    const { body } = buildAnthropicBody(src(), req({ messages: [{ role: 'user', content: '一段話' }] }), { structured: true })
    expect((body.messages as Rec[])[0]!.content).toBe('一段話')
    expect((body.system as Rec[]).length).toBe(2)
  })
  it('整份最多 MAX_CACHE_BREAKPOINTS 個 cache_control；多的從後面拿掉並警告一次', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const many = req({ systemParts: [{ text: 'a', cache: true }, { text: 'b', cache: true }, { text: 'c', cache: true }], messages: [{ role: 'user', content: 'xy', parts: [{ text: 'x', cache: true }, { text: 'y', cache: true }] }] })
    const { body } = buildAnthropicBody(src(), many, { structured: true })
    expect(cacheCount(body)).toBe(MAX_CACHE_BREAKPOINTS)
    const m = ((body.messages as Rec[])[0]!.content as Rec[])
    expect(m.map((b) => 'cache_control' in b)).toEqual([true, false]) // 第 5 個（user 的最後一塊）被拿掉
    expect(warn.mock.calls.length).toBeLessThanOrEqual(1)
    warn.mockRestore()
  })
})

describe('2236 相容 OpenAI 的服務：user 分段', () => {
  const compat = (o: Partial<ProviderSource> = {}): ProviderSource => src({ provider: 'openai_compatible', baseUrl: 'https://x.example/v1', ...o })
  const userOf = (b: Rec): Rec => (b.messages as Rec[]).find((m) => m.role === 'user')!
  it('cacheMark on_1h、claude：system 的區塊帶 ttl 1h，場景那一塊沒有 ttl', () => {
    const b = buildOpenAiBody(compat({ options: { cacheMark: 'on_1h' } }), req(), { structured: true })
    const sys = (b.messages as Rec[])[0]!.content as Rec[]
    expect(sys.every((x) => x.cache_control?.ttl === '1h')).toBe(true)
    const u = userOf(b).content as Rec[]
    expect(u.map((x) => 'cache_control' in x)).toEqual([false, false, true, false])
    expect(u[2]!.cache_control).toEqual({ type: 'ephemeral' })
    expect(cacheCount(b)).toBeLessThanOrEqual(MAX_CACHE_BREAKPOINTS)
  })
  it('模型名稱含 gemini：user 是字串，只有 system 有標', () => {
    const b = buildOpenAiBody(compat({ model: 'google/gemini-3-pro', options: { cacheMark: 'on' } }), req(), { structured: true })
    expect(typeof userOf(b).content).toBe('string')
    expect(cacheCount((b.messages as Rec[])[0])).toBe(2)
    expect(cacheCount(userOf(b))).toBe(0)
  })
  it('cacheMark off、DeepSeek 的網址、OpenAI 官方：user 是字串而且等於 content', () => {
    const content = req().messages[0]!.content
    for (const s of [compat({ options: { cacheMark: 'off' } }), compat({ model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com/v1' }), src({ provider: 'openai', model: 'gpt-x' })]) {
      const b = buildOpenAiBody(s, req(), { structured: true })
      expect(userOf(b).content, s.model).toBe(content)
    }
  })
  it('Gemini 與 Vertex 讀 content，parts 接起來就是 content', () => {
    const r = req()
    expect(r.messages[0]!.parts!.map((p) => p.text).join('\n\n')).toBe(r.messages[0]!.content)
    const g = buildGeminiBody(src({ provider: 'gemini', model: 'gemini-3' }), r, { structured: true })
    expect(JSON.stringify(g.contents)).toContain('場景甲\\n\\n場景乙')
  })
})

// =============================================================================================
const fields = (name: string): FormField[] => formModel(FIELD_TABLES[name]!)!.fields

describe('2237 世界編輯器：描述一組', () => {
  it('描述欄位照 descGroup 放在一組，其餘在一般的；不是描述的種類沒有這一組', () => {
    const m = formModel(FIELD_TABLES.npc!)!
    const g = m.layout.more.find((x) => x.label === DESC_GROUP_LABEL)!
    const desc = m.fields.filter((f) => f.desc).map((f) => f.key)
    expect(desc).toEqual(m.descGroup!.keys)
    expect(desc.length).toBeGreaterThanOrEqual(10)
    expect(desc.filter((k) => !g.keys.includes(k) && !m.layout.common.includes(k))).toEqual([])
    expect(DESC_GROUP_NOTE).toContain('短、清楚、乾淨的事實')
    expect(formModel(FIELD_TABLES.item!)!.layout.more.some((x) => x.label === DESC_GROUP_LABEL)).toBe(false)
  })
  it('字數超過建議時提醒、不擋；list 每一句各自計數；下限內不提醒', () => {
    const f = fields('npc').find((x) => x.key === 'appearance')!
    expect(f.desc).toBe(true)
    const df = { id: 'appearance', name: '外觀', suggest: f.suggest!, max: 400 }
    expect(descCountOf(f, '短', df)).toMatchObject({ over: false, text: `1／建議 ${f.suggest}` })
    const long = descCountOf(f, 'x'.repeat(f.suggest! + 1), df)!
    expect(long.over).toBe(true)
    expect(long.text).toBe(`${f.suggest! + 1}／建議 ${f.suggest}`)
    const lines = fields('npc').find((x) => x.key === 'lines')!
    const ldf = { id: 'lines', name: '台詞', suggest: 40, max: 80, list: { suggest: 4, max: 6 } }
    const v = descCountOf(lines, ['一', 'x'.repeat(41), '三', '四', '五'], ldf)!
    expect(v.text).toBe('5／建議 4 句')
    expect(v.items.map((i) => i.over)).toEqual([false, true, false, false, false])
    expect(v.over).toBe(true)
    expect(descCountOf(fields('npc').find((x) => x.key === 'id')!, 'x', undefined)).toBeNull()
  })
  it('畫面：描述欄位有字數、超過有提醒；note 旁有「不會送給 AI」', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine(); e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
    const { useEditor } = await import('../../src/stores/editor')
    const ed = useEditor(); setActivePinia(pinia)
    ed.setKind('npc')
    const app = (field: FormField, value: unknown): Promise<string> => {
      const a = createSSRApp({ render: () => (vh(FieldRow, { field, at: [field.key], value, parent: {} })) })
      a.use(pinia)
      return renderToString(a)
    }
    const f = fields('npc').find((x) => x.key === 'appearance')!
    const h = await app(f, 'x'.repeat(f.suggest! + 5))
    expect(h).toContain('data-desc-count')
    expect(h).toContain('比建議的長，AI 可能只拿到前面幾欄')
    expect(await app(f, '短')).not.toContain('data-desc-over')
    expect(await app(fields('npc').find((x) => x.key === 'note')!, '')).toContain('不會送給 AI')
  })
})

// =============================================================================================
const row = (o: Partial<PreviewRow> & { index: number; layer: PreviewRow['layer'] }): PreviewRow => ({ id: `b${o.index}`, where: 'system', source: 'defaults', sourceLabel: '預設資料', group: 'rules', chars: 10, cache: false, adult: false, text: 't', ...o }) as PreviewRow

describe('2238 預覽：三段與斷點', () => {
  const rows = [
    row({ index: 0, layer: 'system' }), row({ index: 1, layer: 'system', cache: true, cacheNo: 1, cacheLabel: '①' }),
    row({ index: 2, layer: 'adult', cache: true, cacheNo: 2, cacheLabel: '②' }), row({ index: 3, layer: 'tail' }),
    row({ index: 4, where: 'messages', layer: 'scene', scene: 'kept' }), row({ index: 5, where: 'messages', layer: 'scene', scene: 'new', cache: true, cacheNo: 3, cacheLabel: '場景' }),
    row({ index: 6, where: 'messages', layer: 'request' }),
  ]
  it('成人的 system 與尾巴歸在每局；段標題照順序', () => {
    const s = layerSections(rows)
    expect(s.map((x) => x.title)).toEqual(['每局（system）', '場景', '每次'])
    expect(s[0]!.rows.map((r) => r.index)).toEqual([0, 1, 2, 3])
  })
  it('斷點的線與場景的標記', () => {
    expect(rows.map(breakMark)).toEqual([null, '① 斷點', '② 斷點', null, null, '場景斷點', null])
    expect(rows.map(sceneMark)).toEqual([null, null, null, null, '留著的', '這一次新加的', null])
    expect(REBUILT_NOTE).toBe('這一次會重排（換了場景、或超過上限）')
  })
  it('畫面：預覽有三段標題與斷點的線（真的引擎）', async () => {
    const { pinia } = await setup()
    const h = await render(pinia, PreviewPane)
    expect(h).toContain('每局（system）')
    expect(h).toContain('data-cache-mark')
    expect(h).toContain('每次')
  })
})

// =============================================================================================
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp, props); app.use(pinia); app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
async function setup(o: { act?: boolean } = {}) {
  const pinia = createPinia(); setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  if (o.act !== false) expect((await e.act({ kind: 'free', text: '我看看四周的霓虹招牌' })).status).toBe('applied')
  await e.textIdle()
  const ws = useWorkshop(); ws.useStorage(memoryPromptsets()); ws.useUsageStorage(memoryUsage()); await ws.load()
  return { e, ws, pinia }
}

describe('2239 配方、世界書的開關、用量', () => {
  it('withRecipe 只寫和預設不同的欄位；null 恢復預設；整類空了拿掉', async () => {
    const { ws } = await setup({ act: false })
    const rows = recipeRows(ws.ctx.defaults, ws.draft, 'narrate', useEngine().prompts.describers())
    const place = rows.find((r) => r.kind === 'place_desc')!
    expect(place.name).toBe(SCENE_KIND_NAMES.place_desc)
    expect(place.scene).toBe(true)
    const base = blankPromptset('t')
    const a = withRecipe(base, 'narrate', 'place_desc', { count: place.item.count[0], chars: place.item.chars + 100, each: place.each!.def }, place.item)
    expect(a.tasks.narrate!.recipe).toEqual({ place_desc: { chars: place.item.chars + 100 } })
    const b = withRecipe(a, 'narrate', 'place_desc', null, place.item)
    expect(b.tasks.narrate).toBeUndefined()
    const c = withRecipe(base, 'narrate', 'place_desc', { count: place.item.count[0] }, place.item)
    expect(c.tasks.narrate).toBeUndefined()
    expect(base.tasks.narrate).toBeUndefined() // 原物件不動
  })
  it('欄位的勾選照 describers()：取消一個欄位只寫那一類那一個 kind；勾回去就恢復預設', async () => {
    const { ws, e } = await setup({ act: false })
    const ds = e.prompts.describers()
    const row = recipeRows(ws.ctx.defaults, ws.draft, 'narrate', ds).find((r) => r.kind === 'place_desc')!
    const d = row.descs.find((x) => x.fields.every((f) => !f.adult) && x.fields.some((f) => f.on))!
    const id = d.fields.find((f) => f.on)!.id
    const off = toggledFields(row.item, undefined, ds, d.kind, id, false)!
    expect(off[d.kind]).not.toContain(id)
    const set = withRecipe(blankPromptset('t'), 'narrate', 'place_desc', { fields: off }, row.item)
    const t = tunesOf(set, 'narrate').place_desc!
    expect(Object.keys(t.fields!)).toEqual([d.kind])
    const again = recipeRows(ws.ctx.defaults, set, 'narrate', ds).find((r) => r.kind === 'place_desc')!
    expect(again.descs.find((x) => x.kind === d.kind)!.fields.find((f) => f.id === id)!.on).toBe(false)
    const back = toggledFields(row.item, t, ds, d.kind, id, true)
    expect(withRecipe(set, 'narrate', 'place_desc', back ? { ...t, fields: back } : { ...t, fields: undefined }, row.item).tasks.narrate).toBeUndefined()
  })
  it('成人的欄位標「只在成人路由」', async () => {
    const { ws, e } = await setup({ act: false })
    const ds = e.prompts.describers()
    const adult = ds.flatMap((d) => d.fields).some((f) => f.adult)
    expect(adult).toBe(true)
    const h = await render(createPinia(), RecipePanel, { tkey: 'narrate' }).catch(() => '')
    expect(h).toContain('data-field-adult')
    expect(h).toContain('只在成人路由')
    void ws
  })
  it('世界書開關寫進 tasks[key].lore.on；form；恢復預設拿掉；不動 modes 與 match', () => {
    const base = blankPromptset('t')
    const on = withTaskLore(base, 'judge', { on: true })
    expect(on.tasks.judge!.lore).toEqual({ on: true })
    const both = withTaskLore(on, 'judge', { form: 'brief' })
    expect(both.tasks.judge!.lore).toEqual({ on: true, form: 'brief' })
    const modes = withTaskLore(both, 'judge', { modes: ['constant'] })
    expect(modes.tasks.judge!.lore).toEqual({ on: true, form: 'brief', modes: ['constant'] })
    const off = withTaskLore(modes, 'judge', { modes: ['constant'], on: null, form: null })
    expect(off.tasks.judge!.lore).toEqual({ modes: ['constant'] })
    expect(withTaskLore(on, 'judge', { on: null }).tasks.judge).toBeUndefined()
    expect(taskLoreOf(on, 'judge').on).toBe(true)
    expect(taskLoreOf(on, 'judge').onFrom).toBe('promptset')
  })
  it('任務頁有配方表與世界書開關；打開預設關著的任務時提示多送的字', async () => {
    const { ws, pinia } = await setup({ act: false })
    const h0 = await render(pinia, TaskPage, { tkey: 'judge' })
    expect(h0).toContain('data-recipe-panel')
    expect(h0).toContain('data-lore-on')
    expect(h0).not.toContain('data-lore-extra')
    ws.edit((s) => withTaskLore(s, 'judge', { on: true }))
    const h1 = await render(pinia, TaskPage, { tkey: 'judge' })
    expect(h1).toContain('data-lore-extra')
    const h2 = await render(pinia, RecipePanel, { tkey: 'narrate' })
    expect(h2).toContain('data-recipe="place_desc"')
    expect(h2).toContain('場景層')
    expect(h2).toContain('data-recipe-each')
  })
  it('用量多三欄；沒有分層資料的列顯示「—」；有分層資料顯示百分比', async () => {
    const { ws, pinia } = await setup({ act: false })
    const now = Date.now()
    const rec = (layers?: UsageRecord['layers']): UsageRecord => ({ at: now, task: 'narrate', source: '主力', model: 'claude-x', attempt: 1, fallbackModel: false, ok: true, ms: 200, input: 500, output: 100, cacheRead: 500, cacheWrite: 0, trial: false, save: useEngine().prompts.saveId(), last: { status: 'done', clamped: false }, ...(layers ? { layers } : {}) })
    ws.addUsage([rec()])
    const h0 = await render(pinia, UsagePane)
    expect(h0).toContain('每局（估計）')
    expect(h0).toContain('場景（估計）')
    expect(h0).toContain('每次（估計）')
    expect(h0).toMatch(/data-hit="game"[^>]*>—</)
    ws.addUsage([rec([{ layer: 'system', chars: 600, cache: true }, { layer: 'scene', chars: 200, cache: true }, { layer: 'request', chars: 200, cache: false }])])
    const h1 = await render(pinia, UsagePane)
    expect(h1).toMatch(/data-hit="game"[^>]*>\d+%</)
  })
})

describe('不寫規則、不寫死色碼', () => {
  const ALL = import.meta.glob(['../../src/lib/previewLayers.ts', '../../src/lib/recipeView.ts', '../../src/lib/descView.ts', '../../src/components/workshop/RecipePanel.vue'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  it('沒有色碼', () => {
    for (const [f, s] of Object.entries(ALL)) expect(s, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })
})
