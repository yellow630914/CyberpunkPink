// L6 功能：城市的大事（LIFE 8.2 節：新年參拜、緋夜祭、理事會年會……；EVENTS 165；OPINION 5.3；DATA 14.5；dev/work/0cs-1-city-events.md）。
// 一件大事先預告幾天（預設 3）、再進行幾天、然後結束進入冷卻；進行中立旗標、給那幾區加區域狀態、輿論戰翻它的城市事件卡。
//
// 接上核心的地方：
//   內容  city_event（不可蓋；model.ts 的 CityEventEntry）；引用的區域狀態、區、城市事件卡在載入時查（refs），start.when 的條件與裡面的大事 id 在 ready 查
//   條件  city_event { event: id | id[], phase?: soon | on | any }：讀 state.ext.cityevent（不讀旗標：預告也立同名旗標的大事分得出階段）
//   效果  city_event { id, delay_days?, cooldown_days?, end? }（ai: false）：開始預告（delay_days 預設等於 announce_days；已經在預告、進行中、冷卻中什麼都不做；cooldown_days 換掉這一次看的冷卻天數）、end 提早結束
//   推進  time.passed 順序 19（導演 20 之前）：每天 08:00 一拍（advance.ts）；報告 cityevent.soon、cityevent.start、cityevent.end 帶觸發點 city_event（where: { event, phase }）
//   掛點  report.after：效果開的預告補一份 cityevent.soon；quest.board_more（回答：有預告中或進行中的大事，牆報就有城市公告）；social.feed（回答：預告與開始各一則城市傳聞）；opinion.city（回答：進行中大事的 opinion_card）；log.keep
//   狀態  state.ext.cityevent：{ soon, on, last }（只經由報告裡的 ext 變更寫）；旗標 city_event:<id>:soon（預告）、city_event:<id>（進行中）、soon_flags
// 對外：cityEventsView、readCityEvents。
// 不碰別的功能：區域狀態用核心的效果 district_state；quest 的期限自己問條件 city_event；opinion、social 的掛點只用名字。

import type { Condition, ContentEntry, Feature, Kernel, ReportDraft } from '../../core'
import { ContentError, isRecord, isSafeInt, toMinutes } from '../../core'
import { dayDrafts, endChanges, eventDraft, soonChanges } from './advance'
import type { CityEventEntry, ConditionPhase } from './model'
import {
  DEFAULT_ANNOUNCE_DAYS, END_ACTION, KIND, MAX_ANNOUNCE_DAYS, OWNER, SOON_ACTION, START_ACTION, announceDaysOf, cooldownOf, eventProblems, eventRefsOf, fill, isText,
  noticeText, opinionCardNow, readCityEvents, cityEventsView,
} from './model'

export { cityEventsView, readCityEvents } from './model'
export type { CityEventEntry, CityEventState, CityEventView } from './model'
export { EXT as CITYEVENT_EXT, KIND as CITY_EVENT_KIND, OWNER as CITYEVENT_OWNER } from './model'

interface CityCond extends Condition {
  kind: 'city_event'
  event: string | string[]
  phase?: ConditionPhase
}

interface CityEffect {
  kind: 'city_event'
  id: string
  delay_days?: number
  /** 這一次照幾天算冷卻（沒寫照那件大事自己的；0 是不看冷卻；v0.1.7 C2b：任務要的大事用它） */
  cooldown_days?: number
  end?: boolean
  [field: string]: unknown
}

const PHASES = ['soon', 'on', 'any']
const asList = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).filter(isText)

/** 「開始預告」現在能不能做：不能的回原因（一句），能是 null。 */
function openBlock(k: Kernel, state: { ext: Record<string, unknown>; time: { day: number } }, def: CityEventEntry, cooldown = cooldownOf(def)): string | null {
  const s = readCityEvents(state)
  if (s.soon[def.id]) return `「${def.name}」已經在預告了。`
  if (s.on[def.id]) return `「${def.name}」正在進行。`
  const last = s.last[def.id]
  if (last !== undefined && state.time.day - last < cooldown) return `「${def.name}」才剛結束，還在冷卻。`
  void k
  return null
}

