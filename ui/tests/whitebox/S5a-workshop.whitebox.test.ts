// 白箱 S5a（dev/work/long-run-2026-12-23.md 第二節）：AI 工坊的 store——讀不到、存不了、做到一半換組、匯入跑到一半、用量（PROMPTS 2.6、2.8、2.10、2.11 節）。
// 找到的錯寫在 dev/reports/whitebox/S5a.md；it.fails 的名字帶報告裡的編號，旁邊都有一條會過的前提。

import { withPrePost } from '../../src/lib/promptEdit'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { FakeProvider, blankPromptset, importSt } from '@engine/src'
import type { StImportInput, UsageRecord } from '@engine/src'
import type { StWorkerLike } from '../../src/lib/stImport'
import { memoryPromptsets, readActive } from '../../src/lib/promptStore'
import type { PromptsetStorage } from '../../src/lib/promptStore'
import { memoryUsage } from '../../src/lib/usageStore'
import { withSection } from '../../src/lib/promptEdit'
import { useSettings } from '../../src/stores/settings'
import { useWorkshop } from '../../src/stores/workshop'
import { fakeLocal, gate, page, tick } from './S5a-helper'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: { currentRoute: { value: { path: '/' } } } }))

let undo: (() => void) | null = null
beforeEach(() => { vi.stubGlobal('localStorage', fakeLocal()); vi.stubGlobal('document', { documentElement: { dataset: {} }, addEventListener: () => {} }) })
afterEach(() => { undo?.(); undo = null; vi.unstubAllGlobals(); vi.restoreAllMocks() })

const ROLE = '玩家自己寫的角色'
const mySet = (name = '我的寫法') => withSection(blankPromptset(name), 'narrate', 'role', ROLE)
const roleOf = (set: unknown): boolean => JSON.stringify(set).includes(ROLE)
/** 瀏覽器裡已經有玩家的一組（第一組的 id 就是 set_1） */
async function browser(): Promise<PromptsetStorage> { const st = memoryPromptsets(); await st.put('set_1', mySet()); return st }
const failOnce = (st: PromptsetStorage): PromptsetStorage => { const list = st.list; let n = 0; st.list = async () => { if (n++ === 0) throw new Error('UnknownError'); return list() }; return st }

async function open(st: PromptsetStorage = memoryPromptsets(), o: { fake?: FakeProvider; load?: boolean } = {}) {
  const p = await page({ start: o.fake !== undefined, ...(o.fake ? { fake: o.fake } : {}) })
  undo = p.undoProvider
  const ws = useWorkshop()
  ws.useStorage(st)
  if (o.load !== false) await ws.load()
  return { ...p, ws, st, set: useSettings() }
}

const PRESET = JSON.stringify({ prompts: [{ identifier: 'main', name: '主要', role: 'system', content: '你是說書人。', marker: false }], prompt_order: [{ character_id: 100001, order: [{ identifier: 'main', enabled: true }] }] })
/** 手動放行的假 Worker：answer() 才回真的 importSt 的結果 */
function heldWorker() {
  let got: StImportInput | null = null
  const w: StWorkerLike & { answer: () => void; terminated: boolean } = {
    terminated: false, onmessage: null, onerror: null,
    postMessage: (m) => { got = m as StImportInput },
    terminate: () => { w.terminated = true },
    answer: () => w.onmessage?.({ data: { ok: true, result: importSt(got!) } }),
  }
  return w
}

