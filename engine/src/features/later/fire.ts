// L6 功能 later 的生效（time.passed，順序 18；M6-later；DATA 第 4 節；dev/adr/0021 第五節、W41～W44）。
// 到時間（at <= 現在）的每一筆，照 at、seq 排序各生效一次（一次跨很多天也一樣：同一個 time.passed 裡依序，每一筆照它自己的時間算）：
//   1. requires 這時才檢查（flags／flags_any／flags_none 的簡寫也收）；人不存在（W44）也一樣：不成立整筆作廢、不排下一個重複的
//   2. 成立：依序 life → 效果 npc_news、feed → 效果 feed（delay_hours 從這一筆的時間算）、state → 效果 npc_state、flags → 核心 flag、event → 效果 event_seed（帶這一筆的 seq 錯開亂數）、
//      effects → 只收 affinity（repeat_days 的例外）。每一種都是有人註冊才給（沒裝 npcs 就沒有 life、state；沒裝 director 就沒有 event）
//   3. repeat_days：成立才照同樣的內容往後排 repeat_days 天（新的 seq）
// 內容篩選：帶被關掉的標籤的 life 與 feed 不寫、不發（其餘照常）。
// 純函式：回傳報告草稿 later.fire（kind downtime），沒有到時間的是 null。已經生效的從 queue 拿掉，所以存讀、讀檔補算都只生效一次。

import type { Change, Effect, GameState, GameTime, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { MINUTES_PER_DAY, clone, effectCtx, fromMinutes, tagsAllowed, toMinutes } from '../../core'
import { personKnown } from './effects'
import type { LaterRow } from './model'
import { EXT, FIRE_ACTION, MAX_FIRES, conditionsOf, laterValue, readLater } from './model'

/** requires 現在成不成立（時間用那一筆的時間；條件丟錯、查不到條件的種類當作不成立）。 */
function requiresOk(k: Kernel, state: GameState, row: LaterRow): boolean {
  try {
    const ctx = { state, stats: k.stats, timeRules: k.timeRules }
    return conditionsOf(row.requires).every((c) => k.conditions.test(c, ctx))
  } catch {
    return false
  }
}

/** 這一筆生效時要結算的效果（照 life → feed → state → flags → event → effects；沒人註冊的略過）。 */
function effectsOf(k: Kernel, state: GameState, row: LaterRow): Effect[] {
  const fx: Effect[] = []
  const tagsOk = tagsAllowed(state.rules, row.tags)
  if (row.life !== undefined && tagsOk && k.effects.has('npc_news')) fx.push({ kind: 'npc_news', npc: row.npc, text: row.life })
  if (tagsOk) for (const f of row.feed ?? []) fx.push({ kind: 'feed', ...f, ...(row.tags ? { tags: [...row.tags] } : {}) })
  if (row.state && k.effects.has('npc_state')) fx.push({ kind: 'npc_state', npc: row.npc, name: row.state.name, hours: row.state.hours })
  // later 的旗標不用來推進任務：story: 開頭的在排的時候就擋下，這裡是舊存檔的保險
  if (row.flags && k.effects.has('flag')) for (const [key, value] of Object.entries(row.flags)) if (!key.startsWith('story:')) fx.push({ kind: 'flag', key, value })
  if (row.event && k.effects.has('event_seed')) fx.push({ kind: 'event_seed', id: row.event.id, ...(row.event.p !== undefined ? { p: row.event.p } : {}), seq: row.seq })
  // effects 只有帶 repeat_days 的收，而且只收 affinity（排的時候就擋下，這裡是舊存檔的保險）
  if (row.repeat_days !== undefined) for (const e of row.effects ?? []) if (e.kind === 'affinity' && k.effects.has('affinity')) fx.push(clone(e))
  return fx
}

/** 走到 to 的這一刻，到時間的每一筆各生效一次。沒有到時間的回傳 null。純函式，不改傳進來的 state。 */
export function fireDraft(k: Kernel, state: GameState, to: GameTime): ReportDraft | null {
  const toM = toMinutes(to)
  if (!readLater(state).queue.some((r) => r.at <= toM)) return null
  let work = clone(state)
  const changes: Change[] = []
  const beats: TimelineBeat[] = []
  let fired = 0
  for (let n = 0; n < MAX_FIRES; n++) {
    const cur = readLater(work)
    const due = cur.queue.filter((r) => r.at <= toM).sort((a, b) => a.at - b.at || a.seq - b.seq)[0]
    if (!due) break
    const at = { ...work, time: fromMinutes(due.at) } as GameState
    const ok = personKnown(k, work, due.npc) && requiresOk(k, at, due)
    const next = { queue: cur.queue.filter((r) => r.seq !== due.seq), posts: cur.posts, seq: cur.seq }
    if (ok && due.repeat_days !== undefined) {
      next.seq += 1
      next.queue.push({ ...clone(due), seq: next.seq, at: due.at + due.repeat_days * MINUTES_PER_DAY })
    }
    const own: Change = { op: 'ext', key: EXT, value: laterValue(next) }
    const trialBase = clone(work)
    k.changes.applyAll(trialBase, [own])
    work = trialBase
    changes.push(own)
    if (!ok) continue
    // 結算效果：照這一筆的時間算（npc_news 的時間、貼文的 delay_hours 都從那一刻起）；格式錯、套不上去的整組略過（其餘的筆照常）
    const fx = effectsOf(k, work, due)
    let landed = fx.length === 0
    if (fx.length > 0) {
      const res = k.effects.resolve(fx, effectCtx(k, { ...work, time: fromMinutes(due.at) } as GameState, { source: 'builtin' }))
      if (res.errors.length === 0) {
        const trial = clone(work)
        try {
          k.changes.applyAll(trial, res.changes)
          work = trial
          changes.push(...res.changes)
          landed = true
        } catch {
          landed = false
        }
      }
    }
    if (landed) {
      fired += 1
      beats.push({ layer: 'meat', text: due.life ?? '之前埋下的事，有了後續。', tag: FIRE_ACTION, data: { seq: due.seq, npc: due.npc, at: due.at } })
    }
  }
  return {
    kind: 'downtime', action: FIRE_ACTION, location: clone(state.location), party: [], timeline: beats, changes,
    outcome: { result: fired > 0 ? 'fired' : 'void', summary: fired > 0 ? `隔了一段時間，有 ${fired} 件事有了後續。` : '原本會發生的事，到時候已經不成立了。' },
  }
}
