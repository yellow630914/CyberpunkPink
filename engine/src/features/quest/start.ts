// L6 功能 quest：開頭與條件（DATA 14.3、14.10；EVENTS 2.2、2.4）。
//   startPlan      一條線現在開不開得了、開了要寫哪些變更（效果 start_quest、之後 M6-quest-start 的七種開頭都用它）。
//   效果 start_quest  `{ quest }`（ai: false）：線存在、沒在進行、沒完成或 repeatable、沒 closed、tags 沒被關、開頭的 requires 成立 → active[<線>] 寫進去、日誌一筆 start；
//                     不成立：線還沒開、只差開頭的條件（requires）時，留一行給玩家看的話（「牠還不打算對你開口：…」，0cr）；其餘（進行中、走完、錯過、題材關掉、找不到）整筆落空，原因記在報告的提醒裡。
//   不看傾向標籤（0cr；SPEC-0cl 決定 11；dev/adr/0092）：從事件（效果 start_quest）、敲門、渡口搭話開的線，開頭的 requires 不驗 tendency_tag 與 tendency（其餘照驗：過牆、沉溺、信譽……）。
//                     開頭的方式（StartHow）沒給時照線自己的 start.kind：rogue（敲門、搭話）與 event（只由效果開）不看標籤；npc、block、door、board、auto、bond 照驗。
//   條件 quest      `{ quest, status?: 'active' | 'done' | 'closed', ending? }`（EVENTS 2.2 的「某條特殊任務的階段」）。
//   條件 hour_range `{ from, to }`：鐘點在 [from, to) 之間（任務線 requires 的 hours 轉出來的；核心的 time 條件沒有鐘點）。

import type { Change, Condition, Effect, GameState, Kernel } from '../../core'
import { isRecord, tagsAllowed, toMinutes } from '../../core'
import { convertRequires, requiresWhy } from './convert'
import { OWNER, pushLog, questEntry, questOf, questRules, readStore, storeChange } from './model'
import type { QuestEntry, QuestStore } from './model'

/**
 * 這一次是怎麼開頭的（0cr）：線的 start.kind 之一，或 event（效果 start_quest）、ferry（渡口搭話）。
 * TAGLESS 裡的幾種不驗開頭的傾向標籤（SPEC-0cl 決定 11）。
 */
export type StartHow = string
export const TAGLESS: readonly string[] = ['event', 'rogue', 'ferry']
/** 開頭的 requires 裡講傾向標籤的鍵（DATA 14.5 的 tendency 與直接寫條件種類的 tendency_tag）；不看標籤時整個拿掉。 */
const TAG_KEYS = ['tendency', 'tendency_tag'] as const

const startKindOf = (entry: QuestEntry): string => (isRecord(entry.start) && typeof entry.start.kind === 'string' ? entry.start.kind : 'auto')
/** 這一次開頭看不看傾向標籤：how 沒給時照線自己的開頭種類。 */
export const checksTags = (entry: QuestEntry, how?: StartHow): boolean => !TAGLESS.includes(how ?? startKindOf(entry))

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
/** 不看標籤的那一份（0cr）：requires 拿掉 tendency、tendency_tag 兩個鍵再轉，快取分開放。 */
const TAGLESS_STARTS = new WeakMap<Kernel, WeakMap<object, ReturnType<typeof convertRequires>>>()
function startRequires(k: Kernel, entry: QuestEntry, tags = true): ReturnType<typeof convertRequires> {
  const cache = tags ? STARTS : TAGLESS_STARTS
  let per = cache.get(k)
  if (!per) cache.set(k, (per = new WeakMap()))
  let c = per.get(entry)
  if (!c) {
    const raw = isRecord(entry.start) ? entry.start.requires : undefined
    const req = !tags && isRecord(raw) ? Object.fromEntries(Object.entries(raw).filter(([key]) => !(TAG_KEYS as readonly string[]).includes(key))) : raw
    per.set(entry, (c = convertRequires(k, req, { path: 'start.requires' })))
  }
  return c
}

const titleOf = (e: QuestEntry): string => (typeof e.title === 'string' && e.title.trim() ? e.title : e.id)

/** 開頭的 requires 現在擋住的原因；成立是 null。轉不出來的（資料壞了）也算擋住。how 見 StartHow（不看標籤的開頭方式拿掉標籤的條件）。 */
export function startRequiresWhy(k: Kernel, state: GameState, entry: QuestEntry, how?: StartHow): string | null {
  const c = startRequires(k, entry, checksTags(entry, how))
  if (c.problems.length > 0) return '這條任務線的開頭條件寫壞了，開不了。'
  return requiresWhy(k, state, c.conditions, '開頭的條件還沒有成立。')
}

