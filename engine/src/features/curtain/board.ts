// L6 功能 curtain 的檔期榜與月榜（CYBERSPACE 8.8 節「檔期榜」；dev/work/M5-curtain-board.md；V60 暫定；M4 對帳留下的 P57）。
//
// 每週一 06:00：剛結束的那一週，有會員證（沒停權）、`week.index` 對得上、`week.runs` 不是空的，才結。
//   什麼時候結（M5 收尾修正批）：time.passed 的處理函式看到的是帳單結算之前的狀態，會費沒付成而停權（bill.settled 才寫 suspended）的那個週一會看不到。
//   所以「這個週一會費沒付成就會停權」（會費逾期週數到了 fee_grace_weeks）的那一週，報告只帶文字、不帶變更，並在 report.before（帳單那一份已經提交之後的狀態）重算：
//   還是會員、沒停權就把變更接上去（boardBefore）；停權了就不上榜、沒有獎金，報告補一句。其餘的週不受影響。同一週不會結兩次（board.weeks 已經有這一週就略過）。
// 一次跨好幾個週一各算一次；但自己的紀錄（week）只有一週，所以只有對得上的那一週會出報告，其餘因為沒上場不出。
//
// 別隊沒有任何內容：只有代號與一個數字。狀態 state.ext.curtain.board 只由這裡經 curtain.patch 寫（會員的席次也是 curtain.patch 的 promote）。

