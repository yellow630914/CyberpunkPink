// M7-small-16：正式世界開局的兩個問題——成品服裝（物品 category clothing）穿得上；開局住哪、站在哪由引擎照出身決定。
// 規格：dev/work/UI-formal-load.md 問題 2、3 與總指揮審定；ADR 0066（服裝怎麼認）；ITEMS 7.1 節（讀，不改）；EQUIPMENT 第 2、3、5 節；
//       CHARACTER 第 2 節與 2.3 節；DOWNTIME 7.1、7.2 節；dev/work/M7-small-16.md；dev/adr/0072；不變式 2685～2689。
// 內容：核心包（CORE_PACK：七個出身、風格表）加測試自帶的小世界（五塊街區、五個住處）與幾件假的服裝；
//       不變式 2689 讀正式包 engine/packs/base/pack.json 與 CHARACTER 2.3 節的表（只讀檔，不載入整個正式世界）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Condition, ContentPack, GameState, ReportDraft } from '../../src'
import { CLOTHING_WEAR_SLOTS, ContentError, Game, WEAR_SLOTS, effectCtx } from '../../src'
import { CORE_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport } from '../../src/features/creation'
import { armorOf, carryLoadOf, equip, equipBlock, gearOf, styleOf, unequip } from '../../src/features/gear'
import { readHome } from '../../src/features/home'

type Rec = Record<string, any>
const root = (p: string): string => fileURLToPath(new URL(`../../../${p}`, import.meta.url))

// ===================================================================================================================
// 測試自帶的小世界：五個區各一塊街區、一個住處；四號塔的單位標 start、寫了設施 F1
// ===================================================================================================================

const STREET: Rec = {
  id: 'm_t16_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '住處' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const D = [['t16_hive', '蜂巢', 'b_t16_tower'], ['t16_k42', '四十二番街', 'b_t16_k42'], ['t16_port', '舊港', 'b_t16_port'], ['t16_sakura', '櫻町', 'b_t16_sakura'], ['t16_under', '地下層', 'b_t16_under']] as const
const RES = { r_t16_tower: 'b_t16_tower', r_t16_k42: 'b_t16_k42', r_t16_port: 'b_t16_port', r_t16_sakura: 'b_t16_sakura', r_t16_under: 'b_t16_under' } as const
/** 出身 → 開局的住處（照 CHARACTER 2.3 節的對法：蜂巢與企業同一處、車族與舊港同一處）。 */
const ORIGIN_RES: Record<string, keyof typeof RES> = {
  hive: 'r_t16_tower', corp: 'r_t16_tower', nomad: 'r_t16_port', pleasure: 'r_t16_k42', oldport: 'r_t16_port', sakura: 'r_t16_sakura', under: 'r_t16_under',
}
const districtOf = (block: string): string => D.find((d) => d[2] === block)![0]

const clothing = (id: string, name: string, f: Rec): Rec => ({ id, name, desc: `${name}。`, category: 'clothing', grade: 1, size: 1, legal: 'free', price: 100, ...f })

const WORLD: ContentPack = {
  id: 'm7s16_world',
  content: {
    special_map: [STREET],
    district: D.map(([id, name, block]) => ({ id, name, grade: 1, blocks: [block] })),
    block: D.map(([district, name, id]) => ({ id, district, name: `${name}的街`, kind: 'block', map: 'm_t16_street', exits: {}, ...(id === 'b_t16_tower' ? { facilities: { F1: { type: 'hotel', name: '四號塔的單位' } } } : {}) })),
    residence: Object.entries(RES).map(([id, block]) => ({
      id, name: `${id} 的住處`, district: districtOf(block), block, level: 1, max_level: 2, rent: 150,
      ...(id === 'r_t16_tower' ? { start: true, facility: 'F1' } : {}),
    })),
    item: [
      clothing('wear_t16_top', '巷口連帽T', { covers: ['upper'], exposure: 1, style: { tag: 'street', value: 1 }, weight: 0.5 }),
      clothing('wear_t16_pants', '巷口工裝褲', { covers: ['lower'], exposure: 0, style: { tag: 'street', value: 1 } }),
      clothing('wear_t16_dress', '家政課女僕服', { covers: ['upper', 'lower'], exposure: 0, style: { tag: 'maid', value: 2 } }),
      clothing('wear_t16_coat', '社畜風衣', { covers: ['outer'], long: true, style: { tag: 'corporate', value: 1 }, weight: 1 }),
      clothing('wear_t16_bra', '灰色運動內衣', { covers: ['underwear_top'], exposure: 1, style: { tag: 'street', value: 0 } }),
      clothing('wear_t16_socks', '螢光條紋長襪', { tags: ['acc:leg'], style: { tag: 'neon_punk', value: 1 }, size: 0 }),
      clothing('wear_t16_bare', '沒寫怎麼穿的衣服', {}),
      { id: 'it_t16_tool', name: '扳手', desc: '一把扳手。', category: 'tool', grade: 1, size: 1, legal: 'free' },
    ],
  } as unknown as ContentPack['content'],
}

/** 核心包的七個出身多寫 residence（就是正式包轉進來的那一欄）。without 列的出身不寫。 */
const corePack = (without: string[] = [], over: Record<string, unknown> = {}): ContentPack => ({
  ...CORE_PACK,
  content: {
    ...CORE_PACK.content,
    origin: (CORE_PACK.content.origin as unknown as Rec[]).map((o) => ({ ...o, ...(without.includes(o.id) ? {} : { residence: over[o.id] ?? ORIGIN_RES[o.id] }) })),
  } as unknown as ContentPack['content'],
})

const FAVOR: Record<string, string | undefined> = { hive: 'lonestar', corp: 'hizakura', sakura: 'tokko', under: 'nora' }
const draft = (origin: string): CreationDraft => ({
  name: '露', gender: 'female', age: 22, origin, ...(FAVOR[origin] ? { originChoice: { favor: FAVOR[origin] } } : {}),
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, perform: 3, mechanics: 2, stealth: 2 },
  perks: [],
} as CreationDraft)

