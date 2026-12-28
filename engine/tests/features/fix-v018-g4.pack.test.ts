// v0.1.8 G4：授權費補繳與還債只付一次；簽了債務契約就不再另外補繳；寬限至少撐過下一次週一結帳；電梯事件的抵抗結果寫進紀錄；
// 「你沒有甲板」「沒有裝武器構裝」後面接哪裡買；讀檔修復寫成誰的東西；做完委託認識的人有所在。讀正式內容包。不變式 4980～4986。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, GameState, Report } from '../../src'
import { Game, clone, effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import { currentLines, debtRows, readBills, repayDebt } from '../../src/features/bills'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CyberPiece } from '../../src/features/cyberware'
import { cyberOf, payLockDraft } from '../../src/features/cyberware'
import { eventView } from '../../src/features/director'
import { payArrearsDraft } from '../../src/features/home'
import { readHome } from '../../src/features/home/model'
import { npcOf } from '../../src/features/npcs'
import { playBlock } from '../../src/features/quest/nodes'
import { arrive } from '../../src/features/world'
import { whereNowView } from '../../src/shell/whereabouts'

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
const put = (g: Game, changes: Rec[], more: Rec = {}): Report[] => g.commit({ kind: 'system', action: 'system.test', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' }, ...more } as never)
const openId = (g: Game): string | null => eventView(g.k, g.state)?.event ?? null
const shut = (g: Game): void => { const { open: _open, ...rest } = g.state.ext.director as Rec; put(g, [{ op: 'ext', key: 'director', value: rest }], { kind: 'event', action: 'event.test' }) }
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
const broke = (g: Game): void => { put(g, [{ op: 'cred', delta: -g.state.money.cred }, { op: 'cash', delta: -g.state.money.cash }]) }
const rich = (g: Game, n = 50_000): void => { put(g, [{ op: 'cash', delta: n }, { op: 'cred', delta: n }]) }
const wallet = (g: Game): number => g.state.money.cash + g.state.money.cred
/** 過到某一刻；poor 是每一步都把錢拿光。 */
function pass(g: Game, to: number, poor = true): void {
  while (now(g) < to) {
    if (poor) broke(g)
    put(g, [{ op: 'time', minutes: Math.min(360, to - now(g)) }])
    calm(g)
  }
}
const mondayAt = (w: number): number => 7 * w * 1440 + 6 * 60
/** 沒有錢，過第 w 個週一早上。 */
const monday = (g: Game, w: number, poor = true): Report => { pass(g, mondayAt(w) + 60, poor); return [...g.state.reports].reverse().find((r) => r.action === 'bill.settle')! }
const home = (g: Game): Rec => { const h = readHome(g.state); return h.bases[h.main!]! }
const fx = (g: Game, list: Rec[]): Rec => { const r = g.k.effects.resolve(list as never, effectCtx(g.k, g.state, { source: 'builtin' })); expect(r.errors).toEqual([]); return r }
/** 身上裝一件要授權費的義體（正式包的義眼）。 */
const EYE = C.blueprint!.find((b) => b.kind === 'cyberware' && b.slot !== 'bridge' && b.slot !== 'brain' && b.stock && b.price >= 200)!.id as string
const licensed = (g: Game): void => { put(g, fx(g, [{ kind: 'cyber_install', blueprint: EYE, lock: { kind: 'subscription', owed: 0 } }]).changes) }
const piece = (g: Game): CyberPiece => cyberOf(g.state, 'pc').find((p) => p.bp === EYE)!
const lockOwed = (g: Game): number => (piece(g).lock as Rec).owed as number
const feeLine = (g: Game): Rec => currentLines(g.k, g.state).find((l) => l.id.includes(piece(g).uid) && l.owner === 'cyberware')!

describe('不變式 4980：授權費的欠款不管先補繳、先還債，都只付一次', () => {
  /** 只欠授權費：房租寬限掉，不混在裡面。 */
  const onlyFee = (weeks: number): Game => {
    const g = formal()
    licensed(g)
    put(g, [{ op: 'bills.grace', item: 'rent', until: mondayAt(weeks) + 60 }])
    for (let w = 1; w <= weeks; w++) monday(g, w)
    return g
  }

  it('還沒併成債：補繳扣掉帳單的欠款、欠繳歸零；下一週付清不會再變成債', () => {
    const g = onlyFee(1)
    const owed = lockOwed(g)
    expect(owed).toBeGreaterThan(0)
    expect(readBills(g.state)).toMatchObject({ overdue: 1, arrears: owed })
    rich(g)
    const before = wallet(g)
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: piece(g).uid }))
    expect(before - wallet(g)).toBe(owed)
    expect(readBills(g.state)).toMatchObject({ overdue: 0, arrears: 0, debts: [] })
    expect(piece(g).off).toBeUndefined()
    expect(g.state.flags.bill_overdue).toBeUndefined()
    monday(g, 2, false)
    expect(readBills(g.state).debts).toEqual([])
  })

  it('併成債以後：還債先擋下、寫要先補繳；補繳扣本金；全部付出去的錢剛好是欠的', () => {
    const g = onlyFee(3)
    const debt = readBills(g.state).debts[0]!
    expect(debt).toMatchObject({ merged: true })
    expect(lockOwed(g)).toBe(debt.principal)
    rich(g)
    expect(debtRows(g.k, g.state)[0]!.block).toContain(`${feeLine(g).name}：先補繳`)
    expect(() => repayDebt(g.k, g.state, debt.id)).toThrow('先補繳')
    const before = wallet(g)
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: piece(g).uid }))
    expect(before - wallet(g)).toBe(debt.principal)
    expect(readBills(g.state)).toMatchObject({ overdue: 0, arrears: 0, debts: [] })
  })

  it('房租與授權費一起欠：兩邊各補繳一次、剩下的還清，付出去的合起來剛好是那一筆債；讀檔不會又欠', () => {
    const g = formal()
    licensed(g)
    for (const w of [1, 2, 3]) monday(g, w)
    const total = readBills(g.state).debts[0]!.principal
    expect(total).toBeGreaterThan(lockOwed(g))
    rich(g)
    const before = wallet(g)
    g.commit(payArrearsDraft(g.k, g.state))
    expect(readBills(g.state).overdue, '授權費還欠著，不算還清').toBe(3)
    expect(debtRows(g.k, g.state)[0]!.block).toContain('先補繳')
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: piece(g).uid }))
    const left = debtRows(g.k, g.state)[0]
    if (left) { expect(left.block).toBeNull(); g.commit(repayDebt(g.k, g.state, left.id)) }
    expect(before - wallet(g)).toBe(total)
    expect(readBills(g.state)).toMatchObject({ overdue: 0, arrears: 0, debts: [] })
    expect(readBills(load(g).state).overdue).toBe(0)
  })

  it('付清一週以後舊的欠款變成債：欠繳週數不會因為授權費還欠著又被拉回去；照樣先補繳，只付一次', () => {
    const g = onlyFee(1)
    const owed = lockOwed(g)
    rich(g)
    monday(g, 2, false)
    expect(readBills(g.state)).toMatchObject({ overdue: 0, arrears: 0, debts: [{ principal: owed, merged: true }] })
    expect(lockOwed(g)).toBe(owed)
    expect(readBills(load(g).state).overdue).toBe(0)
    expect(debtRows(g.k, g.state)[0]!.block).toContain('先補繳')
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: piece(g).uid }))
    expect(readBills(g.state).debts).toEqual([])
  })

  it('不是授權費的鎖（契約的）：它的欠款不在帳單裡，補繳不動帳單', () => {
    const g = formal()
    put(g, fx(g, [{ kind: 'cyber_install', blueprint: EYE, lock: { kind: 'contract', owed: 50 } }]).changes)
    monday(g, 1)
    rich(g)
    const arrears = readBills(g.state).arrears
    expect(arrears).toBeGreaterThan(0)
    g.commit(payLockDraft(g.k, g.state, { actor: 'pc', uid: piece(g).uid }))
    expect(readBills(g.state).arrears).toBe(arrears)
  })

  it('破解掉鎖：不補繳，欠的留在帳單，直接還債就好', () => {
    const g = onlyFee(3)
    rich(g)
    put(g, [{ op: 'actor.ext', id: 'pc', key: 'cyber', value: { ...(g.state.actors.pc!.ext.cyber as Rec), pieces: cyberOf(g.state, 'pc').map((p) => { const { lock: _l, off: _o, ...rest } = p; return rest }) } }])
    expect(debtRows(g.k, g.state)[0]!.block).toBeNull()
  })
})

