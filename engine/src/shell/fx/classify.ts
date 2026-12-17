// L7 外殼：特效與聲音共用的分類（fx-1；dev/adr/0124）。照 core/content/fxCues.ts 的固定表，一拍或一份報告是哪一種成人場景的動作、哪一種轉場、直播發生了什麼。
// shell/fx（特效提示）與 shell/audio（聲音提示）都用它，兩邊的分類才一致；這個檔不 import 那兩個，沒有循環。
// 純函式：不改狀態、不用遊戲的亂數。

import type { Kernel } from '../../core/kernel'
import type { Change, GameState, Report, TimelineBeat } from '../../core/types'
import type { FxSceneAct, FxTransition } from '../../core/content/fxCues'
import { FX_LIVE_RULE, FX_SCENE_TAGS, FX_TRANSITION_ACTIONS, FX_TRANSITION_TAGS } from '../../core/content/fxCues'
import { isRecord } from '../../core/util/sanitize'
import type { ViewerTier } from '../../features/live'
import { liveRules, liveSession, viewersFrom } from '../../features/live'

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const changesOf = (report: Report): readonly Change[] => (Array.isArray(report.changes) ? report.changes : [])

/** 這一份是戰鬥結束（或打到一半不打）收成的那一份：timeline 是每一步的拍子再抄一次，逐拍的提示在每一步已經出過，不再出。 */
export function isBattleFold(report: Report): boolean {
  return changesOf(report).some((c) => c.op === 'battle' && c.fold === true)
}

/** 成人場景的一拍是哪一種動作（只對 adult 的報告問）：skill、item 接了部位（my_part 與 their_part）是 link。不是動作的回傳 null。 */
export function sceneActOf(beat: TimelineBeat): FxSceneAct | null {
  const act = beat.tag ? FX_SCENE_TAGS[beat.tag] : undefined
  if (!act) return null
  if ((act === 'skill' || act === 'item') && str(beat.data?.my_part) && str(beat.data?.their_part)) return 'link'
  return act
}

/** 主動權易手（features/scene 的 addInit 記在拍子的 data.init_swap）：with 是這一對的對方，to 是現在拿著主動權的人。 */
export function initSwapsOf(beat: TimelineBeat): Array<{ with: string; to: string }> {
  const raw = beat.data?.init_swap
  if (!Array.isArray(raw)) return []
  return raw.filter((x): x is { with: string; to: string } => isRecord(x) && !!str(x.with) && !!str(x.to)).map((x) => ({ with: x.with, to: x.to }))
}

/** 一拍是哪一種轉場（開打、成人場景開始、開播、任務開始、戰鬥裡拔線）；不是回傳 null。 */
export function transitionOfBeat(beat: TimelineBeat): FxTransition | null {
  return beat.tag ? FX_TRANSITION_TAGS[beat.tag] ?? null : null
}

/** 收播那一拍有達成的目標：幾個（沒有是 0）。 */
export function liveGoalsOf(beat: TimelineBeat): number {
  return beat.tag === 'live.end' ? Math.max(0, Math.trunc(num(beat.data?.goals_done))) : 0
}

/** 整份報告的轉場：潛入內海、拔線（照 action），進到另一個街區（location 變更換了街區）。 */
export interface ReportTransition {
  act: FxTransition
  block?: string
  district?: string
}

export function reportTransitions(report: Report): ReportTransition[] {
  const out: ReportTransition[] = []
  const byAction = report.action ? FX_TRANSITION_ACTIONS[report.action] : undefined
  if (byAction) out.push({ act: byAction })
  // 進到另一個街區：這一份最後一筆換了街區的 location 變更（和開始時的街區不同）
  let to: { block: string; district?: string } | null = null
  for (const c of changesOf(report)) {
    if (c.op !== 'location' || !isRecord(c.to)) continue
    const block = str(c.to.block)
    if (block) to = { block, ...(str(c.to.district) ? { district: c.to.district as string } : {}) }
  }
  if (to && to.block !== report.location?.block) out.push({ act: 'block', ...to })
  return out
}

/** 直播在一份報告裡發生的事（整份的）：打賞（分大小）、彈幕暴增（觀看往上一檔）、炎上（熱度往下掉）。 */
export interface LiveHit {
  act: 'tip' | 'flood' | 'flame'
  /** tip：打賞的金額（live.add 的 tips 加上 live.heat 正的那幾筆換算的） */
  amount?: number
  /** tip：加了多少熱度；flame：掉了多少（負的） */
  heat?: number
  size?: 'small' | 'big'
  /** flood：觀看的檔次從哪一檔到哪一檔 */
  from?: ViewerTier
  to?: ViewerTier
}

const TIER_RANK: Record<ViewerTier, number> = { cold: 0, hot: 1, blast: 2 }

/**
 * 一串新提交的報告各自的直播事（照報告的 id）。彈幕暴增要知道這一份之前與之後的熱度：從現在這一場的熱度（state 是提交之後的）往回推，
 * 這一份開播（live.open）或收播（live.close）的不算；現在沒有在直播就不算暴增。被收回的報告不算。
 */
export function liveHitsOf(k: Pick<Kernel, 'content'>, state: GameState, reports: readonly Report[]): Map<string, LiveHit[]> {
  const out = new Map<string, LiveHit[]>()
  const rules = liveRules(k)
  const tier = (heat: number): ViewerTier => viewersFrom(rules, 0, heat).tier
  let heat: number | null = liveSession(state)?.heat ?? null
  for (let i = reports.length - 1; i >= 0; i--) {
    const r = reports[i]!
    if (!r || r.retracted) continue
    let gain = 0
    let tips = 0
    let drop = 0
    let opened = false
    let closed = false
    // 時段直播的打賞是收播那一拍才有（熱度在開播時就定了，沒有 live.add／live.heat）：那一拍 data 的 tips 與 heat
    let slotTips = 0
    let slotHeat = 0
    for (const b of Array.isArray(r.timeline) ? r.timeline : []) {
      if (b.tag === 'live.end' && b.data?.mode === 'slot') { slotTips += Math.max(0, num(b.data.tips)); slotHeat += Math.max(0, num(b.data.heat)) }
    }
    for (const c of changesOf(r)) {
      if (c.op === 'live.add') {
        gain += Math.max(0, num(c.heat))
        tips += Math.max(0, num(c.tips))
      } else if (c.op === 'live.heat') {
        const d = num(c.delta)
        if (d > 0) {
          gain += d
          tips += d * rules.heat_tips
        } else drop += -d
      } else if (c.op === 'live.open') opened = true
      else if (c.op === 'live.close') closed = true
    }
    const hits: LiveHit[] = []
    if (gain > 0) hits.push({ act: 'tip', amount: tips, heat: gain, size: gain >= FX_LIVE_RULE.tip_big_heat ? 'big' : 'small' })
    else if (slotTips > 0) hits.push({ act: 'tip', amount: slotTips, heat: slotHeat, size: slotHeat >= FX_LIVE_RULE.tip_big_heat ? 'big' : 'small' })
    if (heat !== null && !opened && !closed && gain > 0) {
      const before = Math.max(0, heat - gain + drop)
      const a = tier(before)
      const b = tier(heat)
      if (TIER_RANK[b] > TIER_RANK[a]) hits.push({ act: 'flood', from: a, to: b })
    }
    if (drop > 0) hits.push({ act: 'flame', heat: -drop })
    if (hits.length > 0) out.set(r.id, hits)
    // 往前一份：這一份開播的，之前沒有這一場；收播的，現在的熱度不是它之前的
    heat = opened || closed || heat === null ? null : Math.max(0, heat - gain + drop)
  }
  return out
}
