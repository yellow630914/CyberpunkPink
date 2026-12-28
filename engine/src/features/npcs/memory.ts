// L6 功能 npcs：共同記憶（NPC_SYSTEM 第 8 節；dev/work/M2-npc-life.md）。程式照規則記、檢索與合併，不經過 AI。
//
// 記：每一份報告提交前（report.before 掛鉤）照 8.1 節那張表決定記不記與重要程度，記成這份報告最後一筆變更（npcs.memory.add），
//     所以不多出一份報告，時間用套用時的（也就是這份報告做完之後的）。被收回的報告（retracted）不另外記；回到快照時記憶與等摘要的佇列跟著狀態回去，只有流水號接著走（rewind.keep）。
//     事件自己用 memory 效果指定的照指定，不再另外自動記一筆。
// 檢索：recall（8.2 節的分數）。合併：超過 limit 筆時照 8.3 節（先同一天、再十天；最近 50 筆、重要以上、釘選的不動），在加入的那一刻做。
// 合併的摘要（M7-log-memory；dev/adr/0034 第五節）：合併照舊是程式做的、字先用程式的「合併 N 筆：……等」；合併出來的那一筆排進 merges，
//     那一份報告宣告填表代辦 memory_merge（npcs/ai.ts），AI 在背景替每一筆寫一句摘要，原樣寫回（npcs.memory.summary）。
//     AI 關著、失敗、被拒絕就是程式的字；玩家改寫（editMemory）或刪掉那一筆就不再等 AI。
// 玩家的操作（手動加、改寫與調星等、釘選、刪除）是報告 npc.memory。

import type { Change, Effect, GameState, GameTime, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, NET_TAG, PLAIN_NAMES, clone, isRecord, isSafeInt, isValidTime, nameSaid, toMinutes } from '../../core'
import type { MemoryRules } from './lifeRules'
import { lifeRules } from './lifeRules'
import type { Memory, MemoryMerge, MemoryWhere } from './model'
import { AFFINITY, EXT, OWNER, affinityStage, ensureNpcs, isTemp, knows, npcOf, readNpcs } from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const WEIGHTS = [1, 2, 3] as const
const isWeight = (v: unknown): v is 1 | 2 | 3 => v === 1 || v === 2 || v === 3
const matches = (action: string | undefined, list: string[]): boolean => action !== undefined && list.some((a) => action === a || action.startsWith(`${a}.`))

/** 一次請求最多寫幾筆合併的摘要（還有等著的，寫回來之後接著跑下一次）；一筆合併最多幾句原本的字（多的另成一筆，所以每一句都進得了請求）。 */
export const MEMORY_MERGE_QUEUE = 8
export const MEMORY_MERGE_TEXTS = 20
/** 等 AI 寫摘要的合併加起來最多留幾句原本的字（AI 關著時存檔不會一直長）：超過就從最舊的一筆拿掉，那幾筆就是程式的字。 */
export const MEMORY_MERGE_WAIT = 300
/** 合併的摘要的填表（npcs/ai.ts）與它的代辦的 ref：一次處理佇列最前面的幾筆，同時只跑一個（跑的時候又有新的合併，跑完再跑一次）。 */
export const MERGE_FORM = 'memory_merge'
export const MERGE_REF = 'queue'

/** 等 AI 寫摘要的合併（複製；舊到新）。 */
export const memoryMergesOf = (state: Pick<GameState, 'ext'>): MemoryMerge[] => clone(readNpcs(state).merges ?? [])

/** 報告的行動是記憶自己或 NPC 日子的：不記（免得自己記自己）。 */
const SKIP_PREFIX = ['npc.memory', 'npc.life']

// ---- 唯讀 ----

/** 現在的共同記憶（照記下的順序；複製）。 */
export const memoriesOf = (state: Pick<GameState, 'ext'>): Memory[] => clone(readNpcs(state).memories ?? [])

/** 這個人參與過的記憶（who 有他），時間新到舊（同一刻照記下的順序倒過來）。給畫面列「共同記憶」；不是檢索（recall 照分數取、不限這個人）。複製。 */
export function memoriesWith(state: Pick<GameState, 'ext'>, id: string): Memory[] {
  const all = memoriesOf(state)
  return all.map((m, i) => ({ m, i })).filter((r) => r.m.who.includes(id)).sort((a, b) => Number(b.m.at) - Number(a.m.at) || b.i - a.i).map((r) => r.m)
}

const DAY = 1440
/** 多久以前的事：0 一天內、1 三天內、2 更早 */
const bandOf = (minutes: number): 0 | 1 | 2 => (minutes <= DAY ? 0 : minutes <= 3 * DAY ? 1 : 2)

export interface RecallOpts {
  /** 這一次談到誰（一個或幾個人的 id）：共同參與人的數量加分 */
  who?: string | string[]
  /** 現在在哪：同一個地點加分。寫了的欄位都要一樣（至少寫一個） */
  where?: MemoryWhere
  /** 最多幾筆（預設 6，8.2 節） */
  limit?: number
}

const WHERE_KEYS = ['district', 'block', 'facility', 'subnet'] as const
function samePlace(q: MemoryWhere | undefined, m: MemoryWhere): boolean {
  if (!q) return false
  const keys = WHERE_KEYS.filter((f) => q[f] !== undefined)
  return keys.length > 0 && keys.every((f) => q[f] === m[f])
}

/** 一筆的分數（8.2 節）。重要程度的分數在規則裡（daily、important、lasting）：難忘的要贏過「重要、最近、同一個地方」加起來，舊的大事才拿得出來。 */
function scoreOf(rules: MemoryRules, now: number, m: Memory, who: ReadonlySet<string>, where: MemoryWhere | undefined): number {
  const s = rules.score
  const age = (now - toMinutes(m.at)) / DAY
  return (m.pinned ? s.pinned : 0) + s.shared * m.who.filter((id) => who.has(id)).length + (samePlace(where, m.where) ? s.place : 0)
    + (m.weight === 3 ? s.lasting : m.weight === 2 ? s.important : s.daily) + (age <= 3 ? s.within3 : age <= 10 ? s.within10 : 0)
}

/** 話裡提到的認識的人（id）：全名、玩家叫他的稱呼、名字最後兩個字（白鷺千早 → 千早）、「・」隔開的每一段。照話裡先提到的在前。只是字串比對，不猜意圖。
 * 名字就是平常說話的字詞的人（「大家」）要加引號才算（核心的 nameSaid），也不拿最後兩個字比（「都可以」不認「可以」）。 */
export function mentionedIn(k: Pick<Kernel, 'content'>, state: GameState, text: string | undefined): string[] {
  if (!text) return []
  const out: Array<{ id: string; at: number }> = []
  for (const [id, r] of Object.entries(readNpcs(state).rel ?? {})) {
    if (id === state.pc || !knows(state, id)) continue
    const npc = npcOf(k, state, id) as { name?: string; nick?: unknown; occupation?: unknown } | undefined
    const name = state.actors[id]?.name ?? npc?.name ?? ''
    if (name === '') continue
    // 內容把本名寫在身分裡的人（親衛隊長：「……名叫鐵板」）
    const called = typeof npc?.occupation === 'string' ? /名叫([^，。、；（]{2,6})/.exec(npc.occupation)?.[1] : undefined
    const chars = [...name]
    const words = [name, npc?.nick, r.call_them, called, ...(chars.length >= 3 && !PLAIN_NAMES.has(name) ? [chars.slice(-2).join('')] : []), ...name.split(/[・·\s]+/).filter((x) => [...x].length >= 2)]
    const at = words.flatMap((w) => (typeof w === 'string' && w.trim() !== '' && nameSaid(text, w) ? [text.indexOf(w)] : []))
    if (at.length > 0) out.push({ id, at: Math.min(...at) })
  }
  return out.sort((a, b) => a.at - b.at).map((x) => x.id)
}

