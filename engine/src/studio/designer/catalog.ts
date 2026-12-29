// 任務設計師（dev/adr/0125 決定第 4 節；QD-2）：照玩家選的區把世界切成目錄，和設定的格式檢查。純函式；只讀 WorldView。
// 不 import features：故事規則從 view.kinds.story_rule 的 default 讀。

import type {
  DesignerBlockRow, DesignerCatalog, DesignerGradedRow, DesignerNpcRow, DesignerPerson, DesignerRow, DesignerSettings, DesignerSiteRow,
} from '../../shell/ai/questDesigner'
import { DESIGNER_DISTRICTS_MAX, DESIGNER_PEOPLE_MAX, DESIGNER_PREFIXES, QUEST_DESIGNER_TASK, isAdultDesign } from '../../shell/ai/questDesigner'
import { gradeText, segmentClock } from '../../shell/ai/designerParts'
import type { GameState, TextFold } from '../../core'
import { GENDER_LABELS, SEGMENT_IDS, type GenderId, type SegmentId } from '../../core/types'
import { NPC_DESC_FIELDS, gateHolds, textHas, textIndexOf } from '../../core'
import type { WorldView } from '../world/types'
import { findEntry, winnerOf } from '../world/view'
import { pressedGrade } from './assemble'
import {
  DESIGNER_ENEMIES_MAX, DESIGNER_INTRO_FIRST, DESIGNER_INTRO_REST, DESIGNER_ITEMS_MAX, DESIGNER_ITEM_CATEGORIES, DESIGNER_PERSON_QUESTS, DESIGNER_QUEST_LINE,
} from './types'

type Rec = Record<string, unknown>

const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const byId = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** 一個種類生效的那一層（沒有的種類是空陣列；被玩家的包拿掉的 buildView 已經去掉了）。 */
function winners(view: WorldView, kind: string): Rec[] {
  const out: Rec[] = []
  for (const e of view.kinds[kind] ?? []) {
    const entry = e.layers[e.layers.length - 1]?.entry
    if (isRec(entry) && typeof entry.id === 'string') out.push(entry)
  }
  return out
}

const row = (e: Rec, note: string): DesignerRow => ({ id: str(e.id), name: str(e.name) || str(e.id), note })

/** 兵種的一個欄位：沒寫的照 base 的（具名敵人只寫不同的欄位；DATA 第 9 節）。 */
function foeField(all: ReadonlyMap<string, Rec>, e: Rec, key: string): unknown {
  const seen = new Set<Rec>()
  for (let at: Rec | undefined = e; at && !seen.has(at); at = all.get(str(at.base))) {
    if (at[key] !== undefined) return at[key]
    seen.add(at)
  }
  return undefined
}

/**
 * 這個兵種能在現實的戰鬥裡上場嗎（設計師的 combat 一律是現實）：蕾絲、網內的程式與只寫了構裝的化身只在內海，掛在格上的（position.size 是 overlay）不能當單位，
 * 寫了就開不了戰（features/enemies/stats.ts 的 wrongField 與 isOverlay）。沒寫的欄位照 base 的。
 */
function standsInMeat(all: ReadonlyMap<string, Rec>, e: Rec): boolean {
  const of = (key: string): unknown => foeField(all, e, key)
  const position = of('position')
  if (['lace', 'program'].includes(str(of('kind'))) || (isRec(position) && position.size === 'overlay')) return false
  return of('weapons') !== undefined || of('constructs') === undefined
}

const gradeOf = (e: Rec): number | undefined => (typeof e.grade === 'number' ? e.grade : undefined)

// ---- 點名的人的介紹（SD-1；dev/work/quest-designer-v2.md 6.1 節）----
// 描述欄位（DATA 1.4）→ 沒有就帶寫他的世界書條目 → 都沒有就一句話的身分；再附已經有他的任務線。字原樣送，只照長度截，不看內容（最高準則）。
// 出現條件與保密照遊戲裡的（features/lore/answer.ts、features/npcs/describe.ts）；要旗標或沉溺才揭露的照進行中那一局判斷（SD-2），沒有局就當成還沒揭露，不送。

