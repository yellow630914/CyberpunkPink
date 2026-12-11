// 0ec（dev/work/0ec-move-block-names.md；dev/adr/0103；待修 0ec，測試 session 0ds 重驗 M1）：自由行動「前往」，算回報的請求原本沒有街區 id，
// 模型交 move 一律寫名字，被當成不認得的 id 整批退回重試，第二次模型把 move 拿掉，人不會動。不變式（待編號）。
// 使用者 2026-12-10：「給 AI 足夠的提示就好，如果 AI 填錯就算了，用主動行動移動本來就算邊界案例，不用強求」。
//   1. 請求多一段 <places>（一行「id：名字」：玩家的話提到的、鄰街、這一區的；不含現在站的那一塊），輸出那一句與預設資料 framework 第 4 點說 block 用 <places> 的 id；提示詞 0.3.17。
//   2. 照 <places> 的 id：鄰街移動；鯨落換成一行「沒去成」（0ds 的流程），算回報只問一次。
//   3. 保底：寫唯一一塊街區的名字也照樣換；重名、前後有空白的照舊退回重試（填錯就算了，不另外處理）。
//   4. 潛入中身體躺在潛艙店：去不了現實的鄰街，一行「沒去成：……先登出。」；站在鯨落說前往鯨落：沒有「沒去成」、位置不變。
// 假的服務商；假世界（makeWorldGame：塔下的鄰街是市場、閘門）加測試自帶的網內的區（鯨落、兩塊雙子礁）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { diveChange } from '../../src/features/dive'
import { arrive } from '../../src/features/world'
import { inputOf, sectionOf } from '../../src/shell/ai/fakeProvider'
import type { FakeProvider } from '../../src/shell/ai/fakeProvider'
import { rewardOutput } from '../../src/shell/ai/rewardFormat'
import { CITY_PC, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, any>

const EXTRA: ContentPack = {
  id: 'ec_extra',
  content: {
    district: [{ id: 'ec_sea', name: '測試的內海', grade: 3, net: true, blocks: ['ec_whalefall', 'ec_reef_a', 'ec_reef_b'] }],
    block: [
      { id: 'ec_whalefall', district: 'ec_sea', name: '鯨落', kind: 'block', map: 'm_tw_yard' },
      { id: 'ec_reef_a', district: 'ec_sea', name: '雙子礁', kind: 'block', map: 'm_tw_yard' },
      { id: 'ec_reef_b', district: 'ec_sea', name: '雙子礁', kind: 'block', map: 'm_tw_yard' },
    ],
    net_site: [{ id: 'ns_ec_whalefall', name: '鯨落', kind: 'block', need: 'deck', block: 'ec_whalefall', marker: 'E1' }],
  } as never,
}

const judge = (req: Parameters<typeof inputOf>[0]) => {
  const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
  return { json: { degree: i.roll.degree, dc: i.ref_dc, reason: '照骰子。', twist: '', minutes: 10 } }
}
/** 算回報：只交一筆 move（block 照模型的寫法），依據是玩家的原話。 */
const reward = (block: string, quote: string) => ({ json: { items: [{ kind: 'move', block, from: { source: 'player', quote } }] } })

function setup(block: string, text: string, o: { prompts?: boolean } = {}) {
  const r = reward(block, text)
  const t = makeWorldGame({
    content: [EXTRA], pc: CITY_PC as never, ...(o.prompts ? { promptDefaults: PROMPT_DEFAULTS } : {}),
    fake: { byTask: { judge: [judge as never, judge as never, judge as never], reward: [r as never, r as never, r as never] } },
  })
  t.game.commit(arrive(t.game.k, t.game.state, 'tw_tower', 'E1'))
  return t
}
const narrateReq = (fake: FakeProvider | null) => fake!.requestsFor('narrate')[0]!
const rewardReq = (fake: FakeProvider | null) => fake!.requestsFor('reward')[0]!
const STUCK_WHALEFALL = '想前往鯨落，但沒去成：鯨落在內海裡，要從潛入的去處進去。人還在原來的地方，沒有移動。'

describe('0ec 1：算回報的請求帶 <places>，提示說 block 用它的 id（提示詞 0.3.17）', () => {
  it('<places>：一行「id：名字」，玩家的話提到的鯨落在最前面、接著鄰街；不含現在站的塔下', async () => {
    const { game, fake } = setup('ec_whalefall', '我前往鯨落')
    await game.act({ kind: 'free', text: '我前往鯨落' })
    expect(sectionOf(rewardReq(fake), 'places')).toBe('ec_whalefall：鯨落\ntw_market：市場\ntw_gate：閘門')
  })

  it('輸出那一句（一般的鏈）說前往的 block 用 <places> 的 id；場景收尾沒有這一句', async () => {
    const { game, fake } = setup('tw_market', '我前往市場')
    expect(rewardOutput(game.k, 'general')).toContain('前往（move）的 block 用 <places> 裡的 id')
    expect(rewardOutput(game.k, 'scene')).not.toContain('<places>')
    await game.act({ kind: 'free', text: '我前往市場' })
    expect(rewardReq(fake).system).toContain('前往（move）的 block 用 <places> 裡的 id')
  })

  it('預設資料：版本 0.3.17 以上；reward 的 framework 第 4 點；請求的 system 帶著它', async () => {
    const [maj, min, pat] = PROMPT_DEFAULTS.version.split('.').map(Number) as [number, number, number]
    expect(maj * 1_000_000 + min * 1000 + pat).toBeGreaterThanOrEqual(3017)
    const fw = (PROMPT_DEFAULTS.tasks.find((t) => t.task === 'reward')!.sections as Rec).framework as string[]
    expect(fw.find((l) => l.startsWith('4.'))).toBe('4. 只在玩家要去某個地方時交前往（move），block 用 <places> 裡的 id。')
    const { game, fake } = setup('tw_market', '我前往市場', { prompts: true })
    await game.act({ kind: 'free', text: '我前往市場' })
    expect(rewardReq(fake).system).toContain('block 用 <places> 裡的 id')
  })
})

describe('0ec 2：照 <places> 的 id 交的「前往」', () => {
  it('鄰街（tw_market）：算回報只問一次、人移動到市場；沒有「沒去成」、寫正文沒有 stay', async () => {
    const { game, fake } = setup('tw_market', '我前往市場')
    const r = await game.act({ kind: 'free', text: '我前往市場' })
    expect(r.status).toBe('applied')
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(game.state.location).toMatchObject({ district: 'tw_hive', block: 'tw_market' })
    expect(r.reports[0]!.narration!.results!.join('\n')).not.toContain('沒去成')
    expect(inputOf<{ report: Rec }>(narrateReq(fake)).report.stay).toBeUndefined()
  })

  it('鯨落（ec_whalefall，網內）：一行「沒去成」、算回報只問一次、位置不變；寫正文的 <results> 帶著它', async () => {
    const { game, fake } = setup('ec_whalefall', '我前往鯨落')
    const r = await game.act({ kind: 'free', text: '我前往鯨落' })
    expect(r.status).toBe('applied')
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(game.state.location).toMatchObject({ block: 'tw_tower' })
    expect(r.reports[0]!.narration!.results).toContain(STUCK_WHALEFALL)
    expect(sectionOf(narrateReq(fake), 'results')).toContain('沒去成')
    expect(inputOf<{ report: Rec }>(narrateReq(fake)).report.stay).toEqual({ not_reached: ['鯨落'] })
  })

  it('潛入中、身體躺在潛艙店：前往現實的鄰街換成一行「沒去成」（原因是先登出），位置不變、只問一次', async () => {
    const { game, fake } = setup('tw_market', '我前往市場')
    game.k.changes.applyAll(game.state, [diveChange({ since: 0, body: { location: { district: 'tw_hive', block: 'tw_tower' } }, access: { type: 'fac_tw_pod', safe: 1, name: '潛艙店' }, deck: 'rental' })])
    const r = await game.act({ kind: 'free', text: '我前往市場' })
    expect(r.status).toBe('applied')
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(game.state.location).toMatchObject({ block: 'tw_tower' })
    expect(r.reports[0]!.narration!.results).toContain('想前往市場，但沒去成：你的意識在網內，身體躺在潛艙店。先登出。人還在原來的地方，沒有移動。')
  })

  it('站在鯨落（自己的甲板）說前往鯨落：<places> 沒有鯨落；交了也沒有「沒去成」、位置不變、只問一次', async () => {
    const { game, fake } = setup('ec_whalefall', '我前往鯨落')
    game.k.changes.applyAll(game.state, [
      diveChange({ since: 0, body: { location: { district: 'tw_hive', block: 'tw_tower' } }, access: { type: 'fac_tw_pod', safe: 1, name: '潛艙店' }, deck: 'own' }),
      { op: 'location', to: { district: 'ec_sea', block: 'ec_whalefall' } } as Change,
    ])
    const r = await game.act({ kind: 'free', text: '我前往鯨落' })
    expect(r.status).toBe('applied')
    expect(sectionOf(rewardReq(fake), 'places') ?? '').not.toContain('ec_whalefall')
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(game.state.location).toMatchObject({ block: 'ec_whalefall' })
    expect(r.reports[0]!.narration!.results!.join('\n')).not.toContain('沒去成')
    expect(r.reports[0]!.changes.some((c) => c.op === 'location')).toBe(false)
  })
})

describe('0ec 3：模型還是寫名字時——保底只換唯一的名字，其餘照舊（不強求）', () => {
  it('寫唯一的名字（鯨落）：照樣換成 id，一行「沒去成」、只問一次', async () => {
    const { game, fake } = setup('鯨落', '我前往鯨落')
    const r = await game.act({ kind: 'free', text: '我前往鯨落' })
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(r.reports[0]!.narration!.results).toContain(STUCK_WHALEFALL)
  })

  it('寫唯一的名字（市場）：照樣移動', async () => {
    const { game, fake } = setup('市場', '我前往市場')
    await game.act({ kind: 'free', text: '我前往市場' })
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(game.state.location).toMatchObject({ block: 'tw_market' })
  })

  for (const [label, block] of [['重名（雙子礁，兩塊）', '雙子礁'], ['前後有空白', ' 市場 ']] as const) {
    it(`${label}：照舊當成不認得的街區，整批退回重試；人不動`, async () => {
      const { game, fake } = setup(block, '我前往那裡')
      await game.act({ kind: 'free', text: '我前往那裡' })
      expect(fake!.requestsFor('reward').length).toBeGreaterThan(1)
      expect(game.state.location).toMatchObject({ block: 'tw_tower' })
    })
  }
})
