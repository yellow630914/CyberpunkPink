// 驗收測試：dev/work/M7-ui-workshop-b.md（cpp-ui）。AI 工坊的後半接引擎：模型與路由（每個任務的來源、備用、參數）、試跑、用量、請 AI 看一下、世界書；拿掉剩下的假資料（LORE_DEFAULTS）。
// 引擎用真的（allFeatures、FakeProvider、PROMPT_DEFAULTS）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）。提示詞組與用量存在記憶體版的儲存。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, nextTick } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, USAGE_KEEP_DAYS, aiErrorText, diffLines, summarizeUsage } from '@engine/src'
import type { UsageRecord } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { aiSettingsFromUi, uiFromAiSettings } from '../../src/lib/engineView'
import { memoryUsage } from '../../src/lib/usageStore'
import { withPrePost } from '../../src/lib/promptEdit'
import { ALL_TASKS, numberOf, paramCount, paramFields, routeRows, withParam } from '../../src/lib/routeView'
import { baseEntry, keysOfText, loreRows, lorePartsOf, withLoreEdit, withNewLore, withoutAddedLore, withoutLoreOverride } from '../../src/lib/loreEdit'
import { jumpOfBlock, secId, prePostId } from '../../src/lib/workshopView'
import { fmtMs, fmtPct, showValue } from '../../src/lib/workshopFormat'
import { samplesOf } from '../../src/data/prompts/samples'
import { demoPack } from '../../src/data/demo'
import { DRAFT, PACK } from '../commission/fixtures'
import AiWorkshopScreen from '../../src/screens/AiWorkshopScreen.vue'
import TaskPage from '../../src/components/workshop/TaskPage.vue'
import RoutePage from '../../src/components/workshop/RoutePage.vue'
import UsagePane from '../../src/components/workshop/UsagePane.vue'
import LorePane from '../../src/components/workshop/LorePane.vue'
import CheckPane from '../../src/components/workshop/CheckPane.vue'
import LogPane from '../../src/components/workshop/LogPane.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const ALL = import.meta.glob(['../../src/**/*.{ts,vue}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const MINE = ['components/workshop/RoutePage.vue', 'components/workshop/TrialPanel.vue', 'components/workshop/UsagePane.vue', 'components/workshop/LorePane.vue', 'components/workshop/CheckPane.vue']
  .map((f) => [f, ALL[`../../src/${f}`]!] as [string, string])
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

/** 世界書的測試條目（世界包帶的）：一條常駐、一條關鍵字、一條成人常駐。 */
const LORE = {
  id: 'wb_test', content: {
    lore_entry: [
      { id: 'lore_t_const', uid: 7001, comment: '測試常駐', key: [], content: 'LORE_CONST 這座城市永遠下著雨。', order: 1, constant: true, extensions: { cpp: { mode: 'constant', topics: [], tasks: [] } } },
      { id: 'lore_t_key', uid: 7002, comment: '測試關鍵字', key: ['霓虹招牌'], content: 'LORE_KEY 招牌的光是粉紅色的。', order: 20, extensions: { cpp: { mode: 'keyword', topics: [], tasks: [] } } },
      { id: 'lore_t_adult', uid: 7003, comment: '測試成人', key: [], content: 'LORE_ADULT 成人常駐。', order: 2, constant: true, extensions: { cpp: { mode: 'constant', adult: true, topics: [], tasks: [] } } },
    ],
  },
}

async function setup(o: { act?: boolean; fake?: FakeProvider } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  const fake = o.fake ?? new FakeProvider()
  e.newGame({ seed: 7, testContent: [PACK, LORE as never], testProvider: fake })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  if (o.act !== false) expect((await e.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })).status).toBe('applied')
  const ws = useWorkshop()
  ws.useStorage(memoryPromptsets())
  ws.useUsageStorage(memoryUsage())
  await ws.load()
  return { e, ws, pinia, fake }
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
})