/** 描述欄位的順序：設計任務用得到的在前，外觀與穿著放最後（超過上限時先截掉）。 */
const LOOKS: readonly string[] = ['appearance', 'outfit']
const DESC_ORDER = [...NPC_DESC_FIELDS.filter((f) => !LOOKS.includes(f.id)), ...NPC_DESC_FIELDS.filter((f) => LOOKS.includes(f.id))]

const chars = (s: string): string[] => Array.from(s)

/** 前 max 個字，截在句尾或行尾；後半段都沒有句尾就硬截。 */
function head(text: string, max: number): string {
  const all = chars(text)
  if (all.length <= max) return text
  const cut = all.slice(0, max).join('')
  let end = 0
  for (const m of cut.matchAll(/[。！？!?\n][」』”’）)]*|\.(?=\s)/gu)) end = m.index + m[0].length
  return (end >= cut.length / 2 ? cut.slice(0, end) : cut).trimEnd()
}

/** 還沒揭露嗎（世界書的 gate、人物的 secret.gate）：有局就用遊戲裡同一個判斷（gateHolds）；沒有局時，有寫旗標或沉溺下限的一律當成還沒揭露。 */
function gated(gate: unknown, state: GameState | null): boolean {
  if (!isRec(gate)) return false
  const flags = strs(gate.flags)
  const minSink = typeof gate.minSink === 'number' ? gate.minSink : 0
  return state ? !gateHolds(state, { flags, minSink }) : flags.length > 0 || minSink > 0
}

/** 人物資料的描述欄位，一行一項；都沒寫是空字串。 */
function descText(n: Rec, names: ReadonlyMap<string, string>, adult: boolean, state: GameState | null): string {
  const lines: string[] = []
  for (const f of DESC_ORDER) {
    const v = n[f.id]
    if (f.adult && !adult) continue
    let text = typeof v === 'string' ? v : strs(v).join('／')
    if (f.special === 'secret') text = isRec(v) && isRec(v.gate) && !gated(v.gate, state) ? str(v.text) : ''
    else if (f.special === 'knows') {
      text = (Array.isArray(v) ? v : []).filter(isRec).filter((x) => names.has(str(x.npc)) && str(x.rel) !== '').map((x) => `${names.get(str(x.npc))}（${str(x.rel)}）`).join('、')
    }
    if (text.trim() !== '') lines.push(`${f.name}：${text}`)
  }
  return lines.join('\n')
}

/** 名字的寫法：全名，和「・」隔開的每一段（兩個字以上）。 */
const nameParts = (name: string): string[] => [name, ...name.split(/[・·\s]+/u).filter((x) => chars(x).length >= 2)].map((x) => x.trim().toLowerCase()).filter((x) => x !== '')

/** 這個條目寫的是不是他（和 features/lore/answer.ts 的 ownersOf 同一套）：標題就是他的名字、第一個關鍵字是他，或別的關鍵字是他而且標題也寫著。 */
function isAbout(e: Rec, names: readonly string[]): boolean {
  const title = (str(e.name).trim() || str(e.comment).trim()).toLowerCase()
  return title === names[0] || strs(e.key).map((k) => k.trim().toLowerCase()).some((k, i) => names.includes(k) && (i === 0 || title.includes(k)))
}

/** 寫這個人的世界書條目，現在就看得到的：同一個包寫的在前，再照 order、uid。short 時有短版的用短版。沒有是空字串。 */
function loreText(view: WorldView, n: Rec, adult: boolean, short: boolean, state: GameState | null): string {
  const names = nameParts(str(n.name))
  if (names.length === 0) return ''
  const home = findEntry(view, 'npc', str(n.id))
  const pack = home ? winnerOf(home).pack : ''
  const num = (v: unknown, or: number): number => (typeof v === 'number' ? v : or)
  const hits: Array<{ own: number; order: number; uid: number; text: string }> = []
  for (const w of (view.kinds.lore_entry ?? []).map(winnerOf)) {
    const e = w.entry as Rec
    const cpp = isRec(e.extensions) && isRec(e.extensions.cpp) ? e.extensions.cpp : {}
    const tasks = strs(cpp.tasks)
    if (!isAbout(e, names) || e.disable === true || ['off', 'district', 'layer'].includes(str(cpp.mode))) continue
    if (gated(cpp.gate, state) || (cpp.adult === true && !adult) || (tasks.length > 0 && !tasks.includes(QUEST_DESIGNER_TASK))) continue
    const text = ((short && str(cpp.brief).trim()) || str(e.content)).trim()
    if (text !== '') hits.push({ own: w.pack === pack ? 0 : 1, order: num(e.order, 100), uid: num(e.uid, 0), text })
  }
  return hits.sort((a, b) => a.own - b.own || a.order - b.order || a.uid - b.uid).map((h) => h.text).join('\n')
}

