// L6 功能 quest：開頭與條件（DATA 14.3、14.10；EVENTS 2.2、2.4）。
//   startPlan      一條線現在開不開得了、開了要寫哪些變更（效果 start_quest、之後 M6-quest-start 的七種開頭都用它）。
//   效果 start_quest  `{ quest }`（ai: false）：線存在、沒在進行、沒完成或 repeatable、沒 closed、tags 沒被關、開頭的 requires 成立 → active[<線>] 寫進去、日誌一筆 start；
//                     不成立整筆落空（clamp 回 null），在報告記一行原因。
//   條件 quest      `{ quest, status?: 'active' | 'done' | 'closed', ending? }`（EVENTS 2.2 的「某條特殊任務的階段」）。
//   條件 hour_range `{ from, to }`：鐘點在 [from, to) 之間（任務線 requires 的 hours 轉出來的；核心的 time 條件沒有鐘點）。

import type { Change, Condition, Effect, GameState, Kernel } from '../../core'
import { isRecord, tagsAllowed, toMinutes } from '../../core'
import { convertRequires, requiresWhy } from './convert'
import { OWNER, pushLog, questEntry, questOf, questRules, readStore, storeChange } from './model'
import type { QuestEntry, QuestStore } from './model'

export interface StartPlan {
  changes: Change[]
  title: string
  via: string
}

/**
 * 一條線開頭的 requires 轉好的樣子（照內容那一筆的身分快取；0bh：街區的任務標記每次重算都對每一條線轉一遍，旗標的說明句還要掃全部任務線）。
 * 和 nodes.ts 的 compiledNode 一樣：同一個內核、同一筆內容轉出來的結果不會變（轉換只看內容）；回傳的條件是唯讀用的。
 */
const STARTS = new WeakMap<Kernel, WeakMap<object, ReturnType<typeof convertRequires>>>()
function startRequires(k: Kernel, entry: QuestEntry): ReturnType<typeof convertRequires> {
  let per = STARTS.get(k)
  if (!per) STARTS.set(k, (per = new WeakMap()))
  let c = per.get(entry)
  if (!c) per.set(entry, (c = convertRequires(k, isRecord(entry.start) ? entry.start.requires : undefined, { path: 'start.requires' })))
  return c
}

const titleOf = (e: QuestEntry): string => (typeof e.title === 'string' && e.title.trim() ? e.title : e.id)

/** 開頭的 requires 現在擋住的原因；成立是 null。轉不出來的（資料壞了）也算擋住。 */
export function startRequiresWhy(k: Kernel, state: GameState, entry: QuestEntry): string | null {
  const c = startRequires(k, entry)
  if (c.problems.length > 0) return '這條任務線的開頭條件寫壞了，開不了。'
  return requiresWhy(k, state, c.conditions, '開頭的條件還沒有成立。')
}

/**
 * 這條線現在能不能開頭：能是 null，不能是一句完整的話（給玩家看的原因）。
 * 順序：線存在 → 題材沒被關 → 沒在進行 → 沒錯過 → 沒完成（或 repeatable）→ 開頭的 requires 成立。
 */
export function startBlock(k: Kernel, state: GameState, id: string): string | null {
  const entry = questEntry(k, id)
  if (!entry) return '找不到這條任務線。'
  if (!tagsAllowed(state.rules, entry.tags)) return '這條任務線的題材被你的內容篩選關掉了，沒有開始。'
  const rec = questOf(state, id)
  if (rec?.status === 'active') return `「${titleOf(entry)}」已經在進行中了。`
  if (rec?.status === 'closed') return `「${titleOf(entry)}」已經錯過了，不會再開。`
  if (rec?.status === 'done' && entry.repeatable !== true) return `「${titleOf(entry)}」已經走完了。`
  return startRequiresWhy(k, state, entry)
}

/**
 * 開頭要寫的變更：active[<線>] = { since, via, nodes: {}, picks: {}, clocks: {}, picked: {} }、日誌一筆 start；
 * 這條線的「現在不管」與牆報的第一次成立記錄清掉。via 沒給就是線自己的開頭種類。不成立回 null（原因用 startBlock 問）。
 * edit（選填）：對寫進去的進度再改一次（開頭那一幕答完要把 intro 拿掉、排下一條，M6-quest-start）。
 */
