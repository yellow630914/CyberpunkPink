// 0ec（dev/work/0ec-move-block-names.md；dev/adr/0103；待修 0ec，測試 session 0ds 重驗 M1）：算回報的請求裡原本沒有街區 id，模型交 move 一律寫名字，
// 被當成不認得的 id 整批退回重試，「前往」連去得了的鄰街也不會動。不變式（待編號）。
// 使用者 2026-12-10：「給 AI 足夠的提示就好，如果 AI 填錯就算了，用主動行動移動本來就算邊界案例，不用強求」。這裡驗 world 的那一半：
//   1. movePlaces（算回報的 <places>）：玩家的話提到的街區（最多 3 塊，網內的也算）、鄰街、這一區的街區；不含現在站的那一塊、不重複。
//   2. 保底（核心 EffectDef.normalize，來源不是 builtin 時驗證之前做）：block 寫的名字和唯一一塊街區的名字完全相同才換成 id；
//      重名（現實與網內同名也算）、前後有空白、全形半形不同、區的名字，都照原樣交給驗證（照舊是不認得的 id）。內建的來源、只驗格式時不換。
//   3. AI 與玩家要的「前往」和走過去同一套規矩：封住的橋、進行中的活動不放行世界的移動（潛入時身體躺在潛艙店）都去不了；
//      前往現在站的這一塊（沒寫 at）整筆拿掉（不是移動）。掛點與活動給的原因不帶最後的句號（外殼接成「沒去成：<原因>。」）。
// 假世界（makeWorldGame：塔下 tw_tower 的鄰街是市場、閘門〔橋〕；院子在別區、不相鄰）加測試自帶的資料：
//   網內的區 ec_sea：鯨落（net_site 要自己的甲板）、兩塊都叫「雙子礁」、一塊叫「市場」（和現實的市場同名）；
//   現實的區 ec_twins：中庭、兩塊都叫「雙子街」、中城段・南。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, GameState, Kernel } from '../../src'
import { clone, effectCtx, formatCtx, toMinutes } from '../../src'
import { diveChange } from '../../src/features/dive'
import type { DeckSource } from '../../src/features/dive'
import { MOVE_PLACES_SAID, arrive, blockByName, movePlaces } from '../../src/features/world'
import { CITY_PC, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, any>

const EXTRA: ContentPack = {
  id: 'ec_extra',
  content: {
    district: [
      { id: 'ec_sea', name: '測試的內海', grade: 3, net: true, blocks: ['ec_whalefall', 'ec_reef_a', 'ec_reef_b', 'ec_mirror'] },
      { id: 'ec_twins', name: '雙子區', grade: 1, blocks: ['ec_hub', 'ec_twin_a', 'ec_twin_b', 'ec_midsouth'] },
    ],
    block: [
      { id: 'ec_whalefall', district: 'ec_sea', name: '鯨落', kind: 'block', map: 'm_tw_yard' },
      { id: 'ec_reef_a', district: 'ec_sea', name: '雙子礁', kind: 'block', map: 'm_tw_yard' },
      { id: 'ec_reef_b', district: 'ec_sea', name: '雙子礁', kind: 'block', map: 'm_tw_yard' },
      { id: 'ec_mirror', district: 'ec_sea', name: '市場', kind: 'block', map: 'm_tw_yard' },
      { id: 'ec_hub', district: 'ec_twins', name: '中庭', kind: 'block', map: 'm_tw_yard' },
      { id: 'ec_twin_a', district: 'ec_twins', name: '雙子街', kind: 'block', map: 'm_tw_yard' },
      { id: 'ec_twin_b', district: 'ec_twins', name: '雙子街', kind: 'block', map: 'm_tw_yard' },
      { id: 'ec_midsouth', district: 'ec_twins', name: '中城段・南', kind: 'block', map: 'm_tw_yard' },
    ],
    net_site: [{ id: 'ns_ec_whalefall', name: '鯨落', kind: 'block', need: 'deck', block: 'ec_whalefall', marker: 'E1' }],
    district_state: [{ id: 'ec_block', name: '封鎖', text: '封鎖的一句話。', days: [1, 5], bridges: { close: 'all', dc: 16, fee: [50, 200] } }],
  } as never,
}

type G = ReturnType<typeof makeWorldGame>['game']
function mk(): G {
  const { game } = makeWorldGame({ content: [EXTRA], pc: CITY_PC as never })
  game.commit(arrive(game.k, game.state, 'tw_tower', 'E1'))
  return game
}
const stand = (g: G, district: string, block: string): void => g.k.changes.applyAll(g.state, [{ op: 'location', to: { district, block } } as Change])
const dive = (g: G, deck: DeckSource): void =>
  g.k.changes.applyAll(g.state, [diveChange({ since: 0, body: { location: { district: 'tw_hive', block: 'tw_tower' } }, access: { type: 'fac_tw_pod', safe: 1, name: '潛艙店' }, deck })])
const resolve = (g: { k: Kernel; state: GameState }, block: string, source: 'player' | 'ai' | 'builtin' = 'player', more: Rec = {}) =>
  g.k.effects.resolve([{ kind: 'move', block, ...more }], effectCtx(g.k, g.state, { source }))
const ids = (list: Array<{ id: string }>): string[] => list.map((p) => p.id)

describe('0ec 1：算回報的 <places>（movePlaces）', () => {
  const g = mk()

  it('塔下：鄰街（市場、閘門）與這一區的其他街區，不含現在站的塔下、不重複；每筆有 id 與名字', () => {
    const list = movePlaces(g.k, g.state)
    expect(ids(list)).toEqual(['tw_market', 'tw_gate'])
    expect(list[0]).toEqual({ id: 'tw_market', name: '市場' })
  })

  it('玩家的話提到的街區排在最前面（網內的鯨落、別區的院子也列；現在站的塔下不列）', () => {
    expect(ids(movePlaces(g.k, g.state, '我前往鯨落'))).toEqual(['ec_whalefall', 'tw_market', 'tw_gate'])
    expect(ids(movePlaces(g.k, g.state, '我從塔下走去院子'))).toEqual(['tw_yard', 'tw_market', 'tw_gate'])
  })

  it(`話裡提到的最多 ${MOVE_PLACES_SAID} 塊；兩塊同名的都列（id 不同，模型照 id 選）`, () => {
    const said = movePlaces(g.k, g.state, '鯨落、院子、中庭、雙子街都想去').filter((p) => !['tw_market', 'tw_gate'].includes(p.id))
    expect(said).toHaveLength(MOVE_PLACES_SAID)
    expect(ids(movePlaces(g.k, g.state, '雙子礁')).slice(0, 2)).toEqual(['ec_reef_a', 'ec_reef_b'])
  })

  it('沒有出口的街區：列這一區的其他街區', () => {
    const h = mk()
    stand(h, 'ec_twins', 'ec_hub')
    expect(ids(movePlaces(h.k, h.state))).toEqual(['ec_twin_a', 'ec_twin_b', 'ec_midsouth'])
  })
})

describe('0ec 2：保底——寫的是唯一一塊街區的名字才換成 id（核心 EffectDef.normalize）', () => {
  it('blockByName：完全相同、只有一塊；遠近不限', () => {
    const g = mk()
    expect(blockByName(g.k, '閘門')).toBe('tw_gate')
    expect(blockByName(g.k, '院子')).toBe('tw_yard')
    expect(blockByName(g.k, '鯨落')).toBe('ec_whalefall')
  })

  it('不換的（照舊是不認得的 id）：重名（雙子礁、雙子街；現實與網內同名的市場）、前後空白、全形半形或間隔號不同、區的名字', () => {
    const g = mk()
    for (const s of ['雙子礁', '雙子街', '市場', ' 閘門 ', '　閘門　', '中城段･南', '中城段·南', '蜂巢', '']) expect(blockByName(g.k, s), s).toBeUndefined()
    expect(resolve(g, '市場').errors.join()).toMatch(/沒有 市場 這塊街區/)
    expect(resolve(g, ' 閘門 ').errors.join()).toMatch(/沒有  閘門  這塊街區/)
  })

  it('玩家與 AI 的來源：寫唯一的名字照樣移動，定案的效果寫的是 id；validate 與 resolve 的判斷一樣', () => {
    for (const source of ['player', 'ai'] as const) {
      const g = mk()
      const res = resolve(g, '閘門', source)
      expect(res.errors, source).toEqual([])
      expect(res.effects[0]).toMatchObject({ kind: 'move', block: 'tw_gate' })
      expect(res.lines).toEqual(['前往：閘門'])
      expect(g.k.effects.validate([{ kind: 'move', block: '閘門' }], effectCtx(g.k, g.state, { source }))).toEqual([])
    }
  })

  it('effects.normalize：只換有 normalize 的效果，回新的陣列、不改傳進來的；內建與只驗格式時原樣', () => {
    const g = mk()
    const raw = [{ kind: 'move', block: '閘門' }, { kind: 'time', minutes: 5 }]
    const before = clone(raw)
    const out = g.k.effects.normalize(raw, effectCtx(g.k, g.state, { source: 'player' })) as Rec[]
    expect(out[0]).toEqual({ kind: 'move', block: 'tw_gate' })
    expect(out[1]).toBe(raw[1])
    expect(raw).toEqual(before)
    expect(g.k.effects.normalize(raw, effectCtx(g.k, g.state, { source: 'builtin' }))).toBe(raw)
    expect(g.k.effects.normalize(raw, formatCtx(g.k))).toBe(raw)
  })

  it('內建的來源不換：資料一律寫 id', () => {
    const g = mk()
    expect(resolve(g, '閘門', 'builtin').errors.join()).toMatch(/沒有 閘門 這塊街區/)
    expect(g.k.effects.validate([{ kind: 'move', block: '閘門' }], formatCtx(g.k)).join()).toMatch(/沒有 閘門 這塊街區/)
  })

  it('換到網內的鯨落：照舊驗不過「在內海裡，要從潛入的去處進去」（外殼換成一行沒去成）', () => {
    expect(resolve(mk(), '鯨落').errors.join()).toMatch(/鯨落在內海裡，要從潛入的去處進去/)
  })
})

describe('0ec 3：AI 與玩家要的「前往」和走過去同一套規矩', () => {
  it('前往現在站的這一塊（沒寫 at）：驗證放行、整筆拿掉，不改位置也不寫一行；內建的照舊移動', () => {
    const g = mk()
    const res = resolve(g, 'tw_tower')
    expect(res.errors).toEqual([])
    expect(res.changes).toEqual([])
    expect(res.lines).toEqual([])
    expect(resolve(g, 'tw_tower', 'builtin').changes.some((c) => c.op === 'location')).toBe(true)
  })

  it('站在網內的鯨落（自己的甲板）說「前往鯨落」：不是「在內海裡」的沒去成，整筆拿掉', () => {
    const g = mk()
    dive(g, 'own')
    stand(g, 'ec_sea', 'ec_whalefall')
    for (const block of ['ec_whalefall', '鯨落']) {
      const res = resolve(g, block)
      expect(res.errors, block).toEqual([])
      expect(res.changes, block).toEqual([])
    }
  })

  it('封住的橋：AI 與玩家去不了（原因是封鎖那一句、不帶句號）；內建的照舊過得去', () => {
    const g = mk()
    const from = toMinutes(g.state.time)
    g.k.changes.applyAll(g.state, [{ op: 'district.add', inst: { state: 'ec_block', district: 'tw_hive', from, until: from + 72 * 60, source: 'test' } } as Change])
    const err = resolve(g, 'tw_gate').errors.join()
    expect(err).toMatch(/封鎖：閘門封住了/)
    expect(err).not.toMatch(/封住了。/)
    expect(resolve(g, 'tw_market').errors).toEqual([])
    expect(resolve(g, 'tw_gate', 'builtin').errors).toEqual([])
  })

  it('潛入中、身體躺在潛艙店（腳下是現實）：去不了現實的鄰街，原因是潛入那一句「先登出」；內建的不問活動', () => {
    const g = mk()
    dive(g, 'rental')
    const err = resolve(g, 'tw_market').errors.join()
    expect(err).toMatch(/你的意識在網內，身體躺在潛艙店。先登出/)
    expect(err).not.toMatch(/先登出。/)
    expect(resolve(g, 'tw_market', 'builtin').errors).toEqual([])
    // 鯨落照舊是「在內海裡」那一句（要從潛入的去處進去比先登出有用）
    expect(resolve(g, 'ec_whalefall').errors.join()).toMatch(/鯨落在內海裡/)
  })

  it('掛點給的原因（world.enter_block）也不帶最後的句號：潛入的去處用租的甲板寫 net: true', () => {
    const g = mk()
    dive(g, 'rental')
    const err = resolve(g, 'ec_whalefall', 'builtin', { at: 'E1', net: true }).errors.join()
    expect(err).toMatch(/這裡只有自己的甲板進得去：租來的甲板不行$/)
  })
})
