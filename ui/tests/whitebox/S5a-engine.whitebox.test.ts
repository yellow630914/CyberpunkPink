// 白箱 S5a（dev/work/long-run-2026-12-23.md 第二節）：引擎 store（stores/engine.ts）——斷線與金鑰錯、取消與換局、插圖的快取、換局後留著的畫面狀態
// （AI_TASKS 2.9 節；PROMPTS 2.12 節；dev/adr/0032、0034；UI 第 15 節）。找到的錯寫在 dev/reports/whitebox/S5a.md；it.fails 的名字帶報告裡的編號。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { IMAGE_PROVIDERS } from '../../src/ai/image'
import { FakeProvider, fakeImageFactory, goodReply } from '@engine/src'
import type { AiRequest, FakeReply } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { DRAFT, fakeLocal, gate, page, prose } from './S5a-helper'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: { currentRoute: { value: { path: '/' } } } }))

type Rec = Record<string, any>
let undo: (() => void) | null = null
beforeEach(() => { vi.stubGlobal('localStorage', fakeLocal()) })
afterEach(() => { undo?.(); undo = null; vi.unstubAllGlobals(); vi.restoreAllMocks() })
const script = (fake: FakeProvider, task: string, list: unknown[]): void => { (fake as unknown as { byTask: Rec }).byTask[task] = list }
async function play(seed = 7) {
  const fake = new FakeProvider()
  const p = await page({ fake, seed })
  undo = p.undoProvider
  return { ...p, fake }
}
const free = (text: string) => ({ kind: 'free', text }) as never
const down = Array.from({ length: 8 }, () => ({ networkError: '斷線' }))
const badKey = Array.from({ length: 8 }, () => ({ error: { kind: 'auth', message: '401' } }))

