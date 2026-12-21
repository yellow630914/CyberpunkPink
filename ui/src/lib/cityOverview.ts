import type { CityGraph } from '@engine/src/features/world'

/**
 * 城市頁的全城圖（0li-B）：把引擎已經有的資料標到「區」上，不推算、不判斷。
 * 現在在哪一區（worldView）、住處在哪一區（residence 內容資料的 district）、進行中任務與委託的目標所在區
 * （任務日誌開著的任務點的 where、進行中的委託的 commission.district／block）、已知還沒做的線索所在區（leadLog 的 district）。
 * 這裡只做「街區／設施 → 區」的對照與分組，標記的種類與文字給畫面用。
 */
export type MarkKind = 'here' | 'home' | 'quest' | 'lead'
export interface OverviewMark { kind: MarkKind; /** 圖例與標籤上的字（形狀之外另有文字，不只靠顏色） */ label: string; /** 這一種標記在這一區的名字（任務名、線索提示…）；你在這、住處沒有 */ names: string[] }
export interface OverviewDistrict { id: string; name: string; x: number | null; y: number | null; marks: OverviewMark[] }

export const MARK_LABEL: Record<MarkKind, string> = { here: '你在這', home: '住處', quest: '任務', lead: '線索' }
/** 標記的順序（也是圖例的順序） */
export const MARK_ORDER: MarkKind[] = ['here', 'home', 'quest', 'lead']

/** 任務日誌裡一個開著的任務點的位置（引擎的 QuestWhere，只取要用的欄位） */
export interface OverviewWhere { kind: string; id: string }
export interface OverviewQuest { title: string; open: Array<{ where: OverviewWhere | null }> }
export interface OverviewJob { title: string; commission: { district?: string; block?: string } }
export interface OverviewLead { hint: string; district: string | null }

export interface OverviewInput {
  graph: Pick<CityGraph, 'districts' | 'blocks'>
  /** 區的位置（內容資料的 map_x、map_y）與名字；順序照 graph.districts */
  position: (district: string) => { x: number | null; y: number | null }
  hereDistrict: string | null
  /** 住處所在的區（住處內容的 district）；沒有住處是 null */
  homeDistrict: string | null
  /** 進行中的任務線（status active）；已完成與停住的不給 */
  quests: OverviewQuest[]
  jobs: OverviewJob[]
  /** 已知、還沒做的線索 */
  leads: OverviewLead[]
  /** 地點（site、area）所在的區：內容資料有寫才有，沒寫是 null */
  placeDistrict?: (kind: string, id: string) => string | null
}

export function overviewDistricts(inp: OverviewInput): OverviewDistrict[] {
  const known = new Set(inp.graph.districts.map(d => d.id))
  const blockDistrict = new Map(inp.graph.blocks.map(b => [b.id, b.district]))
  const questNames = new Map<string, string[]>()
  const leadNames = new Map<string, string[]>()
  const put = (m: Map<string, string[]>, district: string | null | undefined, name: string) => {
    if (!district || !known.has(district)) return
    const list = m.get(district) ?? []
    if (!list.includes(name)) list.push(name)
    m.set(district, list)
  }
  const whereDistrict = (w: OverviewWhere): string | null => {
    switch (w.kind) {
      case 'block': case 'bridge': return blockDistrict.get(w.id) ?? null
      case 'district': return w.id
      case 'home': return inp.homeDistrict
      case 'site': case 'area': return inp.placeDistrict?.(w.kind, w.id) ?? null
      default: return null
    }
  }
  for (const q of inp.quests) for (const n of q.open) if (n.where) put(questNames, whereDistrict(n.where), q.title)
  for (const j of inp.jobs) put(questNames, (j.commission.block ? blockDistrict.get(j.commission.block) : undefined) ?? j.commission.district, j.title)
  for (const l of inp.leads) put(leadNames, l.district, l.hint)
  return inp.graph.districts.map(d => {
    const marks: OverviewMark[] = []
    if (d.id === inp.hereDistrict) marks.push({ kind: 'here', label: MARK_LABEL.here, names: [] })
    if (d.id === inp.homeDistrict) marks.push({ kind: 'home', label: MARK_LABEL.home, names: [] })
    const q = questNames.get(d.id); if (q) marks.push({ kind: 'quest', label: MARK_LABEL.quest, names: q })
    const l = leadNames.get(d.id); if (l) marks.push({ kind: 'lead', label: MARK_LABEL.lead, names: l })
    const p = inp.position(d.id)
    return { id: d.id, name: d.name, x: p.x, y: p.y, marks }
  })
}
