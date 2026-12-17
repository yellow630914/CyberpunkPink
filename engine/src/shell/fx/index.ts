// L7 外殼：特效提示（fx-1；dev/adr/0124；docs/art/AUDIO.md 第 7 節；DECISIONS 2026-12-17）。
//
// fxOf：一串新提交的報告 → 特效提示（介面照它播動畫；fx-2）。和聲音（shell/audio）同一條規則：
// - 哪一拍出哪一種特效是引擎的固定表（core/content/fxCues.ts）；任務、事件、委託的資料不能指定特效。
// - 唯讀的純函式：不進 GameState、不進存檔、不產生變更、不用遊戲的亂數（同一份報告每次推出一樣的提示）。
// - 被收回的報告沒有；種類是 system 的報告（開新局、建角、讀檔修復、回到快照）沒有整份的提示，拍子只看轉場（任務開始）；
//   戰鬥結束收成的那一份（battle 的 fold）不再逐拍出（每一步已經出過）。讀檔與回退只交來 system 的報告，所以不出。
// 每一份先出整份的（轉場、直播、錢、成長、拿到東西），再照拍子的順序；每份最多 FX_MAX_CUES 個。

import type { Kernel } from '../../core/kernel'
import type { Change, DamageType, Degree, GameState, Report, ReportAct, TimelineBeat } from '../../core/types'
import { DAMAGE_TYPES } from '../../core/types'
import type { FxBattleAct, FxFamily, FxLiveAct, FxSceneAct, FxTransition } from '../../core/content/fxCues'
import {
  FX_ICON_ACTS, FX_LIVE_SLOTS, FX_MAX_CUES, FX_SCENE_SLOTS, FX_TAG_ACTS, FX_TRANSITION_SLOTS,
} from '../../core/content/fxCues'
import { REPORT_SLOTS, ROLL_SLOTS, isBattleEvent } from '../../core/content/audio'
import { isRecord } from '../../core/util/sanitize'
import { beatSlotOf, reportOns } from '../audio'
import type { LiveHit } from './classify'
import { initSwapsOf, isBattleFold, liveGoalsOf, liveHitsOf, reportTransitions, sceneActOf, transitionOfBeat } from './classify'

export { initSwapsOf, isBattleFold, liveGoalsOf, liveHitsOf, reportTransitions, sceneActOf, transitionOfBeat } from './classify'
export type { LiveHit, ReportTransition } from './classify'

// ---- 提示的形狀 ----

interface FxBase {
  family: FxFamily
  /** 報告的 id */
  report: string
  /** 第幾拍；整份報告的是 -1 */
  beat: number
  /** 同一個分類的聲音槽（AUDIO 第 2 節；聲音照它放）；沒有對應的是 null */
  slot: string | null
  /** 為什麼（除錯用）：「拍子 hit」「場景 link」「直播 tip」…… */
  why: string
}

/** 範圍的一擊裡，一個對象的結果。 */
export interface FxHit {
  unit: string
  /** hit、crit、graze、miss */
  result: string
  /** 這一下造成的傷害（生命、機體；命中之後接著的那幾拍加起來；感載另外記在 load，不算在這裡） */
  amount?: number
  /** 這一下加的感載（命中之後接著的 load 拍；感載上升不是扣血，介面用自己的顏色冒正數） */
  load?: number
}

/** 戰鬥：落在出手與被打的單位卡上（單位是戰鬥裡的 id）。 */
export interface FxBattleCue extends FxBase {
  family: 'battle'
  /** 屬性：傷害類型的 id（physical、thermal、em、neural、pleasure）；這一拍沒有傷害類型（治療、移動……）是 null */
  elem: DamageType | null
  act: FxBattleAct
  /** 結果：聲音槽的名字拿掉 sfx_（hit、crit、graze、miss、down、ally_down、overload、load、heal、status……）；範圍的一擊取最好的那一個 */
  result: string
  /** 出手的單位；不知道是 null */
  actor: string | null
  /** 被打、被治療、被影響的單位（範圍的一擊列出每一個打到或沒打中的） */
  targets: string[]
  /** 傷害或治療的量（範圍的一擊是合計；感載另外記在 load） */
  amount?: number
  /** 加的感載（一擊接著的 load 拍；範圍的一擊是合計）；沒有加感載是沒這個欄位 */
  load?: number
  /** 遮蔽／防火牆（cover.hit、cover.break、cover.raise）：落在哪一格（side 是 ally 或 foe，slot 從 1 數）；介面照格子找位置，不看出手的單位 */
  cell?: { side: 'ally' | 'foe'; slot: number }
  /** 範圍的一擊：每一個對象的結果 */
  hits?: FxHit[]
  /** 這個提示涵蓋的拍子（第一個是 beat；一擊與接著的傷害、範圍的每一擊） */
  beats: number[]
}