describe('S5a 引擎 store：AI 斷線、金鑰錯（AI_TASKS 2.9 節；不變式 16）', () => {
  for (const [what, list] of [['斷線', down], ['金鑰錯', badKey]] as const) it(`判定時${what}：不算做成、狀態不動、不卡在忙，停在那一步可以重試；接回來重試就成`, async () => {
    const { e, fake } = await play()
    script(fake, 'judge', [...list])
    const st = JSON.stringify(e.state)
    const r = await e.act(free('翻垃圾桶'))
    expect(r.status).not.toBe('applied')
    expect(JSON.stringify(e.state)).toBe(st)
    expect(e.busy).toBe(false)
    const run = e.prompts.lastRun()!
    const bad = run.steps.find((s) => s.status === 'failed')!
    expect(e.stepName(bad.id)).not.toBe('')
    expect(e.stepActions(bad.id).retry).toBeNull()
    expect(e.stepActions('沒有這一步')).toMatchObject({ retry: expect.any(String), useRules: expect.any(String), reroll: expect.any(String) })
    script(fake, 'judge', [])
    expect((await e.retryStep(bad.id)).status).toBe('applied')
    await e.textIdle()
    expect(JSON.stringify(e.state)).not.toBe(st)
  })

  it('判定時斷線：照規則判也走得完；或整個取消，之後可以做別的事', async () => {
    const { e, fake } = await play()
    script(fake, 'judge', [...down])
    await e.act(free('翻垃圾桶'))
    const bad = e.prompts.lastRun()!.steps.find((s) => s.status === 'failed')!
    expect((await e.useRules(bad.id)).status).toBe('applied')
    await e.textIdle()
    script(fake, 'judge', [...down])
    await e.act(free('再翻一次'))
    const n = e.state.reports.length
    expect(e.cancelJudging()).toBe(true)
    expect(e.state.reports.length).toBe(n)
    expect(e.busy).toBe(false)
    script(fake, 'judge', [])
    expect((await e.act(free('走開'))).status).toBe('applied')
  })

  it('正文時斷線：結果已經算數，那一則標成沒寫成、可以重寫；重寫成功就有字', async () => {
    const { e, fake } = await play()
    script(fake, 'narrate', [...down])
    expect((await e.act(free('看看四周'))).status).toBe('applied')
    await e.textIdle()
    const id = fake.requests.length ? [...e.state.reports].reverse().find((r) => e.textMissing(r.id))!.id : ''
    expect(e.textInfo(id)).toMatchObject({ status: 'missing' })
    expect(e.textOf(id)).toBeNull()
    script(fake, 'narrate', [prose('你站在雨裡，看著對街的燈。')])
    expect(e.rewriteBlock(id)).toBeNull()
    expect(e.rewriteText(id)).toBeNull()
    await e.textIdle()
    expect(e.textOf(id)).toContain('對街的燈')
    expect(e.liveOf(id)).toBeNull()
  })

  it('來源存不進瀏覽器（空間滿了）：回 false，這一次照樣用得到', async () => {
    const { e } = await play()
    const ls = localStorage as unknown as ReturnType<typeof fakeLocal>
    ls.full = true
    expect(e.setAiSources([{ name: '新的', provider: 'openai', configs: { openai: { apiKey: 'fake', model: 'm' } } }])).toBe(false)
    expect(e.setImageSources([])).toBe(false)
    expect(e.setImageSettings({ ...e.imageSettings })).toBe(false)
    expect((await e.act(free('看看四周'))).status).toBe('applied')
    await e.textIdle()
  })

  /** 判定因為金鑰錯停在半路 → 到設定做 fix → 回來按 again；回傳那之後的第一次請求用的模型 */
  async function afterFix(fix: (e: Awaited<ReturnType<typeof play>>['e']) => void, again: 'retry' | 'redo') {
    const { e, fake, used } = await play()
    script(fake, 'judge', [...badKey])
    await e.act(free('翻垃圾桶'))
    const bad = e.prompts.lastRun()!.steps.find((s) => s.status === 'failed')!
    fix(e)
    script(fake, 'judge', [])
    const n = used.length
    if (again === 'redo') e.cancelJudging()
    expect((again === 'retry' ? await e.retryStep(bad.id) : await e.act(free('翻垃圾桶'))).status).toBe('applied')
    await e.textIdle()
    return used[n]
  }
  const src = (name: string, apiKey: string, model: string) => ({ name, provider: 'openai' as const, configs: { openai: { apiKey, model } } })
  const sameSource = (e: Awaited<ReturnType<typeof play>>['e']): void => { e.setAiSources([src('假的', 'new-key', 'fake-2')]) }
  const otherSource = (e: Awaited<ReturnType<typeof play>>['e']): void => { e.setAiSources([src('假的', 'fake', 'fake-1'), src('另一個', 'k2', 'other-1')]); e.setAi({ taskSource: { judge: '另一個' } }) }
  it('金鑰錯停在半路，改好同一個來源的金鑰與模型，回來按「重試」：用的是新的', async () => {
    expect(await afterFix(sameSource, 'retry')).toBe('fake-2')
  })
  it('前提：把判定換到另一個來源，取消後重新做：用的是另一個來源', async () => {
    expect(await afterFix(otherSource, 'redo')).toBe('other-1')
  })
  it('S5a-17（S2-1 在畫面的後果）：把判定換到另一個來源，回來按「重試」：要用另一個來源', async () => {
    expect(await afterFix(otherSource, 'retry')).toBe('other-1')
  })
})