describe('不變式 4981：帳單欠的簽成契約之後，住處與授權鎖不再另外要補繳', () => {
  const sign = (g: Game): Rec => { const r = fx(g, [{ kind: 'debt_contract' }]); put(g, r.changes); return r }
  const contractDebt = (g: Game): number => { const t = JSON.stringify(g.state.ext.contract ?? g.state.ext.contracts ?? {}); return Number(/"debt":(\d+)/.exec(t)?.[1] ?? 0) }

  it('欠四週 → 簽約 → 讀檔：契約的金額含那四週的房租與授權費；欠租、門鎖、授權鎖一起清，欠繳週數不會被設回去', () => {
    const g = formal()
    licensed(g)
    const rent = currentLines(g.k, g.state).find((l) => l.id === 'rent')!.amount
    for (const w of [1, 2, 3, 4]) monday(g, w)
    expect(home(g)).toMatchObject({ arrears: 4, locked: true })
    const owed = readBills(g.state).arrears + readBills(g.state).debts.reduce((n, d) => n + d.principal, 0)
    expect(owed).toBeGreaterThanOrEqual(rent * 4 + lockOwed(g))
    const r = sign(g)
    expect(r.lines.join('')).toContain(`帳單欠的 ${owed} 都寫進了契約`)
    expect(contractDebt(g)).toBe(owed)
    expect(home(g)).toMatchObject({ arrears: 0, locked: false })
    expect(lockOwed(g)).toBe(0)
    expect(piece(g).off).toBeUndefined()
    const l = load(g)
    expect(readBills(l.state)).toMatchObject({ overdue: 0, arrears: 0, debts: [] })
    expect(home(l)).toMatchObject({ arrears: 0, locked: false })
    expect(l.state.flags.bill_overdue).toBeUndefined()
  })

  it('不在帳單裡的欠租（以前簽過約留下來的）：契約只收這一次寫進去的錢，就只清那幾週；讀檔不追溯', () => {
    const g = formal()
    const rent = currentLines(g.k, g.state).find((l) => l.id === 'rent')!.amount
    monday(g, 1)
    const h = readHome(g.state)
    Object.assign(h.bases[h.main!]!, { arrears: 5, locked: true })
    put(g, [{ op: 'ext', key: 'home', value: h }, { op: 'ext', key: 'bills', value: { ...readBills(g.state), arrears: rent } }])
    expect(home(load(g))).toMatchObject({ arrears: 5, locked: true })
    // 事件給的債也寫進契約，但裡面沒有房租，不能拿來抵
    put(g, fx(g, [{ kind: 'debt', to: 'eden', amount: rent * 10, rate: 0.05 }]).changes)
    sign(g)
    expect(contractDebt(g)).toBe(rent * 11)
    expect(home(g)).toMatchObject({ arrears: 4, locked: true })
  })
})

