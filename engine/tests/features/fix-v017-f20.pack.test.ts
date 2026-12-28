// v0.1.7 F20（dev/work/decisions：docs/log/DECISIONS.md 2026-12-26「勢力上門接上」）：每週一的勢力上門真的來。讀正式內容包。不變式 4921。
// 一：敵對 100 連過幾個週一會來，敵對 30 不來；二：討債、回收員來的那一週不擲；有人來搜的那一次不疊；
// 三：hm_door_corp_talk、hm_door_visit 的每個選項在有住處（沒曝光、曝光）、有店面三種情況都走得完，文字和效果一致。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, Report } from '../../src'
import { Game, clone } from '../../src'
import { allFeatures } from '../../src/features'
import { readBills } from '../../src/features/bills'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { ownShopHere } from '../../src/features/home/shop'
import { readHome } from '../../src/features/home/model'

vi.setConfig({ testTimeout: 280_000 })

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const favor = (g.k.content.get('origin', 'hive') as unknown as Rec).favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}
/** 進門的事件：選最後一個沒鎖的（不離開要地的那種）。 */
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options.filter((x) => !x.locked).at(-1)!.id))
}
function formal(seed = 11): Game {
  const g = newFormal()
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
const sys = (g: Game, changes: Change[], kind: 'system' | 'event' = 'system'): void => { g.commit({ kind, action: `${kind}.test`, location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' } }) }


const VISITS = ['hm_door_corp_talk', 'hm_door_visit']
const CORPS = C.event!.find((e) => e.id === 'hm_door_corp_talk')!.where.visit as string[]
const GANGS = C.event!.find((e) => e.id === 'hm_door_visit')!.where.visit as string[]
const MONDAY = (week: number): number => (7 * week) * 1440 + 6 * 60
const now = (g: Game): number => g.state.time.day * 1440 + g.state.time.hour * 60 + g.state.time.minute
const openId = (g: Game): string | null => eventView(g.k, g.state)?.event ?? null
const hos = (g: Game, f: string): number => g.state.meters.hostility?.[f] ?? 0
const setHos = (g: Game, f: string, v: number): void => sys(g, [{ op: 'meter', kind: 'hostility', key: f, set: v }] as never, 'event')
/** 把開著的事件視窗收掉（不套結果）。 */
const shut = (g: Game): void => { const { open: _open, ...rest } = g.state.ext.director as Rec; sys(g, [{ op: 'ext', key: 'director', value: rest }] as never, 'event') }
const clearAll = (g: Game): void => { for (let i = 0; i < 20 && openId(g); i++) shut(g) }
const rich = (g: Game): void => sys(g, [{ op: 'cred', delta: 50_000 }, { op: 'cash', delta: 5_000 }] as never)
/** 走到第 n 個週一前一小時。 */
function before(g: Game, week: number): void {
  while (now(g) < MONDAY(week) - 60) { sys(g, [{ op: 'time', minutes: Math.min(720, MONDAY(week) - 60 - now(g)) }]); clearAll(g) }
}
/** 跨過第 n 個週一，回傳那一次與之後五小時跳出來的事件（收一件、看一件）。 */
function monday(g: Game, week: number): string[] {
  before(g, week)
  const came: string[] = []
  sys(g, [{ op: 'time', minutes: 90 }])
  for (let i = 0; i < 6; i++) {
    for (let id = openId(g); id !== null; id = openId(g)) { came.push(id); shut(g) }
    sys(g, [{ op: 'time', minutes: 45 }])
  }
  for (let id = openId(g); id !== null; id = openId(g)) { came.push(id); shut(g) }
  return came
}
const visitsOf = (ids: string[]): string[] => ids.filter((id) => VISITS.includes(id))
const expose = (g: Game, f: string): void => { const h = readHome(g.state); h.bases[h.main!]!.exposed_to = [f]; sys(g, [{ op: 'ext', key: 'home', value: h }] as never) }
/** 房租欠 n 週、沒有錢。 */
function broke(g: Game, home: number, bills: number): void {
  const h = readHome(g.state)
  h.bases[h.main!]!.arrears = home
  sys(g, [{ op: 'ext', key: 'home', value: h }, { op: 'ext', key: 'bills', value: { ...readBills(g.state), overdue: bills } }, { op: 'cred', delta: -g.state.money.cred }, { op: 'cash', delta: -g.state.money.cash }] as never)
}
const noBills = (g: Game): Report[] => g.state.reports.filter((r) => r.action === 'home.weekly' && /找上門/.test(r.outcome.summary))

describe('不變式 4921：F20：勢力上門接上', () => {
  it('敵對 100 連過六個週一：多半會來（一週最多一件，是那個勢力的那一件）；敵對 30 一次也不來', () => {
    for (const [f, id] of [['hizakura', VISITS[0]], ['rouge', VISITS[1]]] as const) {
      const g = formal(); rich(g)
      let n = 0
      for (let w = 1; w <= 6; w++) {
        setHos(g, f, 100)
        const said = noBills(g).length
        const v = visitsOf(monday(g, w))
        expect(v.length).toBeLessThanOrEqual(1)
        if (v.length > 0) expect(v).toEqual([id])
        // 報告說有人找上門的那一週，事件真的來；沒說就沒來
        expect(noBills(g).length - said, `${f} 第 ${w} 週`).toBe(v.length)
        n += v.length
      }
      expect(n, f).toBeGreaterThanOrEqual(3)
      const calm = formal(); rich(calm)
      for (let w = 1; w <= 6; w++) { setHos(calm, f, 30); expect(visitsOf(monday(calm, w)), f).toEqual([]) }
    }
  })

  it('前六小時家裡剛出過事：擲中的照樣來', () => {
    const g = formal(); rich(g); let n = 0
    for (let w = 1; w <= 4; w++) {
      setHos(g, 'rouge', 100)
      before(g, w)
      const d = g.state.ext.director as Rec
      sys(g, [{ op: 'ext', key: 'director', value: { ...d, scopes: { ...d.scopes, home: { until: MONDAY(w) + 300, day: 7 * w, count: 1 } } } }] as never, 'event')
      n += visitsOf(monday(g, w)).length
      expect(noBills(g)).toHaveLength(n)
    }
    expect(n).toBeGreaterThan(0)
  })

  it('討債來的那一週、回收員來的那一週：不擲上門，報告也不說有人找上門', () => {
    for (const [home, bills, want] of [[2, 1, /^hm_door_collector/], [3, 3, /^hm_door_eden_recovery$/]] as const) {
      const g = formal()
      for (let w = 1; w <= 4; w++) {
        setHos(g, 'rouge', 100)
        broke(g, home, bills)
        const came = monday(g, w)
        expect(came.filter((x) => want.test(x)), came.join('、')).toHaveLength(1)
        expect(visitsOf(came)).toEqual([])
      }
      expect(noBills(g)).toEqual([])
    }
  })

  it('曝光時有人來搜的那一次（同一次結算、或已經排著）：上門不疊上去', () => {
    const g = formal(); rich(g)
    let raids = 0
    let visits = 0
    for (let w = 1; w <= 6; w++) {
      setHos(g, 'rouge', 100); expose(g, 'rouge')
      const came = monday(g, w)
      const r = came.filter((x) => x === 'hm_door_raid').length
      const v = visitsOf(came).length
      expect(r + v, came.join('、')).toBeLessThanOrEqual(1)
      raids += r; visits += v
    }
    expect(raids + visits).toBeGreaterThanOrEqual(5)
    expect(raids).toBeGreaterThan(0)
    const q = formal(); rich(q)
    setHos(q, 'rouge', 100)
    before(q, 1)
    const d = q.state.ext.director as Rec
    sys(q, [{ op: 'ext', key: 'director', value: { ...d, deferred: [{ event: 'hm_door_raid', scope: 'home', trigger: 'home', from: MONDAY(1) - 60, until: MONDAY(1) + 300 }] } }] as never, 'event')
    clearAll(q)
    expect(visitsOf(monday(q, 1))).toEqual([])
  })
})

/** 三種情況：住處沒曝光、住處曝光、住處開了店（人就在店裡）。 */
const PLACES = ['quiet', 'exposed', 'shop'] as const
function stage(place: (typeof PLACES)[number], f: string): Game {
  const g = formal(); rich(g)
  setHos(g, f, 70)
  if (place === 'exposed') expose(g, f)
  if (place === 'shop') {
    const h = readHome(g.state)
    const b = h.bases[h.main!]! as Rec
    b.store = { kind: 'clinic', opened: 0, week: { minutes: 0 }, stage: 0, minutes_total: 0 }
    sys(g, [{ op: 'ext', key: 'home', value: h }] as never)
    expect(ownShopHere(g.k, g.state)).not.toBeNull()
  }
  clearAll(g)
  // 真的那一條路：帶 visit 的 weekly
  g.commit({ kind: 'system', action: 'system.test', location: clone(g.state.location), party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '週一' }, triggers: [{ point: 'weekly', where: { visit: f, base: readHome(g.state).main!, ...(place === 'shop' ? { at_shop: true } : {}) } }] })
  return g
}
const choose = (g: Game, i: number): Report[] => { const n = g.state.reports.length; g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options[i]!.id)); return g.state.reports.slice(n) }

describe('不變式 4921：F20：兩件上門事件的每個選項走得完', () => {
  it('企業（三種情況、十二家）：聽他說＝一件不給錢的指名委託，做完才減 30；拒絕 +5；錄音成功有素材、失敗 +5', () => {
    for (const place of PLACES) {
      const picks = place === 'quiet' ? CORPS : CORPS.slice(0, 2)
      for (const f of picks) {
        const g = stage(place, f)
        expect(openId(g), `${place} ${f}`).toBe(VISITS[0])
        choose(g, 0)
        const p = (g.state.ext.fixer as Rec).pushed as Rec[]
        expect(p, `${place} ${f}`).toHaveLength(1)
        expect(p[0]!.offer.reward).toBe(0)
        expect(p[0]!.on_done).toEqual([{ kind: 'hostility', key: f, amount: -30 }])
        expect(hos(g, f)).toBe(70)
        expect(openId(g)).toBeNull()
      }
      const no = stage(place, 'hizakura'); choose(no, 1)
      expect(hos(no, 'hizakura')).toBe(75)
      const seen = new Set<string>()
      for (let c = 0; c < 40 && seen.size < 2; c++) {
        const g = stage(place, 'hizakura'); g.state.rng.cursor = c
        const n = JSON.stringify(g.state.ext).split('"scandal"').length
        choose(g, 2)
        const got = JSON.stringify(g.state.ext).split('"scandal"').length > n
        seen.add(got ? 'ok' : 'fail')
        expect(hos(g, 'hizakura')).toBe(got ? 70 : 75)
        expect(openId(g)).toBeNull()
      }
      expect([...seen].sort(), place).toEqual(['fail', 'ok'])
    }
  })

  it('其餘勢力（三種情況、十七個）：談判 ∓3、塞 100、關燈兩小時或少一樣東西、開打真的開得起來', () => {
    for (const place of PLACES) {
      for (const f of place === 'quiet' ? GANGS : GANGS.slice(0, 2)) {
        const g = stage(place, f)
        expect(openId(g), `${place} ${f}`).toBe(VISITS[1])
        expect(eventView(g.k, g.state)!.text, f).not.toContain('$')
        expect(eventView(g.k, g.state)!.options.map((o) => o.locked ?? null)).toEqual([null, null, null, null])
        choose(g, 3)
        expect(g.k.activity.active(g.state).map((a) => a.kind), `${place} ${f}`).toContain('battle')
      }
      const pay = stage(place, 'rouge'); const cash = pay.state.money.cash
      choose(pay, 1)
      expect([pay.state.money.cash - cash, hos(pay, 'rouge')]).toEqual([-100, 68])
      for (const opt of [0, 2]) {
        const seen = new Set<string>()
        for (let c = 0; c < 40 && seen.size < 2; c++) {
          const g = stage(place, 'rouge'); g.state.rng.cursor = c
          const t = now(g)
          const rs = choose(g, opt)
          expect(openId(g)).toBeNull()
          if (opt === 0) { const d = hos(g, 'rouge') - 70; expect([-3, 3]).toContain(d); seen.add(String(d)) } else {
            const waited = now(g) - t >= 120
            seen.add(String(waited))
            if (!waited) expect(rs.map((r) => r.outcome.summary).join('')).toMatch(/拿走|擋/)
          }
        }
        expect(seen.size, `${place} ${opt}`).toBe(2)
      }
    }
  })
})
