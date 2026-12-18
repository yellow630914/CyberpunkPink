// 白箱第 3 批（W3-B）：features/bills 的格式、別的功能回答壞掉時的錯、付不清時的提示與設定的退路。
// 不變式 4112：見 dev/work/whitebox-3.md。
// 範圍：dev/work/whitebox-plan.md 第 3 批；起點 dev/reports/whitebox/coverage-0.md（bills 分支 94.9%）。
// 規格：FIXER 第 4 節（每週帳單、欠繳與債）；DOWNTIME 第 5 節；EVENTS 2.4 節（bill、grace、debt 效果）；dev/adr/0016 第六、七節；0f9（付不清時的提示）。

import { describe, expect, it } from 'vitest'
import type { Change, Feature, Report } from '../../src'
import { effectCtx } from '../../src'
import { billPreview, setBill } from '../../src/features/bills'
import { ruleProblems } from '../../src/features/bills/model'
import type { Game } from '../../src/shell/game'
import { makeCityGame, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>
const commit = (g: Game, changes: Change[]): Report[] =>
  g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } } as never)
const answering = (id: string, hook: string, answer: unknown): Feature => ({ id, install: (k) => k.hooks.on(hook as never, id, () => answer as never) })

describe('W3-B1 帳單的變更：格式錯誤整份報告不套、狀態不動（FIXER 第 4 節；GAME_DESIGN 3 第 3、13 條）', () => {
  const cases: Array<[string, Rec, RegExp]> = [
    ['bills.tweak item 空、delta 不是整數', { op: 'bills.tweak', item: '', delta: 1.5 }, /item 要是帳單項目的 id[\s\S]*delta 要是整數/],
    ['bills.extra 每一欄都壞', { op: 'bills.extra', name: '', amount: 0, weeks: 521, pay: 'card' }, /name 要是文字[\s\S]*amount 要是大於 0[\s\S]*weeks 要是 1～520[\s\S]*pay 只能是 cred、cash 或 either/],
    ['bills.grace item 空、until 負', { op: 'bills.grace', item: '', until: -1 }, /item 要是帳單項目的 id[\s\S]*until 要是 0 以上的整數/],
    ['bills.writeoff amount 0', { op: 'bills.writeoff', amount: 0 }, /amount 要是大於 0 的整數/],
    ['bills.cash item 空、on 不是布林', { op: 'bills.cash', item: '', on: 'yes' }, /item 要是帳單項目的 id[\s\S]*on 要是 true 或 false/],
    ['bills.debt 每一欄都壞', { op: 'bills.debt', to: '', principal: -5, rate: 2, pay: 'either' }, /to 要是勢力的 id[\s\S]*principal 要是大於 0[\s\S]*rate 要是 0～1[\s\S]*pay 只能是 cred 或 cash/],
  ]
  for (const [name, change, re] of cases) {
    it(`${name} → 擋下`, () => {
      const { game: g } = makeCityGame()
      const before = stateHash(g.state)
      expect(() => commit(g, [change as unknown as Change])).toThrow(re)
      expect(stateHash(g.state)).toBe(before)
    })
  }
  it('bills.cash 開了之後再關：清單只留一次、關掉拿掉（0f9 的預設付法）', () => {
    const { game: g } = makeCityGame()
    commit(g, [{ op: 'bills.cash', item: 'rent', on: true } as never])
    commit(g, [{ op: 'bills.cash', item: 'rent', on: true } as never])
    expect((g.state.ext.bills as Rec).cash).toEqual(['rent'])
    expect(g.k.changes.describe(g.state, [{ op: 'bills.cash', item: 'rent', on: false } as never]).join('')).toContain('改回扣帳戶')
    commit(g, [{ op: 'bills.cash', item: 'rent', on: false } as never])
    expect((g.state.ext.bills as Rec).cash).toEqual([])
  })
})

