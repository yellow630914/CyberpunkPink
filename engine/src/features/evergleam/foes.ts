// L6 功能 evergleam 的敵人（掛點 netrun.foe_ref；CYBERSPACE 8.9 節「原點與前庭的敵人」、「層主」；dev/adr/0021 W75、W78）。
//
// 前庭：rules.foes.yard 的敵人清單（測試資料與資料自己給）。園區：那一軸的碎片（過篩選；第一隻守閘門的是層主）。
// 層主 = 那個園區標「主」的碎片（過篩選之後的，照這一趟的固定亂數擲；被篩掉的不在名單裡，所以層主會改擲同軸別的）；沒有可以擲的就沒有層主，守閘門的照一般的抽。
// 原點：非首領的位置照全隊的傾向標籤抽那一軸的碎片（第 i 隻對第 i 個人；他沒有標籤就隨機一軸）；首領是接待員（zone: origin、source: null 的碎片，沒有就用 rules.foes.boss）。
// 等級照層（rules.layers[i].grade）。碎片的篩選照 enemies 的規則（fragments.ts 檔頭；這個功能不 import enemies，照抄）。

import type { ContentEntry, GameState, Kernel, Origin, UnitRef } from '../../core'
import { contentAllowed, deriveRng, isRecord } from '../../core'
import type { Axis, Zone } from './model'
import { AXES, ENEMY_KIND, OWNER, ROGUE_KIND, TAG_KIND, axisOf, evRules, isZone, zoneAxis } from './model'

type Cx = Pick<Kernel, 'content'>
type RogueLite = { filter?: unknown; tag?: unknown }

/** 敵人內容裡讀得到的碎片欄位（只讀 axis、source、lord、tag、zone；格式壞的略過）。 */
export interface FragmentLite {
  id: string
  axis: Axis | null
  source: string | null
  lord: boolean
  rank: string
  zone: string
  tag: string | null
}

/** 這個流竄 AI 現在沒被內容篩選關掉（照 enemies 的規則：source 是 null 一律出現；查得到 rogue_ai 看 filter 與 tag；查不到看 source 這個字串）。 */
export function sourceAllowed(k: Cx, state: Pick<GameState, 'rules'>, source: string | null): boolean {
  if (source === null) return true
  const ai = k.content.hasKind(ROGUE_KIND) ? k.content.get<ContentEntry & RogueLite>(ROGUE_KIND, source) : undefined
  if (!ai) return contentAllowed(state.rules, source)
  const ok = (t: unknown): boolean => typeof t !== 'string' || contentAllowed(state.rules, t)
  return ok(ai.filter) && ok(ai.tag)
}

