// v0.1.8 G2 加件：限定委託類型的插曲（EVENTS 4.4 節；where.kind）抽得到。用正式基本包的委託與正式的事件，不自己傳短碼。
// 不變式 4989：副本的觸發點帶的委託類型，短碼（rescue）與全 id（ct_type_rescue）都對得上：
//   內建事件寫短碼，玩家與匯入的世界包寫哪一種都收；不是這一型的照樣對不上；沒有 ct_type_ 前綴的類型照原樣。
//   現實、內海、輿論三面同一個寫法；內海面自己發的觸發點（pressure、trace）帶的是同一份。
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Game, Report } from '../../src'
import { EXT as COMMISSION, chooseBranch } from '../../src/features/commission'
import { isLast } from '../../src/features/commission/model'
import { stageWhere } from '../../src/features/commission/run'
import { matchesWhere } from '../../src/features/director'
import { generate } from '../../src/features/fixer'
import { byId, listOf, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000, hookTimeout: 280_000 })
const list = (v: unknown): unknown[] => (v === undefined ? [] : Array.isArray(v) ? v : [v])
const EVENTS = listOf('event').filter((e) => e.scope === 'commission' && e.where?.kind !== undefined)
const TYPES = listOf('commission_type').map((t) => t.id as string)
const defs = new Map<string, Rec>()

/** 這一型的一件委託：內容包裡寫好的，沒有就請中間人生一件 */
function defOf(g: Game, type: string): Rec {
  const hit = listOf('commission').find((c) => c.kind === type)
  if (hit) return hit
  for (const f of listOf('fixer')) {
    const o = generate(g.k, g.state, { fixer: f as never, seed: 'g2', type }) as unknown as Rec | null
    if (o) return o.commission as Rec
  }
  throw new Error(`沒有中間人給 ${type}`)
}
beforeAll(() => { const g = packGame(3); for (const t of TYPES) defs.set(t, defOf(g, t)) })

/** 照事件寫的階段、面、地圖、詞條與勢力，站到那一型委託的那一段：回副本給導演的 where（一段都站不上就是 null） */
function whereFor(e: Rec, type: string): Rec | null {
  const def = structuredClone(defs.get(type)!)
  if (e.where.tags) def.modifiers = [...list(e.where.tags)]
  if (e.where.faction) def.target_faction = list(e.where.faction)[0]
  const faces = (list(e.where.face).length > 0 ? list(e.where.face) : ['meat', 'net', 'opinion']) as string[]
  for (let stage = 1; stage <= Math.max(4, def.stages.length); stage++) {
    if (e.where.stage !== undefined && !list(e.where.stage).includes(stage)) continue
    while (def.stages.length < stage) def.stages.push(structuredClone(def.stages.at(-1)))
    const run = { def, stage } as never
    if (e.where.last !== undefined && isLast(run) !== e.where.last) continue
    for (const face of faces) {
      if (e.where.map) (def.stages[stage - 1].faces[face] ??= {}).map = list(e.where.map)[0]
      return stageWhere(run, face as never, list(e.where.sheet)[0] as string | undefined)
    }
  }
  return null
}

