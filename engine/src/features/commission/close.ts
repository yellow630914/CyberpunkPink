// L6 功能 commission 的結算：評價、路線留下的後果、歷練點；戰敗被接受之後的委託失敗（回到入口）與不算失敗（留在這個階段的開頭）。
// 輿論面（M5-commission-opinion）：face.opinion 交回之後記進 Run.opinion、給連動與警戒與敵對值（V38）、決定性的一場沒贏就失敗（V37）；贏了的輿論階段算一個「交涉成功的階段」，走了輿論的路線留下「公開的敵人」。
// 規格：COMMISSIONS 2.3 節的表（規模與歷練點）、第 8 節；COMBAT_SYSTEM 8.4、8.5 節；SERIES 第 6 節；FACTIONS 6.2 節；CORE_RULES 7.1 節；
// dev/adr/0016 第一、二節與 G16；dev/work/M2-commission-close.md。
// 區域狀態的餘波（M7-district-aftermath）：做完時照規則表 aftermath（DOWNTIME 6.1 節「委託的餘波」、COMMISSIONS 第 8 節；dev/adr/0025 第十節第 7 點）在委託的那一區加狀態；失敗與撤退沒有。
//
// 純函式：讀狀態、回傳數字或報告草稿；不碰登錄表（登記在 index.ts）。報酬、付法、分帳、街頭信譽不在這裡：
// M2-fixer 聽 activity.end 自己算，這裡只把評價（rating）與進來時的 terms 交出去。
//
// 失敗怎麼走（接受戰敗、fails_commission 是 true）：
//   1. 聽 activity.end（kind defeat、outcome accept、那一場的 origin 是這件委託）：回傳一筆變更（失敗的記號，pending）與 rewind（entry）。
//   2. 核心在同一次提交裡回到進去之前的快照；rewind.keep 把失敗的記號與要發的結果帶到回去之後的狀態。
//   3. 回去之後的那一份報告（action rewind）套用之後，report.after 看到 pending 的記號，接著提交一份 commission.failed，
//      在那一份裡發 activity.end（outcome failed）；記號留著（pending 變成 false），其餘的都回去了。
// 沒有 fails_commission：不回退。人留在這個階段，地圖關掉、回到選分支之前（遭遇下次選分支時重新放），警戒與拿到的連動留著。

import type { ActivityEndMerged, ActivityEndReturn, Change, ContentEntry, Effect, GameState, Kernel, Origin, ReportDraft, ReportRewind } from '../../core'
import { DISTRICT_STATE_KIND, clone, effectCtx, endActivity, isRecord, meterOf, scaledXp } from '../../core'
import type { OpinionRecord, RouteEntry, Run } from './model'
import { ACTIVITY, DEFAULT_NET_RULES, FAILED_EXT, OPINION_LINKS, SCALE_STAGES, TRACE_MIN, clamp, commissionRules, faceOf, gradeOf, isLast, netRules, opinionFaceRules, readRun, runChange } from './model'
import type { CommissionRules, NetRules } from './model'
import { balanceOf, questNoteOf, questRepOf } from './pay'

/** 評價的四級，由低到高 */
export const RATINGS = ['C', 'B', 'A', 'S'] as const
export type Rating = (typeof RATINGS)[number]
/** 從 B 起算 */
const BASE_RATING = 1

/** 區域狀態的效果種類（核心；沒有人註冊時餘波略過） */
export const DISTRICT_STATE_EFFECT = 'district_state'

/** 給歷練點的效果種類：還沒有人註冊（abilities 的功能沒裝或還沒做）時只在結果裡帶數字，不寫進狀態。 */
export const XP_EFFECT = 'xp'
/** 敵對值的效果種類（核心的量表自動註冊；沒有人定義量表時不加） */
export const HOSTILITY_EFFECT = 'hostility'

// ---- 評價 ----

export interface RatingParts {
  /** 潛行或交涉成功的階段數（每個 +1） */
  stealth: number
  /** 拿到的連動夠不夠多（+1 或 0） */
  links: number
  /** 警戒最後在門檻以上（−1 或 0） */
  alert: number
  /** 警戒或追蹤度到過上限（−1 或 0） */
  peak: number
  /** 事件讓雇主不滿（commission_mod 的 client_upset，M7-engine-I GH-11）：−1；沒有就沒有這個鍵 */
  client?: number
  /** 加起來的分數（B 為 0） */
  score: number
}

/**
 * 評價（G16）：從 B 起算；每個潛行或交涉成功的階段 +1、三個以上連動 +1、警戒最後在 60 以上 −1、到過 100 再 −1；夾在 C～S 四級之內。
 * 內海面（M3-commission-net）的壓力條照同一個門檻看追蹤度：最後在 60 以上 −1（和警戒同一項，兩條都過了也只扣一次）、到過 90 再 −1（同樣是那一項）。
 * 事件讓雇主不滿（commission_mod 的 client_upset，M7-engine-I GH-11）再 −1（rating_parts.client）。
 */
