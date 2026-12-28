// v0.1.7 F4：任務選項錢不夠就不能選（使用者 2026-12-25「錢不夠就不能選」，事件選項同一種句子）。不變式 4818：
// 這一步的每一種結果都會扣同一種錢時，取扣得最少的那一種比；不夠就灰掉、寫要多少與現在多少，視窗、「這裡」、actNode 同一個答案；有任何一種結果不扣就不擋。
// 灰掉不會卡死：視窗關得掉、湊到錢可以回來選。
import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import type { Change, Report } from '../../src'
import { ActionBlocked, Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { QUEST_ACTIVITY, actNode, leaveNode, windowOf, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { questUses } from '../../src/features/quest/run'
import { makeActor } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })
type Rec = Record<string, any>
const PACK = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }
const cash = (n: number): Rec => ({ effects: [{ kind: 'cash', amount: n }] })
const HARD = { attr: 'body', skill: 'athletics', dc: 99 }
const EASY = { attr: 'body', skill: 'athletics', dc: 1 }
const LINE = {
  id: 'fx_pay', title: '付錢線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'auto' },
  nodes: [
    { id: 'a', title: '櫃檯前', kind: 'choice', options: [
      { label: '付現', success: { set_flags: ['fx_pay_1'], ...cash(-500) } },
      { label: '刷卡', success: { set_flags: ['fx_pay_1'], effects: [{ kind: 'cred', amount: -300 }] } },
      { label: '殺價', check: EASY, success: { set_flags: ['fx_pay_1'], ...cash(-500) }, fail: { set_flags: ['fx_pay_1'] } },
      { label: '再談談', check: HARD, success: { set_flags: ['fx_pay_1'], ...cash(-500) } },
    ] },
    { id: 'a2', title: '帳單', kind: 'choice', options: [
      { label: '拆帳', check: HARD, success: { set_flags: ['fx_pay_1'], ...cash(-200) }, fail: { set_flags: ['fx_pay_1'], ...cash(-400) } },
      { label: '先墊再退', success: { set_flags: ['fx_pay_1'], effects: [{ kind: 'cash', amount: -900 }, { kind: 'cash', amount: 800 }] } },
    ] },
    { id: 'b', title: '贖金', kind: 'story', text: '他們只收帳戶。', success: { set_flags: ['fx_pay_2'], effects: [{ kind: 'cred', amount: -250 }] } },
    { id: 'c', title: '尾聲', kind: 'story', requires: { flags: ['fx_pay_1', 'fx_pay_2'] }, success: { complete: true } },
  ],
}
const commit = (g: Game, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'test.set', location: { ...g.state.location }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試）' } })
const purse = (g: Game, cashTo: number, credTo: number): void => void commit(g, [{ op: 'cash', delta: cashTo - g.state.money.cash } as Change, { op: 'cred', delta: credTo - g.state.money.cred } as Change])
function start(cashTo: number, credTo: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: PACK.content }, { id: 'pay', content: { quest: [LINE] } }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 11 })
  g.state.actors.pc = makeActor({ id: 'pc', name: '測試', role: 'pc', gender: 'female' } as never)
  g.state.pc = 'pc'
  g.state.party = ['pc']
  const s = readStore(g.state)
  s.active.fx_pay = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  commit(g, [storeChange(s) as Change])
  purse(g, cashTo, credTo)
  return g
}
const open = (g: Game, node: string): Report[] => g.launch(QUEST_ACTIVITY, { quest: 'fx_pay', node })
const lockedOf = (g: Game, label: string): string | null => windowView(g.k, g.state)!.options.find((o) => o.label === label)!.locked
const act = (g: Game, o: string): Report[] => g.commit(actNode(g.k, g.state, o))

it('不變式 4818：剛好夠能選，差 1 灰掉並寫要多少、現在多少；cash 與 cred 各看各的', () => {
  const ok = start(500, 300)
  open(ok, 'a')
  expect([lockedOf(ok, '付現'), lockedOf(ok, '刷卡')]).toEqual([null, null])
  act(ok, '付現')
  expect(ok.state.money).toMatchObject({ cash: 0, cred: 300 })
  const no = start(499, 299)
  open(no, 'a')
  expect(lockedOf(no, '付現')).toBe('現金不夠（要 500，現在 499）。')
  expect(lockedOf(no, '刷卡')).toBe('帳戶不夠（要 300，現在 299）。')
  expect(() => actNode(no.k, no.state, '付現')).toThrow('現金不夠（要 500，現在 499）。')
  expect(() => actNode(no.k, no.state, '刷卡')).toThrow(ActionBlocked)
})

it('不變式 4818：只有成功才扣、失敗能再試的不擋；每一種結果都扣的取最少的那一筆；先扣再退的看扣的那一刻', () => {
  const g = start(0, 0)
  open(g, 'a')
  expect([lockedOf(g, '殺價'), lockedOf(g, '再談談')]).toEqual([null, null])
  g.commit(leaveNode(g.k, g.state))
  // 兩個選項都付不起：開不了這一點，原因照第一個
  expect(() => open(g, 'a2')).toThrow('現金不夠（要 200，現在 0）。')
  purse(g, 899, 0)
  open(g, 'a2')
  expect(lockedOf(g, '拆帳')).toBeNull()
  expect(lockedOf(g, '先墊再退')).toBe('現金不夠（要 900，現在 899）。')
  g.state.money.cash = 199
  expect(lockedOf(g, '拆帳')).toBe('現金不夠（要 200，現在 199）。')
  expect(windowView(g.k, g.state)!.can_leave).toBe(true)
})

it('不變式 4818：灰掉不會卡死：視窗關得掉，湊到錢回來選得了；故事點錢不夠在「這裡」灰掉，湊到了照樣做得了', () => {
  const g = start(0, 0)
  open(g, 'a')
  expect(windowView(g.k, g.state)!.can_leave).toBe(true)
  g.commit(leaveNode(g.k, g.state))
  expect(windowOf(g.state)).toBeNull()
  // 還有不用付錢的選項：這一點照樣開得了
  const use = (node: string) => questUses(g.k, g.state, null).find((u) => u.id === `quest.open:fx_pay:${node}`)!
  expect(use('a').block).toBeNull()
  expect(use('b').block).toBe('帳戶不夠（要 250，現在 0）。')
  expect(() => open(g, 'b')).toThrow('帳戶不夠（要 250，現在 0）。')
  purse(g, 500, 250)
  open(g, 'a')
  act(g, '付現')
  expect(use('b').block).toBeNull()
  open(g, 'b')
  expect(g.state.money).toMatchObject({ cash: 0, cred: 0 })
  open(g, 'c')
  expect(readStore(g.state).done.fx_pay).toBeDefined()
})
