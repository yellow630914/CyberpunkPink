// M7-small-7：服裝的風格表（規則表 style_tag）、給介面的清單、寫到的風格查不到只警告、買的時候沒寫 from 要在風格表裡。
// dev/work/M7-small-7.md、dev/adr/0063；LEWD_SYSTEM 第 2 節；UI-STYLE-1 Q1 與總指揮審定。
// describe 的標題以「不變式 <號碼>」開頭（dev/invariants.md 的 M7-small-7 那一節）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Game } from '../../src'
import {
  Game as GameClass, STYLE_KIND, chosenStyleProblems, contentWarnings, createKernel, styleChoices, styleEntryProblems, styleIds, styleList, styleName, styleRefs,
  styleTagOf, styleWarnings,
} from '../../src'
import { BASE_PACK, CORE_PACK, RULES_PACK, SOURCES_M7_STYLE } from '../../data'
import { allFeatures } from '../../src/features'
import { deckFeature } from '../../src/features/deck'
import { gearFeature } from '../../src/features/gear'
import { wearingStyles } from '../../src/features/gear/wearing'
import { planCheckout, tradeFeature } from '../../src/features/trade'
import { worldFeature } from '../../src/features/world'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

/** LEWD_SYSTEM 第 2 節的風格表（照表的順序）。 */
const LEWD_STYLES = [
  'maid', 'idol', 'pictorial', 'xianxia', 'nurse', 'nun', 'knight', 'miko', 'magical_girl', 'vtuber', 'nightlife', 'tokko', 'goth', 'cosplay',
  'street', 'neon_punk', 'corporate', 'couture', 'workwear', 'wasteland', 'ninkyo', 'ronin', 'sakuramachi',
]
/** 扮相軸的 14 個（有自己的流竄 AI）。 */
const COSTUME_AXIS = LEWD_STYLES.slice(0, 14)