export function rate(run: Run, rules: CommissionRules, alert: number, peak: number, net: NetRules = DEFAULT_NET_RULES): { rating: Rating; parts: RatingParts } {
  // 潛行或交涉成功的階段，加上走了輿論而且贏了的階段（大勝、小勝；同一個階段只算一次）。
  // 走輿論的階段只看輿論戰的輸贏：選路時的交涉過了、那一場卻沒贏，不算（長局第二輪 L12 ⑪）
  const won = (run.opinion ?? []).filter((o) => o.outcome === 'major' || o.outcome === 'minor').map((o) => o.stage)
  const stealth = new Set([...run.route.filter((r) => r.roll === 'pass' && r.face !== 'opinion').map((r) => r.stage), ...won]).size
  const links = run.links.length >= rules.rating_links ? 1 : 0
  const high = alert >= rules.rating_alert || (run.trace ?? 0) >= rules.rating_alert ? -1 : 0
  const top = peak >= rules.rating_peak || (run.net_peak ?? 0) >= net.rating_trace_peak ? -1 : 0
  const client = run.client_upset ? -1 : 0
  const score = stealth + links + high + top + client
  return { rating: RATINGS[clamp(BASE_RATING + score, 0, RATINGS.length - 1)]!, parts: { stealth, links, alert: high, peak: top, ...(client !== 0 ? { client } : {}), score } }
}

/** 評價每一項的名字（結算那一行與畫面共用的講法；順序就是列的順序） */
const RATING_PART_NAME: ReadonlyArray<[key: Exclude<keyof RatingParts, 'score'>, name: string]> = [
  ['stealth', '潛行或交涉成功的階段'], ['links', '拿到的連動'], ['alert', '警戒或追蹤度最後偏高'], ['peak', '警戒或追蹤度到過上限'], ['client', '雇主不滿'],
]

/** 評價每一項的加減，一句話（0if：結算只寫字母，玩家看不出加減）：「評價從 B 起算：潛行或交涉成功的階段 +1、警戒或追蹤度最後偏高 −1。」；一項都沒有就寫沒有加減。 */
export function ratingPartsLine(parts: RatingParts): string {
  const rows = RATING_PART_NAME.flatMap(([key, name]) => {
    const n = parts[key]
    return typeof n === 'number' && n !== 0 ? [`${name} ${n > 0 ? '+' : '−'}${Math.abs(n)}`] : []
  })
  return rows.length > 0 ? `評價從 ${RATINGS[BASE_RATING]} 起算：${rows.join('、')}。` : `評價從 ${RATINGS[BASE_RATING]} 起算，沒有加減。`
}

// ---- 路線的後果 ----

export interface Fallout {
  /** 受影響的勢力（目標勢力；沒有目標勢力是 null） */
  faction: string | null
  /** 目標勢力的敵對值加多少（現實與內海兩份加起來；沒有就是 0） */
  delta: number
  /** 走了現實的階段數（潛行或交涉成功的不算） */
  reality: number
  /** 其中強攻的階段數（強攻，或潛行與交涉沒過、照強攻走的） */
  assault: number
  /** 走了內海留下的那一份（N34；有階段走了內海才有這個欄位）：走了幾個內海的階段、整趟最後的追蹤度、被定位算進去的那一份、目標勢力的內海敵對值（delta 已經包含它） */
  net?: { stages: number; trace: number; located: number; delta: number }
  /** 管網路的勢力各加多少（net_watchers；有階段走了內海才有這個欄位） */
  watchers?: Array<{ faction: string; delta: number }>
}

/**
 * 這件委託會惹到的目標勢力：沒有目標勢力是 null；委託人就是目標勢力自己（employer；勢力線裡自己人的事，例：沃克請你對付星旗基地的軍需官）也是 null——
 * 替它做事不加它的敵對值，做完、輸掉輿論戰、被定位都一樣（v0.1.7 重驗）。
 */
function hostileTarget(run: Run): string | null {
  const t = run.def.target_faction
  return t !== 'none' && t.trim() && t !== run.def.employer ? t : null
}

/**
 * 路線的後果（COMMISSIONS 第 8 節、FACTIONS 6.2 節）：有階段走了現實，目標勢力的敵對值 +5，每個強攻的階段再 +3，最多 +15；全部走潛行或交涉成功不加。
 * 有階段走了內海（N34）：每 20 點追蹤度（做完時整趟最後的值）目標勢力的敵對值 +1（進位、最多 5），不算被定位的那一次（不算失敗的戰敗而且是被定位：另外 +5）；
 * 管網路的勢力（規則表 net_watchers）各 +2。
 * 輿論面的敵對值不在這裡：輸掉的那一場的對手勢力 +op_enemy_hostility，在那一場交回時加（opinionEnd；B071）。
 */
export function fallout(run: Run, rules: CommissionRules, netR: NetRules = DEFAULT_NET_RULES): Fallout {
  const faction = hostileTarget(run)
  const real = run.route.filter((r) => r.face === 'meat' && r.roll !== 'pass')
  const assault = real.filter((r) => r.kind === 'assault' || r.roll === 'fail').length
  const meat = faction !== null && real.length > 0 ? Math.min(rules.hostility_max, rules.hostility_base + rules.hostility_per_assault * assault) : 0
  const stages = new Set(run.route.filter((r) => r.face === 'net').map((r) => r.stage)).size
  if (stages === 0) return { faction, delta: meat, reality: real.length, assault }
  const trace = run.trace ?? 0
  const located = run.net_located === true ? netR.net_located_hostility : 0
  const net = faction !== null ? Math.min(netR.net_hostility_max, Math.ceil(Math.max(0, trace) / netR.net_hostility_step)) + located : 0
  const watchers = netR.net_watcher_hostility > 0 ? netR.net_watchers.map((f) => ({ faction: f, delta: netR.net_watcher_hostility })) : []
  return { faction, delta: meat + net, reality: real.length, assault, net: { stages, trace, located, delta: net }, watchers }
}

// ---- 委託的餘波 ----

