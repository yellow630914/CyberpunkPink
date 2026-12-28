// fix-v018 S3（dev/work/fix-v018-waves.md；現象在 dev/work/triage-sd9.md 乙 8～11）：系列設計的介面小修。
//   版面（標題不直排、真的捲回去）是瀏覽器裡看的；這裡守字、狀態與「換步驟時捲」這件事。

import { readFileSync } from 'node:fs'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import { FakeProvider } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import { useSeriesDesign } from '../../src/stores/seriesDesign'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryUsage } from '../../src/lib/usageStore'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { PACK_STATE_NAME } from '../../src/lib/designView'
import * as reveal from '../../src/lib/revealDetail'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, PACK } from '../commission/fixtures'
import SeriesDesignPanel from '../../src/components/editor/SeriesDesignPanel.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 120_000 })

async function open() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  const ws = useWorkshop()
  ws.useStorage(memoryPromptsets())
  ws.useUsageStorage(memoryUsage())
  await ws.load()
  const ed = useEditor()
  ed.useStorage(memoryStorage())
  ed.useDesignStorage(memoryDesigns(new Map(), new Map()))
  await ed.load()
  const s = useSeriesDesign()
  await s.open()
  s.setForm({ request: '替小麥做一個小系列。', districts: ['hive'], person: 'npc_xiaomai', quests: 1, events: 3 })
  await s.writePlan()
  return { s, pinia }
}

describe('不變式 4998：系列設計的進度與狀態照實寫', () => {
  it('一批寫好幾件事件：數字兩邊都有空格', async () => {
    const { s } = await open()
    const seen: string[] = []
    s.$subscribe(() => { if (s.progress) seen.push(s.progress) }, { flush: 'sync' })
    await s.writeItems()
    expect(seen.some(x => x.startsWith('正在寫 3 件事件'))).toBe(true)
    expect(seen.some(x => x.startsWith('正在寫任務「'))).toBe(true)
  })

  it('放進世界包之後，每一列是「已經放進去」', async () => {
    const { s } = await open()
    await s.writeItems()
    s.go(5)
    expect(s.place()).toBe(true)
    expect(new Set(s.packRows.map(r => PACK_STATE_NAME[r.state]))).toEqual(new Set(['已經放進去']))
  })
})

describe('不變式 4999：系列設計換一步，從面板頂端看起', () => {
  it('換步驟才捲；改同一步裡的東西不捲', async () => {
    const { s, pinia } = await open()
    const top = vi.spyOn(reveal, 'showTop')
    const h = mountHeadless(SeriesDesignPanel, {}, [pinia])
    s.setForm({ request: '換一句。' })
    await nextTick()
    expect(top).not.toHaveBeenCalled()
    s.go(4)
    await nextTick()
    expect(top).toHaveBeenCalledTimes(1)
    h.unmount()
    top.mockRestore()
  })

  it('頂端已經在畫面上就不動；捲過頭才捲回去', () => {
    const el = (y: number) => ({ getBoundingClientRect: () => ({ top: y }), scrollIntoView: vi.fn() })
    const seen = el(40), above = el(-300)
    reveal.showTop(seen as never)
    reveal.showTop(above as never)
    reveal.showTop(null)
    expect(seen.scrollIntoView).not.toHaveBeenCalled()
    expect(above.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }))
  })
})

describe('不變式 5000：帶著長代號的標題不排成一字一行', () => {
  // .h 是橫排的 flex：旁邊那段不能斷行的代號會把中文擠成一字寬。這兩個標題改成一般的文字排版，代號可以斷行
  it.each(['SeriesPanel', 'UsageGraph'])('%s 的標題', (name) => {
    const src = readFileSync(new URL(`../../src/components/editor/${name}.vue`, import.meta.url), 'utf8')
    expect(src).toMatch(/<p class="h idh"/)
    expect(src).toMatch(/\.idh \{[^}]*display: block;[^}]*overflow-wrap: anywhere;/)
  })

  it('「用在哪」的一列：欄位位置太長就換行，不擠代號', () => {
    const src = readFileSync(new URL('../../src/components/editor/UsagePanel.vue', import.meta.url), 'utf8')
    expect(src).toMatch(/\.row \{[^}]*flex-wrap: wrap;/)
    expect(src).toMatch(/\.grow \{ flex: 1 1 9rem;/)
  })
})