const CN_DIGIT: Record<string, number> = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
/** 一到九十九的中文數字或阿拉伯數字；看不懂是 null。 */
function dayNumber(s: string): number | null {
  if (/^\d+$/.test(s)) return Number(s)
  const m = /^([一二三四五六七八九])?(十)?([一二三四五六七八九])?$/.exec(s)
  if (!m || s === '' || (!m[2] && m[1] && m[3])) return null
  return m[2] ? (m[1] ? CN_DIGIT[m[1]]! : 1) * 10 + (m[3] ? CN_DIGIT[m[3]]! : 0) : CN_DIGIT[(m[1] ?? m[3])!] ?? null
}

/** 話裡指明的是哪幾天（第一天、第 12 天、昨天、前天）。只認這幾種寫法，不猜「上次」「那時候」。 */
export function daysIn(state: Pick<GameState, 'time'>, text: string | undefined): Set<number> {
  const out = new Set<number>()
  if (!text) return out
  for (const m of text.matchAll(/第\s*(\d{1,4}|[一二三四五六七八九十]{1,3})\s*天/g)) {
    const n = dayNumber(m[1]!)
    if (n !== null) out.add(n)
  }
  if (text.includes('昨')) out.add(state.time.day - 1)
  if (text.includes('前天')) out.add(state.time.day - 2)
  return out
}

/** 話和記憶要有幾組「連續兩個字」相同才算講到那件事（v0.1.7 B11）。 */
export const LITERAL_MIN = 2
/** 結果的數值那幾句：「歷練點 +20；…」「親密度（陸伯）：+5」「警戒：+10」「拿到：現金 168」。 */
const FIGURE_LINE = /^(?:歷練點 ?[+＋−\-]?\d.*|[^：「」]{1,24}：[+＋−\-]\d[\d,]*(?:[；、，].*)?|(?:拿到|失去|付出)：(?:現金|帳戶|加密幣|代幣)[^：]*\d[\d,]*)$/
/** 一句發生了什麼：拿掉後面接的數值句（ADR 0139「不帶擲骰的數字」，數值同理；v0.1.7）。全部都是數值就照原樣。 */
export function plainMemory(text: string): string {
  const parts = text.match(/(?:「[^」]*」|[^。「])+。?|「[^。]*。?/g) ?? [text]
  const kept = parts.filter((p) => !FIGURE_LINE.test(p.trim().replace(/。$/, '')))
  return kept.length > 0 && kept.length < parts.length ? kept.join('').trim() : text
}
/** 日常入帳類的記憶（收工、報酬入帳）：問的是別的事時排後面。 */
const ROUTINE = /入帳(?:：|[。！!]?$)|(?<!：)做完了[。！!]?$/
/** 虛字：帶著它的兩個字（那一、我們、怎麼）哪一筆都有，分不出是哪件事。 */
const EMPTY_CHARS = new Set('的了嗎呢吧啊我你妳您他她它們這那哪個一是在有和跟就都也還怎麼什不沒要')
/** 指明那一天時只有報酬入帳算日常：那一天做完了什麼正是在問的事。 */
const PAID = /入帳(?:：|[。！!]?$)/
/** 一段字裡連續兩個字的每一組（標點與空白斷開；帶虛字的不算）。 */
function pairsOf(text: string): Set<string> {
  const out = new Set<string>()
  for (const run of text.split(/[^\p{L}\p{N}]+/u)) {
    const chars = [...run]
    for (let i = 0; i + 1 < chars.length; i++) if (!EMPTY_CHARS.has(chars[i]!) && !EMPTY_CHARS.has(chars[i + 1]!)) out.add(`${chars[i]}${chars[i + 1]}`)
  }
  return out
}
/**
 * 話裡的字和哪幾筆記憶對得上（v0.1.7 B11；記憶 id → 對上幾組）：只是字面比對，不猜意圖。人名與「第 N 天」不算（那兩樣另外看）；
 * 很多筆記憶都有的字（委託、那一仗）分不出是哪一件事，也不算。不到 LITERAL_MIN 組的不列。
 * about 是話裡提到、不是正在談的人（問奈奈「真白那次」的真白）：那一筆有他就算對上（算 LITERAL_MIN 組）。
 */
function literalHits(list: readonly Memory[], said: string | undefined, names: readonly string[], about: ReadonlySet<string>): Map<string, number> {
  const out = new Map<string, number>()
  if (!said) return out
  const bare = (t: string): string => names.reduce((x, n) => x.split(n).join(' '), t.replace(/第\s*[\d一二三四五六七八九十]+\s*天/g, ' '))
  const asked = pairsOf(bare(said))
  for (const id of about) asked.add(`@${id}`)
  if (asked.size === 0) return out
  const rows = list.map((m) => ({ id: m.id, hits: [...pairsOf(bare(m.text)), ...new Set([...m.who, ...(m.with ?? [])].map((id) => `@${id}`))].filter((p) => asked.has(p)) }))
  const seen = new Map<string, number>()
  for (const r of rows) for (const p of r.hits) seen.set(p, (seen.get(p) ?? 0) + 1)
  const common = Math.max(3, Math.floor(list.length / 10))
  for (const r of rows) {
    const n = r.hits.filter((p) => seen.get(p)! <= common).reduce((x, p) => x + (p.startsWith('@') ? LITERAL_MIN : 1), 0)
    if (n >= LITERAL_MIN) out.set(r.id, n)
  }
  return out
}

/** 有正在談的人時，和他無關的記憶最多給幾筆。 */
export const OTHERS_WITH_FOCUS = 2

/**
 * 只留到某一份報告開始之前的共同記憶的一份 ext（重寫過去的報告時用）：until 是它開始的時刻，after 是它與排在它後面的報告（記的那一筆在報告的變更裡：
 * 同一分鐘的靠它分前後）。沒有要拿掉的就是原本那一份。不改傳進來的。
 */
export function memoriesUntil(ext: GameState['ext'], until: GameTime, after: readonly Pick<ReportDraft, 'changes'>[]): GameState['ext'] {
  const raw = ext[EXT]
  if (!isRecord(raw) || !Array.isArray(raw.memories)) return ext
  const from = toMinutes(until)
  const added = new Set(after.flatMap((r) => r.changes.flatMap((c) => (c.op === 'npcs.memory.add' && typeof c.text === 'string' ? [c.text.trim()] : []))))
  const kept = (raw.memories as Memory[]).filter((m) => toMinutes(m.at) < from || (toMinutes(m.at) === from && !added.has(m.text)))
  return kept.length === raw.memories.length ? ext : ({ ...ext, [EXT]: { ...raw, memories: kept } } as GameState['ext'])
}

