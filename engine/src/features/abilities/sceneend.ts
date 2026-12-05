// 場景結束的觸發（M7-DD7，GNS-1；dev/adr/0055 第七節；dev/work/M7-night-skills.md 的 GNS-1）。
// 技能資料的 daily 欄多四個鍵（技能本身與夜課的 outside.daily 都可以寫）：
//   on       'scene_end'：一場成人場景結束（掛點 activity.end，kind 是 scene）時，主角裝著這個技能就做一次（一場一次）
//   do       效果陣列（k.effects 的格式，落在主角）：一定做的
//   fit_min  0～100 的整數：和這一場的對象（result.with）的契合到了這個值，另外做 fit_do（多人的場景看 pairs[對象].fit，沒有就看 result.fit）
//   fit_do   效果陣列：契合到了才做的（寫了 fit_min 就要寫 fit_do，反過來也是）
// 效果裡整個字串是 $with 的換成這一場的對象、$pc 換成主角（核心的 fillPlaceholders）。
// 例：說悄悄話（日常）{ kind: 'whisper', on: 'scene_end', do: [{ kind: 'condition', id: 'cd_whisper', vs: '$with' }], fit_min: 60, fit_do: [{ kind: 'npc_news', npc: '$with', tell: true }] }
//
// 不做的：場景失憶（result.amnesia）、這一場沒有對象或對象是主角自己、對象不是存檔裡的角色。「裝著」照 holdingOf（內容篩選關掉的夜課不算）。
// 沒有人註冊的效果種類略過那一筆（和預備的 prep.effects 一樣）；格式在 ready 時用 formatCtx 驗（checkAbilities 叫 sceneEndReadyProblems）。
// 結算時驗不過或套不上去（例：對象剛好不在了）整個技能這一次跳過，不丟錯：場景已經結束了，不能讓收尾失敗。
// 只讀 activity.end 的 result（scene 給的 with、fit、pairs、amnesia），不 import scene。

import type { ActorId, Change, EffectCtx, GameState, Kernel } from '../../core'
import { clone, effectCtx, fillPlaceholders, formatCtx } from '../../core'
import { isRec } from './format'
import { abilityEntry } from './outside'
import { holdingOf } from './stats'
import type { AbilityEntry } from './types'
import { OWNER } from './types'

/** daily.on 能寫的觸發。 */
export const DAILY_TRIGGERS = ['scene_end'] as const
export type DailyTrigger = (typeof DAILY_TRIGGERS)[number]
/** activity.end 的 kind：成人場景（features/scene 的 ACTIVITY；只比字串，不 import） */
const SCENE_ACTIVITY = 'scene'
/** 效果裡可以寫的代號 */
export const SCENE_END_KEYS = { with: '$with', pc: '$pc' } as const

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** daily 欄 on、do、fit_min、fit_do 的形狀問題（欄不是物件、沒寫 on 也沒寫這三個鍵都不算問題；訊息不帶技能名）。 */
export function dailyTriggerProblems(daily: unknown): string[] {
  if (!isRec(daily)) return []
  const p: string[] = []
  const has = (key: string): boolean => daily[key] !== undefined
  if (!has('on')) {
    for (const key of ['do', 'fit_min', 'fit_do']) if (has(key)) p.push(`daily.${key} 要和 daily.on 一起寫（什麼時候做）`)
    return p
  }
  if (!(DAILY_TRIGGERS as readonly unknown[]).includes(daily.on)) p.push(`daily.on 只能是 ${DAILY_TRIGGERS.join('、')}`)
  if (!has('do') && !has('fit_do')) p.push('daily.on 要配 do 或 fit_do（要做的效果）')
  for (const key of ['do', 'fit_do']) {
    const v = daily[key]
    if (v !== undefined && !(Array.isArray(v) && v.length > 0 && v.every(isRec))) p.push(`daily.${key} 要是效果的陣列（至少一筆，每一筆是物件）`)
  }
  if (has('fit_min') && !(isInt(daily.fit_min) && daily.fit_min >= 0 && daily.fit_min <= 100)) p.push('daily.fit_min 要是 0～100 的整數（和對象的契合到了這個值才做 fit_do）')
  if (has('fit_min') !== has('fit_do')) p.push('daily.fit_min 與 daily.fit_do 要一起寫')
  return p
}

