// B045（cpp-tester-boundary）：文字槽的名字驗證漏掉「名字裡含著一個可以出現的名字」的陌生角色（dev/bugs/B045-text-name-substring.md）。
// 規格：AI_TASKS 4.8 節文字槽的驗證「名字只能是可以出現的名字，且不能出現清單以外的角色」；不變式 755。
// 現況：checkTextOut 先把可以出現的名字從文字裡換成空白，再找清單以外的角色；安娜可以出現時，「安娜貝爾」被換成「　貝爾」，就找不到安娜貝爾。
// 重現的資料：tests/boundary/fixtures/B045-text-name-substring.json（含 fast-check 的種子）。修好之前照預期失敗；修好之後搬到 tests/boundary/。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { checkTextOut } from '../../src'

interface Case { limits: Record<string, { max: number }>; raw: Record<string, string>; names: string[]; roster: string[] }
const FIXTURE = JSON.parse(readFileSync(join(fileURLToPath(new URL('../boundary/fixtures', import.meta.url)), 'B045-text-name-substring.json'), 'utf8')) as { seed: number; cases: Case[] }
const run = (c: Case) => checkTextOut(c.limits, c.raw, { names: c.names, roster: c.roster })

describe('B045：清單以外的角色，名字裡含著可以出現的名字，照樣要擋', () => {
  it('安娜可以出現：「安娜貝爾來了」擋下、提到安娜貝爾', () => {
    const r = run(FIXTURE.cases[0]!)
    expect(r.problems).toHaveLength(1)
    expect(r.problems[0]).toContain('安娜貝爾')
    expect(r.out).toEqual({})
  })

  it('安娜可以出現：「小安娜來了」擋下、提到小安娜', () => {
    const r = run(FIXTURE.cases[1]!)
    expect(r.problems).toHaveLength(1)
    expect(r.problems[0]).toContain('小安娜')
  })

  it('對照（現在會過）：只提到可以出現的安娜照收；可以出現的名字和它無關時擋得下來', () => {
    expect(run(FIXTURE.cases[2]!).problems).toEqual([])
    expect(run(FIXTURE.cases[3]!).problems[0]).toContain('安娜貝爾')
  })

  it('性質（固定種子）：任何可以出現的名字前後加字成了清單以外的角色，文字只提到那個角色時一定擋下', () => {
    const name = fc.string({ unit: fc.constantFrom('安', '娜', '貝', '爾', '小', '周', '波', '比'), minLength: 2, maxLength: 3 })
    const extra = fc.string({ unit: fc.constantFrom('貝', '爾', '小', '老', '阿'), minLength: 1, maxLength: 2 })
    fc.assert(fc.property(name, extra, fc.boolean(), (allowed, add, before) => {
      const stranger = before ? `${add}${allowed}` : `${allowed}${add}`
      const r = checkTextOut({ t: { max: 40 } }, { t: `${stranger}來了` }, { names: [allowed], roster: [allowed, stranger] })
      expect(r.problems.length).toBeGreaterThan(0)
    }), { seed: FIXTURE.seed, numRuns: 200 })
  })
})