// =============================================================================================
describe('0 假資料拿掉、不寫規則', () => {
  it('LORE_DEFAULTS 與世界書的預算假算法不在 ui/src；世界書的條目搬到示意世界包的 lore_entry', () => {
    for (const [f, src] of Object.entries(ALL)) {
      if (f.endsWith('.test.ts')) continue
      expect(src, f).not.toMatch(/LORE_DEFAULTS|BUDGET_DEFAULTS|budgetUse|loreChanges/)
    }
    const lore = (demoPack().content as Record<string, unknown[]>).lore_entry as Array<{ id: string }>
    expect(lore.length).toBeGreaterThanOrEqual(7)
    expect(lore.map((x) => x.id)).toContain('lore_city')
  })
  it('新的元件不寫死色碼、不寫命中價格 DC 這類規則', () => {
    expect(MINE.length).toBe(5)
    for (const [f, src] of [...MINE, ['store', ALL['../../src/stores/workshop.ts']!], ['lore', ALL['../../src/lib/loreEdit.ts']!], ['route', ALL['../../src/lib/routeView.ts']!]] as Array<[string, string]>) {
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(src, f).not.toMatch(/computeDegree|hitChance|successRate|dcOf/)
    }
  })
  it('用量、試跑、請 AI 看一下、連線測試都用引擎的函式（不自己彙整）', () => {
    const store = ALL['../../src/stores/workshop.ts']!
    expect(store).toMatch(/summarizeUsage/)
    expect(store).toMatch(/usageRecordsOf/)
    expect(store).toMatch(/pruneUsage/)
    expect(ALL['../../src/stores/engine.ts']!).toMatch(/runTrial as engineRunTrial/)
    expect(ALL['../../src/stores/engine.ts']!).toMatch(/runPromptReview/)
    expect(ALL['../../src/ai/providers/useSourceEditor.ts']!).toMatch(/runConnectionTest/)
  })
})

describe('1 模型與路由', () => {
  it('routeRows：每個任務一列，來源預設與備用照設定；參數欄看服務商（Anthropic 不顯示溫度）', async () => {
    const { ws } = await setup({ act: false })
    const rows = routeRows(ws.ctx, { taskSource: { narrate: '主力' }, taskFallback: { narrate: '備' } })
    expect(rows.length).toBe(ws.ctx.tasks.size)
    const n = rows.find((r) => r.id === 'narrate')!
    expect(n).toMatchObject({ source: '主力', fallback: '備', defaultSource: '主力' })
    expect(n.adultKey).toBe('narrate_adult')
    expect(rows.find((r) => r.id === 'reward')!.defaultSource).toBe('便宜的小模型')
    expect(paramFields('anthropic')).toEqual(['effort', 'maxTokens'])
    expect(paramFields('openai')).toContain('temperature')
    expect(paramFields(null)).toContain('temperature')
  })
  it('withParam／numberOf：設一欄、清一欄、整列空了就不留；不是數字的不收', () => {
    let t = withParam({}, 'narrate', 'effort', 'low')
    t = withParam(t, 'narrate', 'maxTokens', 800)
    expect(t).toEqual({ narrate: { effort: 'low', maxTokens: 800 } })
    expect(paramCount(t, 'narrate')).toBe(2)
    t = withParam(t, 'narrate', 'effort', undefined)
    t = withParam(t, 'narrate', 'maxTokens', undefined)
    expect(t).toEqual({})
    expect(numberOf('0.7', false)).toBe(0.7)
    expect(numberOf('800.4', true)).toBe(800)
    expect(numberOf('', true)).toBeUndefined()
    expect(numberOf('abc', true)).toBeUndefined()
  })
  it('設定的 taskParams 交給引擎：送出的請求帶逐欄合併的參數（任務自己的蓋掉 *）；不合法的值引擎丟掉', async () => {
    const { fake } = await setup({ act: false })
    const st = useSettings()
    st.s.taskParams = { [ALL_TASKS]: { temperature: 0.4, maxTokens: 900 }, narrate: { effort: 'low' }, judge: { temperature: 99 } }
    await nextTick()
    const e = useEngine()
    expect((await e.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })).status).toBe('applied')
    const req = fake.requestsFor('narrate').at(-1)!
    expect(req.params).toEqual({ temperature: 0.4, maxTokens: 900, effort: 'low' })
    // judge 的溫度 99 不合法：整欄丟掉，退回 * 的
    expect(fake.requestsFor('judge').at(-1)!.params).toEqual({ temperature: 0.4, maxTokens: 900 })
  })
  it('路由頁：頂端是來源與連線測試、成人路由；下面每個任務一列有來源、備用、參數；主要五個任務的舊表不重複出現', async () => {
    const { pinia, ws } = await setup({ act: false })
    const h = await render(pinia, RoutePage)
    expect(h).toContain('data-model-sources')
    expect(h).toContain('data-adult-routes')
    expect(h).not.toContain('data-routes=')
    expect(h).toContain('data-route-table')
    expect((h.match(/data-route-row=/g) ?? []).length).toBe(ws.ctx.tasks.size + 1)
    expect(h).toContain('data-route-row="*"')
    expect(h).toContain('data-route-fb')
    expect(h).toContain('data-param="effort"')
  })
  it('工坊的「模型與路由」分頁用這一頁；「用量」是新的分頁', async () => {
    const { pinia, ws } = await setup({ act: false })
    ws.top = 'shop'
    ws.cat = 'route'
    const h1 = await render(pinia, AiWorkshopScreen)
    expect(h1).toContain('data-route-table')
    ws.cat = 'usage'
    const h2 = await render(pinia, AiWorkshopScreen)
    expect(h2).toContain('data-usage-pane')
    expect(h2).toContain('data-cat="usage"')
  })
})

