// 回答掛點 ai.lore（PROMPTS 9.3～9.6；dev/work/M7-core-prompts.md「給第 22 張」）：每一個條目在這一份請求裡是什麼狀態。
// 只讀狀態：嚴格模式下掛鉤改了狀態會被抓。同一份輸入同一個答案（預覽與試跑才對得上）。
//
// 一個條目的判斷順序（先成立的先算）：
//   1. 條目限定了任務（tasks）而這個請求不是那些任務 → 不回（對這個任務它不存在）
//   2. 停用（mode off 或 disable）→ off
//   3. 這個任務的世界書設定沒收這種方式（taskLore.modes）→ idle
//   4. 題材（topics）有被內容篩選關掉的 → filtered
//   5. 揭露條件（gate：旗標都要有、主角沉溺到下限）沒達到 → gated
//   6. 成人的條目、這一份請求不是成人路由 → adult
//   7. 這場的對象（q.cast）與隊友（q.mates）自己的條目 → 觸發，不必中關鍵字與次關鍵字；其餘看方式：constant → 常駐；keyword → 比對文字命中 key（有 keysecondary 的還要命中其中一個）；district → 所在的區在 districts；
//      layer → 現在在網內（有子網）對 net，不在對 meat。沒中的是 idle
//   8. 會送的（常駐、觸發）再過預算（9.6），超出的是 over_budget
// 預算：常駐 2,000、依區＋依層 1,000、關鍵字 3,000（常駐→依區依層→關鍵字依序再受合計 min(q.budget, taskLore.maxChars) 限制，q.budget 預設 6,000；M7-context-features，暫定）；
// 成人的常駐 2,000 另計（只在成人路由才有，不算進合計）。每一組都照 order 再照 uid 排，保留前面的（關鍵字不再先照命中次數）；
// 對象（v0.1.7 B1）：q.cast 的人自己的條目最先拿預算（照 cast 的順序，在常駐之前；算在關鍵字的 3,000 與合計裡）、送全文；
//   全文放不下時整段整段放到放得下為止，並替後面每一位對象留下短版的位置，所以三位以上時每一位都在。
// 人物的短版（v0.1.7 決定 18）：不是對象的人（隊友、只被提到名字的人）自己的條目送短版：條目寫了 brief 用它，沒寫取第一段（autoBrief）。玩家匯入的條目一樣，只看名字對不對得上。
// 黏著：q.keep 裡的條目（這個場景已經送過的）過了 1～6 步就算 triggered，排在自己那一組的最前面（照 keep 的順序；不管這一次有沒有命中，請求的前段才不變）。
//   只有這一次沒提到的人物例外（v0.1.7 B1）：排最後，預算夠就留著，不夠就先拿掉。
// 超出就是超出：後面的不再塞，也不挑小的補（「依 order 保留前面的」）。預算照實際送的字算（短版時是短版的字數）。
// q.off（這個任務的世界書關著）：每一條都回 idle（只有預覽 explain 才會問；外殼也會把關著時的回答都當 idle）。
// q.form === 'brief'：先套變體（9.5），生效的變體有 brief 用它，否則用條目的 brief，都沒有就送全文。
// q.explain 是 false 時只回 constant 與 triggered（其餘只給 AI 工坊的預覽看）。
//
// 變體（9.5）：flags 全部符合時第一個符合的生效；旗標讀 state.flags（`world:` 開頭的也是 state.flags 的鍵，例：`world:old_harbor_lockdown`）；
// `filter:no_<題材>` 是虛擬旗標，內容篩選關掉那個題材時成立。content 換整段，replace 換幾句（換的是 content 或變體換過之後的字）。

import type { GameState, Kernel, LoreHit, LoreQuery, LoreStatus } from '../../core'
import { flagHolds as coreFlagHolds, gateHolds } from '../../core'
import { CAPS, KIND, applyOverrides, readTaskLore } from './model'
import type { LoreEntry } from './model'
import { foldZh } from './zh'

/** 變體與揭露條件的旗標現在成不成立（轉接核心 core/rules/reveal.ts 的 flagHolds；行為不變）。 */
export const flagHolds = (state: GameState, flag: string): boolean => coreFlagHolds(state, flag)