describe('S5a 引擎 store：判定中、正文寫到一半做別的（AI_TASKS 2.9 節；dev/adr/0032、0034；不變式 4447）', () => {
  async function judging() {
    const p = await play()
    const hold = gate()
    script(p.fake, 'judge', [(req: AiRequest): FakeReply => ({ ...goodReply(req), hold: hold.promise })])
    const act = p.e.act(free('翻垃圾桶'))
    await vi.waitFor(() => expect(p.fake.requestsFor('judge').length).toBe(1))
    return { ...p, hold, act }
  }
  it('判定中取消：那一次不算、忙的記號放開；晚到的回答不寫進去；按兩次取消第二次回 false', async () => {
    const { e, hold, act } = await judging()
    const n = e.state.reports.length
    expect(e.busy).toBe(true)
    expect(e.waitingAction).not.toBeNull()
    expect(e.cancelJudging()).toBe(true)
    await act
    expect(e.cancelJudging()).toBe(false)
    hold.release()
    await e.textIdle()
    expect(e.state.reports.length).toBe(n)
    expect(e.busy).toBe(false)
    expect(e.waitingAction).toBeNull()
  })

  it('判定中再按一次行動、回退：擋下或不做，不會兩件一起跑', async () => {
    const { e, hold, act, fake } = await judging()
    const second = await e.act(free('同時做別的'))
    expect(second.status).not.toBe('applied')
    expect(fake.requestsFor('judge').length).toBe(1)
    hold.release()
    expect((await act).status).toBe('applied')
    await e.textIdle()
  })

  it('正文寫到一半回標題（stopAllText）：停下來、不再寫；那一則之後可以重寫；再停一次回 false', async () => {
    const { e, fake } = await play()
    const hold = gate()
    script(fake, 'narrate', [prose('雨下得很大，霓虹在積水裡。', { hold: hold.promise })])
    await e.act(free('看看四周'))
    await vi.waitFor(() => expect(e.liveTexts.some((x) => x.text !== '')).toBe(true))
    const live = e.liveTexts[0]!
    e.stopAllText()
    await e.textIdle()
    hold.release()
    expect(e.textOf(live.report)).toBeNull()
    expect(e.textMissing(live.report)).toBe(true)
    expect(e.stopText(live.key)).toBe(false)
    expect(e.rewriteText(live.report)).toBeNull()
    await e.textIdle()
    expect(e.textOf(live.report)).not.toBeNull()
  })

  /** 上一則的正文還在寫時開始下一次判定；正文先寫好，再 end（取消或讓它判完）。回傳上一則最後的字 */
  async function textDuringJudge(end: 'cancel' | 'finish') {
    const { e, fake } = await play()
    const t = gate(), j = gate()
    script(fake, 'narrate', [prose('上一則的正文寫好了。', { hold: t.promise })])
    await e.act(free('看看四周'))
    await vi.waitFor(() => expect(e.liveTexts.length).toBe(1))
    const id = e.liveTexts[0]!.report
    script(fake, 'judge', [(req: AiRequest): FakeReply => ({ ...goodReply(req), hold: j.promise })])
    const act = e.act(free('翻垃圾桶'))
    await vi.waitFor(() => expect(fake.requestsFor('judge').length).toBe(2))
    t.release()
    await vi.waitFor(() => expect(e.liveOf(id)?.status).not.toBe('writing'))
    if (end === 'cancel') e.cancelJudging()
    j.release(); await act
    await e.textIdle()
    return { text: e.textOf(id) ?? '', live: e.liveOf(id) }
  }
  it('前提：判定中，上一則的正文寫好了，判定做完：那一則有字', async () => {
    const r = await textDuringJudge('finish')
    expect(r.text).toContain('上一則的正文寫好了')
    expect(r.live).toBeNull()
  })
  it('S5a-18（S1-11 在畫面的後果）：判定中，上一則的正文寫好了，接著取消判定：那一則要有字，不可以停在「寫好了」卻沒存進去', async () => {
    const r = await textDuringJudge('cancel')
    expect(r.text).toContain('上一則的正文寫好了')
  })
})

describe('S5a 引擎 store：潤色沒成功的提示（W2）', () => {
  it('不變式 4463：潤色被拒絕時保留潤色前的正文，畫面跳一則提示', async () => {
    const { e, fake } = await play()
    e.setAi({ polish: true } as never)
    const prose = { text: '雨水把霓虹沖成一條河。\n<covered></covered>' }
    ;(fake as unknown as { byTask: Record<string, unknown[]> }).byTask.narrate = [prose]
    ;(fake as unknown as { byTask: Record<string, unknown[]> }).byTask.polish = [{ refusal: true }]
    await e.act(free('看看四周'))
    await e.textIdle(); await nextTick()
    expect(fake.requestsFor('polish')).toHaveLength(1)
    expect(e.state.reports.find((r) => r.action === 'free')!.narration?.text).toBe('雨水把霓虹沖成一條河。')
    expect(useUi().toasts.map((t) => t.text)).toEqual([expect.stringMatching(/^潤色沒有成功，保留潤色前的正文/)])
  })
})

