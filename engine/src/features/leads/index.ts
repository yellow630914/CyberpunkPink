// L6 功能：線索、線索池與線索事件（SERIES 第 5 節；DATA 1.2.1；dev/work/0cs-2-leads.md）。
// 一條線索是「一句話的消息」，得知之後指到一件事件（event）、一處藏的東西（stash）、或只是知道（info）。
// 每一區有一個線索池（6 格、約三成空著、每週一換批）；池是純函式（poolOf：種子＋區＋週，不存檔）。
//
// 接上核心的地方：
//   內容  lead（owner leads，不可蓋；model.ts 的 leadProblems；引用的事件、區、街區在載入時查，效果、條件、事件的觸發點在 ready 查）、lead_rule（可蓋）
//   狀態  state.ext.leads：{ known, done, gone, asked?, again? }，只經由 lead.know、lead.done、lead.again、lead.gone、lead.ask 五種變更寫（know.ts）
//   效果  clue { from?, district?, lead? }（effects.ts）：事件結果、店面、外出、偶像、生命軌跡、打聽都用它
//   條件  lead { id, status }
//   得知  牆報（leadBoard、readLeadDraft）、中間人（k.grid.usesOf：設施種類 functions 有 info → lead.buy）、打聽（自由行動 rumor 成功 → clue from ask）、
//         線人（report.after 看 channel.weekly 裡 tag 是 channel.source 的那一拍）、讀橋（k.battle.onEnd：現實戰贏、對手有橋）、
//         director.rumor（rumor 沒寫 text 時先問，這裡回答）
//   走到  k.grid.onEnter：走到線索那一格（路過不算）：event 種類 event_seed 加觸發點 lead，stash 套效果，記 done；event 的 when、where、requires 現在不合就只回一句「這裡現在沒什麼動靜，換個時間再來。」（不記 done，線索留著）
//   還沒答過  activity.end（event）：導演說那件事件還沒答過（result.later）、又是照線索開的：拿掉 done、記 again，隔一天走到那一格再遇到（v0.1.9 H1）
//   過期  time.passed：隨機池的到下一個週一 06:00、寫了 expires 的照天數，已知而沒做的變 gone；系列的線索先問掛點 leads.follow（系列回答）：
//         指的委託在手上就先不過期，做完、失敗了或系列收掉了就記 done（report.before），不寫過期、不套 on_expire（v0.1.9 H8）
//   掛點  social.feed（回答：這一區公開的線索各一則城市傳聞，不算得知）；quest.board_more（回答：牆報上有這一區公開、還沒讀的線索貼文）
// 對外：poolOf、leadBoard、readLeadDraft、buyLeadDraft、leadLog、leadMarkers、readLeads。
// 不碰別的功能：事件只經登錄表的效果 event_seed 與觸發點；rumor 的退路只問登錄表；director.rumor 是 director 宣告的掛點。

import type { Change, Condition, ContentEntry, Feature, GameState, GridUse, Kernel, ReportDraft, ReportTrigger } from '../../core'
import { ContentError, addMinutes, districtMods, formatAmount, formatCtx, hash32, inFacilityRoom, isRecord, modeOf, segmentDayOf, toMinutes } from '../../core'
import { buyBlock, informantDraft, sellsInfo } from './drafts'
import { registerClue, registerCondition } from './effects'
import { AGAIN_OP, DONE_OP, expireDrafts, followChanges, knowPlan, pickUnknown, registerOps, runEffects } from './know'
import type { LeadEntry } from './model'
import { BUY_USE, KIND, OWNER, POINT, RULE_KIND, allLeads, isText, leadProblems, leadRules, readLeads, ruleProblems } from './model'
import { leadBoard, leadsOnBlock } from './views'
import { nowWeek, poolLeads, sourceOf } from './pool'

export { buyBlock, buyLeadDraft, readLeadDraft, sellsInfo } from './drafts'
export { poolLeads, poolOf, sourceOf } from './pool'
export type { PoolCell, PoolPlace } from './pool'
export { leadBoard, leadLog, leadMarkers } from './views'
export type { BoardRow, LeadLog, LeadMarker, LeadRow } from './views'
export { DEFAULT_LEAD_RULES, EXT as LEADS_EXT, KIND as LEAD_KIND, OWNER as LEADS_OWNER, RULE_KIND as LEAD_RULE_KIND, blankLeads, leadRules, readLeads } from './model'
export type { LeadEntry, LeadRules, LeadsState } from './model'

const plain = (text: string): string => (/[。！？]$/.test(text) ? text : `${text}。`)

