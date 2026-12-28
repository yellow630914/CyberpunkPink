// v0.1.7 F26：欠租滿四週（正常過週、不擺欠繳週數）回收員真的來；寬限的那一週不歸零；補繳就還清；舊存檔對齊；
// 討債的人與開打的對手一致；住處被鎖的那一覺寫明原因；夥伴的起始裝備舊存檔補發。讀正式內容包。不變式 4964～4967、4972。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, Report } from '../../src'
import { Game, clone, effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import { billPreview, billsPending, debtRows, readBills, repayDebt } from '../../src/features/bills'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { eventView } from '../../src/features/director'
import { payArrearsDraft } from '../../src/features/home'
import { readHome } from '../../src/features/home/model'
import { sleepDraft } from '../../src/features/rest'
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
const put = (g: Game, changes: Change[], more: Rec = {}): void => { g.commit({ kind: 'system', action: 'system.test', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' }, ...more } as never) }
const openId = (g: Game): string | null => eventView(g.k, g.state)?.event ?? null
const shut = (g: Game): void => { const { open: _open, ...rest } = g.state.ext.director as Rec; put(g, [{ op: 'ext', key: 'director', value: rest }] as never, { kind: 'event', action: 'event.test' }) }
const calm = (g: Game): void => { for (let i = 0; i < 20 && openId(g); i++) shut(g) }
function formal(seed = 11): Game {
  const g = newFormal()
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  calm(g)
  put(g, arrive(g.k, g.state, 'b_hive_tower4', 'F1').changes)
  calm(g)
  return g
}
const load = (from: Game): Game => { const to = newFormal(); expect(to.load(from.save('manual', 't'))).toBeNull(); return to }
const now = (g: Game): number => g.state.time.day * 1440 + g.state.time.hour * 60 + g.state.time.minute
const broke = (g: Game): void => put(g, [{ op: 'cred', delta: -g.state.money.cred }, { op: 'cash', delta: -g.state.money.cash }] as never)
/** 沒有錢，照平常過到第 w 個週一早上；回傳那一次的結算與那一天早上來的事件。 */
function monday(g: Game, w: number): { bill: Report; came: string[] } {
  const at = 7 * w * 1440 + 6 * 60
  const came: string[] = []
  const pass = (to: number): void => {
    while (now(g) < to) {
      broke(g)
      put(g, [{ op: 'time', minutes: Math.min(360, to - now(g)) }] as never)
      for (let id = openId(g); id !== null; id = openId(g)) { if (now(g) >= at) came.push(id); shut(g) }
    }
  }
  pass(at - 60); pass(at + 60)
  return { bill: [...g.state.reports].reverse().find((r) => r.action === 'bill.settle')!, came }
}
const home = (g: Game): { arrears: number; locked: boolean } => { const h = readHome(g.state); return h.bases[h.main!]! }
/** 談成寬限（討債的「大成功」、回收員的「拖延」）：事件用的同一個效果。 */
const grace = (g: Game, days = 7): void => {
  const r = g.k.effects.resolve([{ kind: 'grace', item: 'rent', days } as never], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  put(g, r.changes)
}
/** 一句話裡寫到的週數（去掉開頭的「第 N 週帳單」）。 */
const weeksIn = (text: string): string[] => [...new Set([...text.replace(/第 \d+ 週帳單/, '').matchAll(/(\d+) 週/g)].map((m) => m[1]!))]
const RECOVERY = 'hm_door_eden_recovery'
const isDebt = (id: string): boolean => id.startsWith('hm_door_collector')

describe('不變式 4964：F26：欠繳週數只有一個，還清才歸零', () => {
  it('正常過四個週一都沒錢：第四個週一回收員來；每一句只有一個週數，帳單、備忘、住處都一樣', () => {
    const g = formal()
    for (let w = 1; w <= 4; w++) {
      const { bill, came } = monday(g, w)
      expect(readBills(g.state).overdue, `第 ${w} 週`).toBe(w)
      expect(home(g).arrears).toBe(w)
      expect(g.state.flags.bill_overdue).toBe(w)
      expect(weeksIn(bill.outcome.summary)).toEqual([String(w)])
      expect(billPreview(g.k, g.state).overdue).toBe(w)
      expect(billsPending(g.k, g.state).find((p) => p.id === 'bills:overdue')!.title).toBe(`帳單欠繳 ${w} 週`)
      expect(came.includes(RECOVERY), `第 ${w} 週：${came.join()}`).toBe(w === 4)
      expect(came.some(isDebt), `第 ${w} 週：${came.join()}`).toBe(w === 2 || w === 3)
    }
  })

  it('中間談成寬限的那一週：不加也不歸零、不併債；之後照著數，欠到第四週回收員來', () => {
    const g = formal()
    monday(g, 1); monday(g, 2)
    grace(g)
    const held = monday(g, 3)
    expect(readBills(g.state)).toMatchObject({ overdue: 2, debts: [] })
    expect(home(g).arrears).toBe(2)
    expect(weeksIn(held.bill.outcome.summary)).toEqual(['2'])
    expect(monday(g, 4).came).not.toContain(RECOVERY)
    expect(readBills(g.state).overdue).toBe(3)
    const last = monday(g, 5)
    expect(readBills(g.state).overdue).toBe(4)
    expect(home(g).arrears).toBe(4)
    expect(last.came).toContain(RECOVERY)
  })

  it('補繳就是還清：欠繳立刻歸零，備忘與旗標一起拿掉；再欠從 1 算起', () => {
    const g = formal()
    monday(g, 1); monday(g, 2)
    put(g, [{ op: 'cash', delta: 5000 }, { op: 'cred', delta: 5000 }] as never)
    g.commit(payArrearsDraft(g.k, g.state))
    expect(readBills(g.state)).toMatchObject({ overdue: 0, arrears: 0 })
    expect(home(g)).toMatchObject({ arrears: 0, locked: false })
    expect(g.state.flags.bill_overdue).toBeUndefined()
    expect(billsPending(g.k, g.state).some((p) => p.id === 'bills:overdue')).toBe(false)
    monday(g, 3)
    expect(readBills(g.state).overdue).toBe(1)
  })

  it('第三週欠款併成債之後補繳：那筆債一起扣掉，不收兩次；事件給的債不動', () => {
    const g = formal()
    for (const w of [1, 2, 3]) monday(g, w)
    expect(readBills(g.state).debts).toMatchObject([{ merged: true }])
    put(g, [{ op: 'bills.debt', to: 'rouge', principal: 700, rate: 0.05, pay: 'cash' }, { op: 'cash', delta: 9000 }, { op: 'cred', delta: 9000 }] as never)
    const before = readBills(g.state).debts[0]!.principal
    const paid = g.state.money.cash + g.state.money.cred
    const d = payArrearsDraft(g.k, g.state)
    g.commit(d)
    const left = before - (paid - g.state.money.cash - g.state.money.cred)
    expect(readBills(g.state).debts.map((x) => [x.to, x.principal])).toEqual([...(left > 0 ? [['eden', left]] : []), ['rouge', 700]])
  })

  it('舊存檔（帳單 2 週、住處 4 週）：讀進來對齊成 4 週，下一次結算回收員就來；玩家停付的不算欠', () => {
    const g = formal()
    monday(g, 1)
    const h = readHome(g.state)
    h.bases[h.main!]!.arrears = 4
    put(g, [{ op: 'ext', key: 'home', value: h }, { op: 'ext', key: 'bills', value: { ...readBills(g.state), overdue: 2 } }] as never)
    const l = load(g)
    expect(readBills(l.state).overdue).toBe(4)
    expect(l.state.flags).toMatchObject({ bill_overdue: 4, bill_step: 'contract' })
    calm(l)
    expect(monday(l, 2).came).toContain(RECOVERY)
    put(g, [{ op: 'ext', key: 'bills', value: { ...readBills(g.state), overdue: 0, stopped: ['rent'] } }] as never)
    expect(readBills(load(g).state).overdue).toBe(0)
  })

  it('沒有鎖著的義體：第一週與簽字都不寫「沒有符合的……」', () => {
    const g = formal()
    expect(JSON.stringify(monday(g, 1).bill)).not.toContain('沒有符合')
    const r = g.k.effects.resolve([{ kind: 'debt_contract' } as never], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    expect(r.lines.join('')).toContain('都寫進了契約')
    expect(r.lines.join('')).not.toContain('沒有符合')
  })
})

it('不變式 4965：F26：討債的人寫明是緋櫻銀行的，嚇走失敗打的就是門口那兩個人', () => {
  const e = C.event!.find((x) => x.id === 'hm_door_collector')!
  expect(e.text).toContain('緋櫻銀行')
  const o = e.options.find((x: Rec) => x.text === '嚇走他')
  expect(o.outcomes.success).toEqual([{ kind: 'hostility', key: 'hizakura', amount: 5 }])
  const g = formal()
  g.startBattle({ mode: 'meat', grade: 2, allies: [{ from: 'actor', id: g.state.pc }], foes: o.outcomes.fail[0].foes } as never)
  expect(Object.values(g.battle!.units).filter((u) => u.side === 'foe').map((u) => u.name)).toEqual(['收數的', '堂口打仔'])
})

it('不變式 4966：F26：住處被鎖，站在門口睡的那一覺寫明家進不去；沒鎖的不寫', () => {
  const g = formal()
  monday(g, 1); monday(g, 2)
  expect(home(g).locked).toBe(true)
  expect(() => sleepDraft(g.k, g.state)).toThrow('門鎖被換掉了')
  const locked = sleepDraft(g.k, g.state, { spot: 'wild' }).outcome
  expect(locked.result).toBe('wild')
  expect(locked.summary).toMatch(/^自己的住處「.+」門鎖被換掉了，你進不去，只能露宿。/)
  expect(locked.summary).not.toContain('在露宿')
  expect(sleepDraft(g.k, formal().state, { spot: 'wild' }).outcome.summary).not.toContain('門鎖')
})

it('不變式 4967：F26：招募進來的零有槍，現實戰會開；舊存檔裡從沒拿過起始裝備的夥伴讀檔補一次，補過不再補', () => {
  const g = formal()
  const add = g.k.effects.resolve([{ kind: 'roster_add', who: 'npc_zero' } as never], effectCtx(g.k, g.state, { source: 'builtin' }))
  put(g, add.changes, { kind: 'event', action: 'event.test' })
  put(g, [], { kind: 'social', action: 'npc_recruit', args: { target: 'npc_zero' }, outcome: { result: 'success', summary: '（測試：談成）' } })
  const guns = (x: Game): string[] => x.k.battle.loadoutOf(x.state, 'npc_zero', 'meat').weapons.map((w) => w.name)
  expect(guns(g)).toEqual(['通用手槍框 初版'])
  g.startBattle({ mode: 'meat', grade: 2, cover: 'medium', allies: [{ from: 'actor', id: g.state.pc }, { from: 'actor', id: 'npc_zero' }], foes: [{ from: 'enemy', id: 'en_rouge_thug' }] } as never)
  const said = new Set<string>()
  for (let i = 0; i < 40 && !g.battle?.result; i++) {
    g.battleNext({ anyone: true })
    for (const r of g.state.reports) for (const b of r.timeline) said.add(b.text)
  }
  expect([...said].some((t) => /^零 用通用手槍框 初版射擊/.test(t))).toBe(true)

  // 舊存檔：在名冊上、沒有 kit_given、手上空的
  const old = formal()
  put(old, add.changes, { kind: 'event', action: 'event.test' })
  put(old, [], { kind: 'social', action: 'npc_recruit', args: { target: 'npc_zero' }, outcome: { result: 'success', summary: '（測試：談成）' } })
  put(old, [{ op: 'gear.slot', id: 'npc_zero', group: 'carry', slot: 'side', item: null }, { op: 'flag', key: 'kit_given:npc_zero', value: null }] as never)
  expect(guns(old)).toEqual([])
  const l = load(old)
  expect(guns(l)).toEqual(['通用手槍框 初版'])
  const again = load(l)
  expect(again.state.inventory.length).toBe(l.state.inventory.length)
})

describe('不變式 4972：帳單的債可以一次還清本金，同一筆錢不付兩次', () => {
  const rich = (g: Game, n = 50_000): void => put(g, [{ op: 'cash', delta: n }, { op: 'cred', delta: n }] as never)
  const debt = (g: Game, amount: number, to = 'eden'): void => put(g, [{ op: 'bills.debt', to, principal: amount, rate: 0.05, pay: to === 'rouge' ? 'cash' : 'cred' }] as never)

  it('事件給的債：照它收的錢種扣掉本金，利息那一列不見；別筆不動、欠繳不動；再還一次不成立', () => {
    const g = formal()
    monday(g, 1)
    debt(g, 2000); debt(g, 300, 'rouge')
    const [a, b] = debtRows(g.k, g.state)
    expect(a).toMatchObject({ principal: 2000, pay: 'cred' })
    expect(a!.block).toContain('還清要 2,000（帳戶）')
    expect(() => repayDebt(g.k, g.state, a!.id)).toThrow()
    rich(g)
    const before = { ...g.state.money }
    g.commit(repayDebt(g.k, g.state, a!.id))
    expect([before.cred - g.state.money.cred, before.cash - g.state.money.cash]).toEqual([2000, 0])
    expect(billPreview(g.k, g.state).lines.map((l) => l.id)).not.toContain(a!.line)
    expect(debtRows(g.k, g.state).map((x) => x.id)).toEqual([b!.id])
    expect(readBills(g.state).overdue).toBe(1)
    expect(() => repayDebt(g.k, g.state, a!.id)).toThrow('這筆債已經不在了')
    g.commit(repayDebt(g.k, g.state, b!.id))
    expect(before.cash - g.state.money.cash).toBe(300)
  })

  it('併進來的房租：要先補繳，補繳扣本金；全部付出去的錢剛好是欠的', () => {
    const g = formal()
    monday(g, 1); monday(g, 2); monday(g, 3)
    const owed = readBills(g.state).debts[0]!.principal
    rich(g)
    expect(debtRows(g.k, g.state)[0]!.block).toContain('先補繳')
    const before = g.state.money.cred + g.state.money.cash
    g.commit(payArrearsDraft(g.k, g.state))
    const left = debtRows(g.k, g.state)[0]
    if (left) {
      expect(left.block).toBeNull()
      g.commit(repayDebt(g.k, g.state, left.id))
    }
    expect(before - g.state.money.cred - g.state.money.cash).toBe(owed)
    expect(readBills(g.state)).toMatchObject({ overdue: 0, arrears: 0, debts: [] })
  })

  it('欠的不是房租：還清事件的債不算還清欠繳；併進來的那筆還完才歸零、旗標拿掉', () => {
    const g = formal()
    debt(g, 100)
    put(g, [{ op: 'ext', key: 'bills', value: { ...readBills(g.state), overdue: 3, debts: [...readBills(g.state).debts, { id: 'd99', to: 'eden', principal: 700, rate: 0.05, pay: 'cred', merged: true }] } }, { op: 'flag', key: 'bill_overdue', value: 3 }, { op: 'flag', key: 'bill_step', value: 'debt' }] as never)
    rich(g)
    const [a, m] = debtRows(g.k, g.state)
    g.commit(repayDebt(g.k, g.state, a!.id))
    expect(readBills(g.state).overdue).toBe(3)
    g.commit(repayDebt(g.k, g.state, m!.id))
    expect(readBills(g.state).overdue).toBe(0)
    expect([g.state.flags.bill_overdue, g.state.flags.bill_step]).toEqual([undefined, undefined])
  })
})