describe('不變式 4982：寬限談成之後，至少下一次週一結帳那一項不收', () => {
  const grace = (g: Game, days: number): Rec => { const r = fx(g, [{ kind: 'grace', item: 'rent', days }]); put(g, r.changes); return r }
  const rentOf = (r: Report): Rec => r.timeline.find((b) => (b.data as Rec)?.id === 'rent')!.data as Rec

  it('週一討債的人來、談成 3 天：下一個週一不收，欠繳週數與欠租不加也不歸零；再下一週照收', () => {
    const g = formal()
    monday(g, 1)
    expect(readBills(g.state).overdue).toBe(1)
    grace(g, 3)
    expect(rentOf(monday(g, 2))).toMatchObject({ skipped: true, unpaid: 0 })
    expect([readBills(g.state).overdue, home(g).arrears]).toEqual([1, 1])
    expect(rentOf(monday(g, 3)).unpaid).toBeGreaterThan(0)
    expect(readBills(g.state).overdue).toBe(2)
  })

  it('週日談成 3 天：蓋住隔天的週一就好，不多給一週', () => {
    const g = formal()
    pass(g, mondayAt(2) - 600)
    grace(g, 3)
    expect(rentOf(monday(g, 2))).toMatchObject({ skipped: true })
    expect(rentOf(monday(g, 3)).unpaid).toBeGreaterThan(0)
  })

  it('已經到期、記著還沒結的週一：談成的寬限蓋得到那一次', () => {
    const g = formal()
    monday(g, 1)
    put(g, [{ op: 'ext', key: 'bills', value: { ...readBills(g.state), due: [mondayAt(1)] } }])
    grace(g, 1)
    expect(currentLines(g.k, g.state).find((l) => l.id === 'rent')).toMatchObject({ skipped: true, why: 'grace' })
  })
})

