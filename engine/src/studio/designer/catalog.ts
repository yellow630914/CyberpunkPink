// 任務設計師（dev/adr/0125 決定第 4 節；QD-2）：照玩家選的區把世界切成目錄，和設定的格式檢查。純函式；只讀 WorldView。
// 不 import features：故事規則從 view.kinds.story_rule 的 default 讀。

import type {
  DesignerBlockRow, DesignerCatalog, DesignerPerson, DesignerRow, DesignerSettings, DesignerSiteRow,
} from '../../shell/ai/questDesigner'
import { DESIGNER_DISTRICTS_MAX, DESIGNER_PEOPLE_MAX, DESIGNER_PREFIXES, isAdultDesign } from '../../shell/ai/questDesigner'
import type { TextFold } from '../../core'
import { textHas } from '../../core'
import type { WorldView } from '../world/types'
import { DESIGNER_ENEMIES_MAX, DESIGNER_ITEMS_MAX, DESIGNER_ITEM_CATEGORIES } from './types'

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

/**
 * 這個兵種能在現實的戰鬥裡上場嗎（設計師的 combat 一律是現實）：蕾絲、網內的程式與只寫了構裝的化身只在內海，掛在格上的（position.size 是 overlay）不能當單位，
 * 寫了就開不了戰（features/enemies/stats.ts 的 wrongField 與 isOverlay）。沒寫的欄位照 base 的。
 */
function standsInMeat(all: ReadonlyMap<string, Rec>, e: Rec): boolean {
  const of = (key: string): unknown => {
    const seen = new Set<Rec>()
    for (let at: Rec | undefined = e; at && !seen.has(at); at = all.get(str(at.base))) {
      if (at[key] !== undefined) return at[key]
      seen.add(at)
    }
    return undefined
  }
  const position = of('position')
  if (['lace', 'program'].includes(str(of('kind'))) || (isRec(position) && position.size === 'overlay')) return false
  return of('weapons') !== undefined || of('constructs') === undefined
}

const gradeOf = (e: Rec): number | undefined => (typeof e.grade === 'number' ? e.grade : undefined)

/** 點名的人的描述（DATA 1.4 的描述欄位，有才寫）。 */
function personText(n: Rec): string {
  const lines: string[] = []
  const fields: Array<[string, string]> = [['personality', '性格'], ['wants', '想要'], ['fears', '怕'], ['work', '本業']]
  for (const [key, label] of fields) {
    const v = n[key]
    const text = typeof v === 'string' ? v : Array.isArray(v) ? strs(v).join('、') : ''
    if (text.trim() !== '') lines.push(`${label}：${text}`)
  }
  return lines.length > 0 ? lines.join('\n') : `說明：${str(n.note) || '（沒有）'}`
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

/** 照玩家選的區切目錄（ADR 0125 決定第 4 節的表）；各組照 id 排序。 */
export function designerCatalog(view: WorldView, settings: DesignerSettings): DesignerCatalog {
  const districtIds = new Set(Array.isArray(settings.districts) ? settings.districts : [])
  const people = Array.isArray(settings.people) ? settings.people : []
  const districts = winners(view, 'district')
  const chosen = districts.filter((d) => districtIds.has(str(d.id)))
  const grades = new Set(chosen.map(gradeOf).filter((g): g is number => g !== undefined))
  const maxGrade = chosen.reduce((m, d) => Math.max(m, gradeOf(d) ?? 1), 1)
  const factions = new Set(chosen.flatMap((d) => strs(d.factions)))

  const blocks: DesignerBlockRow[] = winners(view, 'block')
    .filter((b) => districtIds.has(str(b.district)))
    .map((b) => {
      const fac = isRec(b.facilities) ? b.facilities : {}
      return {
        ...row(b, ''),
        district: str(b.district),
        facilities: Object.entries(fac).filter(([, f]) => isRec(f)).map(([key, f]) => ({
          id: key, name: str((f as Rec).name) || key, note: str((f as Rec).type),
        })),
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
  const npcs: DesignerRow[] = npcAll
    .filter((n) => inChosen(n) || named.has(str(n.id)))
    .map((n) => row(n, str(n.occupation) || str(n.note)))
    .sort(byId)

  const personRows: DesignerPerson[] = []
  for (const id of people) {
    const n = npcAll.find((x) => x.id === id)
    if (n) personRows.push({ id, name: str(n.name) || id, text: personText(n) })
  }

  const foes = new Map(winners(view, 'enemy').map((e) => [str(e.id), e]))
  const enemies: DesignerRow[] = [...foes.values()]
    .filter((e) => e.npc === undefined && standsInMeat(foes, e))
    .filter((e) => Array.isArray(e.grades) && e.grades.some((g) => typeof g === 'number' && grades.has(g)))
    .filter((e) => e.faction === undefined || factions.has(str(e.faction)))
    .map((e) => row(e, str(e.rank)))
    .sort(byId)
    .slice(0, DESIGNER_ENEMIES_MAX)

  const items: DesignerRow[] = winners(view, 'item')
    .filter((i) => DESIGNER_ITEM_CATEGORIES.includes(str(i.category)) && (gradeOf(i) ?? 1) <= maxGrade)
    .map((i) => row(i, str(i.category)))
    .sort(byId)
    .slice(0, DESIGNER_ITEMS_MAX)

  const rule = winners(view, 'story_rule').find((r) => r.id === 'default')
  const boardTextMax = rule && typeof rule.board_text_max === 'number' ? rule.board_text_max : 40

  return {
    districts: districts.map((d) => row(d, typeof d.grade === 'number' ? `等級 ${d.grade}` : '')).sort(byId),
    blocks,
    sites,
    npcs,
    people: personRows,
    factions: winners(view, 'faction').map((f) => row(f, str(f.class))).sort(byId),
    attrs: winners(view, 'attribute').map((a) => row(a, str(a.desc))).sort(byId),
    skills: winners(view, 'skill').map((s) => row(s, str(s.desc))).sort(byId),
    enemies,
    defeats: isAdultDesign(settings) ? winners(view, 'defeat_event').map((d) => row(d, str(d.kind))).sort(byId) : [],
    items,
    boardTextMax,
  }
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