describe('S5a 工坊：瀏覽器裡的提示詞組讀不到、存不了（PROMPTS 2.6 節）', () => {
  it('前提：讀得到時接上玩家的那一組，交給引擎', async () => {
    const { ws, e } = await open(await browser())
    expect(ws.saved.name).toBe('我的寫法')
    expect(roleOf(e.prompts.current())).toBe(true)
  })

  it('S5a-8：開啟遊戲時讀不到一次，玩家存在瀏覽器裡的那一組不可以被空白的預設組蓋掉', async () => {
    const st = failOnce(await browser())
    const { ws } = await open(st)
    expect(ws.storageNote === null || ws.storageNote.includes('讀不到')).toBe(true)
    expect(roleOf((await st.list()).find((r) => r.id === 'set_1')!.set)).toBe(true)
  })

  it('S5a-8：讀不到的時候畫面要說讀不到（不是寫完空白組之後把提醒清掉）', async () => {
    const { ws } = await open(failOnce(await browser()))
    expect(ws.storageNote ?? '').toMatch(/讀不到/)
  })

  it('不變式 4469：提示詞組讀不到之後又讀得到：原本的那一組接回來沒被蓋掉，讀不到時新做的另外存進去', async () => {
    const st = await browser()
    let fails = 1000
    const list = st.list
    st.list = async () => { if (fails-- > 0) throw new Error('UnknownError'); return list() }
    const { ws, e } = await open(st)
    ws.edit((x) => withSection(x, 'narrate', 'role', '讀不到時寫的'))
    ws.save(); await ws.flush()
    expect(ws.storageNote).toMatch(/讀不到/)
    fails = 0
    expect((await list()).map((r) => r.id)).toEqual(['set_1'])
    await ws.load() // 再進工坊一次
    const rows = await list()
    expect(rows).toHaveLength(2)
    expect(roleOf(rows.find((r) => r.id === 'set_1')!.set)).toBe(true)
    const mine = rows.find((r) => r.id !== 'set_1')!
    expect(JSON.stringify(mine.set)).toContain('讀不到時寫的')
    expect(ws.activeId).toBe(mine.id) // 玩家改過、正在用的那一組不換掉
    expect(JSON.stringify(e.prompts.current())).toContain('讀不到時寫的')
    expect(ws.storageNote).toBeNull()
  })

  it('不變式 4470：讀不到時建的空白組沒人動過，重讀到了就換回玩家的那一組，瀏覽器裡不多出空白組', async () => {
    const st = failOnce(await browser())
    const { ws, e } = await open(st)
    await ws.load()
    expect(ws.activeId).toBe('set_1')
    expect(roleOf(e.prompts.current())).toBe(true)
    expect(await st.list()).toHaveLength(1)
  })

  it('一直存不了：照樣用得到，說一句；刪不掉也說一句；localStorage 被擋不丟例外', async () => {
    const st = await browser()
    const ls = fakeLocal(); ls.broken = true
    vi.stubGlobal('localStorage', ls)
    const { ws, e } = await open(st)
    st.put = async () => { throw new Error('Quota') }
    ws.edit((s) => withSection(s, 'narrate', 'role', '改過的'))
    ws.save(); await ws.flush()
    expect(ws.storageNote).toMatch(/存不了/)
    expect(JSON.stringify(e.prompts.current())).toContain('改過的')
    expect(await ws.create()).toBeNull()
    st.remove = async () => { throw new Error('x') }
    expect(await ws.remove(ws.activeId)).toBeNull()
    expect(ws.storageNote).toMatch(/刪不掉/)
    expect(ws.sets).toHaveLength(1)
    expect(readActive()).toBeNull()
  })

  it('記得的那一組已經不在了（別的分頁刪掉）：用第一組；第二次 load 不重讀、不丟草稿', async () => {
    const st = await browser()
    localStorage.setItem('cpp-promptset-prefs-v1', JSON.stringify({ active: 'set_99' }))
    const { ws } = await open(st)
    expect(ws.activeId).toBe('set_1')
    ws.edit((s) => withSection(s, 'judge', 'role', '改到一半'))
    await ws.load() // 離開工坊再進來
    expect(ws.dirty).toBe(true)
    expect(JSON.stringify(ws.draft)).toContain('改到一半')
  })
})