/** 一個技能 daily 欄的觸發（沒有 on 是 null）。 */
export function dailyTriggerOf(ab: Pick<AbilityEntry, 'daily'>): { on: DailyTrigger; do: unknown[]; fitMin?: number; fitDo: unknown[] } | null {
  const d = ab.daily
  if (!isRec(d) || !(DAILY_TRIGGERS as readonly unknown[]).includes(d.on)) return null
  return {
    on: d.on as DailyTrigger,
    do: Array.isArray(d.do) ? d.do : [],
    ...(isInt(d.fit_min) ? { fitMin: d.fit_min } : {}),
    fitDo: Array.isArray(d.fit_do) ? d.fit_do : [],
  }
}

/** 拿掉沒有人註冊的效果種類（和預備的 prep.effects 同一個規矩）。 */
const known = (k: Pick<Kernel, 'effects'>, list: unknown[]): unknown[] => list.filter((e) => isRec(e) && typeof e.kind === 'string' && k.effects.has(e.kind))

/** ready 時：每個有 daily.on 的技能，do 與 fit_do 換上代號的樣子之後照 formatCtx 驗格式（沒有人註冊的種類略過）。 */
export function sceneEndReadyProblems(k: Pick<Kernel, 'content' | 'effects'>, abilities: Iterable<AbilityEntry>): string[] {
  const out: string[] = []
  const ctx: EffectCtx = formatCtx(k)
  const ids = { with: 'npc_with', pc: ctx.actor }
  for (const ab of abilities) {
    const t = dailyTriggerOf(ab)
    if (!t) continue
    for (const [key, list] of [['do', t.do], ['fit_do', t.fitDo]] as const) {
      const fx = known(k, fillPlaceholders(list, ids))
      if (fx.length) out.push(...k.effects.validate(fx, ctx, `daily.${key}`).map((m) => `${ab.id}：${m}`))
    }
  }
  return out
}

/** 這一場和對象的契合：多人的看 pairs[對象].fit，沒有就看 result.fit；都不是數字是 null。 */
function fitWith(result: Record<string, unknown>, partner: string): number | null {
  const pair = isRec(result.pairs) && isRec(result.pairs[partner]) ? result.pairs[partner].fit : undefined
  const v = typeof pair === 'number' ? pair : result.fit
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/**
 * 一場成人場景結束：主角裝著、daily.on 是 scene_end 的每個技能照順序做（前一個技能的變更算進後一個的狀態）。
 * 回傳併進場景結束那一份報告的變更與白話；沒有要做的回傳 undefined。
 */
export function sceneEndChanges(k: Pick<Kernel, 'content' | 'activity' | 'effects' | 'stats' | 'changes' | 'timeRules'>, state: GameState, result: Record<string, unknown>): { changes: Change[]; lines: string[] } | undefined {
  const pc: ActorId | null = state.pc
  const partner = result.with
  if (!pc || !state.actors[pc] || result.amnesia === true) return undefined
  if (typeof partner !== 'string' || partner === pc || !state.actors[partner]) return undefined
  const changes: Change[] = []
  const lines: string[] = []
  let work = state
  const fit = fitWith(result, partner)
  for (const id of holdingOf(k, state, pc).equipped) {
    const ab = abilityEntry(k, id)
    const t = ab ? dailyTriggerOf(ab) : null
    if (!ab || !t || t.on !== 'scene_end') continue
    const list = [...t.do, ...(t.fitMin !== undefined && fit !== null && fit >= t.fitMin ? t.fitDo : [])]
    const fx = known(k, fillPlaceholders(list, { with: partner, pc }))
    if (!fx.length) continue
    const res = k.effects.resolve(fx, effectCtx(k as never, work, { source: 'builtin', actor: pc }), `daily.${ab.id}`)
    if (res.errors.length || !res.changes.length) continue
    // 下一個技能看得到這一個的結果（同一份報告裡依序套）；套不上去的這一個跳過
    const next = clone(work)
    try {
      k.changes.applyAll(next, res.changes)
    } catch {
      continue
    }
    work = next
    changes.push(...res.changes)
    lines.push(...res.lines.filter((x) => x.trim().length > 0).map((x) => `${ab.name}：${x}`))
  }
  return changes.length ? { changes, lines } : undefined
}

/** install：聽 activity.end（kind 是 scene）。 */
export function registerSceneEnd(k: Kernel): void {
  k.hooks.on('activity.end', OWNER, ({ state, kind, result }) => (kind === SCENE_ACTIVITY ? sceneEndChanges(k, state, result) : undefined))
}