describe('W3-B2 bill_rule 的格式（FIXER 4.3 節的債：利率、債主、付法）', () => {
  it('debt_pay_default、debt_rates、debt_pay 的每一種壞寫法各一句', () => {
    expect(ruleProblems({ debt_pay_default: 'either' })).toEqual(['debt_pay_default 只能是 cred 或 cash'])
    expect(ruleProblems({ debt_rates: 0.1 })).toEqual(['debt_rates 要是 { 勢力: 週利率 }'])
    expect(ruleProblems({ debt_rates: { eden: 1.5, ok: 0.2 } })).toEqual(['debt_rates.eden 要是 0～1 的數字'])
    expect(ruleProblems({ debt_pay: 'cash' })).toEqual(['debt_pay 要是 { 勢力: cred 或 cash }'])
    expect(ruleProblems({ debt_pay: { eden: 'card' } })).toEqual(['debt_pay.eden 只能是 cred 或 cash'])
    expect(ruleProblems({ debt_pay_default: 'cash', debt_rates: { eden: 0 }, debt_pay: { eden: 'cred' } })).toEqual([])
  })
})

describe('W3-B3 別的功能回答 bill.collect／bill.settled 的格式不對：丟錯寫出是誰（model.ts checkLine「不吞掉」）', () => {
  it('回傳的不是陣列', () => {
    const { game: g } = makeCityGame({ features: [answering('bad_collect', 'bill.collect', { id: 'x' })] })
    expect(() => billPreview(g.k, g.state)).toThrow('bill.collect：bad_collect 回傳的不是項目的陣列')
  })
  it('一筆不是物件', () => {
    const { game: g } = makeCityGame({ features: [answering('bad_collect', 'bill.collect', ['x'])] })
    expect(() => billPreview(g.k, g.state)).toThrow('bill.collect：bad_collect 回傳的第 1 筆不是物件')
  })
  it('一筆每一欄都壞：一次列出', () => {
    const { game: g } = makeCityGame({ features: [answering('bad_collect', 'bill.collect', [{ id: '', name: 3, kind: 'tax', amount: -1, order: 11, pay: 'card', detail: '' }])] })
    expect(() => billPreview(g.k, g.state)).toThrow('bill.collect：bad_collect 回傳的第 1 筆格式不對：id 要是文字；name 要是文字；kind 只能是 income 或 due；amount 要是 0 以上的整數；order 要是 1～10 的整數；pay 只能是 cred、cash 或 either；detail 要是文字（這一項的式子或說明）')
  })
  it('bill.settled 回傳的變更沒有 op：結算丟錯', async () => {
    const { settleDraft, planWeek } = await import('../../src/features/bills')
    const { game: g } = makeCityGame({ features: [answering('bad_settled', 'bill.settled', [{ key: 'x' }])] })
    const plan = planWeek(g.k, g.state, { ...g.state.time, day: g.state.time.day + 1, hour: 6, minute: 0 })
    expect(() => settleDraft(g.k, g.state, plan)).toThrow('bill.settled：bad_settled 回傳的不是變更的陣列（每一筆要有 op）')
  })
})

