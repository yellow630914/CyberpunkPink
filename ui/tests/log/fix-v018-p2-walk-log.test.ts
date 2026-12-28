// v0.1.8 P2（越玩越慢，介面那一半）。不變式 5081～5083：
// 1. 只走了路的一步，日誌、每一則的正文狀態、錄影對到哪一則都不重算（同一份物件、讀它們的畫面不重跑）。
// 2. 走路以外的事一律照現在的狀態：收回、重寫、寫作中、寫好的正文在走路途中回來、關掉 AI、走路途中插進來的事件、讀檔、回退、開新局、匯入世界包、切繁簡。
//    畫面上那一份和「現在從頭算一次」的一樣。
// 3. 走一格，隊上每個人的被動效果最多從頭算一次（小隊、素材、潛入分開問、共用一份）；街上站著誰只排一次（標記用同一份）。
//
// 測試環境沒有 DOM：「畫面」是一個 computed，讀的東西和 LogView 一樣；對照的是同一個 store 現在直接問的答案（logEntry、textInfo 每次都現算）。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { computed, effectScope, watchEffect } from 'vue'
import { FakeProvider, resultsOf } from '@engine/src'
import type { AiRequest, FakeReply, Feature, ReportDraft } from '@engine/src'
import { GridRegistry } from '@engine/src/core/grid/registry'
import { PassiveRegistry } from '@engine/src/core/rules/passive'
import { applyUiLanguage } from '../../src/i18n/uiScript'
import { logHidden } from '../../src/lib/engineView'
import { useEngine } from '../../src/stores/engine'
import { DRAFT, PACK } from '../commission/fixtures'
import type { Eng } from '../commission/fixtures'
import { FElement, FText, installFakeDom } from '../i18n/fakeDom'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 60_000 })
beforeEach(() => { setActivePinia(createPinia()); vi.restoreAllMocks() })

type Rec = Record<string, any>
const ORDER = ['east', 'south', 'west', 'north'] as const
const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms) })
const gate = () => { let release!: () => void; const promise = new Promise<void>((r) => { release = r }); return { promise, release } }
const PROSE = '雨下得很大，霓虹在積水裡碎成一片一片的粉色。'
const prose = (text: string, extra: Partial<FakeReply> = {}) => (req: AiRequest): FakeReply => ({ text: `${text}\n<covered>${resultsOf(req).map((_, i) => i + 1).join(',')}</covered>`, ...extra })

/** 日誌的一列畫出來要的東西（LogView 讀的）：字、正文的狀態、即時正文、錄影各讀各的（一樣漏了換，不會被另一樣順便帶到）。 */
const screenOf = (e: Eng): { value: Rec[] } => {
  const info = computed(() => new Map(e.log.map((x) => [x.id, e.textInfo(x.id)])))
  const live = computed(() => new Map(e.log.map((x) => [x.id, e.liveOf(x.id)])))
  const rec = computed(() => e.media.byReport())
  return { get value() { return e.log.map((x) => ({ ...x, info: info.value.get(x.id), live: live.value.get(x.id), rec: rec.value[x.id] ?? null })) } }
}
/** 同一份狀態從頭算一次。 */
const fresh = (e: Eng): Rec[] => {
  const rec: Record<string, Rec[]> = {}
  for (const r of Object.values((((e.state.ext.media as Rec | undefined)?.records ?? {}) as Record<string, Rec>))) if (r.source.report) (rec[r.source.report] ??= []).push({ id: r.id, got: r.by !== null })
  return e.state.reports.filter((r) => !logHidden(r)).map((r) => ({ ...e.logEntry(r), info: e.textInfo(r.id), live: e.liveOf(r.id), rec: rec[r.id] ?? null })).reverse()
}
/** 走一格（能走的第一個方向）；確定真的只是走路、站的地方真的變了。 */
function walk(e: Eng): void {
  const was = JSON.stringify(e.state.maps.at)
  const moves = e.world.grid()!.moves
  expect(e.world.walk(ORDER.find((d) => moves[d] === null)!)).toEqual({ ok: true })
  expect(JSON.stringify(e.state.maps.at)).not.toBe(was)
}
const note = (e: Eng, summary: string, changes: Rec[] = []): string => { expect(e.commit({ summary, action: 'ui.test', changes } as never)).toBeNull(); return e.state.reports.at(-1)!.id }