/**
 * 給 AI 的共同記憶，最該給的在前（取前幾筆由配方決定，所以任何長度的前段都要平均）：
 * - 正在談的人（不在隊上的在場的人、話裡提到的人；都沒有就是 who 的第一個）和其餘的人（隊友）輪流各一筆：隊友什麼事都在場，不輪流的話會把對象的記憶擠掉。
 *   有正在談的人時，和他無關的（只有隊友參與的）最多 OTHERS_WITH_FOCUS 筆：以前補滿整份，一串都標著「對象沒參與」（L9 ⑤i）。
 * - 話裡的字和記憶對得上的（literalHits；v0.1.7 B11）最先拿，對上的組數多的在前；再來是話裡指明哪一天的（daysIn）那一天的。
 *   問的是某一件事、某一天時，日常入帳類的（ROUTINE；沒對上字的）排在同一批的後面。其餘每一邊照 8.2 節的分數；分三段（一天內、三天內、更早），拿了一筆，下一筆先拿更早的那一段，不會全是最近的事。
 * - 只收有這些人參與的（m.who）；對上字的、指明那一天的，另外收他們只是在場的（m.with）與沒記下是誰的（who 是空的：舊存檔的任務；v0.1.7）。
 * - 同一刻、同一群人的第二筆（一件事記了兩次）排到最後。
 */
export function recallForAi(k: Pick<Kernel, 'content'>, state: GameState, q: { who: readonly string[]; said?: string }): Memory[] {
  const rules = lifeRules(k).memory
  const list = readNpcs(state).memories ?? []
  const now = toMinutes(state.time)
  const ids = [...new Set(q.who)].filter((id) => id !== state.pc)
  const mentioned = mentionedIn(k, state, q.said)
  const lead = [...new Set([...ids.filter((id) => !state.party.includes(id)), ...mentioned])]
  const focus = new Set(lead.length > 0 ? lead : ids.slice(0, 1))
  const rest = new Set(ids.filter((id) => !focus.has(id)))
  const where = whereOf(state.location ?? {})
  const days = daysIn(state, q.said)
  const names = [...new Set(list.flatMap((m) => m.who))].flatMap((id) => { const n = state.actors[id]?.name ?? npcOf(k, state, id)?.name; return n ? [n] : [] }).sort((a, b) => b.length - a.length)
  const literal = literalHits(list, q.said, names, new Set(mentioned.filter((id) => !ids.includes(id) && !state.party.includes(id))))
  const queue = (who: ReadonlySet<string>, taken: ReadonlySet<Memory>): Memory[] => {
    const rows = list.map((m, i) => ({ m, i, score: scoreOf(rules, now, m, who, where), band: bandOf(now - toMinutes(m.at)), asked: days.has(m.at.day), hits: literal.get(m.id) ?? 0, routine: (literal.size > 0 || days.size > 0) && !literal.has(m.id) && (days.has(m.at.day) ? PAID : ROUTINE).test(m.text) }))
      .filter(({ m, asked, hits }) => !taken.has(m) && (m.who.some((id) => who.has(id)) || ((asked || hits > 0) && (m.who.length === 0 || m.with?.some((id) => who.has(id)) === true))))
      .sort((a, b) => Number(b.hits > 0 && b.asked) - Number(a.hits > 0 && a.asked) || b.hits - a.hits || Number(b.asked) - Number(a.asked) || Number(a.routine) - Number(b.routine) || b.score - a.score || toMinutes(b.m.at) - toMinutes(a.m.at) || b.i - a.i)
    const seen = new Set<string>()
    const first: typeof rows = []
    const again: typeof rows = []
    for (const r of rows) {
      const key = `${toMinutes(r.m.at)}|${r.m.who.join()}`
      ;(seen.has(key) ? again : first).push(r)
      seen.add(key)
    }
    const out: Memory[] = []
    let last = 2
    // 日常入帳類（不是指明那一天的）整批排在輪流的後面：輪到「更早」那一段時不讓它們插到前面
    const tail = first.filter((r) => r.routine && !r.asked)
    const queued = first.filter((r) => !tail.includes(r))
    while (queued.length > 0) {
      const at: number = queued[0]!.asked || queued[0]!.hits > 0 ? 0 : Math.max(0, queued.findIndex((r) => r.band > last))
      const r = queued.splice(at, 1)[0]!
      out.push(r.m)
      last = r.band
    }
    out.push(...tail.map((r) => r.m))
    return [...out, ...again.map((r) => r.m)]
  }
  const a = queue(focus, new Set())
  const b = queue(rest, new Set(a)).slice(0, lead.length > 0 ? OTHERS_WITH_FOCUS : undefined)
  const out: Memory[] = []
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.push(a[i]!)
    if (b[i]) out.push(b[i]!)
  }
  // 問的是某一件事、某一天：對上的（兩邊的都算）排在沒對上的前面，不讓輪流插進無關的
  const about = (m: Memory): boolean => literal.has(m.id) || (days.has(m.at.day) && !PAID.test(m.text))
  return clone([...out.filter(about), ...out.filter((m) => !about(m))])
}

/**
 * 檢索（NPC_SYSTEM 8.2 節；名冊畫面用，給 AI 的是 recallForAi）：分數 = 釘選 ＋ 共同參與人數 ＋ 同一地點 ＋ 重要程度 ＋ 時間接近（數字在規則 memory.score）；
 * 取前 limit 筆（預設 6），照時間排序。分數一樣新的先取。時間接近從現在（state.time）算；正在寫的那份報告還沒有記下來，所以不會算進去。
 */
export function recall(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'ext' | 'time'>, opts: RecallOpts = {}): Memory[] {
  const rules = lifeRules(k).memory
  const limit = opts.limit ?? rules.recall
  const list = readNpcs(state).memories ?? []
  const who = new Set(opts.who === undefined ? [] : Array.isArray(opts.who) ? opts.who : [opts.who])
  const now = toMinutes(state.time)
  const scored = list.map((m, i) => ({ m, i, score: scoreOf(rules, now, m, who, opts.where) }))
  scored.sort((a, b) => b.score - a.score || b.i - a.i)
  return clone(scored.slice(0, Math.max(0, limit)).sort((a, b) => toMinutes(a.m.at) - toMinutes(b.m.at) || a.i - b.i).map((x) => x.m))
}

// ---- 合併（8.3 節） ----

/**
 * 超過 limit 筆時合併：先把舊的日常記憶（重要程度 1、沒釘選）依同一天合併，還太多就依 bucket_days 天合併，再太多天數就加倍，直到放得下或沒有能合的；
 * 參與的人不同的不併在一起（臨時人物不算：每一位都是不同的代號）。最近 recent 筆、重要程度 2 以上、釘選的不動。
 * 合併出來的一筆標 merged（合併了幾筆）。回傳新的清單（不改傳進來的）。
 * onMerge：每合併出一筆叫一次（合併出來的那一筆、被合併的那幾筆照順序）；排等 AI 寫摘要的佇列用。
 * sizeOf：這一筆要帶幾句原本的字（自己還在等摘要的不只一句）；一筆合併最多 MEMORY_MERGE_TEXTS 句，多的另成一筆。
 */