describe('2 試跑', () => {
  it('列出最近五樓的輸入與樣本；樣本和最近的都能跑；試跑不改遊戲狀態、不留任務鏈、用量另標試跑', async () => {
    const { e, ws } = await setup()
    const list = ws.trialSourceList('narrate')
    expect(list.some((s) => s.kind === 'recent')).toBe(true)
    expect(list.filter((s) => s.kind === 'sample').length).toBe(samplesOf('narrate').length)
    const before = JSON.stringify(e.state)
    const chainsBefore = (e.state as { chains: unknown[] }).chains.length
    // 樣本讀 engine/data（M7-prompt-samples）；資料還沒有樣本時改用最近的輸入跑（樣本沒有「原本那次」，所以 diff 的斷言只在有樣本時）
    const sample = list.find((s) => s.kind === 'sample') ?? list.find((s) => s.kind === 'recent')!
    const r = await ws.runTrialNow(sample)
    expect(r?.status).toBe('done')
    expect(r!.request!.target).toBe('narrate')
    expect(r!.request!.chars.total).toBeGreaterThan(0)
    if (sample.kind === 'sample') expect(r!.diff).toBeNull() // 樣本沒有原本那次
    expect(JSON.stringify(e.state)).toBe(before)
    expect((e.state as { chains: unknown[] }).chains.length).toBe(chainsBefore)
    expect(r!.records.length).toBeGreaterThan(0)
    expect(r!.records.every((x) => x.trial)).toBe(true)
    // 試跑的用量進了統計，另標試跑
    await ws.flushUsage()
    expect(ws.usage.filter((x) => x.trial).length).toBe(r!.records.length)
    expect(ws.usageSummary.total.trialRequests).toBe(r!.records.length)
    expect(ws.usageSummary.total.requests).toBe(ws.usage.filter((x) => !x.trial).length)
  })
  it('用最近五樓的輸入試跑：有「和原本那次的差別」；用編輯中的提示詞組（還沒存）跑，送出的請求是新的', async () => {
    const { ws } = await setup()
    const recent = ws.trialSourceList('narrate').find((s) => s.kind === 'recent')!
    const a = await ws.runTrialNow(recent)
    expect(a!.diff).not.toBeNull()
    ws.edit((s) => withPrePost(s, 'narrate', 'pre', '試跑要看到這一句：PRE_MARK'))
    expect(ws.dirty).toBe(true)
    const b = await ws.runTrialNow(recent)
    expect(b!.request!.system).toContain('PRE_MARK')
    expect(a!.request!.system).not.toContain('PRE_MARK')
  })
  it('取消：已經取消的訊號直接回 cancelled、不送請求；跑完之後狀態放開，可以再跑', async () => {
    const { e, ws } = await setup()
    const src = ws.trialSourceList('narrate')[0]!
    const ctl = new AbortController()
    ctl.abort()
    const r = await e.prompts.runTrial(src, { signal: ctl.signal })
    expect(r.status).toBe('cancelled')
    expect(r.records).toEqual([])
    const p = ws.runTrialNow(src)
    ws.cancelTrial()
    await p
    expect(ws.trialState.running).toBe(false)
    expect((await ws.runTrialNow(src))?.status).toBeDefined()
  })
  it('任務頁有試跑區：選輸入、試跑按鈕；沒有最近紀錄時列樣本；沒有輸入也沒有樣本時說清楚', async () => {
    const { pinia } = await setup({ act: false })
    const h = await render(pinia, TaskPage, { tkey: 'narrate' })
    expect(h).toContain('data-trial-panel')
    if (samplesOf('narrate').length > 0) {
      expect(h).toContain('data-trial-source')
      expect(h).toContain('樣本：')
      expect(h).toContain('data-trial-run')
    }
    else expect(h).toContain('這個任務還沒有樣本情境')
    const h2 = await render(pinia, TaskPage, { tkey: 'judge' })
    expect(h2).toContain('data-trial-empty')
    expect(samplesOf('judge')).toEqual([])
  })
  it('試跑結果的畫面：請求、回答、檢查、差別四塊', async () => {
    const { pinia, ws } = await setup()
    const recent = ws.trialSourceList('narrate').find((s) => s.kind === 'recent')!
    await ws.runTrialNow(recent)
    const h = await render(pinia, TaskPage, { tkey: 'narrate' })
    for (const m of ['data-trial-result', 'data-trial-request', 'data-trial-answer', 'data-trial-check', 'data-trial-diff', 'data-trial-status']) expect(h, m).toContain(m)
  })
  it('diffLines 是引擎的（畫面不自己比）', () => {
    expect(diffLines('a\nb', 'a\nc').map((l) => l.op)).toEqual(['same', 'del', 'add'])
  })
})

