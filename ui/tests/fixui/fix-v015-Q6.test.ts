// v0.1.5 Q6（dev/work/fix-v015.md）：只走了路停下來才存「最近一局」（停 1.2 秒、最久 5 秒）；走路以外的變動照舊 0.8 秒內存、正文立刻存；
// 切到背景、關頁、換頁、匯出、手動與快速存檔之前先把還沒存的走路存進去。每一條會觸發存檔的路都走一遍。不變式待編號。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Report } from '@engine/src'
import { END_TURN } from '@engine/src'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { walkOnly } from '../../src/lib/walkOnly'
import { memorySaveStorage, setSaveStorage } from '../../src/lib/saveStore'
import { useEngine } from '../../src/stores/engine'
import { flushOnLeave, useSaves } from '../../src/stores/saves'
import { DRAFT, setup, type Eng } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

let db = memorySaveStorage()
beforeEach(() => { db = memorySaveStorage(); setSaveStorage(db); vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); setSaveStorage() })
/** 讓排好的寫入做完，但不讓任何一個計時器的時間過去 */
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); await nextTick(); for (let i = 0; i < 30; i++) await Promise.resolve() }
const pass = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await settle() }
const ORDER = ['east', 'south', 'west', 'north'] as const

type S = ReturnType<typeof useSaves>
interface World { e: Eng; s: S; writes: () => number; saved: () => unknown; walk: () => void; fail: (on: boolean) => void }
async function watchSaves(e: Eng): Promise<World> {
  e.setAi({ useAi: false })
  const s = useSaves()
  await s.whenReady
  e.commit({ summary: '開始', action: 'ui.test', changes: [] } as never)
  await pass(6000)
  let n = 0
  let broken = false
  const apply = db.apply.bind(db)
  db.apply = async (ops) => { if (broken) throw new Error('存不了'); if (ops.some((o) => 'put' in o && o.put.id === 'current')) n++; return apply(ops) }
  const walk = (): void => {
    const g = e.world.grid()!
    const d = ORDER.find((x) => g.moves[x] === null)!
    expect(e.world.walk(d)).toEqual({ ok: true })
  }
  const saved = (): unknown => JSON.parse(JSON.parse(db.rows.get('current')!.data).engine).state
  return { e, s, writes: () => n, saved, walk, fail: (on) => { broken = on } }
}
/** 正式世界開一局，站在街上 */
async function formal(): Promise<World> {
  setActivePinia(createPinia())
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT as never })).toEqual([])
  return watchSaves(e)
}
const now = (x: World): unknown => JSON.parse(JSON.stringify(x.e.state))

describe('只走了路', () => {
  it('走一步不存；停下來 1.2 秒才存，存的是最後站的地方', async () => {
    const x = await formal()
    for (let i = 0; i < 3; i++) { x.walk(); await pass(400) }
    await pass(799)
    expect(x.writes()).toBe(0)
    await pass(1)
    expect(x.writes()).toBe(1)
    expect(x.saved()).toEqual(now(x))
    await pass(10_000)
    expect(x.writes()).toBe(1)
  })
  it('一直走不停：從第一步起最久 5 秒存一次，沒存的走路不會更久', async () => {
    const x = await formal()
    let oldest: number | null = null
    let worst = 0
    for (let t = 0; t < 14_000; t += 250) {
      const n = x.writes()
      x.walk(); await settle()
      oldest ??= t
      await pass(250)
      if (x.writes() > n) oldest = null
      else worst = Math.max(worst, t + 250 - oldest)
    }
    expect(worst).toBeLessThanOrEqual(5000)
    expect(x.writes()).toBe(2)
  })
  it('被擋下的一步不算走路以外的變動，也不會把上一段走路往後拖過 5 秒', async () => {
    const x = await formal()
    const n = x.e.beyondWalk
    x.walk(); await settle()
    expect(x.e.beyondWalk).toBe(n)
    const g = x.e.world.grid()!
    const wall = ORDER.find((d) => g.moves[d] !== null)
    for (let t = 0; t < 5000; t += 500) { expect(x.e.world.walk(wall ?? [-1, -1]).ok).toBe(false); await pass(500) }
    expect(x.e.beyondWalk).toBe(n)
    expect(x.writes()).toBe(1)
    expect(x.saved()).toEqual(now(x))
  })
})

/** 走一步（還沒存）→ 做這件事 → 0.8 秒內存進去，連同前面那一步 */
async function savedSoon(x: World, act: () => unknown, walk = true): Promise<void> {
  if (walk && x.e.world.grid() && ORDER.some((d) => x.e.world.grid()!.moves[d] === null)) { x.walk(); await settle() }
  const n = x.writes()
  const b = x.e.beyondWalk
  const p = act()
  await pass(0)
  await p
  await settle()
  expect(x.e.beyondWalk).toBeGreaterThan(b)
  await pass(800)
  expect(x.writes()).toBeGreaterThan(n)
  expect(x.saved()).toEqual(now(x))
}

