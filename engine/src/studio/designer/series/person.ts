// 系列的新人物（規格 dev/work/quest-designer-v2.md 第 3.3 節；dev/adr/0141；SD-8）：稿變成世界包的一筆 npc、讓目錄與檢查認得他、換主要的人、還缺什麼。
// 純函式：不跑 AI、不改傳進來的、不丟錯。玩家寫的字原樣收，不看內容（最高準則）；年齡只有引擎現有的那一條（18 以上）。
//
// 稿裡一律寫 SERIES_NEW_PERSON，組起來（assemble.ts）才換成真的 id：人物重寫、改名字，大綱與寫好的稿都不用動。

import type { ContentEntry, GameState } from '../../../core'
import { NPC_DESC_FIELDS, clone, isRecord } from '../../../core'
import type { SeriesPerson, SeriesSettings } from '../../../shell/ai/seriesDesigner'
import { SERIES_NEW_PERSON, checkSeriesPerson } from '../../../shell/ai/seriesDesigner'
import type { WorldContext, WorldView } from '../../world/types'
import { findEntry, winnerOf, withEntry } from '../../world/view'
import { designerSettingsProblems } from '../catalog'
import { seriesCatalog } from './catalog'
import { hasDraft, itemsOf, markStale, own, questSettingsOf, swapId } from './common'
import type { SeriesDesign } from './types'
import { SERIES_PERSON_KEY, SERIES_PLAN_KEY } from './types'

type Rec = Record<string, unknown>
type WithPerson = Pick<SeriesDesign, 'settings' | 'person' | 'ids'>

/** 這個系列的主要的人是不是新的人物（而且寫好了）。 */
export const newPersonOf = (d: Pick<SeriesDesign, 'settings' | 'person'>): SeriesPerson | null => (d.settings.person === SERIES_NEW_PERSON ? d.person : null)

// ---- 稿變成一筆 npc ----

const SLOTS = ['main', 'sub', 'third'] as const
/** 新的人物是剛入行的行者：主職 2 階、其他 1 階（NPCS 第 15 節，內建階級最低的夥伴就是這樣）；基本功最高到 4。 */
const MAIN_TIER = 2, SIDE_TIER = 1, SKILL_MAX = 4

const pathRows = (n: Rec): Array<{ path: string; slot: string; tier: number }> =>
  (Array.isArray(n.paths) ? n.paths.filter(isRecord) : []).map((r) => ({ path: String(r.path), slot: String(r.slot), tier: typeof r.tier === 'number' ? r.tier : 1 }))

/** 這條路上階級最接近的那幾位。main 是只看主職。 */
function nearest(people: readonly Rec[], path: string, tier: number, main: boolean): Rec[] {
  const rows = people.flatMap((n) => {
    const r = pathRows(n).find((x) => x.path === path && (!main || x.slot === 'main'))
    return r ? [{ n, gap: Math.abs(r.tier - tier) }] : []
  })
  const min = Math.min(...rows.map((r) => r.gap))
  return rows.filter((r) => r.gap === min).map((r) => r.n)
}

/** 好幾位的同一種數字取平均（四捨五入；沒寫的當 0），0 的不寫。 */
function averageOf(rows: ReadonlyArray<unknown>, max: number): Record<string, number> {
  const recs = rows.filter(isRecord)
  const keys = [...new Set(recs.flatMap((r) => Object.keys(r)))].sort()
  const mean = (k: string): number => Math.min(max, Math.round(recs.reduce((s, r) => s + (typeof r[k] === 'number' ? r[k] : 0), 0) / recs.length))
  return Object.fromEntries(keys.map((k) => [k, mean(k)] as const).filter(([, v]) => v > 0))
}

/**
 * 行者的屬性、基本功、橋與甲板：AI 不寫數字，照世界裡同一條路、階級最接近的人給（內容換了就跟著換）。
 * 這條路上的人身上都有橋與甲板的（潛網者），他也要有：沒有的話進不了內海、構裝用不上。世界裡沒有人走這條路就不寫，遊戲用預設的。
 */
function runnerStats(view: WorldView, paths: readonly string[], self: readonly string[]): Rec {
  const people = (view.kinds.npc ?? []).filter((e) => !self.includes(e.id)).map((e) => winnerOf(e).entry as Rec).filter((n) => pathRows(n).length > 0)
  const kin = nearest(people, paths[0]!, MAIN_TIER, true)
  const attrs = averageOf(kin.map((n) => n.attrs), Infinity), skills = averageOf(kin.map((n) => n.skills), SKILL_MAX)
  const wired = (n: Rec): boolean => typeof n.bridge_bp === 'string' && typeof n.deck_bp === 'string' && isRecord(n.bridge)
  const at = paths.findIndex((path) => {
    const same = people.filter((n) => pathRows(n).some((r) => r.path === path))
    return same.length > 0 && same.every(wired)
  })
  const like = at < 0 ? undefined : nearest(people, paths[at]!, at === 0 ? MAIN_TIER : SIDE_TIER, false)[0]
  return {
    ...(Object.keys(attrs).length > 0 ? { attrs } : {}), ...(Object.keys(skills).length > 0 ? { skills } : {}),
    ...(like ? { bridge: clone(like.bridge), bridge_bp: like.bridge_bp, deck_bp: like.deck_bp } : {}),
  }
}

