// dev/work/fix-decisions.md D2：潛網者夥伴有橋、一起潛入；車族開局有一台二手街車。
// 正式的內容包（packs/base/pack.json；環境變數 CPP_D2_PACK 可以換成建到 scratchpad 的包）與全部的功能。
// 資料的部分在包重建之前跳過；引擎的部分用這份測試自己寫進去的資料，不靠重建。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, clone } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { askStep, buildCreationReport, creationLimits, creationSummary } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { bridgeCapacityOf, bridgeOf, cyberOf } from '../../src/features/cyberware'
import { DIVE_EXT, enter, exit } from '../../src/features/dive'
import { deepView } from '../../src/features/deep'
import { netrunView } from '../../src/features/netrun'
import { npcEntryProblems } from '../../src/features/npcs'
import { muster } from '../../src/features/roster'
import { loadWorld } from '../../src/shell/packs'
import { buyBlock, readVehicles } from '../../src/features/vehicles'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })

const PATH = process.env.CPP_D2_PACK || fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const FORMAL = (JSON.parse(readFileSync(PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const PARAMS = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }
const BRIDGES: Record<string, string> = {
  npc_zero: 'cyb_orihime_standard_300', npc_cheng: 'cyb_hive_generic_100', npc_penny: 'cyb_hive_generic_100', npc_akari: 'cyb_hive_generic_200',
  npc_sumire: 'cyb_orihime_standard_300', npc_yoi: 'cyb_nightingale_deepwater_silent_night', npc_nova: 'cyb_nightingale_deepwater_silent_night',
}
const ready = FORMAL.vehicle!.some((v) => v.id === 'vh_street_used')

const USED = { id: 'vh_street_used', name: '二手街車', class: 'motorcycle', brand: 'generic', grade: 1, price: 1820, trip_min: 18, cargo: 2, cover_hp: 25, seats: 2 }
/** old：D2 之前的資料（沒有橋、沒有車）；new：有。不管包重建了沒有都一樣。 */
function content(kind: 'old' | 'new', extra: (c: Record<string, Rec[]>) => void = () => {}): Record<string, Rec[]> {
  const c = clone(FORMAL) as Record<string, Rec[]>
  for (const n of c.npc!) {
    delete n.bridge
    delete n.bridge_bp
    delete n.deck_bp // 甲板在 fix-r52-E4.test.ts
    if (kind === 'new' && BRIDGES[n.id]) Object.assign(n, { bridge: { ...PARAMS }, bridge_bp: BRIDGES[n.id] })
  }
  if (kind === 'new' && !c.vehicle!.some((v) => v.id === USED.id)) c.vehicle!.push({ ...USED })
  for (const o of c.origin!) {
    delete o.start_vehicle
    if (kind === 'new' && o.id === 'nomad') o.start_vehicle = USED.id
  }
  extra(c)
  return c
}
const builtin = (c: Record<string, Rec[]>) => [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: c }]
const blank = (c: Record<string, Rec[]>, packs: unknown[] = []): Game => new Game({ features: allFeatures(), content: builtin(c), packs, strict: true, ai: { ai: 0 } } as never)

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [], bridge: 'cyb_hive_generic_100', cyber: [] } as CreationDraft
}
function started(origin: string, c: Record<string, Rec[]>, packs: unknown[] = []): Game {
  const g = blank(c, packs)
  const draft = draftFor(g, origin)
  g.newGame({ seed: 20261224, setup: (state, k) => buildCreationReport(k, state, draft) })
  return g
}
const sys = (g: Game, changes: unknown[]) => g.commit({ kind: 'system', action: 'test.d2', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
const pieces = (g: Game, id: string) => cyberOf(g.state, id).map((p) => [p.slot, p.bp])

describe('潛網者夥伴的橋', () => {
  it('地下層開局：零身上有一座橋、四項參數、有容量、沉溺不低於下限；不是潛網者的雷照舊沒有橋', () => {
    const g = started('under', content('new'))
    const zero = g.state.actors.npc_zero!
    expect(zero.ext.bridge).toEqual(PARAMS)
    expect(pieces(g, 'npc_zero')).toEqual([['bridge', BRIDGES.npc_zero]])
    expect(bridgeOf(g.state, 'npc_zero')).toBeTruthy()
    expect(bridgeCapacityOf(g.k, g.state, 'npc_zero').split.net).toBeGreaterThan(0)
    expect(zero.sink).toBe(g.k.stats.stat(g.state, 'npc_zero', 'sink_floor'))
    expect(g.state.actors.npc_ray!.ext.bridge).toBeNull()
    expect(pieces(g, 'npc_ray')).toEqual([])
  })

  it('正式流程：召集零、走進潛艙店潛入，再開一趟網內的行程，零在裡面；沒有橋的雷留在外面', () => {
    const g = started('under', content('new'))
    g.commit(muster(g.k, g.state, { party: ['npc_zero', 'npc_ray'] }))
    expect(g.state.party).toEqual(expect.arrayContaining(['npc_zero', 'npc_ray']))
    sys(g, [{ op: 'cash', delta: 50000 }, { op: 'map.at', to: null }, { op: 'location', to: { district: 'sakuramachi', block: 'b_sakuramachi_denki', facility: 'F8' } }])
    g.commit(enter(g.k, g.state))
    expect(g.state.ext[DIVE_EXT]).toBeTruthy()
    g.launch('deep', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
    expect(netrunView(g.k, g.state)!.party).toEqual(['pc', 'npc_zero'])
    expect(deepView(g.k, g.state).party.map((p) => p.id)).toEqual(['pc', 'npc_zero'])
  })

  it('舊存檔：沒有橋的零讀檔時補上參數、橋與沉溺下限；別的義體留著；再讀一次不再動；雷不動', () => {
    const old = started('under', content('old'))
    expect(old.state.actors.npc_zero!.ext.bridge).toBeNull()
    const other = { uid: 'x1', bp: 'cyb_not_a_bridge', kind_of: 'blueprint', slot: 'eye', parts: {}, state: 'new', sink: 2, at: 0 }
    sys(old, [{ op: 'actor.ext', id: 'npc_zero', key: 'cyber', value: { pieces: [other] } }])
    const g = blank(content('new'))
    expect(g.load(old.save('manual', 't'))).toBeNull()
    const zero = g.state.actors.npc_zero!
    expect(zero.ext.bridge).toEqual(PARAMS)
    expect(pieces(g, 'npc_zero')).toEqual([['eye', 'cyb_not_a_bridge'], ['bridge', BRIDGES.npc_zero]])
    expect(zero.sink).toBeGreaterThanOrEqual(cyberOf(g.state, 'npc_zero').reduce((n, p) => n + p.sink, 0))
    expect(g.state.actors.npc_ray!.ext.bridge).toBeNull()
    const before = clone(zero)
    expect(g.load(g.save('manual', 't'))).toBeNull()
    expect(g.state.actors.npc_zero).toEqual(before)
  })

  it('舊存檔：玩家替她裝過橋的（參數與那一座）原樣留著', () => {
    const old = started('under', content('old'))
    const mine = { uid: 'x9', bp: 'cyb_jury_bridge_v1', kind_of: 'blueprint', slot: 'bridge', parts: {}, state: 'new', sink: 7, at: 0 }
    const params = { sensitivity: 55, tolerance: 12, craving: 40, docility: 5 }
    sys(old, [{ op: 'actor.ext', id: 'npc_zero', key: 'bridge', value: params }, { op: 'actor.ext', id: 'npc_zero', key: 'cyber', value: { pieces: [mine] } }])
    const g = blank(content('new'))
    expect(g.load(old.save('manual', 't'))).toBeNull()
    expect(g.state.actors.npc_zero!.ext.bridge).toEqual(params)
    expect(pieces(g, 'npc_zero')).toEqual([['bridge', 'cyb_jury_bridge_v1']])
  })

  it('舊存檔：玩家的世界包寫的那一筆不動；潛入到一半不補，登出後再讀才補', () => {
    const old = started('under', content('old'))
    const zeroRow = content('new').npc!.find((n) => n.id === 'npc_zero')!
    const pack = { id: 'my_pack', name: '我的包', version: 1, format: 'cpp-worldpack', role: 'player', content: { npc: [zeroRow] } }
    const world = loadWorld({ features: allFeatures(), builtin: builtin(content('new')) as never, packs: [pack] })
    expect(world.applied.map((p) => p.id), JSON.stringify(world.report.packs?.slice(-1))).toEqual(['my_pack'])
    const mine = blank(content('new'), [pack])
    expect(mine.load(old.save('manual', 't'))).toBeNull()
    expect(mine.state.actors.npc_zero!.ext.bridge).toBeNull()

    sys(old, [{ op: 'ext', key: DIVE_EXT, value: { since: 0, body: { location: clone(old.state.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'rental' } }])
    const g = blank(content('new'))
    expect(g.load(old.save('manual', 't'))).toBeNull()
    expect(g.state.actors.npc_zero!.ext.bridge).toBeNull()
    g.commit(exit(g.k, g.state))
    expect(g.load(g.save('manual', 't'))).toBeNull()
    expect(g.state.actors.npc_zero!.ext.bridge).toEqual(PARAMS)
  })

  it('bridge_bp 的檢查：格式不對、查不到、不是橋、沒寫參數都擋載入', () => {
    expect(npcEntryProblems({ id: 'x', name: 'X', kind: 'citizen', age: 25, bridge_bp: 5 }).join()).toContain('bridge_bp')
    const bad = (more: Rec) => () => blank(content('new', (c) => { Object.assign(c.npc!.find((n) => n.id === 'npc_zero')!, more) }))
    expect(bad({ bridge_bp: 'cyb_nope' })).toThrow(/npc_zero.*bridge_bp/)
    expect(bad({ bridge_bp: 'wpn_generic_pistol_frame_v1' })).toThrow(/npc_zero.*bridge_bp/)
    expect(bad({ bridge: null })).toThrow(/npc_zero.*四項橋參數/)
  })
})

describe('車族開局的二手街車', () => {
  it('車族：總覽列得到、開局就擁有而且是現在開的那一台、只有一台、不花裝備點數；其他六個出身沒有車', () => {
    const c = content('new')
    for (const origin of ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']) {
      const g0 = blank(c)
      const draft = draftFor(g0, origin)
      const owned = creationSummary(g0.k, g0.state, draft).owned.filter((o) => o.category === 'vehicle')
      const v = readVehicles(started(origin, c).state)
      if (origin === 'nomad') {
        expect(owned).toEqual([{ id: USED.id, name: '二手街車', category: 'vehicle', qty: 1, from: 'kit' }])
        expect(v.owned).toHaveLength(1)
        expect(v.owned[0]).toMatchObject({ id: USED.id, cargo: [], mods: [] })
        expect(v.active).toBe(v.owned[0]!.uid)
        expect(askStep(g0.k, g0.state, draft, 'gear').points ?? 0).toBe(0)
      } else {
        expect(owned, origin).toEqual([])
        expect(v.owned, origin).toEqual([])
      }
    }
  })

  it('start_vehicle 查不到就擋載入', () => {
    expect(() => blank(content('new', (c) => { c.origin!.find((o) => o.id === 'hive')!.start_vehicle = 'vh_nope' }))).toThrow(/origin\/hive.*start_vehicle/)
  })
})

describe.skipIf(!ready)('資料（正式包重建之後）', () => {
  const npc = new Map(FORMAL.npc!.map((n) => [n.id as string, n]))
  // 任務或角色資料寫明有橋、不是潛網者的五位（NPCS 第 16 節；v0.1.7 E-6e）：只有橋、沒有甲板
  const ONLY: Record<string, string> = {
    npc_ray: 'cyb_nectar_prototype_bloom', npc_mashiro: 'cyb_hizakura_service_s3', npc_shiori: 'cyb_orihime_standard_300',
    npc_hikari: 'cyb_hizakura_service_s5', npc_fengfeng: 'cyb_orihime_standard_300',
  }
  it('七位潛網者照 NPCS 第 4 節「潛網者的橋」；路數有潛網者的都有橋，另有五位只有橋，其他人沒有這兩欄', () => {
    for (const [id, n] of npc) {
      const net = ((n.paths ?? []) as Rec[]).some((p) => p.path === 'netrunner')
      expect(net, id).toBe(id in BRIDGES)
      expect(n.bridge_bp, id).toBe(BRIDGES[id] ?? ONLY[id])
      expect(n.bridge, id).toEqual(id in BRIDGES || id in ONLY ? PARAMS : undefined)
    }
  })
  it('二手街車：價是街車 I 的六成捨入到 10、一趟 +2、掩體 −5；二手車行買得到；只有車族寫 start_vehicle', () => {
    const one = FORMAL.vehicle!.find((v) => v.id === 'vh_street_1')!
    const used = FORMAL.vehicle!.find((v) => v.id === USED.id)!
    expect(used).toMatchObject(USED)
    expect([used.price, used.trip_min, used.cover_hp, used.cargo, used.seats]).toEqual([Math.round(one.price * 0.06) * 10, one.trip_min + 2, one.cover_hp - 5, one.cargo, one.seats])
    expect(FORMAL.vehicle_shop!.find((s) => s.id === 'used_car_lot')!.sells).toContain(USED.id)
    expect(FORMAL.origin!.filter((o) => o.start_vehicle).map((o) => [o.id, o.start_vehicle])).toEqual([['nomad', USED.id]])
    const g = started('hive', FORMAL)
    sys(g, [{ op: 'cred', delta: 5000 }, { op: 'map.at', to: null }, { op: 'time', minutes: 0 }, { op: 'location', to: { district: 'rustbelt', block: 'b_rustbelt_east_gate', facility: 'F9' } }].filter((c) => c.op !== 'time'))
    expect(buyBlock(g.k, { ...g.state, time: { ...g.state.time, hour: 13, minute: 0 } }, { id: USED.id })).toBeNull()
  })
})