/** 成人場景的一個部位接上另一個部位（誰的哪個部位 → 誰的哪個部位）。 */
export interface FxPart {
  by: string
  part: string
  to: string
  their: string
}

/** 成人場景。 */
export interface FxSceneCue extends FxBase {
  family: 'scene'
  act: FxSceneAct
  /** 做這一下的人（climax 是高潮的人；init_swap 是現在拿著主動權的人） */
  actor: string | null
  /** 對象（climax 是讓他高潮的人，自己來的是空的；init_swap 是這一對的另一個人） */
  targets: string[]
  /** link：接上的部位（雙方各是哪個部位；一次兩條、一手一個的都列） */
  parts?: FxPart[]
}

/** 直播。 */
export interface FxLiveCue extends FxBase {
  family: 'live'
  act: FxLiveAct
  /** tip：打賞的金額；goal：達成幾個目標 */
  amount?: number
  /** tip：加了多少熱度；flame：掉了多少（負的） */
  heat?: number
  /** tip 的大小 */
  size?: 'small' | 'big'
  /** flood：觀看的檔次（cold、hot、blast） */
  from?: string
  to?: string
}

/** 檢定（不是戰鬥事件、不是場景動作的拍子帶的骰）。 */
export interface FxCheckCue extends FxBase {
  family: 'check'
  act: Degree
  actor: string | null
}

/** 錢變多、變少（帳戶與現金合計）。 */
export interface FxMoneyCue extends FxBase {
  family: 'money'
  act: 'in' | 'out'
  amount: number
}

/** 拿到東西。 */
export interface FxItemCue extends FxBase {
  family: 'item'
  act: 'get'
  items: string[]
}

/** 成長：主角的基本功提升、拿到特質（遊戲沒有等級）。 */
export interface FxGrowCue extends FxBase {
  family: 'grow'
  act: 'skill' | 'perk'
  skills: string[]
  perks: string[]
}

/** 轉場。 */
export interface FxTransitionCue extends FxBase {
  family: 'transition'
  act: FxTransition
  /** block：進到的街區與它的區 */
  block?: string
  district?: string
  /** quest：任務的 id */
  quest?: string
  /** 這一拍帶骰的（時段直播開播）：成功程度 */
  degree?: Degree
}

export type FxCue = FxBattleCue | FxSceneCue | FxLiveCue | FxCheckCue | FxMoneyCue | FxItemCue | FxGrowCue | FxTransitionCue

// ---- 小工具 ----

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const isElem = (v: unknown): v is DamageType => typeof v === 'string' && (DAMAGE_TYPES as readonly string[]).includes(v)
const uniq = (xs: Array<string | null | undefined>): string[] => [...new Set(xs.filter((x): x is string => typeof x === 'string' && x !== ''))]
/** 聲音槽的名字 → 結果（拿掉 sfx_） */
const resultOf = (slot: string): string => slot.replace(/^sfx_/, '')

const STRIKES = new Set(['hit', 'crit', 'graze', 'miss'])
/** 一擊之後接著、算在這一擊裡的拍子（同一個對象的傷害） */
const FOLLOWS = new Set(['damage', 'load', 'hull'])
/** 範圍的一擊取最好的結果 */
const STRIKE_RANK: Record<string, number> = { miss: 0, graze: 1, hit: 2, crit: 3 }

/** 這一拍落在哪一個行動的範圍裡（巢狀的取最小的那一個）。 */
function spanAt(acts: readonly ReportAct[], i: number): { act: ReportAct; index: number } | null {
  let best: { act: ReportAct; index: number } | null = null
  acts.forEach((a, index) => {
    if (a.from <= i && i < a.to && (!best || a.to - a.from < best.act.to - best.act.from)) best = { act: a, index }
  })
  return best
}

const iconAct = (span: { act: ReportAct } | null): FxBattleAct | undefined => (span ? FX_ICON_ACTS[span.act.icon] ?? 'other' : undefined)

// ---- 一份報告 ----

interface StrikeMemo { act: FxBattleAct; elem: DamageType | null; attacker: string | null }