/** 資料裡（值或鍵）有沒有寫到這幾個 id。 */
const mentions = (v: unknown, ids: ReadonlySet<string>): boolean =>
  typeof v === 'string' ? ids.has(v)
    : Array.isArray(v) ? v.some((x) => mentions(x, ids))
      : isRec(v) && Object.entries(v).some(([k, x]) => ids.has(k) || mentions(x, ids))

/** 已經有他的任務線（免得設計出重複的）：由他開頭的在前，再來是要找他的，其他寫到他的在後。帶題材標籤的線，不是成人路由時只寫名稱（ADR 0125 第 6 節）。 */
function questLines(quests: readonly Rec[], n: Rec, adult: boolean): string[] {
  const id = str(n.id)
  // 流竄 AI 的角色是 npc_<產品>、牠自己是 ai_<產品>（同 features/colony/model.ts）
  const ids = new Set(n.rogue_ai === true ? [id, id.replace(/^npc_/, 'ai_')] : [id])
  const rank = (q: Rec): number => {
    if (isRec(q.start) && (ids.has(str(q.start.npc)) || ids.has(str(q.start.rogue)))) return 0
    return Array.isArray(q.nodes) && q.nodes.some((x) => isRec(x) && isRec(x.at) && ids.has(str(x.at.npc))) ? 1 : 2
  }
  return quests.filter((q) => mentions(q, ids)).map((q) => ({ q, r: rank(q) })).sort((a, b) => a.r - b.r).slice(0, DESIGNER_PERSON_QUESTS).map(({ q }) => {
    const title = head(str(q.title) || str(q.id), DESIGNER_QUEST_LINE)
    const summary = adult || strs(q.tags).length === 0 ? head(str(q.summary).trim(), DESIGNER_QUEST_LINE) : ''
    return `- ${title}${summary === '' ? '' : `：${summary}`}`
  })
}

/** 性別與年齡；都沒寫是空字串。 */
const basicText = (n: Rec): string => [GENDER_LABELS[n.gender as GenderId] ?? '', typeof n.age === 'number' ? `${n.age} 歲` : ''].filter(Boolean).join('，')

/** 點名的人的那一段。first 是第一位（帶全文），其他人只帶前段。 */
function personText(view: WorldView, n: Rec, quests: readonly Rec[], names: ReadonlyMap<string, string>, adult: boolean, first: boolean, state: GameState | null): string {
  const max = first ? DESIGNER_INTRO_FIRST : DESIGNER_INTRO_REST
  const desc = descText(n, names, adult, state)
  const lore = desc === '' ? loreText(view, n, adult, !first, state) : ''
  const job = str(n.occupation) || (n.rogue_ai === true ? '流竄 AI' : '')
  // note 是編輯用的備註（DATA 1.4）：什麼介紹都沒有時才拿來當身分
  const who = desc !== '' || lore !== '' ? job : str(n.note) || job || '（沒有）'
  const lines = questLines(quests, n, adult)
  // 性別與年齡：沒寫的話，AI 會自己猜（v0.1.8 SD-9 重驗 D 組：58 歲的女性寫成「他」）
  const basic = basicText(n)
  return [
    ...(basic !== '' ? [`性別與年齡：${basic}`] : []),
    ...(who !== '' ? [`說明：${who}`] : []),
    ...(desc !== '' ? [head(desc, max)] : []),
    ...(lore !== '' ? [`介紹：${head(lore, max)}`] : []),
    ...(lines.length > 0 ? ['已經有這個人的任務線：', ...lines] : []),
  ].join('\n')
}

/** 這個人住在、或出沒在這幾個區裡。 */
function npcInDistricts(n: Rec, districtIds: ReadonlySet<string>): boolean {
  const home = isRec(n.home) ? n.home : {}
  if (districtIds.has(str(home.district))) return true
  return Array.isArray(n.haunts) && n.haunts.some((h) => isRec(h) && districtIds.has(str(h.district)))
}

