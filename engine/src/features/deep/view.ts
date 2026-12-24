// L6 功能 deep 給畫面的 deepView：照這個顯示，不自己判斷（規則寫在引擎，不寫在元件）。
// 規格：CYBERSPACE 8.6 節；dev/adr/0021 W69（沉溺一直顯示在畫面正中間，超過 100 顯示「100＋N」）。

import type { GameState, Kernel } from '../../core'
import { gridHere } from '../../core'
import type { ChoiceOption } from './trip'
import { floatBlock, layerOf, optionsOf } from './trip'
import type { DeepLast } from './model'
import { costumeOf, mirrorOf, terrainOf, tetherOf, calledOf } from './terrain'
import { LAYER_NAMES, axisOf, deepRules, effectsOf, gradeAt, nameOf, partyIds, readDeep, seaById } from './model'

export interface DeepView {
  /** 一趟潛水進行中 */
  active: boolean
  id: string
  depth: number
  /** 走過的海域（含現在的；id 與名字） */
  seas: Array<{ id: string; name: string }>
  sea: { id: string; name: string; axis: string | null } | null
  state: { id: string; name: string } | null
  /** 這一層：第幾層（從 1 數）、共幾層、名字 */
  layer: { index: number; total: number; name: string }
  /** 這個深度的敵人等級（含海況加的） */
  grade: number
  boss: 'whale' | 'vortex' | null
  /** 浮點：這一層有沒有（站的地圖上看得到）、現在是不是站在上面、現在能不能上浮與原因 */
  float: { placed: boolean; here: boolean; block: string | null }
  /** 這個海域走完了，等著三選一 */
  pending: boolean
  /** 三選一（沒有在等就是空的）；去群落沒有人登記活動 colony、或這一軸沒有群落時不列 */
  options: ChoiceOption[]
  /** 每個人的沉溺（超過 100 的 over100 是超出的部分，畫面顯示「100＋N」）；calm 是現在深海對他溫和（沉溺 ≥ calm_at） */
  party: Array<{ id: string; name: string; value: number; over100: number; calm: boolean; marks: number; costume: string | null }>
  /** 上一趟怎麼結束的 */
  last: DeepLast | null
  /** 這個海域的地形（M6-deep-seas）：哪幾種、這一層繫在一起的兩個人、第一場不在場的人、鏡面的鏈路有幾條 */
  terrain: { keys: string[]; tether: string[]; called: string[]; mirror: number }
}

export function deepView(k: Kernel, state: GameState): DeepView {
  const d = readDeep(state)
  const run = d.run
  const rules = deepRules(k)
  // 沒有在潛水時（SKIN 店）列整隊：以前跟著進來過的沒有橋的隊友身上可能還有軟珊瑚的變化，要看得到才改得掉
  const inside = partyIds(state)
  const party = (run ? inside : state.party.filter((id) => !!state.actors[id])).map((id) => {
    const value = state.actors[id]?.sink ?? 0
    return { id, name: nameOf(state, id), value, over100: Math.max(0, value - 100), calm: value >= rules.calm_at, marks: d.marks?.[id]?.length ?? 0, costume: costumeOf(run, id)?.style ?? null }
  })
  if (!run) {
    return {
      active: false, id: '', depth: 0, seas: [], sea: null, state: null, layer: { index: 0, total: LAYER_NAMES.length, name: '' }, grade: 0, boss: null,
      float: { placed: false, here: false, block: null }, pending: false, options: [], party, last: d.last ?? null,
      terrain: { keys: [], tether: [], called: [], mirror: 0 },
    }
  }
  const sea = seaById(k, run.sea)
  const row = rules.states.find((s) => s.id === run.state)
  const fx = effectsOf(rules, run)
  const g = gridHere(k, state)
  const onMap = !!run.map && !!g && g.at.map === run.map
  const marker = onMap ? g!.sheet.markerAt(g!.at.x, g!.at.y) : undefined
  const index = layerOf(state, run)
  return {
    active: true, id: run.id, depth: run.depth,
    seas: run.seas.map((id) => ({ id, name: seaById(k, id)?.name ?? id })),
    sea: { id: run.sea, name: sea?.name ?? run.sea, axis: axisOf(sea?.axis) },
    state: { id: run.state, name: row?.name ?? run.state },
    layer: { index, total: LAYER_NAMES.length, name: LAYER_NAMES[index - 1] ?? '' },
    grade: Math.min(5, gradeAt(rules, run.depth) + (fx.grade_plus ?? 0)),
    boss: run.boss,
    float: {
      placed: onMap && !!g!.sheet.def.cells?.some((m) => m.mark === 'b'), here: marker?.mark === 'b',
      block: onMap && marker?.mark === 'b' ? floatBlock(state, g!.at.sheet) : null,
    },
    pending: run.pending === 'current', options: optionsOf(k, state), party, last: d.last ?? null,
    terrain: { keys: terrainOf(k, run), tether: tetherOf(run)?.every((id) => inside.includes(id)) ? tetherOf(run)! : [], called: calledOf(run).filter((id) => inside.includes(id)), mirror: Object.values(mirrorOf(run)).reduce((n, l) => n + l.length, 0) },
  }
}
