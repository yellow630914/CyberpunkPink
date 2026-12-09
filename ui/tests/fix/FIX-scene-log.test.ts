// 驗收測試：dev/work/FIX-scene-log.md 丙（cpp-ui）。dev/待修清單 0e；dev/adr/0082；不變式 2751、2752（dev/invariants.md「FIX-scene-log」）。
// 引擎那一半（甲：成人場景、乙：輿論戰；cpp-feature）做完之前，用到真實流程的幾條也是紅的；只靠介面的（logEntryOf 的 digest、LogView 的戰報）做完丙就綠。
// 規格：UI.md 3.2 節（AI 關閉時顯示戰報）、第 10 節（成人場景的戰報卡）、輿論戰的結算卡；PROMPTS 11.1 節。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, getActivePinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { Report } from '@engine/src'
import { FOLD_TAG, foldChange, foldDigest, foldKey } from '@engine/src'
import { logEntryOf } from '../../src/lib/engineView'
import type { EngineLogEntry } from '../../src/lib/engineView'
import { useEngine } from '../../src/stores/engine'
import LogView from '../../src/components/LogView.vue'
import { DRAFT, PACK } from '../commission/fixtures'
import { setup as sceneSetup } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')
const mem = new Map<string, string>()
beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) },
  }
  ;(globalThis as { document?: unknown }).document = { documentElement: { dataset: {} } }
  setActivePinia(createPinia())
})
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; delete (globalThis as { document?: unknown }).document })

async function render(comp: unknown, props: Record<string, unknown>): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(defineComponent({ render: () => h(comp as never, props as never) }))
  app.use(getActivePinia()!)
  app.use(r)
  return clean(await renderToString(app))
}

/** 戰報卡（scene.debrief()）指的那一份報告的 action；沒有戰報卡是 null。 */
const endOfDebrief = (e: ReturnType<typeof useEngine>): string | null => {
  const d = e.scene.debrief()
  return d ? e.state.reports.find((x) => x.id === d.report)?.action ?? null : null
}

const T = { start: { day: 1, hour: 21, minute: 0 }, end: { day: 1, hour: 22, minute: 0 } }
/** 收掉一段活動的結束那一份（假的）：開場那一拍收進來、網內的一拍、結束那一拍。 */
const endReport = (o: Partial<Report> = {}): Report => ({
  id: 'r9', kind: 'social', action: 'scene.end', time: T, location: { district: 'hive' }, party: [],
  timeline: [
    { layer: 'meat', text: '你和安進入了這一場。', tag: FOLD_TAG },
    { layer: 'meat', text: '你對安說了幾句話。', tag: 'scene.line' },
    { layer: 'net', text: '訊號在你們之間來回。', tag: 'scene.line' },
    { layer: 'meat', text: '場景結束：停下。契合 40，普通。', tag: 'scene.end' },
  ],
  changes: [foldChange(foldKey('scene', 'sc1'))], outcome: { result: 'stop', summary: '停下。契合 40，普通。' }, adult: true, ...o,
}) as Report

// ======================================================================
describe('不變式 2751：AI 關著（或正文還沒寫）時，收掉一段活動的那一則顯示戰報', () => {
  it('logEntryOf：收掉一段活動的結束那一份、沒有正文時帶 digest（就是引擎的 foldDigest：一拍一行、網內的加「〔網〕」）', () => {
    const r = endReport()
    const e = logEntryOf(r) as EngineLogEntry & { digest?: string[] }
    expect(e.digest).toEqual(foldDigest(r))
    expect(e.digest).toEqual(['你和安進入了這一場。', '你對安說了幾句話。', '〔網〕訊號在你們之間來回。', '場景結束：停下。契合 40，普通。'])
    // 摘要照舊
    expect(e.summary).toBe('停下。契合 40，普通。')
  })

  it('logEntryOf：有正文時不帶 digest；不是收掉一段活動的那一份不帶；戰鬥的 battle.end（battle 變更帶 fold）也帶', () => {
    expect('digest' in logEntryOf(endReport({ narration: { text: '整場的正文。' } }))).toBe(false)
    expect('digest' in logEntryOf(endReport({ changes: [] }))).toBe(false)
    const battle = logEntryOf(endReport({ kind: 'combat', action: 'battle.end', changes: [{ op: 'battle', state: null, fold: true }] })) as EngineLogEntry & { digest?: string[] }
    expect(battle.digest?.[0]).toBe('你和安進入了這一場。')
  })

  it('LogView：有 digest、沒有正文的那一則在摘要下面畫戰報（data-log-digest，一行一個 data-log-digest-line）；有正文時不畫', async () => {
    const plain = logEntryOf(endReport())
    const h1 = await render(LogView, { entries: [plain], order: 'newTop' })
    expect(h1).toContain('data-log-digest')
    expect((h1.match(/data-log-digest-line/g) ?? []).length).toBe(4)
    expect(h1).toContain('〔網〕訊號在你們之間來回。')
    expect(h1.indexOf('data-log-summary')).toBeLessThan(h1.indexOf('data-log-digest'))
    const written = logEntryOf(endReport({ narration: { text: '整場的正文。' } }))
    const h2 = await render(LogView, { entries: [written], order: 'newTop' })
    expect(h2).not.toContain('data-log-digest')
    expect(h2).toContain('整場的正文。')
  })
})