/**
 * 委託的餘波（DOWNTIME 6.1 節）：照 commissionRules(k).aftermath 的順序，每一條——狀態查不到略過；faces 有寫而路線沒有任何一段走了那幾面略過；
 * target_class 有寫而沒有目標勢力、或它的 class 不在裡面略過；對上的回一筆 district_state（區是委託的區、source commission；days 有寫才帶）。
 */
export function aftermathEffects(k: Kernel, _state: GameState, info: { district: string; route: RouteEntry[]; target_faction?: string }): Effect[] {
  const out: Effect[] = []
  const target = info.target_faction !== undefined && info.target_faction !== 'none' && info.target_faction.trim() ? info.target_faction : undefined
  const cls = target !== undefined ? k.content.get<ContentEntry & { class?: string }>('faction', target)?.class : undefined
  for (const rule of commissionRules(k).aftermath) {
    if (!k.content.has(DISTRICT_STATE_KIND, rule.state)) continue
    // 現實面的階段要真的動過手才算（0ll-D：fought 是 false 的不算；舊資料沒有這個欄位照舊算）
    if (rule.faces && !info.route.some((r) => rule.faces!.includes(r.face) && !(r.face === 'meat' && r.fought === false))) continue
    if (rule.target_class && (cls === undefined || !rule.target_class.includes(cls))) continue
    out.push({ kind: DISTRICT_STATE_EFFECT, state: rule.state, district: info.district, source: 'commission', ...(rule.days !== undefined ? { days: rule.days } : {}) } as Effect)
  }
  return out
}

// ---- 歷練點 ----

/** 乘歷練倍率之前的一份：照規模固定給（小 20、中 35、大 60），不看評價。交給歷練點的效果，倍率由效果乘。 */
const baseXp = (rules: CommissionRules, scale: string): number => (Object.hasOwn(SCALE_STAGES, scale) ? rules[`xp_${scale}` as 'xp_small'] : 0)

/** 玩家拿到的歷練點：照規模的一份乘存檔規則的歷練倍率（四捨五入；和效果同一個算法）。預估與結果用。 */
export function xpFor(state: Pick<GameState, 'rules'>, rules: CommissionRules, scale: string): number {
  return scaledXp(state.rules, baseXp(rules, scale))
}

// ---- 給畫面的預估 ----

export interface CloseForecast {
  /** 現在做完的話會是什麼評價 */
  rating: Rating
  parts: RatingParts
  /** 現在的路線會留下的敵對值 */
  fallout: Fallout
  /** 做完拿到的歷練點 */
  xp: number
}

/** 預估：照現在的路線、連動與警戒（alert 是現在的、peak 是到過的最高）算做完的話會是什麼。 */
export function forecast(state: GameState, run: Run, rules: CommissionRules, alert: number, peak: number, net: NetRules = DEFAULT_NET_RULES): CloseForecast {
  const r = rate(run, rules, alert, peak, net)
  return { rating: r.rating, parts: r.parts, fallout: fallout(run, rules, net), xp: xpFor(state, rules, run.def.scale) }
}

// ---- 結果 ----

/** activity.end 的 result：進來時的 terms 與輔助面的設定原樣不動；extra 是評價、歷練點與路線的後果（做完或失敗才有）。 */
export function resultOf(run: Run, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    commission: run.def.id, kind: run.def.kind, main: run.def.main, scale: run.def.scale, grade: gradeOf(run.def.grade),
    target_faction: run.def.target_faction, district: run.def.district, ...(run.def.employer !== undefined ? { employer: run.def.employer } : {}),
    stages: run.def.stages.length, route: clone(run.route), links: run.links.map((l) => l.id), alert: run.alert, peak: run.peak,
    trace: run.trace ?? 0, net_peak: run.net_peak ?? 0,
    ...(run.def.conditions ? { conditions: clone(run.def.conditions) } : {}),
    ...(run.setup.terms !== undefined ? { terms: clone(run.setup.terms) } : {}), ...(run.setup.aux !== undefined ? { aux: clone(run.setup.aux) } : {}),
    ...(run.aux && run.aux.log.length > 0 ? { aux_log: clone(run.aux.log) } : {}),
    ...(run.opinion && run.opinion.length > 0 ? { opinion: clone(run.opinion) } : {}),
    ...clone(extra),
  }
}

/** 委託自己要加的敵對值：一個勢力一筆（amount 是乘區的倍率之前的） */
type Hostile = ReadonlyMap<string, number>

/** 這一筆敵對值實際會加多少（照主角所在的區乘過倍率）；套不上的是 null */
function hostilityOf(k: Kernel, state: GameState, faction: string, amount: number): { changes: Change[]; lines: string[]; real: number } | null {
  if (!k.effects.has(HOSTILITY_EFFECT)) return null
  const res = k.effects.resolve([{ kind: HOSTILITY_EFFECT, key: faction, amount }], effectCtx(k, state, { source: 'builtin' }))
  if (res.errors.length > 0) return null
  return { changes: res.changes, lines: res.lines, real: (res.effects as Array<Record<string, unknown>>).reduce((t, e) => t + (e.kind === HOSTILITY_EFFECT && typeof e.amount === 'number' ? e.amount : 0), 0) }
}

/** 給 activity.end 的 result（hostility_given）：委託自己要加的敵對值，每個勢力實際的量。發起的人（任務點）寫了同一個勢力而且比較小的，就不給自己那一份（quest/run.ts 的 onEnd）；沒有要加的不寫。 */
function givenOf(k: Kernel, state: GameState, hostile: Hostile): { hostility_given?: Array<{ faction: string; amount: number }> } {
  const list = [...hostile].flatMap(([faction, amount]) => {
    const real = hostilityOf(k, state, faction, amount)?.real ?? 0
    return real > 0 ? [{ faction, amount: real }] : []
  })
  return list.length > 0 ? { hostility_given: list } : {}
}