/** 一份報告的戰鬥提示（逐拍；回傳 null 的拍子交給後面的分類）。 */
class BattleReader {
  private last = new Map<string, StrikeMemo>()
  private area: { key: string; cue: FxBattleCue } | null = null
  readonly used = new Set<number>()

  constructor(private readonly report: Report, private readonly timeline: readonly TimelineBeat[], private readonly acts: readonly ReportAct[]) {}

  /** 第 i 拍：新的提示、併進前一個範圍的一擊（回傳 'merged'），或不是戰鬥的拍子（null）。 */
  read(i: number): FxBattleCue | 'merged' | null {
    const b = this.timeline[i]!
    const tag = b.tag
    if (!isBattleEvent(tag)) return null
    const data = b.data ?? {}
    const span = spanAt(this.acts, i)
    const sound = beatSlotOf(b)
    // 範圍的一擊照「同一個行動、同一個出手的人」併：中間夾著倒下、過載這些拍子不斷開，換了一擊才斷
    if (STRIKES.has(tag) && (str(data.attacker) || str(data.overlay))) return this.strike(i, b, span, sound?.slot ?? null)
    if (!sound) return null
    const target = str(data.target) ?? str(data.overlay)
    const memo = target ? this.last.get(target) : undefined
    const actor = str(data.by) ?? str(data.attacker) ?? str(data.unit) ?? memo?.attacker ?? span?.act.unit ?? null
    const targets = uniq([target, str(data.unit) !== actor ? str(data.unit) : null])
    const fixed = FX_TAG_ACTS[tag]
    const act: FxBattleAct = (tag === 'skill' || tag === 'support') && (data.hack !== undefined || data.construct !== undefined) ? 'hack'
      : fixed ?? (data.status !== undefined && FOLLOWS.has(tag) ? 'status' : memo?.act ?? iconAct(span) ?? 'other')
    const elem = isElem(data.type) ? data.type : FOLLOWS.has(tag) || tag === 'down' || tag === 'overload' ? memo?.elem ?? null : null
    const amount = typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : undefined
    const cell = tag.startsWith('cover.') && (data.side === 'ally' || data.side === 'foe') && Number.isInteger(data.slot) ? { side: data.side as 'ally' | 'foe', slot: data.slot as number } : undefined
    return {
      family: 'battle', report: this.report.id, beat: i, slot: sound.slot, why: sound.why,
      elem, act, result: resultOf(sound.slot), actor, targets, ...(amount !== undefined ? { amount } : {}), ...(cell ? { cell } : {}), beats: [i],
    }
  }

  private strike(i: number, b: TimelineBeat, span: { act: ReportAct; index: number } | null, slot: string | null): FxBattleCue | 'merged' {
    const data = b.data ?? {}
    const tag = b.tag!
    const attacker = str(data.attacker)
    const target = (str(data.target) ?? str(data.overlay))!
    const beats = [i]
    let amount = typeof data.amount === 'number' ? data.amount : 0
    let load = 0
    let elem: DamageType | null = isElem(data.type) ? data.type : null
    // 接著的傷害（同一個對象）算在這一擊裡
    for (let j = i + 1; j < this.timeline.length; j++) {
      const f = this.timeline[j]!
      if (!f.tag || !FOLLOWS.has(f.tag) || f.data?.target !== target || typeof f.data?.amount !== 'number') break
      // 感載是另一條（感載 +N，不是扣血）：不併進傷害
      if (f.tag === 'load') load += f.data.amount
      else amount += f.data.amount
      if (!elem && isElem(f.data.type)) elem = f.data.type
      beats.push(j)
      this.used.add(j)
    }
    const ia = span && span.act.unit === attacker ? iconAct(span) : undefined
    const act: FxBattleAct = data.area === true ? 'area' : ia === 'hack' || ia === 'skill' ? ia : data.melee === true || ia === 'melee' ? 'melee' : 'shoot'
    this.last.set(target, { act, elem, attacker })
    const hasAmount = tag !== 'miss' || amount > 0
    if (act === 'area') {
      const key = `${span?.index ?? '-'}:${attacker ?? '-'}`
      const open = this.area
      if (open && open.key === key) {
        const cue = open.cue
        if (!cue.targets.includes(target)) cue.targets.push(target)
        cue.hits!.push({ unit: target, result: tag, ...(hasAmount ? { amount } : {}), ...(load > 0 ? { load } : {}) })
        cue.amount = (cue.amount ?? 0) + amount
        if (load > 0) cue.load = (cue.load ?? 0) + load
        cue.beats.push(...beats)
        if ((STRIKE_RANK[tag] ?? 0) > (STRIKE_RANK[cue.result] ?? 0)) {
          cue.result = tag
          if (slot) { cue.slot = slot; cue.why = `拍子 ${tag}（範圍）` }
        }
        if (!cue.elem && elem) cue.elem = elem
        return 'merged'
      }
      const cue: FxBattleCue = {
        family: 'battle', report: this.report.id, beat: i, slot, why: `拍子 ${tag}（範圍）`, elem, act, result: tag, actor: attacker, targets: [target],
        amount, ...(load > 0 ? { load } : {}), hits: [{ unit: target, result: tag, ...(hasAmount ? { amount } : {}), ...(load > 0 ? { load } : {}) }], beats,
      }
      this.area = { key, cue }
      return cue
    }
    this.area = null
    return {
      family: 'battle', report: this.report.id, beat: i, slot, why: `拍子 ${tag}`, elem, act, result: tag, actor: attacker, targets: [target],
      ...(hasAmount ? { amount } : {}), ...(load > 0 ? { load } : {}), beats,
    }
  }
}