export function compactMemories(list: Memory[], rules: MemoryRules, newId: () => string, onMerge?: (merged: Memory, members: Memory[]) => void, sizeOf: (m: Memory) => number = () => 1): Memory[] {
  if (list.length <= rules.limit) return list
  const dayOf = (m: Memory): number => Math.floor(toMinutes(m.at) / DAY)
  const whoKey = (m: Memory): string => m.who.filter((id) => m.names?.[id] === undefined).join('|')
  const pass = (items: Memory[], key: (m: Memory) => number): Memory[] => {
    const recentFrom = items.length - rules.recent
    const groups = new Map<string, number[][]>()
    items.forEach((m, i) => {
      if (i >= recentFrom || m.weight > 1 || m.pinned) return
      const g = `${key(m)}|${whoKey(m)}`
      const parts = groups.get(g) ?? []
      groups.set(g, parts)
      const last = parts[parts.length - 1]
      if (last && [...last, i].reduce((n, j) => n + sizeOf(items[j]!), 0) <= MEMORY_MERGE_TEXTS) last.push(i)
      else parts.push([i])
    })
    const replaceAt = new Map<number, Memory>()
    const drop = new Set<number>()
    for (const idx of [...groups.values()].flat()) {
      if (idx.length < 2) continue
      const members = idx.map((i) => items[i]!)
      const names = Object.assign({}, ...members.map((m) => m.names ?? {})) as Record<string, string>
      const who = [...new Set(members.flatMap((m) => m.who))].sort()
      const beside = [...new Set(members.flatMap((m) => m.with ?? []))].filter((id) => !who.includes(id)).sort()
      const count = members.reduce((n, m) => n + (m.merged ?? 1), 0)
      const last = members.reduce((a, b) => (toMinutes(b.at) >= toMinutes(a.at) ? b : a))
      const districts = new Set(members.map((m) => m.where.district))
      const merged: Memory = {
        id: newId(), at: clone(last.at), where: districts.size === 1 && members[0]!.where.district !== undefined ? { district: members[0]!.where.district } : {},
        who, text: `合併 ${count} 筆：${members[0]!.text}等`, weight: 1, merged: count,
        ...(beside.length > 0 ? { with: beside } : {}), ...(Object.keys(names).length > 0 ? { names } : {}),
      }
      for (const i of idx) drop.add(i)
      replaceAt.set(idx[idx.length - 1]!, merged)
      onMerge?.(merged, members)
    }
    if (drop.size === 0) return items
    return items.flatMap((m, i) => (replaceAt.has(i) ? [replaceAt.get(i)!] : drop.has(i) ? [] : [m]))
  }
  let out = pass(list, dayOf)
  const days = list.map(dayOf)
  const span = Math.max(...days) + 1
  for (let n = rules.bucket_days; out.length > rules.limit; n *= 2) {
    out = pass(out, (m) => Math.floor(dayOf(m) / n))
    if (n >= span) break
  }
  return out
}

// ---- 記什麼 ----

/** 這份報告的地點，寫成記憶的地點（在內海時另記子網與層）。 */
export function whereOf(loc: { district?: string; block?: string; facility?: string; subnet?: { id: string; layer: number } }): MemoryWhere {
  return {
    ...(loc.district !== undefined ? { district: loc.district } : {}), ...(loc.block !== undefined ? { block: loc.block } : {}), ...(loc.facility !== undefined ? { facility: loc.facility } : {}),
    ...(loc.subnet ? { layer: 'net' as const, subnet: loc.subnet.id, depth: loc.subnet.layer } : {}),
  }
}

/** 隊友一起做的事：戰鬥、潛入、廣播，委託的收尾（接案與入帳是主角和中間人的事）。其餘（殺價、教學、一般事件、聊天）隊友只是在旁邊，要出現在報告裡或親密度有變才算參與。 */
const withParty = (draft: ReportDraft): boolean =>
  draft.kind === 'combat' || draft.kind === 'netrun' || draft.kind === 'broadcast' || (draft.kind === 'gig' && draft.action !== undefined && !draft.action.startsWith('fixer.'))

/** 網內的事（潛入、竄網、內海的戰鬥、人在內海時做的別的事）：看報告自己與進行中的活動。 */
const NET_RUNS = ['netrun', 'face.net']
const NET_ACTS = ['dive', ...NET_RUNS]
const inNetNow = (k: Pick<Kernel, 'activity'> | undefined, state: GameState): boolean => k?.activity.active(state).some((a) => NET_ACTS.includes(a.kind)) ?? false
const netDraft = (k: Pick<Kernel, 'activity'> | undefined, state: GameState, draft: ReportDraft): boolean =>
  draft.kind === 'netrun' || draft.location.subnet !== undefined || draft.timeline.some((b) => b.layer === 'net') || inNetNow(k, state)
/** 沒有橋的人進不了內海（actor.ext.bridge 明寫 null；沒寫的當有）。 */
export const bridgeless = (state: Pick<GameState, 'actors'>, id: string): boolean => state.actors[id]?.ext.bridge === null
/** 這份草稿帶著的整局資料套上去之後的樣子（唯讀地看；潛入那一步，這一趟還寫在草稿裡）。 */
const withDraft = (state: GameState, draft: ReportDraft): GameState => {
  const own = draft.changes.flatMap((c) => (c.op === 'ext' && typeof c.key === 'string' && c.value !== undefined ? [[c.key, c.value] as const] : []))
  return own.length === 0 ? state : { ...state, ext: { ...state.ext, ...Object.fromEntries(own) } }
}
/**
 * 隊上的人沒跟進內海：沒有橋，或正在走的這一趟沒有他（委託的內海面只有有橋、有甲板的人進去）。
 * 誰進去了問檢定的標籤 net（netrun 照這一趟的人掛的），和寫正文的 staysOut（shell/ai/people.ts）同一個意思。
 */
const staysOut = (k: Pick<Kernel, 'activity' | 'stats'> | undefined, state: GameState, id: string, draft?: ReportDraft): boolean => {
  if (bridgeless(state, id)) return true
  if (!k || id === state.pc || !state.party.includes(id)) return false
  const running = (s: GameState): boolean => k.activity.active(s).some((a) => NET_RUNS.includes(a.kind))
  const at = running(state) || !draft ? state : withDraft(state, draft)
  return running(at) && !k.stats.checkTags(at, id, { attr: 'resolve', tags: [] }).includes(NET_TAG)
}
/** 隊友留在艙外：主角在內海，他沒有跟進來。 */
export const mateOutside = (k: Pick<Kernel, 'activity' | 'stats'>, state: GameState, id: string): boolean => state.party.includes(id) && inNetNow(k, state) && staysOut(k, state, id)

/** 變更裡帶著對方是誰（npc）的：認識一個人、接案與入帳的中間人。 */
const NPC_OPS = ['npcs.meet', 'fixer.take', 'fixer.settle']
const PAYOUT = 'fixer.payout'