/**
 * 面板「點名的人」可以挑的名單（QD-7）：已選的區裡的人（住在或出沒在那幾個區）；沒選區就是全部。照世界裡的順序；note 是本業或說明。
 * 玩家點名的人不管在不在名單裡，都由面板另外保留。
 */
export function designerPeopleChoices(view: WorldView, districts: readonly string[]): DesignerRow[] {
  const ids = new Set(districts.filter((d): d is string => typeof d === 'string'))
  return winners(view, 'npc')
    .filter((n) => ids.size === 0 || npcInDistricts(n, ids))
    .map((n) => row(n, str(n.occupation) || str(n.note)))
}

/** 點名名單的一組（QD-8）：同一個區的人。district 是區 id（沒有區的人是空字串）。 */
export interface DesignerPeopleGroup { district: string; name: string; rows: DesignerRow[] }

/**
 * 面板「點名的人」的名單分組（QD-8）：每個人歸在「已選的區裡他住的那一區」（住的不在已選的區就歸他出沒的第一個已選區；沒選區就歸他住的區；
 * 都沒有歸「沒有區」）。組的順序照已選區的順序（沒選區照世界裡區的順序）。query 不空時只留符合的人：比對名字、id、本業或說明，以及他住或出沒的區名。
 * fold 是繁簡不分的比對鍵（0ks-engine；dev/adr/0129；ui 給 i18n/script.ts 的 textKey，和 ⌘K 的 searchWorld 同一把）：原文對不上再比它。
 */
export function designerPeopleGroups(view: WorldView, districts: readonly string[], query = '', fold?: TextFold): DesignerPeopleGroup[] {
  const chosen = districts.filter((d): d is string => typeof d === 'string')
  const ids = new Set(chosen)
  const dname = new Map(winners(view, 'district').map((d) => [str(d.id), str(d.name) || str(d.id)]))
  const q = query.trim().toLowerCase()
  const order = chosen.length > 0 ? chosen : winners(view, 'district').map((d) => str(d.id))
  const groups = new Map<string, DesignerPeopleGroup>()
  const groupOf = (id: string): DesignerPeopleGroup => {
    let g = groups.get(id)
    if (!g) { g = { district: id, name: id === '' ? '沒有區' : (dname.get(id) ?? id), rows: [] }; groups.set(id, g) }
    return g
  }
  for (const n of winners(view, 'npc')) {
    if (ids.size > 0 && !npcInDistricts(n, ids)) continue
    const home = isRec(n.home) ? str(n.home.district) : ''
    const haunts = (Array.isArray(n.haunts) ? n.haunts : []).filter(isRec).map((h) => str(h.district)).filter((d) => d !== '')
    const mine = [home, ...haunts].filter((d) => d !== '')
    const r = row(n, str(n.occupation) || str(n.note))
    if (q !== '' && ![r.name, r.id, r.note, ...mine.map((d) => dname.get(d) ?? d)].some((x) => textHas(x.toLowerCase(), q, fold))) continue
    const at = ids.size > 0 ? (ids.has(home) ? home : (haunts.find((d) => ids.has(d)) ?? '')) : home
    groupOf(at).rows.push(r)
  }
  const out: DesignerPeopleGroup[] = []
  for (const id of [...order, '']) { const g = groups.get(id); if (g) out.push(g); groups.delete(id) }
  for (const g of groups.values()) out.push(g)
  return out
}

// ---- 敵人與候選物品的清單（v0.1.8 S2；dev/work/triage-sd9.md 甲 4）----

const FOE_RANKS: readonly string[] = ['minion', 'elite', 'boss']
const FOE_RANK_NAME: Readonly<Record<string, string>> = { minion: '雜兵', elite: '精英', boss: '首領' }

/**
 * 敵人清單：先放一般雜兵，再放精英、首領，具名的（別條線的人物，帶著自己的戰敗事件）排最後，然後才截；同一種裡當地勢力的在前，再照等級離多遠、id。
 * 一個區收：當地勢力與沒有勢力的（館裡、海裡的不算；同 features/enemies/pick.ts）、等級範圍含這一區的。
 * 每一筆寫位階、在選的區裡打起來是幾級（組裝時壓低的也算；選了好幾區就寫最低到最高）、勢力的名字（沒有勢力的不寫）；grade 是範圍裡最低的那一級，組裝時用。
 * 當地勢力沒有合等級的雜兵就放寬到最近的等級；那一區連沒有勢力的雜兵都沒有，就拿別的勢力的，一樣照最近的等級。
 */
