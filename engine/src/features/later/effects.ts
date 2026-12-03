// L6 功能 later 的兩個效果：later（排一筆延遲的世界結果）與 feed（排一則動態牆的貼文）（M6-later；DATA 第 4 節；dev/adr/0021 第五節、W40、W43、W44）。
// 兩個都是 ai: false（只有內建的事件、任務點、NPC 的日子能用；AI 與玩家要的結果整批驗證不過；B022）。
// 效果結算那一刻只「排」：把 LaterRow／FeedPost 的 seq 與時間寫好存進 state.ext.later；到時間才生效（fire.ts）。
//   later  after_hours 或 at { day_offset, slot } 二選一；npc 不存在（W44）、`at` 指到已經開始的時段、隊列滿了：整筆不排，留一行提醒
//   feed   delay_hours 從「現在」算（later 生效時，現在是那一筆的時間）；who 是 passerby 時名字照固定亂數從 later_rule.passerby 抽好
// 白話都是空字串：這是看不見的機制（導演結算事件時把空白話濾掉）。
// 地名代號（暫定，設計書沒有代號表）：text／life 裡的 $district、$block 在排的那一刻換成主角當下所在的區、街區的名字（查不到就原樣留著）。

import type { Change, Effect, Kernel, SegmentId } from '../../core'
import { Rng, clone, hash32, tagsAllowed, toMinutes } from '../../core'
import type { Audience, FeedPost, FeedSpec, LaterRow } from './model'
import { EXT, MAX_QUEUE, OWNER, feedProblems, laterProblems, laterRules, laterValue, readLater, slotStartMinutes } from './model'

interface LaterEffect extends Effect {
  after_hours?: number
  at?: { day_offset: number; slot: SegmentId }
  npc: string
  life?: string
  feed?: Array<Record<string, unknown>>
  state?: { name: string; hours: number }
  flags?: string[] | Record<string, boolean | number | string>
  event?: { id: string; p?: number }
  requires?: unknown
  repeat_days?: number
  effects?: Effect[]
  tags?: string[]
}

interface FeedEffect extends Effect {
  who: string
  as: 'party' | 'witness'
  text: string
  delay_hours?: number
  audience?: Audience
  adult?: boolean
  tags?: string[]
}

/**
 * 那個人在不在（W44）：存檔的角色，或內容的 npc。沒有裝 npcs（沒有人註冊 npc_news、npc_state）時沒有「人」可以查，當作在：
 * 這時 life、state 本來就略過，其餘（feed、flags、event）照常。$ 開頭的代號沒被換成 id，一律當不在。
 */
export function personKnown(k: Pick<Kernel, 'content' | 'effects'>, state: { actors: Record<string, unknown> }, id: string): boolean {
  if (id.startsWith('$')) return false
  if (!k.effects.has('npc_news') && !k.effects.has('npc_state')) return true
  return Object.hasOwn(state.actors, id) || k.content.has('npc', id)
}

/** text 裡的 $district、$block 換成主角現在所在的區、街區的名字（查不到原樣留著）。 */
function fillPlace(k: Pick<Kernel, 'content'>, loc: Record<string, unknown>, text: string): string {
  if (!text.includes('$')) return text
  const nameOf = (kind: string, id: unknown): string | undefined => {
    if (typeof id !== 'string' || !k.content.hasKind(kind)) return undefined
    const n = k.content.get<{ id: string; name?: unknown }>(kind, id)?.name
    return typeof n === 'string' && n !== '' ? n : undefined
  }
  const names: Record<string, string | undefined> = { district: nameOf('district', loc.district), block: nameOf('block', loc.block) }
  return text.replace(/\$(district|block)\b/g, (m, key: string) => names[key] ?? m)
}

/** 貼文放進去：超過 feed_max 丟最舊的（出現時間最早的；同時間的先排的）。 */
export function withPost(posts: FeedPost[], post: FeedPost, max: number): FeedPost[] {
  const all = [...posts, post]
  if (all.length <= max) return all
  const drop = new Set(all.map((p, i) => ({ p, i })).sort((a, b) => a.p.at - b.p.at || a.p.seq - b.p.seq || a.i - b.i).slice(0, all.length - max).map((x) => x.p.seq))
  return all.filter((p) => !drop.has(p.seq))
}