describe('3 用量', () => {
  it('任務鏈跑完收一筆筆請求：引擎的 usageRecordsOf；同一條鏈不重複收；帶這一局的 id', async () => {
    const { e, ws } = await setup()
    ws.collectRun()
    const n = ws.usage.length
    expect(n).toBeGreaterThan(0)
    ws.collectRun()
    expect(ws.usage.length).toBe(n)
    expect(ws.usage.every((r) => r.save === e.prompts.saveId() && !r.trial)).toBe(true)
    expect(ws.usage.some((r) => r.task === 'narrate')).toBe(true)
    await ws.flushUsage()
  })
  it('busy 放開時自動收（工坊沒打開也在收）', async () => {
    const { e, ws } = await setup({ act: false })
    expect(ws.usage.length).toBe(0)
    await e.act({ kind: 'free', text: '我看看四周' })
    await nextTick()
    expect(ws.usage.length).toBeGreaterThan(0)
  })
  it('範圍：這一局、這週、全部；超過 30 天的讀進來就修掉', async () => {
    const { e, ws } = await setup({ act: false })
    const now = Date.now()
    const rec = (over: Partial<UsageRecord>): UsageRecord => ({
      at: now, task: 'narrate', source: '主力', model: 'm', attempt: 1, fallbackModel: false, ok: true, ms: 100, input: 10, output: 5, cacheRead: 0, cacheWrite: 0, trial: false, ...over,
    })
    const store = memoryUsage()
    await store.add([rec({ save: 'other', at: now - 2 * 86_400_000 }), rec({ save: e.prompts.saveId() }), rec({ save: 'old', at: now - (USAGE_KEEP_DAYS + 1) * 86_400_000 }), rec({ save: 'x', at: now - 20 * 86_400_000 })])
    ws.useUsageStorage(store)
    await ws.loadUsage()
    expect(ws.usage.length).toBe(3) // 31 天前的修掉了
    expect((await store.list()).length).toBe(3) // 也寫回儲存
    ws.setUsageScope('all')
    expect(ws.usageSummary.count).toBe(3)
    ws.setUsageScope('week')
    expect(ws.usageSummary.count).toBe(2)
    ws.setUsageScope('save')
    expect(ws.usageSummary.count).toBe(1)
    expect(ws.usageSummary.byTask.map((r) => r.key)).toEqual(['narrate'])
    expect(ws.usageSummary.byDay.length).toBe(1)
    expect(ws.usageSummary.bySource[0]!.source).toBe('主力')
  })
  it('用量頁：三種彙整與提示；沒有紀錄時說清楚；快取命中率偏低的任務有提示（引擎的）', async () => {
    const { pinia, ws } = await setup({ act: false })
    const h0 = await render(pinia, UsagePane)
    expect(h0).toContain('data-usage-empty')
    const now = Date.now()
    const rows: UsageRecord[] = Array.from({ length: 4 }, (_, i) => ({ at: now - i, task: 'narrate', source: '主力', model: 'claude-x', attempt: 1, fallbackModel: false, ok: true, ms: 200, input: 1000, output: 100, cacheRead: 0, cacheWrite: 0, trial: false, save: useEngine().prompts.saveId(), last: { status: 'done', clamped: false } }))
    ws.addUsage(rows)
    await ws.flushUsage()
    expect(summarizeUsage(ws.usage, { scope: 'all' }).hints.length).toBe(1)
    const h = await render(pinia, UsagePane)
    expect(h).toContain('data-usage-total')
    expect(h).toContain('data-usage-hint')
    expect(h).toContain('data-by="task"')
    expect(h).toContain('這一局')
    expect(h).toContain('這週')
    expect(h).toContain('全部')
    expect(h).toContain(`保留 ${USAGE_KEEP_DAYS} 天`)
  })
  it('存不了（私密視窗）時照樣統計，提示說清楚', async () => {
    const { ws } = await setup({ act: false })
    const bad = { kind: 'memory' as const, list: async () => [], add: async () => { throw new Error('x') }, replace: async () => { throw new Error('x') } }
    ws.useUsageStorage(bad)
    await ws.loadUsage()
    ws.addUsage([{ at: Date.now(), task: 't', source: 's', model: 'm', attempt: 1, fallbackModel: false, ok: true, ms: 1, input: 1, output: 1, cacheRead: 0, cacheWrite: 0, trial: false }])
    await ws.flushUsage()
    expect(ws.usage.length).toBe(1)
    expect(ws.usageNote).toContain('存不了')
  })
  it('格式的小整理', () => {
    expect(fmtMs(250)).toBe('250 毫秒')
    expect(fmtMs(1500)).toBe('1.5 秒')
    expect(fmtMs(null)).toBe('—')
    expect(fmtPct(0.256)).toBe('26%')
    expect(fmtPct(null)).toBe('—')
    expect(showValue({ a: 1 })).toContain('"a"')
    expect(aiErrorText('rate_limit')).toBeTruthy()
  })
})

