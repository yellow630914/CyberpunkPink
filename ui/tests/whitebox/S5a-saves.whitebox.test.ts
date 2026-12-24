// 白箱 S5a（dev/work/long-run-2026-12-23.md 第二節）：存檔 store——讀不到、寫不進、壞掉的檔、同時存、判定中存讀檔（UI 第 15 節；0ke-S、0f7、0jc、0lm-a）。
// 找到的錯寫在 dev/reports/whitebox/S5a.md；it.fails 的名字帶報告裡的編號，旁邊都有一條會過的前提。全部用記憶體版的儲存與假的服務商。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { getActivePinia } from 'pinia'
import SaveWarnBar from '../../src/components/SaveWarnBar.vue'
import { FakeProvider } from '@engine/src'
import type { AiRequest, FakeReply } from '@engine/src'
import { goodReply } from '@engine/src'
import { memorySaveStorage } from '../../src/lib/saveStore'
import { fakeLocal, gate, page, prose, tick } from './S5a-helper'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: { currentRoute: { value: { path: '/' } } } }))

let undo: (() => void) | null = null
const open = async (o: Parameters<typeof page>[0] = {}) => { const p = await page(o); undo = p.undoProvider; return p }
beforeEach(() => { vi.stubGlobal('localStorage', fakeLocal()) })
afterEach(() => { undo?.(); undo = null; vi.unstubAllGlobals(); vi.restoreAllMocks() })

type P = Awaited<ReturnType<typeof page>>
const step = (p: P, text: string): void => { p.e.commit({ summary: text, prose: [text] }) }
const lastSummary = (p: P): string => p.e.state.reports.at(-1)!.outcome.summary
/** 瀏覽器裡某一格的存檔裡有沒有這句話 */
const has = (db: P['db'], id: string, text: string): boolean => (db.rows.get(id)?.data ?? '').includes(text)
/** 讀一次失敗、之後正常的瀏覽器（一次性的打不開：別的分頁擋住、瀏覽器剛開機忙不過來） */
function readFailsOnce(db: P['db'], times = 1): P['db'] {
  const get = db.getAll
  let n = 0
  db.getAll = async () => { if (n++ < times) throw new Error('UnknownError'); return get() }
  return db
}
type Rec = Record<string, any>
/** 改一份存檔的外層或引擎那一份 */
const tamper = (raw: string, f: (b: Rec, en: Rec) => void): string => { const b = JSON.parse(raw) as Rec; const en = JSON.parse(b.engine) as Rec; f(b, en); if (typeof b.engine === 'string') b.engine = JSON.stringify(en); return JSON.stringify(b) }