const mkGame = (pack: ContentPack = corePack(), extra: Game['features'] = []): Game => new Game({ features: [...allFeatures(), ...extra], content: [pack, WORLD] })
/** 開新局並建角（和介面一樣：建角是 newGame 的 setup）。 */
const started = (origin: string, pack?: ContentPack, extra?: Game['features']): Game => {
  const g = mkGame(pack, extra)
  g.newGame({ seed: 16, setup: (st, k) => buildCreationReport(k, st, draft(origin)) })
  return g
}

// 服裝的那一半：建好角（蜂巢）的一局，背包裡放幾件測試的服裝
const dressed = (): Game => {
  const g = started('hive')
  const give = ['wear_t16_top', 'wear_t16_pants', 'wear_t16_dress', 'wear_t16_coat', 'wear_t16_bra', 'wear_t16_socks', 'wear_t16_bare', 'it_t16_tool']
  g.commit(step(give.map((id) => ({ op: 'item', id, qty: 1 }))))
  return g
}
const step = (changes: ReportDraft['changes'], action = 'test.give'): ReportDraft => ({
  kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const wear = (g: Game, id: string): void => {
  expect(equipBlock(g.k, g.state, 'pc', id), id).toBeNull()
  g.commit(equip(g.k, g.state, 'pc', id))
}

// ===================================================================================================================
// A. 服裝物品穿得上
// ===================================================================================================================

describe('不變式 2685：寫了 covers 的服裝物品穿得上——格子裡記物品 id，連身佔兩格，脫下清掉每一格', () => {
  it('上身、下身各一件：equip 把物品 id 寫進 covers 的每一格；摘要是「穿上…」', () => {
    const g = dressed()
    const d = equip(g.k, g.state, 'pc', 'wear_t16_top')
    expect(d.outcome.summary).toBe('穿上巷口連帽T。')
    expect(d.changes).toEqual([{ op: 'gear.slot', id: 'pc', group: 'worn', slot: 'upper', item: 'wear_t16_top' }])
    g.commit(d)
    wear(g, 'wear_t16_pants')
    expect(gearOf(g.state, 'pc').worn).toEqual({ upper: 'wear_t16_top', lower: 'wear_t16_pants' })
    // 東西還在背包裡（穿著的也在），一件沒少
    expect(g.state.inventory.filter((s) => s.id === 'wear_t16_top').reduce((n, s) => n + s.qty, 0)).toBe(1)
  })

  it('連身（上身＋下身）整件換下同格的兩件；脫下時兩格都清掉，摘要是「脫下…」', () => {
    const g = dressed()
    wear(g, 'wear_t16_top')
    wear(g, 'wear_t16_pants')
    wear(g, 'wear_t16_dress')
    expect(gearOf(g.state, 'pc').worn).toEqual({ upper: 'wear_t16_dress', lower: 'wear_t16_dress' })
    const off = unequip(g.k, g.state, 'pc', 'wear_t16_dress')
    expect(off.outcome.summary).toBe('脫下家政課女僕服。')
    g.commit(off)
    expect(gearOf(g.state, 'pc').worn).toEqual({})
  })

  it('變更 gear.slot 照樣把關：covers 以外的格、背包裡沒有的服裝、不是服裝的物品都擋下', () => {
    const g = dressed()
    const v = (slot: string, item: string): string[] => g.k.changes.get('gear.slot')!.validate(g.state, { op: 'gear.slot', id: 'pc', group: 'worn', slot, item } as never)
    expect(v('upper', 'wear_t16_top')).toEqual([])
    expect(v('lower', 'wear_t16_top')).toEqual(['這一件不能穿在這一格。'])
    expect(v('upper', 'wear_t16_bare')).toEqual(['背包裡沒有這一件。'])
    expect(v('upper', 'it_t16_tool')).toEqual(['背包裡沒有這一件。'])
    g.commit(step([{ op: 'item', id: 'wear_t16_top', qty: -1 }]))
    expect(v('upper', 'wear_t16_top')).toEqual(['背包裡沒有這一件。'])
  })
})

describe('不變式 2686：穿上之後——風格讀物品的 style、曝露度讀 exposure（真空照舊）、長外套、護甲 0、重量、has_outfit、gear_take', () => {
  it('看得到的那幾件：服裝算 kind armor、標籤與值是物品的 style；風格合計、主要的標籤', () => {
    const g = dressed()
    wear(g, 'wear_t16_top')
    wear(g, 'wear_t16_pants')
    const s = styleOf(g.k, g.state, 'pc')
    expect(s.seen.filter((p) => p.group === 'worn')).toEqual([
      { group: 'worn', slot: 'upper', id: 'wear_t16_top', name: '巷口連帽T', kind: 'armor', tag: 'street', value: 1 },
      { group: 'worn', slot: 'lower', id: 'wear_t16_pants', name: '巷口工裝褲', kind: 'armor', tag: 'street', value: 1 },
    ])
    expect(s.tags).toEqual([['street', 2]])
    expect(s.main).toBe('street')
    expect(g.k.stats.stat(g.state, 'pc', 'style_value')).toBe(2)
  })

  it('曝露度：上身 1、沒穿內衣是真空 +1 → 2；穿上內衣 → 1；長外套扣上 → 上身 0、全身最多 1', () => {
    const g = dressed()
    wear(g, 'wear_t16_top')
    wear(g, 'wear_t16_pants')
    expect(styleOf(g.k, g.state, 'pc').exposure).toBe(2)
    wear(g, 'wear_t16_bra')
    expect(styleOf(g.k, g.state, 'pc').exposure).toBe(1)
    g.commit(unequip(g.k, g.state, 'pc', 'wear_t16_bra'))
    wear(g, 'wear_t16_coat')
    g.commit(step([{ op: 'gear.coat', id: 'pc', coat: 'closed' }], 'gear.coat'))
    const s = styleOf(g.k, g.state, 'pc')
    expect(s.exposure).toBe(0)
    // 長外套扣上：上身與下身都被蓋住，看得到的只剩外套
    expect(s.seen.filter((p) => p.group === 'worn').map((p) => p.id)).toEqual(['wear_t16_coat'])
    expect(g.k.stats.stat(g.state, 'pc', 'exposure')).toBe(0)
  })

  it('護甲 0（服裝擋不了子彈）；重量照物品的 weight；has_outfit 算它（寫了風格的只數那個風格）', () => {
    const g = dressed()
    const load0 = carryLoadOf(g.k, g.state, 'pc')
    wear(g, 'wear_t16_top')
    wear(g, 'wear_t16_coat')
    expect(armorOf(g.k, g.state, 'pc')).toBe(0)
    expect(g.k.stats.stat(g.state, 'pc', 'armor')).toBe(0)
    expect(carryLoadOf(g.k, g.state, 'pc') - load0).toBeCloseTo(1.5)
    const has = (c: Rec): boolean => g.k.conditions.test({ kind: 'has_outfit', ...c } as Condition, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)
    expect(has({})).toBe(true)
    expect(has({ style: 'maid' })).toBe(true)
    expect(has({ style: 'street', min: 3 })).toBe(true) // 連帽T、工裝褲、內衣
    expect(has({ style: 'idol' })).toBe(false)
  })

  it('gear_take 拿得走穿著的服裝：格子清掉、背包少一件，句子寫名字', () => {
    const g = dressed()
    wear(g, 'wear_t16_dress')
    const res = g.k.effects.resolve([{ kind: 'gear_take', uid: 'wear_t16_dress' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(res.errors).toEqual([])
    expect(res.lines).toEqual(['被拿走：家政課女僕服'])
    g.commit(step(res.changes, 'test.take'))
    expect(gearOf(g.state, 'pc').worn).toEqual({})
    expect(g.state.inventory.some((s) => s.id === 'wear_t16_dress')).toBe(false)
  })
})

describe('不變式 2687：襪戴在腿的飾品格；穿不上的服裝講清楚；covers、exposure、long 的格式', () => {
  it('標籤 acc:leg 的服裝（襪）戴在 leg 格，風格算進看得到的那幾件；脫下摘要是「摘下…」', () => {
    const g = dressed()
    wear(g, 'wear_t16_socks')
    expect(gearOf(g.state, 'pc').acc).toEqual({ leg: 'wear_t16_socks' })
    expect(styleOf(g.k, g.state, 'pc').seen.find((p) => p.group === 'acc')).toMatchObject({ slot: 'leg', id: 'wear_t16_socks', tag: 'neon_punk', value: 1 })
    expect(unequip(g.k, g.state, 'pc', 'wear_t16_socks').outcome.summary).toBe('摘下螢光條紋長襪。')
  })

  it('沒寫 covers、也不是戴在飾品格的服裝：擋下並說資料缺；不是服裝也不是飾品：「這一件不能穿戴。」；背包沒有：「背包裡沒有這一件。」', () => {
    const g = dressed()
    expect(equipBlock(g.k, g.state, 'pc', 'wear_t16_bare')).toBe('沒寫怎麼穿的衣服的資料沒寫穿在哪一格，還不能穿。')
    expect(equipBlock(g.k, g.state, 'pc', 'it_t16_tool')).toBe('這一件不能穿戴。')
    expect(equipBlock(g.k, g.state, 'pc', 'wear_nobody_has')).toBe('背包裡沒有這一件。')
    // 載入時警告（不擋）：這一件穿不上
    const warns = g.contentWarnings()
    expect(warns.some((w) => w.includes('item/wear_t16_bare') && w.includes('covers'))).toBe(true)
    expect(warns.some((w) => w.includes('item/wear_t16_top'))).toBe(false)
  })

  it('核心的格式（item 的 validate）：covers 是穿著格（不含護甲格、不重複、至少一格）、exposure 0～3 的整數、long 布林；三欄只有服裝能寫', () => {
    const g = mkGame()
    const v = (e: Rec): string[] => g.k.content.validate('item', [{ id: 'x', name: 'x', category: 'clothing', ...e }])
    expect(v({ covers: ['upper', 'lower'], exposure: 3, long: false })).toEqual([])
    expect(v({ covers: ['armor'] }).join()).toContain('covers 要是穿著格的陣列')
    expect(v({ covers: ['upper', 'upper'] }).join()).toContain('covers 要是穿著格的陣列')
    expect(v({ covers: [] }).join()).toContain('covers 要是穿著格的陣列')
    expect(v({ exposure: 4 }).join()).toContain('exposure 要是 0～3 的整數')
    expect(v({ exposure: 1.5 }).join()).toContain('exposure 要是 0～3 的整數')
    expect(v({ long: 'yes' }).join()).toContain('long 要是 true 或 false')
    for (const f of ['covers', 'exposure', 'long']) {
      const bad = g.k.content.validate('item', [{ id: 'y', name: 'y', category: 'accessory', [f]: f === 'covers' ? ['upper'] : f === 'long' ? true : 1 }])
      expect(bad.join(), f).toContain(`${f} 只有服裝（category: clothing）能寫`)
    }
    // 服裝能佔的格＝穿著 10 格扣掉護甲格（核心兩處各寫一份，這裡鎖一致）
    expect([...CLOTHING_WEAR_SLOTS]).toEqual(WEAR_SLOTS.filter((s) => s !== 'armor'))
  })
})

// ===================================================================================================================
// B. 開局住哪、站在哪
// ===================================================================================================================

describe('不變式 2688：開局的住處與位置由引擎照出身決定（建角提交那一份報告裡就換好家、放好人）', () => {
  it('七個出身各開一局：家是出身的 residence（只有這一處、是家、沒收押金），人站在那一處的街區', () => {
    for (const [origin, rid] of Object.entries(ORIGIN_RES)) {
      const g = started(origin)
      const h = readHome(g.state)
      expect(Object.keys(h.bases), origin).toEqual([rid])
      expect(h.main, origin).toBe(rid)
      expect(h.bases[rid], origin).toMatchObject({ residence: rid, home: true, deposit: 0, block: RES[rid] })
      expect(g.state.location, origin).toMatchObject({ district: districtOf(RES[rid]), block: RES[rid] })
      // 地圖開好了、人站在上面
      expect(g.state.maps.at, origin).not.toBeNull()
      // 換家與放人都在建角那一份報告裡（之後的 report.after——任務自動開始、名冊——看得到）
      const rep = g.state.reports.find((r) => r.action === 'creation.commit')!
      expect(rep.changes.some((c) => c.op === 'location'), origin).toBe(true)
    }
  })

  it('住處寫了設施（facility）就站在那個設施上；沒寫站在街區的第一個入口', () => {
    expect(started('hive').state.location).toEqual({ district: 't16_hive', block: 'b_t16_tower', facility: 'F1' })
    expect(started('pleasure').state.location).toEqual({ district: 't16_k42', block: 'b_t16_k42' })
    // 0cg：開局人在家裡面，街上原本站的那一格記在 inside.back
    expect(readHome(started('pleasure').state).inside?.back).toMatchObject({ x: 0, y: 2 })
  })

  it('出身沒寫 residence：從標了 start 的住處開場（DOWNTIME 7.1 節的起點）', () => {
    const g = started('sakura', corePack(['sakura']))
    expect(readHome(g.state).main).toBe('r_t16_tower')
    expect(g.state.location).toMatchObject({ block: 'b_t16_tower' })
  })

  it('開局時已經站在某一塊街區（示意世界在 game.new 放人）：位置不動，只換家', () => {
    const placeAtPort = { id: 't16_place', install(k: Game['k']) { k.hooks.on('game.new', 't16_place', ({ state }: { state: GameState }) => k.effects.resolve([{ kind: 'move', block: 'b_t16_port' }], effectCtx(k, state, { source: 'builtin' })).changes) } }
    const g = started('sakura', corePack(), [placeAtPort as never])
    expect(g.state.location).toMatchObject({ block: 'b_t16_port' })
    expect(readHome(g.state).main).toBe('r_t16_sakura')
  })

  it('家在建角之前已經被改過（不是開局給的那一份）：不換家，人站到那個家的街區', () => {
    // 這個掛鉤在 home 之後裝：game.new 的家整份換成櫻町的一處（收了押金）
    const rentSakura = { id: 't16_rent', install(k: Game['k']) { k.hooks.on('game.new', 't16_rent', () => [{ op: 'ext', key: 'home', value: { bases: { r_t16_sakura: { id: 'r_t16_sakura', residence: 'r_t16_sakura', district: 't16_sakura', block: 'b_t16_sakura', level: 1, max_level: 2, home: true, rent_weekly: 150, deposit: 300 } }, main: 'r_t16_sakura', seq: 0 } }]) } }
    const g = started('hive', corePack(), [rentSakura as never])
    const h = readHome(g.state)
    expect(Object.keys(h.bases)).toEqual(['r_t16_sakura'])
    expect(h.main).toBe('r_t16_sakura')
    expect(h.bases.r_t16_sakura).toMatchObject({ deposit: 300 })
    expect(g.state.location).toMatchObject({ district: 't16_sakura', block: 'b_t16_sakura' })
  })

  it('沒有建角的開局照舊：game.new 只給 start 的那一處當家，不放人', () => {
    const g = mkGame()
    g.newGame({ seed: 16 })
    expect(readHome(g.state).main).toBe('r_t16_tower')
    expect(g.state.location).toEqual({})
  })

  it('出身的 residence 查不到、或不是文字：擋載入', () => {
    expect(() => mkGame(corePack([], { hive: 'r_nowhere' }))).toThrow(ContentError)
    let problems: string[] = []
    try {
      mkGame(corePack([], { hive: 'r_nowhere', corp: 3 }))
    } catch (e) {
      problems = (e as ContentError).problems
    }
    expect(problems).toEqual(expect.arrayContaining(['origin/hive：residence 引用了不存在的住處 r_nowhere', 'origin/corp：residence 要是住處（residence）的 id']))
  })
})

// ===================================================================================================================
// 資料：正式包與設計書
// ===================================================================================================================

describe('不變式 2689：正式包的資料——七個出身的 residence 照 CHARACTER 2.3 節；服裝都寫了怎麼穿；介面不再接開局', () => {
  const pack = JSON.parse(readFileSync(root('engine/packs/base/pack.json'), 'utf8')) as { content: Record<string, Rec[]> }
  const items = new Map(pack.content.item!.map((e) => [e.id as string, e]))
  const residences = new Set(pack.content.residence!.map((r) => r.id as string))

  it('七個出身都寫了 residence，查得到，而且和 CHARACTER 2.3 節的表一致（蜂巢、企業是四號塔的單位）', () => {
    const doc = readFileSync(root('docs/systems/CHARACTER.md'), 'utf8').split('\n')
    const at = doc.findIndex((l) => l.startsWith('### 2.3 '))
    expect(at).toBeGreaterThan(0)
    const table: Record<string, string> = {}
    let on = false // 2.3 節有兩張表（住處、開局的家具；FIX-start-bed）：只讀表頭第二欄是 residence 的那一張
    for (const l of doc.slice(at + 1)) {
      if (l.startsWith('## ') || l.startsWith('### ')) break
      if (l.startsWith('| 出身 |')) on = l.split('|')[2]!.includes('residence')
      const m = /^\| (\S+) \| `([a-z0-9_]+)` \|/.exec(l)
      if (m && on) table[m[1]!] = m[2]!
    }
    const origins = pack.content.origin!
    expect(origins).toHaveLength(7)
    for (const o of origins) {
      expect(residences.has(o.residence), `${o.id} → ${o.residence}`).toBe(true)
      expect(table[o.name], o.id).toBe(o.residence)
    }
    expect(Object.fromEntries(origins.map((o) => [o.id, o.residence]))).toMatchObject({ hive: 'rs_hive_tower4', corp: 'rs_hive_tower4' })
  })

  it('每一件服裝都穿得上：寫了 covers（服裝能佔的格），或是戴在飾品格的（acc:leg）；風格是風格表裡的', () => {
    const styleIds = new Set((JSON.parse(readFileSync(root('engine/data/rules/style_tags.json'), 'utf8')) as Rec[]).map((s) => s.id as string))
    const clothes = [...items.values()].filter((e) => e.category === 'clothing')
    expect(clothes.length).toBeGreaterThanOrEqual(214)
    for (const e of clothes) {
      const acc = (e.tags ?? []).includes('acc:leg')
      expect(acc || (Array.isArray(e.covers) && e.covers.length > 0), e.id).toBe(true)
      for (const s of e.covers ?? []) expect((CLOTHING_WEAR_SLOTS as readonly string[]).includes(s), `${e.id}：${s}`).toBe(true)
      if (e.style !== undefined) expect(styleIds.has(e.style.tag), `${e.id}：${e.style.tag}`).toBe(true)
    }
  })

  it('出身白給的與建議組合裡的服裝都寫了 covers（開局拿到的衣服都穿得上）', () => {
    for (const o of pack.content.origin!) {
      const ids = [...o.kit_free, ...o.suggested.gear].map((x: Rec) => x.id as string).filter((id) => items.get(id)?.category === 'clothing')
      expect(ids.length, o.id).toBeGreaterThanOrEqual(3)
      for (const id of ids) expect(items.get(id)!.covers, `${o.id}：${id}`).toBeTruthy()
    }
  })

  it('介面不再自己決定開局站哪（formalStartFeature 拿掉了）', () => {
    expect(readFileSync(root('ui/src/data/formal.ts'), 'utf8')).not.toMatch(/export function formalStartFeature/)
    expect(readFileSync(root('ui/src/stores/engine.ts'), 'utf8')).not.toMatch(/formalStartFeature\(/)
  })
})