/**
 * 加委託自己的敵對值。同一件事對同一個勢力只算一份、取大的（v0.1.8 G2；和輿論戰的 v0.1.7 F23 同一個規則，見 opinion/after.ts）：
 * handed 是發起的人（任務點、事件）在 activity.end 交回的變更，同一個勢力加了多少；給得夠多就不再加，不夠的補到委託的那個數字。
 * 任務點看得到 hostility_given，比較小的那一份自己不給，所以紀錄只有一筆。
 */
function applyHostility(k: Kernel, state: GameState, hostile: Hostile, handed: readonly Change[]): { changes: Change[]; lines: string[] } {
  const out: { changes: Change[]; lines: string[] } = { changes: [], lines: [] }
  for (const [faction, amount] of hostile) {
    let got = hostilityOf(k, state, faction, amount)
    if (!got) continue
    const given = handed.reduce((t, c) => (c.op === 'meter' && c.kind === HOSTILITY_EFFECT && c.key === faction && typeof c.delta === 'number' ? t + c.delta : t), 0)
    if (given > 0) {
      if (given >= got.real) continue
      const res = k.effects.resolve([{ kind: HOSTILITY_EFFECT, key: faction, amount: got.real - given, adjusted: true } as Effect], effectCtx(k, state, { source: 'builtin' }))
      if (res.errors.length > 0) continue
      got = { ...got, changes: res.changes, lines: res.lines }
    }
    out.changes.push(...got.changes)
    out.lines.push(...got.lines)
  }
  return out
}

/**
 * 做完（finish）要套的：敵對值與歷練點的變更、給玩家看的句子、算出來的數字（放進 result）。沒有人註冊的效果種類不套（功能沒裝）。
 * handed：activity.end 交回的變更（任務點、事件給的；敵對值不重複算，applyHostility）。finish 先拿 result 去發 activity.end，再帶著交回的變更算一次。
 */
export function settleDone(k: Kernel, state: GameState, run: Run, handed: readonly Change[] = []): { changes: Change[]; lines: string[]; result: Record<string, unknown> } {
  const rules = commissionRules(k)
  const nr = netRules(k)
  const { rating, parts } = rate(run, rules, run.alert, run.peak, nr)
  const fall = fallout(run, rules, nr)
  const xp = xpFor(state, rules, run.def.scale)
  const changes: Change[] = []
  // 任務線開的委託沒有中間人：報酬照公式（預設不看評價；0i8、COMMISSIONS 2.3 節），評價照 quest_pay.rating_rep 給街頭信譽（預設 S +1；0ig）
  const note = questNoteOf(run, rules)
  const lines: string[] = [`評價 ${rating}。`, ratingPartsLine(parts), ...(note !== null ? [note] : []), ...(run.client_upset ? ['雇主對這一趟不太滿意。'] : [])]
  const ctx = effectCtx(k, state, { source: 'builtin' })
  // 同一個勢力（目標勢力也在管網路的清單裡）只結算一次
  const hostile = new Map<string, number>()
  if (fall.faction !== null && fall.delta > 0) hostile.set(fall.faction, fall.delta)
  for (const w of fall.watchers ?? []) if (w.delta > 0) hostile.set(w.faction, (hostile.get(w.faction) ?? 0) + w.delta)
  const added = applyHostility(k, state, hostile, handed)
  changes.push(...added.changes)
  lines.push(...added.lines)
  if (xp > 0 && k.effects.has(XP_EFFECT)) {
    const res = k.effects.resolve([{ kind: XP_EFFECT, amount: baseXp(rules, run.def.scale) }], ctx)
    if (res.errors.length === 0) {
      changes.push(...res.changes)
      lines.push(...res.lines)
    }
  }
  // 任務線開的委託（沒有中間人）：做完付尾款，結算頁寫報酬與尾款（0ia）
  const pay = balanceOf(run, rules, rating)
  if (pay) {
    changes.push(...pay.changes)
    lines.push(...pay.lines)
  }
  // 任務線開的委託：評價給的街頭信譽（量是算好的，final 不被非委託來源的夾值管；沒有人定義信譽就略過），結算句寫出來（0ig）
  let repGiven: number | undefined
  const repWant = questRepOf(run, rules, rating)
  if (repWant !== 0 && k.effects.has('rep')) {
    const res = k.effects.resolve([{ kind: 'rep', amount: repWant, final: true }], ctx)
    if (res.errors.length === 0) {
      repGiven = res.changes.reduce((n, c) => n + (c.op === 'meter' && typeof c.delta === 'number' ? c.delta : 0), 0)
      changes.push(...res.changes)
      lines.push(repGiven !== 0 ? `評價 ${rating}：街頭信譽 ${repGiven > 0 ? '+' : '−'}${Math.abs(repGiven)}。` : `評價 ${rating}：街頭信譽已經到頭，沒有再變。`)
    }
  }
  // 委託的餘波：委託的那一區加區域狀態（內建的來源；DOWNTIME 6.1 節）
  const aftermath: string[] = []
  if (k.effects.has(DISTRICT_STATE_EFFECT) && run.def.district) {
    const fx = aftermathEffects(k, state, { district: run.def.district, route: run.route, ...(run.def.target_faction ? { target_faction: run.def.target_faction } : {}) })
    if (fx.length > 0 && k.effects.validate(fx, ctx).length === 0) {
      const res = k.effects.resolve(fx, ctx)
      if (res.errors.length === 0) {
        changes.push(...res.changes)
        // 餘波的來由寫出來（0i8；batch6：「蜂巢：火拼，持續 4 天」看不出和這件委託的關係）
        lines.push(`這件委託在現實面動了手，留下餘波：${res.lines.join('')}`)
        aftermath.push(...fx.map((e) => (e as unknown as { state: string }).state))
      }
    }
  }
  const reward = opinionReward(k, state, run)
  if (reward) {
    changes.push(...reward.changes)
    lines.push(...reward.lines)
  }
  return {
    changes, lines,
    result: { rating, rating_parts: parts, xp, ...(pay ? { quest_pay: pay.info } : {}), ...(repGiven !== undefined ? { quest_rep: repGiven } : {}), ...(run.client_upset ? { client_upset: true } : {}), ...(aftermath.length > 0 ? { aftermath } : {}), ...(reward ? { opinion_reward: reward.info } : {}), hostility: { faction: fall.faction, delta: fall.delta, reality: fall.reality, assault: fall.assault, ...(fall.net ? { net: fall.net, watchers: fall.watchers } : {}) }, ...givenOf(k, state, hostile) },
  }
}