describe('S5a 開啟時讀不到存檔（UI 第 15 節；0ke-S）', () => {
  /** 上次玩留下：兩份自動、手動第一格、最近一局 */
  async function before() {
    const a = await open()
    step(a, '第一份自動'); await a.sv.autosave()
    step(a, '第二份自動'); await a.sv.autosave()
    step(a, '手動那一份'); await a.sv.saveTo(0)
    step(a, '最近的進度'); await a.sv.saveCurrent()
    return a.db
  }

  it('前提：讀得到時四份都在；讀不到時格子是空的並留下原因，瀏覽器裡的資料沒動', async () => {
    const db = await before()
    const ok = await open({ db, start: false })
    expect([ok.sv.slots[0], ok.sv.autos[0], ok.sv.autos[1], ok.sv.current].every(Boolean)).toBe(true)
    const b = await open({ db: readFailsOnce(db), start: false })
    expect(b.sv.loadError).toMatch(/讀不到存檔/)
    expect([b.sv.slots[0], b.sv.autos[0], b.sv.autos[1], b.sv.current]).toEqual([null, null, null, null])
    expect(has(db, 'auto-0', '第二份自動') && has(db, 'auto-1', '第一份自動') && has(db, 'slot-0', '手動那一份') && has(db, 'current', '最近的進度')).toBe(true)
  })

  it('S5a-1：這次讀不到、開了新局睡一覺，自動存檔不可以把上次的兩份都弄丟', async () => {
    const db = await before()
    const b = await open({ db: readFailsOnce(db), seed: 8 })
    await b.sv.autosave()
    expect(has(db, 'auto-0', '第二份自動') || has(db, 'auto-1', '第二份自動')).toBe(true)
  })

  it('S5a-1：這次讀不到、開了新局走一步，「最近一局」被蓋掉之前要先備份（0f7）', async () => {
    const db = await before()
    const b = await open({ db: readFailsOnce(db), seed: 8 })
    step(b, '新局的一步')
    await b.sv.flushCurrent()
    expect([...db.rows.values()].some((r) => r.data.includes('最近的進度'))).toBe(true)
  })

  it('S5a-1：這次讀不到，手動格看起來是空的：存下去不可以無聲蓋掉舊的', async () => {
    const db = await before()
    const b = await open({ db: readFailsOnce(db), seed: 8 })
    expect(b.sv.worldClash(0)).toBeNull()
    await b.sv.saveTo(0)
    expect(has(db, 'slot-0', '手動那一份')).toBe(true)
  })

  it('不變式 4465：存檔一直讀不到時，任何一種存法、刪法都不寫瀏覽器，並說原因', async () => {
    const db = await before()
    const b = await open({ db: readFailsOnce(db, 1000), seed: 8 })
    const rows = JSON.stringify([...db.rows.values()])
    step(b, '新局的一步')
    expect(await b.sv.saveTo(0)).toMatch(/讀不到原本的存檔/)
    expect(await b.sv.autosave()).toBe(false)
    expect(await b.sv.quickSaveResult()).toMatchObject({ ok: false, text: expect.stringMatching(/讀不到原本的存檔/) })
    expect(await b.sv.saveCurrent()).toBe(false)
    expect(b.sv.currentWarning).toMatch(/讀不到原本的存檔.*重新整理會失去/)
    for (const d of [b.sv.remove(0), b.sv.removeAuto(0), b.sv.removeQuick()]) expect(await d).toMatch(/沒有刪/)
    expect(JSON.stringify([...db.rows.values()])).toBe(rows)
  })

  it('不變式 4466：讀不到之後重讀到了，原本有存檔的手動格與快速格第一次不蓋、再按一次才蓋；上一局在第一次寫最近一局時備份', async () => {
    const db = await before()
    db.rows.set('quick', { id: 'quick', label: '舊快速', data: '舊快速存檔' })
    const b = await open({ db: readFailsOnce(db), seed: 8 })
    step(b, '新局的一步')
    expect(await b.sv.saveTo(0)).toMatch(/這次沒有蓋掉/)
    expect(has(db, 'slot-0', '手動那一份')).toBe(true)
    expect(b.sv.slots[0]).not.toBeNull()
    expect(await b.sv.saveTo(0)).toBeNull()
    expect(has(db, 'slot-0', '新局的一步')).toBe(true)
    expect(await b.sv.saveCurrent()).toBe(true)
    expect(has(db, 'auto-0', '最近的進度') || has(db, 'auto-1', '最近的進度')).toBe(true)
    expect(has(db, 'current', '新局的一步')).toBe(true)
  })

  it('不變式 4467：讀不到時按快速存檔，重讀到了原本有的那一格，第一次不蓋、再按一次才蓋', async () => {
    const db = await before()
    db.rows.set('quick', { id: 'quick', label: '舊快速', data: '舊快速存檔' })
    const b = await open({ db: readFailsOnce(db), seed: 8 })
    step(b, '新局的一步')
    expect(await b.sv.quickSaveResult()).toMatchObject({ ok: false, text: expect.stringMatching(/這次沒有蓋掉/) })
    expect(db.rows.get('quick')!.data).toBe('舊快速存檔')
    expect(await b.sv.quickSaveResult()).toMatchObject({ ok: true })
    expect(has(db, 'quick', '新局的一步')).toBe(true)
  })

  it('localStorage 讀寫都被擋（broken）：照常開啟、照常存讀，不丟例外', async () => {
    const ls = fakeLocal(); ls.broken = true
    vi.stubGlobal('localStorage', ls)
    const a = await open()
    expect(await a.sv.saveTo(1)).toBeNull()
    expect(a.sv.loadFrom('slots', 1)).toBeNull()
  })

  it('瀏覽器裡的那一筆沒有存檔文字（壞掉的一筆）：那一格當空的，別格照讀', async () => {
    const db = memorySaveStorage()
    db.rows.set('slot-0', { id: 'slot-0', label: '壞的' } as never)
    db.rows.set('slot-1', { id: 'slot-1', label: '好的', data: 'x' })
    const a = await open({ db, start: false })
    expect(a.sv.slots.map((x) => x?.label ?? null)).toEqual([null, '好的', null])
    // 內容不是存檔：讀的時候說原因，不丟例外；沒有世界可以比，不問要不要覆蓋
    expect(a.sv.loadFrom('slots', 1)).toMatch(/不是存檔/)
    expect(a.sv.worldClash(1)).toBeNull()
    expect(a.sv.imageCountOf('x')).toBe(0)
    expect(await a.sv.pruneImages()).toBe(0)
  })
})