describe('不變式 4983：事件換層的抵抗結果寫進那一份紀錄', () => {
  /** 站在九號塔的 1 樓（事件的 move），再由事件換到 6 樓；seed 換骰子。 */
  function ride(seed: number): { before: Rec; r: Report; g: Game } {
    const g = formal(seed)
    const go = (floor: string): Report => {
      const n = g.state.reports.length
      g.launch('site', { site: 'st_tower9', floor }, { by: 'test', ref: 't' })
      return g.state.reports.slice(n).find((r) => r.action === (floor === 'f1' ? 'sites.enter' : 'sites.floor'))!
    }
    go('f1')
    calm(g)
    const { sink, load: ld } = g.state.actors.pc!
    const r = go('f6')
    return { before: { sink, load: ld }, r, g }
  }

  it('沒撐住：沉溺與感載真的加了，紀錄寫「你沒有撐住」；撐住的寫「你撐住了」', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 12 && seen.size < 2; seed++) {
      const { r } = ride(seed)
      expect(r.outcome.summary).toContain('你到了九號塔的')
      expect(r.outcome.summary).toContain('感載往上衝了一截')
      const track = (t: string): number => r.changes.filter((c) => c.op === 'actor.track' && (c as Rec).track === t).reduce((n, c) => n + ((c as Rec).delta as number), 0)
      expect(track('load')).toBeGreaterThan(0)
      const failed = r.timeline.some((b) => (b.data as Rec)?.fail === true)
      seen.add(String(failed))
      if (failed) {
        expect(r.outcome.summary).toContain('你沒有撐住：往下陷了一點。')
        expect(track('sink')).toBeGreaterThan(0)
      } else expect(r.outcome.summary).toContain('你撐住了。')
    }
    expect([...seen].sort()).toEqual(['false', 'true'])
  })

  it('套用之後的狀態：感載與沉溺就是紀錄寫的那麼多', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { before, r, g } = ride(seed)
      if (!r.timeline.some((b) => (b.data as Rec)?.fail === true)) continue
      const sum = (t: string): number => r.changes.filter((c) => c.op === 'actor.track' && (c as Rec).track === t).reduce((n, c) => n + ((c as Rec).delta as number), 0)
      expect(g.state.actors.pc!.sink - before.sink).toBe(sum('sink'))
      expect(g.state.actors.pc!.load - before.load).toBe(sum('load'))
      return
    }
    throw new Error('十二個種子都撐住了')
  })
})

describe('不變式 4984：上不了內海的原因寫哪裡買得到（照店面資料）', () => {
  const fight = C.quest!.find((q) => q.id === 'pth_pilot')!.nodes.find((n: Rec) => n.id === '3')
  const why = (g: Game, st: GameState): string | null => playBlock(g.k, st, 'netfight', { raw: fight } as never)
  const nameOf = (kind: string, id: string): string => C[kind]!.find((x) => x.id === id)!.name as string
  const spot = (s: Rec): string => `${nameOf('district', s.district)}${nameOf('block', s.block)}的${s.name}`
  const withPieces = (g: Game, pieces: Rec[]): GameState => {
    const st = clone(g.state)
    g.k.changes.applyAll(st, [{ op: 'actor.ext', id: 'pc', key: 'cyber', value: { pieces } }] as unknown as Change[])
    st.inventory = st.inventory.filter((s) => !C.construct!.some((c) => c.id === s.id) && !C.blueprint!.some((b) => b.id === s.id && b.deck))
    return st
  }
  const DECK = { uid: 'D1', bp: 'cyb_starter_deck_100', kind_of: 'blueprint', slot: 'brain', sink: 0, at: 0, parts: {} }

  it('沒有甲板：接上賣甲板的那間店；背包裡有甲板的不叫他去買', () => {
    const g = formal()
    const shop = C.shop!.find((s) => (s.fixed_products ?? []).some((id: string) => C.blueprint!.find((b) => b.id === id)?.deck))!
    const st = withPieces(g, [])
    expect(why(g, st)).toBe(`你沒有甲板，不能在內海戰鬥。甲板在${spot(shop)}買得到。`)
    g.k.changes.applyAll(st, [{ op: 'item', id: 'cyb_starter_deck_100', qty: 1 }] as unknown as Change[])
    expect(why(g, st)).toBe('你沒有甲板，不能在內海戰鬥。')
  })

  it('沒有裝武器構裝：接上誰都能進、賣武器構裝的店；背包裡有就不寫', () => {
    const g = formal()
    const weapon = (id: string): boolean => C.construct!.find((c) => c.id === id)?.class === 'weapon'
    const st = withPieces(g, [DECK])
    g.k.changes.applyAll(st, [{ op: 'actor.ext', id: 'pc', key: 'deck', value: { slots: [] } }] as unknown as Change[])
    const text = why(g, st)!
    expect(text.startsWith('你的甲板上沒有裝武器構裝，不能在內海戰鬥。武器構裝在')).toBe(true)
    const named = C.shop!.filter((s) => s.district && s.block && text.includes(spot(s)))
    expect(named).toHaveLength(1)
    expect(named[0]!.requires).toBeUndefined()
    expect(named[0]!.fixed_constructs.some(weapon)).toBe(true)
    g.k.changes.applyAll(st, [{ op: 'item', id: 'cs_starter_pistol_1', qty: 1 }] as unknown as Change[])
    expect(why(g, st)).toBe('你的甲板上沒有裝武器構裝，不能在內海戰鬥。')
  })
})