// ---- 撤退（玩家按撤退，與 face.net 交回 retreat 共用） ----

/** 撤退回到進去之前的那一句（報告的 rewind） */
export const RETREAT_REWIND: ReportRewind = { kind: 'entry', summary: '你從副本撤退，所有進度回到進去之前；剛才那段經歷只留下紀錄。', fresh: true, reason: 'retreat' }

/** 撤退的結算：發 commission 的 activity.end（outcome retreat；中間人聽它記下「委託還在手上」）。撤退之後不會再開新的活動：處理函式要的 launch 丟掉。 */
export function retreatEnd(k: Kernel, state: GameState, run: Run): ActivityEndMerged {
  const end = endActivity(k, { state, kind: ACTIVITY, id: run.def.id, origin: run.origin, outcome: 'retreat', result: resultOf(run) })
  end.launch = []
  return end
}

// ---- 輿論面做完的收穫（COMMISSIONS 第 8 節；B070） ----

/**
 * 委託做完時，有階段走了輿論的，照最後一場輿論戰（Run.opinion 裡 stage 最大的那一筆）的結果給一次：
 * 大勝 訂閱 +3%（現有訂閱的，無條件捨去）、公信力 +2；小勝 +1%、+1；平手與其餘什麼都沒有。人氣、打賞、格子加成、議題結果、街頭信譽都不給。
 * 沒有人註冊訂閱或公信力的效果（沒裝頻道）那一項略過；兩項都沒給就沒有收穫。
 */
export function opinionReward(k: Kernel, state: GameState, run: Run): { changes: Change[]; lines: string[]; info: { outcome: string; stage: number; subs: number; cred: number } } | null {
  const rec = (run.opinion ?? []).reduce<OpinionRecord | null>((best, o) => (best === null || o.stage > best.stage ? o : best), null)
  if (!rec || (rec.outcome !== 'major' && rec.outcome !== 'minor')) return null
  const rules = opinionFaceRules(k)
  const pct = rec.outcome === 'major' ? rules.op_done_major_subs_pct : rules.op_done_minor_subs_pct
  const credGain = rec.outcome === 'major' ? rules.op_done_major_cred : rules.op_done_minor_cred
  const wanted: Array<Record<string, unknown>> = []
  let subs = 0
  if (k.effects.has('subs') && k.meters.has('subs')) {
    subs = Math.floor((meterOf(k, state, 'subs') * pct) / 100 + 1e-9)
    if (subs > 0) wanted.push({ kind: 'subs', amount: subs })
  }
  let cred = 0
  if (k.effects.has('credibility') && credGain > 0) {
    cred = credGain
    wanted.push({ kind: 'credibility', amount: cred })
  }
  if (wanted.length === 0) return null
  const res = k.effects.resolve(wanted, effectCtx(k, state, { source: 'builtin' }))
  if (res.errors.length > 0) return null
  return {
    changes: res.changes,
    lines: [`輿論面的收穫：訂閱 +${subs}、公信力 +${cred}。`],
    info: { outcome: rec.outcome, stage: rec.stage, subs, cred },
  }
}

// ---- 內海面交回（活動 face.net 的 activity.end；dev/adr/0018 第九節） ----

const intOr = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isSafeInteger(v) ? v : fallback)

/**
 * face.net 交回了：
 *   done      整趟的追蹤度與到過的最高值記下來、這一段算做完（接里程碑照舊）；這件委託第一次到過 net_alert_at（60）警戒 +net_alert，只加一次；
 *             面的資料寫了 controls 而 result.controls 是空的（沒有接管）：這一面的 gives 不給（no_gives）。
 *   retreat   和玩家按撤退一樣：同一份結算（commission 的 retreat）、同一個 rewind。撤退那一句子網的收尾已經寫了，這裡不再寫一次（r53 甲 10）。
 *   located   和「戰敗被接受而且算失敗」一樣（N15）：留失敗的記號、回到進去之前；目標勢力的敵對值另外加。
 *   其餘      這一段沒有完成，可以再來一次。
 */