/** 成人場景的一拍：動作（有的話）與主動權易手（data.init_swap 幾筆就幾個）。pc 是主角（易手的另一邊）。 */
function sceneCues(report: Report, i: number, b: TimelineBeat, pc: string | null): FxSceneCue[] {
  const out: FxSceneCue[] = []
  const data = b.data ?? {}
  const act = sceneActOf(b)
  if (act) {
    const actor = b.actor ?? null
    const second = isRecord(data.second) ? data.second : null
    const to = str(data.to)
    const targets = act === 'climax' ? uniq([str(data.by)])
      : uniq([to, ...(isRecord(data.targets) ? Object.keys(data.targets) : []), second ? str(second.id) : null])
    const cue: FxSceneCue = { family: 'scene', report: report.id, beat: i, slot: FX_SCENE_SLOTS[act], why: `場景 ${b.tag}`, act, actor, targets }
    if (act === 'link' && actor) {
      const with_ = to ?? actor
      const parts: FxPart[] = [{ by: actor, part: String(data.my_part), to: with_, their: String(data.their_part) }]
      const pair2 = isRecord(data.second_pair) ? data.second_pair : null
      if (pair2 && str(pair2.my_part) && str(pair2.their_part)) parts.push({ by: actor, part: pair2.my_part as string, to: with_, their: pair2.their_part as string })
      if (second && str(second.id) && str(second.my_part) && str(second.their_part)) parts.push({ by: actor, part: second.my_part as string, to: second.id as string, their: second.their_part as string })
      cue.parts = parts
    }
    out.push(cue)
  }
  for (const s of initSwapsOf(b)) {
    const other = s.to === s.with ? pc : s.with
    out.push({ family: 'scene', report: report.id, beat: i, slot: FX_SCENE_SLOTS.init_swap, why: '場景 主動權易手', act: 'init_swap', actor: s.to, targets: uniq([other]) })
  }
  return out
}

/** 整份報告的提示：轉場、直播、錢、成長、拿到東西（system 的報告沒有）。 */
function reportCues(report: Report, pc: string | null, live: readonly LiveHit[]): FxCue[] {
  if (report.kind === 'system') return []
  const out: FxCue[] = []
  for (const t of reportTransitions(report)) {
    out.push({ family: 'transition', report: report.id, beat: -1, slot: FX_TRANSITION_SLOTS[t.act], why: `轉場 ${t.act}`, act: t.act, ...(t.block ? { block: t.block } : {}), ...(t.district ? { district: t.district } : {}) })
  }
  for (const h of live) {
    const slot = h.act === 'tip' && h.size === 'big' ? FX_LIVE_SLOTS.tip_big : FX_LIVE_SLOTS[h.act]
    out.push({
      family: 'live', report: report.id, beat: -1, slot, why: `直播 ${h.act}${h.size ? `（${h.size}）` : ''}`, act: h.act,
      ...(h.amount !== undefined ? { amount: h.amount } : {}), ...(h.heat !== undefined ? { heat: h.heat } : {}), ...(h.size ? { size: h.size } : {}),
      ...(h.from ? { from: h.from } : {}), ...(h.to ? { to: h.to } : {}),
    })
  }
  // 錢、成長、拿到東西：和聲音同一個判斷（shell/audio 的 reportOns），細節另外照變更算
  const ons = reportOns(report, pc)
  const changes: readonly Change[] = Array.isArray(report.changes) ? report.changes : []
  const slotOf = (on: string): string => REPORT_SLOTS.find((r) => r.on === on)!.slot
  for (const on of ons) {
    if (on === 'money_in' || on === 'money_out') {
      const amount = changes.filter((c) => c.op === 'cred' || c.op === 'cash').reduce((n, c) => n + num(c.delta), 0)
      out.push({ family: 'money', report: report.id, beat: -1, slot: slotOf(on), why: on === 'money_in' ? '錢變多' : '錢變少', act: on === 'money_in' ? 'in' : 'out', amount })
    } else if (on === 'level_up') {
      const skills = uniq(changes.filter((c) => c.op === 'actor.skill' && c.id === pc && num(c.delta) > 0).map((c) => str(c.skill)))
      const perks = uniq(changes.filter((c) => c.op === 'actor.perk' && c.id === pc && !c.remove).map((c) => str(c.perk)))
      out.push({ family: 'grow', report: report.id, beat: -1, slot: slotOf(on), why: '成長', act: skills.length > 0 ? 'skill' : 'perk', skills, perks })
    } else {
      const items = uniq(changes.filter((c) => c.op === 'item' && num(c.qty) > 0).map((c) => str(c.id)))
      out.push({ family: 'item', report: report.id, beat: -1, slot: slotOf(on), why: '拿到東西', act: 'get', items })
    }
  }
  return out
}