function enemyRows(view: WorldView, chosen: readonly Rec[]): DesignerGradedRow[] {
  const factionName = new Map(winners(view, 'faction').map((f) => [str(f.id), str(f.name)]))
  const all = new Map(winners(view, 'enemy').map((e) => [str(e.id), e]))
  const pool = [...all.values()].filter((e) => e.npc === undefined && standsInMeat(all, e)).flatMap((e) => {
    const of = (key: string): unknown => foeField(all, e, key)
    const g = of('grades')
    const grades = (Array.isArray(g) ? g : []).filter((x): x is number => typeof x === 'number')
    if (grades.length === 0) return []
    const rank = str(of('rank')), named = of('named') === true
    return [{
      e, rank, named, faction: str(of('faction')) || 'none', lo: Math.min(...grades), hi: Math.max(...grades),
      housed: of('culture') !== undefined || of('fragment') !== undefined, grunt: rank === 'minion' && !named,
    }]
  })
  type Foe = (typeof pool)[number]
  const picked = new Map<Foe, { away: number; gap: number }>()
  for (const d of chosen) {
    const grade = gradeOf(d) ?? 1, factions = new Set(strs(d.factions))
    const gap = (f: Foe): number => Math.max(f.lo - grade, grade - f.hi, 0)
    const roaming = (f: Foe): boolean => f.faction === 'none' && !f.housed
    const add = (f: Foe): void => {
      const now = { away: factions.has(f.faction) ? 0 : 1, gap: gap(f) }, old = picked.get(f)
      if (!old || now.away < old.away || (now.away === old.away && now.gap < old.gap)) picked.set(f, now)
    }
    const nearest = (list: readonly Foe[]): Foe[] => { const min = Math.min(...list.map(gap)); return list.filter((f) => gap(f) === min) }
    for (const f of pool) if ((factions.has(f.faction) || roaming(f)) && gap(f) === 0) add(f)
    nearest(pool.filter((f) => f.grunt && factions.has(f.faction))).forEach(add)
    if (!pool.some((f) => f.grunt && picked.has(f) && (factions.has(f.faction) || roaming(f)))) nearest(pool.filter((f) => f.grunt && !f.housed)).forEach(add)
  }
  const fightGrades = (lo: number, hi: number): [number, number] => {
    const at = chosen.map((d) => gradeOf(d) ?? 1).map((here) => pressedGrade(here, lo) ?? Math.min(here, hi))
    return at.length > 0 ? [Math.min(...at), Math.max(...at)] : [lo, hi]
  }
  const order = (f: Foe): number[] => { const p = picked.get(f)!, r = FOE_RANKS.indexOf(f.rank); return [f.named ? 1 : 0, r < 0 ? FOE_RANKS.length : r, p.away, p.gap] }
  return [...picked.keys()].map((f) => ({ f, at: order(f) }))
    .sort((a, b) => { const i = a.at.findIndex((x, j) => x !== b.at[j]); return i < 0 ? byId(row(a.f.e, ''), row(b.f.e, '')) : a.at[i]! - b.at[i]! })
    .slice(0, DESIGNER_ENEMIES_MAX)
    .map(({ f }) => ({ ...row(f.e, [FOE_RANK_NAME[f.rank] ?? f.rank, gradeText(...fightGrades(f.lo, f.hi)), factionName.get(f.faction) ?? ''].filter((x) => x !== '').join('，')), grade: f.lo }))
}

/** 候選物品：各分類平均拿（一類不夠時讓給別類），同一類照 id 排好、隔幾個拿一個；整份照分類排。 */
function itemRows(view: WorldView, maxGrade: number): DesignerRow[] {
  const items = winners(view, 'item').filter((i) => (gradeOf(i) ?? 1) <= maxGrade)
  const groups = DESIGNER_ITEM_CATEGORIES.map((c) => items.filter((i) => str(i.category) === c).map((i) => row(i, c)).sort(byId))
  const share = new Map<DesignerRow[], number>()
  let left = DESIGNER_ITEMS_MAX
  ;[...groups].sort((a, b) => a.length - b.length).forEach((g, i) => { const n = Math.min(g.length, Math.floor(left / (groups.length - i))); share.set(g, n); left -= n })
  return groups.flatMap((g) => { const n = share.get(g)!; return Array.from({ length: n }, (_, i) => g[Math.floor((i * g.length) / n)]!) })
}