export function netEnd(k: Kernel, state: GameState, run: Run, outcome: string, result: Record<string, unknown>): ActivityEndReturn {
  if (outcome === 'retreat') {
    const end = retreatEnd(k, state, run)
    return { changes: end.changes, lines: [...end.lines], rewind: RETREAT_REWIND }
  }
  if (outcome === 'located') return failReturn(k, run, { located: true, net: true, ...(typeof result.trace === 'number' ? { trace: result.trace } : {}) }, true)
  if (outcome !== 'done') return { changes: [runChange({ ...run, done: false })], lines: ['這一段沒有完成，可以再來一次。'] }
  const rules = netRules(k)
  const trace = clamp(intOr(result.trace, run.trace), TRACE_MIN, 100)
  const peak = Math.max(run.net_peak, trace, clamp(intOr(result.peak, trace), TRACE_MIN, 100))
  const lines = ['這一段完成了。']
  const next: Run = { ...run, done: true, trace, net_peak: peak }
  if (!run.net_alerted && peak >= rules.net_alert_at) {
    next.net_alerted = true
    const before = next.alert
    next.alert = clamp(before + rules.net_alert, 0, 100)
    next.peak = Math.max(next.peak, next.alert)
    if (next.alert > before) lines.push(`追蹤度到過 ${rules.net_alert_at}：委託的警戒 +${next.alert - before}。`)
  }
  // 面的資料寫了 controls：接管了才有那個連動（沒寫 controls 的面不受影響）
  const wanted = run.def.stages[run.stage - 1]?.faces.net?.controls
  const taken = Array.isArray(result.controls) ? result.controls.length : 0
  if (Array.isArray(wanted) && wanted.length > 0 && taken === 0) next.no_gives = true
  else delete next.no_gives
  return { changes: [runChange(next)], lines }
}

// ---- 輿論面交回（活動 face.opinion 的 activity.end；dev/adr/0020 第六節、V36～V38） ----

const scoreOf = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0)

/** 這一場是被收買、或被帶走：不論是不是最後一個階段，都算委託失敗（V36：接受收買 ＝ 委託失敗、回到入口；被帶走照戰敗） */
const forcedLoss = (result: Record<string, unknown>): boolean => result.bribed !== undefined || result.captured === true

/**
 * face.opinion 交回了（outcome 是 major、minor、draw、lost 之一；其餘當作這一段沒有完成、可以再來一次）：
 *   記進 Run.opinion（階段、結果、你的分數、對手的分數）。
 *   不是最後一個階段（V38）：四種都把這個階段標成做完、接里程碑。
 *     major  給 op_major（副本有寫才給）；小勝以上的 gives 由里程碑給。
 *     minor  給 op_minor；同上（這一面的 gives 是 major_only 的連動時不給：要大勝才拿得到）。
 *     draw   什麼都不給（連這一面的 gives 也不給）。
 *     lost   給 op_lost（有寫才給）、警戒 +op_lost_alert、目標勢力的敵對值 +op_lost_hostility、輸給的那個對手勢力的敵對值 +op_enemy_hostility（和目標勢力是同一個時只加一次，取大的；使用者 2026-12-25）；不給 gives。
 *   最後一個階段（V37）：major、minor 標成做完（接里程碑與 finish）；其餘（opinion 先給過三選一，交回來的就是被接受的）照「戰敗被接受而且算失敗」：留記號、回到入口；輸的話對手勢力的敵對值 +op_enemy_hostility 也照加（回去之後那一份 commission.failed 才加，FailedMark.foe）。
 *   被收買、被帶走（result.bribed、result.captured）：不論哪個階段都照上一條失敗；被帶走本來還要先開戰敗事件，做不到（要 defeat 開一個不是從戰鬥來的入口），先只回到入口。
 */
export function opinionEnd(k: Kernel, state: GameState, run: Run, outcome: string, result: Record<string, unknown>): ActivityEndReturn {
  if (!(['major', 'minor', 'draw', 'lost'] as readonly string[]).includes(outcome)) return { changes: [runChange({ ...run, done: false })], lines: ['這一段沒有完成，可以再來一次。'] }
  const rec: OpinionRecord = { stage: run.stage, outcome, you: scoreOf(result.you), foe: scoreOf(result.foe) }
  const opinion = [...(run.opinion ?? []).filter((o) => o.stage !== run.stage), rec]
  const won = outcome === 'major' || outcome === 'minor'
  const rules = opinionFaceRules(k)
  // 輸掉的那一場：對手勢力的敵對值 +op_enemy_hostility（B071；使用者 2026-12-03：一個階段一次、不看最後有沒有做完，最後一場輸了也加）。被收買（result.bribed）不算輸給對手
  const foeFaction = typeof result.faction === 'string' && result.faction.trim() !== '' ? result.faction : null
  const foeHostile = outcome === 'lost' && result.bribed === undefined && foeFaction !== null && rules.op_enemy_hostility > 0 ? { faction: foeFaction, amount: rules.op_enemy_hostility } : null
  if (forcedLoss(result) || (isLast(run) && !won)) {
    const defeat = { opinion: true, outcome, you: rec.you, foe: rec.foe, ...(result.bribed !== undefined ? { bribed: result.bribed } : {}), ...(result.captured === true ? { captured: true } : {}) }
    return failReturn(k, { ...run, opinion }, defeat, false, foeHostile)
  }
  const next: Run = { ...run, done: true, opinion }
  const lines: string[] = []
  const changes: Change[] = []
  const linkId = outcome === 'major' ? OPINION_LINKS[0] : outcome === 'minor' ? OPINION_LINKS[1] : outcome === 'lost' ? OPINION_LINKS[2] : undefined
  if (linkId !== undefined && run.def.links[linkId] && !next.links.some((l) => l.id === linkId)) {
    next.links = [...next.links, { id: linkId, from: run.stage, face: 'opinion' }]
    lines.push(`拿到連動「${run.def.links[linkId]!.name}」。`)
  }
  // 小勝以上才給這一面的 gives（里程碑看 no_gives）；gives 的連動寫了 major_only 的，小勝也不給（M7-engine-followups-4）
  const gives = faceOf(run)?.gives
  if (won && !(outcome === 'minor' && gives !== undefined && run.def.links[gives]?.major_only === true)) delete next.no_gives
  else next.no_gives = true
  lines.unshift({ major: '這一場輿論戰大勝。', minor: '這一場輿論戰小勝。', draw: '這一場輿論戰平手。', lost: '這一場輿論戰輸了。' }[outcome as 'major'])
  if (outcome === 'lost') {
    const before = next.alert
    next.alert = clamp(before + rules.op_lost_alert, 0, 100)
    next.peak = Math.max(next.peak, next.alert)
    if (next.alert > before) lines.push(`委託的警戒 +${next.alert - before}。`)
    const faction = hostileTarget(run)
    // 目標勢力與輸給的對手勢力各加一次；兩個是同一個勢力時只加一次，取大的那一筆（使用者 2026-12-25；以前兩筆都加）
    const hostile = new Map<string, number>()
    if (faction !== null && rules.op_lost_hostility > 0) hostile.set(faction, rules.op_lost_hostility)
    if (foeHostile !== null) hostile.set(foeHostile.faction, Math.max(hostile.get(foeHostile.faction) ?? 0, foeHostile.amount))
    if (k.effects.has(HOSTILITY_EFFECT)) for (const [key, amount] of hostile) {
      const res = k.effects.resolve([{ kind: HOSTILITY_EFFECT, key, amount }], effectCtx(k, state, { source: 'builtin' }))
      if (res.errors.length === 0) {
        changes.push(...res.changes)
        lines.push(...res.lines)
      }
    }
  }
  return { changes: [...changes, runChange(next)], lines }
}