describe('4 請 AI 看一下', () => {
  it('沒有改過的塊：不問 AI（empty）；改過的塊才送，結果一條一條列，用量算進去（不算試跑）', async () => {
    const { ws, fake } = await setup({ act: false })
    const r0 = await ws.runReviewNow()
    expect(r0?.status).toBe('empty')
    expect(fake.requestsFor('prompt_review').length).toBe(0)
    ws.edit((s) => withPrePost(s, 'narrate', 'pre', '一律用短句。'))
    const r = await ws.runReviewNow()
    expect(r?.status).toBe('done')
    expect(r!.items.length).toBeGreaterThan(0)
    expect(r!.items[0]!.block).toBe('tasks.narrate.pre')
    expect(fake.requestsFor('prompt_review').length).toBe(1)
    await ws.flushUsage()
    const rec = ws.usage.filter((x) => x.task === 'prompt_review')
    expect(rec.length).toBeGreaterThan(0)
    expect(rec.every((x) => !x.trial)).toBe(true)
  })
  it('檢查欄有按鈕；結果的每一條是一個可以點的列，指到那一塊', async () => {
    const { pinia, ws } = await setup({ act: false })
    ws.edit((s) => withPrePost(s, 'narrate', 'pre', '一律用短句。'))
    await ws.runReviewNow()
    const h = await render(pinia, CheckPane)
    expect(h).toContain('data-review')
    expect(h).toContain('data-review-run')
    expect(h).toContain('data-review-item')
    expect(h).toContain('data-block="tasks.narrate.pre"')
    expect(h).toContain('建議：')
  })
  it('點一條跳到那一段：任務的段落、前後段、共用區塊、文風、自訂條目；認不得的鍵去「和預設比較」', async () => {
    expect(jumpOfBlock('tasks.narrate.section.role')).toEqual({ cat: 'task', key: 'narrate', focus: secId('narrate', 'role') })
    expect(jumpOfBlock('tasks.narrate.pre')).toEqual({ cat: 'task', key: 'narrate', focus: prePostId('narrate', 'pre') })
    expect(jumpOfBlock('tasks.text:pitch.post')).toEqual({ cat: 'task', key: 'text:pitch', focus: prePostId('text:pitch', 'post') })
    expect(jumpOfBlock('shared.city')).toEqual({ cat: 'shared', sub: 'blocks', focus: 'shared-city' })
    expect(jumpOfBlock('styles.neon_noir.text')).toEqual({ cat: 'shared', sub: 'style', focus: 'style-neon_noir' })
    expect(jumpOfBlock('custom.c1')).toEqual({ cat: 'shared', sub: 'custom', focus: 'custom-c1' })
    expect(jumpOfBlock('???')).toEqual({ cat: 'compare' })
    const { ws } = await setup({ act: false })
    ws.jumpBlock('tasks.narrate.pre')
    expect(ws.cat).toBe('task')
    expect(ws.taskKey).toBe('narrate')
    expect(ws.focus).toBe(prePostId('narrate', 'pre'))
  })
  it('只建議：不擋存檔、不改草稿', async () => {
    const { ws } = await setup({ act: false })
    ws.edit((s) => withPrePost(s, 'narrate', 'pre', '一律用短句。'))
    const before = JSON.stringify(ws.draft)
    await ws.runReviewNow()
    expect(JSON.stringify(ws.draft)).toBe(before)
    expect(() => ws.save()).not.toThrow()
  })
})