describe('S5a 工坊：有沒存的改動時（PROMPTS 2.6 節；M7-ui-workshop-a）', () => {
  it('新增、複製、切換、匯入、刪掉正在用的都擋下並說原因，草稿還在；還原之後都可以', async () => {
    const { ws } = await open(await browser())
    expect(await ws.create('另一組')).toBeNull()
    const other = ws.activeId
    expect(ws.switchTo('set_1')).toBeNull()
    ws.edit((s) => withSection(s, 'judge', 'role', '改到一半'))
    for (const r of [await ws.create(), await ws.duplicate(other), ws.switchTo(other), await ws.importText('{}'), await ws.remove('set_1')]) expect(r).toMatch(/還沒存下來/)
    expect(JSON.stringify(ws.draft)).toContain('改到一半')
    expect(ws.sets).toHaveLength(2)
    // 刪別的組、給正在用的改名不受影響，草稿也不會掉
    expect(await ws.rename('set_1', '改個名字')).toBeNull()
    expect(JSON.stringify(ws.draft)).toContain('改到一半')
    expect(ws.draft.name).toBe('改個名字')
    expect(await ws.remove(other)).toBeNull()
    ws.revert()
    expect(ws.dirty).toBe(false)
    expect(ws.leaveBlock()).toBeNull()
  })

  it('改名、複製、刪除、匯出找不到或不合：各回一句原因', async () => {
    const { ws } = await open(await browser())
    expect(await ws.remove('set_1')).toMatch(/至少要留一組/)
    expect(await ws.create('另一組')).toBeNull()
    expect(await ws.rename('set_1', '  ')).toMatch(/不能是空的/)
    expect(await ws.rename('沒有', 'x')).toMatch(/找不到/)
    expect(await ws.rename('set_1', '另一組')).toMatch(/同名/)
    expect(await ws.rename('set_1', '不在用的')).toBeNull()
    expect(ws.sets.find((r) => r.id === 'set_1')!.set.name).toBe('不在用的')
    expect(await ws.duplicate('沒有')).toMatch(/找不到/)
    expect(ws.switchTo('沒有')).toMatch(/找不到/)
    expect(ws.switchTo(ws.activeId)).toBeNull()
    expect(ws.exportText('沒有')).toBeNull()
    expect(ws.exportText('set_1')).toContain(ROLE)
  })

  it('S5a-24：設定頁「全部恢復預設」之後，「目前的提示詞組」要和真的在用的那一組一致', async () => {
    const { ws, set, e } = await open(await browser())
    expect(set.s.promptSet).toBe('我的寫法')
    set.reset(); await nextTick()
    expect(roleOf(e.prompts.current())).toBe(true)
    expect(set.s.promptSet).toBe(ws.saved.name)
  })
})

describe('S5b 工坊：世界書的「恢復」（PROMPTS 第 9 節）', () => {
  it('不變式 4471：用 id 指的覆寫按「恢復」也拿得掉', async () => {
    const { ws } = await open(await browser())
    const row = ws.loreList.find((r) => r.origin === 'world')!
    ws.edit((s) => ({ ...s, lore: { overrides: [{ id: row.id, content: '用 id 指的' }] } }))
    expect(ws.loreList.find((r) => r.id === row.id)!.changed).toBe(true)
    ws.resetLore(row.id)
    expect(ws.loreList.find((r) => r.id === row.id)!.changed).toBe(false)
  })
})

describe('S5a 工坊：匯入提示詞組（PROMPTS 2.6 節；只測讀不讀得進來）', () => {
  it('不是 JSON：說原因、不多出一組；是 JSON 但不是提示詞組：讀成空白的一組並在報告裡說明；同名的加號碼', async () => {
    const { ws } = await open(await browser())
    expect(await ws.importText('你好')).toMatch(/不是一份 JSON/)
    expect(ws.sets).toHaveLength(1)
    expect(await ws.importText('[]')).toBeNull()
    expect(ws.importReport!.notes.join()).toContain('不是一個物件')
    expect(await ws.importText('{"format":"cyberpunkpink-ui-save"}')).toBeNull()
    expect(ws.importReport!.notes.join()).toContain('format')
    const text = ws.exportText('set_1')!
    expect(await ws.importText(text)).toBeNull()
    expect(ws.saved.name).toBe('我的寫法 (2)')
    expect(roleOf(ws.saved)).toBe(true)
  })
})