/** 條目要送的字：套上第一個符合的變體；form 是 brief 時，生效的變體有 brief 用它，否則用條目的 brief，都沒有就是（套過變體的）全文。 */
export function textOf(state: GameState, e: LoreEntry, form: 'full' | 'brief' = 'full'): string {
  const v = e.variants.find((x) => x.flags.every((f) => flagHolds(state, f)))
  if (form === 'brief') {
    const brief = (v?.brief ?? e.brief ?? '').trim()
    if (brief !== '') return brief
  }
  let text = v?.content ?? e.content
  for (const [from, to] of v?.replace ?? []) text = text.split(from).join(to)
  return text.trim()
}

/** 自動短版的字數（v0.1.7 決定 18）：第一段，約這麼多字。 */
export const AUTO_BRIEF = 350
/** 第一段比這個短（例：匯入的條目第一行只有標題）時接著放下一段。 */
const AUTO_BRIEF_MIN = 90
const SENTENCE_END = /[。！？!?.](?=[」』”’）)\s]*)/gu

/** 一段字截到 max 以內最後一個句尾；沒有句尾就硬截。 */
function cutSentence(text: string, max: number): string {
  if (text.length <= max) return text
  const head = text.slice(0, max)
  let end = -1
  for (const m of head.matchAll(SENTENCE_END)) end = m.index + 1
  return (end > 0 ? head.slice(0, end) : head).trimEnd()
}

/** 整段整段放到 max 字以內；第一段就放不下時截到句尾。 */
function fitParagraphs(text: string, max: number): string {
  if (text.length <= max) return text
  const out: string[] = []
  let used = 0
  for (const p of text.split('\n')) {
    if (p.trim() === '') continue
    if (used + p.length + (out.length > 0 ? 1 : 0) > max) break
    out.push(p)
    used += p.length + (out.length > 1 ? 1 : 0)
  }
  return out.length > 0 ? out.join('\n') : cutSentence(text, max)
}

/** 沒寫短版的條目自動取的短版：整條本來就不長就是整條，不然是第一段（約 AUTO_BRIEF 字，截在句尾）。字原樣，只取前面。 */
export function autoBrief(text: string): string {
  if (text.length <= AUTO_BRIEF) return text
  const paras = text.split('\n').map((p) => p.trimEnd()).filter((p) => p.trim() !== '')
  let out = ''
  for (const p of paras) {
    if (out.length >= AUTO_BRIEF_MIN) break
    const next = out === '' ? p : `${out}\n${p}`
    if (next.length > AUTO_BRIEF) return cutSentence(next, AUTO_BRIEF)
    out = next
  }
  return out
}

/** 一個人的條目要送的短版：寫了 brief 用它，沒有就自動取（autoBrief）。 */
function personBrief(state: GameState, e: LoreEntry): string {
  const v = e.variants.find((x) => x.flags.every((f) => flagHolds(state, f)))
  const written = (v?.brief ?? e.brief ?? '').trim()
  return written !== '' ? written : autoBrief(textOf(state, e))
}

const nameParts = (name: string): string[] => [name, ...name.split(/[・·\s]+/u).filter((x) => [...x].length >= 2)].map((x) => foldZh(x.trim())).filter((x) => x !== '')
const PERSON_KINDS = ['npc', 'rogue_ai'] as const

/** 認得的人的名字（折過的全名與「・」隔開的每一段）→ id：角色、固定 NPC、流竄 AI；主角不算。 */
function peopleByName(k: Kernel, state: GameState): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  const see = (id: string, name: unknown): void => {
    if (id === state.pc || typeof name !== 'string') return
    for (const n of nameParts(name)) out.set(n, (out.get(n) ?? new Set<string>()).add(id))
  }
  for (const [id, a] of Object.entries(state.actors ?? {})) see(id, a.name)
  for (const kind of PERSON_KINDS) if (k.content.hasKind(kind)) for (const e of k.content.list<{ id: string; name?: unknown }>(kind)) see(e.id, e.name)
  return out
}