/** 測試街（5×3）上站好的一局，AI 用假服務商；step 是「走路時要不要插進一件事」。 */
async function street(provider?: FakeProvider): Promise<{ e: Eng; screen: { value: Rec[] }; interrupt: { on: boolean } }> {
  const interrupt = { on: false }
  const feature: Feature = {
    id: 'p2_interrupt',
    install(k) {
      k.hooks.on('report.after', 'p2_interrupt', ({ report }) => {
        if (!interrupt.on || report.action !== 'grid.move') return
        interrupt.on = false
        return [{ kind: 'event', action: 'test.bump', location: {}, party: [], timeline: [], changes: [{ op: 'cash', delta: -5 }], outcome: { result: 'ok', summary: '有人撞了你一下。' } } as ReportDraft]
      })
    },
  }
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testFeatures: [feature], ...(provider ? { testProvider: provider } : {}) })
  expect(e.createCharacter(DRAFT)).toEqual([])
  // 走到街上那一步不寫正文：假服務商排好的回覆留給測試自己的那一句
  e.setAi({ useAi: false })
  const there = await e.world.arrive('b_ui')
  expect(there.reason ?? null).toBeNull()
  e.setAi({ useAi: !!provider })
  const screen = screenOf(e)
  expect(screen.value).toEqual(fresh(e))
  return { e, screen, interrupt }
}

describe('只走了路：日誌不重算（不變式 5081）', () => {
  it('走十格：日誌、錄影對照是同一份，讀它們與正文狀態的畫面一次都沒重跑；走路以外的事一次就換', async () => {
    const { e, screen } = await street()
    const id = note(e, '打了一場', [])
    expect(e.commit({ summary: '錄到了', action: 'ui.test', changes: [{ op: 'media.add', record: { at: 10, label: '那一場', source: { kind: 'battle', ref: 'b', report: id }, by: null, grade: 0, type: 'daily', involves: { factions: [], people: [] }, marks: [], pov: { kind: 'self_pov' }, event: 'b', exclusive: false } }] } as never)).toBeNull()
    expect(e.media.byReport()[id]).toHaveLength(1)
    let runs = 0
    const scope = effectScope()
    scope.run(() => { watchEffect(() => { void screen.value; runs++ }, { flush: 'sync' }) })
    // 錄影對照第一次算的時候讀過整份狀態：走第一格之後才安靜
    walk(e)
    runs = 0
    const [log, rec] = [e.log, e.media.byReport()]
    for (let i = 0; i < 10; i++) walk(e)
    expect(e.log).toBe(log)
    expect(e.media.byReport()).toBe(rec)
    expect(runs).toBe(0)
    note(e, '看了一眼')
    expect(runs).toBeGreaterThan(0)
    expect(screen.value).toEqual(fresh(e))
    expect(e.log[0]!.summary).toBe('看了一眼')
    scope.stop()
  })
})

