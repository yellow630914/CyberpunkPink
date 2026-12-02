// 白箱：頻道預算的扣法與拿錢（payFromBudget、fund、withdrawPreview／withdraw、endSponsor）沒有走到的分支與條件組合。
// 規格：MEDIA 4.2 節（開銷先扣公帳、再扣自有；只收現金的開銷公帳付不了；拿公帳在額度以內沒有代價、超過每滿一個級距好感 −1 敵對值 +1；終止贊助收回剩下的錢）；
//   dev/adr/0020 V15；dev/work/M5-plan.md「審查與測試的重點」：預算付不出來是做不成、不是扣成負的；可支領額度。
// 做法：recorder 情境（頻道開著、自有預算 3,000 帳戶），手寫提交幾筆公帳；逐條對規格的算式。

import { describe, expect, it } from 'vitest'
import { ActionBlocked } from '../../src'
import type { Change } from '../../src'
import { endSponsor, endSponsorBlock, fund, fundBlock, payFromBudget, readChannel, withdraw, withdrawPreview } from '../../src/features/channel'
import { MEDIA_SETUPS } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

const sys = (g: Game, ...changes: Change[]): void => void g.commit({ kind: 'system', action: 'test.whitebox', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '白箱用的提交。' } })
const sponsor = (faction: string): Change => ({ op: 'channel.sponsor', sponsor: { faction, every_weeks: 1, amount: 100, since: 0, weeks_left_to_pay: 0, eps_since_plug: 0 } } as unknown as Change)

/** 自有 3,000 帳戶；兩家公帳：f_corp 帳戶 500／額度 200、f_gang 帳戶 300／額度 0（贊助的先後是 f_corp 在前） */
function game(): Game {
  const { game: g } = MEDIA_SETUPS.recorder()
  sys(g, sponsor('f_corp'), sponsor('f_gang'))
  sys(g, { op: 'channel.budget', pool: 'f_corp', cred: 500, quota: 200 } as Change, { op: 'channel.budget', pool: 'f_gang', cred: 300 } as Change, { op: 'channel.budget', pool: 'own', cash: 80 } as Change)
  return g
}

describe('白箱 M5 頻道預算：payFromBudget（MEDIA 4.2）', () => {
  it('沒給 purse：先公帳（照金主加入的先後）、再自有帳戶、最後自有現金；每一格剛好扣到不夠才換下一格', () => {
    const g = game()
    const a = payFromBudget(g.state, 700)
    expect(a).toEqual({ changes: expect.any(Array), paid: [{ pool: 'f_corp', purse: 'cred', amount: 500 }, { pool: 'f_gang', purse: 'cred', amount: 200 }] })
    // 超過所有帳戶：用到自有帳戶、再用到自有現金
    const b = payFromBudget(g.state, 500 + 300 + 3000 + 50)
    expect('paid' in b && b.paid).toEqual([
      { pool: 'f_corp', purse: 'cred', amount: 500 }, { pool: 'f_gang', purse: 'cred', amount: 300 }, { pool: 'own', purse: 'cred', amount: 3000 }, { pool: 'own', purse: 'cash', amount: 50 },
    ])
  })

  it('只收現金的開銷：公帳付不了，只有自有現金（80）；不夠就說明是哪一種錢', () => {
    const g = game()
    expect(payFromBudget(g.state, 80, { purse: 'cash' })).toMatchObject({ paid: [{ pool: 'own', purse: 'cash', amount: 80 }] })
    const no = payFromBudget(g.state, 81, { purse: 'cash' })
    expect(no).toHaveProperty('block')
    expect((no as { block: string }).block).toContain('只收現金')
    expect((no as { block: string }).block).toContain('還差 1')
  })

  it('只收帳戶的開銷：現金不動；金額 0 不扣；非整數、負數、頻道沒開都擋下（不是扣成負的）', () => {
    const g = game()
    const pay = payFromBudget(g.state, 3800, { purse: 'cred' })
    expect('paid' in pay && pay.paid.every((p) => p.purse === 'cred')).toBe(true)
    expect(payFromBudget(g.state, 3801, { purse: 'cred' })).toHaveProperty('block')
    expect(payFromBudget(g.state, 0)).toEqual({ changes: [], paid: [] })
    for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) expect(payFromBudget(g.state, bad), String(bad)).toHaveProperty('block')
    const closed = MEDIA_SETUPS.recorder({ noChannel: true }).game
    expect(payFromBudget(closed.state, 10)).toEqual({ block: '還沒有頻道，沒有預算可以用。' })
  })

  it('扣出來的變更套上去真的扣對、公帳的可支領額度不動；三個格子都沒有變成負的', () => {
    const g = game()
    const r = payFromBudget(g.state, 700) as { changes: Change[] }
    sys(g, ...r.changes)
    const ch = readChannel(g.state)
    expect(ch.budget.pools.f_corp).toEqual({ cred: 0, quota: 200 })
    expect(ch.budget.pools.f_gang).toEqual({ cred: 100, quota: 0 })
    expect(ch.budget.own).toEqual({ cred: 3000, cash: 80 })
  })
})