/** 這個條目寫的是誰（可能同名兩個 id）：第一個關鍵字是他的名字，或別的關鍵字是他的名字而且條目的標題也寫著。提到他的條目（例：市警提到隊長）不算。 */
function ownersOf(e: LoreEntry, people: ReadonlyMap<string, ReadonlySet<string>>): string[] {
  const title = foldZh(e.name)
  return [...new Set(e.key.flatMap((key, i) => { const n = foldZh(key); return i === 0 || title.includes(n) ? [...(people.get(n) ?? [])] : [] }))]
}

/** 這個條目限定的任務（tasks）收不收這個請求。空的是全部；`任務:槽` 對文字槽（text:槽）與判讀（intent:槽）也算。 */
export function taskAllowed(e: LoreEntry, task: string, target: string): boolean {
  if (e.tasks.length === 0) return true
  return e.tasks.some((t) => {
    if (t === task || t === target) return true
    const i = t.indexOf(':')
    if (i < 0) return false
    const head = t.slice(0, i), slot = t.slice(i + 1)
    return head === task && (target === `text:${slot}` || target === `intent:${slot}`)
  })
}

const LATIN = /[\p{Script=Latin}\p{Nd}_]/u
/** 關鍵字的頭尾是英文字母或數字時，那一頭要是字的邊界（Min 不算中了 minutes）；中文的字沒有邊界，照子字串算。 */
const countIn = (hay: string, needle: string): number => {
  if (needle === '') return 0
  const head = LATIN.test(needle[0]!), tail = LATIN.test(needle[needle.length - 1]!)
  let n = 0
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) {
    if (head && i > 0 && LATIN.test(hay[i - 1]!)) continue
    if (tail && LATIN.test(hay[i + needle.length] ?? '')) continue
    n++
  }
  return n
}

/** 比對文字（已經折成比對的樣子）命中這個條目幾次；0 是沒中。 */
function hitsOf(scan: string, e: LoreEntry): number {
  const n = e.key.reduce((sum, k) => sum + countIn(scan, foldZh(k)), 0)
  if (n === 0) return 0
  if (e.keysecondary.length > 0 && !e.keysecondary.some((k) => countIn(scan, foldZh(k)) > 0)) return 0
  return n
}

type Group = 'constant' | 'adult' | 'region' | 'keyword'
/** rank：同一組裡的先後（0 黏著的、1 隊友、2 新命中的、3 送過但這一次沒提到的人物）；cast 是對象的順位（不是對象的沒有） */
interface Live { e: LoreEntry; group: Group; text: string; kept: number; rank: number; cast?: number }

