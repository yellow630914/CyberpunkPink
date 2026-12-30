// L6 功能：系列（series；SERIES、DATA 第 20 節；dev/work/0cs-3-series.md 3A）。
// 系列只是分組，不是邏輯（SERIES 第 1 節）：不讓內容出現或消失，管分組、展示順序與分段、旗標命名空間、備忘錄那一頁、編輯器資料夾、整組停用與匯出。
// 成員是任務線、委託、事件、線索，串連靠成員自己的旗標與條件；委託成員由指定的中間人或 NPC 發出；生活系列的事件綁到建角時那一位。
//
// 接上核心的地方：
//   內容  series（owner series，不可蓋；model.ts 的 seriesProblems；成員、發出人在載入時查，效果與條件在 ready 查）
//   故事系列由任務線推出來（seriesDefs）：每條 quest 自動是一個 story（line 是 legend 的是 legend），資料寫了同 id 的系列以資料為準
//   狀態  state.ext.series：{ bound, done, seen }，只經由 series.bind、series.done、series.seen 三種變更寫（state.ts）
//   效果  series_start { series, who }（內建專用）、條件 series { id, status?, bound? }（effects.ts）
//   發出  fixer.offers（issuer.fixer；Offer.id 是 series:<系列>:<成員>）、npcs.topics（issuer.npc；takeSeriesDraft）（issue.ts）
//   結束  activity.end（kind commission，做完或失敗）：套成員的 on_done／on_fail，記 done；撤退不算結束。kind event 收尾與 report.before 的 event.notice：記 seen
//   線索  leads.follow：成員線索指的委託接下了（active）、做完或系列收掉了（done），線索不算過期
//   綁人  director.bind：成員事件、系列有 bind、已經綁了人 → 回 { [role]: who }；沒綁的不答（事件的 requires 寫 series { id, bound: true }）
// 對外：seriesDefs、seriesLog、takeSeriesDraft、readSeries。
// 不碰別的功能：fixer.offers、npcs.topics、director.bind 是別的功能宣告的掛點，只認名字與格式；任務線、線索只經登錄表的條件；
// 中間人手上的委託只讀 state.ext.fixer.jobs 的 id 與 status。

import type { Change, ContentEntry, Feature, GameState, Kernel } from '../../core'
import { ContentError, effectCtx, formatCtx, isRecord } from '../../core'
import { registerCondition, registerEffect } from './effects'
import { offersOf, topicsFor } from './issue'
import type { Member, SeriesEntry } from './model'
import { KIND, OWNER, dataSeries, isText, parseOfferId, readSeries, seriesDefs, seriesProblems } from './model'
import { DONE_OP, SEEN_OP, registerOps } from './state'
import { followOfLead } from './status'

export { rewardOf, takeSeriesDraft } from './issue'
export { BIND_OP, DONE_OP, SEEN_OP } from './state'
export { START as SERIES_START } from './effects'
export { EXT as SERIES_EXT, KIND as SERIES_KIND, KINDS as SERIES_KINDS, MEMBER_STATUSES, MEMBER_TYPES, OWNER as SERIES_OWNER, blankSeries, readSeries, seriesDefs, seriesOf } from './model'
export type { Issuer, Member, MemberStatus, MemberType, SeriesEntry, SeriesKind, SeriesState } from './model'
export { memberStatus, seriesDone, seriesVisible } from './status'
export { seriesLog } from './views'
export type { SeriesMemberRow, SeriesRow, SeriesSectionRow } from './views'

type OnHook = (name: string, owner: string, fn: (payload: never) => unknown) => void

/** 系列成員的內容種類 */
const MEMBER_KIND: Record<Member['type'], string> = { quest: 'quest', commission: 'commission', event: 'event', lead: 'lead' }

/** 一堆資料裡寫到的 s:<系列>: 旗標（物件的 key、flag 欄，值是字串）。 */
function nsFlags(v: unknown, out: Set<string> = new Set(), depth = 0): Set<string> {
  if (depth > 12) return out
  if (Array.isArray(v)) for (const x of v) nsFlags(x, out, depth + 1)
  else if (isRecord(v)) {
    for (const [key, x] of Object.entries(v)) {
      if ((key === 'key' || key === 'flag') && typeof x === 'string' && /^s:[^:]+:/.test(x)) out.add(x)
      else nsFlags(x, out, depth + 1)
    }
  }
  return out
}