it('不變式 4985：讀檔補發的裝備，紀錄寫是誰帶著的', () => {
  const old = formal()
  put(old, fx(old, [{ kind: 'roster_add', who: 'npc_zero' }]).changes, { kind: 'event', action: 'event.test' })
  put(old, [], { kind: 'social', action: 'npc_recruit', args: { target: 'npc_zero' }, outcome: { result: 'success', summary: '（測試：談成）' } })
  put(old, [{ op: 'gear.slot', id: 'npc_zero', group: 'carry', slot: 'side', item: null }, { op: 'flag', key: 'kit_given:npc_zero', value: null }, { op: 'flag', key: 'deck_kit:npc_zero', value: null }])
  const fixed = load(old).state.reports.at(-1)!
  expect(fixed.action).toBe('save.repair')
  expect(fixed.outcome.summary).toContain('零帶著自己的通用手槍框 初版')
  expect(fixed.outcome.summary).toContain('零帶著自己的構裝「入門手槍」。')
  // 只補衣物的那一種舊存檔（給過裝備、身上什麼都沒穿）
  const bare = formal()
  put(bare, fx(bare, [{ kind: 'roster_add', who: 'npc_zero' }]).changes, { kind: 'event', action: 'event.test' })
  put(bare, [], { kind: 'social', action: 'npc_recruit', args: { target: 'npc_zero' }, outcome: { result: 'success', summary: '（測試：談成）' } })
  const worn = Object.keys((bare.state.actors.npc_zero!.ext.gear as Rec).worn)
  const acc = Object.keys((bare.state.actors.npc_zero!.ext.gear as Rec).acc ?? {})
  put(bare, [...worn.map((slot) => ({ op: 'gear.slot', id: 'npc_zero', group: 'worn', slot, item: null })), ...acc.map((slot) => ({ op: 'gear.slot', id: 'npc_zero', group: 'acc', slot, item: null })), { op: 'flag', key: 'kit_wear:npc_zero', value: null }])
  const wear = load(bare).state.reports.at(-1)!
  expect(wear.action).toBe('save.repair')
  expect(wear.outcome.summary).toMatch(/零身上穿著.+。/)
})

it('不變式 4986：沒寫出沒表、有住處的人，認識之後在他住的那一塊；還不認識的不出現', () => {
  const g = formal()
  expect(whereNowView(g.k, g.state, 'npc_mukuge')).toBeNull()
  put(g, fx(g, [{ kind: 'roster_add', who: 'npc_mukuge' }]).changes, { kind: 'event', action: 'event.test' })
  const at = npcOf(g.k, g.state, 'npc_mukuge')!.home
  expect(whereNowView(g.k, g.state, 'npc_mukuge')).toMatchObject({ block: { id: at.block }, here: false })
  put(g, arrive(g.k, g.state, at.block!).changes)
  expect(whereNowView(g.k, g.state, 'npc_mukuge')).toMatchObject({ here: true })
  expect(whereNowView(g.k, g.state, 'npc_mukuge')!.cell).not.toBeNull()
})
