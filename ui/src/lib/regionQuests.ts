import type { QuestLogGroup, QuestMarker, QuestWhere } from '@engine/src/features/quest'

/**
 * 區域地圖的任務標籤（0lj-E）：把引擎已經有的任務資料對到「街區」上，不判斷、不推算。
 * 來源：這一塊街區的任務標記（questMarkers，含還沒接的開頭與牆報；只有你站的這一塊）、任務日誌裡開著的任務點與「下一步」
 * （where 寫在街區、橋接區、要地、任務區域、住處的）、進行中的委託（commission.block）。
 * 沒寫位置的（找人談、整個區、網內）不標。文字是引擎給的：任務名、任務點名、還缺什麼；這裡只拼起來。
 */
export interface BlockQuestItem { key: string; role: 'start' | 'report'; urgent: boolean; text: string; /** 這一步在等什麼（引擎的說明句） */ waiting?: string }
export interface BlockQuests { count: number; urgent: boolean; /** 有可以開始的就畫三角，其餘是圓（和主畫面的標記一致） */ icon: 'start' | 'report'; items: BlockQuestItem[] }

export interface BlockQuestInput {
  /** 你站的這一塊街區的標記（引擎的 questMarkers） */
  markers: QuestMarker[]
  hereBlock: string | null
  groups: readonly QuestLogGroup[]
  jobs: ReadonlyArray<{ id: string; title: string; commission: { block?: string; district?: string } }>
  /** 要地、任務區域所在的街區（內容資料的 block）；沒寫是 null */
  placeBlock?: (kind: string, id: string) => string | null
  /** 住處所在的街區 */
  homeBlock?: string | null
  tidy?: (t: string) => string
}

const rank = (i: BlockQuestItem): number => (i.role === 'start' ? 0 : 1)

export function blockOfWhere(w: Pick<QuestWhere, 'kind' | 'id'>, inp: Pick<BlockQuestInput, 'placeBlock' | 'homeBlock'>): string | null {
  switch (w.kind) {
    case 'block': case 'bridge': return w.id
    case 'site': case 'area': return inp.placeBlock?.(w.kind, w.id) ?? null
    case 'home': return inp.homeBlock ?? null
    default: return null
  }
}

export function questsByBlock(inp: BlockQuestInput): Record<string, BlockQuests> {
  const tidy = inp.tidy ?? ((t: string) => t)
  const lists = new Map<string, BlockQuestItem[]>()
  const seen = new Set<string>()
  const put = (block: string | null, it: BlockQuestItem) => {
    if (!block || seen.has(it.key)) return
    seen.add(it.key)
    const l = lists.get(block) ?? []
    l.push(it)
    lists.set(block, l)
  }
  if (inp.hereBlock) for (const m of inp.markers) put(inp.hereBlock, { key: `${m.quest}/${m.node ?? ''}`, role: m.role, urgent: m.status === 'urgent', text: tidy(m.title) })
  for (const g of inp.groups) for (const q of g.quests) {
    if (q.status !== 'active') continue
    for (const n of q.open) {
      if (!n.where) continue
      put(blockOfWhere(n.where, inp), { key: `${q.id}/${n.node}`, role: 'report', urgent: !!n.deadline?.urgent, text: tidy(`${q.title}：${n.title}`), ...(n.waiting ? { waiting: n.waiting } : {}) })
    }
    if (q.open.length === 0) for (const n of q.next ?? []) {
      if (!n.where) continue
      put(blockOfWhere(n.where, inp), { key: `${q.id}/${n.node}`, role: 'report', urgent: false, text: tidy(`${q.title}：${n.title}`), waiting: n.why })
    }
  }
  for (const j of inp.jobs) put(j.commission.block ?? null, { key: `job/${j.id}`, role: 'report', urgent: false, text: tidy(`委託：${j.title}`) })
  const out: Record<string, BlockQuests> = {}
  for (const [b, list] of lists) {
    const items = [...list].sort((a, c) => rank(a) - rank(c))
    out[b] = { count: items.length, urgent: items.some(i => i.urgent), icon: items.some(i => i.role === 'start') ? 'start' : 'report', items }
  }
  return out
}

/** 一張卡最多列幾條；多的寫「還有 N 件」 */
export const TIP_MAX = 4
export const moreText = (b: BlockQuests, max = TIP_MAX): string | null => (b.count > max ? `還有 ${b.count - max} 件` : null)