import type { Change, GameState, GameTime, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { Rng, clone, formatAmount, hash32, toMinutes, weeklyCrossings, weeklyRule } from '../../core'
import { tipsRatio } from './heat'
import { feeLine } from './member'
import type { BoardMonth, BoardState, BoardWeek, CurtainRules, TierId } from './model'
import { TIER_IDS, curtainRules, nowOf, readCurtain, tierIndex, tierOf, weekIndexOf } from './model'
import { patch } from './patch'

export const BOARD_ACTION = 'curtain.board'

const money = (n: number): string => `C$${formatAmount(n)}`

const STEMS = '甲乙丙丁戊己庚辛壬癸'

/** 別隊的代號：規則表的 names，沒寫的照天干（甲隊、乙隊……）、再多就用序號。 */
export const teamName = (rules: Pick<CurtainRules, 'board'>, i: number): string => rules.board.names[i] ?? `${STEMS[i] ?? String(i + 1)}隊`

/** 這一週、這一席的每一隊：照規則表的順序，名字與打賞（固定亂數，不碰存檔的游標）。 */
export function rivalsOf(state: Pick<GameState, 'rng'>, rules: CurtainRules, week: number, tier: TierId): Array<{ name: string; tips: number }> {
  const prize = tierOf(rules, tier)?.prize ?? 0
  const b = rules.board
  const out: Array<{ name: string; tips: number }> = []
  for (let i = 0; i < b.teams; i++) {
    const rng = new Rng(hash32(state.rng.seed, 'curtain.board', week, i))
    const runs = rng.int(b.runs[0], b.runs[1])
    let tips = 0
    for (let r = 0; r < runs; r++) tips += Math.round(prize * tipsRatio(rules, rng.int(b.heat[0], b.heat[1])))
    out.push({ name: teamName(rules, i), tips })
  }
  return out
}

export interface BoardRow {
  name: string
  tips: number
  mine: boolean
  /** 從 1 起算 */
  rank: number
}

/** 自己和別隊排在一起：由高到低，同分自己排前面（別隊同分照規則表的順序）。 */
export function rankRows(mine: number, others: ReadonlyArray<{ name: string; tips: number }>, me = '你'): BoardRow[] {
  const rows = [{ name: me, tips: mine, mine: true, order: -1 }, ...others.map((o, i) => ({ name: o.name, tips: o.tips, mine: false, order: i }))]
  rows.sort((a, b) => b.tips - a.tips || a.order - b.order)
  return rows.map((r, i) => ({ name: r.name, tips: r.tips, mine: r.mine, rank: i + 1 }))
}

const rankOf = (rows: readonly BoardRow[]): number => rows.find((r) => r.mine)!.rank

// ---- 結算 ----

interface Closing {
  from: number
  mine: number
  rank: number
  rows: BoardRow[]
  /** 升到哪一席（沒有升是 undefined） */
  promoted?: TierId
  /** 已經是最高席次的獎金，或沒有前三名的 0 */
  prize: number
}

/** 月榜結束：名次在前 top 名就升一席；已經在最高席次改給一份獎金。tier 是結算那一刻的席次。 */
function closeMonth(rules: CurtainRules, month: BoardMonth, tier: TierId): { closing: Closing; tier: TierId } {
  const others = month.others.slice(0, rules.board.teams).map((tips, i) => ({ name: teamName(rules, i), tips }))
  while (others.length < rules.board.teams) others.push({ name: teamName(rules, others.length), tips: 0 })
  const rows = rankRows(month.mine, others)
  const rank = rankOf(rows)
  const closing: Closing = { from: month.from, mine: month.mine, rank, rows, prize: 0 }
  if (rank > rules.board.top) return { closing, tier }
  const i = tierIndex(tier)
  if (i >= 0 && i < TIER_IDS.length - 1) {
    closing.promoted = TIER_IDS[i + 1]!
    return { closing, tier: closing.promoted }
  }
  closing.prize = tierOf(rules, tier)?.prize ?? 0
  return { closing, tier }
}

/**
 * 結剛結束的那一週（endedWeek 是週數）。不上榜（沒有會員證、停權、那一週沒上場、`week.index` 對不上）回 null。
 * 回傳的報告帶：這一週的榜與獎金、月榜的累計、（一段結束時）升席或獎金。
 */
export function settleWeek(k: Kernel, state: GameState, endedWeek: number): ReportDraft | null {
  const cur = readCurtain(state)
  const m = cur.member
  const week = cur.week
  if (!m || m.suspended || !week || week.index !== endedWeek || Object.keys(week.runs).length === 0) return null
  const rules = curtainRules(k)
  const tierDef = tierOf(rules, m.tier)
  if (!tierDef) return null
  const mw = rules.board.month_weeks
  const board: BoardState = cur.board ?? { weeks: [] }
  // 同一週不結兩次（榜在帳單之後結，兩條路都可能碰到同一週）
  if (board.weeks.some((x) => x.index === endedWeek)) return null

  const rivals = rivalsOf(state, rules, endedWeek, m.tier)
  const rows = rankRows(week.tips, rivals)
  const rank = rankOf(rows)
  const prize = rank <= rules.board.top ? tierDef.prize : 0
  const others = rows.filter((r) => !r.mine)

  // 月榜：上一段已經過了（沒在它的最後一週結到）先補結；再把這一週加進去；加完剛好是這一段的最後一週就結
  const closings: Closing[] = []
  let tier: TierId = m.tier
  let month: BoardMonth | undefined = board.month ? clone(board.month) : undefined
  if (month && endedWeek >= month.from + mw) {
    const r = closeMonth(rules, month, tier)
    closings.push(r.closing)
    tier = r.tier
    month = undefined
  }
  if (!month) month = { from: endedWeek, mine: 0, others: rivals.map(() => 0) }
  month.mine += week.tips
  month.others = rivals.map((r, i) => (month!.others[i] ?? 0) + r.tips)
  if (endedWeek >= month.from + mw - 1) {
    const r = closeMonth(rules, month, tier)
    closings.push(r.closing)
    tier = r.tier
    month = undefined
  }

  const entry: BoardWeek = { index: endedWeek, tier: m.tier, mine: week.tips, rank, others: others.map((r) => r.tips), names: others.map((r) => r.name), prize }
  const changes: Change[] = []
  const lines: string[] = []
  const beats: TimelineBeat[] = []
  const actor = state.pc

  const top3 = rows.slice(0, rules.board.top).map((r) => ({ name: r.name, tips: r.tips, mine: r.mine }))
  const topText = top3.map((r) => `${r.name} ${money(r.tips)}`).join('、')
  const weekLine = rank <= rules.board.top
    ? `簾後館檔期榜（第 ${endedWeek} 週）：你這一週的打賞 ${money(week.tips)}，排第 ${rank} 名，拿到一份獎金 ${money(prize)}。前 ${top3.length} 名：${topText}。`
    : `簾後館檔期榜（第 ${endedWeek} 週）：你這一週的打賞 ${money(week.tips)}，排第 ${rank} 名，沒進前 ${rules.board.top} 名，沒有獎金。前 ${top3.length} 名：${topText}。`
  lines.push(weekLine)
  beats.push({ layer: 'meat', ...(actor ? { actor } : {}), text: weekLine, tag: BOARD_ACTION, data: { week: endedWeek, tier: m.tier, mine: week.tips, rank, prize, top: top3, rows: rows.map((r) => ({ name: r.name, tips: r.tips, mine: r.mine })) } })
  if (prize > 0) changes.push({ op: 'cash', delta: prize })

  let monthCash = 0
  for (const c of closings) {
    const text = c.promoted
      ? `月榜（第 ${c.from} 週起 ${mw} 週）：你累計 ${money(c.mine)}，排第 ${c.rank} 名。館方把你請到了${tierOf(rules, c.promoted)?.name ?? c.promoted}。`
      : c.prize > 0
        ? `月榜（第 ${c.from} 週起 ${mw} 週）：你累計 ${money(c.mine)}，排第 ${c.rank} 名。已經是最高的席次，館方改給一份獎金 ${money(c.prize)}。`
        : `月榜（第 ${c.from} 週起 ${mw} 週）：你累計 ${money(c.mine)}，排第 ${c.rank} 名，沒進前 ${rules.board.top} 名，席次不變。`
    lines.push(text)
    beats.push({
      layer: 'meat', ...(actor ? { actor } : {}), text, tag: `${BOARD_ACTION}.month`,
      data: { from: c.from, mine: c.mine, rank: c.rank, ...(c.promoted ? { promoted: c.promoted } : {}), prize: c.prize, rows: c.rows.map((r) => ({ name: r.name, tips: r.tips, mine: r.mine })) },
    })
    if (c.promoted) changes.push(patch({ promote: c.promoted }))
    monthCash += c.prize
  }
  if (monthCash > 0) changes.push({ op: 'cash', delta: monthCash })
  changes.push(patch({ board: { week: entry, month: month ?? null } }))

  const result = rank <= rules.board.top ? 'top' : 'out'
  const summary = `簾後館檔期榜：第 ${endedWeek} 週你排第 ${rank} 名${prize > 0 ? `，獎金 ${money(prize)}` : ''}${closings.some((c) => c.promoted) ? `；月榜升到${tierOf(rules, tier)?.name ?? tier}` : ''}。`
  return {
    kind: 'downtime', action: BOARD_ACTION, location: clone(state.location), ...(actor ? { actor } : {}), party: [], timeline: beats, changes,
    outcome: { result, summary }, narration: { results: lines },
  }
}

/** 草稿的第一拍帶的記號：這份報告的變更要在 report.before 用帳單結完之後的狀態重算。 */
const MARK = 'curtain.board'

/**
 * 這個週一會費沒付成就會停權嗎（帳單功能在、現在有會費這一項、人不在副本裡〔帳單先記著、不結〕，而且逾期週數到了 fee_grace_weeks）：
 * 是的話榜要看帳單結完的樣子（停權的人不上榜）。
 */
function suspendRisk(k: Kernel, state: GameState, mark: number): boolean {
  const m = readCurtain(state).member
  if (!m || m.suspended || !k.content.hasKind('bill_rule') || feeLine(k, state) === null) return false
  if (k.activity.active(state).some((a) => a.kind === 'commission')) return false
  const every = weeklyRule(k.timeRules).every
  return Math.floor((mark + every - m.paid_until) / every) >= curtainRules(k).fee_grace_weeks
}

/** time.passed：from 到 to 跨過的每一個週一各算一次（一週一份報告；沒上榜的週不出）。 */
export function boardDrafts(k: Kernel, state: GameState, from: GameTime, to: GameTime): ReportDraft[] {
  const marks = weeklyCrossings(from, to, k.timeRules).map(toMinutes)
  if (marks.length === 0) return []
  const out: ReportDraft[] = []
  let sim = state
  marks.forEach((mark, i) => {
    const ended = weekIndexOf(k, mark) - 1
    const draft = settleWeek(k, sim, ended)
    if (!draft) return
    // 變更要留給模擬的下一週用，報告本身在「會費沒付成就停權」的那一週先不帶變更（等帳單結完再接，boardBefore）
    const applied = draft.changes
    if (suspendRisk(k, sim, mark)) out.push({ ...draft, changes: [], timeline: draft.timeline.map((b, j) => (j === 0 ? { ...b, data: { ...(b.data ?? {}), [MARK]: { ended } } } : b)) })
    else out.push(draft)
    if (i < marks.length - 1) {
      sim = clone(sim)
      k.changes.applyAll(sim, applied)
    }
  })
  return out
}

/**
 * report.before：帶記號的檔期榜報告，用帳單結完之後的狀態重算變更。還是會員（沒停權）才接上變更；停權了不上榜、沒有獎金，補一句。
 * 和草稿的文字是同一批事（別隊的打賞用固定亂數、這一週的打賞在自己的紀錄裡），只是不讀舊的狀態。
 */
export function boardBefore(k: Kernel, state: GameState, draft: ReportDraft): { changes: Change[]; lines?: string[] } | undefined {
  const mark = draft.timeline[0]?.data?.[MARK] as { ended?: number } | undefined
  if (!mark || typeof mark.ended !== 'number') return undefined
  const m = readCurtain(state).member
  if (!m || m.suspended) return { changes: [], lines: ['可是會費這一週沒付成，已經逾期停權：這一週不算上榜，上面的名次與獎金都不算。'] }
  const d = settleWeek(k, state, mark.ended)
  return d ? { changes: d.changes } : undefined
}

// ---- 給畫面的 ----

export interface BoardRowView {
  name: string
  tips: number
  mine: boolean
  rank: number
  /** 在前 top 名 */
  top: boolean
}

export interface BoardView {
  /** 有會員證而且沒停權：畫面這時才顯示檔期榜 */
  active: boolean
  /** 前幾名拿獎金／升席 */
  top: number
  /** 這個席次的一份獎金 */
  prize: number
  tier: TierId | null
  /** 這一週到現在的打賞（這一週還沒有紀錄是 0） */
  thisWeek: { index: number; tips: number; runs: number }
  /** 上一次結的那一週的榜（還沒結過是 null）：自己與每一隊由高到低 */
  last: { index: number; tier: TierId; mine: number; rank: number; prize: number; rows: BoardRowView[] } | null
  /** 月榜：累計（還沒開始是 0）、這一段從哪一週起、還剩幾週（算到這一週）、現在的排序 */
  month: { from: number | null; weeks: number; left: number; mine: number; rank: number | null; rows: BoardRowView[]; reward: 'promote' | 'prize' }
  /** 最近八週的名次與獎金（由舊到新） */
  history: Array<{ index: number; rank: number; mine: number; prize: number }>
}

const withTop = (rows: readonly BoardRow[], top: number): BoardRowView[] => rows.map((r) => ({ ...r, top: r.rank <= top }))

/** 讀狀態裡的榜（純函式；沒有是空的）。 */
export const boardOf = (state: Pick<GameState, 'ext'>): BoardState => clone(readCurtain(state).board ?? { weeks: [] })

/** 給畫面的榜：這一週到現在的打賞、上一週的榜、月榜的累計與還剩幾週。別隊只給代號與數字。純函式，不改狀態。 */
export function boardView(k: Kernel, state: GameState): BoardView {
  const rules = curtainRules(k)
  const cur = readCurtain(state)
  const m = cur.member
  const board = cur.board ?? { weeks: [] }
  const now = weekIndexOf(k, nowOf(state))
  const week = cur.week && cur.week.index === now ? cur.week : undefined
  const top = rules.board.top
  const mw = rules.board.month_weeks
  const tier = m?.tier ?? null
  const lastRec = board.weeks[board.weeks.length - 1]
  const last: BoardView['last'] = lastRec
    ? {
      index: lastRec.index, tier: lastRec.tier, mine: lastRec.mine, rank: lastRec.rank, prize: lastRec.prize,
      rows: withTop(rankRows(lastRec.mine, lastRec.others.map((tips, i) => ({ name: lastRec.names?.[i] ?? teamName(rules, i), tips }))), top),
    }
    : null
  const mo = board.month
  const moRows = mo ? rankRows(mo.mine, mo.others.map((tips, i) => ({ name: teamName(rules, i), tips }))) : []
  return {
    active: !!m && !m.suspended,
    top, prize: tier ? (tierOf(rules, tier)?.prize ?? 0) : 0, tier,
    thisWeek: { index: now, tips: week?.tips ?? 0, runs: week ? Object.values(week.runs).reduce((a, b) => a + b, 0) : 0 },
    last,
    month: {
      from: mo ? mo.from : null, weeks: mw, left: mo ? Math.max(0, mo.from + mw - now) : mw, mine: mo?.mine ?? 0,
      rank: mo ? rankOf(moRows) : null, rows: withTop(moRows, top), reward: tier === 'vip' ? 'prize' : 'promote',
    },
    history: board.weeks.map((w) => ({ index: w.index, rank: w.rank, mine: w.mine, prize: w.prize })),
  }
}