describe('不變式 4989：限定委託類型的插曲，那一型的委託對得上', () => {
  it('正式包寫了類型的插曲：每一件、每一型都對得上；別的類型對不上', () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(30)
    const miss: string[] = []
    const wrong: string[] = []
    for (const e of EVENTS) {
      const kinds = list(e.where.kind) as string[]
      for (const k of kinds) {
        expect([e.id, k, TYPES.includes(`ct_type_${k}`)]).toEqual([e.id, k, true])
        const w = whereFor(e, `ct_type_${k}`)
        if (!w || !matchesWhere(e.where, w, {})) miss.push(`${e.id}：${k}`)
      }
      const other = TYPES.find((t) => !kinds.includes(t.slice('ct_type_'.length)))!
      const w = whereFor(e, other)
      if (w && matchesWhere(e.where, w, {})) wrong.push(`${e.id}：${other}`)
    }
    expect(miss).toEqual([])
    expect(wrong).toEqual([])
  })
  it('事件寫全 id 也對得上（玩家與匯入的世界包）；自訂的類型照它自己的 id', () => {
    const run = { def: defs.get('ct_type_rescue'), stage: 1 } as never
    for (const kind of ['rescue', 'ct_type_rescue', ['escort', 'ct_type_rescue']]) expect([kind, matchesWhere({ kind }, stageWhere(run, 'meat'), {})]).toEqual([kind, true])
    for (const kind of ['escort', 'ct_type_escort']) expect([kind, matchesWhere({ kind }, stageWhere(run, 'meat'), {})]).toEqual([kind, false])
    const own = { def: { ...defs.get('ct_type_rescue'), kind: 't_tw_hit' }, stage: 1 } as never
    expect(stageWhere(own, 'meat').kind).toBe('t_tw_hit')
  })
})

describe('不變式 4989：真的走進副本，導演的候選裡有它們', () => {
  /** 開這件委託、站到第 stage 段的 face 面、走強攻；回那一份報告的 stage 觸發點，導演現在會從哪些事件裡抽 */
  function enter(id: string, stage: number, face: 'meat' | 'net', mods?: string[]): { g: Game; where: Rec; events: string[] } {
    const g = packGame(3)
    const stat = g.k.stats.stat.bind(g.k.stats)
    g.k.stats.stat = ((st: never, who: never, key: string) => (key === 'deck_grade' ? 1 : stat(st, who, key as never))) as never
    g.launch('commission', { def: mods ? { ...byId('commission').get(id)!, modifiers: mods } : id } as never)
    delete g.state.ext.director
    const x = g.state.ext[COMMISSION] as Rec
    const raw = (x.run ?? x) as Rec
    raw.stage = stage
    raw.step = 'branch' // 選好面了（內海面要甲板與武裝，不是這裡要測的）
    raw.face = face
    const rs: Report[] = g.commit(chooseBranch(g.k, g.state, 'assault'))
    const t = rs.flatMap((r) => (r.triggers ?? []) as Rec[]).find((y) => y.point === 'stage')!
    delete g.state.ext.director
    const got = g.k.hooks.run('director.preview', { state: g.state, scope: 'commission', point: 'stage', where: t.where }).map((r) => r.result as Rec | undefined).find((r) => r)
    return { g, where: t.where as Rec, events: ((got?.events ?? []) as Rec[]).map((e) => e.id as string) }
  }
  const of = (type: string, face: string, from = 1): [string, number] => {
    for (const c of listOf('commission')) if (c.kind === type) for (let i = from - 1; i < c.stages.length; i++) if (c.stages[i].faces[face]?.branches?.some((b: Rec) => b.id === 'assault')) return [c.id as string, i + 1]
    throw new Error(`${type} 沒有 ${face}`)
  }
  it('救援（現實面）：目標換地方、隔壁牢房的人進了候選', () => {
    const [id, n] = of('ct_type_rescue', 'meat', 2)
    const { events } = enter(id, n, 'meat')
    expect(events).toEqual(expect.arrayContaining(['cm_target_moved', 'cm_rs_cellmate']))
    expect(events).not.toContain('cm_db_family')
  })
  it('竊取資料（內海面）：餌檔進了候選；內海面拿到的 where 和副本自己的同一份', () => {
    const [id, n] = of('ct_type_steal_data', 'net')
    const { g, where, events } = enter(id, n, 'net')
    expect(events).toContain('cm_net_bait_file')
    const net = Object.values(g.state.ext as Rec).map((v) => (v as Rec)?.run ?? v).find((v) => (v as Rec)?.setup?.where) as Rec
    expect(net.setup.where).toEqual(where)
  })
})