/** 這條線還沒開過（或 repeatable 的走完了）、題材沒被關：只差開頭的 requires 的那種（0cr：開不了時要給玩家一句話的情形）。 */
export function startPending(k: Kernel, state: GameState, id: string): boolean {
  const entry = questEntry(k, id)
  if (!entry || !tagsAllowed(state.rules, entry.tags)) return false
  const rec = questOf(state, id)
  return rec === null || (rec.status === 'done' && entry.repeatable === true)
}

/**
 * 這條線現在能不能開頭：能是 null，不能是一句完整的話（給玩家看的原因）。
 * 順序：線存在 → 題材沒被關 → 沒在進行 → 沒錯過 → 沒完成（或 repeatable）→ 開頭的 requires 成立（how 見 StartHow：不看標籤的開頭方式不驗傾向標籤）。
 */
export function startBlock(k: Kernel, state: GameState, id: string, how?: StartHow): string | null {
  const entry = questEntry(k, id)
  if (!entry) return '找不到這條任務線。'
  if (!tagsAllowed(state.rules, entry.tags)) return '這條任務線的題材被你的內容篩選關掉了，沒有開始。'
  const rec = questOf(state, id)
  if (rec?.status === 'active') return `「${titleOf(entry)}」已經在進行中了。`
  if (rec?.status === 'closed') return `「${titleOf(entry)}」已經錯過了，不會再開。`
  if (rec?.status === 'done' && entry.repeatable !== true) return `「${titleOf(entry)}」已經走完了。`
  return startRequiresWhy(k, state, entry, how)
}

const ROGUE_KIND = 'rogue_ai'
/** 流竄 AI 的名字（內容種類 rogue_ai 的 name；只讀內容，不 import lure）；不是 rogue 開頭、查不到是 null。 */
export function rogueNameOf(k: Pick<Kernel, 'content'>, entry: QuestEntry): string | null {
  const s = isRecord(entry.start) ? entry.start : null
  if (!s || s.kind !== 'rogue' || typeof s.rogue !== 'string' || !k.content.hasKind(ROGUE_KIND)) return null
  const name = (k.content.get(ROGUE_KIND, s.rogue) as { name?: unknown } | undefined)?.name
  return typeof name === 'string' && name.trim() ? name : null
}

/**
 * 線還沒開、只差開頭的條件時給玩家看的一句話（0cr；SPEC-0cl 決定 11）：流竄 AI 的線是「<名字>還不打算對你開口：<原因>」，
 * 其他的線是「「<線名>」還沒有開始：<原因>」。開得了、或不是只差條件（進行中、走完、錯過、題材關掉、找不到）是 null。
 */
export function notYetLine(k: Kernel, state: GameState, id: string, how?: StartHow): string | null {
  if (!startPending(k, state, id)) return null
  const entry = questEntry(k, id)!
  const why = startRequiresWhy(k, state, entry, how)
  if (why === null) return null
  const reason = why.replace(/。+$/, '')
  const who = rogueNameOf(k, entry)
  return who ? `${who}還不打算對你開口：${reason}。` : `「${titleOf(entry)}」還沒有開始：${reason}。`
}

/**
 * 開頭要寫的變更：active[<線>] = { since, via, nodes: {}, picks: {}, clocks: {}, picked: {} }、日誌一筆 start；
 * 這條線的「現在不管」與牆報的第一次成立記錄清掉。via 沒給就是線自己的開頭種類。不成立回 null（原因用 startBlock 問）。
 * edit（選填）：對寫進去的進度再改一次（開頭那一幕答完要把 intro 拿掉、排下一條，M6-quest-start）。
 */
export function startPlan(k: Kernel, state: GameState, id: string, via?: string, edit?: (store: QuestStore) => void, how?: StartHow): StartPlan | null {
  if (startBlock(k, state, id, how ?? via) !== null) return null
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

interface StartEffect extends Effect {
  quest: string
  /** 夾值之後才有（0cr；不是資料能寫的欄位）：線還沒開、只差開頭的條件時留下的那一句（describe 寫成結果的一行，toChanges 不出變更） */
  not_yet?: string
}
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
    // 從事件開的線不看傾向標籤（how: event；0cr）。開不了的不讓整件事失敗：
    //   線還沒開、只差開頭的條件 → 留著這一筆、帶 not_yet（結果寫一行給玩家看的話，不出變更）；其餘整筆落空，原因記在報告的提醒裡
    clamp: (e, ctx) => {
      const why = startBlock(k, ctx.state, e.quest, 'event')
      if (why === null) return { effect: e }
      const line = notYetLine(k, ctx.state, e.quest, 'event')
      return line !== null ? { effect: { ...e, not_yet: line } } : { effect: null, note: { from: e.quest, to: null, limit: 'start_quest', notice: why } }
    },
    toChanges: (e, ctx) => (e.not_yet !== undefined ? [] : startPlan(k, ctx.state, e.quest, undefined, undefined, 'event')?.changes ?? []),
    describe: (e) => e.not_yet ?? `任務：「${titleOf(questEntry(k, e.quest) ?? ({ id: e.quest } as QuestEntry))}」開始了`,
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