/**
 * 線索指的事件現在開不開得起來（近似導演的篩選：where、when、requires；seeded 的放行本來就看這三樣）。
 * 開不起來的，走到那一格時不記 done（線索留著，條件對了再走過去才開）。requires 寫了代號（$）的不替導演判斷，當成開得起來。
 */
function eventOpens(k: Kernel, state: GameState, eventId: string, trigger: Record<string, string>): boolean {
  if (!k.content.hasKind('event')) return true
  const ev = k.content.get<ContentEntry & { where?: unknown; when?: unknown; requires?: unknown }>('event', eventId)
  if (!ev) return true
  const loc = state.location as unknown as Record<string, unknown>
  const key = (v: unknown): string | null => (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : null)
  if (isRecord(ev.where)) {
    for (const [name, want] of Object.entries(ev.where)) {
      const pick = (src: Record<string, unknown>): unknown => src[name] ?? (name.endsWith('s') ? src[name.slice(0, -1)] : undefined)
      const actual = pick(trigger) ?? pick(loc)
      if (actual === undefined || actual === null) return false
      const wants = (Array.isArray(want) ? want : [want]).map(key)
      if (!(Array.isArray(actual) ? actual : [actual]).map(key).some((a) => a !== null && wants.includes(a))) return false
    }
  }
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  if (isRecord(ev.when)) {
    const cond = { kind: 'time', ...(ev.when.time !== undefined ? { segment: ev.when.time } : {}), ...(ev.when.weekday !== undefined ? { weekday: ev.when.weekday } : {}) } as Condition
    if (!k.conditions.test(cond, ctx)) return false
  }
  if (ev.requires !== undefined && !JSON.stringify(ev.requires).includes('$')) {
    if (!(Array.isArray(ev.requires) ? ev.requires : [ev.requires]).every((c) => k.conditions.test(c as Condition, ctx))) return false
  }
  return true
}

/** 走到線索那一格、事件現在開不起來：只回這一句（不記 done，線索留著；0jr）。 */
const NOT_NOW = '這裡現在沒什麼動靜，換個時間再來。'

/**
 * 走到這一格的那一刻的狀態（只有時間往後推）：走一段路的變更最後才套，ctx.state 還是出發時的，導演放行事件時用的是到達後的時間。
 * 每格的分鐘數和 world 走格子的算法一樣（區的 step_minutes，沒寫 1；乘上區域狀態的 travel_mult、進位）。
 */
function arrived(k: Kernel, state: GameState, block: { id: string; district?: string }, step: number): GameState {
  if (step <= 0) return state
  const per = block.district && k.content.hasKind('district') ? k.content.get<ContentEntry & { step_minutes?: unknown }>('district', block.district)?.step_minutes : undefined
  const minutes = Math.ceil((typeof per === 'number' && per >= 1 ? per : 1) * districtMods(k, state, { ...(block.district ? { district: block.district } : {}), block: block.id }).travel_mult)
  return { ...state, time: addMinutes(state.time, minutes * step) }
}

/** 這一條今天走到過、那件事件還沒答過：今天不再開（日子照作息算，和導演的保底同一個算法）。 */
const restsToday = (k: Kernel, state: GameState, id: string): boolean => readLeads(state).again?.[id] === segmentDayOf(state.time, k.timeRules)

/** 走到線索那一格找到的：記 done、stash 套效果、event 讓那件事件長出來（event_seed）並帶觸發點 lead。 */
function found(k: Kernel, state: GameState, lead: LeadEntry, block: { id: string; district?: string }) {
  const trigger = { lead: lead.id, district: block.district ?? '', block: block.id }
  if (lead.kind === 'event' && (restsToday(k, state, lead.id) || !eventOpens(k, state, lead.event as string, trigger))) return { line: NOT_NOW }
  // 找到時的效果只給第一次
  const onFound = readLeads(state).again?.[lead.id] === undefined ? lead.on_found ?? [] : []
  const changes: Change[] = [{ op: DONE_OP, id: lead.id, at: toMinutes(state.time) }]
  const triggers: ReportTrigger[] = []
  const lines: string[] = []
  if (lead.kind === 'stash') {
    const fx = runEffects(k, state, [...(lead.effects ?? []), ...(lead.on_found ?? [])])
    changes.push(...fx.changes)
    lines.push(...fx.lines.map(plain))
  } else {
    const seed = runEffects(k, state, [{ kind: 'event_seed', id: lead.event }, ...onFound])
    changes.push(...seed.changes)
    lines.push(...seed.lines.map(plain))
    triggers.push({ point: POINT, where: trigger })
  }
  const head = lead.kind === 'stash' ? '你在這裡找到了東西。' : '你走到了線索指的地方。'
  return { changes, ...(triggers.length > 0 ? { triggers } : {}), stop: true, line: [head, ...lines].join('') }
}