describe('S5a 工坊：酒館預設的匯入跑到一半（PROMPTS 2.6 節；M7-ui-st）', () => {
  it('前提：跑著時再匯入一次不理；取消就收掉 Worker、回到開始的樣子；沒有報告時放不進去', async () => {
    const { ws } = await open(await browser())
    const w = heldWorker()
    ws.useStWorker(() => w)
    const p = ws.stImportFile('a.json', PRESET)
    await ws.stImportFile('b.json', PRESET)
    expect(ws.stRun).toMatchObject({ phase: 'running', file: 'a.json' })
    ws.stDismiss()
    expect(ws.stRun.phase).toBe('running')
    ws.stCancel(); await p
    expect(ws.stRun.phase).toBe('idle')
    expect(w.terminated).toBe(true)
    ws.stCancel()
    expect(ws.stApply()).toEqual({ ok: false, replaced: null })
  })

  it('S5a-9：匯入跑著時換到另一組：舊的匯入要收掉，報告不可以跑到另一組上', async () => {
    const { ws } = await open(await browser())
    expect(await ws.create('另一組')).toBeNull()
    const other = ws.activeId
    ws.switchTo('set_1')
    const w = heldWorker()
    ws.useStWorker(() => w)
    const p = ws.stImportFile('a.json', PRESET)
    expect(ws.switchTo(other)).toBeNull()
    expect(ws.stRun.phase).toBe('idle')
    w.answer(); w.terminate(); await Promise.race([p, tick(20)])
    expect(ws.stRun.phase).toBe('idle')
  })

  it('S5a-9：換組之後再匯入別的檔：先前那一份做完，不可以把現在這一份的「取消」弄壞', async () => {
    const { ws } = await open(await browser())
    expect(await ws.create('另一組')).toBeNull()
    const w1 = heldWorker(), w2 = heldWorker()
    ws.useStWorker(() => w1)
    void ws.stImportFile('a.json', PRESET)
    ws.switchTo('set_1')
    ws.useStWorker(() => w2)
    void ws.stImportFile('b.json', PRESET)
    w1.answer(); await tick(5)
    ws.stCancel(); await tick(5)
    expect(w2.terminated).toBe(true)
  })
})

describe('S5a 工坊：用量（PROMPTS 2.11 節：每一次請求一筆）', () => {
  const rec = (at: number): UsageRecord => ({ at, task: 'narrate', source: 'x', model: 'm', status: 'ok', save: 'run_7' } as unknown as UsageRecord)

  it('讀不到、存不了：各說一句，畫面照樣看得到這一次的', async () => {
    const { ws } = await open()
    const st = memoryUsage()
    st.list = async () => { throw new Error('x') }
    ws.useUsageStorage(st)
    await ws.loadUsage()
    expect(ws.usageNote).toMatch(/讀不到/)
    st.add = async () => { throw new Error('滿了') }
    ws.addUsage([]); expect(ws.usage).toHaveLength(0)
    ws.addUsage([rec(Date.now())]); await ws.flushUsage()
    expect(ws.usageNote).toMatch(/存不了/)
    expect(ws.usage).toHaveLength(1)
  })

  it('打開用量頁時把超過 30 天的清掉，瀏覽器裡的也清掉', async () => {
    const { ws } = await open()
    const st = memoryUsage()
    await st.add([rec(Date.now() - 40 * 86400e3), rec(Date.now())])
    ws.useUsageStorage(st)
    await ws.loadUsage(); await ws.loadUsage()
    expect(ws.usage).toHaveLength(1)
    expect(await st.list()).toHaveLength(1)
  })

  it('前提：玩一步，判定與正文各記一筆進用量', async () => {
    const { ws, e, fake } = await play()
    await e.act({ kind: 'free', text: '看看四周' } as never); await e.textIdle(); await nextTick()
    expect(fake.requests.map((r) => r.task)).toContain('narrate')
    expect(ws.usage.some((u) => u.task === 'judge')).toBe(true)
  })

  it('S5a-10：背景寫完的正文也要記：送出幾次請求，用量就有幾筆', async () => {
    const { ws, e, fake } = await play()
    for (const t of ['看看四周', '再往前走', '停下來想想']) { await e.act({ kind: 'free', text: t } as never); await e.textIdle(); await nextTick() }
    const sent = fake.requests.map((r) => r.task).sort()
    expect(ws.usage.map((u) => u.task).sort()).toEqual(sent)
  })

  it('不變式 4472：取消的判定已經送出的請求也記一筆用量', async () => {
    const { ws, e, fake } = await play()
    const hold = gate()
    ;(fake as unknown as { byTask: Record<string, unknown[]> }).byTask.judge = [{ text: '', hold: hold.promise }]
    const act = e.act({ kind: 'free', text: '翻垃圾桶' } as never)
    await vi.waitFor(() => expect(fake.requestsFor('judge').length).toBe(1))
    expect(e.cancelJudging()).toBeTruthy()
    hold.release()
    await act; await e.textIdle(); await nextTick()
    expect(ws.usage.map((u) => [u.task, u.error])).toEqual([['judge', 'cancel']])
  })

  /** 用量從這裡開始算（開場那一則正文不算在內） */
  async function play() {
    const fake = new FakeProvider()
    const p = await open(await browser(), { fake })
    fake.requests.length = 0
    expect(p.ws.usage).toHaveLength(0)
    return { ...p, fake }
  }
})