/** 這份報告碰到的人：一起做這件事的隊友（withParty）、報告寫明的隊伍、報告裡出現而且已經有關係條目的人（含這份報告才認識的）、親密度有變的人。不含主角。網內的事不含沒跟進去的隊友（人在艙外；staysOut）。 */
export function participantsOf(state: GameState, draft: ReportDraft, k?: Pick<Kernel, 'activity' | 'stats'>): string[] {
  const seen = new Set<string>()
  const add = (v: unknown): void => {
    if (typeof v === 'string' && v) seen.add(v)
  }
  const appear = new Set<string>()
  const see = (v: unknown): void => {
    if (typeof v === 'string' && v) appear.add(v)
  }
  see(draft.actor)
  see(draft.args?.target)
  for (const b of draft.timeline) {
    see(b.actor)
    if (b.data) {
      for (const f of ['target', 'by', 'who', 'with', 'npc']) see(b.data[f])
      if (isRecord(b.data.cast)) Object.values(b.data.cast).forEach(see)
    }
  }
  for (const c of draft.changes) if (NPC_OPS.includes(c.op)) see(c.npc)
  const inNet = netDraft(k, state, draft)
  const came = (id: string): boolean => !(inNet && staysOut(k, state, id, draft))
  if (withParty(draft)) for (const id of state.party) if (came(id)) add(id)
  for (const p of draft.party) if (came(p.id)) add(p.id)
  for (const id of appear) if (knows(state, id) || draft.changes.some((c) => c.op === 'npcs.meet' && c.npc === id)) add(id)
  // 入帳那一份只記在中間人身上：一起去的人已經記在委託收尾那一筆
  if (draft.action !== PAYOUT) for (const id of affinityChanged(state, draft)) add(id)
  if (state.pc) seen.delete(state.pc)
  return [...seen].sort()
}

/** 這份報告裡親密度有變的人（變更是 meter 的 affinity）。 */
function affinityChanged(state: GameState, draft: ReportDraft): string[] {
  const out = new Set<string>()
  for (const c of draft.changes) {
    if (c.op !== 'meter' || c.kind !== AFFINITY || typeof c.key !== 'string') continue
    const was = state.meters?.[AFFINITY]?.[c.key] ?? 0
    const delta = typeof c.set === 'number' ? c.set - was : typeof c.delta === 'number' ? c.delta : 0
    if (delta !== 0) out.add(c.key)
  }
  return [...out]
}

/** 親密度的階段在這份報告裡變了（招募、關係階段改變記 2）。 */
function stageChanged(state: GameState, draft: ReportDraft): boolean {
  const now = new Map<string, number>()
  for (const c of draft.changes) {
    if (c.op !== 'meter' || c.kind !== AFFINITY || typeof c.key !== 'string') continue
    const was = now.get(c.key) ?? state.meters?.[AFFINITY]?.[c.key] ?? 0
    const next = typeof c.set === 'number' ? c.set : typeof c.delta === 'number' ? was + c.delta : was
    now.set(c.key, Math.max(-100, Math.min(100, next)))
  }
  for (const [id, v] of now) if (affinityStage(state.meters?.[AFFINITY]?.[id] ?? 0).index !== affinityStage(v).index) return true
  return false
}

const RESULTS_NOT_FINAL = ['step']
/** 戰鬥的收尾是 battle.end；最後一個行動那一份（battle.step，結果已經是勝敗）不另記，不然一場記兩筆。 */
const BATTLE_MID = ['battle.start', 'battle.step']
/** 成人場景的開場與每一步：收尾（scene.end）那一份才記，不然一場記好幾筆（長局 L4-①）。 */
const SCENE_MID = ['scene.start', 'scene.act', 'scene.next']
/** 只是打開、先放著、選要不要看：還沒有發生什麼事，不記（做完的那一份會記）。defeat.view 帶著戰敗事件的開頭時（result 是 defeat）照記。 */
const JUST_OPENED = ['quest.open', 'quest.leave', 'quest.skip', 'defeat.skip']

/** 任務線的大場面：走到結局、規則列的任務點（big_nodes，例：第一場公演）、親密度一次變很多的任務點。 */
function bigQuest(rules: MemoryRules, state: GameState, draft: ReportDraft): boolean {
  if (draft.timeline.some((b) => b.tag === 'quest.end')) return true
  const node = draft.timeline.find((b) => b.tag === 'quest.node')
  if (!node) return false
  if (rules.big_nodes.includes(`${String(node.data?.quest)}:${String(node.data?.node)}`)) return true
  return draft.changes.some((c) => c.op === 'meter' && c.kind === AFFINITY && typeof c.key === 'string'
    && Math.abs(typeof c.set === 'number' ? c.set - (state.meters?.[AFFINITY]?.[c.key] ?? 0) : typeof c.delta === 'number' ? c.delta : 0) >= rules.big_affinity)
}

/**
 * 8.1 節那張表：這份報告記不記、重要程度幾（0 是不記）。
 * gig 接案 1、收尾 2（倒下、背刺 3）；combat 結束 1（戰敗、主角倒下 2，隊友倒下 3）；netrun 1（被扣線、流竄 AI 2）；social 1（招募、離隊、關係階段改變 2；成人場景的開場與中間步驟不記，除非關係階段改變）；
 * action 有檢定才記 1（關係階段改變 2；大成功、大失敗不另外加：問一句話也會擲出來）；event 的結果 1（只是打開、先放著的不記；任務點做完、招募、關係階段改變 2；任務線的大場面 3）；
 * broadcast 直播與節目收尾 1、輿論戰 2，其餘（發影片）有隊外認識的人才記 2；deal 談判才記 1；downtime 夥伴變動、帳單出事 2。
 */
export function importanceOf(k: Pick<Kernel, 'content'>, state: GameState, draft: ReportDraft, participants: string[]): 0 | 1 | 2 | 3 {
  const rules = lifeRules(k).memory
  const action = draft.action
  const result = draft.outcome.result
  const tags = draft.timeline.map((b) => b.tag).filter((t): t is string => typeof t === 'string')
  switch (draft.kind) {
    case 'gig':
      if (!matches(action, rules.gig_actions)) return 0
      if (action === 'fixer.accept') return 1
      if (action === PAYOUT && participants.length === 0) return 0
      return tags.some((t) => rules.gig_bad_tags.includes(t)) ? 3 : 2
    case 'combat':
      if (RESULTS_NOT_FINAL.includes(result) || (action !== undefined && BATTLE_MID.includes(action))) return 0
      if (draft.timeline.some((b) => b.tag === 'down' && b.data?.side === 'ally' && isText(b.actor) && b.actor !== state.pc && participants.includes(b.actor))) return 3
      return result === 'lose' || draft.timeline.some((b) => b.tag === 'down' && b.data?.side === 'ally') ? 2 : 1
    case 'netrun':
      return rules.netrun_bad.includes(result) || tags.some((t) => rules.netrun_bad.includes(t)) ? 2 : 1
    case 'social':
      if (action !== undefined && SCENE_MID.includes(action) && !stageChanged(state, draft)) return 0
      return matches(action, rules.social_up) || draft.changes.some((c) => c.op === 'roster.join' || c.op === 'roster.leave') || stageChanged(state, draft) ? 2 : 1
    case 'action': {
      if (!draft.timeline.some((b) => b.roll)) return 0
      return stageChanged(state, draft) ? 2 : 1
    }
    case 'event':
      if (action === 'event.open' || action === 'event.choose') return 0
      if ((action !== undefined && JUST_OPENED.includes(action)) || (action === 'defeat.view' && result === 'view')) return 0
      if (bigQuest(rules, state, draft)) return 3
      return tags.includes('quest.node') || draft.changes.some((c) => c.op === 'roster.join' || c.op === 'roster.leave') || stageChanged(state, draft) ? 2 : 1
    case 'broadcast':
      if (matches(action, rules.broadcast_shared)) return participants.length === 0 ? 0 : action === 'opinion.end' ? 2 : 1
      return participants.some((id) => !state.party.includes(id)) ? 2 : 0
    case 'deal':
      return matches(action, rules.deal_actions) ? 1 : 0
    case 'downtime':
      return matches(action, rules.downtime_actions) || (action !== undefined && action.startsWith(rules.bill_prefix) && rules.bill_bad.includes(result)) ? 2 : 0
    default:
      return 0
  }
}

