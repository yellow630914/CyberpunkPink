// L6 功能 quest：任務的字提到誰（v0.1.7；verify-v017-B 的 B14）。這一步的對象（run.ts 的 targetIds）用它：
//   openerInStep   開頭的人在不在這一步的字裡（找人談、出門找你的人、敲門的那位流竄 AI）；
//   mentionedHere  這一步的字提到、人就在主角身邊或在隊上的 NPC。
// 只是字串比對，不猜意圖；寫法和 npcs 的 mentionedIn 同一套（全名、名字最後兩個字、「・」隔開的每一段），不 import npcs。純函式，不改狀態。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { PLAIN_NAMES, isRecord, nameSaid } from '../../core'
import type { QuestEntry } from './model'
import { npcNear } from './nodes'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/**
 * 開頭的人：找人談（npc）、出門（door）的 start.npc；敲門（rogue）的 start.rogue。自己開始的（auto）看條件裡的好感只寫了一個人的話就是他
 * （五條夥伴線都這樣寫；v0.1.7 重驗：以前算沒有，「她要走了」的那個她沒列進在場的人）。其他開頭沒有。
 */
export function openerOf(entry: QuestEntry): string | null {
  const s = isRecord(entry.start) ? entry.start : null
  const affinity = s?.kind === 'auto' && isRecord(s.requires) && isRecord(s.requires.affinity) ? Object.keys(s.requires.affinity) : []
  if (affinity.length === 1) return affinity[0]!
  const id = s?.kind === 'npc' || s?.kind === 'door' ? s.npc : s?.kind === 'rogue' ? s.rogue : undefined
  return isText(id) ? id : null
}

type Person = ContentEntry & { name?: unknown; nick?: unknown; gender?: unknown }
const entryOf = (k: Kernel, id: string): Person | undefined => {
  for (const kind of ['npc', 'rogue_ai']) {
    const e = k.content.hasKind(kind) ? (k.content.get(kind, id) as Person | undefined) : undefined
    if (e) return e
  }
  return undefined
}

/** 一個人（或流竄 AI）的名字：場上角色的、NPC 資料的、流竄 AI 資料的；都沒有是 id。 */
export function whoName(k: Kernel, state: GameState, id: string): string {
  const own = state.actors[id]?.name
  if (isText(own)) return own.trim()
  const e = entryOf(k, id)
  return isText(e?.name) ? e.name.trim() : id
}

/** 一個字的名字常常是別的詞的一部分（雷射、零件、路燈、蕾絲）：前後接著這些字的那一處不算提到他。 */
const PART_OF_WORD: Readonly<Record<string, RegExp>> = {
  零: /[歸百千第]零|零[件下號碎食錢售星一二三四五六七八九十]/g, 雷: /[莫地]雷|雷[射達鳥鳴聲電雨管諾]/g, 瑞: /[達葛諾]瑞|瑞[絲士斯]/g, 絲: /[蕾螺粉尼潔瑞鐵一塊色]絲|絲[質巾線襪綢]/g,
  燈: /[夜紅路街步檯吊聚光石車尾頭提海]燈|燈[光塔籠罩泡管海柱號箱牌火具]/g, 霜: /[冰糖風]霜/g, 嵐: /賭嵐/g, 宵: /[元通]宵|宵夜/g, 澄: /澄[清澈]/g, 葵: /向日葵/g,
}
const LATIN = /^[A-Za-z0-9]+$/

/** 這段字提到這個名字嗎。 */
function named(text: string, word: string): boolean {
  if (!nameSaid(text, word)) return false // 平常說話的字詞（「大家」）要加引號才算
  if (LATIN.test(word)) return new RegExp(`(?<![A-Za-z0-9])${word}(?![A-Za-z0-9])`).test(text)
  if ([...word].length > 1) return true
  const part = PART_OF_WORD[word]
  return (part ? text.replace(part, '') : text).includes(word)
}

/** 叫得出這個人的幾種寫法：全名、暱稱、名字最後兩個字（白鷺千早 → 千早）、「・」隔開的每一段。 */
function wordsOf(name: string, nick: unknown): string[] {
  const chars = [...name]
  return [name, ...(isText(nick) ? [nick] : []), ...(chars.length >= 3 && !PLAIN_NAMES.has(name) ? [chars.slice(-2).join('')] : []), ...name.split(/[・·\s]+/).filter((x) => [...x].length >= 2)]
}