describe('S5a 同時存與刪（UI 第 15 節；不變式 3759）', () => {
  it('手動、自動、快速、最近一局同一刻一起存：四格都寫進去，內容都是這一刻的', async () => {
    const a = await open()
    step(a, '這一刻')
    const r = await Promise.all([a.sv.saveTo(0), a.sv.autosave(), a.sv.quickSave(), a.sv.saveCurrent(), a.sv.saveTo(2)])
    expect(r).toEqual([null, true, expect.stringMatching(/存進了快速存檔格/), true, null])
    for (const id of ['slot-0', 'auto-0', 'quick', 'current', 'slot-2']) expect(has(a.db, id, '這一刻')).toBe(true)
    // 重新整理之後讀得回來
    const b = await open({ db: a.db, start: false })
    expect(b.sv.quickLoad()).toBeNull()
    expect(lastSummary(b)).toBe('這一刻')
  })

  it('存了之後繼續玩：格子裡是按下去那一刻的，不是寫完那一刻的', async () => {
    const a = await open()
    step(a, '按下去')
    const p = a.sv.saveTo(0)
    step(a, '之後的一步')
    await p
    expect(has(a.db, 'slot-0', '按下去')).toBe(true)
    expect(has(a.db, 'slot-0', '之後的一步')).toBe(false)
  })

  it('前提：一份一份刪，各刪掉點的那一份', async () => {
    const a = await open()
    step(a, '舊的自動'); await a.sv.autosave()
    step(a, '新的自動'); await a.sv.autosave()
    expect(await a.sv.removeAuto(0)).toBeNull()
    expect(has(a.db, 'auto-0', '舊的自動') && !has(a.db, 'auto-0', '新的自動')).toBe(true)
    expect(a.db.rows.has('auto-1')).toBe(false)
  })

  it('S5a-2：同一份的刪除鈕連點兩下，只刪那一份，另一份還在', async () => {
    const a = await open()
    step(a, '舊的自動'); await a.sv.autosave()
    step(a, '新的自動'); await a.sv.autosave()
    await Promise.all([a.sv.removeAuto(0), a.sv.removeAuto(0)])
    expect(a.sv.autos.filter(Boolean)).toHaveLength(1)
  })

  it('S5a-2：自動存檔還在寫的時候刪第一份：刪掉的是畫面上點的那一份，不是剛存的', async () => {
    const a = await open()
    step(a, '玩家看到的第一份'); await a.sv.autosave()
    step(a, '剛存的'); const w = a.sv.autosave()
    const d = a.sv.removeAuto(0)
    await Promise.all([w, d])
    expect([...a.db.rows.values()].some((r) => r.id.startsWith('auto') && r.data.includes('剛存的'))).toBe(true)
  })

  it('刪不掉（空間壞了）：回傳原因、格子還在；快速格也一樣，之後刪得掉', async () => {
    const a = await open()
    await a.sv.autosave(); await a.sv.quickSave()
    a.db.failWrites = true
    expect(await a.sv.removeAuto(0)).toMatch(/存不了/)
    expect(await a.sv.removeQuick()).toMatch(/存不了/)
    expect(a.sv.autos[0] && a.sv.quick).toBeTruthy()
    a.db.failWrites = false
    expect(await a.sv.removeQuick()).toBeNull()
    expect(a.sv.quick).toBeNull()
    expect(a.sv.quickLoad()).toMatch(/還沒有快速存檔/)
  })
})