/** 內容裡所有的碎片（有 fragment 欄位的敵人；不看篩選；照 id 排）。 */
export function fragmentsAll(k: Cx): FragmentLite[] {
  if (!k.content.hasKind(ENEMY_KIND)) return []
  const out: FragmentLite[] = []
  for (const e of k.content.list<{ id: string; fragment?: unknown; rank?: unknown }>(ENEMY_KIND)) {
    const f = e.fragment
    if (!isRecord(f)) continue
    out.push({
      id: e.id, axis: axisOf(f.axis), source: typeof f.source === 'string' ? f.source : null, lord: f.lord === true,
      rank: typeof e.rank === 'string' ? e.rank : 'minion', zone: typeof f.zone === 'string' ? f.zone : '', tag: typeof f.tag === 'string' ? f.tag : null,
    })
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** 過了篩選、有軸、不是原點首領的碎片（園區與原點的一般位置抽得到的）。 */
export const fragmentsOpen = (k: Cx, state: Pick<GameState, 'rules'>): FragmentLite[] => fragmentsAll(k).filter((f) => f.axis !== null && f.source !== null && sourceAllowed(k, state, f.source))

const enemyOk = (k: Cx, id: string): boolean => k.content.hasKind(ENEMY_KIND) && k.content.has(ENEMY_KIND, id)

/** 層主：這個園區那一軸、標「主」的、過篩選的碎片，照固定亂數擲一個（沒有是 null）。 */
export function pickLord(k: Cx, state: Pick<GameState, 'rules'>, zone: Zone, seed: number): FragmentLite | null {
  const axis = zoneAxis(k, zone)
  const list = fragmentsOpen(k, state).filter((f) => f.lord && f.axis === axis)
  return list.length ? deriveRng({ seed, cursor: 0 }, `evergleam/lord/${zone}`).pick(list) : null
}

/** 原點的首領：接待員（zone: origin、source: null 的碎片）；沒有就用規則表的備案。 */
export function pickReceptionist(k: Cx, seed: number): string | null {
  const own = fragmentsAll(k).filter((f) => f.zone === 'origin' && f.source === null)
  if (own.length) return deriveRng({ seed, cursor: 0 }, 'evergleam/receptionist').pick(own).id
  const list = evRules(k).foes.boss.filter((id) => enemyOk(k, id))
  return list.length ? deriveRng({ seed, cursor: 0 }, 'evergleam/receptionist').pick(list) : null
}

/** 這個人現在有「有」或「深」的傾向標籤（條件 tendency_tag；沒有人註冊就是沒有）。 */
export function tagsOf(k: Kernel, state: GameState, actor: string): Array<{ id: string; name: string; axis: Axis }> {
  if (!k.content.hasKind(TAG_KIND) || !k.conditions.kinds().includes('tendency_tag')) return []
  const ctx = { state, actor, stats: k.stats, timeRules: k.timeRules }
  const out: Array<{ id: string; name: string; axis: Axis }> = []
  for (const t of k.content.list<ContentEntry & { name?: unknown; axis?: unknown }>(TAG_KIND)) {
    const axis = axisOf(t.axis)
    if (axis && k.conditions.test({ kind: 'tendency_tag', tag: t.id }, ctx)) out.push({ id: t.id, name: typeof t.name === 'string' ? t.name : t.id, axis })
  }
  return out
}

export interface FoeRefPayload {
  state: GameState
  origin: Origin
  setup: Record<string, unknown>
  layer: number
  sheet: string
  node: string
  guard: boolean
  last: boolean
  index: number
  ranks: string[]
  ref: UnitRef
}

/** 原點一般位置的碎片：第 index 隻對第 index 個人的傾向標籤（沒有標籤的人隨機一軸）；回傳敵人的 id（挑不到是 null）。 */
export function pickOriginFoe(k: Kernel, state: GameState, o: { seed: number; key: string; index: number }): string | null {
  const open = fragmentsOpen(k, state)
  if (!open.length) return null
  const rng = (what: string) => deriveRng({ seed: o.seed, cursor: 0 }, `evergleam/origin/${o.key}/${what}`)
  const party = state.party.filter((id) => !!state.actors[id])
  const who = party.length ? party[o.index % party.length]! : undefined
  const tags = who ? tagsOf(k, state, who) : []
  const base = open.filter((f) => !f.lord)
  const pool = base.length ? base : open
  if (tags.length) {
    const tag = rng('tag').pick(tags)
    const onAxis = pool.filter((f) => f.axis === tag.axis)
    const exact = onAxis.filter((f) => f.tag !== null && (f.tag === tag.id || f.tag === tag.name))
    const list = exact.length ? exact : onAxis
    if (list.length) return rng('fragment').pick(list).id
  }
  const axes = AXES.filter((a) => pool.some((f) => f.axis === a))
  if (!axes.length) return null
  const axis = rng('axis').pick(axes)
  return rng('fragment').pick(pool.filter((f) => f.axis === axis)).id
}

/** 掛點 netrun.foe_ref：這個功能開的那一趟，每場遭遇的敵人與等級。 */
export function foeRefOf(k: Kernel, p: FoeRefPayload): Partial<UnitRef> | undefined {
  if (p.origin.by !== OWNER) return undefined
  const link = isRecord(p.origin.ext) && isRecord(p.origin.ext.evergleam) ? p.origin.ext.evergleam : undefined
  if (!link || !Array.isArray(link.zones)) return undefined
  const rules = evRules(k)
  const grade = rules.layers[p.layer]?.grade ?? 4
  const seed = typeof p.setup.seed === 'number' ? p.setup.seed : 0
  const key = `${p.sheet}/${p.node}/${p.index}`
  const rng = (what: string) => deriveRng({ seed, cursor: 0 }, `evergleam/foe/${key}/${what}`)
  const withGrade = (id: string | null | undefined, extra: Partial<UnitRef> = {}): Partial<UnitRef> => (id ? { from: 'enemy', id, grade, ...extra } : { grade })
  const boss = p.guard && (p.ref.rank === 'boss' || p.index === 0)
  if (p.layer === 0) {
    const list = rules.foes.yard.filter((id) => enemyOk(k, id))
    return withGrade(list.length ? rng('yard').pick(list) : null)
  }
  if (p.layer >= 3) {
    if (p.last && boss) return withGrade(pickReceptionist(k, seed), { rank: 'boss' })
    return withGrade(pickOriginFoe(k, p.state, { seed, key, index: p.index }))
  }
  const zone = link.zones[p.layer - 1]
  if (!isZone(zone)) return { grade }
  if (p.guard && p.index === 0) {
    const lord = pickLord(k, p.state, zone, seed)
    if (lord) return withGrade(lord.id, { rank: 'boss' })
  }
  const axis = zoneAxis(k, zone)
  const pool = fragmentsOpen(k, p.state).filter((f) => f.axis === axis)
  const plain = pool.filter((f) => !f.lord)
  const rank = String(p.ref.rank ?? 'minion')
  const sameRank = plain.filter((f) => f.rank === rank)
  const list = sameRank.length ? sameRank : plain.length ? plain : pool
  return withGrade(list.length ? rng('fragment').pick(list).id : null)
}