const TABLE = (): Rec[] => structuredClone(CORE_PACK.content[STYLE_KIND] as unknown as Rec[])
const toy = (id: string, more: Rec = {}): Rec => ({ id, name: id, desc: `${id}。`, category: 'toy', grade: 1, size: 0, legal: 'free', price: 100, ...more })
const part = (id: string, more: Rec = {}): Rec => ({ id, name: id, type: 'skin', material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats: { style: 1 }, weight: 0, size: 0, state: 'new', ...more })
const garment = (id: string, style: unknown): Rec => ({ id, kind: 'armor', name: id, desc: `${id}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [{ type: 'fiber' }], optional: [], armor: 0, covers: ['upper'], weight_class: 'light', style })
const skin = (id: string, style: unknown): Rec => ({ id, name: id, style, ...(typeof style === 'string' ? { style_value: 2 } : {}), exposure: 0, cut: 'female', adult: false, price: 100 })
/** 條件放在行動種類的 requires 裡（核心的規則表；不用多裝功能）。 */
const action = (id: string, requires: Rec): Rec => ({ id, name: id, attr: 'charm', dc: 'normal', minutes: 10, max_minutes: 10, requires, blocked_text: '不行。' })

const SKILLS = (): Rec[] => structuredClone(CORE_PACK.content.skill as unknown as Rec[])

/** 寫了各種風格的一包：每一種寫法各一處查得到、一處查不到。 */
const REFS_PACK = (table: Rec[] = TABLE()): ContentPack => ({
  id: 'style_refs',
  content: {
    skill: SKILLS(),
    style_tag: table,
    item: [
      toy('it_swap', { style_pick: { count: 1, from: ['maid', '女僕'] } }),
      { id: 'it_choker', name: '項圈', desc: '一條項圈。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], weight: 0, style: { tag: 'punk', value: 1 } },
      toy('it_plain'),
    ],
    part: [part('pt_goth', { style_tag: 'goth' }), part('pt_cafe', { style_tag: 'cafe' })],
    blueprint: [garment('bp_ok', { tag: 'street', value: 1 }), garment('bp_bad', { tag: '街頭', value: 1 }), garment('bp_skin', 'from_skin')],
    skin: [skin('skin_ok', 'maid'), skin('skin_cn', '畫報系'), skin('skin_obj', { tag: 'idol_x', value: 2 }), skin('skin_custom', 'custom')],
    action_kind: [
      action('a_ok', { kind: 'all', of: [{ kind: 'style', tag: 'maid' }, { kind: 'has_outfit', style: 'magical_girl' }, { kind: 'skin_style', tag: 'vtuber' }] }),
      action('a_bad', { kind: 'any', of: [
        { kind: 'style', tag: '女僕' },
        { kind: 'not', of: { kind: 'has_outfit', style: 'magic_girl' } },
        { kind: 'skin_style', tag: '虛擬主播', min: 2 },
        { kind: 'wearing', any: [{ style: ['goth', 'punk'] }, { all: [{ style: { tag: 'kawaii', value_min: 1 } }] }] },
        { kind: 'has_outfit' },
      ] }),
    ],
  } as unknown as ContentPack['content'],
})

const refsGame = (table?: Rec[]): Game => new GameClass({ features: [gearFeature, deckFeature], content: [REFS_PACK(table)] })
const styleWarns = (g: Game): string[] => g.contentWarnings().filter((w) => w.includes('風格表'))

describe('不變式 2650：風格表是核心的規則表 style_tag（可蓋），規則包帶 LEWD_SYSTEM 第 2 節的 23 個風格', () => {
  it('核心登記、可蓋；規則包有這一張，基本世界沒有；有出處', () => {
    const k = createKernel([])
    expect(k.content.hasKind(STYLE_KIND)).toBe(true)
    expect(k.content.isOverridable(STYLE_KIND)).toBe(true)
    expect(Object.keys(RULES_PACK.content)).toContain(STYLE_KIND)
    expect(Object.keys(BASE_PACK.content)).not.toContain(STYLE_KIND)
    expect(SOURCES_M7_STYLE.style_tag).toMatch(/LEWD_SYSTEM 第 2 節/)
  })

  it('23 筆照表的順序；長官的 pictorial 叫「畫報系」；扮相軸的 14 個 tendency 是 true，其餘沒有', () => {
    const rows = TABLE()
    expect(rows.map((r) => r.id)).toEqual(LEWD_STYLES)
    expect(rows.find((r) => r.id === 'pictorial')!.name).toBe('畫報系')
    expect(rows.filter((r) => r.tendency === true).map((r) => r.id)).toEqual(COSTUME_AXIS)
    for (const r of rows) expect([r.id, styleEntryProblems(r)]).toEqual([r.id, []])
    // 規則包不自給自足（DATA 15.1）：和基本世界一起載
    const g = new GameClass({ features: allFeatures(), content: [RULES_PACK, BASE_PACK] })
    expect(styleIds(g.k.content)).toEqual(LEWD_STYLES)
  })

  it('格式：name 必填；desc 是不空的文字；tendency 是布林；多的鍵照收', () => {
    expect(styleEntryProblems({ id: 'x' }).join()).toContain('name')
    expect(styleEntryProblems({ id: 'x', name: '叉', desc: ' ' }).join()).toContain('desc')
    expect(styleEntryProblems({ id: 'x', name: '叉', tendency: 'yes' }).join()).toContain('tendency')
    expect(styleEntryProblems({ id: 'x', name: '叉', from: '某處' })).toEqual([])
    const k = createKernel([])
    expect(k.content.validate(STYLE_KIND, [{ id: 'x' }]).join()).toContain('name')
  })

  it('後面的包同 id 整筆取代（留在原位）、新的 id 加在後面；玩家的包也能加，載入報告是 ok', () => {
    const first: ContentPack = { id: 'styles', content: { style_tag: TABLE() } as unknown as ContentPack['content'] }
    const later: ContentPack = { id: 'later', content: { style_tag: [{ id: 'maid', name: '女僕裝' }, { id: 'bunny', name: '兔女郎', tendency: true }] } as unknown as ContentPack['content'] }
    const g = new GameClass({ features: [], content: [first, later] })
    expect(styleName(g.k.content, 'maid')).toBe('女僕裝')
    expect(styleIds(g.k.content)[0]).toBe('maid')
    expect(styleList(g.k.content).at(-1)).toEqual({ id: 'bunny', name: '兔女郎', tendency: true })
    const mine = { format: 'cpp-worldpack', id: 'mine', name: '我的包', version: 1, role: 'player', content: { style_tag: [{ id: 'kimono', name: '和服' }] } }
    const p = new GameClass({ features: [], content: [first], packs: [mine] })
    expect(p.loadReport.packs.map((r) => [r.id, r.status])).toEqual([['styles', 'ok'], ['mine', 'ok']])
    expect(styleName(p.k.content, 'kimono')).toBe('和服')
  })
})

describe('不變式 2651：給介面的清單——styleList、styleChoices（照 from）、styleName；條件的說明句用風格表的名字', () => {
  const k = new GameClass({ features: [gearFeature], content: [{ id: 't', content: { skill: SKILLS(), style_tag: TABLE() } as unknown as ContentPack['content'] }] }).k

  it('styleList 是整張表 { id, name, tendency }；styleName 查不到是 null', () => {
    const list = styleList(k.content)
    expect(list).toHaveLength(23)
    expect(list[0]).toEqual({ id: 'maid', name: '女僕', tendency: true })
    expect(list.find((r) => r.id === 'street')).toEqual({ id: 'street', name: '街頭', tendency: false })
    expect(styleName(k.content, 'magical_girl')).toBe('魔法少女')
    expect(styleName(k.content, '女僕')).toBeNull()
    expect(styleList(createKernel([]).content)).toEqual([])
  })

  it('styleChoices：有 from 照 from 的順序（查不到的名字是 id）；沒有 from 或沒給 pick 是整張表', () => {
    expect(styleChoices(k.content, { from: ['nurse', 'maid', 'bunny'] })).toEqual([
      { id: 'nurse', name: '護士', tendency: true }, { id: 'maid', name: '女僕', tendency: true }, { id: 'bunny', name: 'bunny', tendency: false },
    ])
    expect(styleChoices(k.content, {})).toEqual(styleList(k.content))
    expect(styleChoices(k.content)).toEqual(styleList(k.content))
  })

  it('條件 style、has_outfit 的說明句用名字；查不到用通用句，不露 id', () => {
    const g = makeGame({ features: [gearFeature], content: [{ id: 't', content: { style_tag: TABLE() } as unknown as ContentPack['content'] }] } as never).game
    const ctx = { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }
    expect(g.k.conditions.explain({ kind: 'style', tag: 'goth' }, ctx)).toBe('要有「哥德」的打扮')
    expect(g.k.conditions.explain({ kind: 'style', tag: 'gothic' }, ctx)).toBe('要有合適風格的打扮')
    expect(g.k.conditions.explain({ kind: 'has_outfit', style: 'magical_girl' }, ctx)).toBe('要帶著「魔法少女」風格的服裝')
    expect(g.k.conditions.explain({ kind: 'has_outfit', style: 'mg' }, ctx)).toBe('要帶著那個風格的服裝')
  })

  it('styleTagOf：只認 { tag }', () => {
    expect(styleTagOf({ tag: 'goth', value: 1 })).toBe('goth')
    expect(styleTagOf('from_skin')).toBeNull()
    expect(styleTagOf({ tag: ' ' })).toBeNull()
  })
})

describe('不變式 2652：寫到的風格查不到只警告——種類的欄位與任何深度的條件；每處一句，開頭是「<種類>/<id>：」', () => {
  it('載入不擋；每一種寫法查不到的各一句，查得到的、from_skin、custom、沒寫 style 的 has_outfit 不算', () => {
    const g = refsGame()
    const w = styleWarns(g)
    expect(w.map((x) => x.slice(0, x.indexOf('寫的風格')))).toEqual([
      'item/it_swap：style_pick.from[1] ',
      'item/it_choker：style.tag ',
      'blueprint/bp_bad：style.tag ',
      'part/pt_cafe：style_tag ',
      'skin/skin_cn：style ',
      'skin/skin_obj：style.tag ',
      'action_kind/a_bad：requires.of[0] 的條件 style ',
      'action_kind/a_bad：requires.of[1].of 的條件 has_outfit ',
      'action_kind/a_bad：requires.of[2] 的條件 skin_style ',
      'action_kind/a_bad：requires.of[3] 的條件 wearing ',
      'action_kind/a_bad：requires.of[3] 的條件 wearing ',
    ])
    expect(w.map((x) => /寫的風格「(.+?)」/.exec(x)![1])).toEqual(['女僕', 'punk', '街頭', 'cafe', '畫報系', 'idol_x', '女僕', 'magic_girl', '虛擬主播', 'punk', 'kawaii'])
    expect(w[0]).toContain('不在風格表（style_tag）裡')
    expect(w[0]).toContain('LEWD_SYSTEM 第 2 節')
    // 接在功能的警告後面；packWarnings 照開頭找得到是哪一筆
    expect(contentWarnings(g.k).slice(-w.length)).toEqual(w)
    expect(g.loadReport.warnings.filter((x) => x.msg.includes('風格表')).map((x) => [x.kind, x.id])[0]).toEqual(['item', 'it_swap'])
  })

  it('styleRefs 列出每一處（不看風格表）：欄位的在前、條件的在後', () => {
    const refs = styleRefs(refsGame().k)
    expect(refs.filter((r) => r.kind === 'action_kind' && r.id === 'a_ok').map((r) => [r.cond, r.style])).toEqual([['style', 'maid'], ['has_outfit', 'magical_girl'], ['skin_style', 'vtuber']])
    expect(refs.findIndex((r) => r.cond !== undefined)).toBeGreaterThan(refs.findIndex((r) => r.kind === 'skin'))
  })

  it('風格表是空的不查；風格表加了那個 id 就不警告', () => {
    expect(styleWarns(refsGame([]))).toEqual([])
    expect(styleWarnings(createKernel([]))).toEqual([])
    const more = [...TABLE(), { id: 'punk', name: '龐克' }, { id: 'cafe', name: '咖啡店' }, { id: 'kawaii', name: '可愛' }, { id: 'idol_x', name: '偶像 X' }, { id: 'magic_girl', name: '魔法少女（錯字）' }]
    expect(styleWarns(refsGame(more)).map((x) => /寫的風格「(.+?)」/.exec(x)![1])).toEqual(['女僕', '街頭', '畫報系', '女僕', '虛擬主播'])
  })

  it('玩家的包寫了查不到的風格：照收（不剔除），載入報告的警告記在那個包上', () => {
    const mine = { format: 'cpp-worldpack', id: 'mine', name: '我的包', version: 1, role: 'player', content: { item: [toy('it_mine', { style_pick: { count: 1, from: ['maid', 'nope'] } })] } }
    const g = new GameClass({ features: [gearFeature], content: [{ id: 't', content: { skill: SKILLS(), style_tag: TABLE() } as unknown as ContentPack['content'] }], packs: [mine] })
    expect(g.loadReport.packs.find((r) => r.id === 'mine')!.status).toBe('ok')
    expect(g.k.content.has('item', 'it_mine')).toBe(true)
    expect(g.loadReport.warnings.filter((x) => x.msg.includes('風格表'))).toEqual([expect.objectContaining({ kind: 'item', id: 'it_mine', pack: 'mine' })])
  })

  it('wearingStyles：字串、陣列、{ tag }、巢狀的 all／any 都找得到；格式不對的略過', () => {
    expect(wearingStyles({ kind: 'wearing', style: 'goth' })).toEqual(['goth'])
    expect(wearingStyles({ kind: 'wearing', all: [{ style: ['a', 'b'] }, { any: [{ style: { tag: 'c', value_min: 2 } }] }] })).toEqual(['a', 'b', 'c'])
    expect(wearingStyles([{ style: 'x' }, { slot: 'head', empty: true }])).toEqual(['x'])
    expect(wearingStyles({ style: 3 })).toEqual([])
  })
})

// ---- 買的時候 ----

const SHOP_MAP = {
  id: 'm_tstreet', kind: 'street', size: [6, 3],
  sheets: [{ id: 'street', name: '街', size: [6, 3], layout: ['#F...#', 'E.12.E', '######'], cells: [{ id: 'F1', at: [1, 0], mark: 'F', name: '攤位' }, { id: 'E1', at: [0, 1], mark: 'E', name: '西口' }, { id: 'E2', at: [5, 1], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 1], cover: 'sparse' }, { id: '!2', at: [3, 1], cover: 'dense' }] }],
}
const SHOP_PACK = (table: Rec[]): ContentPack => ({
  id: 'style_shop',
  content: {
    style_tag: table,
    special_map: [structuredClone(SHOP_MAP)],
    facility_type: [{ id: 'fac_shop', name: '商店' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, price_mult: 1, blocks: ['b_market'] }],
    block: [{ id: 'b_market', district: 'd_hive', name: '市場', kind: 'block', map: 'm_tstreet', exits: {}, facilities: { F1: { type: 'fac_shop', name: '服裝店' } } }],
    item: [toy('it_any', { name: '快速換裝', style_pick: { count: 2 } }), toy('it_from', { name: '一夜限定', style_pick: { count: 1, from: ['maid', 'kimono'] } })],
    shop_type: [{ id: 't_dress', name: '服裝店', catalog: ['toy'], buys: ['toy'], grade_max: 3, cash: true, shop_mult: 1, temper: 0 }],
    shop: [{ id: 's_dress', type: 't_dress', name: '服裝店', district: 'd_hive', block: 'b_market', facility: 'F1' }],
  } as unknown as ContentPack['content'],
})
const shop = (table: Rec[]) => makeGame({ features: [worldFeature, gearFeature, tradeFeature], content: [SHOP_PACK(table)], seed: 3, patch: { money: { cred: 5000, cash: 0 } } } as never).game

describe('不變式 2653：買的時候 style_pick 沒寫 from，選的要在風格表裡；寫了 from 照 from；風格表是空的不查', () => {
  it('chosenStyleProblems 的 known：沒 from 時查它；有 from 只看 from；沒給或空的不查', () => {
    const any = { count: 1 }
    expect(chosenStyleProblems(any, ['maid'], '換裝包', ['maid', 'idol'])).toEqual([])
    expect(chosenStyleProblems(any, ['女僕'], '換裝包', ['maid', 'idol'])).toEqual(['換裝包沒有「女僕」這個風格可以選。'])
    expect(chosenStyleProblems(any, ['女僕'], '換裝包', [])).toEqual([])
    expect(chosenStyleProblems(any, ['女僕'], '換裝包')).toEqual([])
    expect(chosenStyleProblems({ count: 1, from: ['kimono'] }, ['kimono'], '換裝包', ['maid'])).toEqual([])
  })

  it('trade：沒 from 的選了風格表沒有的擋下（一句）、選表裡的過；有 from 的照 from（表裡沒有的 from 也能選）', () => {
    const g = shop(TABLE())
    const plan = (item: string, styles: string[]) => planCheckout(g.k, g.state, 's_dress', { buy: [{ item, qty: 1, styles }], pay: 'cred' }).problems
    expect(plan('it_any', ['maid', 'punk'])).toEqual(['快速換裝沒有「punk」這個風格可以選。'])
    expect(plan('it_any', ['maid', 'goth'])).toEqual([])
    expect(plan('it_from', ['kimono'])).toEqual([])
    expect(plan('it_from', ['goth']).join()).toContain('goth')
    // 介面的清單和引擎收的一樣
    expect(styleChoices(g.k.content, { from: ['maid', 'kimono'] }).map((r) => r.id)).toEqual(['maid', 'kimono'])
    expect(styleChoices(g.k.content, {}).map((r) => r.id)).toEqual(LEWD_STYLES)
  })

  it('風格表是空的世界照舊（不查）', () => {
    const g = shop([])
    expect(planCheckout(g.k, g.state, 's_dress', { buy: [{ item: 'it_any', qty: 1, styles: ['maid', 'punk'] }], pay: 'cred' }).problems).toEqual([])
  })
})
