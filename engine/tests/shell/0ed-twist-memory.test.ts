// 0ed（dev/work/0ed-twist-memory.md；dev/adr/0106；待修 0ed M2，測試 session 0ds 重驗）：自由行動「我前往鯨落」，判定的轉折寫「抵達鯨落時……」，
// 人其實沒到（前往被擋下），算回報卻把轉折記成記憶（「記下了一件事：抵達鯨落時，門口的燈……」），報告的摘要也帶著它（沒有別的記憶時，摘要就是這一步的記憶）。不變式2955、2956。
// 使用者 2026-12-10：邊界案例，給 AI 足夠的提示就好，不強求。
//   1. 程式守門：算回報交的前往被擋下（splitStuckMoves 換成「沒去成」的那幾筆，unreached）時，算回報交的記憶不收；報告的摘要與 timeline 不帶判定的轉折，
//      這一步的記憶改由摘要記（npcs 的 memoryChanges），裡面是「沒去成」那一行。寫正文照舊拿得到轉折（0ds 的 stay 與「沒去成」守住「沒到」）。
//   2. 去得了的前往、沒有前往（只是提到地名）：記憶與轉折照舊。
//   3. 提示：判定的 <input> 多 places（玩家的話提到的街區或區，現在站的不算；沒有就沒有這個鍵），system 一直有它的說明句（JUDGE_PLACES_RULE，預設資料的 places 段）。
// 假的服務商；假世界（makeWorldGame：塔下的鄰街是市場）加測試自帶的網內的區（鯨落）。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { memoriesOf } from '../../src/features/npcs'
import { arrive } from '../../src/features/world'
import { inputOf, requestReport, sectionOf } from '../../src/shell/ai/fakeProvider'
import type { FakeProvider } from '../../src/shell/ai/fakeProvider'
import type { Judgment } from '../../src/core/action/action'
import { JUDGE_PLACES_RULE, placesSaid, settledJudgment, splitStuckMoves, withoutMemories } from '../../src/shell/ai/freeAction'
import { effectCtx } from '../../src'
import { CITY_PC, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, any>

const EXTRA: ContentPack = {
  id: 'ed_extra',
  content: {
    district: [{ id: 'ed_sea', name: '測試的內海', grade: 3, net: true, blocks: ['ed_whalefall'] }],
    block: [{ id: 'ed_whalefall', district: 'ed_sea', name: '鯨落', kind: 'block', map: 'm_tw_yard' }],
    net_site: [{ id: 'ns_ed_whalefall', name: '鯨落', kind: 'block', need: 'deck', block: 'ed_whalefall', marker: 'E1' }],
  } as never,
}

const judgeWith = (twist: string) => (req: Parameters<typeof inputOf>[0]) => {
  const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
  return { json: { degree: i.roll.degree, dc: i.ref_dc, reason: '照骰子。', twist, minutes: 10 } }
}
type Item = Record<string, unknown>
const moveTo = (block: string, quote: string): Item => ({ kind: 'move', block, from: { source: 'player', quote } })
const memoryOf = (text: string, quote: string): Item => ({ kind: 'memory', text, from: { source: 'judgment', quote } })

function setup(o: { twist: string; items: Item[]; prompts?: boolean }) {
  const reply = { json: { items: o.items } }
  const j = judgeWith(o.twist)
  const t = makeWorldGame({
    content: [EXTRA], pc: CITY_PC as never, ...(o.prompts ? { promptDefaults: PROMPT_DEFAULTS } : {}),
    fake: { byTask: { judge: [j as never, j as never, j as never], reward: [reply as never, reply as never, reply as never] } },
  })
  t.game.commit(arrive(t.game.k, t.game.state, 'tw_tower', 'E1'))
  return t
}
const judgeReq = (fake: FakeProvider | null) => fake!.requestsFor('judge')[0]!
const narrateReq = (fake: FakeProvider | null) => fake!.requestsFor('narrate')[0]!
const memoryTexts = (state: Parameters<typeof memoriesOf>[0]) => memoriesOf(state).map((m) => m.text)

const TWIST = '抵達鯨落時，門口的燈比平常暗了一格。'
const STUCK = '想前往鯨落，但沒去成：鯨落在內海裡，要從潛入的去處進去。人還在原來的地方，沒有移動。'

describe('0ed 1：前往被擋下——算回報的記憶不收，摘要不帶轉折，記憶照摘要記', () => {
  it('交了前往鯨落與兩筆記憶（一筆照抄轉折、一筆沒寫地名）：都不收；結果只有「沒去成」；位置不變、算回報只問一次', async () => {
    const { game, fake } = setup({
      twist: TWIST,
      items: [moveTo('ed_whalefall', '我前往鯨落'), memoryOf('抵達鯨落時，門口的燈比平常暗了一格', '門口的燈比平常暗了一格'), memoryOf('門口的燈暗了一格', '門口的燈')],
    })
    const r = await game.act({ kind: 'free', text: '我前往鯨落' })
    expect(r.status).toBe('applied')
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(game.state.location).toMatchObject({ block: 'tw_tower' })
    const report = r.reports[0]!
    expect(report.narration!.results).toContain(STUCK)
    expect(report.narration!.results!.join('\n')).not.toContain('記下了一件事')
    expect((r.run.steps.find((s) => s.id === 'reward')!.result as Rec).unreached).toEqual(['鯨落'])
  })

  it('報告的摘要與 timeline 不帶轉折；這一步的記憶是摘要（有「沒去成」、沒有「抵達鯨落」「門口的燈」）', async () => {
    const { game } = setup({ twist: TWIST, items: [moveTo('ed_whalefall', '我前往鯨落'), memoryOf('抵達鯨落時，門口的燈比平常暗了一格', '門口的燈比平常暗了一格')] })
    const r = await game.act({ kind: 'free', text: '我前往鯨落' })
    const report = r.reports[0]!
    expect(report.outcome.summary).not.toContain('門口的燈')
    expect(report.outcome.summary).toContain('沒去成')
    expect(report.timeline.some((b) => 'twist' in b)).toBe(false)
    const texts = memoryTexts(game.state)
    expect(texts).toHaveLength(1)
    expect(texts[0]).toContain('沒去成')
    expect(texts.join('\n')).not.toMatch(/抵達鯨落|門口的燈/)
  })

  it('寫正文照舊拿得到轉折（stay 與「沒去成」那一行守住「沒到」）', async () => {
    const { game, fake } = setup({ twist: TWIST, items: [moveTo('ed_whalefall', '我前往鯨落')] })
    await game.act({ kind: 'free', text: '我前往鯨落' })
    const report = requestReport<Rec>(narrateReq(fake))
    expect(report.twist).toBe(TWIST)
    expect(report.stay).toEqual({ not_reached: ['鯨落'] })
    expect(sectionOf(narrateReq(fake), 'results')).toContain('沒去成')
  })
})

describe('0ed 2：其他情形照舊', () => {
  it('去得了的前往（市場）：記憶照收、摘要帶轉折、人移動', async () => {
    const twist = '抵達市場時，攤販正在收攤。'
    const { game } = setup({ twist, items: [moveTo('tw_market', '我前往市場'), memoryOf('抵達市場時攤販正在收攤', '攤販正在收攤')] })
    const r = await game.act({ kind: 'free', text: '我前往市場' })
    expect(game.state.location).toMatchObject({ block: 'tw_market' })
    expect(r.reports[0]!.narration!.results!.join('\n')).toContain('記下了一件事')
    expect(r.reports[0]!.outcome.summary).toContain('攤販正在收攤')
    expect((r.run.steps.find((s) => s.id === 'reward')!.result as Rec).unreached).toBeUndefined()
    expect(memoryTexts(game.state)).toContain('抵達市場時攤販正在收攤')
  })

  it('只是提到鯨落、沒有交前往（打聽傳聞）：記憶照收、摘要帶轉折', async () => {
    const twist = '她壓低聲音說，鯨落最近有人失蹤。'
    const { game } = setup({ twist, items: [memoryOf('她說鯨落最近有人失蹤', '鯨落最近有人失蹤')] })
    const r = await game.act({ kind: 'free', text: '我跟她聊聊鯨落的傳聞' })
    expect(r.reports[0]!.outcome.summary).toContain('鯨落最近有人失蹤')
    expect(memoryTexts(game.state)).toContain('她說鯨落最近有人失蹤')
  })

  it('settledJudgment：有 unreached 才拿掉轉折；其餘原樣回傳同一份', () => {
    const j = { twist: '抵達鯨落時……', reason: '照骰子。' } as unknown as Judgment
    expect(settledJudgment(j, { unreached: ['鯨落'] }).twist).toBe('')
    expect(settledJudgment(j, { unreached: ['鯨落'] }).reason).toBe('照骰子。')
    expect(settledJudgment(j, { unreached: [] })).toBe(j)
    expect(settledJudgment(j, {})).toBe(j)
    expect(settledJudgment(j, undefined)).toBe(j)
  })

  it('splitStuckMoves 的 unreached：去不了的街區名字，不重複；withoutMemories 只拿掉記憶', () => {
    const { game } = setup({ twist: '', items: [] })
    const ctx = effectCtx(game.k, game.state, { source: 'player' })
    const out = splitStuckMoves(game.k, [{ kind: 'move', block: 'ed_whalefall' }, { kind: 'move', block: '鯨落' }, { kind: 'move', block: 'tw_market' }], ctx)
    expect(out.stuck).toHaveLength(2)
    expect(out.unreached).toEqual(['鯨落'])
    expect(out.kept).toEqual([{ kind: 'move', block: 'tw_market' }])
    expect(withoutMemories([{ kind: 'memory', text: 'x' }, { kind: 'cash', amount: 1 }, 'bad'])).toEqual([{ kind: 'cash', amount: 1 }, 'bad'])
  })
})

describe('0ed 3：判定的 <input> 帶 places，system 一直有它的說明句', () => {
  it('玩家的話提到鯨落、市場：places 照內容的順序列名字；現在站的塔下不算', async () => {
    const { game, fake } = setup({ twist: '', items: [] })
    await game.act({ kind: 'free', text: '我從塔下前往鯨落，再去市場' })
    expect(inputOf<Rec>(judgeReq(fake)).places).toEqual(placesSaid(game.k, game.state, '我從塔下前往鯨落，再去市場'))
    expect(inputOf<Rec>(judgeReq(fake)).places).toEqual(expect.arrayContaining(['鯨落', '市場']))
    expect(inputOf<Rec>(judgeReq(fake)).places).not.toContain('塔下')
  })

  it('沒提到地方：沒有這個鍵；system 照樣有說明句（程式的退路文字）', async () => {
    const { game, fake } = setup({ twist: '', items: [] })
    await game.act({ kind: 'free', text: '我坐下來吃碗麵' })
    expect(inputOf<Rec>(judgeReq(fake))).not.toHaveProperty('places')
    expect(judgeReq(fake).system).toContain(JUDGE_PLACES_RULE)
  })

  it('預設資料：judge 的 places 段和程式的退路文字相同，請求的 system 帶著它', async () => {
    const sections = PROMPT_DEFAULTS.tasks.find((t) => t.task === 'judge')!.sections as Rec
    expect(sections.places).toBe(JUDGE_PLACES_RULE)
    const { game, fake } = setup({ twist: '', items: [], prompts: true })
    await game.act({ kind: 'free', text: '我前往鯨落' })
    expect(judgeReq(fake).system).toContain('<input> 的 places（有才有）')
  })
})