describe('白箱 M5 頻道預算：補貼 fund（MEDIA 4.2：從自己的錢投進自有那一格，沒有代價）', () => {
  it('壞的輸入各有原因：頻道沒開、錢種不對、金額不是 1 以上的整數、身上的錢不夠；都不改狀態', () => {
    const g = game()
    const c0 = g.state.money.cred
    expect(fundBlock(g.k, g.state, { purse: 'gold' as never, amount: 5 })).toContain('帳戶或現金')
    for (const amount of [0, -5, 1.5, Number.NaN]) expect(fundBlock(g.k, g.state, { purse: 'cred', amount }), String(amount)).toContain('1 以上的整數')
    expect(fundBlock(g.k, g.state, { purse: 'cred', amount: c0 + 1 })).toContain('投不了')
    expect(() => fund(g.k, g.state, { purse: 'cred', amount: c0 + 1 })).toThrow(ActionBlocked)
    expect(g.state.money.cred).toBe(c0)
    const closed = MEDIA_SETUPS.recorder({ noChannel: true }).game
    expect(fundBlock(closed.k, closed.state, { purse: 'cred', amount: 5 })).toContain('還沒有頻道')
  })

  it('投現金進自有現金、帳戶進自有帳戶：身上少、預算多，兩邊總數守恆', () => {
    const g = game()
    sys(g, { op: 'cash', delta: 120 } as Change)
    const total = (): number => g.state.money.cash + readChannel(g.state).budget.own.cash
    const before = total()
    g.commit(fund(g.k, g.state, { purse: 'cash', amount: 100 }))
    expect(total()).toBe(before)
    expect(readChannel(g.state).budget.own.cash).toBe(180)
  })
})