/** 稿變成世界包的一筆（欄位的形狀照內建的人物）。空的格子不寫；self 是他自己在世界裡的 id（放過的），算數字時不看。 */
export function personEntry(view: WorldView, p: SeriesPerson, id: string, self?: string): ContentEntry {
  const place = (block: string): Rec => {
    const found = findEntry(view, 'block', block)
    return { district: found ? (winnerOf(found).entry as Rec).district : '', block }
  }
  const text = (k: 'occupation' | 'note'): Rec => (p[k].trim() !== '' ? { [k]: p[k] } : {})
  const knows = p.knows.filter((k) => k.rel.trim() !== '') // 關係沒寫的那一位不放：一筆不合格，整欄都不算
  const desc = NPC_DESC_FIELDS.flatMap((f) => {
    const v = (p as unknown as Rec)[f.id]
    return typeof v === 'string' && v.trim() !== '' ? [[f.id, v] as const] : []
  })
  return {
    id, name: p.name, kind: p.paths.length > 0 ? 'runner' : 'citizen', gender: p.gender, age: p.age, ...text('occupation'), ...text('note'),
    ...(p.home !== '' ? { home: place(p.home) } : {}),
    haunts: p.haunts.map((h) => ({ ...place(h.block), ...(h.facility !== '' ? { facility: h.facility } : {}), time: [...h.time] })),
    ...(p.paths.length > 0 ? { paths: p.paths.map((path, i) => ({ path, slot: SLOTS[i] ?? 'third', tier: i === 0 ? MAIN_TIER : SIDE_TIER })), ...runnerStats(view, p.paths, [id, ...(self !== undefined ? [self] : [])]) } : {}),
    ...(p.kit.length > 0 ? { kit: p.kit.map((x) => ({ id: x })) } : {}),
    ...Object.fromEntries(desc),
    ...(p.lines.some((x) => x.trim() !== '') ? { lines: p.lines.filter((x) => x.trim() !== '') } : {}),
    ...(knows.length > 0 ? { knows: clone(knows) } : {}),
  }
}

// ---- 讓目錄與檢查認得他 ----

/** 沒有他的世界：放進世界包過的那一筆拿掉（起草他的時候看，和免得同一個人列兩次）。 */
export function viewWithout(view: WorldView, d: WithPerson): WorldView {
  const placed = d.ids?.person
  return placed === undefined ? view : { ...view, kinds: { ...view.kinds, npc: (view.kinds.npc ?? []).filter((e) => e.id !== placed) } }
}

/** 有他的世界：稿裡的代號疊進去。主要的人是世界裡的人時原樣回。 */
function viewWith(view: WorldView, d: WithPerson): WorldView {
  const p = newPersonOf(d)
  if (!p) return view
  const base = viewWithout(view, d), entry = personEntry(view, p, SERIES_NEW_PERSON, d.ids?.person)
  return { ...base, kinds: { ...base.kinds, npc: [...(base.kinds.npc ?? []), { kind: 'npc', id: entry.id, layers: [{ pack: '', builtin: false, entry, status: 'new' }] }] } }
}

/** 照現在的世界切目錄，新的人物也在裡面。 */
export const catalogOf = (view: WorldView, d: WithPerson, state: GameState | null): SeriesDesign['catalog'] => seriesCatalog(viewWith(view, d), d.settings, state)

/** 任務一條一條檢查時用的世界：稿裡的代號查得到（整組檢查用真的 id，不走這裡）。 */
export function ctxWith(ctx: WorldContext, packId: string, view: WorldView, d: WithPerson): WorldContext {
  const p = newPersonOf(d)
  return p ? withEntry(ctx, packId, 'npc', personEntry(view, p, SERIES_NEW_PERSON, d.ids?.person)) : ctx
}

// ---- 換人、改人物（d 是自己的那一份，直接改） ----

/** AI 讀得到的主要的人：名字、職業、介紹。 */
const introOf = (d: SeriesDesign): string => JSON.stringify([d.catalog.people.find((p) => p.id === d.settings.person), d.catalog.npcs.find((n) => n.id === d.settings.person)])

/** 主要的人不一樣了：大綱與有稿的那幾件都建議重寫。 */
function personChanged(d: SeriesDesign): void {
  if (!d.plan) return
  markStale(d, SERIES_PLAN_KEY, 'person')
  for (const x of itemsOf(d)) if (hasDraft(d, x.key)) markStale(d, x.key, 'person')
}