export function startPlan(k: Kernel, state: GameState, id: string, via?: string, edit?: (store: QuestStore) => void): StartPlan | null {
  if (startBlock(k, state, id) !== null) return null
  const entry = questEntry(k, id)!
  const kind = via ?? (isRecord(entry.start) && typeof entry.start.kind === 'string' ? entry.start.kind : 'auto')
  const store = readStore(state)
  store.active[id] = { since: toMinutes(state.time), via: kind, nodes: {}, picks: {}, clocks: {}, picked: {} }
  delete store.skipped[id]
  delete store.posted[id]
  pushLog(store, questRules(k), { day: state.time.day, quest: id, node: null, kind: 'start', branch: null })
  edit?.(store)
  return { changes: [storeChange(store)], title: titleOf(entry), via: kind }
}

interface StartEffect extends Effect { quest: string }
interface QuestCond extends Condition { quest: string; status?: 'active' | 'done' | 'closed'; ending?: string }
interface HourCond extends Condition { from: number; to: number }

const STATUSES: readonly unknown[] = ['active', 'done', 'closed']

export function installStart(k: Kernel): void {
  k.effects.register<StartEffect>({
    kind: 'start_quest', owner: OWNER, ai: false,
    validate: (raw) => [
      ...(typeof raw.quest === 'string' && raw.quest.trim() ? [] : ['quest 要是任務線的 id']),
      ...Object.keys(raw).filter((x) => !['kind', 'quest', 'asked'].includes(x)).map((x) => `${x}：不認得的欄位（只有 quest）`),
    ],
    // 開不了的整筆落空，原因記在報告的提醒裡（不讓整件事失敗）
    clamp: (e, ctx) => {
      const why = startBlock(k, ctx.state, e.quest)
      return why === null ? { effect: e } : { effect: null, note: { from: e.quest, to: null, limit: 'start_quest', notice: why } }
    },
    toChanges: (e, ctx) => startPlan(k, ctx.state, e.quest)?.changes ?? [],
    describe: (e) => `任務：「${titleOf(questEntry(k, e.quest) ?? ({ id: e.quest } as QuestEntry))}」開始了`,
  })

  k.conditions.register<QuestCond>({
    kind: 'quest', owner: OWNER,
    validate: (raw) => [
      ...(typeof raw.quest === 'string' && raw.quest.trim() ? [] : ['quest 要是任務線的 id']),
      ...(raw.status === undefined || STATUSES.includes(raw.status) ? [] : ["status 只能是 'active'、'done'、'closed'"]),
      ...(raw.ending === undefined ? [] : typeof raw.ending !== 'string' || !raw.ending.trim() ? ['ending 要是結局的 id'] : raw.status !== undefined && raw.status !== 'done' ? ["ending 只有 status 是 'done'（或沒寫）時才有意義"] : []),
      ...Object.keys(raw).filter((x) => !['kind', 'quest', 'status', 'ending'].includes(x)).map((x) => `${x}：不認得的欄位（只有 quest、status、ending）`),
    ],
    // 沒寫 status：這條線開過了（進行中、完成、錯過都算）；寫了 ending：完成而且是那個結局
    test: (c, { state }) => {
      const rec = questOf(state, c.quest)
      if (!rec) return false
      if (c.ending !== undefined) return rec.status === 'done' && rec.ending === c.ending
      return c.status === undefined || rec.status === c.status
    },
    describe: (c) => {
      const name = `「${titleOf(questEntry(k, c.quest) ?? ({ id: c.quest } as QuestEntry))}」`
      if (c.ending !== undefined) return `${name}要走到那個結局`
      return c.status === 'active' ? `${name}要正在進行` : c.status === 'done' ? `${name}要已經完成` : c.status === 'closed' ? `${name}要已經錯過` : `${name}要已經開始過`
    },
  })

  k.conditions.register<HourCond>({
    kind: 'hour_range', owner: OWNER,
    validate: (raw) => (Number.isInteger(raw.from) && Number.isInteger(raw.to) && (raw.from as number) >= 0 && (raw.to as number) <= 24 && (raw.from as number) < (raw.to as number) ? [] : ['from、to 要是整數，0 ≤ from < to ≤ 24']),
    test: (c, { state }) => state.time.hour >= c.from && state.time.hour < c.to,
    describe: (c) => `要在 ${c.from} 點到 ${c.to} 點之間`,
  })
}