/**
 * 一串新提交的報告 → 特效提示（照報告與拍子的順序；同一份先整份、再逐拍）。state 是提交之後的狀態（直播的彈幕暴增要現在的熱度）。
 * 逐拍：成人場景的報告（adult）照場景的動作；轉場的拍子；收播那一拍的目標達成；戰鬥事件（一擊併上接著的傷害，範圍的一擊同一個行動併成一個）；
 * 其餘帶骰的照成功程度。
 */
export function fxOf(k: Pick<Kernel, 'content'>, state: GameState, reports: readonly Report[]): FxCue[] {
  const out: FxCue[] = []
  const pc = state.pc ?? null
  const live = liveHitsOf(k, state, reports)
  for (const report of reports) {
    if (!report || report.retracted) continue
    const mine: FxCue[] = [...reportCues(report, pc, live.get(report.id) ?? [])]
    const timeline = Array.isArray(report.timeline) ? report.timeline : []
    const system = report.kind === 'system'
    const folded = isBattleFold(report)
    const battle = new BattleReader(report, timeline, Array.isArray(report.acts) ? report.acts : [])
    for (let i = 0; i < timeline.length && !folded; i++) {
      const b = timeline[i]!
      const tr = transitionOfBeat(b)
      if (tr) {
        mine.push({
          family: 'transition', report: report.id, beat: i, slot: FX_TRANSITION_SLOTS[tr], why: `轉場 ${tr}`, act: tr,
          ...(tr === 'quest' && str(b.data?.quest) ? { quest: b.data!.quest as string } : {}), ...(b.roll?.degree ? { degree: b.roll.degree } : {}),
        })
        // 轉場的那一拍自己帶骰（時段直播開播擲的那一下）：成功程度照一般的檢定出（大成功冒字）；system 的報告沒有
        const rolled = b.roll?.degree
        if (!system && rolled && ROLL_SLOTS[rolled]) mine.push({ family: 'check', report: report.id, beat: i, slot: ROLL_SLOTS[rolled], why: `骰 ${rolled}`, act: rolled, actor: b.actor ?? null })
        continue
      }
      if (system) continue
      if (report.adult === true) {
        const scene = sceneCues(report, i, b, report.actor ?? pc)
        if (scene.length > 0) {
          mine.push(...scene)
          continue
        }
      }
      const goals = liveGoalsOf(b)
      if (goals > 0) {
        mine.push({ family: 'live', report: report.id, beat: i, slot: FX_LIVE_SLOTS.goal, why: '直播 goal', act: 'goal', amount: goals })
        continue
      }
      if (battle.used.has(i)) continue
      const hit = report.adult === true ? null : battle.read(i)
      if (hit === 'merged') continue
      if (hit) {
        mine.push(hit)
        continue
      }
      const degree = b.roll?.degree
      if (degree && ROLL_SLOTS[degree]) mine.push({ family: 'check', report: report.id, beat: i, slot: ROLL_SLOTS[degree], why: `骰 ${degree}`, act: degree, actor: b.actor ?? null })
    }
    out.push(...mine.slice(0, FX_MAX_CUES))
  }
  return out
}