describe('W3-B4 付不清時的提示（0f9；FIXER 4、TRADE 7）', () => {
  it('收現金的項目（pay either）帳戶不夠、現金夠：叫玩家在那一列換成現金付；換成現金之後不再提', () => {
    const { game: g } = makeCityGame()
    g.state.money = { cred: 100, cash: 300 }
    commit(g, [{ op: 'bills.extra', name: '管理費', amount: 60, weeks: 2, pay: 'either' } as never])
    const id = (g.state.ext.bills as { extras: Array<{ id: string }> }).extras[0]!.id
    const p = billPreview(g.k, g.state)
    expect(p.stopsAt).toBe(id)
    expect(p.hints).toEqual(['「管理費」收現金，你的現金晶片夠付：在那一列按「帳戶」，換成現金付。'])
    g.commit(setBill(g.k, g.state, id, { cash: true }))
    const q = billPreview(g.k, g.state)
    expect(q.stopsAt).toBeNull()
    expect(q.hints).toEqual([])
  })
  it('只收帳戶的項目、手上有現金：叫玩家先洗錢；沒有現金：賣東西或設成不付', () => {
    const { game: g } = makeCityGame()
    g.state.money = { cred: 0, cash: 50 }
    commit(g, [{ op: 'bills.extra', name: '帳戶費', amount: 30, weeks: 2, pay: 'cred' } as never])
    expect(billPreview(g.k, g.state).hints.some((h) => h.startsWith('「帳戶費」只收帳戶，帳戶差 C$30；你有現金晶片 C$50，要先洗錢'))).toBe(true)
    const { game: h } = makeCityGame()
    h.state.money = { cred: 0, cash: 0 }
    commit(h, [{ op: 'bills.extra', name: '帳戶費', amount: 30, weeks: 2, pay: 'cred' } as never])
    expect(billPreview(h.k, h.state).hints).toContain('「帳戶費」只收帳戶，帳戶差 C$30；可以賣東西換錢，或把這一項設成不付。')
  })
  it('只收現金的項目、現金不夠：叫玩家把帳戶洗成現金或賣東西', () => {
    const { game: g } = makeCityGame()
    g.state.money = { cred: 5000, cash: 0 }
    commit(g, [{ op: 'bills.extra', name: '保護費', amount: 40, weeks: 2, pay: 'cash' } as never])
    expect(billPreview(g.k, g.state).hints).toContain('「保護費」要付現金晶片，現金差 C$40；帳戶的錢要先洗成現金晶片，或賣東西換錢。')
  })
})

describe('W3-B5 玩家設帳單（UI 3.10 節；settle.ts setBill）', () => {
  it('只收現金的項目要「用現金付」：擋下、句子寫「只能付現金」；只收帳戶的寫「只能扣帳戶」', () => {
    const { game: g } = makeCityGame()
    commit(g, [{ op: 'bills.extra', name: '保護費', amount: 40, weeks: 2, pay: 'cash' } as never, { op: 'bills.extra', name: '帳戶費', amount: 30, weeks: 2, pay: 'cred' } as never])
    const ids = (g.state.ext.bills as { extras: Array<{ id: string; name: string }> }).extras
    const cashId = ids.find((x) => x.name === '保護費')!.id
    const credId = ids.find((x) => x.name === '帳戶費')!.id
    expect(() => setBill(g.k, g.state, cashId, { cash: true })).toThrow('保護費不收現金，只能付現金。')
    expect(() => setBill(g.k, g.state, credId, { cash: true })).toThrow('帳戶費不收現金，只能扣帳戶。')
  })
  it('什麼都沒設：擋下', () => {
    const { game: g } = makeCityGame()
    expect(() => setBill(g.k, g.state, 'rent', {})).toThrow('要設用現金付，或這一項不付了。')
  })
})

describe('W3-B6 債息（FIXER 4.3 節）：利率 0 的債不收利息', () => {
  it('rate 0 的債：這一週那一項是 0', () => {
    const { game: g } = makeCityGame()
    commit(g, [{ op: 'bills.debt', to: 'eden', principal: 1000, rate: 0, pay: 'cred' } as never])
    const line = billPreview(g.k, g.state).lines.find((l) => l.id.startsWith('debt:'))!
    expect(line.amount).toBe(0)
  })
})

describe('W3-B7 寬限效果（EVENTS 2.4 節 grace；B035）：這一週沒有那一項整筆拿掉', () => {
  it('內建的也一樣：沒有那一項 → 沒有變更、留一句', () => {
    const { game: g } = makeCityGame()
    const r = g.k.effects.resolve([{ kind: 'grace', item: 'nope', days: 3 }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(JSON.stringify(r)).toContain('這一週沒有「nope」這一項帳單，沒有算。')
  })
  it('bill 效果的 item 不是文字：格式錯誤', () => {
    const { game: g } = makeCityGame()
    const r = g.k.effects.resolve([{ kind: 'bill', item: 5, amount: 10 }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors.join('')).toContain('item 要是帳單項目的 id')
  })
})