const clip = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

/** 簡述：報告的摘要（沒有就用第一拍的字、再沒有就是行動的名字），不帶擲骰的數字「（骰 8，合計 13，對 DC 16）」。 */
function summaryOf(draft: ReportDraft, max: number): string {
  const text = (draft.outcome.summary || draft.timeline.find((b) => b.text)?.text || draft.action || '').replace(/（骰 [^（）]*）/g, '').trim()
  return clip(plainMemory(text) || '（沒有紀錄）', max)
}

// ---- 任務與事件的記憶：是誰的事、哪一件（v0.1.7 F15） ----

/** 個人線（內容 quest 的 line）：這條線就是起點那個人的事。 */
const OWN_LINES: readonly unknown[] = ['bond', 'partner']
interface QuestStep { title: string; node?: string; owners: string[] }

/** 這份報告寫的任務線與任務點（只讀內容，不 import quest；和 index.ts 的 questOfNpc 一樣）；owners 是這條線的本人：個人線的起點、線的名字寫著的人（「雷「…」」「雷 × 奈奈：…」）。 */
function questStepOf(k: Pick<Kernel, 'content'>, state: GameState, draft: ReportDraft): QuestStep | undefined {
  if (!k.content.hasKind('quest')) return undefined
  for (const b of draft.timeline) {
    if (!isRecord(b.data) || !isText(b.data.quest) || !(b.tag?.startsWith('quest.') ?? false)) continue
    const q = k.content.get('quest', b.data.quest) as { title?: unknown; line?: unknown; start?: unknown; nodes?: unknown } | undefined
    if (!q || !isText(q.title)) continue
    const start = isRecord(q.start) ? q.start : {}
    const named = q.title.split(/[「：:]/)[0]!.split(/\s*[×、]\s*/).map((x) => x.trim()).filter((x) => x !== '')
    const nameOf = (id: string): string | undefined => state.actors[id]?.name ?? npcOf(k, state, id)?.name
    const node = Array.isArray(q.nodes) ? q.nodes.find((n): n is Record<string, unknown> => isRecord(n) && n.id === (b.data as Record<string, unknown>).node) : undefined
    return {
      title: q.title, ...(isText(node?.title) && !node.title.includes('$') ? { node: node.title } : {}),
      owners: [...(OWN_LINES.includes(q.line) && isText(start.npc) ? [start.npc] : []), ...Object.keys(readNpcs(state).rel ?? {}).filter((id) => { const n = nameOf(id); return n !== undefined && named.includes(n) })],
    }
  }
  return undefined
}

/** 這一步的對象（掛點 relate.cast 的回答，和算關係同一份：任務點的人、事件登場的人）。 */
function castOf(k: Kernel, state: GameState, draft: ReportDraft): string[] {
  const event = draft.action?.startsWith('event.') === true
  // 事件的回答看現在開著的那一件（director 只認選選項那一步）；任務的看這一份草稿
  const answers = k.hooks.run('relate.cast', event ? { state, action: 'event.choose' } : { state, action: draft.action ?? '', draft: clone(draft) })
  return answers.flatMap(({ result }) => (Array.isArray(result) ? result.filter(isText) : []))
}

/** 這份報告要加上去的記憶變更（沒有就是空的）。 */
export function memoryChanges(k: Kernel, state: GameState, draft: ReportDraft): Change[] {
  if (draft.retracted === true) return []
  // 記憶被抹掉的（outcome.amnesia：人偶晶片那一班、amnesia 的場景）：共同記憶不記（M4-followups-2 第 7 項）
  if (draft.outcome.amnesia === true) return []
  if (draft.action !== undefined && SKIP_PREFIX.some((p) => draft.action === p || draft.action!.startsWith(`${p}.`))) return []
  const adds = draft.changes.filter((c) => c.op === 'npcs.memory.add')
  const who = participantsOf(state, draft, k)
  const weight = importanceOf(k, state, draft, who)
  if (adds.length > 0) {
    // 事件自己用 memory 效果指定的照指定；AI 算關係寫的那幾句（auto）重要程度由程式照這份報告定，不是 AI 定
    const auto = adds.filter((c) => c.auto === true).map((c) => String(c.text).trim())
    return auto.length > 0 && weight > 1 ? [{ op: 'npcs.memory.weigh', texts: auto, weight }] : []
  }
  if (weight === 0) return []
  const rules = lifeRules(k).memory
  // 發影片這類 broadcast 記在那個人身上：只留隊外認識的人；直播、節目、輿論戰的收尾隊友也算
  const people = draft.kind === 'broadcast' && !matches(draft.action, rules.broadcast_shared) ? who.filter((id) => !state.party.includes(id)) : [...who]
  let text = summaryOf(draft, rules.text_max)
  let beside = draft.action === PAYOUT ? [...state.party] : []
  if (draft.kind === 'event') {
    // 任務與事件（v0.1.7 F15）：是對象與線的本人的事；隊友只是在旁邊（ADR 0138），記在 with。以前兩個都沒記，之後怎麼問都選不到
    const step = questStepOf(k, state, draft)
    const met = (id: string): boolean => knows(state, id) || draft.changes.some((c) => c.op === 'npcs.meet' && c.npc === id)
    people.push(...[...new Set([...castOf(k, state, draft), ...(step?.owners ?? [])])].filter((id) => id !== state.pc && !people.includes(id) && met(id)))
    people.sort()
    beside = state.party.filter((id) => id !== state.pc && !people.includes(id) && !(netDraft(k, state, draft) && staysOut(k, state, id, draft)))
    // 看不出是哪一件事的（結果只有「預付四成。」）：補上任務點與線的名字
    if (step && !text.includes(step.node ?? step.title)) text = clip(`${step.node ? `${step.node}（${step.title}）` : step.title}：${text}`, rules.text_max)
  }
  // 入帳只記在中間人身上（participantsOf），一起做的隊友另外記著，不會被寫成沒參與
  return [{ op: 'npcs.memory.add', where: whereOf(draft.location), who: people, text, weight, ...(beside.length > 0 ? { with: beside } : {}) }]
}

// ---- 玩家的操作（報告 npc.memory） ----

const memoryDraft = (state: GameState, text: string, changes: Change[], result: string): ReportDraft => ({
  kind: 'social', action: 'npc.memory', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
  timeline: [{ layer: 'meat', text, tag: 'npc.memory' }], changes, outcome: { result, summary: text },
})

export interface RememberInput {
  text: string
  weight?: 1 | 2 | 3
  who?: string[]
  where?: MemoryWhere
  pinned?: boolean
}

function needMemory(state: GameState, id: string): Memory {
  const m = (readNpcs(state).memories ?? []).find((x) => x.id === id)
  if (!m) throw new ActionBlocked('找不到這一筆記憶。')
  return m
}