// ======================================================================
describe('不變式 2752：場景與輿論戰的畫面在每一步被收掉之後照樣接得上', () => {
  it('成人場景：停下之後主日誌裡這一場只剩一則（scene.end）、帶戰報；戰報卡照樣出來（sceneRun 從這一步回報的報告找 scene.end）', async () => {
    const s = await sceneSetup()
    expect((await s.e.scene.act({ kind: 'talk', text: '今晚留下來。' } as never)).status).toBe('applied')
    const r = await s.e.scene.finish()
    expect(r.status, r.reason).toBe('applied')
    expect(endOfDebrief(s.e)).toBe('scene.end')
    const ids = new Set(s.e.state.reports.filter((x) => x.action?.startsWith('scene.')).map((x) => x.id))
    expect([...ids].map((id) => s.e.state.reports.find((x) => x.id === id)!.action)).toEqual(['scene.end'])
    const entry = s.e.log.find((l) => ids.has(String(l.id))) as (EngineLogEntry & { digest?: string[] }) | undefined
    expect(entry?.digest?.length).toBeGreaterThan(1)
  })

  it('略過：戰報卡照樣出來，主日誌裡這一場只剩 scene.end', async () => {
    const s = await sceneSetup()
    const r = await s.e.scene.skip()
    expect(r.status, r.reason).toBe('applied')
    expect(endOfDebrief(s.e)).toBe('scene.end')
    expect(s.e.state.reports.filter((x) => x.action?.startsWith('scene.')).map((x) => x.action)).toEqual(['scene.end'])
  })

  it('輿論戰：認輸之後主日誌只剩 opinion.concede；結算卡的 beats 只有這一步自己的拍子（收進來的不列）；opinion.log() 是整場的經過（結束那一份的每一拍）', async () => {
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK] })
    expect(e.createCharacter(DRAFT)).toEqual([])
    e.ledger([{ op: 'cash', delta: 3000 - e.money.cash }])
    e.setAi({ useAi: false })
    const TOPIC = { id: 'tp_t', name: '測試議題', kind: 'ignite', grade: 2, scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }, involves: { factions: ['hizakura'], people: [], types: ['crime'] } }
    const IDLE = { id: 'pr_idle', name: '對手', faction: 'hizakura', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }] }
    expect((await e.opinion.start({ topic: TOPIC, foe: IDLE } as never)).status).toBe('applied')
    expect((await e.opinion.endTurn()).status).toBe('applied')
    const during = e.opinion.log().map((l) => l.text).filter((t) => t !== '')
    expect(during.length).toBeGreaterThan(1)
    expect((await e.opinion.concede()).status).toBe('applied')
    const ops = e.state.reports.filter((x) => x.action?.startsWith('opinion.'))
    expect(ops.map((x) => x.action)).toEqual(['opinion.concede'])
    const end = ops[0]!
    const own = end.timeline.filter((b) => b.tag !== FOLD_TAG).map((b) => b.text)
    expect(e.opinion.ended()!.beats).toEqual(own)
    expect(e.opinion.log().map((l) => l.text)).toEqual(end.timeline.map((b) => b.text))
    expect(e.opinion.log().map((l) => l.text).slice(0, during.length)).toEqual(during)
  })
})
