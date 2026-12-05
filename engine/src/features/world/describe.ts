// L6 功能 world：地點的描述（k.prompts.desc 的 district、block、facility_type；M7-context-features；dev/adr/0036；DATA 1.4 節；PROMPTS 3.2、3.5 節）。
//
//   district       rank 10  summary、look、rulers、customs、street、landmarks    here：[所在的區]            links：district.factions 的順序（勢力）
//   block          rank 20  look                                                here：[所在的街區]          links：無
//   facility_type  rank 40  desc                                                here：站著的設施的種類      links：無
// read 的名字用內容的 name；欄位只收有字的字串（list 沒有）。描述的字原樣送，不篩選、不改寫（最高準則）。純讀。

import type { DescField, DescText, GameState, Kernel } from '../../core'
import { descFieldIssues } from '../../core'
import type { DistrictEntry } from './model'
import {
  BLOCK_DESC_FIELDS, BLOCK_KIND, DISTRICT_DESC_FIELDS, DISTRICT_KIND, FACILITY_TYPE_DESC_FIELDS, FACILITY_TYPE_KIND, OWNER,
  blockEntry, districtEntry, facilitiesOf,
} from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** 一筆內容的描述：名字加上照欄位順序、有字的欄位。 */
export function descTextOf(e: Record<string, unknown>, fields: readonly DescField[]): DescText {
  return { name: isText(e.name) ? e.name : String(e.id), fields: fields.flatMap((f): Array<[string, string]> => (isText(e[f.id]) ? [[f.id, e[f.id] as string]] : [])) }
}

/** 站著的設施的種類（location.facility 是標記 id；種類查街區的 facilities[標記].type）。沒站在設施上是 undefined。 */
export function facilityTypeHere(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'location'>): string | undefined {
  const marker = state.location.facility
  const block = blockEntry(k, state.location.block)
  const type = marker !== undefined && block ? facilitiesOf(block)[marker]?.type : undefined
  return isText(type) ? type : undefined
}

export function installDescribers(k: Kernel): void {
  const d = k.prompts.desc
  d.define({
    kind: DISTRICT_KIND, name: '區', owner: OWNER, role: 'place', rank: 10, fields: DISTRICT_DESC_FIELDS,
    read: (_s, id) => { const e = districtEntry(k, id); return e ? descTextOf(e as unknown as Record<string, unknown>, DISTRICT_DESC_FIELDS) : null },
    here: (s) => (s.location.district !== undefined ? [s.location.district] : []),
    links: (_s, id) => ((districtEntry(k, id) as DistrictEntry | undefined)?.factions ?? []).map((f) => ({ kind: 'faction', id: f })),
  })
  d.define({
    kind: BLOCK_KIND, name: '街區', owner: OWNER, role: 'place', rank: 20, fields: BLOCK_DESC_FIELDS,
    read: (_s, id) => { const e = blockEntry(k, id); return e ? descTextOf(e as unknown as Record<string, unknown>, BLOCK_DESC_FIELDS) : null },
    here: (s) => (s.location.block !== undefined ? [s.location.block] : []),
  })
  d.define({
    kind: FACILITY_TYPE_KIND, name: '設施', owner: OWNER, role: 'place', rank: 40, fields: FACILITY_TYPE_DESC_FIELDS,
    read: (_s, id) => { const e = k.content.get(FACILITY_TYPE_KIND, id) as Record<string, unknown> | undefined; return e ? descTextOf(e, FACILITY_TYPE_DESC_FIELDS) : null },
    here: (s) => { const t = facilityTypeHere(k, s); return t !== undefined ? [t] : [] },
  })
}

/** 內容種類的 fieldProblems（只丟那一欄；W10）：格式與硬上限。 */
export const districtFieldProblems = (e: Record<string, unknown>) => descFieldIssues(e, DISTRICT_DESC_FIELDS)
export const blockFieldProblems = (e: Record<string, unknown>) => descFieldIssues(e, BLOCK_DESC_FIELDS)
export const facilityTypeFieldProblems = (e: Record<string, unknown>) => descFieldIssues(e, FACILITY_TYPE_DESC_FIELDS)
