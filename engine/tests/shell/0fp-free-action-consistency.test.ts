// 0fp（dev/work/0fp-free-action-consistency.md；dev/adr/0112；測試 session 報告 net-event-free 的 C10、C11）：自由行動的正文寫了、引擎卻沒做。
//   C10 「去糖罐找一位熟客」「去半夢的後門找夢露」成功，正文寫進了店，人還在街上：算回報的請求只有街區（<places>），沒有店的標記，AI 交不出進店的前往；
//       失敗的結果寫「時間：過了 1 小時」，時鐘卻走了 2 小時 30 分鐘：判定的 90 分鐘不在任何一行裡。
//   C11 「在販賣機買一罐熱咖啡」成功，正文寫付了錢、把咖啡揣進口袋，現金與背包都沒變：算回報只說「交出拿到的東西」、請求裡沒有物品的 id。
// 修法：
//   1. 算回報的請求多 <facilities>（可以進的店與設施，一行「街區 id 標記：街區名的店名（種類）」）與 <goods>（話裡提到名字的物品，一行「id：名字（標價 N 元）」），
//      <input> 多 minutes（判定的分鐘）；規則多三點（進店、花費、時間）。move 的 at 是一間店時同一塊街區裡也算移動，沒開的店擋下、換成一行「沒去成」。
//   2. 結果裡 time 的那幾行換成一行「時間：一共過了 <判定加上 time>」，寫正文的 report.minutes 也是總共的。
//   3. 寫正文的 framework 多一句：錢與東西的進出只照 <results> 寫；stay 也算這一區裡的店名。
// 假的服務商；假世界（makeWorldGame：塔下、市場、閘門在同一區 tw_hive）加測試自帶的一區一塊街區（糖街：糖罐、販賣機）與一件物品（熱咖啡）。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { effectCtx, inFacilityRoom, segmentOf, SEGMENT_IDS } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { arrive } from '../../src/features/world'
import { inputOf, sectionOf } from '../../src/shell/ai/fakeProvider'
import type { FakeProvider } from '../../src/shell/ai/fakeProvider'
import { GOODS_FLOW_RULE, NARRATE_PROMPT, REWARD_SPEND_RULE, REWARD_SPOT_RULE, REWARD_TIME_RULE, splitStuckMoves, stayPart } from '../../src/shell/ai/freeAction'
import { rewardGoods, rewardOutput } from '../../src/shell/ai/rewardFormat'
import { actionMinutes, foldActionTime } from '../../src/core/action/action'
import { CITY_PC, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, any>
type Item = Record<string, unknown>

/** 糖街（自己一區）：F1 糖罐（有小地圖；open 有給才有營業時間）、F2 販賣機。熱咖啡 5 元。 */
const extra = (open?: Rec): ContentPack => ({
  id: 'fp_extra',
  content: {
    district: [{ id: 'fp_d', name: '甜區', grade: 1, blocks: ['fp_sweet'] }],
    block: [{
      id: 'fp_sweet', district: 'fp_d', name: '糖街', kind: 'block', map: 'm_tw_tower',
      facilities: { F1: { type: 'fac_shop', name: '糖罐', map: true, ...(open ? { open } : {}) }, F2: { type: 'fac_shop', name: '販賣機' } },
    }],
    item: [{ id: 'i_fp_coffee', name: '熱咖啡', desc: '一罐熱咖啡。', category: 'consumable', grade: 1, size: 0, legal: 'free', price: 5 }],
  } as never,
})

const judgeWith = (minutes: number) => (req: Parameters<typeof inputOf>[0]) => {
  const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
  return { json: { degree: i.roll.degree, dc: i.ref_dc, reason: '照骰子。', twist: '', minutes } }
}

function setup(o: { items: Item[]; at?: [string, string]; minutes?: number; open?: Rec; prompts?: boolean }) {
  const reply = { json: { items: o.items } }
  const j = judgeWith(o.minutes ?? 10)
  const t = makeWorldGame({
    content: [extra(o.open)], pc: CITY_PC as never, ...(o.prompts ? { promptDefaults: PROMPT_DEFAULTS } : {}),
    fake: { byTask: { judge: [j as never, j as never, j as never], reward: [reply as never, reply as never, reply as never] } },
  })
  const [block, at] = o.at ?? ['fp_sweet', 'E1']
  t.game.commit(arrive(t.game.k, t.game.state, block, at))
  return t
}
const rewardReq = (fake: FakeProvider | null) => fake!.requestsFor('reward')[0]!
const narrateReq = (fake: FakeProvider | null) => fake!.requestsFor('narrate')[0]!
const minutesOf = (t: { day: number; hour: number; minute: number }) => t.day * 1440 + t.hour * 60 + t.minute
const player = (quote: string) => ({ source: 'player', quote })

describe('0fp C10：進一間店（同一塊街區、同一區的別塊街區）', () => {
  it('<facilities>：話裡提到的店先列、接著現在這一塊的店；一行「街區 id 標記：街區名的店名（種類）」；不含現在站著的那一間', async () => {
    const { game, fake } = setup({ items: [] })
    await game.act({ kind: 'free', text: '去糖罐找一位熟客' })
    expect(sectionOf(rewardReq(fake), 'facilities')).toBe('fp_sweet F1：糖街的糖罐（商店）\nfp_sweet F2：糖街的販賣機（商店）')
    // 站在販賣機上：販賣機不列
    const t = setup({ items: [], at: ['fp_sweet', 'F2'] })
    await t.game.act({ kind: 'free', text: '四處看看' })
    expect(sectionOf(rewardReq(t.fake), 'facilities')).toBe('fp_sweet F1：糖街的糖罐（商店）')
  })

  it('同一區的別塊街區：話裡提到名字的店列在最前面（塔下說「市場的商行的門面」）', async () => {
    const { game, fake } = setup({ items: [], at: ['tw_tower', 'E1'] })
    await game.act({ kind: 'free', text: '去市場的商行的門面找老闆' })
    const lines = sectionOf(rewardReq(fake), 'facilities')!.split('\n')
    expect(lines[0]).toBe('tw_market F1：市場的商行的門面（商店）')
    // 接著是塔下自己的店與設施（站在出口上，三間都列）
    expect(lines.slice(1).map((l) => l.split('：')[0])).toEqual(['tw_tower F1', 'tw_tower F2', 'tw_tower F3'])
  })

  it('同一塊街區的店：交 move { block, at } 就真的進去（有小地圖的進店），結果寫到店名，寫正文沒有 stay', async () => {
    const { game, fake } = setup({ items: [{ kind: 'move', block: 'fp_sweet', at: 'F1', from: player('去糖罐') }] })
    const r = await game.act({ kind: 'free', text: '去糖罐找一位熟客' })
    expect(r.status).toBe('applied')
    expect(game.state.location).toMatchObject({ block: 'fp_sweet', facility: 'F1' })
    expect(inFacilityRoom(game.k, game.state)).toBe(true)
    expect(r.reports[0]!.narration!.results).toContain('前往：糖街的糖罐')
    expect(inputOf<{ report: Rec }>(narrateReq(fake)).report.stay).toBeUndefined()
  })

  it('同一區的別塊街區的店（C10 去半夢的後門）：人到了那一塊、站上那間店', async () => {
    const { game } = setup({ items: [{ kind: 'move', block: 'tw_market', at: 'F1', from: player('去市場的商行的門面') }], at: ['tw_tower', 'E1'] })
    const r = await game.act({ kind: 'free', text: '去市場的商行的門面找老闆' })
    expect(game.state.location).toMatchObject({ block: 'tw_market', facility: 'F1' })
    expect(r.reports[0]!.narration!.results).toContain('前往：市場的商行的門面')
  })

  it('照抄整行的兩個代號（"fp_sweet F1"）、at 寫店名、block 寫唯一一間店的名字：都換得過去，照樣進店', async () => {
    for (const move of [{ block: 'fp_sweet F1' }, { block: 'fp_sweet', at: '糖罐' }, { block: '糖罐' }]) {
      const { game, fake } = setup({ items: [{ kind: 'move', ...move, from: player('去糖罐') }] })
      await game.act({ kind: 'free', text: '去糖罐找一位熟客' })
      expect(fake!.requestsFor('reward'), JSON.stringify(move)).toHaveLength(1)
      expect(game.state.location, JSON.stringify(move)).toMatchObject({ block: 'fp_sweet', facility: 'F1' })
    }
  })

  it('前往現在站著的那一間：不是移動，整筆不算、不寫一行', async () => {
    const { game } = setup({ items: [{ kind: 'move', block: 'fp_sweet', at: 'F2', from: player('販賣機') }], at: ['fp_sweet', 'F2'] })
    const r = await game.act({ kind: 'free', text: '在販賣機前面站著' })
    expect(game.state.location).toMatchObject({ block: 'fp_sweet', facility: 'F2' })
    expect(r.reports[0]!.narration!.results!.join('\n')).not.toContain('前往')
  })

  it('店現在沒開：那一筆換成一行「沒去成」（寫營業時間），人不動；寫正文的 stay 有店名', async () => {
    const game0 = setup({ items: [] }).game
    const now = segmentOf(game0.state.time, game0.k.timeRules)
    const other = SEGMENT_IDS.filter((s) => s !== now)
    const { game, fake } = setup({ items: [{ kind: 'move', block: 'fp_sweet', at: 'F1', from: player('去糖罐') }], open: { time: other } })
    const r = await game.act({ kind: 'free', text: '去糖罐找一位熟客' })
    expect(game.state.location).toMatchObject({ block: 'fp_sweet' })
    expect(game.state.location.facility).not.toBe('F1')
    const stuck = r.reports[0]!.narration!.results!.find((l) => l.startsWith('想前往糖罐，但沒去成：糖罐現在沒有開。營業時間：'))
    expect(stuck).toMatch(/。人還在原來的地方，沒有移動。$/)
    expect((r.run.steps.find((s) => s.id === 'reward')!.result as Rec).unreached).toEqual(['糖罐'])
    expect(inputOf<{ report: Rec }>(narrateReq(fake)).report.stay).toEqual({ not_reached: ['糖罐'] })
  })

  it('沒有交前往：寫正文的 stay 有話裡提到的店名（這一區的店也算），正文只能寫留在原地', async () => {
    const { game, fake } = setup({ items: [] })
    await game.act({ kind: 'free', text: '去糖罐找一位熟客' })
    expect(inputOf<{ report: Rec }>(narrateReq(fake)).report.stay).toEqual({ not_reached: ['糖罐'] })
    // 站在糖罐裡說「糖罐」：不算沒到
    expect(stayPart(game.k, { ...game.state, location: { ...game.state.location, facility: 'F1' } }, '在糖罐找一位熟客', [])).toEqual({})
  })

  it('splitStuckMoves：那塊街區版面上沒有的標記不算「沒去成」（AI 寫錯，照舊退回重試）', () => {
    const { game } = setup({ items: [] })
    const ctx = effectCtx(game.k, game.state, { source: 'player' })
    const out = splitStuckMoves(game.k, [{ kind: 'move', block: 'fp_sweet', at: 'F9' }], ctx)
    expect(out.stuck).toEqual([])
    expect(out.kept).toHaveLength(1)
  })
})

describe('0fp C11：買東西——錢與東西照結果動，請求帶得出物品的 id', () => {
  it('<goods>：話裡提到名字的物品，一行「id：名字（標價 N 元）」；話裡沒有就不帶這一段', async () => {
    const { game, fake } = setup({ items: [] })
    await game.act({ kind: 'free', text: '在販賣機買一罐熱咖啡' })
    expect(sectionOf(rewardReq(fake), 'goods')).toBe('i_fp_coffee：熱咖啡（標價 5 元）')
    const t = setup({ items: [] })
    await t.game.act({ kind: 'free', text: '四處看看' })
    expect(sectionOf(rewardReq(t.fake), 'goods')).toBeNull()
    // 判定的理由與轉折提到的也算；名字長的先
    expect(rewardGoods(game.k, ['', '她遞來一個急救包和罐頭']).map((g) => g.id)).toEqual(['i_tw_medkit', 'i_tw_ration'])
  })

  it('交了付錢（cash 負數）與那件東西：現金少了、背包多了，結果兩行都在', async () => {
    const { game } = setup({
      items: [
        { kind: 'cash', amount: -5, from: player('買一罐熱咖啡') },
        { kind: 'item', id: 'i_fp_coffee', qty: 1, from: player('買一罐熱咖啡') },
      ],
    })
    game.commit({ kind: 'event', action: 'test.cash', location: {}, party: [], timeline: [], changes: [{ op: 'cash', delta: 100 }], outcome: { result: 'ok', summary: '身上帶點零錢' } })
    const cash = game.state.money.cash
    const r = await game.act({ kind: 'free', text: '在販賣機買一罐熱咖啡' })
    expect(r.status).toBe('applied')
    expect(game.state.money.cash).toBe(cash - 5)
    expect(game.state.inventory.some((s) => s.id === 'i_fp_coffee')).toBe(true)
    expect(r.reports[0]!.narration!.results).toEqual(expect.arrayContaining(['失去：現金 5', '拿到：熱咖啡']))
  })

  it('規則：算回報的 system 有進店、花費、時間三點（預設資料第 5～7 點），輸出那一句講 <facilities>、<goods> 與負數；寫正文的 system 有錢與東西的進出那一句', async () => {
    const { game, fake } = setup({ items: [], prompts: true })
    await game.act({ kind: 'free', text: '在販賣機買一罐熱咖啡' })
    const fw = (PROMPT_DEFAULTS.tasks.find((t) => t.task === 'reward')!.sections as Rec).framework as string[]
    expect(fw.find((l) => l.startsWith('5.'))).toBe(`5. ${REWARD_SPOT_RULE}`)
    expect(fw.find((l) => l.startsWith('6.'))).toBe(`6. ${REWARD_SPEND_RULE}`)
    expect(fw.find((l) => l.startsWith('7.'))).toBe(`7. ${REWARD_TIME_RULE}`)
    for (const rule of [REWARD_SPOT_RULE, REWARD_SPEND_RULE, REWARD_TIME_RULE]) expect(rewardReq(fake).system).toContain(rule)
    const out = rewardOutput(game.k, 'general')
    expect(out).toContain('<facilities>')
    expect(out).toContain('物品（item）的 id 用 <goods> 或參考範圍裡有的，不自己編 id。付出去的錢寫成負的 amount')
    expect(rewardOutput(game.k, 'scene')).not.toMatch(/<facilities>|<goods>/)
    const nfw = (PROMPT_DEFAULTS.tasks.find((t) => t.task === 'narrate')!.sections as Rec).framework as string[]
    expect(nfw.some((l) => l.includes(GOODS_FLOW_RULE))).toBe(true)
    expect(narrateReq(fake).system).toContain(GOODS_FLOW_RULE)
    // 程式的退路（換掉提示詞組也在）
    expect(JSON.stringify(NARRATE_PROMPT.sections)).toContain(GOODS_FLOW_RULE)
  })
})

describe('0fp C10：時間——結果寫這一次總共花的，和時鐘一樣', () => {
  it('判定 90 分鐘、結算多 1 小時：結果一行「時間：一共過了 2 小時 30 分鐘」、時鐘走 150 分鐘、寫正文的 minutes 是 150；算回報的 <input> 有判定的 minutes', async () => {
    const { game, fake } = setup({ items: [{ kind: 'time', hours: 1, from: { source: 'degree' } }], minutes: 90 })
    const t0 = minutesOf(game.state.time)
    const r = await game.act({ kind: 'free', text: '去中城段找一間潛艙店' })
    const results = r.reports[0]!.narration!.results!
    expect(results).toContain('時間：一共過了 2 小時 30 分鐘')
    expect(results.join('\n')).not.toContain('時間：過了')
    expect(minutesOf(game.state.time) - t0).toBe(150)
    expect(inputOf<{ report: Rec }>(narrateReq(fake)).report.minutes).toBe(150)
    expect(inputOf<Rec>(rewardReq(fake)).minutes).toBe(90)
  })

  it('結算沒有 time：沒有時間那一行（判定的時間照舊推時鐘），寫正文的 minutes 是判定的', async () => {
    const { game, fake } = setup({ items: [], minutes: 90 })
    const t0 = minutesOf(game.state.time)
    const r = await game.act({ kind: 'free', text: '四處看看' })
    expect(r.reports[0]!.narration!.results!.join('\n')).not.toContain('時間：')
    expect(minutesOf(game.state.time) - t0).toBe(90)
    expect(inputOf<{ report: Rec }>(narrateReq(fake)).report.minutes).toBe(90)
  })

  it('foldActionTime：幾筆 time 合成一行放在第一筆的位置；沒有 time、或對不到那一行，原樣回傳同一份', () => {
    const { game } = setup({ items: [] })
    const k = game.k
    const ctx = effectCtx(k, game.state, { source: 'builtin' })
    const r = k.effects.resolve([{ kind: 'cash', amount: 3 }, { kind: 'time', hours: 0.5 }, { kind: 'time', hours: 1 }], ctx)
    expect(r.lines).toEqual(['拿到：現金 3', '時間：過了 30 分鐘', '時間：過了 1 小時'])
    const folded = foldActionTime(k, game.state, r, { minutes: 20 })
    expect(folded.lines).toEqual(['拿到：現金 3', '時間：一共過了 1 小時 50 分鐘'])
    expect(folded.changes).toEqual(r.changes)
    expect(actionMinutes(k, game.state, { minutes: 20 }, r)).toBe(110)
    const none = k.effects.resolve([{ kind: 'cash', amount: 3 }], ctx)
    expect(foldActionTime(k, game.state, none, { minutes: 20 })).toBe(none)
    const odd = { ...r, lines: ['拿到：現金 3', '別的寫法'] }
    expect(foldActionTime(k, game.state, odd, { minutes: 20 })).toBe(odd)
  })
})