/** 手動加一筆記憶（地點預設是現在這裡、時間是現在）。文字是空的、星等不是 1～3 丟 ActionBlocked。 */
export function remember(k: Kernel, state: GameState, input: RememberInput): ReportDraft {
  const rules = lifeRules(k).memory
  if (!isText(input.text)) throw new ActionBlocked('要寫下這筆記憶的內容。')
  if (input.weight !== undefined && !isWeight(input.weight)) throw new ActionBlocked('重要程度只有 1（日常）、2（重要）、3（難忘）。')
  const text = clip(input.text.trim(), rules.text_max)
  const change: Change = {
    op: 'npcs.memory.add', where: input.where ?? whereOf(state.location), who: [...new Set(input.who ?? [])].sort(), text, weight: input.weight ?? 2,
    ...(input.pinned ? { pinned: true } : {}),
  }
  return memoryDraft(state, `記下了：${text}`, [change], 'added')
}

export interface MemoryPatch {
  text?: string
  weight?: 1 | 2 | 3
  pinned?: boolean
}

/** 改寫一筆記憶的內容、調星等、釘選或取消釘選。 */
export function editMemory(k: Kernel, state: GameState, id: string, patch: MemoryPatch): ReportDraft {
  const m = needMemory(state, id)
  if (patch.text !== undefined && !isText(patch.text)) throw new ActionBlocked('改寫的內容不能是空的。')
  if (patch.weight !== undefined && !isWeight(patch.weight)) throw new ActionBlocked('重要程度只有 1（日常）、2（重要）、3（難忘）。')
  if (Object.keys(patch).length === 0) throw new ActionBlocked('沒有要改的地方。')
  const rules = lifeRules(k).memory
  const body: Record<string, unknown> = {}
  if (patch.text !== undefined) body.text = clip(patch.text.trim(), rules.text_max)
  if (patch.weight !== undefined) body.weight = patch.weight
  if (patch.pinned !== undefined) body.pinned = patch.pinned
  const what = patch.pinned === undefined || Object.keys(patch).length > 1 ? '改了一筆記憶' : patch.pinned ? '釘選了一筆記憶' : '取消釘選一筆記憶'
  return memoryDraft(state, `${what}：${clip(m.text, 40)}`, [{ op: 'npcs.memory.edit', id, ...body }], 'edited')
}

/** 釘選（或取消釘選）一筆記憶。 */
export const pinMemory = (k: Kernel, state: GameState, id: string, on = true): ReportDraft => editMemory(k, state, id, { pinned: on })

/** 刪掉一筆記憶。 */
export function forgetMemory(_k: Kernel, state: GameState, id: string): ReportDraft {
  const m = needMemory(state, id)
  return memoryDraft(state, `忘掉了一筆記憶：${clip(m.text, 40)}`, [{ op: 'npcs.memory.delete', id }], 'deleted')
}

// ---- 變更、效果、掛鉤 ----

const sortedUnique = (ids: unknown): string[] => [...new Set((Array.isArray(ids) ? ids : []).filter(isText))].sort()
/** 換掉等摘要的佇列（空的就拿掉這個欄位）。 */
function setMerges(s: { merges?: MemoryMerge[] }, list: MemoryMerge[]): void {
  if (list.length > 0) s.merges = list
  else delete s.merges
}