/** 那一間的營業時間：自己的 open，沒寫看種類的 hours。 */
const hoursOf = (f: Rec, type: Rec | undefined): Rec => (isRec(f.open) ? f.open : isRec(type?.hours) ? type.hours : {})

const WEEKDAYS: readonly string[] = ['週一', '週二', '週三', '週四', '週五', '週六', '週日']

/** 只在哪些時段營業；全天開的是空的。 */
const openTimes = (f: Rec, type: Rec | undefined): SegmentId[] => {
  const time = strs(hoursOf(f, type).time)
  return SEGMENT_IDS.every((s) => time.includes(s)) ? [] : SEGMENT_IDS.filter((s) => time.includes(s))
}

/** 設施的補充：是出租住處，和營業時間（那一間的 open，沒寫看種類的 hours；全天開的不寫）。都沒有是空字串。 */
function facilityNote(f: Rec, type: Rec | undefined, home: boolean): string {
  const open = hoursOf(f, type)
  const clock = segmentClock(strs(open.time))
  const days = Array.isArray(open.weekday) ? WEEKDAYS.filter((_, i) => (open.weekday as unknown[]).includes(i)) : []
  const day = days.length > 0 && days.length < WEEKDAYS.length ? days.join('、') : ''
  const hours = clock || day ? `營業 ${[day, clock || '全天'].filter((x) => x !== '').join(' ')}` : ''
  return [home ? '出租住處' : '', hours].filter((x) => x !== '').join('；')
}

/** 照玩家選的區切目錄（ADR 0125 決定第 4 節的表）；敵人與候選物品照上面的順序，其他各組照 id 排序。state 是進行中那一局的狀態（點名的人的介紹用它判斷揭露了沒）；沒有局給 null。 */
export function designerCatalog(view: WorldView, settings: DesignerSettings, state: GameState | null = null): DesignerCatalog {
  const districtIds = new Set(Array.isArray(settings.districts) ? settings.districts : [])
  const people = Array.isArray(settings.people) ? settings.people : []
  const districts = winners(view, 'district')
  const chosen = districts.filter((d) => districtIds.has(str(d.id)))
  const maxGrade = chosen.reduce((m, d) => Math.max(m, gradeOf(d) ?? 1), 1)
  const facilityTypes = new Map(winners(view, 'facility_type').map((t) => [str(t.id), t]))
  const homes = new Set(winners(view, 'residence').map((r) => `${str(r.block)}/${str(r.facility)}`))

  const blocks: DesignerBlockRow[] = winners(view, 'block')
    .filter((b) => districtIds.has(str(b.district)))
    .map((b) => {
      const fac = isRec(b.facilities) ? b.facilities : {}
      return {
        ...row(b, ''),
        district: str(b.district),
        facilities: Object.entries(fac).filter(([, f]) => isRec(f)).map(([key, f]) => {
          const type = facilityTypes.get(str((f as Rec).type)), open = openTimes(f as Rec, type)
          return { id: key, name: str((f as Rec).name) || key, note: facilityNote(f as Rec, type, homes.has(`${str(b.id)}/${key}`)), ...(open.length > 0 ? { open } : {}) }
        }),
      }
    })
    .sort(byId)

  const sites: DesignerSiteRow[] = winners(view, 'site')
    .filter((s) => districtIds.has(str(s.district)))
    .map((s) => ({
      ...row(s, typeof s.grade === 'number' ? `等級 ${s.grade}` : ''),
      district: str(s.district),
      floors: Array.isArray(s.floors) ? s.floors.length : 0,
    }))
    .sort(byId)

  const npcAll = winners(view, 'npc')
  const inChosen = (n: Rec): boolean => npcInDistricts(n, districtIds)
  const named = new Set(people)
  const npcs: DesignerNpcRow[] = npcAll
    .filter((n) => inChosen(n) || named.has(str(n.id)))
    .map((n) => { const basic = basicText(n); return { ...row(n, str(n.occupation) || str(n.note)), ...(basic !== '' ? { basic } : {}) } })
    .sort(byId)

  const personRows: DesignerPerson[] = []
  const npcNames = new Map(npcAll.filter((n) => str(n.name) !== '').map((n) => [str(n.id), str(n.name)]))
  const quests = people.length > 0 ? winners(view, 'quest') : []
  for (const id of people) {
    const n = npcAll.find((x) => x.id === id)
    if (n) personRows.push({ id, name: str(n.name) || id, text: personText(view, n, quests, npcNames, isAdultDesign(settings), personRows.length === 0, state) })
  }

  const rule = winners(view, 'story_rule').find((r) => r.id === 'default')
  const boardTextMax = rule && typeof rule.board_text_max === 'number' ? rule.board_text_max : 40

  return {
    districts: districts.map((d) => ({ ...row(d, typeof d.grade === 'number' ? `等級 ${d.grade}` : ''), ...(typeof d.grade === 'number' ? { grade: d.grade } : {}) })).sort(byId),
    blocks,
    sites,
    npcs,
    people: personRows,
    factions: winners(view, 'faction').map((f) => row(f, str(f.class))).sort(byId),
    attrs: winners(view, 'attribute').map((a) => row(a, str(a.desc))).sort(byId),
    skills: winners(view, 'skill').map((s) => row(s, str(s.desc))).sort(byId),
    enemies: enemyRows(view, chosen),
    defeats: isAdultDesign(settings) ? winners(view, 'defeat_event').map((d) => row(d, str(d.kind))).sort(byId) : [],
    items: itemRows(view, maxGrade),
    boardTextMax,
  }
}

