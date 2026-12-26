// v0.1.7 F18（dev/work/fix-v017-waves.md；使用者 2026-12-26）：欠繳滿 4 週不自動簽伊甸契約，改由回收員上門、玩家自己選。讀正式內容包。不變式 4920。
// 一：滿 4 週結帳不簽，那一次結帳後回收員一定來（在家、在街上都來；手上有事就等做完），而且不和一般討債同一週；二：三個選項都有用，金額是真的欠款；
// 三：身上有管理級契約的不再來要簽；四：欠繳滿 2 週起每個週一一件討債，只擲一次（W015 的另一半：帶 debt 的不能一起丟掉）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, Effect, Report } from '../../src'
import { Game, clone, effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import { readBills } from '../../src/features/bills'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { readHome } from '../../src/features/home/model'
import { breathDraft } from '../../src/features/rest'
import { arrive } from '../../src/features/world'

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

const RECOVERY = 'hm_door_eden_recovery'
const DEBT = 1234
const MONDAY = (week: number): number => (7 * week) * 1440 + 6 * 60
const now = (g: Game): number => g.state.time.day * 1440 + g.state.time.hour * 60 + g.state.time.minute
const total = (g: Game): number => { const b = readBills(g.state); return b.arrears + b.debts.reduce((n, d) => n + d.principal, 0) }
const mine = (g: Game): Rec | null => (g.state.ext.contract as Rec | undefined)?.mine ?? null
const openId = (g: Game): string | null => eventView(g.k, g.state)?.event ?? null

/** 沒有錢、欠著 overdue 週（一筆伊甸的債），房租那一處也欠一樣多週。 */
function broke(g: Game, overdue: number, homeWeeks = overdue): void {
  const h = readHome(g.state)
  h.bases[h.main!]!.arrears = homeWeeks
  sys(g, [
    { op: 'ext', key: 'home', value: h },
    { op: 'ext', key: 'bills', value: { ...readBills(g.state), overdue, debts: [{ id: 'd1', to: 'eden', principal: DEBT, rate: 0.05, pay: 'cred' }] } },
    { op: 'cred', delta: -g.state.money.cred }, { op: 'cash', delta: -g.state.money.cash },
  ] as never)
}
/** 把開著的事件視窗收掉（結果另外套）。 */
const shut = (g: Game): void => { const { open: _open, ...rest } = g.state.ext.director as Rec; sys(g, [{ op: 'ext', key: 'director', value: rest }] as never, 'event') }
/** 走到第 n 個週一 06:30（途中跳出來的事先處理掉），回傳跨過週一那一次提交之後多出來的報告。 */
function toMonday(g: Game, week: number): Report[] {
  while (now(g) < MONDAY(week) - 60) { sys(g, [{ op: 'time', minutes: Math.min(720, MONDAY(week) - 60 - now(g)) }]); clearEvents(g) }
  const n = g.state.reports.length
  sys(g, [{ op: 'time', minutes: MONDAY(week) + 30 - now(g) }])
  return g.state.reports.slice(n)
}
const pick = (g: Game, text: RegExp): void => { g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options.find((o) => text.test(o.text))!.id)) }
const outcome = (g: Game, id: string, band: string): void => {
  const o = C.event!.find((e) => e.id === RECOVERY)!.options.find((x: Rec) => x.id === id)
  const fx = (o.outcomes[band] as Rec[]).filter((x) => x.kind !== 'fight')
  const r = g.k.effects.resolve(fx as Effect[], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  sys(g, r.changes)
}

describe('不變式 4920：F18：欠繳滿 4 週，回收員上門，玩家自己選', () => {
  it('在家、在街上：結帳不簽；同一次就跳出回收員，選項寫真的欠款；不和一般討債同一週', () => {
    for (const where of ['home', 'street']) {
      const g = formal()
      if (where === 'street') { sys(g, arrive(g.k, g.state, 'b_hive_atrium').changes); clearEvents(g) }
      broke(g, 3)
      const rs = toMonday(g, 1)
      expect(readBills(g.state).overdue, where).toBe(4)
      expect(mine(g), where).toBeNull()
      expect(openId(g), where).toBe(RECOVERY)
      expect(eventView(g.k, g.state)!.options[0]!.text, where).toContain(String(total(g)))
      expect(total(g), where).toBeGreaterThan(DEBT)
      expect(rs.flatMap((r) => r.triggers ?? []).filter((t) => (t.where as Rec | undefined)?.debt), where).toEqual([])
    }
  })

  it('簽字：契約的債是真的欠款，帳單的欠款與債銷掉、欠繳歸零、欠債鎖住的解開；下一個週一不再來', () => {
    const g = formal()
    broke(g, 3)
    toMonday(g, 1)
    const owed = total(g)
    pick(g, /^簽字/)
    expect(mine(g)).toMatchObject({ type: 'debt', debt: owed, holder: { faction: 'eden' } })
    expect(mine(g)!.queue).toHaveLength(1)
    expect(readBills(g.state)).toMatchObject({ overdue: 0, arrears: 0, debts: [] })
    expect(g.state.flags.bill_overdue).toBeUndefined()
    expect(g.state.flags.bill_step).toBeUndefined()
    clearEvents(g)
    broke(g, 5)
    toMonday(g, 2)
    expect(openId(g)).not.toBe(RECOVERY)
    expect(readBills(g.state).overdue).toBe(6)
  })

  it('拖延、逃走：欠款還在、沒有契約；還是沒付清的話下個週一再來', () => {
    for (const [id, band] of [['o2', 'success'], ['o2', 'fail'], ['o3', 'success'], ['o3', 'fail']] as const) {
      const g = formal()
      broke(g, 3)
      toMonday(g, 1)
      const owed = total(g)
      const eden = (): number => g.state.meters.hostility?.eden ?? 0
      const before = eden()
      // 選了之後的結果照內容套（成敗都看），視窗收掉
      shut(g)
      outcome(g, id, band)
      expect(mine(g), id).toBeNull()
      expect(total(g), id).toBe(owed)
      expect(eden() - before, `${id} ${band}`).toBe(id === 'o2' && band === 'success' ? 0 : id === 'o3' && band === 'fail' ? 0 : 5)
      toMonday(g, 2)
      expect(openId(g), `${id} ${band}`).toBe(RECOVERY)
    }
  })

  it('那一刻有別的事件開著：先不插進來；過了延後的六小時也不會不見，坐下來喘口氣（或回家、睡一覺）就來', () => {
    const g = formal()
    broke(g, 3)
    while (now(g) < MONDAY(1) - 60) { sys(g, [{ op: 'time', minutes: Math.min(720, MONDAY(1) - 60 - now(g)) }]); clearEvents(g) }
    g.launch('event', { event: 'hm_door_rent_drone' })
    expect(openId(g)).toBe('hm_door_rent_drone')
    sys(g, [{ op: 'time', minutes: 90 }], 'event')
    expect(readBills(g.state).overdue).toBe(4)
    expect(openId(g)).toBe('hm_door_rent_drone')
    sys(g, [{ op: 'time', minutes: 600 }], 'event')
    if (openId(g) === 'hm_door_rent_drone') shut(g)
    if (openId(g) !== RECOVERY) g.commit(breathDraft(g.k, g.state))
    expect(openId(g)).toBe(RECOVERY)
  })
})

describe('不變式 4920：F18：每個週一的討債', () => {
  it('房租欠滿 2 週起連過三個週一（滿 4 週之前與身上有契約時），每個週一各來一件，而且只有一件', () => {
    for (const bound of [false, true]) {
      const g = formal()
      broke(g, 1)
      if (bound) {
        const r = g.k.effects.resolve([{ kind: 'contract_sign', holder: 'eden', type: 'debt', debt: 500 }] as Effect[], effectCtx(g.k, g.state, { source: 'builtin' }))
        sys(g, r.changes)
      }
      const came: Array<string | null> = []
      for (const week of [1, 2, 3]) {
        const rs = toMonday(g, week)
        came.push(openId(g))
        expect(rs.filter((r) => r.action === 'event.open')).toHaveLength(1)
        // 欠繳週數壓在 2：看的是每個週一都來，不走到第 4 週
        clearEvents(g)
        sys(g, [{ op: 'ext', key: 'bills', value: { ...readBills(g.state), overdue: 1 } }] as never)
      }
      for (const id of came) expect(['hm_door_collector', 'hm_door_collector_offer']).toContain(id)
    }
  })

  it('週一前六小時內家裡剛出過事、同一刻又有人來搜：討債照樣在那一天來', () => {
    const g = formal()
    broke(g, 1)
    const h = readHome(g.state)
    h.bases[h.main!]!.exposed_to = ['rouge']
    sys(g, [{ op: 'ext', key: 'home', value: h }, { op: 'meter', kind: 'hostility', key: 'rouge', delta: 90 }] as never)
    for (const week of [1, 2, 3]) {
      while (now(g) < MONDAY(week) - 60) { sys(g, [{ op: 'time', minutes: Math.min(720, MONDAY(week) - 60 - now(g)) }]); while (openId(g)) shut(g) }
      toMonday(g, week)
      const came: string[] = []
      for (let i = 0; i < 6; i++) {
        for (let id = openId(g); id !== null; id = openId(g)) { came.push(id); shut(g) }
        sys(g, [{ op: 'time', minutes: 45 }])
      }
      expect(came.filter((id) => id.startsWith('hm_door_collector')), `第 ${week} 個週一：${came.join('、')}`).toHaveLength(1)
      while (openId(g)) shut(g)
      sys(g, [{ op: 'ext', key: 'bills', value: { ...readBills(g.state), overdue: 1 } }] as never)
    }
  })
})
