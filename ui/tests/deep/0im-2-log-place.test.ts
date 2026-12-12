// 0im ②：日誌每一則的地點在牆外寫牆外地名（使用者 2026-12-11；dev/adr/0116；dev/work/0im-2.md）。
// 引擎在報告上帶 location.label（掛點 report.where），畫面的 placeName 有它就只寫它；寫法和狀態列（lib/netPlace.ts 的 netPlaceOf）一樣。
// 不變式 3254：見 dev/work/0im-2.md 第三節。強角色存檔（0s 做的，engine/tests/fixtures/deep-sea/）讀進畫面，引擎用真的正式包。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { useSaves } from '../../src/stores/saves'
import { archiveRows } from '../../src/lib/engineView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 280_000 })

const fixture = (f: string): string => readFileSync(fileURLToPath(new URL(`../../../engine/tests/fixtures/deep-sea/${f}`, import.meta.url)), 'utf8')
function load(name: string) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.pickWorld('formal')
  expect(useSaves().loadRaw(fixture(name))).toBeNull()
  return { e, g: useGame() }
}
/** 這一步之後新多的日誌（log 是新的在前） */
const since = (e: ReturnType<typeof useEngine>, n: number) => e.log.slice(0, e.log.length - n)

beforeEach(() => setActivePinia(createPinia()))

describe('不變式 3254：日誌的地點在牆外寫牆外地名，和狀態列寫同一個地方', () => {
  it('深海的海域裡：這一步的日誌寫「深海 · 鏡潮・海域的中心」（做之前狀態列的地點），不寫潛入點', async () => {
    const { e, g } = load('strong-sink100.json')
    const bar = g.placeLabel
    expect(bar).toBe('深海 · 鏡潮・海域的中心')
    const n = e.log.length
    expect((await e.net.use('pass')).status).toBe('applied')
    const fresh = since(e, n)
    expect(fresh.length).toBeGreaterThan(0)
    for (const row of fresh) {
      expect(row.place).toBe(bar)
      expect(row.place).not.toMatch(/鯨落|老攤|內海/)
    }
  })

  it('三選一「往更深處」走進無燈海：之後在群落裡的日誌寫「深海 · 無燈海」，和狀態列一樣', async () => {
    const { e, g } = load('strong-sink100.json')
    await e.net.use('pass')
    expect(g.placeLabel).toBe('深海 · 鏡潮')
    await e.deep.use('deep.deeper')
    expect(g.placeLabel).toBe('深海 · 無燈海')
    const n = e.log.length
    // 群落的「不想走了」：選「找一個熟的居民送你到出口」，人還在無燈海
    const ev = e.event.view()
    expect(ev?.event).toBe('wa_col_stay')
    expect((await e.event.choose('o2')).status).toBe('applied')
    const fresh = since(e, n)
    expect(fresh.length).toBeGreaterThan(0)
    for (const row of fresh) expect(row.place).toBe('深海 · 無燈海')
  })

  it('暗礁：開始過礁那一則還在潛入點；過礁中的一段寫「暗礁 · 通路」，和狀態列一樣', async () => {
    const { e, g } = load('strong-normal.json')
    const access = g.placeLabel
    expect(access).toMatch(/老攤/)
    const n0 = e.log.length
    expect(e.reef.start()).toBeNull()
    for (const row of since(e, n0)) expect(row.place).not.toMatch(/暗礁/)
    expect(g.placeLabel).toBe('暗礁 · 通路')
    const n1 = e.log.length
    expect((await e.reef.leg({ actor: e.state.pc!, attr: 'interface' })).status).toBe('applied')
    const fresh = since(e, n1)
    expect(fresh.length).toBeGreaterThan(0)
    expect(fresh.at(-1)!.place).toBe('暗礁 · 通路')
  })

  it('placeName：報告帶 label 只寫它；沒有 label 照舊把區、街區、設施的 id 換成名字；封存的紀錄同一條規則', () => {
    const { e } = load('strong-normal.json')
    const loc = { ...e.state.location }
    expect(e.placeName({ ...loc, label: ['深海', '鏡潮・海域的中心'] })).toBe('深海 · 鏡潮・海域的中心')
    expect(e.placeName(loc)).toMatch(/鯨落/)
    expect(e.placeName({ ...loc, label: [] })).toBe(e.placeName(loc))
    const entry = { id: 'r1', kind: 'netrun' as const, time: { start: e.state.time, end: e.state.time }, location: { ...loc, label: ['暗礁', '回程'] }, summary: '過礁。' }
    expect(archiveRows([entry], e.placeName)[0]!.place).toBe('暗礁 · 回程')
  })
})
