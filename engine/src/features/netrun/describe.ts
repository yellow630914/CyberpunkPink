// L6 功能 netrun：網內的區的描述（k.prompts.desc 的 net_region；M7-context-features；dev/adr/0036；DATA 1.4 節 P2；PROMPTS 3.2、3.5 節）。
//   net_region  rank 50  look    here：一趟網內的行程進行中時所在的區（NetRun.region），不在網內是空的    links：無
// 內建的區（DEFAULT_REGIONS，沒有對應的內容）沒有描述欄位，read 回 null。read 的名字用內容的 name。描述的字原樣送，不篩選、不改寫（最高準則）。純讀。

import type { Kernel } from '../../core'
import { descFieldIssues } from '../../core'
import { NET_REGION_DESC_FIELDS, OWNER, REGION_KIND, readRun } from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

export function installDescribers(k: Kernel): void {
  k.prompts.desc.define({
    kind: REGION_KIND, name: '網內的區', owner: OWNER, role: 'place', rank: 50, fields: NET_REGION_DESC_FIELDS,
    read: (_s, id) => {
      const e = k.content.get(REGION_KIND, id) as Record<string, unknown> | undefined
      if (!e) return null
      return { name: isText(e.name) ? e.name : id, fields: NET_REGION_DESC_FIELDS.flatMap((f): Array<[string, string]> => (isText(e[f.id]) ? [[f.id, e[f.id] as string]] : [])) }
    },
    here: (s) => { const run = readRun(s); return run ? [run.region] : [] },
  })
}

/** 內容種類的 fieldProblems（只丟那一欄；W10）：格式與硬上限。 */
export const regionFieldProblems = (e: Record<string, unknown>) => descFieldIssues(e, NET_REGION_DESC_FIELDS)
