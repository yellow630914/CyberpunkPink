// 長局 L7-⑲（dev/work/fix-v014.md L1、long6-triage.md 第 5 件）：自由行動把現金和帳戶直接互換不算數，要去洗錢；正常的付錢與收款不擋。
import { describe, expect, it } from 'vitest'
import { EXCHANGE_LINE, dropExchange } from '../../src/shell/ai/rewardFormat'
import { sceneRewardCheck } from '../../src/shell/ai/sceneTasks'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const FROM = { source: 'degree' }
const act = async (items: Rec[], text: string, money = { cred: 500, cash: 500 }) => {
  const t = makeGame({ patch: { money: money as never }, fake: { byTask: { reward: [{ json: { items: items.map((e) => ({ from: FROM, ...e })) } }] } } })
  const r = await t.game.act({ kind: 'free', text } as never)
  expect(r.status).toBe('applied')
  return { ...t, r: r.reports[0]! }
}

describe('擋：現金與帳戶一減一加、金額相同或相近、沒有別的東西', () => {
  it('存錢：兩邊都不動，結果寫去洗錢；不出現「一次最多」的提示', async () => {
    const { game, r } = await act([{ kind: 'cash', amount: -300 }, { kind: 'cred', amount: 300 }], '我把三百現金存進帳戶')
    expect(game.state.money).toEqual({ cred: 500, cash: 500 })
    expect(r.narration!.results).toContain(EXCHANGE_LINE)
    expect(r.clamps ?? []).toEqual([])
    expect(EXCHANGE_LINE).toContain('洗錢')
    expect(EXCHANGE_LINE).toContain('「補上差額」')
  })
  it('提款、自己扣手續費、拆成幾筆、順便花時間：一樣擋', async () => {
    for (const items of [
      [{ kind: 'cred', amount: -100 }, { kind: 'cash', amount: 100 }],
      [{ kind: 'cash', amount: -100 }, { kind: 'cred', amount: 85 }],
      [{ kind: 'cash', amount: -50 }, { kind: 'cash', amount: -50 }, { kind: 'cred', amount: 100 }],
      [{ kind: 'cash', amount: -100 }, { kind: 'time', hours: 0.5 }, { kind: 'cred', amount: 100 }],
    ]) {
      const { game, r } = await act(items, '去提款機換一下錢')
      expect(game.state.money, JSON.stringify(items)).toEqual({ cred: 500, cash: 500 })
      expect(r.narration!.results).toContain(EXCHANGE_LINE)
    }
  })
})

describe('順便帶到的消息、敵對值不算拿到東西', () => {
  it('互換＋敵對值、互換＋傳聞：照樣擋，那幾筆留著', () => {
    for (const other of [{ kind: 'hostility', key: 'x', amount: 1 }, { kind: 'rumor', text: '有人在看。' }]) {
      expect(dropExchange([{ kind: 'cash', amount: -100 }, { kind: 'cred', amount: 100 }, other])).toEqual({ items: [other], blocked: true })
    }
  })
})

describe('r53 甲 8：多帶一個沒有東西進出的效果，不算繞過', () => {
  it('感載、餘韻、滿意、體悟、豔名、人情、受傷、狀態……和互換放在一起：照樣擋，那幾筆留著', () => {
    for (const other of [
      { kind: 'load', amount: 3 }, { kind: 'load', amount: -3 }, { kind: 'sink', amount: 1 }, { kind: 'afterglow', amount: 1 }, { kind: 'satisfaction', amount: 1 }, { kind: 'insight', amount: 1 },
      { kind: 'fame', amount: 1 }, { kind: 'favor', key: 'x', amount: 1 }, { kind: 'rep', amount: 1 }, { kind: 'neighborhood', amount: 1 }, { kind: 'owed', who: 'x', size: 'small' }, { kind: 'buzz', text: '有人在看。', pc: true },
      { kind: 'hp', amount: -1 }, { kind: 'condition', id: 'x' }, { kind: '以後才加的效果' },
    ]) {
      expect(dropExchange([{ kind: 'cash', amount: -100 }, { kind: 'cred', amount: 100 }, other]), other.kind).toEqual({ items: [other], blocked: true })
    }
  })
  it('真的有東西或服務（線索、雇人、帳單、寬限、治療）：金額一樣也不擋', () => {
    for (const other of [{ kind: 'clue' }, { kind: 'roster_add', who: 'x' }, { kind: 'bill', item: 'x', amount: -100 }, { kind: 'grace', item: 'x', days: 1 }, { kind: 'hp', amount: 5 }]) {
      const items = [{ kind: 'cash', amount: -100 }, { kind: 'cred', amount: 100 }, other]
      expect(dropExchange(items), other.kind).toEqual({ items, blocked: false })
    }
  })
})