export function registerEffects(k: Kernel): void {
  k.effects.register<LaterEffect>({
    kind: 'later', owner: OWNER, ai: false,
    validate: (raw, ctx) => laterProblems(k, raw, ctx),
    clamp(e, ctx) {
      const skip = (notice: string) => ({ effect: null, note: { from: 'later', to: null, limit: 'later', notice } })
      if (!personKnown(k, ctx.state, e.npc)) return skip(`查不到 ${e.npc} 這個人，這筆之後的事沒有排。`)
      if (e.at && slotStartMinutes(ctx.state.time, k.timeRules, e.at.day_offset, e.at.slot) <= toMinutes(ctx.state.time)) return skip('指定的那個時段已經開始了，這筆之後的事沒有排。')
      if (readLater(ctx.state).queue.length >= MAX_QUEUE) return skip(`之後的事已經排了 ${MAX_QUEUE} 件，這一筆沒有再排。`)
      return { effect: e }
    },
    toChanges(e, ctx): Change[] {
      const s = readLater(ctx.state)
      const now = toMinutes(ctx.state.time)
      const at = e.at ? slotStartMinutes(ctx.state.time, k.timeRules, e.at.day_offset, e.at.slot) : now + Math.round((e.after_hours as number) * 60)
      const place = (t: string): string => fillPlace(k, ctx.state.location as Record<string, unknown>, t)
      const flags: Record<string, boolean | number | string> | undefined = Array.isArray(e.flags) ? Object.fromEntries(e.flags.map((f) => [f, true])) : e.flags ? { ...e.flags } : undefined
      const feed: FeedSpec[] | undefined = e.feed?.map((f) => ({
        who: f.who as string, as: f.as as FeedSpec['as'], text: place(f.text as string),
        ...(typeof f.delay_hours === 'number' && f.delay_hours > 0 ? { delay_hours: f.delay_hours } : {}),
        ...(f.audience ? { audience: clone(f.audience) as Audience } : {}), ...(f.adult === true ? { adult: true as const } : {}),
      }))
      const seq = s.seq + 1
      const row: LaterRow = {
        seq, at, npc: e.npc,
        ...(e.life !== undefined ? { life: place(e.life) } : {}), ...(feed && feed.length > 0 ? { feed } : {}), ...(e.state ? { state: { name: e.state.name, hours: e.state.hours } } : {}),
        ...(flags ? { flags } : {}), ...(e.event ? { event: { id: e.event.id, ...(e.event.p !== undefined ? { p: e.event.p } : {}) } } : {}),
        ...(e.requires !== undefined ? { requires: clone(e.requires) } : {}), ...(e.repeat_days !== undefined ? { repeat_days: e.repeat_days } : {}),
        ...(e.effects ? { effects: clone(e.effects) } : {}), ...(e.tags && e.tags.length > 0 ? { tags: [...e.tags] } : {}),
      }
      return [{ op: 'ext', key: EXT, value: laterValue({ ...s, queue: [...s.queue, row], seq }) }]
    },
    describe: () => '',
  })

  k.effects.register<FeedEffect>({
    kind: 'feed', owner: OWNER, ai: false,
    validate: (raw) => feedProblems(raw),
    // 內容篩選：帶被關掉的標籤的不發（沒有提醒：看不見的機制）
    clamp: (e, ctx) => (tagsAllowed(ctx.state.rules, e.tags) ? { effect: e } : { effect: null }),
    toChanges(e, ctx): Change[] {
      const s = readLater(ctx.state)
      const rules = laterRules(k)
      const seq = s.seq + 1
      const now = toMinutes(ctx.state.time)
      const passerby = e.who === 'passerby'
      const name = passerby ? new Rng(hash32(ctx.state.rng.seed, 'later/passerby', seq)).pick(rules.passerby) : undefined
      const post: FeedPost = {
        seq, at: now + Math.round((e.delay_hours ?? 0) * 60), who: e.who, as: e.as, text: fillPlace(k, ctx.state.location as Record<string, unknown>, e.text),
        ...(name !== undefined ? { name } : {}), ...(e.audience ? { audience: clone(e.audience) } : {}),
        ...(e.adult === true ? { adult: true as const } : {}), ...(e.tags && e.tags.length > 0 ? { tags: [...e.tags] } : {}),
      }
      return [{ op: 'ext', key: EXT, value: laterValue({ ...s, posts: withPost(s.posts, post, rules.feed_max), seq }) }]
    },
    describe: () => '',
  })
}