const nsOf = (flag: string): string => flag.split(':')[1]!

/** 成員這一筆自己寫的旗標，加上成員內容（委託、事件、線索）裡寫的。 */
function memberFlags(k: Kernel, m: Member): Set<string> {
  const out = nsFlags(m)
  const kind = MEMBER_KIND[m.type]
  if (m.type !== 'quest' && k.content.hasKind(kind)) {
    const e = k.content.get<ContentEntry>(kind, m.id)
    if (e) nsFlags(e, out)
  }
  return out
}

/** 這一組成員用到的旗標：寫了 s: 開頭但不是自己系列的（含讀）。 */
export function foreignFlags(k: Kernel, def: SeriesEntry): Array<{ member: string; flag: string }> {
  const out: Array<{ member: string; flag: string }> = []
  for (const m of def.members) for (const flag of memberFlags(k, m)) if (nsOf(flag) !== def.id) out.push({ member: m.id, flag })
  const rest = new Set<string>()
  nsFlags(def.visible_when, rest)
  nsFlags(def.done_when, rest)
  for (const flag of rest) if (nsOf(flag) !== def.id) out.push({ member: '（系列的條件）', flag })
  return out
}

/** 活動 commission 結束時，這一件是哪個系列的哪個成員（系列自己發的、中間人板子上接的、或任務線的）。 */
function membersOfEnd(k: Kernel, origin: { by: string; ref?: string; ext?: Record<string, unknown> }, id: string): Array<{ def: SeriesEntry; m: Member }> {
  const defs = dataSeries(k)
  const find = (series: string, member: string) => {
    const def = defs.find((s) => s.id === series)
    const m = def?.members.find((x) => x.type === 'commission' && x.id === member)
    return def && m ? [{ def, m }] : []
  }
  if (origin.by === OWNER && isRecord(origin.ext) && isText(origin.ext.series) && isText(origin.ext.member)) return find(origin.ext.series, origin.ext.member)
  if (origin.by === 'fixer') {
    const at = parseOfferId(origin.ref)
    return at ? find(at.series, at.member) : []
  }
  // 任務線開的：資料寫的系列，加上任務線推出來的故事系列（B122；推出來的成員沒有 on_done／on_fail，只記 done）
  if (origin.by === 'quest') return seriesDefs(k).flatMap((def) => def.members.filter((m) => m.type === 'commission' && m.id === id).map((m) => ({ def, m })))
  return []
}