export function answerLore(k: Kernel, q: LoreQuery): LoreHit[] {
  const { state } = q
  const taskLore = readTaskLore(q.taskLore)
  const raws = k.content.list(KIND) as unknown as Array<Record<string, unknown>>
  const entries = applyOverrides(raws, q.overrides).sort((a, b) => a.order - b.order || a.uid - b.uid || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const scan = foldZh(q.scan)
  const inNet = state.location.subnet !== undefined
  const form = q.form ?? 'full'
  // 黏著：這個場景已經送過的觸發條目（照 keep 的順序）；沒有就是空的
  const keepAt = new Map<string, number>((q.keep ?? []).map((id, i) => [id, i]))
  // 這場的對象與隊友（v0.1.7 B1、決定 18）
  const castAt = new Map<string, number>((q.cast ?? []).filter((id) => id !== state.pc).map((id, i) => [id, i]))
  const mates = new Set((q.mates ?? []).filter((id) => id !== state.pc && !castAt.has(id)))
  const people = q.off ? new Map<string, Set<string>>() : peopleByName(k, state)
  const out: LoreHit[] = []
  const live: Live[] = []

  const hit = (e: LoreEntry, status: LoreStatus, text = ''): void => {
    out.push({ id: e.id, name: e.name, text, status, ...(e.adult ? { adult: true } : {}) })
  }
  const skip = (e: LoreEntry, status: LoreStatus): void => {
    if (q.explain) hit(e, status)
  }

  for (const e of entries) {
    if (!taskAllowed(e, q.task, q.target)) continue
    if (q.off) { skip(e, 'idle'); continue }
    if (e.mode === 'off') { skip(e, 'off'); continue }
    if (taskLore.modes !== undefined && !taskLore.modes.includes(e.mode)) { skip(e, 'idle'); continue }
    if (e.topics.some((t) => state.rules.contentOff.includes(t))) { skip(e, 'filtered'); continue }
    if (!gateHolds(state, e.gate)) { skip(e, 'gated'); continue }
    if (e.adult && !q.adult) { skip(e, 'adult'); continue }

    // 這個條目寫的是誰：對象與隊友的條目直接算中，不必中關鍵字
    const owners = e.mode === 'keyword' ? ownersOf(e, people) : []
    const cast = Math.min(...owners.map((id) => castAt.get(id) ?? Infinity))
    const mate = owners.some((id) => mates.has(id))
    // 觸發的條目（關鍵字、依區、依層）在 keep 裡就算觸發，不看這一次有沒有命中
    const kept = e.mode === 'constant' ? undefined : keepAt.get(e.id)
    const now = cast < Infinity || mate
      || (e.mode === 'constant' ? true
        : e.mode === 'keyword' ? hitsOf(scan, e) > 0
          : e.mode === 'district' ? state.location.district !== undefined && e.districts.includes(state.location.district)
            : e.mode === 'layer' ? (e.layer === 'net') === inNet : false)
    if (!now && kept === undefined) { skip(e, 'idle'); continue }
    const group: Group = e.mode === 'constant' ? (e.adult ? 'adult' : 'constant') : e.mode === 'keyword' ? 'keyword' : 'region'
    live.push({
      e, group, text: owners.length > 0 && cast === Infinity ? personBrief(state, e) : textOf(state, e, form),
      kept: kept ?? Infinity, rank: !now && owners.length > 0 ? 3 : kept !== undefined ? 0 : mate ? 1 : 2, ...(cast < Infinity ? { cast } : {}),
    })
  }

  // 預算：照 常駐 → 依區依層 → 關鍵字 的順序，每一組各有上限，合計另有上限；成人常駐另計
  const total = Math.max(0, Math.min(q.budget, taskLore.maxChars ?? q.budget))
  let used = 0
  // 對象先拿：全文放得下就放；放不下時整段整段放到（預算 − 後面的對象短版的字數）為止，至少是短版
  const first = live.filter((l) => l.cast !== undefined).sort((a, b) => a.cast! - b.cast!)
  const most = Math.min(CAPS.keyword, total)
  first.forEach((l, i) => {
    const short = personBrief(state, l.e)
    const later = first.slice(i + 1).reduce((n, x) => n + Math.min(x.text.length, personBrief(state, x.e).length), 0)
    const room = Math.max(most - used - later, Math.min(l.text.length, short.length))
    const text = l.text.length <= room ? l.text : fitParagraphs(l.text, room).length > short.length ? fitParagraphs(l.text, room) : short
    if (used + text.length > most) { skip(l.e, 'over_budget'); return }
    used += text.length
    hit(l.e, 'triggered', text)
  })
  const castUsed = used
  const take = (group: Group, cap: number, counted: boolean): void => {
    let inGroup = group === 'keyword' ? castUsed : 0, full = false
    // live 已經照 order、uid 排好；先照 rank（見 Live），黏著的照 keep 的順序（sort 是穩定的，其餘維持原順序）
    const list = live.filter((l) => l.group === group && l.cast === undefined).sort((a, b) => a.rank - b.rank || (a.kept === b.kept ? 0 : a.kept < b.kept ? -1 : 1))
    for (const l of list) {
      const n = l.text.length
      if (!full && inGroup + n <= cap && (!counted || used + n <= total)) {
        inGroup += n
        if (counted) used += n
        hit(l.e, group === 'keyword' || group === 'region' ? 'triggered' : 'constant', l.text)
      } else {
        full = true
        skip(l.e, 'over_budget')
      }
    }
  }
  take('constant', CAPS.constant, true)
  take('adult', CAPS.adult, false)
  take('region', CAPS.region, true)
  take('keyword', CAPS.keyword, true)
  return out
}