describe('走路以外的事：日誌照現在的狀態（不變式 5082）', () => {
  it('走路途中插進來的事件：同一步就在日誌上', async () => {
    const { e, screen, interrupt } = await street()
    walk(e)
    interrupt.on = true
    walk(e)
    expect(screen.value[0]).toMatchObject({ summary: '有人撞了你一下。' })
    expect(screen.value).toEqual(fresh(e))
    walk(e)
    expect(screen.value).toEqual(fresh(e))
  })

  it('寫作中、寫好的正文在走路途中回來', async () => {
    const hold = gate()
    const { e, screen } = await street(new FakeProvider({ byTask: { narrate: [prose(PROSE, { hold: hold.promise })] } }))
    const r = await e.act({ kind: 'free', text: '我問老闆今天有沒有貨' })
    const id = r.reports[0]!.id
    const row = (): Rec => screen.value.find((x) => x.id === id)!
    expect(row().info).toMatchObject({ status: 'writing' })
    for (let i = 0; i < 4; i++) { walk(e); await wait(30); expect(screen.value).toEqual(fresh(e)) }
    expect(row().live).toMatchObject({ status: 'writing' })
    hold.release()
    // 回來的那一刻正在走：走到寫好為止，每一步都對
    await vi.waitFor(() => { walk(e); expect(screen.value).toEqual(fresh(e)); expect(row().info).toMatchObject({ status: 'written' }) }, { interval: 5 })
    expect(row().prose.join('')).toContain('霓虹在積水裡')
    expect(row().live).toBeNull()
    walk(e)
    expect(screen.value).toEqual(fresh(e))
  })

  it('沒寫成、停掉、重寫：每一種狀態走路前後都對', async () => {
    const hold = gate()
    const hold2 = gate()
    const { e, screen } = await street(new FakeProvider({ byTask: { narrate: [prose(PROSE, { hold: hold.promise }), prose('第二版：巷子裡只有你一個人。', { hold: hold2.promise })] } }))
    const id = (await e.act({ kind: 'free', text: '我問老闆今天有沒有貨' })).reports[0]!.id
    const row = (): Rec => screen.value.find((x) => x.id === id)!
    const steady = async (status: string): Promise<void> => {
      await vi.waitFor(() => { walk(e); expect(row().info).toMatchObject({ status }) }, { interval: 20 })
      expect(screen.value).toEqual(fresh(e))
    }
    await steady('writing')
    expect(e.stopText(id)).toBe(true)
    await steady('missing')
    expect(e.rewriteText(id)).toBeNull()
    await steady('writing')
    hold.release(); hold2.release()
    await steady('written')
    expect(row().prose.join('')).toContain('巷子裡只有你一個人')
  })

  it('寫作中關掉 AI、馬上走路：不會停在「寫作中」；引擎通知過的變動，走路不會吞掉', async () => {
    const hold = gate()
    const { e, screen } = await street(new FakeProvider({ byTask: { narrate: [prose(PROSE, { hold: hold.promise })] } }))
    const id = (await e.act({ kind: 'free', text: '我問老闆今天有沒有貨' })).reports[0]!.id
    expect(screen.value.find((x) => x.id === id)!.info).toMatchObject({ status: 'writing' })
    e.setAi({ useAi: false })
    walk(e)
    expect(e.textInfo(id)!.status).not.toBe('writing')
    expect(screen.value).toEqual(fresh(e))
    hold.release()
    await e.textIdle()
    walk(e)
    expect(screen.value).toEqual(fresh(e))
    // 沒有在寫的了：走路留著同一份；引擎又通知一次（還沒抄過來就走了）就換
    const was = e.liveTexts
    walk(e)
    expect(e.liveTexts).toBe(was)
    e.setAi({ useAi: false })
    walk(e)
    expect(e.liveTexts).not.toBe(was)
  })

  it('回退、讀檔、收回（回到快照）、開新局：走過路之後做，日誌是那一刻的', async () => {
    const { e, screen } = await street()
    note(e, '撿到錢', [{ op: 'cash', delta: 5 }])
    walk(e)
    const raw = e.save()
    note(e, '又撿到錢', [{ op: 'cash', delta: 5 }])
    walk(e); walk(e)
    const has = (summary: string): Rec | undefined => screen.value.find((x) => x.summary === summary)
    expect(has('又撿到錢')).toBeTruthy()
    expect(e.undo()).toBe(true)
    expect(has('又撿到錢')).toBeUndefined()
    expect(screen.value).toEqual(fresh(e))
    note(e, '第三次', [{ op: 'cash', delta: 5 }])
    walk(e)
    expect(e.rewind(raw, '這一段被收回了。')).toBeNull()
    expect(has('第三次')).toMatchObject({ retracted: true })
    expect(screen.value).toEqual(fresh(e))
    walk(e)
    expect(e.load(raw)).toBeNull()
    expect(has('第三次')).toBeUndefined()
    expect(screen.value).toEqual(fresh(e))
    walk(e)
    e.newGame({ seed: 9, testContent: [PACK] })
    expect(has('撿到錢')).toBeUndefined()
    expect(screen.value).toEqual(fresh(e))
  })

  it('匯入世界包：走過路之後換包，日誌上的物品名與地名馬上是新包的', () => {
    const pack = (name: string, version: number): Rec => ({
      format: 'cpp-worldpack', id: 'p2_pack', name: 'P2', version, role: 'player',
      content: { item: [{ id: 'it_p2', name, category: 'consumable', desc: '一把扳手。', grade: 1, price: 10, legal: 'free', size: 0, trade_category: 'food', tags: ['food'] }] },
    })
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT as never, packs: [pack('舊扳手', 1)] } as never)).toEqual([])
    e.setAi({ useAi: false })
    const screen = screenOf(e)
    note(e, '撿到東西', [{ op: 'item', id: 'it_p2', qty: 1 }])
    walk(e)
    expect(JSON.stringify(screen.value[0])).toContain('舊扳手')
    expect(e.usePacks([pack('新扳手', 2)])).toBeNull()
    expect(JSON.stringify(screen.value)).toContain('新扳手')
    expect(JSON.stringify(screen.value)).not.toContain('舊扳手')
    expect(screen.value).toEqual(fresh(e))
    walk(e)
    expect(screen.value).toEqual(fresh(e))
  })

  it('切繁簡：畫面上的字在顯示時轉，走路不重畫也不會變回去；切回繁體是原文', async () => {
    const { e, screen } = await street()
    note(e, '買了一張車票')
    const dom = installFakeDom()
    try {
      const cell = new FText(String(screen.value[0]!.summary))
      const el = new FElement('p')
      el.append(cell)
      dom.body.append(el)
      applyUiLanguage('zh-Hans')
      expect(cell.nodeValue).toBe('买了一张车票')
      walk(e); walk(e)
      // 走路之後日誌還是同一份：畫面不會重寫這個字
      expect(cell.nodeValue).toBe('买了一张车票')
      expect(screen.value[0]!.summary).toBe('買了一張車票')
      applyUiLanguage('zh-Hant')
      expect(cell.nodeValue).toBe('買了一張車票')
    } finally { applyUiLanguage('zh-Hant'); dom.restore() }
  })
})