export const cityeventFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    k.content.defineKind<CityEventEntry>({
      kind: KIND, owner: OWNER, validate: eventProblems,
      // 引用的區域狀態、區、城市事件卡（有那個種類才查：沒裝的功能不擋）
      refs(e) {
        const out: Array<[string, string]> = []
        if (k.content.hasKind('district_state')) for (const row of Array.isArray(e.states) ? e.states : []) if (isRecord(row) && isText(row.state)) out.push(['district_state', row.state])
        if (k.content.hasKind('district')) {
          for (const d of Array.isArray(e.districts) ? e.districts : []) if (isText(d)) out.push(['district', d])
          for (const row of Array.isArray(e.states) ? e.states : []) if (isRecord(row) && isText(row.district)) out.push(['district', row.district])
        }
        if (k.content.hasKind('city_card') && isText(e.opinion_card)) out.push(['city_card', e.opinion_card])
        return out
      },
    })

    // 條件 city_event：這件大事現在在哪個階段（讀 ext，不讀旗標）
    k.conditions.register<CityCond>({
      kind: 'city_event', owner: OWNER,
      validate(raw) {
        const p: string[] = Object.keys(raw).filter((key) => !['kind', 'event', 'phase'].includes(key)).map((key) => `${key}：沒有這個欄位`)
        const ids = raw.event
        if (!(isText(ids) || (Array.isArray(ids) && ids.length > 0 && ids.every(isText)))) p.push('event 要是城市大事的 id 或 id 的陣列')
        if (raw.phase !== undefined && !PHASES.includes(raw.phase as string)) p.push('phase 只能是 soon（預告中）、on（進行中，預設）或 any')
        return p
      },
      test(c, { state }) {
        const s = readCityEvents(state)
        const phase = c.phase ?? 'on'
        return asList(c.event).some((id) => (phase !== 'on' && s.soon[id] !== undefined) || (phase !== 'soon' && s.on[id] !== undefined))
      },
      describe(c, { state }) {
        // 預告中、要等它開始：寫還有幾天（v0.1.7 重驗；任務的「下一步」也問這一句，見 quest/convert.ts 的 explainOnce）
        const coming = (c.phase ?? 'on') === 'on' ? asList(c.event).flatMap((id) => { const s = readCityEvents(state).soon[id]; return s ? [{ id, left: s.starts - state.time.day }] : [] }).sort((a, b) => a.left - b.left)[0] : undefined
        if (coming) return `要等「${k.content.get<CityEventEntry>(KIND, coming.id)?.name ?? coming.id}」開始（${coming.left > 0 ? `再 ${coming.left} 天` : '今天'}）`
        const names = asList(c.event).map((id) => (k.content.get<CityEventEntry>(KIND, id)?.name ?? id))
        const what = names.length === 1 ? `「${names[0]}」` : `「${names.join('」或「')}」`
        const phase = c.phase ?? 'on'
        return phase === 'soon' ? `${what}要在預告中` : phase === 'any' ? `${what}要在預告中或進行中` : `${what}要正在進行`
      },
    })

    // 效果 city_event：開始預告，或提早結束（只有內建的能用）
    k.effects.register<CityEffect>({
      kind: 'city_event', owner: OWNER, ai: false,
      validate(raw, ctx) {
        const p: string[] = Object.keys(raw).filter((key) => !['kind', 'asked', 'id', 'delay_days', 'cooldown_days', 'end'].includes(key)).map((key) => `${key}：沒有這個欄位`)
        if (!isText(raw.id)) return [...p, 'id 要是城市大事的 id']
        if (raw.delay_days !== undefined && !(isSafeInt(raw.delay_days) && raw.delay_days >= 0 && raw.delay_days <= MAX_ANNOUNCE_DAYS)) p.push(`delay_days 要是 0～${MAX_ANNOUNCE_DAYS} 的整數`)
        if (raw.cooldown_days !== undefined && !(isSafeInt(raw.cooldown_days) && raw.cooldown_days >= 0 && raw.cooldown_days <= 3650)) p.push('cooldown_days 要是 0～3650 的整數')
        if (raw.end !== undefined && raw.end !== true) p.push('end 只能寫 true')
        if (raw.end === true && (raw.delay_days !== undefined || raw.cooldown_days !== undefined)) p.push('提早結束（end）時不寫 delay_days、cooldown_days')
        if (!ctx.formatOnly && !k.content.has(KIND, raw.id)) p.push(`id：查不到城市大事 ${raw.id}`)
        return p
      },
      clamp(e, ctx) {
        const def = k.content.get<CityEventEntry>(KIND, e.id)
        if (!def) return { effect: null, note: { from: 'city_event', to: null, notice: `查不到城市大事 ${e.id}` } }
        const s = readCityEvents(ctx.state)
        if (e.end) return s.soon[e.id] || s.on[e.id] ? { effect: e } : { effect: null, note: { from: 'city_event', to: null, notice: `「${def.name}」現在沒有在預告或進行。` } }
        const block = openBlock(k, ctx.state, def, e.cooldown_days)
        return block ? { effect: null, note: { from: 'city_event', to: null, notice: block } } : { effect: e }
      },
      toChanges(e, ctx) {
        const def = k.content.get<CityEventEntry>(KIND, e.id)!
        const cur = readCityEvents(ctx.state)
        const today = ctx.state.time.day
        if (e.end) return endChanges(def, cur, today)
        return soonChanges(def, cur, today, today + (e.delay_days ?? announceDaysOf(def)))
      },
      describe(e) {
        const def = k.content.get<CityEventEntry>(KIND, e.id)
        const name = def?.name ?? e.id
        return e.end ? `城市的大事：「${name}」結束了` : `城市的大事：「${name}」再過 ${e.delay_days ?? (def ? announceDaysOf(def) : DEFAULT_ANNOUNCE_DAYS)} 天`
      },
    })

    // 每天 08:00 一拍（順序 19：在導演的 daily 之前，同一拍的事件看得到剛立的旗標）
    k.hooks.on('time.passed', OWNER, ({ state, from, to }) => {
      const drafts = dayDrafts(k, state, from, to)
      return drafts.length > 0 ? drafts : undefined
    }, 19)

    // 效果開的預告（報告帶了 :soon 旗標，但不是這個功能自己發的）：補一份 cityevent.soon，動態牆與觸發點才一致
    k.hooks.on('report.after', OWNER, ({ state, report }): ReportDraft[] | void => {
      if (report.action?.startsWith('cityevent.')) return
      const out: ReportDraft[] = []
      for (const c of report.changes) {
        if (c.op !== 'flag' || c.value !== true || typeof c.key !== 'string' || !c.key.startsWith('city_event:') || !c.key.endsWith(':soon')) continue
        const id = c.key.slice('city_event:'.length, -':soon'.length)
        const def = k.content.get<CityEventEntry>(KIND, id)
        const soon = readCityEvents(state).soon[id]
        if (!def || !soon) continue
        const days = soon.starts - soon.at
        out.push(eventDraft(state, SOON_ACTION, id, 'soon', noticeText(def, days), [], { days }))
      }
      return out.length > 0 ? out : undefined
    })

    // 動態牆：預告與開始各一則城市傳聞（照那兩份報告；大事結束之後貼文還在往回看的天數裡）
    k.hooks.on('social.feed', OWNER, ({ state, since }) => {
      const posts: Array<{ id: string; at: number; source: 'rumor'; text: string }> = []
      // 內容包有寫這種報告的路人模板（feed_template 的 on）時，動態牆已經照報告出一則，這裡不再給一則一樣的（r53 甲 10）
      const templated = new Set(k.content.hasKind('feed_template') ? k.content.list<ContentEntry & { on?: unknown }>('feed_template').map((t) => t.on) : [])
      for (const r of state.reports) {
        if (r.retracted === true || (r.action !== SOON_ACTION && r.action !== START_ACTION) || templated.has(r.action)) continue
        const at = toMinutes(r.time.end)
        if (at < since) continue
        const data = r.timeline.find((b) => b.tag === r.action)?.data
        const id = isRecord(data) && isText(data.event) ? data.event : undefined
        const def = id ? k.content.get<CityEventEntry>(KIND, id) : undefined
        if (!id || !def) continue
        const days = isRecord(data) && isSafeInt(data.days) ? data.days : announceDaysOf(def)
        posts.push({ id: `${id}:${r.action === SOON_ACTION ? 'soon' : 'on'}:${r.id}`, at, source: 'rumor', text: r.action === SOON_ACTION ? noticeText(def, days) : fill(def.text, { name: def.name, days }) })
      }
      return posts.length > 0 ? posts : undefined
    })

    // 牆報板：有預告中或進行中的大事就有城市公告（quest 的「看牆報」要問；0jr）
    k.hooks.on('quest.board_more', OWNER, ({ state }) => (cityEventsView(k, state).length > 0 ? true : undefined))

    // 輿論戰翻城市事件卡之前問：大事進行中，固定翻它的 opinion_card
    k.hooks.on('opinion.city', OWNER, ({ state }) => {
      const card = opinionCardNow(k, state)
      return card ? { card } : undefined
    })

    // 動態牆往回看的那幾天裡的大事報告先不封存
    k.hooks.on('log.keep', OWNER, ({ state }) => {
      const since = toMinutes(state.time) - 3 * 1440
      return state.reports.filter((r) => r.retracted !== true && (r.action === SOON_ACTION || r.action === START_ACTION || r.action === END_ACTION) && toMinutes(r.time.end) >= since).map((r) => r.id)
    })
  },

  ready(kernel) {
    const k = kernel as Kernel
    const problems: string[] = []
    for (const e of k.content.list<CityEventEntry>(KIND)) {
      const when = e.start?.when
      if (when === undefined) continue
      problems.push(...k.conditions.validate(when, 'start.when').map((m) => `${KIND}/${e.id}：${m}`))
      for (const id of eventRefsOf(when)) if (!k.content.has(KIND, id)) problems.push(`${KIND}/${e.id}：start.when 寫到的城市大事 ${id} 查不到`)
    }
    if (problems.length > 0) throw new ContentError(problems)
  },

  // 資料檢查的警告（不擋載入）：條件、效果寫到查不到的城市大事（任何一筆內容、任何深度）
  warnings(kernel) {
    const k = kernel as Kernel
    const out: string[] = []
    const walk = (v: unknown, at: string, owner: string): void => {
      if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${at}[${i}]`, owner))
      if (!isRecord(v)) return
      if (v.kind === 'city_event') {
        const ids = typeof v.id === 'string' ? [v.id] : v.event !== undefined ? asList(v.event) : []
        for (const id of ids) if (!k.content.has(KIND, id)) out.push(`${owner}：${at || '這一筆'} 寫到城市的大事 ${id}，查不到這件大事。`)
      }
      for (const [key, x] of Object.entries(v)) walk(x, at ? `${at}.${key}` : key, owner)
    }
    for (const kind of k.content.kindIds()) {
      if (kind === KIND) continue
      for (const e of k.content.list(kind)) walk(e, '', `${kind}/${e.id}`)
    }
    return out
  },
}