// ---- 失敗的記號 ----

export interface FailedMark {
  commission: string
  name: string
  /** 當初是誰發起這一趟的（activity.end 的 origin） */
  origin: Origin
  /** activity.end（outcome failed）要帶的結果 */
  result: Record<string, unknown>
  /** 還沒有發 activity.end（回去之後的那一份報告套用之後才發） */
  pending: boolean
  /** 被定位而失敗（N15、N34）：回去之後目標勢力的敵對值 +amount（失敗的路線後果不留，這一份是被定位另外的） */
  located?: { faction: string; amount: number }
  /** 輿論戰最後一場輸了（B071）：回去之後輸給的那個對手勢力的敵對值 +amount（和被定位一樣，失敗的路線後果不留、這一份是另外的） */
  foe?: { faction: string; amount: number }
}/** 讀 state.ext.commission_failed：沒有、或壞掉的回傳 null（回傳的是複製品）。 */
export function failedOf(state: Pick<GameState, 'ext'>): FailedMark | null {
  const raw = state.ext[FAILED_EXT]
  if (!isRecord(raw) || typeof raw.commission !== 'string' || !isRecord(raw.origin) || typeof raw.origin.by !== 'string' || !isRecord(raw.result) || typeof raw.pending !== 'boolean') return null
  return clone(raw) as unknown as FailedMark
}

const failedChange = (mark: FailedMark | null): Change => ({ op: 'ext', key: FAILED_EXT, value: mark ? clone(mark) : null })

/** 這一場戰鬥是這件委託這一段發起的（看 ext 的 commission 與 stage：探索進圖開的戰鬥 by 會被換成 core，ext 的鍵還在）。 */
export function mineOf(run: Run, origin: { ext?: Record<string, unknown> }): boolean {
  const ext = origin.ext
  return !!ext && ext.commission === run.def.id && ext.stage === run.stage
}

// ---- 戰敗被接受 ----

/**
 * 聽 activity.end（kind defeat、outcome accept、那一場是這件委託發起的）。
 * fails_commission 是 true：留下失敗的記號、回傳 rewind（entry），其餘交給核心回到進去之前。
 * 是 false：不回退，人留在這個階段、回到選分支之前。
 * 副本自訂的 defeat_event 寫明不算失敗時，戰敗功能已經把它算進 fails_commission 裡，這裡照它的結果走。
 */
export function onDefeatAccepted(k: Kernel, state: GameState, origin: Origin, result: Record<string, unknown>): ActivityEndReturn | undefined {
  const run = readRun(state)
  if (!run || run.step !== 'play' || !mineOf(run, origin)) return undefined
  const located = result.located === true
  if (result.fails_commission === true) return failReturn(k, run, isRecord(result) ? clone(result) : {}, located)
  // 被贖回的摘要自己寫了「這一趟的委託還在」，這裡只補治傷那一句
  const healed = result.option === RANSOM_OPTION ? ransomHeal(k, state) : null
  return { changes: [...continueChanges(k, state, run, located), ...(healed?.changes ?? [])], lines: healed ? healed.lines : ['這一趟沒有失敗：你回到這個階段選分支之前，委託還在。'] }
}

/** 戰敗多出來的選項「被贖回」的 id（掛點 defeat.options，能力那邊登記的；這裡只認字串） */
const RANSOM_OPTION = 'ransom'

/** 付錢被贖回、委託還在（使用者 2026-12-25）：主角與召集來的夥伴，生命不到上限一半的補到一半（進位）；到一半的不動。沒有 max_hp 這個數值的世界不補。 */
function ransomHeal(k: Kernel, state: GameState): { changes: Change[]; lines: string[] } {
  if (!k.stats.hasStat('max_hp')) return { changes: [], lines: [] }
  const names: string[] = []
  const changes: Change[] = []
  for (const id of new Set([...(state.pc ? [state.pc] : []), ...state.party])) {
    const a = state.actors[id]
    if (!a) continue
    const half = Math.ceil(k.stats.stat(state, id, 'max_hp') / 2)
    if (a.hp >= half) continue
    changes.push({ op: 'actor.track', id, track: 'hp', delta: half - a.hp })
    names.push(a.name)
  }
  return { changes, lines: names.length > 0 ? [`贖回來的人替你們處理過傷口：${names.join('、')}的生命補到一半。`] : [] }
}