describe('成人場景收尾的算回報：同一條', () => {
  it('互換擋掉、寫著換到錢的記憶不收；單純收錢照收', () => {
    const { game: g } = makeGame({ patch: { money: { cred: 500, cash: 500 } as never } })
    const run = (items: Rec[]) => sceneRewardCheck(g.k, { items: items.map((e) => ({ ...e, from: { source: 'settle' } })) }, { state: g.state, scene: { nature: 'trade', lines: ['他付了錢。'] } } as never, false) as Rec
    const bad = run([{ kind: 'cash', amount: -100 }, { kind: 'cred', amount: 100 }])
    expect(bad.ok).toBe(true)
    expect(bad.value.lines).toEqual([EXCHANGE_LINE])
    expect(bad.value.changes).toEqual([])
    const good = run([{ kind: 'cash', amount: 100 }])
    expect(good.value.changes).toHaveLength(1)
    expect(good.value.lines).not.toContain(EXCHANGE_LINE)
  })
})

describe('不擋：正常的付錢與收款', () => {
  it('付現金、另外收到一筆金額差很多的匯款；只有一邊；兩邊同方向', async () => {
    for (const [items, to] of [
      [[{ kind: 'cash', amount: -20 }, { kind: 'cred', amount: 100 }], { cred: 600, cash: 480 }],
      [[{ kind: 'cash', amount: -100 }], { cred: 500, cash: 400 }],
      [[{ kind: 'cred', amount: 100 }], { cred: 600, cash: 500 }],
      [[{ kind: 'cash', amount: -50 }, { kind: 'cred', amount: -50 }], { cred: 450, cash: 450 }],
    ] as Array<[Rec[], Rec]>) {
      const { game, r } = await act(items, '付了酒錢，順便收了上次的尾款')
      expect(game.state.money, JSON.stringify(items)).toEqual(to)
      expect(r.narration!.results ?? []).not.toContain(EXCHANGE_LINE)
    }
  })
  it('有拿到或交出東西的：金額一樣也不擋', () => {
    for (const other of [{ kind: 'item', id: 'x', qty: 1 }, { kind: 'item', id: 'x', qty: -1 }, { kind: 'footage', quality: 1 }]) {
      const items = [{ kind: 'cash', amount: -100 }, { kind: 'cred', amount: 100 }, other]
      expect(dropExchange(items)).toEqual({ items, blocked: false })
    }
    expect(dropExchange([{ kind: 'cash', amount: -100 }, { kind: 'cred', amount: 79 }]).blocked).toBe(false)
    expect(dropExchange([{ kind: 'cash', amount: -100 }, { kind: 'cred', amount: 80 }]).blocked).toBe(true)
  })
})

describe('錢的上限與付不出來的提示', () => {
  it('付太多：寫一次最多付出多少；拿太多：寫一次最多拿到多少；身上不夠：寫只付了多少', async () => {
    const notices = async (items: Rec[], money?: { cred: number; cash: number }) => (await act(items, '試試看', money)).r.clamps!.map((c) => c.notice)
    expect(await notices([{ kind: 'cash', amount: -300 }])).toEqual(['一次最多付出 120 元。'])
    expect(await notices([{ kind: 'cred', amount: 300 }])).toEqual(['一次最多拿到 120 元。'])
    expect(await notices([{ kind: 'cash', amount: -100 }], { cred: 0, cash: 30 })).toEqual(['你身上的現金只有 30 元，這一筆只付了 30 元。'])
    expect(await notices([{ kind: 'cash', amount: -100 }, { kind: 'cash', amount: -100 }])).toEqual(['一次最多付出 120 元；連同這次其他的進出，這一筆算 20 元。'])
  })
})
