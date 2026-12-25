// L6 功能 quest：路數線的地點提示（v0.1.6 決定⑨；使用者 2026-12-25）。
//
// 八條路數線（line: 'path'）都要走進那一塊街區才會跳出來，之前沒有任何畫面會提。做完出身的開場任務（旗標 org_done）之後，
// 出身的中間人（掛點 director.role 的 fixer_npc）在動態牆上提一句去哪裡、找誰：一條一次、一天最多一則，主角自己走的路數先提；
// 開過頭的（進行中、做完、停住）不提。不提信譽門檻。提過的記在 ext.quest.told（run.ts 的 tick 寫），動態牆讀它（掛點 social.feed）。
// 舊存檔已經做完出身任務的，下一份報告就開始提。

import type { ActorId, GameState, Kernel } from '../../core'
import { isRecord, tagsAllowed } from '../../core'
import { weekdayText } from './hint'
import type { QuestEntry, QuestStore } from './model'
import { OWNER, peekStore, questEntries, questEntry, questOf, storyFlag } from './model'
import { pcIds } from './roles'
import { nameOf } from './views'

/** 七個出身的開場線做完都立的旗標（內容寫的）。 */
export const ORIGIN_DONE = 'org_done'
/** 兩則提示至少隔這麼久（分鐘）。 */
const GAP = 1440

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** 線的標題前面的路數名（機師「重新起飛」→ 機師）；沒有就用整個標題。 */
const pathName = (q: QuestEntry): string => { const t = q.title ?? q.id; return t.split('「')[0]!.trim() || t }

/** 主角走的路數的名字（ext.paths 的 path 查內容）。 */
function ownPaths(k: Kernel, state: GameState, pc: ActorId): Set<string> {
  const raw = state.actors[pc]!.ext.paths
  const out = new Set<string>()
  for (const p of Array.isArray(raw) ? raw : []) {
    const id = isRecord(p) ? (p.path ?? p.id) : p
    if (isText(id)) out.add(nameOf(k, 'path', id))
  }
  return out
}

/** 街區、設施的地點字：「蜂巢・東側的「東側巡守站」」；只有區的是區名；沒寫在哪是 null。 */
function placeText(k: Kernel, at: Record<string, unknown>): string | null {
  if (isText(at.block)) {
    const b = k.content.hasKind('block') ? (k.content.get('block', at.block) as { district?: unknown; facilities?: unknown } | undefined) : undefined
    const block = `${isText(b?.district) ? `${nameOf(k, 'district', b.district)}・` : ''}${nameOf(k, 'block', at.block)}`
    const f = isText(at.facility) && isRecord(b?.facilities) ? b.facilities[at.facility] : undefined
    return isRecord(f) && isText(f.name) ? `${block}的「${f.name}」` : block
  }
  return isText(at.district) ? nameOf(k, 'district', at.district) : null
}

/** 這條線的那一句（中間人的口氣）；開頭沒寫地點的（auto、門口、事件）是 null。by 是說話的人：找的人就是他自己時寫「來找我」。 */
export function tipText(k: Kernel, q: QuestEntry, by: string | undefined): string | null {
  const s = q.start ?? {}
  const head = `想走${pathName(q)}這條路，`
  if (s.kind === 'npc' && isText(s.npc)) {
    const place = isRecord(s.where) ? placeText(k, s.where) : null
    if (!place) return null
    const need = isRecord(s.requires) && isRecord(s.requires.time) ? weekdayText(s.requires.time.weekday) : ''
    return `${head}${need}${s.npc === by ? `來${place}找我` : `去${place}找${nameOf(k, 'npc', s.npc)}`}。`
  }
  const place = placeText(k, s)
  if (!place) return null
  if (s.kind === 'board') return `${head}去${place}的牆報板，找「${isText(s.text) ? s.text : pathName(q)}」那一張。`
  return s.kind === 'block' ? `${head}去${place}走一趟。` : null
}

const speaker = (k: Kernel, state: GameState): string | undefined => pcIds(k, state)['pc.fixer_npc']

/** 現在該提的那一條路數線的 id；還沒做完出身任務、離上一則不到一天、或都提過了是 null。 */
export function nextTip(k: Kernel, state: GameState, store: QuestStore, now: number): string | null {
  const pc = state.pc
  if (!pc || !state.actors[pc] || !state.flags[storyFlag(ORIGIN_DONE)]) return null
  const told = store.told ?? {}
  if (Object.values(told).some((at) => now - at < GAP)) return null
  const left = questEntries(k).filter((q) => q.line === 'path' && told[q.id] === undefined && tagsAllowed(state.rules, q.tags) && questOf(state, q.id) === null && tipText(k, q, undefined) !== null)
  if (left.length === 0) return null
  const own = ownPaths(k, state, pc)
  return (left.find((q) => own.has(pathName(q))) ?? left[0]!).id
}

export function installTips(k: Kernel): void {
  const on = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (p: { state: GameState; since: number }) => unknown) => void
  on('social.feed', OWNER, ({ state, since }) => {
    const told = peekStore(state).told
    if (!told) return undefined
    const by = speaker(k, state)
    const posts = Object.entries(told).flatMap(([id, at]) => {
      const q = at >= since ? questEntry(k, id) : undefined
      const text = q ? tipText(k, q, by) : null
      return text ? [{ id: `tip:${id}`, at, ...(by ? { who: by } : {}), source: by ? 'acquaintance' : 'rumor', text }] : []
    })
    return posts.length > 0 ? posts : undefined
  })
}

/** 提了一則的那一句（紀錄用）。 */
export function tipNote(k: Kernel, state: GameState): string {
  const by = speaker(k, state)
  return by ? `${nameOf(k, 'npc', by)}在動態上提了一件事。` : '動態上有人提了一件事。'
}