/** 主要的人換成 to：大綱與每一份稿裡原本那一位的 id 換掉。寫在句子裡的名字不動（那是正文，建議重寫）。 */
function switchPerson(d: SeriesDesign, to: string): void {
  const from = d.settings.person
  d.settings.person = to
  if (from === '' || from === to) return
  const quest = <Q extends SeriesDesign['quests'][string]>({ catalog, ...q }: Q): Q => ({ ...swapId(q, from, to), catalog }) as unknown as Q
  d.plan = swapId(d.plan, from, to)
  d.events = swapId(d.events, from, to)
  for (const [k, q] of Object.entries(d.quests)) d.quests[k] = quest(q)
  d.unused = d.unused.map((u) => (u.kind === 'quest' ? { ...u, item: swapId(u.item, from, to), draft: quest(u.draft) } : swapId(u, from, to)))
  personChanged(d)
}

export function recutSeries(view: WorldView, design: SeriesDesign, settings: SeriesSettings, state: GameState | null = null): SeriesDesign {
  const d = clone(design), to = settings.person
  d.settings = { ...clone(settings), person: d.settings.person }
  if (to !== '' && (to !== SERIES_NEW_PERSON || d.person !== null)) switchPerson(d, to)
  d.catalog = catalogOf(view, d, state)
  return d
}

export function editPerson(view: WorldView, design: SeriesDesign, person: SeriesPerson, state: GameState | null = null): SeriesDesign {
  const d = clone(design), before = introOf(d)
  d.person = clone(person)
  d.problems = []
  delete d.errors[SERIES_PERSON_KEY]
  if (!newPersonOf(d)) return d
  d.catalog = catalogOf(view, d, state)
  if (introOf(d) !== before) personChanged(d)
  return d
}

/** 寫好了一位新的人物：主要的人就是他。 */
export function takePerson(view: WorldView, d: SeriesDesign, person: SeriesPerson, state: GameState | null): void {
  const again = newPersonOf(d) !== null
  d.person = person
  d.problems = []
  delete d.errors[SERIES_PERSON_KEY]
  switchPerson(d, SERIES_NEW_PERSON)
  d.catalog = catalogOf(view, d, state)
  if (again) personChanged(d)
}

// ---- 還缺什麼（給玩家看） ----

export function seriesSettingsProblems(view: WorldView, settings: SeriesSettings, adult: boolean = settings.tags.length > 0): string[] {
  const out = designerSettingsProblems(view, questSettingsOf({ ...settings, person: '' }))
  if (settings.quests + settings.events === 0) out.push('任務和事件至少要有一件。')
  if (adult && settings.tags.length === 0) out.push('勾了成人，要至少選一個題材標籤。')
  return out
}

const PERSON_NAMES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(NPC_DESC_FIELDS.map((f) => [f.id, f.name])),
  slug: '代號', name: '名字', kind: '身分', gender: '性別', age: '年齡', occupation: '職業', note: '一句話的身分', home: '住處', paths: '路數', haunts: '出沒地點', kit: '起始裝備',
  attrs: '屬性', skills: '基本功', district: '區', block: '街區', facility: '設施', time: '時段', path: '路數', npc: '人', rel: '關係', id: '東西',
}

/** 人物的路徑寫給玩家看：「出沒地點第 1 處的街區」。 */
export const plainPersonPath = (path: string): string => path
  .replace(/([A-Za-z_]+)\[(\d+)\]/g, (_, w: string, i: string) => `${own(PERSON_NAMES, w) ?? w}第 ${Number(i) + 1} ${w === 'haunts' ? '處' : '項'}`)
  .replace(/[A-Za-z_]+/g, (w) => own(PERSON_NAMES, w) ?? w)
  .replace(/\./g, '的')

export function seriesPersonProblems(view: WorldView, settings: SeriesSettings, person: SeriesPerson | null): string[] {
  if (settings.person === '') return ['還沒選主要的人。']
  if (settings.person !== SERIES_NEW_PERSON) return findEntry(view, 'npc', settings.person) ? [] : [`查不到人 ${settings.person}。`]
  if (person === null) return ['還沒寫新的人。']
  // 成人那一格可有可無（起草時沒選成人就沒有）；地點與認識的人看整個世界：玩家後來換了區，他還是住在原本那裡
  const { adult_notes: _notes, ...draft } = person
  const world: SeriesSettings = { ...settings, person: '', tags: [], districts: (view.kinds.district ?? []).map((e) => e.id) }
  const r = checkSeriesPerson(draft, { stage: 'person', settings: world, catalog: seriesCatalog(view, world) })
  return r.ok ? [] : r.errors.map((line) => line.replace(/^[^：]+/, plainPersonPath))
}

export function seriesPersonNotes(view: WorldView, design: SeriesDesign): string[] {
  const name = newPersonOf(design)?.name.trim() ?? ''
  const same = name !== '' && (viewWithout(view, design).kinds.npc ?? []).some((e) => String((winnerOf(e).entry as Rec).name ?? '').trim() === name)
  return same ? [`世界裡已經有一位「${name}」。`] : []
}
