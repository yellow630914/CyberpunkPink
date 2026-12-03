// L6 功能 deep 的海域：抽哪一個、抽哪種海況、這個海域的 netrun 設定（兩層、浮點、人節點）。
// 規格：CYBERSPACE 8.6 節「一趟潛水」「海域」「海況」；dev/adr/0021 W64、W67。

import type { GameState, Kernel } from '../../core'
import { clone, contentAllowed, deriveRng } from '../../core'
import type { Axis, BossKind, DeepRules, DeepRun, DeepSea, StateRow } from './model'
import { ENEMY_KIND, LAYER_NAMES, ORIGIN_BY, axisOf, gradeAt, seasOf, stateEffects, terrainKeys } from './model'

type Cx = Pick<Kernel, 'content'>
type RogueAiLite = { filter?: unknown; tag?: unknown }

/** 敵人內容裡讀得到的碎片欄位（只讀 axis、source、lord；格式壞的略過）。 */
export interface FragmentLite {
  id: string
  axis: Axis | null
  source: string | null
  lord: boolean
  rank: string
  /** 原點的首領（zone origin）不在深海抽 */
  zone: string
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 這個流竄 AI 現在沒被內容篩選關掉（照 enemies 的規則：source 是 null 一律出現；查得到 rogue_ai 看 filter 與 tag；查不到看 source 這個字串）。 */
export function sourceAllowed(k: Cx, state: Pick<GameState, 'rules'>, source: string | null): boolean {
  if (source === null) return true
  const ai = k.content.hasKind('rogue_ai') ? k.content.get<RogueAiLite & { id: string }>('rogue_ai', source) : undefined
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
    if (!isRec(f)) continue
    const axis = axisOf(f.axis)
    out.push({
      id: e.id, axis, source: typeof f.source === 'string' ? f.source : null, lord: f.lord === true,
      rank: typeof e.rank === 'string' ? e.rank : 'minion', zone: typeof f.zone === 'string' ? f.zone : '',
    })
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** 過了篩選、而且在深海抽得到的碎片（有軸、不是原點的首領）。 */
export function fragmentsOpen(k: Cx, state: Pick<GameState, 'rules'>): FragmentLite[] {
  return fragmentsAll(k).filter((f) => f.axis !== null && f.zone !== 'origin' && sourceAllowed(k, state, f.source))
}

/**
 * 這個海域出不出現：內容裡有這一軸的碎片、而且每一個的流竄 AI 都被篩掉了，那一軸的海域不出現（擲到重擲）。
 * 內容裡根本沒有這一軸的碎片（沒裝永晝園的碎片）不算被篩掉：海域照樣出現，敵人只剩深海的生物。
 */
export function seaOpen(k: Cx, state: Pick<GameState, 'rules'>, sea: Pick<DeepSea, 'axis'>): boolean {
  const axis = axisOf(sea.axis)
  if (axis === null) return false
  const all = fragmentsAll(k).filter((f) => f.axis === axis && f.zone !== 'origin')
  if (!all.length) return true
  return all.some((f) => sourceAllowed(k, state, f.source))
}

/** 現在擲得到的海域：沒去過、沒被篩掉的（內容裡的順序）。 */
export function seasLeft(k: Cx, state: Pick<GameState, 'rules'>, visited: readonly string[]): DeepSea[] {
  return seasOf(k).filter((s) => !visited.includes(s.id) && seaOpen(k, state, s))
}

/** 這個海域要擲的東西（海域、海況、首領、浮點、固定亂數）。 */
export interface SeaRoll {
  sea: DeepSea
  state: StateRow
  boss: BossKind
  float1: boolean
  seed: number
}

/** 擲一個新海域（沒有擲得到的是 null）：海域 d8（在剩下的裡面平均挑）、海況 d8、首領 d6（1～3 鯨落、4～6 漩渦之心；鯨的歌固定鯨落）、第一層浮點。 */
export function rollSea(k: Cx, state: GameState, rules: DeepRules, runId: string, depth: number, visited: readonly string[]): SeaRoll | null {
  const left = seasLeft(k, state, visited)
  if (!left.length || !rules.states.length) return null
  const at = `deep/${runId}/${depth}`
  const sea = deriveRng(state.rng, `${at}/sea`).pick(left)
  const row = rules.states[deriveRng(state.rng, `${at}/state`).int(1, rules.states.length) - 1]!
  const fx = row.effects
  const boss: BossKind = fx.boss ?? (deriveRng(state.rng, `${at}/boss`).int(1, 6) <= 3 ? 'whale' : 'vortex')
  const float1 = fx.float_first === true || deriveRng(state.rng, `${at}/float`).chance(rules.float_layer1)
  return { sea, state: row, boss, float1, seed: deriveRng(state.rng, `${at}/seed`).int(1, 2_000_000_000) }
}

/** 這個海域交給 netrun 的設定：整筆區放在 setup.region、兩層、每層的密度（浮點、人節點）、等級照深度、固定亂數。 */
export function netrunSetup(rules: DeepRules, run: Pick<DeepRun, 'depth' | 'seed' | 'float1' | 'state'>, sea?: Pick<DeepSea, 'terrain'>): Record<string, unknown> {
  const fx = stateEffects(rules, run.state)
  // 無聲帶：視野半徑照 deep_rule.terrain.silent_sight（只看得見相鄰的節點）
  const region = clone(rules.region)
  if (terrainKeys(sea).includes('silent')) region.sight = rules.terrain.silent_sight
  return {
    region, grade: gradeAt(rules, run.depth), seed: run.seed, layers: [...LAYER_NAMES],
    layer_counts: [
      { safe: run.float1 ? [1, 1] : [0, 0], ...(fx.person ? { person: [1, 1] } : {}) },
      { safe: [1, 1] },
    ],
  }
}

/** 開這個海域的 netrun 要接著發的 launch。origin.ext.deep 是遭遇、戰鬥與收尾認這一趟的依據。 */
export function netrunLaunch(rules: DeepRules, run: DeepRun, sea?: Pick<DeepSea, 'terrain'>): { kind: string; setup: Record<string, unknown>; origin: { by: string; ref: string; ext: Record<string, unknown> } } {
  return {
    kind: 'netrun', setup: netrunSetup(rules, run, sea),
    origin: { by: ORIGIN_BY, ref: run.id, ext: { deep: { run: run.id, sea: run.sea, state: run.state, depth: run.depth, boss: run.boss } } },
  }
}