export const leadsFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    k.content.defineKind<LeadEntry>({
      kind: KIND, owner: OWNER, validate: leadProblems,
      refs(e) {
        const out: Array<[string, string]> = []
        if (isText(e.event) && k.content.hasKind('event')) out.push(['event', e.event])
        if (isRecord(e.where)) {
          if (isText(e.where.district) && k.content.hasKind('district')) out.push(['district', e.where.district])
          if (isText(e.where.block) && k.content.hasKind('block')) out.push(['block', e.where.block])
        }
        return out
      },
    })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })

    registerOps(k)
    registerClue(k)
    registerCondition(k)

    // 中間人與酒吧：站在設施種類 functions 有 info 的設施上（街上那間的 F 標記，或人在店裡時站的任何標記，例如門口 E1），開 lead.buy（買一條這一區的線索）
    k.grid.usesOf(OWNER, (ctx, marker): GridUse[] => {
      if ((ctx.state.location.facility !== marker.id && !inFacilityRoom(k, ctx.state)) || !sellsInfo(k, ctx.state)) return []
      return [{ id: BUY_USE, name: `向人買一條消息（${formatAmount(leadRules(k).fixer_price)}）`, block: buyBlock(k, ctx.state) }]
    })

    // 走到線索那一格（路過的不算；得知與否都算）
    k.grid.onEnter(OWNER, (ctx) => {
      if (!ctx.last) return
      const inst = ctx.state.maps.instances[ctx.at.map]
      const blockId = isRecord(inst?.ext) ? inst.ext.block : undefined
      if (!isText(blockId) || !k.content.hasKind('block')) return
      const block = k.content.get<ContentEntry & { id: string; district?: string; map?: string }>('block', blockId)
      if (!block || block.map !== inst!.def) return
      // 沒得知的（池裡的）可能和已知的（地圖上有標記的）放在同一格：先開看得到的那一條，另一條留著，下次走到再開（v0.1.8 SD-9 重驗 D 組）
      const here = leadsOnBlock(k, ctx.state, blockId).filter((x) => x.cell[0] === ctx.at.x && x.cell[1] === ctx.at.y)
      const now = arrived(k, ctx.state, block, ctx.step)
      const ready = here.filter((x) => !restsToday(k, now, x.lead.id))
      const hit = ready.find((x) => x.known) ?? ready[0] ?? here[0]
      return hit ? found(k, now, hit.lead, block) : undefined
    })

    // 牆報板：這一區這一批有公開、還沒讀的線索貼文時，quest 的「看牆報」不灰掉（0jr）
    k.hooks.on('quest.board_more', OWNER, ({ state, place }) => (place.district && leadBoard(k, state, { district: place.district }).length > 0 ? true : undefined))

    // 照線索開的事件還沒答過就收掉（選了「先不要」「做別的」；導演的 result.later 帶著當初的觸發點）：線索不算做完
    k.hooks.on('activity.end', OWNER, ({ state, kind, result }) => {
      const id = kind === 'event' && isRecord(result.later) ? result.later.lead : undefined
      if (!isText(id) || readLeads(state).done[id] === undefined) return
      return { changes: [{ op: AGAIN_OP, id, day: segmentDayOf(state.time, k.timeRules) } as Change] }
    })

    // 過期：時間走過之後，已知而沒做的線索該過期的變 gone
    k.hooks.on('time.passed', OWNER, ({ state }) => {
      const drafts = expireDrafts(k, state)
      return drafts.length > 0 ? drafts : undefined
    }, 9)

    // 系列的線索：指的委託做完了、系列收掉了，就記做完（接在下一份報告上，不另外寫一句）
    k.hooks.on('report.before', OWNER, ({ state }) => {
      const changes = followChanges(k, state)
      return changes.length > 0 ? changes : undefined
    })

    // 線人：每週帶素材（channel.weekly 裡 tag 是 channel.source 的那一拍）時，照 informant_pct 順便給一條（不改 channel）
    k.hooks.on('report.after', OWNER, ({ state, report }): ReportDraft[] | void => {
      if (report.action !== 'channel.weekly' || !report.timeline.some((b) => b.tag === 'channel.source')) return
      const draft = informantDraft(k, state, report.id)
      return draft ? [draft] : undefined
    })

    // 讀橋：現實戰打贏、對手有橋（沒有 unbridged 標籤、感載上限大於 0）時，照 bridge_pct 得知一條。變更落在 battle.end 那一份報告上
    k.battle.onEnd(OWNER, ({ state, battle, outcome }) => {
      if (outcome !== 'win' || modeOf(k.content, battle.mode)?.layer !== 'meat') return
      const bridged = Object.values(battle.units).some((u) => u.side === 'foe' && !u.tags.includes('unbridged') && (u.load?.max ?? 0) > 0)
      if (!bridged) return
      const pct = leadRules(k).bridge_pct
      if (pct <= 0 || (hash32(state.rng.seed, 'lead_bridge', state.seq.report) >>> 0) % 100 >= pct) return
      const lead = pickUnknown(k, state, state.location.district, 'bridge')
      const plan = lead ? knowPlan(k, state, lead.id, 'bridge') : null
      return plan ? { changes: plan.changes, lines: [`讀橋讀到一條消息：${plan.lead.hint}`] } : undefined
    })

    // rumor 沒寫 text 時先問（director 宣告）：有可揭的線索就揭一條，傳聞的字是那一句 hint
    k.hooks.on('director.rumor', OWNER, ({ state, district }) => {
      const lead = pickUnknown(k, state, district ?? state.location.district)
      const plan = lead ? knowPlan(k, state, lead.id, 'rumor') : null
      return plan ? { changes: plan.changes, text: plan.lead.hint } : undefined
    })

    // 動態牆：這一區這一批公開（牆報）的線索各一則城市傳聞（不算得知）
    k.hooks.on('social.feed', OWNER, ({ state, since }) => {
      const district = state.location.district
      if (!district) return
      const week = nowWeek(k, state)
      const at = toMinutes(state.time)
      if (at < since) return
      const posts = poolLeads(k, state, district, week)
        .filter(({ lead }) => sourceOf(k, state.rng.seed, lead, week) === 'board')
        .map(({ lead }) => ({ id: `${lead.id}:${week}`, at, source: 'rumor' as const, text: lead.hint }))
      return posts.length > 0 ? posts : undefined
    })
  },

  ready(kernel) {
    const k = kernel as Kernel
    const problems: string[] = []
    const ctx = formatCtx(k)
    for (const e of allLeads(k)) {
      const at = `${KIND}/${e.id}`
      for (const key of ['effects', 'on_known', 'on_found', 'on_expire'] as const) {
        const list = e[key]
        if (Array.isArray(list)) problems.push(...k.effects.validate(list, ctx, key).map((m) => `${at}：${m}`))
      }
      if (e.requires !== undefined) problems.push(...k.conditions.validate(e.requires, 'requires').map((m) => `${at}：${m}`))
      if (e.kind === 'event' && isText(e.event) && k.content.hasKind('event')) {
        const ev = k.content.get<ContentEntry & { triggers?: unknown }>('event', e.event)
        if (ev && !(Array.isArray(ev.triggers) && ev.triggers.includes(POINT))) problems.push(`${at}：事件 ${e.event} 的 triggers 要有 ${POINT}（走到那一格才開得起來）`)
      }
    }
    if (problems.length > 0) throw new ContentError(problems)
  },

  // 資料檢查的警告（不擋載入）：線索事件的範圍沒有 lead 這個觸發點；生命軌跡寫的線索查不到
  warnings(kernel) {
    const k = kernel as Kernel
    const out: string[] = []
    if (k.content.hasKind('event') && k.content.hasKind('event_scope')) {
      for (const e of allLeads(k)) {
        if (e.kind !== 'event' || !isText(e.event)) continue
        const ev = k.content.get<ContentEntry & { scope?: unknown }>('event', e.event)
        const scope = ev && isText(ev.scope) ? k.content.get<ContentEntry & { triggers?: unknown }>('event_scope', ev.scope) : undefined
        if (scope && !(isRecord(scope.triggers) && POINT in scope.triggers)) out.push(`${KIND}/${e.id}：事件 ${e.event} 的範圍（${String(ev!.scope)}）沒有觸發點 ${POINT}`)
      }
    }
    if (k.content.hasKind('lifepath_entry')) {
      for (const e of k.content.list<{ id: string; result?: { clue?: { lead?: unknown } } }>('lifepath_entry')) {
        const id = e.result?.clue?.lead
        if (isText(id) && !k.content.has(KIND, id)) out.push(`lifepath_entry/${e.id}：result.clue.lead 寫的線索 ${id} 查不到`)
      }
    }
    return out
  },
}