export const seriesFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    const onHook = k.hooks.on.bind(k.hooks) as unknown as OnHook

    k.content.defineKind<SeriesEntry>({
      kind: KIND, owner: OWNER, validate: seriesProblems,
      refs(e) {
        const out: Array<[string, string]> = []
        for (const m of e.members ?? []) {
          if (!isRecord(m) || !isText(m.id)) continue
          const kind = MEMBER_KIND[m.type]
          if (kind && k.content.hasKind(kind)) out.push([kind, m.id])
          if (isRecord(m.issuer)) {
            if (isText(m.issuer.fixer) && k.content.hasKind('fixer')) out.push(['fixer', m.issuer.fixer])
            if (isText(m.issuer.npc) && k.content.hasKind('npc')) out.push(['npc', m.issuer.npc])
          }
        }
        return out
      },
    })

    registerOps(k)
    registerEffect(k)
    registerCondition(k)

    // 中間人的板子（fixer 宣告）：issuer.fixer 的委託成員
    onHook('fixer.offers', OWNER, (({ state, fixer }: { state: GameState; fixer: { id: string } }) => {
      const list = offersOf(k, state, fixer.id)
      return list.length > 0 ? list : undefined
    }) as never)

    // NPC 的互動選單（npcs 宣告）：issuer.npc 的委託成員，「接下：<委託名>」
    onHook('npcs.topics', OWNER, (({ state, npc }: { state: GameState; npc: string }) => {
      const list = topicsFor(k, state, npc)
      return list.length > 0 ? list : undefined
    }) as never)

    // 生活系列：成員事件的 $<role> 綁到建角時那一位（導演宣告的 director.bind；沒綁的不答）
    onHook('director.bind', OWNER, (({ state, event }: { state: GameState; event: { id: string } }) => {
      const bound = readSeries(state).bound
      for (const def of dataSeries(k)) {
        const who = bound[def.id]
        if (def.bind && who !== undefined && def.members.some((m) => m.type === 'event' && m.id === event.id)) return { [def.bind.role]: who }
      }
      return undefined
    }) as never)

    // 線索指的事辦得怎樣了（leads 宣告的 leads.follow）：系列收掉了、指的委託接下了或做完了，線索就不算過期
    onHook('leads.follow', OWNER, (({ state, lead }: { state: GameState; lead: string }) => followOfLead(k, state, lead)) as never)

    // 委託做完或失敗：套成員的 on_done／on_fail、記 done（只記一次）；撤退不算結束（委託還在手上，或回到進去之前）。
    // 事件收尾：記 seen
    k.hooks.on('activity.end', OWNER, ({ state, kind, id, origin, outcome, result }) => {
      if (kind === 'event') {
        const ev = result.event
        return isText(ev) && dataSeries(k).some((s) => s.members.some((m) => m.type === 'event' && m.id === ev)) && !readSeries(state).seen.includes(ev)
          ? { changes: [{ op: SEEN_OP, event: ev } as Change] }
          : undefined
      }
      if (kind !== 'commission' || (outcome !== 'done' && outcome !== 'failed')) return
      const changes: Change[] = []
      const cur = readSeries(state)
      for (const { m } of membersOfEnd(k, origin, id)) {
        if (cur.done[m.id] !== undefined) continue
        changes.push({ op: DONE_OP, member: m.id, status: outcome })
        const list = outcome === 'done' ? m.on_done : m.on_fail
        if (list && list.length > 0) {
          const res = k.effects.resolve(structuredClone(list), effectCtx(k, state, { source: 'builtin' }))
          if (res.errors.length === 0) changes.push(...res.changes)
        }
      }
      return changes.length > 0 ? { changes } : undefined
    })

    // 不擋的事件（event.notice）：記 seen（變更接在那份報告上）
    k.hooks.on('report.before', OWNER, ({ state, draft }): Change[] | void => {
      if (draft.action !== 'event.notice') return
      const ev = draft.timeline.map((b) => (isRecord(b.data) ? b.data.event : undefined)).find(isText)
      if (!ev || readSeries(state).seen.includes(ev)) return
      return dataSeries(k).some((s) => s.members.some((m) => m.type === 'event' && m.id === ev)) ? [{ op: SEEN_OP, event: ev } as Change] : undefined
    })
  },

  ready(kernel) {
    const k = kernel as Kernel
    const problems: string[] = []
    const ctx = formatCtx(k)
    const cond = (c: unknown, at: string, label: string): void => {
      if (c !== undefined) problems.push(...k.conditions.validate(c, label).map((m) => `${at}：${m}`))
    }
    for (const e of dataSeries(k)) {
      const at = `${KIND}/${e.id}`
      cond(e.visible_when, at, 'visible_when')
      cond(e.done_when, at, 'done_when')
      e.members.forEach((m, i) => {
        cond(m.requires, at, `members[${i}].requires`)
        for (const key of ['on_done', 'on_fail'] as const) {
          const list = m[key]
          if (Array.isArray(list)) problems.push(...k.effects.validate(list, ctx, `members[${i}].${key}`).map((x) => `${at}：${x}`))
        }
      })
    }
    if (problems.length > 0) throw new ContentError(problems)
  },

  // 資料檢查的警告（不擋載入）：成員寫了別的系列的旗標（旗標的命名空間是 s:<系列>:；SERIES 4.1）
  warnings(kernel) {
    const k = kernel as Kernel
    const out: string[] = []
    for (const def of dataSeries(k)) {
      const seen = new Set<string>()
      for (const { member, flag } of foreignFlags(k, def)) {
        const key = `${member} ${flag}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push(`${KIND}/${def.id}：成員 ${member} 用到別的系列（${flag.split(':')[1]}）的旗標 ${flag}；旗標只在自己系列的命名空間 s:${def.id}: 裡寫與讀`)
      }
    }
    return out
  },
}