/**
 * 玩家沒選區時用哪一區（v0.1.9 E4；只寫需求就送得出去）：需求裡寫了名字的區，照出現的先後最多 DESIGNER_DISTRICTS_MAX 個；沒寫就是 here（主角現在的區）；
 * 再沒有就是世界裡第一個區。選了就照玩家選的。fold 同 designerPeopleGroups。
 */
export function designerDistrictsOr(view: WorldView, chosen: readonly string[], request: string, here?: string, fold?: TextFold): string[] {
  if (chosen.length > 0) return [...chosen]
  const all = winners(view, 'district')
  const named = all.map((d) => ({ id: str(d.id), at: str(d.name) === '' ? -1 : textIndexOf(request, str(d.name), fold) })).filter((d) => d.at >= 0).sort((a, b) => a.at - b.at)
  if (named.length > 0) return named.slice(0, DESIGNER_DISTRICTS_MAX).map((d) => d.id)
  const first = all.find((d) => d.id === here) ?? all[0]
  return first ? [str(first.id)] : []
}

/** 設定的格式問題（一條一句）。只看格式與查得到，不看需求寫了什麼。 */
export function designerSettingsProblems(view: WorldView, settings: DesignerSettings): string[] {
  const out: string[] = []
  const s = (isRec(settings) ? settings : {}) as Partial<DesignerSettings>
  if (typeof s.request !== 'string' || s.request.trim() === '') out.push('需求不能是空白，請寫下想要的任務。')
  const districts = Array.isArray(s.districts) ? s.districts : []
  if (districts.length === 0) out.push('至少要選一個區。')
  else if (districts.length > DESIGNER_DISTRICTS_MAX) out.push(`最多選 ${DESIGNER_DISTRICTS_MAX} 個區，現在選了 ${districts.length} 個。`)
  const known = new Set(winners(view, 'district').map((d) => str(d.id)))
  for (const id of districts) if (!known.has(String(id))) out.push(`查不到區 ${String(id)}。`)
  const people = Array.isArray(s.people) ? s.people : []
  if (people.length > DESIGNER_PEOPLE_MAX) out.push(`最多點名 ${DESIGNER_PEOPLE_MAX} 位，現在點了 ${people.length} 位。`)
  const npcs = new Set(winners(view, 'npc').map((n) => str(n.id)))
  for (const id of people) if (!npcs.has(String(id))) out.push(`查不到人 ${String(id)}。`)
  if (!(DESIGNER_PREFIXES as readonly string[]).includes(String(s.prefix))) out.push(`線的種類（前綴）要是 ${DESIGNER_PREFIXES.join('、')} 其中一個。`)
  return out
}
