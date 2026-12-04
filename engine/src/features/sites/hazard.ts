// L6 功能 sites：要地的層危害 hazard（M7-world-gaps；SITES 15 節「層的 hazard」、使用者 2026-12-04 裁決；DATA 14.4 節）。
// 每進一層算一次（進入、換層、從地下通道回到另一處的那一層；同一層裡走動不重算）：那一層的感載 +strain_per_stage、擲一次抵抗檢定，失敗照 fail。
// 只有要地讀；任務區域與其他地方不讀。純函式：讀狀態，回傳變更、時間軸的拍子與一句話。
//
// 暫定（工單 M7-world-gaps）：
//   - 受影響的是主角一個人（「擲一次抵抗檢定」）；隊友不加感載、不擲。
//   - 感載最多加到感載上限 − 1（環境不會直接讓人過載；過載由戰鬥與場景決定）。
//   - 失敗的沉溺走核心的 sinkUpChanges（調校的 sink_resist 照算）；失敗的 load 與 strain_per_stage 同一條夾值。
//   - 擲檢定的亂數用途照「要地、層、第幾次進來」導出，變更帶 { op: 'rng', advance: 1 }（同一個存檔重播一樣）。

import type { Change, GameState, Kernel, TimelineBeat } from '../../core'
import { DEGREE_NAME, rollCheck, sinkUpChanges } from '../../core'
import type { SiteEntity, SiteHazard } from './model'
import { readSites } from './model'

export interface HazardResult {
  changes: Change[]
  beats: TimelineBeat[]
  /** 給玩家看的一句話（沒有任何影響時是 null） */
  line: string | null
  /** 擲了檢定：成不成功（沒擲是 null） */
  ok: boolean | null
}

/** 這一層有沒有 hazard（要地的 floors[].hazard）。 */
export const hazardOf = (site: Pick<SiteEntity, 'floors'>, floor: string): SiteHazard | null => site.floors.find((f) => f.id === floor)?.hazard ?? null

/** 往上加感載：夾在感載上限 − 1（沒有 load_cap 就照加）。回傳實際加的量與變更。 */
function loadUp(k: Kernel, state: GameState, actor: string, want: number): { amount: number; changes: Change[] } {
  const a = state.actors[actor]
  if (!a || want <= 0) return { amount: 0, changes: [] }
  const cap = k.stats.hasStat('load_cap') ? k.stats.stat(state, actor, 'load_cap') : Number.POSITIVE_INFINITY
  const amount = Math.max(0, Math.min(want, cap - 1 - a.load))
  return amount > 0 ? { amount, changes: [{ op: 'actor.track', id: actor, track: 'load', delta: amount }] } : { amount: 0, changes: [] }
}

/**
 * 進了 site 的 floor（圖的 id）這一刻的危害。沒有 hazard、沒有主角、或 hazard 沒有任何作用（感載夾成 0 又沒擲）時回 null。
 * 有擲檢定時變更帶一筆 rng（呼叫的人不用另外加）。
 */
export function hazardOnEnter(k: Kernel, state: GameState, site: SiteEntity, floor: string): HazardResult | null {
  const h = hazardOf(site, floor)
  const pc = state.pc
  if (!h || !pc || !state.actors[pc]) return null
  const changes: Change[] = []
  const beats: TimelineBeat[] = []
  const lines: string[] = []
  const tell = (text: string, tag: string, data: Record<string, unknown>): TimelineBeat => ({ layer: 'meat', actor: pc, tag, text, data })

  const strain = loadUp(k, state, pc, h.strain_per_stage ?? 0)
  if (strain.amount > 0) {
    changes.push(...strain.changes)
    lines.push('這一層的空氣壓在神經上，感載往上衝了一截。')
    beats.push(tell('這一層的空氣壓在神經上，感載往上衝了一截。', 'site.hazard', { site: site.id, floor, load: strain.amount }))
  }
  let ok: boolean | null = null
  if (h.resist) {
    const dc = h.resist.dc
    const seq = readSites(state).seq
    const roll = rollCheck(k.stats, state, { actor: pc, attr: h.resist.attr as never, ...(h.resist.skill !== undefined ? { skill: h.resist.skill } : {}), dc, purpose: `sites/hazard/${site.id}/${floor}/${seq}`, tags: ['site', 'hazard'] })
    ok = roll.degree === 'critical' || roll.degree === 'success'
    changes.push({ op: 'rng', advance: 1 })
    beats.push({
      layer: 'meat', actor: pc, tag: 'grid.roll', roll, data: { site: site.id, floor, ok, hazard: true },
      text: `抵抗這一層的壓力：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${dc}）`,
    })
    if (ok) lines.push('你撐住了。')
    else {
      const fail = h.fail ?? {}
      const fails: string[] = []
      if (fail.immersion) {
        changes.push(...sinkUpChanges(k, state, pc, fail.immersion))
        fails.push('往下陷了一點')
      }
      if (fail.load) {
        const extra = loadUp(k, { ...state, actors: { ...state.actors, [pc]: { ...state.actors[pc]!, load: state.actors[pc]!.load + strain.amount } } }, pc, fail.load)
        changes.push(...extra.changes)
        if (extra.amount > 0) fails.push('感載又往上衝了')
      }
      const text = fails.length ? `你沒有撐住：${fails.join('、')}。` : '你沒有撐住，不過沒有留下什麼後果。'
      lines.push(text)
      beats.push(tell(text, 'site.hazard', { site: site.id, floor, fail: true, immersion: fail.immersion ?? 0, load: fail.load ?? 0 }))
    }
  }
  if (!changes.length) return null
  return { changes, beats, line: lines.join(''), ok }
}