describe('5 世界書', () => {
  it('列出世界裡的條目（世界包帶的 lore_entry）；每條有方式、預覽時的狀態與字數；預算是引擎預覽的', async () => {
    // 預覽要有一份輸入：最近五樓的（做過一次行動）；樣本改讀資料之後，資料還沒有樣本時不能靠樣本
    const { pinia, ws } = await setup()
    expect(ws.loreList.map((r) => r.id)).toEqual(expect.arrayContaining(['lore_t_const', 'lore_t_key', 'lore_t_adult']))
    expect(ws.loreList.every((r) => r.origin === 'world' && !r.changed)).toBe(true)
    const pv = ws.lorePreview
    expect(pv.ok).toBe(true)
    if (pv.ok) {
      expect(pv.view.lore.find((x) => x.id === 'lore_t_const')?.status).toBe('constant')
      expect(pv.view.lore.find((x) => x.id === 'lore_t_adult')?.status).toBe('adult')
      expect(pv.view.budgets.map((b) => b.id)).toContain('lore_total')
    }
    const h = await render(pinia, LorePane)
    expect(h).toContain('data-lore-pane')
    expect(h).toContain('data-lore="lore_t_const"')
    expect(h).toContain('data-lore-status')
    expect(h).toContain('data-budget="lore_total"')
    expect(h).toContain('常駐')
    expect(h).toContain('測試常駐')
  })
  it('開關：停用寫成 overrides（uid、方式 off、disable），世界包不動；再開就把覆寫拿掉；預覽的狀態跟著變', async () => {
    const { e, ws } = await setup({ act: false })
    const baseBefore = JSON.stringify(e.prompts.loreEntries())
    ws.editLore('lore_t_const', { mode: 'off' })
    expect(lorePartsOf(ws.draft).overrides).toEqual([{ uid: 7001, extensions: { cpp: { mode: 'off' } }, disable: true }])
    expect(JSON.stringify(e.prompts.loreEntries())).toBe(baseBefore)
    expect(ws.loreList.find((r) => r.id === 'lore_t_const')).toMatchObject({ changed: true, origin: 'world' })
    const pv = ws.lorePreview
    if (pv.ok) expect(pv.view.lore.find((x) => x.id === 'lore_t_const')?.status).toBe('off')
    ws.editLore('lore_t_const', { mode: 'constant' })
    expect(ws.draft.lore).toBeUndefined()
    expect(ws.dirty).toBe(false)
  })
  it('改方式、關鍵字、內容：一欄一欄寫進覆寫；改回原樣就不留；預覽的字數跟著內容', async () => {
    const { ws } = await setup({ act: false })
    ws.editLore('lore_t_key', { mode: 'constant' })
    ws.editLore('lore_t_key', { key: keysOfText('招牌、粉紅，雨') })
    ws.editLore('lore_t_key', { content: 'LORE_KEY 改過的內容。' })
    const ov = lorePartsOf(ws.draft).overrides[0]!
    expect(ov).toMatchObject({ uid: 7002, key: ['招牌', '粉紅', '雨'], content: 'LORE_KEY 改過的內容。', disable: false })
    expect(ws.loreList.find((r) => r.id === 'lore_t_key')!.fields.sort()).toEqual(['content', 'key', 'mode'].sort())
    const pv = ws.lorePreview
    if (pv.ok) {
      const row = pv.view.lore.find((x) => x.id === 'lore_t_key')!
      expect(row.status).toBe('constant')
      expect(row.chars).toBe('LORE_KEY 改過的內容。'.length)
    }
    ws.editLore('lore_t_key', { mode: 'keyword' })
    ws.editLore('lore_t_key', { key: ['霓虹招牌'] })
    ws.editLore('lore_t_key', { content: 'LORE_KEY 招牌的光是粉紅色的。' })
    expect(ws.draft.lore).toBeUndefined()
  })
  it('新增：寫進 added（uid 從 900001 起、id 是 user_<uid>）；可以改名、改內容、關掉、刪掉；恢復世界包的樣子', async () => {
    const { ws } = await setup({ act: false })
    ws.addLore()
    const id = ws.loreSelId
    expect(id).toBe('user_900001')
    expect(lorePartsOf(ws.draft).added).toHaveLength(1)
    expect(ws.loreList.find((r) => r.id === id)).toMatchObject({ origin: 'added' })
    ws.renameLore(id, '我加的一條')
    ws.editLore(id, { key: ['雨'] })
    ws.editLore(id, { content: '雨一直下。' })
    ws.editLore(id, { mode: 'off' })
    const a = lorePartsOf(ws.draft).added[0]!
    expect(a).toMatchObject({ comment: '我加的一條', key: ['雨'], content: '雨一直下。' })
    expect(ws.loreList.find((r) => r.id === id)!.entry.mode).toBe('off')
    ws.addLore()
    expect(ws.loreSelId).toBe('user_900002')
    ws.resetLore(id)
    expect(ws.loreList.some((r) => r.id === id)).toBe(false)
    ws.editLore('lore_t_const', { content: 'x' })
    expect(ws.loreList.find((r) => r.id === 'lore_t_const')!.changed).toBe(true)
    ws.resetLore('lore_t_const')
    expect(lorePartsOf(ws.draft).overrides).toEqual([])
  })
  it('存下來才交給引擎：存了之後送出的請求用改過的世界書（引擎的 applyOverrides 與 ai.lore）', async () => {
    const { e, ws, fake } = await setup({ act: false })
    ws.editLore('lore_t_const', { content: 'LORE_CONST_CHANGED 改成這句。' })
    ws.save()
    await e.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })
    const sys = fake.requestsFor('narrate').at(-1)!.system
    expect(sys).toContain('LORE_CONST_CHANGED')
    expect(sys).not.toContain('LORE_CONST 這座城市')
  })
  it('lib/loreEdit 的純函式：loreRows 照 order 排、baseEntry、withNewLore 的 uid 不撞世界包', () => {
    const base = LORE.content.lore_entry as Rec[]
    const set = { name: 't', lore: undefined } as never
    expect(loreRows(base, set).map((r) => r.id)).toEqual(['lore_t_const', 'lore_t_adult', 'lore_t_key'])
    expect(baseEntry(base, 'lore_t_key')?.key).toEqual(['霓虹招牌'])
    expect(baseEntry(base, 'nope')).toBeNull()
    const r = withNewLore(set, base)
    expect(r.id).toBe('user_900001')
    const r2 = withNewLore(r.set, base)
    expect(r2.id).toBe('user_900002')
    expect(withoutAddedLore(r2.set, 'user_900001').lore).toBeDefined()
    expect(withoutLoreOverride(withLoreEdit(set, base, 'lore_t_const', { content: 'z' }), 7001).lore).toBeUndefined()
  })
  it('工坊的世界書分頁用新的頁（沒有舊的示意版）', async () => {
    const { pinia, ws } = await setup({ act: false })
    ws.top = 'shop'
    ws.cat = 'lore'
    const h = await render(pinia, AiWorkshopScreen)
    expect(h).toContain('data-lore-pane')
    expect(h).toContain('data-lore-list')
    expect(h).not.toContain('data-addlore="x"')
  })
})

describe('6 紀錄與回報', () => {
  it('照現況保留；自動重試是設定裡的同一個值（交給引擎的 retry）；用量連到「用量」分頁', async () => {
    const { pinia } = await setup({ act: false })
    const h = await render(pinia, LogPane)
    expect(h).toContain('data-log-pane')
    expect(h).toContain('自動重試')
    expect(h).toContain('data-to-usage')
    const st = useSettings()
    st.s.retries = 0
    expect(aiSettingsFromUi({ retries: st.s.retries }).retry).toEqual({ '*': 0 })
    expect(uiFromAiSettings({ retry: { '*': 2 } }).retries).toBe(2)
  })
})