/**
 * 委託失敗：留下失敗的記號、回傳 rewind（entry），其餘交給核心回到進去之前。戰敗被接受（fails_commission）與內海被定位（N15）共用。
 * 被定位的（located）多記一份目標勢力的敵對值（規則表 net_located_hostility），回去之後那一份 commission.failed 才加。
 */
export function failReturn(k: Pick<Kernel, 'content'>, run: Run, defeat: Record<string, unknown>, located: boolean, foe: { faction: string; amount: number } | null = null): ActivityEndReturn {
  const name = run.def.name ?? run.def.id
  const rules = netRules(k)
  const faction = hostileTarget(run)
  const hostile = located && faction !== null && rules.net_located_hostility > 0 ? { faction, amount: rules.net_located_hostility } : null
  const mark: FailedMark = {
    commission: run.def.id, name, origin: clone(run.origin), pending: true,
    // 失敗：評價最低，不給歷練點（CORE_RULES 7.1 節「戰敗後回退的不算」）；路線的後果跟著回去，不留（被定位的那一份例外，見 FailedMark.located）
    result: resultOf(run, { rating: 'C' satisfies Rating, xp: 0, defeat, ...(hostile ? { hostility: { faction: hostile.faction, delta: hostile.amount, reality: 0, assault: 0, located: true } } : {}) }),
    ...(hostile ? { located: hostile } : {}), ...(foe ? { foe } : {}),
  }
  return {
    changes: [failedChange(mark)],
    lines: [`「${name}」失敗了。`],
    rewind: { kind: 'entry', summary: `「${name}」失敗了，所有進度回到進去之前；剛才那段經歷只留下紀錄。`, fresh: true, reason: 'fail' },
  }
}

/**
 * 不算失敗的戰敗之後：留在這個階段，回到選分支之前。這一段的地圖關掉（遭遇下次選分支時重新放）、
 * 警戒收回來（這張地圖上漲的留著；連動「警戒不漲」的回到這一段開始的樣子）、拿到的連動留著、這一段選過的路線記錄拿掉（它要重選）。
 */
function continueChanges(k: Kernel, state: GameState, run: Run, located = false): Change[] {
  const changes: Change[] = []
  let alert = run.alert
  if (run.face === 'meat' && run.map) {
    alert = clamp(run.frozen ? (run.start_alert ?? run.alert) : meterOf(k, state, 'alert', run.map), 0, 100)
    if (state.maps.at?.map === run.map) changes.push({ op: 'map.at', to: null })
    if (state.maps.instances[run.map]) changes.push({ op: 'map.close', id: run.map })
  }
  // 內海的階段：netrun 已經自己收掉了；Run.trace 維持這一段開始前的值（這一段的追蹤度不收）。被定位的記下來，做完時敵對值另外加
  const next: Run = { ...run, step: 'branch', alert, peak: Math.max(run.peak, alert), route: run.route.filter((r) => r.stage !== run.stage), ...(located && run.face === 'net' ? { net_located: true as const } : {}) }
  for (const key of ['branch', 'map', 'start_alert', 'frozen', 'won', 'checked', 'scene', 'done', 'pressured', 'no_gives', 'pick', 'alert_pre'] as const) delete next[key]
  changes.push(runChange(next))
  return changes
}

// ---- 回到入口之後 ----

/** 掛點 rewind.keep：回去之前（current）有還沒發的失敗記號，就放到回去之後的狀態（restored）裡。 */
export function keepFailed(current: GameState): Change[] | undefined {
  const mark = failedOf(current)
  return mark && mark.pending ? [failedChange(mark)] : undefined
}

/** 回去之後的那一份報告（action rewind）套用之後：有還沒發的失敗記號，接著提交 commission.failed，在那一份裡發 activity.end（outcome failed）。 */
export function failedDraft(k: Kernel, state: GameState): ReportDraft | undefined {
  const mark = failedOf(state)
  if (!mark || !mark.pending) return undefined
  // 被定位（目標勢力）與輸掉的最後一場輿論戰（對手勢力）：敵對值另外加（回去之後的狀態上結算；沒有人註冊敵對值就只留在結果裡）。任務點的失敗結果寫了同一個勢力時只算一份、取大的
  const hostile = new Map<string, number>()
  for (const h of [mark.located, mark.foe]) if (h) hostile.set(h.faction, Math.max(hostile.get(h.faction) ?? 0, h.amount))
  const end = endActivity(k, { state, kind: ACTIVITY, id: mark.commission, origin: mark.origin, outcome: 'failed', result: { ...mark.result, ...givenOf(k, state, hostile) } })
  const added = applyHostility(k, state, hostile, end.changes)
  // 這一份已經是回去之後的：不會再開新的活動、也不會再回退（處理函式要的 launch 與 rewind 丟掉）
  const lines = [`「${mark.name}」失敗了。`, ...end.lines, ...added.lines]
  return {
    kind: 'gig', action: 'commission.failed', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [],
    changes: [failedChange({ ...mark, pending: false }), ...added.changes, ...end.changes],
    outcome: { result: 'failed', summary: `「${mark.name}」失敗了。` },
    narration: { results: lines },
  }
}