describe('走路以外的變動照舊 0.8 秒內存', () => {
  const ok = async (p: Promise<{ status: string; reason?: string }>) => { const r = await p; expect(r.reason ?? null).toBeNull(); expect(r.status).toBe('applied') }
  it('出家門、接任務、換街區、進店、出店、走進店門、買東西、睡覺、時間過去、回退、讀檔', async () => {
    const x = await formal()
    const { e } = x
    const raw = x.s.pack('手動').raw
    await settle()
    await savedSoon(x, () => ok(e.home.exit()), false)
    expect(e.quest.intro()).not.toBeNull()
    await savedSoon(x, () => ok(e.quest.acceptIntro()), false)
    // 開場進行中不能亂走：讀回出門之前的那一份再繼續
    await savedSoon(x, () => expect(x.s.loadRaw(raw)).toBeNull(), false)
    await savedSoon(x, () => ok(e.world.arrive('b_hive_atrium')))
    const door = e.world.view().facilities.find((f) => f.marker === 'F8')!.at!
    await savedSoon(x, () => { expect(e.world.walk(door)).toEqual({ ok: true }); expect(e.world.view().room).not.toBeNull() })
    await savedSoon(x, () => ok(e.world.leave()), false)
    await savedSoon(x, () => ok(e.world.enter()), false)
    await savedSoon(x, () => ok(e.world.leave()), false)
    const SHOP = 's_hive_atrium_f3'
    const row = e.trade.view(SHOP)!.shelf.find((r) => r.pay.cash === null && r.left > 0)!
    await savedSoon(x, () => ok(e.trade.checkout(SHOP, { buy: [{ item: row.item, qty: 1 }], pay: 'cash' })))
    await savedSoon(x, () => ok(e.rest.sleep('wild')))
    await savedSoon(x, () => e.commit({ summary: '過了一小時', action: 'ui.test', changes: [{ op: 'time', minutes: 60 }] } as never))
    await savedSoon(x, () => e.undo())
    await savedSoon(x, () => expect(x.s.loadRaw(raw)).toBeNull())
  })
  it('碰上事件、選一個選項', async () => {
    const x = await formal()
    const { e } = x
    const walk = ['b_hive_tower4', 'b_hive_east', 'b_hive_west', 'b_hive_rooftop', 'b_hive_atrium']
    for (let i = 0; e.event.view() === null && i < 120; i++) {
      if (i % 5 === 4) e.commit({ summary: '時間過去', action: 'ui.test', changes: [{ op: 'time', minutes: 180 }] } as never)
      await pass(5000)
      const n = x.writes()
      await e.world.arrive(walk[i % walk.length]!); await pass(800)
      expect(x.writes()).toBeGreaterThan(n)
      expect(x.saved()).toEqual(now(x))
    }
    await savedSoon(x, () => ok(e.event.choose(e.event.view()!.options[0]!.id)), false)
  })
  it('談委託、接委託、進副本、副本裡的選擇、戰鬥開打與每一手', async () => {
    const { e } = setup()
    const x = await watchSaves(e)
    await savedSoon(x, () => ok(e.fixer.haggle({ id: 'of_ui_a', fixer: 'fx_ui' })))
    await savedSoon(x, () => ok(e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')))
    await savedSoon(x, () => ok(e.fixer.go('of_ui_a')))
    await savedSoon(x, () => ok(e.commission.chooseFace('meat')))
    await savedSoon(x, () => ok(e.commission.chooseBranch('assault')))
    await savedSoon(x, () => { e.startBattle(BATTLE_SETUPS.encounter()); expect(e.inBattle).toBe(true) }, false)
    await savedSoon(x, () => (e.battleOptions()?.waiting === 'ai' ? e.battleNext() : e.battleAct({ action: END_TURN })), false)
  })
  it('走過去之後立刻接著走：照那一件事的 0.8 秒，不會因為又走了路往後延', async () => {
    const x = await formal()
    x.e.commit({ summary: '撿到錢', action: 'ui.test', changes: [{ op: 'cash', delta: 5 }] } as never); await settle()
    for (let i = 0; i < 4; i++) { await pass(199); x.walk(); await settle() }
    expect(x.writes()).toBe(0)
    await pass(4)
    expect(x.writes()).toBe(1)
    expect(x.saved()).toEqual(now(x))
    // 都存進去了：沒有剩下的計時器再寫一次
    await pass(10_000)
    expect(x.writes()).toBe(1)
  })
  it('正文剛寫好：前面還有沒存的走路也立刻存，一次就好', async () => {
    const x = await formal()
    x.e.commit({ summary: '看了一眼', action: 'ui.test', changes: [] } as never); await pass(800)
    const id = x.e.state.reports.at(-1)!.id
    const n = x.writes()
    x.walk(); await settle()
    expect(x.writes()).toBe(n)
    expect(x.e.commit({ summary: '寫回', action: 'ui.test', changes: [{ op: 'narration', report: id, text: '雨停了。' }] } as never)).toBeNull(); await settle()
    expect(x.writes()).toBe(n + 1)
    expect(x.saved()).toEqual(now(x))
    await pass(10_000)
    expect(x.writes()).toBe(n + 1)
  })
})

describe('離開或另外存檔之前，先把還沒存的走路存進去', () => {
  async function walked(): Promise<World> { const x = await formal(); x.walk(); await settle(); expect(x.writes()).toBe(0); return x }
  const landed = (x: World): void => { expect(x.writes()).toBe(1); expect(x.saved()).toEqual(now(x)) }
  it.each(['pagehide', 'visibilitychange'])('%s', async (kind) => {
    const win = new EventTarget()
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
    vi.stubGlobal('window', win); vi.stubGlobal('document', doc)
    const x = await walked()
    if (kind === 'pagehide') win.dispatchEvent(new Event('pagehide'))
    else { doc.dispatchEvent(new Event('visibilitychange')); await settle(); expect(x.writes()).toBe(0); doc.visibilityState = 'hidden'; doc.dispatchEvent(new Event('visibilitychange')) }
    await settle()
    landed(x)
  })
  it('換全頁', async () => {
    const x = await walked()
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
    flushOnLeave(router)
    await router.push('/title'); await settle()
    landed(x)
  })
  it('匯出：打包出來的和存進去的是同一局', async () => {
    const x = await walked()
    const out = JSON.parse(JSON.parse(x.s.pack('手動').raw).engine).state; await settle()
    landed(x)
    expect(out).toEqual(x.saved())
  })
  it('手動格與快速格：存檔的那一格和最近一局都是現在這一刻', async () => {
    const x = await walked()
    const p = x.s.saveTo(0); await settle()
    expect(await p).toBeNull()
    landed(x)
    expect(JSON.parse(JSON.parse(x.s.slots[0]!.data).engine).state).toEqual(now(x))
    x.walk(); await settle()
    const q = x.s.quickSaveResult(); await settle()
    expect((await q).ok).toBe(true)
    expect(x.writes()).toBe(2)
    expect(x.saved()).toEqual(now(x))
    expect(JSON.parse(JSON.parse(x.s.quick!.data).engine).state).toEqual(now(x))
  })
  it('開新局：備份進自動格的是最後走到的地方', async () => {
    const x = await walked()
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
    flushOnLeave(router)
    const last = now(x)
    await router.push('/title'); await settle()
    expect(x.e.newGame({ seed: 9, draft: DRAFT as never })).toEqual([]); await pass(2000)
    expect(JSON.parse(JSON.parse(x.s.autos[0]!.data).engine).state).toEqual(last)
  })
  it('寫失敗的走路還是沒存：下一次離開頁面再寫', async () => {
    const x = await walked()
    x.fail(true)
    await pass(1200)
    expect(x.s.currentWarning).not.toBeNull()
    x.fail(false)
    void x.s.flushCurrent(); await settle()
    landed(x)
    expect(x.s.currentWarning).toBeNull()
  })
})

describe('walkOnly：哪些提交算「只走了路」', () => {
  const move = (o: Partial<Report> = {}): Report => ({ action: 'grid.move', changes: [{ op: 'map.at' }, { op: 'time', minutes: 1 }, { op: 'world.steps' }, { op: 'map.sheet' }, { op: 'location' }], ...o }) as never
  it.each([
    ['走一步', [move()], true],
    ['一次走幾格', [move(), move()], true],
    ['沒有報告（說不準）', [], false],
    ['走路碰到別的事（另有一份報告）', [move(), move({ action: 'world.enter' })], false],
    ['走路動到旗標', [move({ changes: [{ op: 'flag', key: 'x', value: true }] as never })], false],
    ['走路花了錢', [move({ changes: [{ op: 'cash', delta: -1 }] as never })], false],
    ['走路開出戰鬥', [move({ launch: [{ kind: 'battle' }] as never })], false],
    ['走路帶著要寫的字', [move({ texts: [{}] as never })], false],
    ['走路帶著正文', [move({ narration: { text: '字' } as never })], false],
  ])('%s', (_n, reports, want) => { expect(walkOnly(reports as Report[])).toBe(want) })
})