describe('S5a 儲存空間滿了（0ke-S、0f7、0kd-B；不變式 4448）', () => {
  it('五種存法都說沒存成，格子都維持舊的；有空間之後再存就好了，警告清掉', async () => {
    const a = await open()
    step(a, '舊的')
    await Promise.all([a.sv.saveTo(0), a.sv.autosave(), a.sv.quickSave(), a.sv.saveCurrent()])
    step(a, '新的')
    a.db.failWrites = true
    expect(await a.sv.saveTo(0)).toMatch(/存不了/)
    expect(await a.sv.autosave()).toBe(false)
    expect(await a.sv.quickSaveResult()).toMatchObject({ ok: false, text: expect.stringMatching(/匯出存成檔案/) })
    expect(await a.sv.saveCurrent()).toBe(false)
    expect(a.sv.currentWarning).toMatch(/重新整理會失去/)
    for (const r of a.db.rows.values()) expect(r.data.includes('新的')).toBe(false)
    for (const x of [a.sv.slots[0], a.sv.autos[0], a.sv.quick, a.sv.current]) expect(x!.data.includes('新的')).toBe(false)
    a.db.failWrites = false
    expect(await a.sv.saveCurrent()).toBe(true)
    expect(a.sv.currentWarning).toBeNull()
  })

  it('開新局時備份不進去：說一聲、新局照開；睡醒的自動存檔寫不進去也說一聲', async () => {
    const a = await open()
    step(a, '上一局'); await a.sv.saveCurrent()
    a.db.failWrites = true
    a.e.newGame({ seed: 9, draft: { ...(await import('./S5a-helper')).DRAFT } as never, packs: [] })
    await nextTick(); await tick(5)
    expect(a.ui.toasts.some((t) => t.text.includes('上一局沒能備份'))).toBe(true)
    expect(a.e.hasCharacter).toBe(true)
    a.e.commit({ summary: '睡醒', action: 'rest.sleep' })
    await nextTick(); await tick(5)
    expect(a.ui.toasts.some((t) => t.text.includes('自動存檔沒存進去'))).toBe(true)
  })

  it('前提：睡一覺會存一份自動存檔；沒有主角時不存', async () => {
    const a = await open()
    a.e.commit({ summary: '睡醒', action: 'rest.sleep' })
    await nextTick(); await tick(5)
    expect(has(a.db, 'auto-0', '睡醒')).toBe(true)
    const b = await open({ start: false })
    b.e.commit({ summary: '標題畫面', action: 'rest.sleep' })
    await nextTick(); await tick(5)
    // 上一頁的節流計時器也會寫進這一份假的儲存（同一個程序裡），所以只看自動存檔格
    expect([...b.db.rows.keys()].filter((k) => k.startsWith('auto'))).toEqual([])
  })

  it('前提：走了一步就關分頁（pagehide、切到背景）：立刻寫進最近一局；沒有新的一步時不重寫', async () => {
    const win = new Map<string, () => void>(), doc = new Map<string, () => void>()
    vi.stubGlobal('window', { addEventListener: (k: string, f: () => void) => { win.set(k, f) } })
    const document = { visibilityState: 'visible', addEventListener: (k: string, f: () => void) => { doc.set(k, f) } }
    vi.stubGlobal('document', document)
    const a = await open()
    step(a, '關掉之前'); await nextTick()
    win.get('pagehide')!(); await tick(5)
    expect(has(a.db, 'current', '關掉之前')).toBe(true)
    a.db.rows.delete('current')
    doc.get('visibilitychange')!(); document.visibilityState = 'hidden'; doc.get('visibilitychange')!(); await tick(5)
    expect(a.db.rows.has('current')).toBe(false)
    step(a, '切到背景'); await nextTick()
    doc.get('visibilitychange')!(); await tick(5)
    expect(has(a.db, 'current', '切到背景')).toBe(true)
  })

  it('S5a-25：最近一局寫不進去的警告要有畫面顯示（或說一聲），不是只記在 store 裡', async () => {
    const a = await open()
    a.db.failWrites = true
    step(a, '寫不進去的一步'); await nextTick()
    expect(await a.sv.flushCurrent()).toBe(false)
    expect(a.sv.currentWarning).toMatch(/重新整理會失去/) // 前提：store 有記
    const src = import.meta.glob(['../../src/**/*.vue', '../../src/**/*.ts', '!../../src/**/*.test.ts', '!../../src/stores/saves.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const shown = Object.values(src).some((x) => x.includes('currentWarning'))
    expect(Object.keys(src).length).toBeGreaterThan(100)
    expect(shown || a.ui.toasts.length > 0).toBe(true)
  })

  it('不變式 4468：進度寫不進瀏覽器時畫面上有一條警告，之後寫得進去就不見', async () => {
    const render = async (): Promise<string> => { const app = createSSRApp(SaveWarnBar); app.use(getActivePinia()!); return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '') }
    const a = await open()
    expect(await render()).toBe('')
    a.db.failWrites = true
    step(a, '寫不進去'); await nextTick()
    await a.sv.flushCurrent()
    expect(await render()).toMatch(/data-save-warning[^>]*>[^<]*重新整理會失去/)
    a.db.failWrites = false
    await a.sv.flushCurrent()
    expect(await render()).toBe('')
  })

  it('S5a-3：最後一步寫不進去，玩家照提示刪了別的存檔、有空間了才關分頁：要補寫最後一步', async () => {
    const a = await open()
    step(a, '前一步'); await nextTick(); await a.sv.flushCurrent()
    a.db.failWrites = true
    step(a, '最後一步'); await nextTick()
    expect(await a.sv.flushCurrent()).toBe(false)
    a.db.failWrites = false
    await a.sv.flushCurrent() // 關分頁時呼叫的就是這個
    expect(has(a.db, 'current', '最後一步')).toBe(true)
  })

  it('走一步之後 0.8 秒自己寫進最近一局（節流），中間的幾步只寫一次', async () => {
    const a = await open()
    await tick(900)
    const apply = vi.spyOn(a.db, 'apply')
    step(a, '一'); await nextTick(); step(a, '二'); await nextTick(); step(a, '三')
    await tick(900)
    expect(apply).toHaveBeenCalledTimes(1)
    expect(has(a.db, 'current', '三')).toBe(true)
  })
})

describe('S5a 打包失敗（0kg）', () => {
  const broken = async () => { const a = await open(); step(a, 'x'); vi.spyOn(a.g, 'saveMeta').mockImplementation(() => { throw new Error('打包不起來') }); return a }
  it('前提：快速存檔打包失敗會說原因，並叫玩家改存手動格', async () => {
    const a = await broken()
    expect(await a.sv.quickSaveResult()).toMatchObject({ ok: false, text: expect.stringMatching(/存到手動格/) })
  })
  for (const [what, run] of [
    ['存手動格', (a: P) => a.sv.saveTo(0)], ['自動存檔', async (a: P) => (await a.sv.autosave()) || '沒存成'], ['最近一局', async (a: P) => (await a.sv.saveCurrent()) || a.sv.currentWarning],
  ] as Array<[string, (a: P) => Promise<unknown>]>) it(`S5a-4：${what}打包失敗也要說原因，不是丟出沒人接的錯`, async () => {
    const a = await broken()
    const r = await (async () => run(a))().catch((e: Error) => e)
    expect(r).not.toBeInstanceOf(Error)
    expect(r).toBeTypeOf('string')
  })
})

describe('S5a 讀不進來的檔（UI 第 15 節、第 14 節；0cy、0jc、0lm-a；不變式 4446）', () => {
  it('每一種壞法都回一句原因，兩邊的狀態、復原、疊的包都不動', async () => {
    const a = await open()
    step(a, '現在的局')
    const raw = a.sv.pack('手動').raw
    const bad: Array<[string, string]> = [
      ['空的檔', ''], ['一段字', '你好'], ['null', 'null'], ['數字', '5'], ['陣列', '[]'], ['別的 JSON', '{"format":"cpp-worldpack"}'],
      ['截斷的檔', raw.slice(0, raw.length >> 1)],
      ['比較新的版本', tamper(raw, (b) => { b.version = 99 })], ['版本不是數字', tamper(raw, (b) => { b.version = '1' })],
      ['缺引擎那一份', tamper(raw, (b) => { delete b.engine })], ['缺舊的那一份', tamper(raw, (b) => { delete b.legacy })], ['舊的那一份是 null', tamper(raw, (b) => { b.legacy = null })],
      ['引擎那一份是空字串', tamper(raw, (b) => { b.engine = 5 })],
      ['引擎的格式不對', tamper(raw, (_b, en) => { en.format = 'x' })], ['引擎的版本太新', tamper(raw, (_b, en) => { en.version = 9999 })], ['引擎沒有狀態', tamper(raw, (_b, en) => { delete en.state })],
      ['示意世界', tamper(raw, (b) => { b.meta.world = 'demo' })], ['沒有世界欄', tamper(raw, (b) => { delete b.meta.world })],
      ...['party', 'inventory'].map((k): [string, string] => [`${k} 不是清單`, tamper(raw, (b) => { b.legacy[k] = {} })]),
      ['money 不是物件', tamper(raw, (b) => { b.legacy.money = 5 })], ['money.fav 不是數字', tamper(raw, (b) => { b.legacy.money = { fav: 'x' } })], ['coatClosed 不是布林', tamper(raw, (b) => { b.legacy.coatClosed = 1 })],
    ]
    const st = a.e.state, legacy = JSON.stringify(a.g.serialize()), seq = a.e.loadSeq
    for (const [what, text] of bad) {
      expect(a.sv.loadRaw(text), what).toBeTypeOf('string')
      expect(a.e.state, what).toBe(st)
    }
    expect(JSON.stringify(a.g.serialize())).toBe(legacy)
    expect(a.e.loadSeq).toBe(seq)
    expect(a.e.canUndo).toBe(true)
    // 示意世界的舊格子要先問；同一個世界的不問
    a.sv.slots[0] = { slot: 0, label: '舊', data: bad.find((x) => x[0] === '示意世界')![1] }
    a.sv.slots[1] = { slot: 1, label: '新', data: raw }
    expect(a.sv.worldClash(0)).toEqual({ saved: 'demo', now: 'formal' })
    expect(a.sv.worldClash(1)).toBeNull()
    expect(a.sv.worldClash(2)).toBeNull()
  })

  for (const [what, meta] of [['不見了', undefined], ['是 null', null]] as const) it(`S5a-5：匯入的檔 meta ${what}：要回一句原因或讀進來，不是丟錯（畫面按「讀進來」沒有反應）`, async () => {
    const a = await open()
    const raw = tamper(a.sv.pack('手動').raw, (b) => { if (meta === undefined) delete b.meta; else b.meta = meta })
    expect(() => a.sv.loadRaw(raw)).not.toThrow()
  })

  it('套用到一半出事（舊的那一份套不上）：退回原本的樣子，兩邊都回來', async () => {
    const a = await open()
    const raw = a.sv.pack('手動').raw
    step(a, '現在的局')
    const legacy = a.g.serialize()
    let n = 0
    const real = a.g.hydrate
    vi.spyOn(a.g, 'hydrate').mockImplementation((x) => { if (n++ === 0) throw new Error('壞了'); real(x) })
    expect(a.sv.loadRaw(raw)).toMatch(/退回原本的狀態/)
    expect(lastSummary(a)).toBe('現在的局')
    expect(a.g.serialize()).toEqual(legacy)
  })

  describe('沒有角色的格子（0lm-a：退回原樣並說原因）', () => {
    const empty = async () => (await open({ start: false })).sv.pack('手動').raw
    it('前提：說原因，進行中的局內容不變', async () => {
      const raw = await empty()
      const a = await open()
      step(a, '現在的局')
      expect(a.sv.loadRaw(raw)).toMatch(/沒有角色/)
      expect(lastSummary(a)).toBe('現在的局')
      expect(a.e.hasCharacter).toBe(true)
    })
    it('S5a-6：回退紀錄也要還在', async () => {
      const raw = await empty()
      const a = await open()
      step(a, '現在的局')
      expect(a.e.canUndo).toBe(true)
      a.sv.loadRaw(raw)
      expect(a.e.canUndo).toBe(true)
    })
    /** 背景在寫一段正文時做 mid，之後放開；回傳那一則報告最後的正文 */
    const writing = async (mid: (a: P) => void): Promise<string> => {
      const hold = gate()
      const fake = new FakeProvider()
      const a = await open({ fake })
      ;(fake as unknown as { byTask: Rec }).byTask.narrate = [prose('雨下得很大，霓虹在積水裡碎成一片。', { hold: hold.promise })]
      expect((await a.e.act({ kind: 'free', text: '看看四周' } as never)).status).toBe('applied')
      await vi.waitFor(() => expect(fake.requestsFor('narrate').length).toBe(2))
      await vi.waitFor(() => expect(a.e.liveTexts.length).toBe(1))
      const id = a.e.liveTexts[0]!.report
      mid(a)
      hold.release()
      await a.e.textIdle()
      return a.e.state.reports.find((x) => x.id === id)?.narration?.text ?? '（沒有正文）'
    }
    it('前提：背景正在寫時讀一份壞的檔（驗證就擋下），那一段照樣寫完', async () => {
      expect(await writing((a) => { expect(a.sv.loadRaw('壞的')).toMatch(/不是存檔/) })).toContain('霓虹在積水裡')
    })
    it('S5a-6：背景正在寫的那一段正文要繼續寫完', async () => {
      const raw = await empty()
      expect(await writing((a) => { a.sv.loadRaw(raw) })).toContain('霓虹在積水裡')
    })
  })

  it('S5a-7（S1-5 在畫面的後果）：報告清單裡有 null 的存檔讀進來之後，日誌要畫得出來或一開始就讀不進來', async () => {
    const a = await open()
    const raw = tamper(a.sv.pack('手動').raw, (_b, en) => { en.state.reports.push(null) })
    const err = a.sv.loadRaw(raw)
    if (err === null) expect(() => a.e.log).not.toThrow()
  })
})

describe('S5a 存檔帶的圖（0ek-U：M1、M2）', () => {
  it('還原的三種結果各說一句話；不勾就不還原', async () => {
    const a = await open()
    const img = { key: 'k', mime: 'image/png', data: 'AA==' }
    vi.spyOn(a.e.images, 'inSave').mockReturnValue([img] as never)
    const imp = vi.spyOn(a.e.images, 'importSaved')
    const raw = a.sv.pack('手動').raw
    expect(a.sv.imageCountOf(raw)).toBe(1)
    expect(a.sv.loadRaw(raw)).toBeNull()
    expect(imp).not.toHaveBeenCalled()
    imp.mockResolvedValueOnce({ added: 2 } as never).mockResolvedValueOnce({ added: 0 } as never).mockRejectedValueOnce(new Error('滿了'))
    for (const t of ['還原了 2 張圖', '已經在這個瀏覽器裡了', '圖沒有還原成功']) {
      expect(a.sv.loadRaw(raw, { restoreImages: true })).toBeNull()
      await tick()
      expect(a.ui.toasts.some((x) => x.text.includes(t))).toBe(true)
    }
  })
})

describe('S5a 判定中與背景還在寫時存讀檔（AI_TASKS 2.9 節；UI 第 15 節；不變式 4447）', () => {
  /** 自由行動的判定卡在等 AI */
  async function judging() {
    const hold = gate()
    const fake = new FakeProvider()
    const a = await open({ fake })
    step(a, '出發前'); await a.sv.saveTo(0)
    ;(fake as unknown as { byTask: Rec }).byTask.judge = [(req: AiRequest): FakeReply => ({ ...goodReply(req), hold: hold.promise })]
    const act = a.e.act({ kind: 'free', text: '翻垃圾桶' } as never)
    await vi.waitFor(() => expect(fake.requestsFor('judge').length).toBe(1))
    return { a, fake, hold, act }
  }

  it('判定還在等的時候讀檔：讀進來的局不會多出那一次判定的結果，之後還能玩', async () => {
    const { a, hold, act } = await judging()
    expect(a.sv.loadFrom('slots', 0)).toBeNull()
    const n = a.e.state.reports.length
    hold.release()
    const r = await act
    await a.e.textIdle()
    expect(r.status).not.toBe('applied')
    expect(a.e.state.reports.length).toBe(n)
    expect(a.e.busy).toBe(false)
    expect((await a.e.act({ kind: 'free', text: '再看看' } as never)).status).toBe('applied')
  })

  it('判定還在等的時候開新局：新局不會多出上一局的結果', async () => {
    const { a, hold, act } = await judging()
    const { DRAFT } = await import('./S5a-helper')
    expect(a.e.newGame({ seed: 9, draft: DRAFT as never, packs: [] })).toEqual([])
    const n = a.e.state.reports.length
    hold.release()
    expect((await act).status).not.toBe('applied')
    await a.e.textIdle()
    expect(a.e.state.reports.length).toBe(n)
    expect(a.e.busy).toBe(false)
  })

  it('判定還在等的時候存檔、重新整理再讀：回到按下去之前，沒有卡住的判定', async () => {
    const { a, hold, act } = await judging()
    expect(await a.sv.saveCurrent()).toBe(true)
    const b = await open({ db: a.db, start: false })
    expect(b.sv.loadFrom('current', 0)).toBeNull()
    expect(lastSummary(b)).toBe('出發前')
    expect(b.e.busy).toBe(false)
    hold.release(); await act
  })

  it('正文寫到一半存檔、重新整理再讀：那一則報告還在，沒有寫好的字，也不會永遠顯示「正在寫」', async () => {
    const hold = gate()
    const fake = new FakeProvider()
    const a = await open({ fake })
    ;(fake as unknown as { byTask: Rec }).byTask.narrate = [prose('雨下得很大。', { hold: hold.promise })]
    await a.e.act({ kind: 'free', text: '看看四周' } as never)
    await vi.waitFor(() => expect(a.e.liveTexts.length).toBeGreaterThan(0))
    const id = a.e.liveTexts[0]!.report
    await a.sv.saveTo(0)
    const b = await open({ db: a.db, start: false })
    expect(b.sv.loadFrom('slots', 0)).toBeNull()
    expect(b.e.state.reports.some((x) => x.id === id)).toBe(true)
    expect(b.e.liveTexts).toEqual([])
    hold.release()
  })
})