describe('走一格：隊上的人與街上的人各算一次（不變式 5083）', () => {
  const formal = (): Eng => { const e = useEngine(); expect(e.newGame({ seed: 5, draft: DRAFT as never })).toEqual([]); e.setAi({ useAi: false }); return e }
  /** 主畫面每一格都問的 */
  const main = (e: Eng): unknown[] => [e.partyRows(), e.media.view(), e.dive.view(), e.world.grid(), e.quest.markerSet()]

  it('小隊、素材、潛入分開問：每個人從頭算一次；和各自重新算的一樣', () => {
    const e = formal()
    walk(e)
    const spy = vi.spyOn(PassiveRegistry.prototype as unknown as { compute: (...a: unknown[]) => unknown }, 'compute')
    const got = [e.partyRows(), e.media.view(), e.dive.view()]
    const who = spy.mock.calls.filter((c) => c[2] === 0).map((c) => c[1])
    expect(who.length).toBeGreaterThan(0)
    expect(who.length).toBe(new Set(who).size)
    // 換一份內容一樣的狀態、反過來問：答案一樣（先問誰不影響）
    e.world.walk([-1, -1])
    expect([e.dive.view(), e.media.view(), e.partyRows()].reverse()).toEqual(got)
  })

  it('格子圖、標記一起問：街上站著誰只排一次', () => {
    const e = formal()
    walk(e)
    const spy = vi.spyOn(GridRegistry.prototype, 'peopleProviders')
    main(e)
    expect(spy.mock.calls.length).toBe(1)
  })
})