export function registerMemory(k: Kernel): void {
  const problemsOfWhere = (w: unknown): string[] => {
    if (w === undefined) return []
    if (!isRecord(w)) return ['where 要是 { district?, block?, facility?, layer?, subnet?, depth? }']
    const p: string[] = []
    for (const f of ['district', 'block', 'facility', 'subnet']) if (w[f] !== undefined && !isText(w[f])) p.push(`where.${f} 要是 id`)
    if (w.layer !== undefined && w.layer !== 'net') p.push('where.layer 只能是 net')
    if (w.depth !== undefined && !(isSafeInt(w.depth) && w.depth >= 0)) p.push('where.depth 要是 0 以上的整數')
    return p
  }
  const textProblems = (t: unknown, max = 1000): string[] => (isText(t) && t.length <= max ? [] : [`text 要是 1～${max} 字的字串`])

  // 加一筆：時間是套用時的現在（沒給 at）；超過上限時在這一刻合併
  k.changes.register<Change & { where?: MemoryWhere; who?: string[]; text: string; weight?: number; pinned?: boolean; at?: GameTime; with?: string[] }>({
    op: 'npcs.memory.add', owner: OWNER,
    validate: (_s, c) => [
      ...textProblems(c.text), ...problemsOfWhere(c.where),
      ...(c.weight === undefined || isWeight(c.weight) ? [] : [`weight 要是 ${WEIGHTS.join('、')}`]),
      ...(c.who === undefined || (Array.isArray(c.who) && c.who.every(isText)) ? [] : ['who 要是 id 的陣列']),
      ...(c.with === undefined || (Array.isArray(c.with) && c.with.every(isText)) ? [] : ['with 要是 id 的陣列']),
      ...(c.pinned === undefined || typeof c.pinned === 'boolean' ? [] : ['pinned 要是 true 或 false']),
      ...(c.at === undefined || isValidTime(c.at) ? [] : ['at 要是時間']),
    ],
    apply(state, c) {
      const s = ensureNpcs(state)
      const seq = (): string => `m${(s.memSeq = (s.memSeq ?? 0) + 1)}`
      const list = [...(s.memories ?? [])]
      const who = sortedUnique(c.who)
      const beside = sortedUnique(c.with).filter((id) => !who.includes(id) && id !== state.pc)
      const names = Object.fromEntries(who.filter((id) => isTemp(state, id)).map((id) => [id, state.actors[id]!.name]))
      list.push({
        id: seq(), at: clone(c.at ?? state.time), where: clone(c.where ?? {}), who, text: c.text.trim(), weight: c.weight === undefined ? 1 : (c.weight as 1 | 2 | 3),
        ...(c.pinned ? { pinned: true as const } : {}), ...(beside.length > 0 ? { with: beside } : {}), ...(Object.keys(names).length > 0 ? { names } : {}),
      })
      // 合併出來的排進等 AI 寫摘要的佇列：被合併的那一筆自己也在等的話，換成它原本的那幾句（它不在了）
      const queue = [...(s.merges ?? [])]
      s.memories = compactMemories(list, lifeRules(k).memory, seq, (merged, members) => {
        const texts: string[] = []
        for (const m of members) {
          const at = queue.findIndex((q) => q.id === m.id)
          if (at >= 0) texts.push(...queue.splice(at, 1)[0]!.texts)
          else texts.push(m.text)
        }
        queue.push({ id: merged.id, texts, who: [...merged.who] })
      }, (m) => queue.find((q) => q.id === m.id)?.texts.length ?? 1)
      while (queue.length > 1 && queue.reduce((n, q) => n + q.texts.length, 0) > MEMORY_MERGE_WAIT) queue.shift()
      setMerges(s, queue)
    },
  })

  // AI 寫的那幾句的重要程度（memoryChanges）：同一份報告剛加的，從後面找同樣的字，只往上調
  k.changes.register<Change & { texts: string[]; weight: number }>({
    op: 'npcs.memory.weigh', owner: OWNER,
    validate: (_s, c) => [...(isWeight(c.weight) ? [] : ['weight 要是 1、2、3']), ...(Array.isArray(c.texts) && c.texts.every(isText) ? [] : ['texts 要是字串的陣列'])],
    apply(state, c) {
      const list = ensureNpcs(state).memories ?? []
      for (const text of c.texts) {
        const m = [...list].reverse().find((x) => x.text === text)
        if (m && m.weight < c.weight) m.weight = c.weight as 1 | 2 | 3
      }
    },
  })

  // 改寫、調星等、釘選
  k.changes.register<Change & { id: string; text?: string; weight?: number; pinned?: boolean }>({
    op: 'npcs.memory.edit', owner: OWNER,
    validate: (state, c) => [
      ...(isText(c.id) && (readNpcs(state).memories ?? []).some((m) => m.id === c.id) ? [] : [`找不到記憶 ${String(c.id)}`]),
      ...(c.text === undefined ? [] : textProblems(c.text)),
      ...(c.weight === undefined || isWeight(c.weight) ? [] : [`weight 要是 ${WEIGHTS.join('、')}`]),
      ...(c.pinned === undefined || typeof c.pinned === 'boolean' ? [] : ['pinned 要是 true 或 false']),
    ],
    apply(state, c) {
      const s = ensureNpcs(state)
      const m = s.memories!.find((x) => x.id === c.id)!
      // 玩家改寫了：這一筆不再等 AI 的摘要（玩家寫的優先）
      if (c.text !== undefined) setMerges(s, (s.merges ?? []).filter((q) => q.id !== c.id))
      if (c.text !== undefined) m.text = c.text.trim()
      if (c.weight !== undefined) m.weight = c.weight as 1 | 2 | 3
      if (c.pinned === true) m.pinned = true
      else if (c.pinned === false) delete m.pinned
    },
  })

  k.changes.register<Change & { id: string }>({
    op: 'npcs.memory.delete', owner: OWNER,
    validate: (state, c) => (isText(c.id) && (readNpcs(state).memories ?? []).some((m) => m.id === c.id) ? [] : [`找不到記憶 ${String(c.id)}`]),
    apply(state, c) {
      const s = ensureNpcs(state)
      s.memories = s.memories!.filter((m) => m.id !== c.id)
      if (s.memories.length === 0) delete s.memories
      setMerges(s, (s.merges ?? []).filter((q) => q.id !== c.id))
    },
  })

  // 合併的摘要（填表 memory_merge 寫回；M7-log-memory）：AI 寫的一句原樣換掉程式的字，這一筆不再等。只收還在等的那幾筆
  k.changes.register<Change & { id: string; text: string }>({
    op: 'npcs.memory.summary', owner: OWNER,
    validate: (state, c) => {
      const s = readNpcs(state)
      return [
        ...(isText(c.id) && (s.memories ?? []).some((m) => m.id === c.id) && (s.merges ?? []).some((q) => q.id === c.id) ? [] : [`記憶 ${String(c.id)} 不在等摘要`]),
        ...(typeof c.text === 'string' && c.text.length > 0 && c.text.length <= 1000 ? [] : ['text 要是 1～1000 字的字串']),
      ]
    },
    apply(state, c) {
      const s = ensureNpcs(state)
      s.memories!.find((m) => m.id === c.id)!.text = c.text
      setMerges(s, (s.merges ?? []).filter((q) => q.id !== c.id))
    },
  })

  // 回到快照（rewind.keep）：記憶與等摘要的佇列跟著狀態回去，只有流水號接著往下走（和報告的流水號一樣）——
  // 編號重複的話，還在等 AI 的合併摘要回來時會寫到回去之後另一筆同編號的合併上
  k.changes.register<Change & { seq: number }>({
    op: 'npcs.memory.keep', owner: OWNER,
    validate: (_s, c) => (isSafeInt(c.seq) && c.seq > 0 ? [] : ['seq 要是 1 以上的整數']),
    apply(state, c) {
      const s = ensureNpcs(state)
      s.memSeq = Math.max(s.memSeq ?? 0, c.seq)
    },
  })

  // 效果 memory：事件指定的一筆（EVENTS 2.4 節）
  interface MemoryEffect extends Effect { text: string; weight?: number; who?: string[]; pinned?: boolean }
  k.effects.register<MemoryEffect>({
    kind: 'memory', owner: OWNER,
    guide: { name: '記憶', fields: { text: '一句話的記憶（必填，200 字以內）', weight: '1 日常、2 重要、3 難忘（選填，預設 2）', who: '參與的人的 id 陣列（選填）', pinned: 'true 或 false（選填）' } },
    validate: (raw) => [
      ...textProblems(raw.text, 200),
      ...(raw.weight === undefined || isWeight(raw.weight) ? [] : ['weight 要是 1（日常）、2（重要）、3（難忘）']),
      ...(raw.who === undefined || (Array.isArray(raw.who) && raw.who.every(isText)) ? [] : ['who 要是人的 id 的陣列']),
      ...(raw.pinned === undefined || typeof raw.pinned === 'boolean' ? [] : ['pinned 要是 true 或 false']),
    ],
    // 參與人查不到的整筆拿掉並提醒（引用的 id 要存在，四條路都一樣；B035）：角色、這一局的 NPC（生成的或內容的）都算
    clamp(e, ctx) {
      const ghosts = sortedUnique(e.who).filter((id) => id !== ctx.state.pc && !Object.hasOwn(ctx.state.actors, id) && !npcOf(k, ctx.state, id))
      return ghosts.length === 0 ? { effect: e } : { effect: null, note: { from: ghosts.join('、'), to: null, limit: 'memory', notice: '查不到參與的人，這件事沒有記下來。' } }
    },
    toChanges: (e, ctx): Change[] => [{
      op: 'npcs.memory.add', where: whereOf(ctx.state.location), who: sortedUnique(e.who), text: e.text.trim(), weight: e.weight ?? 2, ...(e.pinned ? { pinned: true } : {}),
    }],
    describe: (e) => `記下了一件事：${e.text.trim()}`,
  })

  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    const changes = memoryChanges(k, state, draft)
    // 這一份加了記憶、加完會超過上限（會合併）：宣告合併的摘要的填表代辦（AI 關著、沒有合併出東西，外殼那一邊就略過）
    const adds = [...draft.changes, ...changes].filter((c) => c.op === 'npcs.memory.add').length
    const merging = adds > 0 && (readNpcs(state).memories?.length ?? 0) + adds > lifeRules(k).memory.limit
    // 這一份是寫回摘要的：佇列裡還有沒寫到的，接著再問下一批（每一份至少寫回一筆，一定會停）
    const wrote = draft.changes.filter((c) => c.op === 'npcs.memory.summary').length
    const more = wrote > 0 && (readNpcs(state).merges?.length ?? 0) > wrote
    if (!merging && !more) return changes.length > 0 ? changes : undefined
    return { changes, forms: [{ form: MERGE_FORM, ref: MERGE_REF }] }
  })

  k.hooks.on('rewind.keep', OWNER, ({ current, restored }) => {
    const seq = readNpcs(current).memSeq ?? 0
    return seq > (readNpcs(restored).memSeq ?? 0) ? [{ op: 'npcs.memory.keep', seq }] : undefined
  })
}
