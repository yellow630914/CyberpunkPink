// 驗收測試：dev/work/M6-fix-data.md（cpp-data，戊組）。M6 收尾修正批的資料：沉積與殘骸、習慣 7 天、nl_relation、環礁四件的 where、垃圾滑道的區域、11 隻牆外的敵人、渡口、份量、漩渦事件。
// 全部是暫定資料（出處在 data/index.ts 的 SOURCES_M6_FIX）。物品一律用 engine/data 現有的（裁決 7），所以只驗「查得到、會給」，不驗名字對不對得上。
// 不變式 1310～1312（dev/invariants.md）：規則表點名的敵人與給的物品都查得到；環礁四件只在網內固定子網；習慣七天、nl_relation 受專情的門檻管。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Kernel } from '../../src'
import { Game, effectCtx, gridView } from '../../src'
import { allFeatures } from '../../src/features'
import { AREA_PACK, CORE_PACK, SOURCES_M6_FIX } from '../../data'
import { DEFAULT_DEEP, rollSediment } from '../../src/features/deep'
import { eligibleEvents, eventView, scopeOf } from '../../src/features/director'
import { areaView, sitesFeature } from '../../src/features/sites'
import { arrive } from '../../src/features/world'
import { DEFAULT_INTIMATE_AT, lifeRowsOf, newsOf, setLifeSettings, watchNpc, meetNpc, npcsFeature } from '../../src/features/npcs'
import { wreckRules } from '../../src/features/wreck'
import { makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, unknown>
type Ent = Rec & { id: string }
const game = () => new Game({ features: allFeatures(), content: [CORE_PACK] })
const rawOf = (g: Game, kind: string, id = 'default'): Rec => g.k.content.get(kind, id) as unknown as Rec

// ---- 載入 ----

describe('M6-fix-data：載入與出處', () => {
  it('整包載得進去，引用都找得到；每一批新資料在 SOURCES_M6_FIX 有出處、而且標暫定', () => {
    const g = game()
    expect(g.k.content.checkRefs()).toEqual([])
    for (const [key, text] of Object.entries(SOURCES_M6_FIX)) {
      expect(text.length, key).toBeGreaterThan(0)
    }
    for (const key of ['deep_rule.sediment', 'deep_sea.sediment', 'deep_sea.habit', 'wreck_rule.ship.debris', 'wreck_rule.ship.drop', 'npc_life/nl_relation', 'event/nt_atoll_*', 'area/ar_chute', 'net_site/ns_wall_ferry.when']) {
      expect(SOURCES_M6_FIX[key], key).toMatch(/暫定/)
    }
  })
})

// ---- 第 1 項：沉積、殘骸、八個海域 ----

describe('M6-fix-data 1：沉積、掉落、殘骸與八個海域（暫定的現有物品）', () => {
  it('deep_rule 沉積第 3～6 列有物品，每一件都查得到；第 1～2 列照舊是海域特有', () => {
    const g = game()
    const rows = rawOf(g, 'deep_rule').sediment as Array<{ sea?: boolean; items?: string[] }>
    expect(rows).toHaveLength(6)
    expect(rows[0]!.sea).toBe(true)
    expect(rows[1]!.sea).toBe(true)
    for (const r of rows.slice(2)) {
      expect(r.items!.length).toBeGreaterThanOrEqual(1)
      for (const id of r.items!) expect(g.k.content.has('item', id), id).toBe(true)
    }
  })

  it('八個海域各有特有的沉積（查得到的物品）與習慣標籤（小寫英數與 _ . : -），八個標籤不重複', () => {
    const g = game()
    const seas = g.k.content.list<Ent>('deep_sea')
    expect(seas).toHaveLength(8)
    const habits: string[] = []
    for (const s of seas) {
      const ids = Array.isArray(s.sediment) ? (s.sediment as string[]) : [s.sediment as string]
      expect(ids.length, String(s.id)).toBeGreaterThanOrEqual(1)
      for (const id of ids) expect(g.k.content.has('item', id), `${String(s.id)} ${id}`).toBe(true)
      expect(String(s.habit), String(s.id)).toMatch(/^[a-z0-9_.:-]+$/)
      habits.push(String(s.habit))
    }
    expect(new Set(habits).size).toBe(8)
  })

  it('固定種子跑深海檔案庫的沉積：每一個海域在同一個狀態下擲出一樣的東西，換幾個站的格子至少拿到一件', () => {
    const g = game()
    for (const sea of g.k.content.list<Ent>('deep_sea')) {
      const state = structuredClone(g.state) as GameState
      state.ext.deep = { seq: 1, run: { id: 'd1', since: 0, depth: 3, seas: [String(sea.id)], sea: String(sea.id), state: 'calm', layer: 1, boss: 'whale', float1: false, seed: 5 } }
      const first = rollSediment(g.k, state, { cell: 'x/1/1' })
      expect(rollSediment(g.k, state, { cell: 'x/1/1' }), String(sea.id)).toEqual(first)
      let got = 0
      for (let i = 0; i < 12; i++) got += rollSediment(g.k, state, { cell: `x/${i}/1` }).items.length
      expect(got, String(sea.id)).toBeGreaterThan(0)
    }
  })

  it('wreck_rule 殘骸第 3～6 列的 give 是 item 效果、驗得過、會給東西；船心必掉一兩筆查得到的物品；ship.big 沒填', () => {
    const g = game()
    const ship = wreckRules(g.k).ship
    expect(ship.debris).toHaveLength(6)
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    for (const row of ship.debris.slice(2)) {
      expect(row.give.length, row.name).toBeGreaterThanOrEqual(1)
      const r = g.k.effects.resolve(row.give, ctx)
      expect(r.errors, row.name).toEqual([])
      expect(r.changes.some((c) => c.op === 'item'), row.name).toBe(true)
    }
    expect(ship.drop.length).toBeGreaterThanOrEqual(1)
    for (const d of ship.drop) expect(g.k.content.has('item', d.item), d.item).toBe(true)
    expect(ship.big).toEqual([])
  })
})

// ---- 第 2 項：習慣七天 ----

describe('M6-fix-data 2：戰敗帶回的習慣七天（裁決 6）', () => {
  it('deep_rule.habit_days 與 evergleam_rule.defeat.habit_days 都是 7；程式預設的深海也是 7', () => {
    const g = game()
    expect(rawOf(g, 'deep_rule').habit_days).toBe(7)
    expect((rawOf(g, 'evergleam_rule').defeat as Rec).habit_days).toBe(7)
    expect(DEFAULT_DEEP.habit_days).toBe(7)
  })
})

// ---- 第 3 項：nl_relation ----

describe('M6-fix-data 3：nl_relation（裁決 10，暫定）', () => {
  it('資料：p 0.05、intimate（受專情的門檻管）、結果是近況一句；排在 nl_poached 後面、內建六列之後', () => {
    const g = game()
    const rows = lifeRowsOf(g.k)
    expect(rows.map((r) => r.id)).toEqual(['nl_job', 'nl_injured', 'nl_arrested', 'nl_debt', 'nl_sink', 'nl_implant', 'nl_poached', 'nl_relation'])
    expect(rows.at(-1)).toMatchObject({ id: 'nl_relation', p: 0.05, intimate: true })
    expect(typeof rows.at(-1)!.result.news).toBe('string')
  })

  // 日子的列引用的內容種類（街區、路數）與名冊的條件：這個小世界沒有裝那些功能，用替身
  const STUBS: Feature = {
    id: 'fix_stubs',
    install(k: Kernel) {
      for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
    },
  }
  // 專情的門檻預設是親密度 60（9.1 節；DEFAULT_INTIMATE_AT）：intimate 的列在親密度到了門檻的人身上不擲，沒到才擲。
  // 工單原寫「好感 60 以上才會發生」與 intimate 的語意相反（見回報）：這裡照引擎的語意測，資料的那一列把 p 蓋成 1。
  const rig = (affinity: number) => {
    const row = { ...(CORE_PACK.content.npc_life as Rec[]).find((r) => r.id === 'nl_relation')!, p: 1 }
    const pack: ContentPack = {
      id: 'fix_life',
      content: {
        faction: [{ id: 'f_x', name: '甲幫', short: '甲', class: 'street' }],
        district: [{ id: 'd_a', name: '甲區', grade: 1 }], block: [], path: [],
        npc: [{ id: 'npc_nana', name: '奈奈', kind: 'citizen', age: 28, wealth: 3, home: { district: 'd_a' }, haunts: [{ district: 'd_a' }] }],
        npc_life_rule: [{ id: 'default', life: { job: { chance: 0, promote_chance: 0 }, injured: { chance: 0 }, arrest: { base: 0, per: 0 }, debt: { chance: 0 }, sink: { chance: 0 }, implant: { chance: 0 } }, roster: { chance: 0 } }],
        npc_life: [row],
      } as unknown as ContentPack['content'],
    }
    const { game: g } = makeGame({
      features: [STUBS, meterFeature(testMeter({ kind: 'hostility', name: '敵對值', keyed: 'faction' })), npcsFeature], content: [pack], seed: 7, actors: [],
      patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' } },
    })
    const draft = (changes: never[]) => ({ kind: 'action' as const, action: 'test.step', location: { district: 'd_a' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
    g.commit(meetNpc(g.k, g.state, 'npc_nana'))
    g.commit(watchNpc(g.k, g.state, 'npc_nana'))
    g.commit(setLifeSettings(g.k, g.state, { npcLifeEvery: 1 }))
    const r = g.k.effects.resolve([{ kind: 'affinity', key: 'npc_nana', amount: affinity }], effectCtx(g.k, g.state, { source: 'builtin' }))
    if (r.changes.length) g.commit(draft(r.changes as never[]))
    g.commit(draft([{ op: 'time', minutes: 2 * 1440 }] as never[]))
    return g
  }

  it(`門檻（${DEFAULT_INTIMATE_AT}）以下的 NPC 照擲、會發生；到了門檻一列都不擲`, () => {
    expect(newsOf(rig(DEFAULT_INTIMATE_AT - 1).state, 'npc_nana').map((n) => n.text)).toContain(String((CORE_PACK.content.npc_life as Rec[]).find((r) => r.id === 'nl_relation')!.result && ((CORE_PACK.content.npc_life as Rec[]).find((r) => r.id === 'nl_relation')!.result as Rec).news))
    expect(newsOf(rig(DEFAULT_INTIMATE_AT).state, 'npc_nana')).toEqual([])
  })
})

// ---- 第 4 項：環礁四件 ----

describe('M6-fix-data 4：環礁四件只在網內固定子網（裁決 15）', () => {
  const ATOLL = ['nt_atoll_credential', 'nt_atoll_white_lace', 'nt_atoll_pink_lace', 'nt_atoll_archive']
  const ids = (g: Game, point: string, where?: Rec): string[] => eligibleEvents(g.k, g.state, scopeOf(g.k, 'net')!, point, { where }).map((e) => e.id)

  it('四件都寫 where { face: net, fixed: true }；credential 與 archive 的觸發點仍是 open（目前沒有人發）', () => {
    const g = game()
    for (const id of ATOLL) expect(g.k.content.get<Ent>('event', id)!.where, id).toEqual({ face: 'net', fixed: true })
    expect(g.k.content.get<Ent>('event', 'nt_atoll_credential')!.triggers).toEqual(['open'])
    expect(g.k.content.get<Ent>('event', 'nt_atoll_archive')!.triggers).toEqual(['open'])
  })

  it('街上、深海、永晝園、委託子網的 enter_floor 抽不到這四件；固定子網抽得到 enter_floor 的那兩件、open 的那兩件', () => {
    const g = game()
    const elsewhere: Array<Rec | undefined> = [undefined, { face: 'street' }, { face: 'net', region: 'deep' }, { face: 'net', region: 'evergleam' }, { face: 'net', fixed: false }, { face: 'net', region: 'subnet' }]
    for (const where of elsewhere) {
      for (const point of ['enter_floor', 'open']) for (const id of ATOLL) expect(ids(g, point, where), `${JSON.stringify(where)} ${point}`).not.toContain(id)
    }
    expect(ids(g, 'enter_floor', { face: 'net', fixed: true })).toEqual(expect.arrayContaining(['nt_atoll_white_lace', 'nt_atoll_pink_lace']))
    expect(ids(g, 'open', { face: 'net', fixed: true })).toEqual(expect.arrayContaining(['nt_atoll_credential', 'nt_atoll_archive']))
  })

  it('補的效果：粉蕾絲「不聽她」失敗有餘韻 1、檔案庫成功有素材一段，都驗得過', () => {
    const g = game()
    const pink = g.k.content.get<{ id: string; options: Array<{ id: string; outcomes: Record<string, Rec[]> }> }>('event', 'nt_atoll_pink_lace')!
    expect(pink.options.find((o) => o.id === 'refuse')!.outcomes.fail).toContainEqual({ kind: 'afterglow', amount: 1 })
    const arc = g.k.content.get<{ id: string; options: Array<{ id: string; outcomes: Record<string, Rec[]> }> }>('event', 'nt_atoll_archive')!
    expect(arc.options.find((o) => o.id === 'both')!.outcomes.success.map((e) => e.kind)).toContain('footage')
  })
})

// ---- 第 5 項：垃圾滑道 ----

describe('M6-fix-data 5：垃圾滑道的區域條目（裁決 16，暫定）', () => {
  // engine/data 沒有街區：用測試自帶的街區（hive、b_hive_2、七個 F）接上 AREA_PACK
  const WORLD: ContentPack = {
    id: 'fix_world',
    content: {
      special_map: [{
        id: 'm_hive', kind: 'block', size: [16, 5],
        sheets: [{ id: 'street', name: '四號塔', size: [16, 5], layout: ['################', '#F.F.F.F.F.F.F.#', 'E..............E', '#..............#', '################'],
          cells: [1, 3, 5, 7, 9, 11, 13].map((x, i) => ({ id: `F${i + 1}`, at: [x, 1], mark: 'F', name: `設施 ${i + 1}` })).concat([{ id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [15, 2], mark: 'E', name: '東口' }] as never[]) }],
      }],
      district: [{ id: 'hive', name: '蜂巢', grade: 1, price_mult: 1, blocks: ['b_hive_1', 'b_hive_2'] }],
      block: [
        { id: 'b_hive_1', district: 'hive', name: '天井市場', kind: 'block', map: 'm_hive', exits: {}, facilities: {} },
        { id: 'b_hive_2', district: 'hive', name: '四號塔', kind: 'block', map: 'm_hive', exits: {}, facilities: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`F${n}`, { type: 'convenience_store', name: `設施 ${n}` }])) },
      ],
    } as unknown as ContentPack['content'],
  }

  it('AREA_PACK 與 CORE_PACK、有街區的世界一起載入沒有問題句；CORE_PACK 自己不含 area（沒有街區載不進去）', () => {
    expect(CORE_PACK.content.area).toBeUndefined()
    const g = new Game({ features: allFeatures(), content: [CORE_PACK, WORLD, AREA_PACK] })
    expect(g.k.content.checkRefs()).toEqual([])
    expect(g.k.content.has('area', 'ar_chute')).toBe(true)
  })

  it('站在 F7 列「進入垃圾滑道」，進得去，areaView 看得到第 1 層（3 層）、暗、沒有光', () => {
    const { game: g } = makeGame({
      features: allFeatures(), content: [CORE_PACK, WORLD, AREA_PACK], seed: 3, pc: { attrs: { tech: 10, intellect: 10, body: 20 }, skills: {} },
      patch: { time: { day: 3, hour: 10, minute: 0 } },
    })
    g.commit(arrive(g.k, g.state, 'b_hive_2', 'F7'))
    const uses = gridView(g.k, g.state)!.here.uses.map((u) => u.id)
    expect(uses).toContain('sites.area:ar_chute')
    g.commit(sitesFeature.useHere(g.k, g.state, 'sites.area:ar_chute'))
    expect(areaView(g.k, g.state)).toMatchObject({ area: { id: 'ar_chute', name: '垃圾滑道' }, floor: { index: 1, count: 3 }, light: 'dark', dark: true, hasLight: false })
  })
})

// ---- 第 6 項：11 隻牆外的敵人 ----

describe('M6-fix-data 6：規則表點名的敵人都查得到', () => {
  it('wreck_rule、reef_rule、deep_rule、evergleam_rule 裡寫的每一個敵人 id 都在 enemy 裡；11 隻補進來的形狀合格', () => {
    const g = game()
    for (const kind of ['wreck_rule', 'reef_rule', 'deep_rule', 'evergleam_rule']) {
      const ids = new Set(JSON.stringify(rawOf(g, kind)).match(/"en_[a-z0-9_]+"/g)?.map((s) => s.slice(1, -1)))
      for (const id of ids) expect(g.k.content.has('enemy', id), `${kind} 的 ${id}`).toBe(true)
    }
    const ADDED = ['en_ghost_imprint', 'en_ghost_oldhound', 'en_ghost_shipheart', 'en_ghost_sysop', 'en_ghost_wreck', 'en_lace_wild_lamp', 'en_lace_wild_maid', 'en_lace_wild_nest', 'en_lace_wild_veil', 'en_whisper_navigator', 'en_whisper_salvager']
    for (const id of ADDED) {
      const e = g.k.content.get<Ent>('enemy', id)!
      expect(e, id).toBeTruthy()
      expect(['minion', 'elite', 'boss']).toContain(e.rank)
    }
    // 沒有 constructs 的網內敵人只有白蕾絲（資料檢查的警告不多出來）
    expect(g.contentWarnings().filter((m) => ADDED.some((id) => m.includes(id)))).toEqual([])
  })
})

// ---- 第 7 項：渡口 ----

describe('M6-fix-data 7：渡口不出現在潛網點清單、過牆照樣找得到', () => {
  it('ns_wall_ferry 有永遠不成立的 when；wallColony（過牆、回渡口用）照樣找得到；潛網點清單不列', () => {
    const g = game()
    const site = g.k.content.get<Ent>('net_site', 'ns_wall_ferry')!
    expect(site.when).toEqual({ kind: 'flag', key: 'ferry_by_wall_only' })
    expect(g.k.conditions.test(site.when as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(false)
    const listed = (g.k.content.list<Ent>('net_site')).filter((s) => !s.when || g.k.conditions.test(s.when as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }))
    expect(listed.map((s) => s.id)).not.toContain('ns_wall_ferry')
    // 過牆（wreck）、回渡口（deep）、群落（colony）找渡口只看 colony.wall，不看 when
    expect(g.k.content.list<{ id: string; colony?: { wall?: boolean } }>('net_site').some((s) => s.colony?.wall === true)).toBe(true)
  })
})

// ---- 第 8 項：份量 ----

describe('M6-fix-data 8：雜訊包與本子橡皮擦的份量（ITEMS 1341～1342 行）', () => {
  it('雜訊包 2、本子橡皮擦 I～III 是 2／3／4；IV 的 6 超過核心物品格式的上限（0～4），維持 0 待定', () => {
    const g = game()
    const size = (id: string) => g.k.content.get<Ent>('item', id)!.size
    expect(size('it_noise_pack')).toBe(2)
    expect(size('it_script_eraser_1')).toBe(2)
    expect(size('it_script_eraser_2')).toBe(3)
    expect(size('it_script_eraser_3')).toBe(4)
    expect(size('it_script_eraser_4')).toBe(0)
  })
})

// ---- 第 9 項：漩渦事件 ----

describe('M6-fix-data 9：漩渦事件補齊', () => {
  const view = (g: ReturnType<typeof makeGame>['game']) => {
    g.launch('event', { event: 'nt_wreck_vortex' }, { by: 'test', ref: 'x1' })
    return eventView(g.k, g.state)!
  }
  const make = () => makeGame({ features: allFeatures(), content: [CORE_PACK], seed: 7, pc: { skills: {} }, patch: { time: { day: 3, hour: 10, minute: 0 } } }).game

  it('資料：立刻脫離有介面與定力兩種檢定；硬撐與隔開給物品；隔開要有橋', () => {
    const g = game()
    const ev = g.k.content.get<{ id: string; options: Array<{ id: string; check?: unknown[]; need?: Rec; outcomes: Record<string, Rec[]> }> }>('event', 'nt_wreck_vortex')!
    const opt = (id: string) => ev.options.find((o) => o.id === id)!
    expect(opt('away').check).toEqual(['interface', 'intellect', 16])
    expect(opt('away_resolve').check).toEqual(['composure', 'resolve', 16])
    expect(opt('grab').outcomes.any!.map((e) => e.kind)).toContain('item')
    expect(opt('isolate').outcomes.any!.map((e) => e.kind)).toContain('item')
    expect(opt('isolate').need).toEqual({ kind: 'has_bridge' })
    for (const id of ['grab', 'isolate']) for (const e of opt(id).outcomes.any!.filter((x) => x.kind === 'item')) expect(g.k.content.has('item', String(e.id))).toBe(true)
  })

  it('沒有橋的人：「隔開」那一項灰掉（有原因），其餘可選', () => {
    const v = view(make())
    const isolate = v.options.find((o) => o.id === 'isolate')!
    expect(isolate.locked).toBeTruthy()
    for (const id of ['away', 'away_resolve', 'grab']) expect(v.options.find((o) => o.id === id)!.locked, id).toBeNull()
  })
})