/** 只寫姓（久我課長 → 久我）或只寫名的最後一字（鬼塚凜 → 凜，前後要像在講人）：只給開頭的人用（他本來就是這條線的人，寫短的也是他）。 */
function shortNamed(text: string, name: string): boolean {
  const chars = [...name]
  if (/[・·\sA-Za-z]/.test(name)) return false
  if (chars.length >= 4) return text.includes(chars.slice(0, 2).join(''))
  if (chars.length !== 3) return false
  return new RegExp(`(?:^|[，。：；、「」\\n向替和跟給讓把勸])${chars[2]}(?=[，。：的說把在問被要自上下代那隔站看和])`).test(text)
}

/** 單數的代名詞（不含「她們」「他們」）。 */
const PRONOUN: Readonly<Record<'f' | 'm' | 'it', RegExp>> = { f: /她(?!們)/, m: /他(?!們)/, it: /牠(?!們)/ }
/** 這些線整條講的就是開頭的那個人（中間人、夥伴、親密與鄰居、流竄 AI）：字裡只寫代名詞時指的是他。出身、路數、勢力、其他的線，開頭的人只是委託的人，要寫出名字才算。 */
const ABOUT_OPENER: readonly string[] = ['fixer', 'partner', 'bond', 'rogue']

/** 名字後面接著這些字，寫的是他人不在這裡（陸伯不去、縫縫要你去刀巷、瑪拉還在等你的消息）。 */
const AWAY = /^(?:不去|不來|沒去|沒來|還在等|在等你的消息|[要叫託請派]你去)/

/** 這段字提到這個人的每一處，寫的都是他不在這裡嗎（沒提到是 false）。 */
function allAway(text: string, words: readonly string[]): boolean {
  let seen = false
  for (let i = 0; i < text.length;) {
    const w = words.filter((x) => x !== '' && text.startsWith(x, i)).sort((a, b) => b.length - a.length)[0]
    if (w === undefined) { i++; continue }
    if (!AWAY.test(text.slice(i + w.length))) return false
    seen = true
    i += w.length
  }
  return seen
}

/** 這段字寫了這個人的名字嗎（全名、暱稱、名字最後兩個字、只寫姓；不看代名詞）。給摘要的「對象」用（v0.1.7 F19）。 */
export function namedIn(k: Kernel, state: GameState, id: string, text: string): boolean {
  const name = whoName(k, state, id)
  return name !== id && (wordsOf(name, entryOf(k, id)?.nick).some((w) => named(text, w)) || shortNamed(text, name))
}

/** 開頭的人在這一步的字裡嗎：寫了他的名字；或整條線講的就是他、而字裡有對得上他性別的單數代名詞。在就回他的 id，不在是 null；字裡寫明他人不在這裡（allAway）也是 null（v0.1.7 F19）。 */
export function openerInStep(k: Kernel, state: GameState, entry: QuestEntry, text: string): string | null {
  const id = openerOf(entry)
  if (id === null || id === state.pc) return null
  const e = entryOf(k, id)
  const name = whoName(k, state, id)
  if (name !== id && allAway(text, wordsOf(name, e?.nick))) return null
  if (namedIn(k, state, id, text)) return id
  if (!ABOUT_OPENER.includes(String(entry.line ?? ''))) return null
  if (isRecord(entry.start) && entry.start.kind === 'rogue') return PRONOUN.it.test(text) ? id : null
  const g = state.actors[id]?.gender ?? e?.gender
  const re = g === 'male' || g === 'femboy' || g === 'trans_m' ? [PRONOUN.m] : isText(g) ? [PRONOUN.f] : [PRONOUN.f, PRONOUN.m]
  return re.some((r) => r.test(text)) ? id : null
}

/** 這段字提到、而且人就在主角身邊（或在隊上）的 NPC（id；照字裡先提到的順序不保證，照隊伍、資料、角色的順序）。 */
export function mentionedHere(k: Kernel, state: GameState, text: string): string[] {
  if (text === '') return []
  const ids = new Set<string>(state.party.filter((id) => id !== state.pc))
  if (k.content.hasKind('npc')) for (const e of k.content.list('npc')) ids.add(e.id)
  for (const a of Object.values(state.actors)) if (a.role === 'npc') ids.add(a.id)
  const out: string[] = []
  for (const id of ids) {
    if (id === state.pc) continue
    const name = whoName(k, state, id)
    if (name === id || !wordsOf(name, entryOf(k, id)?.nick).some((w) => named(text, w))) continue
    if (state.party.includes(id) || npcNear(k, state, id)) out.push(id)
  }
  return out
}