describe('S5a 引擎 store：開新局、讀檔、回退之後，上一局的東西不留著（UI 第 15 節；0ek-U）', () => {
  let fakeImg: ReturnType<typeof fakeImageFactory>
  async function pics() {
    vi.stubGlobal('document', { documentElement: { dataset: {} }, addEventListener: () => {} })
    fakeImg = fakeImageFactory()
    ;(IMAGE_PROVIDERS as Rec).fake = fakeImg
    const e = useEngine()
    e.setImageSources([{ name: '假的', provider: 'fake' }] as never)
    e.setImageSettings({ ...e.imageSettings, route: { general: '假的', adult: '假的' } } as never)
    e.newGame({ seed: 7, run: 'run_a', draft: DRAFT as never, packs: [] })
    return e
  }
  const note = (e: ReturnType<typeof useEngine>, text: string): string => { expect(e.commit({ summary: text, prose: [text, '第二段。'] })).toBeNull(); return e.state.reports.at(-1)!.id }
  const png = { data: new Blob(['x'], { type: 'image/png' }), mime: 'image/png' }
  beforeEach(() => { setActivePinia(createPinia()) })

  it('前提：一則紀錄的插圖讀得出來；同一局裡下一則沒有插圖', async () => {
    const e = await pics()
    const id = note(e, '有插圖的一幕')
    await e.images.upload(e.images.sceneKey(id, 1)!, png.data, { w: 1, h: 1, mime: 'image/png', bytes: 1 })
    await e.images.loadScenesFor([id], true)
    expect(e.images.scenesOf(id)).toHaveLength(1)
    const next = note(e, '下一幕')
    await e.images.loadScenesFor([id, next])
    expect(e.images.scenesOf(next)).toHaveLength(0)
  })

  it('S5a-19：回退掉有插圖的那一則、做了別的事，新的那一則不可以畫出舊的插圖', async () => {
    const e = await pics()
    const id = note(e, '有插圖的一幕')
    await e.images.upload(e.images.sceneKey(id, 1)!, png.data, { w: 1, h: 1, mime: 'image/png', bytes: 1 })
    await e.images.loadScenesFor([id], true)
    expect(e.images.scenesOf(id)).toHaveLength(1)
    expect(e.undo()).toBe(true)
    const next = note(e, '完全不同的另一幕')
    expect(next).toBe(id) // 同一個 id：報告的號碼跟著回退
    await e.images.loadScenesFor([next]) // 日誌畫這一則時的呼叫（LogView）
    expect(e.images.scenesOf(next)).toHaveLength(0)
  })

  it('換一局（run 不同）之後，同一個 id 的紀錄不會拿到上一局的插圖', async () => {
    const e = await pics()
    const id = note(e, '有插圖的一幕')
    await e.images.upload(e.images.sceneKey(id, 1)!, png.data, { w: 1, h: 1, mime: 'image/png', bytes: 1 })
    await e.images.loadScenesFor([id], true)
    e.newGame({ seed: 8, run: 'run_b', draft: DRAFT as never, packs: [] })
    const other = note(e, '新局的一幕')
    expect(other).toBe(id)
    await e.images.loadScenesFor([other], true) // run 變了，LogView 強制重讀
    expect(e.images.scenesOf(other)).toHaveLength(0)
  })

  it.fails('S5a-20：讀檔後「上次有幾張沒畫完」的橫幅還在時開新局：新的一局不可以還顯示它', async () => {
    const e = await pics()
    e.images.portrait({ kind: 'player', id: e.state.pc! })
    e.images.pauseAll()
    const raw = e.save()
    expect(e.load(raw)).toBeNull()
    await vi.waitFor(() => expect(e.images.restored()).toBeGreaterThan(0))
    e.newGame({ seed: 8, run: 'run_b', draft: DRAFT as never, packs: [] })
    expect(e.images.restored()).toBe(0)
  })

  it('S5a-21：戰敗畫面寫到一半的「想怎麼發生」，讀別的檔、開新局之後不可以還留著', async () => {
    const e = await pics()
    const raw = e.save()
    e.defeatFlow.direction = '上一局寫的字'
    expect(e.load(raw)).toBeNull()
    e.newGame({ seed: 8, run: 'run_b', draft: DRAFT as never, packs: [] })
    expect(e.defeatFlow.direction).toBe('')
  })

  it('開新局、讀檔、回退之後：任務的字、復原清單、背景的正文都是新的；開局被擋下時原本那一局完全不動', async () => {
    const e = await pics()
    note(e, '舊局')
    const st = e.state
    const blocks = e.newGame({ seed: 9, run: 'run_c', draft: { ...DRAFT, name: '' } as never, packs: [] })
    if (blocks.length > 0) expect(e.state).toBe(st)
    const seq = e.newGameSeq
    expect(e.newGame({ seed: 9, run: 'run_c', draft: DRAFT as never, packs: [] })).toEqual([])
    expect(e.newGameSeq).toBe(seq + (blocks.length > 0 ? 1 : 1))
    expect(e.canUndo).toBe(false)
    expect(e.undo()).toBe(false)
    expect(e.liveTexts).toEqual([])
    note(e, '一'); note(e, '二')
    expect(e.undoLabels()).toHaveLength(2)
    expect(e.undoTo(2)).toBe(true)
    expect(e.canUndo).toBe(false)
    expect(e.checkSave('壞的')).toBeTypeOf('string')
    expect(e.load('壞的', () => undefined)).toBeTypeOf('string')
    expect(e.load('壞的')).toBeTypeOf('string')
  })

  it('存檔記的世界包這個瀏覽器沒有：照樣讀得進來、記在載入報告（0jc）；疊的包不變', async () => {
    const e = await pics()
    const raw = e.save()
    const en = JSON.parse(raw) as Rec
    en.state.packs = [{ id: 'gone', version: 1 }]
    const before = JSON.stringify(e.packsInUse())
    expect(e.load(JSON.stringify(en), () => undefined)).toBeNull()
    expect(JSON.stringify(e.packsInUse())).toBe(before)
    expect(e.report.save!.missing.map((m: Rec) => m.id ?? m)).toContain('gone')
  })
})

