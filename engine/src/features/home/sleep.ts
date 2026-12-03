// L6 功能 home：舒適度對睡一覺的效果（M5-home-furnish；DOWNTIME 7.6 節；dev/adr/0020 V48）。
// 睡在自己的住處（條件 at_home 成立、門鎖開著、那一處有床）：
//   - 掛點 rest.sleep_bonus（rest 宣告）回答：這一次睡一覺的回復率加成（0、10、20、30），看的是人現在所在那一處的舒適度，只在這一覺睡在家（spot 是 home）時才答；
//   - 睡完（掛點 rest.done 的 sleep）照舒適度的段給身上的狀況 rested_1～3（先拿掉舊的；睡在別的地方就只拿掉）：
//       感載上限（衍生數值 load_cap 的 provider）、定力（基本功 composure 的檢定修正，別的基本功不加）；
//   - 「安穩」每週沉溺自然下降再 −1：features/sink 現在讀「上一週的計數器 sleeps:<週>」，沒有別人加碼的入口，所以這裡只寫一個同樣編號的計數器 snug:<週>
//     （在安穩的家睡一覺 +1；週的編號和 rest 寫 sleeps:<週> 的算法一樣）；讓 sink 讀它是 M5-home-links 的事。
// 睡在哪（使用者 2026-12-02；DOWNTIME 2.3）：住處的加成（回復率、狀況 rested_*、安穩的計數器、同居的溫暖、吃得好）只套在「這一覺睡在家或安全屋」的時候：
//   rest 發 rest.done 時帶 spot（home、facility、wild；M5 收尾修正批，取代狀態副本上的旗標 rest.sleeping_at），掛點 rest.sleep_bonus 的 payload 也帶；這裡看它：
//   沒給 spot（平常查、預覽）就照人所在的那一處算；給了而且不是 home（人在家卻選露宿或旅館）就不算睡在這一處（sleepBase 回 null）。
// 不走被動效果（k.passives 的來源清單是封閉的，沒有 home）。

import type { Change, GameState, Kernel, ReportDraft, ReportTrigger, RollPart } from '../../core'
import { toMinutes, weeklyRule } from '../../core'
import type { ComfortTierView } from './comfort'
import { bedsOf, comfortOf } from './comfort'
import type { Base } from './model'
import { OWNER, basesHere, homeRules } from './model'
import { peopleWhere } from './people'

export const RESTED = 'rested_'
const SNUG_COUNTER = 'snug'

/** 人現在能睡的那一處：站在自己住處的設施上或在它的地圖裡、門鎖開著、有床。沒有是 null。給了 spot（這一覺睡在哪）而且不是 home 時也是 null。 */
export function sleepBase(k: Kernel, state: GameState, spot?: string): Base | null {
  if (spot !== undefined && spot !== 'home') return null
  const b = basesHere(state).find((x) => !x.locked && bedsOf(k, x) >= 1)
  return b ?? null
}

/** 睡在這裡舒適度到了哪一段（沒睡在自己的家、或沒到第一段是 null）。 */
export function sleepTier(k: Kernel, state: GameState, spot?: string): ComfortTierView | null {
  const b = sleepBase(k, state, spot)
  return b ? comfortOf(k, state, b).tier : null
}

/** 身上的 rested_<n> 狀況是第幾段；沒有是 0。 */
export function restedIndex(state: Pick<GameState, 'actors'>, actor: string): number {
  const c = state.actors[actor]?.conditions.find((x) => x.id.startsWith(RESTED))
  const n = c ? Number(c.id.slice(RESTED.length)) : 0
  return Number.isInteger(n) && n > 0 ? n : 0
}

/** 睡下去那一刻所在的那一週的編號（和 rest 寫 sleeps:<週> 同一個算法）。 */
export function weekNumber(k: Kernel, state: Pick<GameState, 'time'>): number {
  const wk = weeklyRule(k.timeRules)
  return Math.floor((toMinutes(state.time) - wk.offset) / wk.every) + 1
}

export const snugKey = (week: number): string => `${SNUG_COUNTER}:${week}`

/**
 * 睡一覺那份報告（rest.sleep，睡在家）的 home 觸發點：where 帶位置與住戶、家務、訪客（居家事件的條件看它，和進門那一份同一個格式；DOWNTIME 7.10）。
 * rest 不再自己帶 home（避免兩個重複的觸發點）；睡在別處（旅館、露宿）、報告不是睡一覺都不補。
 */
export function sleepHomeTrigger(k: Kernel, state: GameState, draft: ReportDraft): ReportTrigger[] | undefined {
  if (draft.action !== 'rest.sleep' || draft.outcome.result !== 'home') return undefined
  const b = basesHere(state)[0]
  const { district, block, facility } = draft.location
  const where = { ...(district ? { district } : {}), ...(block ? { block } : {}), ...(facility ? { facility } : {}), ...(b ? peopleWhere(k, state, b) : {}) }
  return [{ point: 'home', where }]
}

export function installSleep(k: Kernel): void {
  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    const triggers = sleepHomeTrigger(k, state, draft)
    return triggers ? { changes: [], triggers } : undefined
  })
  // 這一次睡一覺的回復率加成：人現在所在那一處的舒適度那一段（睡完才給狀況，所以回復率要現在就算）；只有睡在家才答
  k.hooks.on('rest.sleep_bonus', OWNER, ({ state, spot }) => {
    const t = sleepTier(k, state, spot)
    return t && t.recover_pct !== 0 ? { pct: t.recover_pct, label: `家的舒適度（${t.name}）` } : undefined
  })
  // 睡好之後到下次睡一覺：感載上限
  k.stats.addStatProvider('load_cap', OWNER, (state, actor): RollPart[] => {
    const i = restedIndex(state, actor)
    const t = i > 0 ? homeRules(k).tiers[i - 1] : undefined
    return t && t.load_cap !== 0 ? [{ label: `睡得好（${t.name}）`, value: t.load_cap, source: 'home' }] : []
  })
  // 定力：基本功 composure 的檢定 +（別的基本功不加）
  k.stats.addCheckModifier(OWNER, (state, actor, ctx): RollPart[] => {
    if (ctx.skill !== 'composure') return []
    const i = restedIndex(state, actor)
    const t = i > 0 ? homeRules(k).tiers[i - 1] : undefined
    return t && t.composure !== 0 ? [{ label: `睡得好（${t.name}）`, value: t.composure, source: 'condition' }] : []
  })
  // 睡完：換上這一次的狀況；在安穩的家睡一覺記一筆 snug:<週>
  k.hooks.on('rest.done', OWNER, ({ state, kind, spot }): Change[] | void => {
    if (kind !== 'sleep') return
    const tier = sleepTier(k, state, spot)
    const changes: Change[] = []
    for (const id of new Set(state.party)) {
      const a = state.actors[id]
      if (!a) continue
      for (const c of a.conditions) if (c.id.startsWith(RESTED)) changes.push({ op: 'actor.condition', id, condition: c.id, remove: true })
      if (tier) changes.push({ op: 'actor.condition', id, condition: tier.condition })
    }
    if (tier && tier.sink_decay > 0) changes.push({ op: 'counter', key: snugKey(weekNumber(k, state)), delta: 1 })
    return changes.length > 0 ? changes : undefined
  })
}