describe('白箱 M5 頻道預算：拿錢 withdrawPreview／withdraw（MEDIA 4.2）', () => {
  it('預覽的壞輸入：沒有頻道、金額不是 1 以上的整數、錢種不對、公帳拿現金、不夠；每一種的原因不同、都不 ok', () => {
    const g = game()
    const p = (i: Parameters<typeof withdrawPreview>[2]) => withdrawPreview(g.k, g.state, i)
    expect(p({ pool: 'own', amount: 0 }).block).toContain('1 以上的整數')
    expect(p({ pool: 'own', amount: 5, purse: 'gold' as never }).block).toContain('帳戶或現金')
    expect(p({ pool: 'f_corp', amount: 5, purse: 'cash' }).block).toContain('只有帳戶')
    expect(p({ pool: 'own', amount: 3001 }).block).toContain('只有 3,000')
    expect(p({ pool: 'f_corp', amount: 501 }).block).toContain('只有 500')
    expect(p({ pool: 'f_nobody', amount: 1 }).block).toContain('只有 0')
    const closed = MEDIA_SETUPS.recorder({ noChannel: true }).game
    expect(withdrawPreview(closed.k, closed.state, { pool: 'own', amount: 5 }).block).toContain('還沒有頻道')
    for (const o of [p({ pool: 'own', amount: 0 }), p({ pool: 'f_corp', amount: 501 })]) expect(o.ok).toBe(false)
  })

  it('公帳在額度以內：沒有代價、額度扣掉；超過額度的部分每滿 over_step 好感 −1、敵對值 +1（不滿一個級距沒有代價）', () => {
    const g = game()
    // f_corp：額度 200、帳戶 500。拿 200 = 全在額度內
    const a = withdrawPreview(g.k, g.state, { pool: 'f_corp', amount: 200 })
    expect(a).toMatchObject({ ok: true, free: 200, over: 0, steps: 0, quota_before: 200, quota_after: 0 })
    // 拿 500：200 在額度內、300 超過；over_step 預設 500 → 不滿一個級距，沒有代價
    const b = withdrawPreview(g.k, g.state, { pool: 'f_corp', amount: 500 })
    expect(b).toMatchObject({ ok: true, free: 200, over: 300, steps: 0, hostility: 0 })
    const d = withdraw(g.k, g.state, { pool: 'f_corp', amount: 500 })
    expect(d.outcome.summary).toContain('不到一個級距')
    // f_gang：額度 0、帳戶 300 → 全部超過額度，但 300 < 500 沒有代價
    expect(withdrawPreview(g.k, g.state, { pool: 'f_gang', amount: 300 })).toMatchObject({ free: 0, over: 300, steps: 0 })
  })

  it('超過額度滿一個級距：好感 −1、敵對值 +1 在變更裡（量表有人定義才動）；拿完之後預算與身上的錢對得上', () => {
    const g = game()
    sys(g, { op: 'channel.budget', pool: 'f_gang', cred: 1500 } as Change)
    const p = withdrawPreview(g.k, g.state, { pool: 'f_gang', amount: 1500 })
    expect(p.steps).toBe(Math.floor(1500 / 500))
    const draft = withdraw(g.k, g.state, { pool: 'f_gang', amount: 1500 })
    const ops = draft.changes.map((c) => c.op)
    expect(ops).toContain('channel.budget')
    expect(ops).toContain('cred')
    const meters = draft.changes.filter((c) => c.op === 'meter')
    // 這個情境沒有 favor／hostility 量表定義：不動量表（不丟錯）
    for (const m of meters) expect(['favor', 'hostility']).toContain((m as unknown as { kind: string }).kind)
    const cred0 = g.state.money.cred
    g.commit(draft)
    expect(g.state.money.cred).toBe(cred0 + 1500)
    expect(readChannel(g.state).budget.pools.f_gang!.cred).toBe(300)
  })

  it('自有資金：拿現金或帳戶都沒有代價、沒有額度；預設拿帳戶', () => {
    const g = game()
    const a = withdrawPreview(g.k, g.state, { pool: 'own', amount: 80, purse: 'cash' })
    expect(a).toMatchObject({ ok: true, purse: 'cash', free: 0, over: 0, steps: 0 })
    expect(withdrawPreview(g.k, g.state, { pool: 'own', amount: 10 }).purse).toBe('cred')
    const cash0 = g.state.money.cash
    g.commit(withdraw(g.k, g.state, { pool: 'own', amount: 80, purse: 'cash' }))
    expect(g.state.money.cash).toBe(cash0 + 80)
    expect(readChannel(g.state).budget.own.cash).toBe(0)
    expect(() => withdraw(g.k, g.state, { pool: 'own', amount: 1, purse: 'cash' })).toThrow(ActionBlocked)
  })
})

describe('白箱 M5 頻道預算：終止贊助 endSponsor（MEDIA 4.2：收回剩下的錢、額度歸零）', () => {
  it('沒有頻道、沒有這家贊助：擋下並說原因；有的：公帳剩下的收回、贊助拿掉', () => {
    const g = game()
    expect(endSponsorBlock(g.k, g.state, 'f_nobody')).toContain('沒有在贊助')
    const closed = MEDIA_SETUPS.recorder({ noChannel: true }).game
    expect(endSponsorBlock(closed.k, closed.state, 'f_corp')).toBe('還沒有頻道。')
    g.commit(endSponsor(g.k, g.state, 'f_corp'))
    const ch = readChannel(g.state)
    expect(ch.sponsors.map((s) => s.faction)).toEqual(['f_gang'])
    expect(ch.budget.pools.f_corp ?? { cred: 0, quota: 0 }).toEqual({ cred: 0, quota: 0 })
    // 那家的錢沒有跑到自有帳戶：它收了回去
    expect(ch.budget.own.cred).toBe(3000)
  })

  it('這家公帳是空的（沒有剩的錢也沒有額度）：終止照樣成立、不多出一筆 budget 變更', () => {
    const g = game()
    sys(g, { op: 'channel.budget', pool: 'f_gang', cred: -300 } as Change)
    const d = endSponsor(g.k, g.state, 'f_gang')
    expect(d.changes.map((c) => c.op)).toEqual(['channel.sponsor_end'])
    g.commit(d)
    expect(readChannel(g.state).sponsors.map((s) => s.faction)).toEqual(['f_corp'])
  })
})