describe('S5a 引擎 store：每一個不用參數的查詢都問得出來（畫面在標題、建角、局裡都會讀）', () => {
  for (const start of [false, true]) it(`${start ? '局裡' : '標題畫面（沒有主角）'}：分組裡的每一個都叫一次，沒有一個丟錯（不變式 4445）`, async () => {
    const { e } = await page({ start })
    const bad: string[] = []
    let n = 0
    const walk = async (o: Rec, path: string, depth: number): Promise<void> => {
      for (const k of Object.keys(o)) {
        if (k.startsWith('_') || k.startsWith('$')) continue
        const v = o[k] as unknown
        if (typeof v === 'function') {
          // 最外層的是 pinia 包過的（看不出要不要參數），由別的測試管
          if (depth === 0 || v.length > 0) continue
          n++
          try { await (v as () => unknown).call(o) } catch (x) { bad.push(`${path}.${k}：${(x as Error).message}`) }
        } else if (v && typeof v === 'object' && !Array.isArray(v) && depth < 2 && !['state', 'report', 'feed', 'pc'].includes(k)) await walk(v as Rec, `${path}.${k}`, depth + 1)
      }
    }
    await walk(e as unknown as Rec, 'e', 0)
    expect(n).toBeGreaterThan(200)
    expect(bad).toEqual([])
  })
})
