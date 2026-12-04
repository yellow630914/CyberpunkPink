// L6 功能 deep 的敵人（掛點 netrun.foe_ref；CYBERSPACE 8.6 節「深海的敵人」；dev/adr/0021 W65、W67）。
//
// 每場遭遇照固定亂數（這一趟的 seed、第幾層、哪個節點、第幾隻）：碎片 fragment_share、深海的生物 1 − fragment_share；
// 碎片是哪一軸：這個海域的軸 axis_share，其餘三軸平分剩下的；沒有碎片可以抽的軸（被篩掉、或內容裡沒有）的那一份分給其餘（按比例）。
// 標「主」的碎片在深海只當精英（精英的位置才抽得到）；原點的首領不在深海抽（那是永晝園發起方的事）。
// 第二層守閘門那一場的首領位（rank boss）是首領（bosses 的兩種：鯨落、漩渦之心；沒有填的種類退回一般的抽法），其餘位置照一般的；第一層守閘門的那一場只抽海域的生物。等級照深度（grade_by_depth），海況「牆在震」再 +grade_plus（最高 V）。

import type { GameState, Kernel, Origin, UnitRef } from '../../core'
import { deriveRng, isRecord } from '../../core'
import type { Axis, BossKind, DeepRules } from './model'
import { AXES, ENEMY_KIND, ORIGIN_BY, axisOf, deepRules, effectsOf, gradeAt, seaById } from './model'
import { fragmentsOpen } from './seas'

type Cx = Pick<Kernel, 'content'>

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

const enemyOk = (k: Cx, id: string): boolean => k.content.hasKind(ENEMY_KIND) && k.content.has(ENEMY_KIND, id)

/** 這一場遭遇的軸的權重：海域自己的軸 axis_share，其餘三軸平分剩下的；沒有碎片的軸拿掉（剩下的按比例）。 */
export function axisWeights(rules: Pick<DeepRules, 'axis_share'>, own: Axis, available: readonly Axis[]): Array<{ axis: Axis; weight: number }> {
  const other = (1 - rules.axis_share) / 3
  return AXES.filter((a) => available.includes(a)).map((axis) => ({ axis, weight: axis === own ? rules.axis_share : other })).filter((x) => x.weight > 0)
}

/** 這個海域這個位階現在抽得到的碎片（過篩選；標「主」的只在精英的位置）：照軸分組。 */
export function fragmentPool(k: Cx, state: Pick<GameState, 'rules'>, rank: string): Map<Axis, string[]> {
  const out = new Map<Axis, string[]>()
  for (const f of fragmentsOpen(k, state)) {
    if (f.lord && rank !== 'elite') continue
    const list = out.get(f.axis!) ?? []
    list.push(f.id)
    out.set(f.axis!, list)
  }
  return out
}

/** 一場遭遇抽誰：碎片或生物；回傳敵人的 id（挑不到是 null）。純函式：測試可以直接餵 payload 跑很多場。 */
export function pickFoe(k: Cx, state: GameState, rules: DeepRules, o: { sea: string; rank: string; seed: number; key: string; creaturesOnly?: boolean }): { id: string; fragment: boolean; axis?: Axis } | null {
  const sea = seaById(k, o.sea)
  const rng = (what: string) => deriveRng({ seed: o.seed, cursor: 0 }, `deep/foe/${o.key}/${what}`)
  const creatures = (sea?.creatures ?? []).filter((id) => enemyOk(k, id))
  const own = axisOf(sea?.axis)
  const pool = fragmentPool(k, state, o.rank)
  // creaturesOnly：第一層守閘門的那一場（W64）只從海域的生物挑，挑不到才退回碎片
  const wantFragment = rng('kind').chance(rules.fragment_share) && !(o.creaturesOnly && creatures.length)
  if (wantFragment && own !== null) {
    const weights = axisWeights(rules, own, [...pool.keys()])
    if (weights.length) {
      const axis = rng('axis').weighted(weights, (w) => w.weight).axis
      return { id: rng('fragment').pick(pool.get(axis)!), fragment: true, axis }
    }
  }
  if (creatures.length) return { id: rng('creature').pick(creatures), fragment: false }
  // 生物挑不到：退回碎片（任何軸），再沒有就交給 netrun 的預設
  const any = [...pool.values()].flat()
  return any.length ? { id: rng('fragment').pick(any), fragment: true } : null
}

/** 首領：照 d6（這一趟記著的 boss）挑一個敵人；那一種沒有填、或查不到，是 null。 */
export function pickBoss(k: Cx, rules: DeepRules, boss: BossKind, seed: number, key: string): string | null {
  const list = (rules.bosses[boss] ?? []).filter((id) => enemyOk(k, id))
  return list.length ? deriveRng({ seed, cursor: 0 }, `deep/foe/${key}/boss`).pick(list) : null
}

/** 掛點 netrun.foe_ref：這個功能開的那一趟，每場遭遇的敵人與等級。 */
export function foeRefOf(k: Kernel, p: FoeRefPayload): Partial<UnitRef> | undefined {
  if (p.origin.by !== ORIGIN_BY) return undefined
  const link = isRecord(p.origin.ext) && isRecord(p.origin.ext.deep) ? p.origin.ext.deep : undefined
  if (!link || typeof link.sea !== 'string' || typeof link.state !== 'string') return undefined
  const rules = deepRules(k)
  const depth = typeof link.depth === 'number' ? link.depth : 1
  const grade = Math.min(5, gradeAt(rules, depth) + (effectsOf(rules, { state: link.state }).grade_plus ?? 0))
  const seed = typeof p.setup.seed === 'number' ? p.setup.seed : 0
  const key = `${p.sheet}/${p.node}/${p.index}`
  const rank = String(p.ref.rank ?? 'minion')
  // 第二層守閘門的那一場：只有首領位（rank boss）換成鯨落或漩渦之心，其餘位置照海域的生物或碎片（CYBERSPACE 8.6；照 evergleam/foes.ts 的寫法）
  if (p.guard && p.last && rank === 'boss') {
    const boss = pickBoss(k, rules, link.boss === 'vortex' ? 'vortex' : 'whale', seed, key)
    if (boss) return { from: 'enemy', id: boss, grade }
  }
  // 第一層守閘門的那一場（W64）：守門的是海域的生物，不抽碎片
  const got = pickFoe(k, p.state, rules, { sea: link.sea, rank, seed, key, creaturesOnly: p.guard && !p.last })
  return got ? { from: 'enemy', id: got.id, grade } : { grade }
}