describe('S5a 工坊：試跑與請 AI 看一下（PROMPTS 2.8、2.10 節）', () => {
  it('不變式 4487：試跑取消時，已經送出的請求照實記一筆；跑著時再按不理；斷線時有結果與原因，之後還能再跑', async () => {
    const fake = new FakeProvider()
    const { ws, e } = await open(await browser(), { fake })
    await e.act({ kind: 'free', text: '看看四周' } as never); await e.textIdle()
    const src = ws.trialSourceList('narrate')[0]!
    const hold = gate()
    ;(fake as unknown as { byTask: Record<string, unknown[]> }).byTask.narrate = [{ text: '寫到一半', hold: hold.promise }]
    const n = ws.usage.length
    const p = ws.runTrialNow(src)
    expect(await ws.runTrialNow(src)).toBeNull()
    ws.clearTrial()
    expect(ws.trialState.running).toBe(true)
    ws.cancelTrial()
    expect((await p)!.status).toBe('cancelled')
    expect(ws.usage.slice(n).map((u) => [u.task, u.error, u.trial])).toEqual([['narrate', 'cancel', true]])
    ws.clearTrial()
    expect(ws.trialState.result).toBeNull()
    ;(fake as unknown as { byTask: Record<string, unknown[]> }).byTask.narrate = Array.from({ length: 6 }, () => ({ networkError: '斷線' }))
    const bad = await ws.runTrialNow(src)
    expect(bad!.status).not.toBe('done')
    expect(ws.trialState.running).toBe(false)
    hold.release()
  })

  it('不變式 4487：請 AI 看一下取消時，已經送出的請求照實記一筆；還沒送出就取消的不記', async () => {
    const fake = new FakeProvider()
    const { ws } = await open(await browser(), { fake })
    ws.edit((s) => withPrePost(s, 'narrate', 'pre', '請看這一句'))
    const hold = gate()
    ;(fake as unknown as { byTask: Record<string, unknown[]> }).byTask.prompt_review = [{ text: '', hold: hold.promise }]
    const n = ws.usage.length
    const p = ws.runReviewNow()
    await vi.waitFor(() => expect(fake.requestsFor('prompt_review').length).toBe(1))
    ws.cancelReview()
    hold.release()
    expect((await p)!.status).toBe('cancelled')
    expect(ws.usage.slice(n).map((u) => [u.task, u.error])).toEqual([['prompt_review', 'cancel']])
  })

  it('試跑中丟錯：不會卡在「跑著」；請 AI 看一下也一樣', async () => {
    const { ws, e } = await open(await browser())
    vi.spyOn(e.prompts, 'runTrial').mockRejectedValueOnce(new Error('x'))
    await expect(ws.runTrialNow({ task: 'narrate' } as never)).rejects.toThrow()
    expect(ws.trialState.running).toBe(false)
    vi.spyOn(e.prompts, 'review').mockRejectedValueOnce(new Error('x'))
    const p = ws.runReviewNow()
    expect(await ws.runReviewNow()).toBeNull()
    ws.cancelReview()
    await expect(p).rejects.toThrow()
    expect(ws.reviewState.running).toBe(false)
  })
})
