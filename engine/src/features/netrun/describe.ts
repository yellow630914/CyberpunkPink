// L6 功能 netrun：網內的區的描述（k.prompts.desc 的 net_region；M7-context-features；dev/adr/0036；DATA 1.4 節 P2；PROMPTS 3.2、3.5 節）。
//   net_region  rank 50  look    here：一趟網內的行程進行中時所在的區（NetRun.region），不在網內是空的    links：無
// 內建的區（DEFAULT_REGIONS，沒有對應的內容）沒有描述欄位，read 回 null。read 的名字用內容的 name。描述的字原樣送，不篩選、不改寫（最高準則）。純讀。
// 掛點 ai.net（0cv；dev/adr/0098）：一趟網內的行程進行中時回答所在的區（rank 20；固定子網用地圖的名字），ref 是上面這個描述的那一筆。

import type { GameState, Kernel, NetAnswer } from '../../core'
import { descFieldIssues } from '../../core'
import { runRegion } from './common'
import { ACT_FACE, NET_MAP_KIND, NET_REGION_DESC_FIELDS, OWNER, REGION_KIND, readRun } from './model'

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

/** 掛點 ai.net 的地點順序：網內的區（潛入 10 之內、深海的海域 30 之外）。 */
export const NET_PLACE_RANK = 20

/**
 * 掛點 ai.net 的回答（0cv）：一趟網內的行程進行中時，所在的區。名字：固定子網用 net_map 的 name，其餘用這一層的區的 name（runRegion：路線上是路線的區）；
 * ref 是 net_region 的那一筆（和描述的 here 同一個 id）。不在網內不回答。純讀。
 */
export function netAnswer(k: Kernel, state: GameState): NetAnswer | undefined {
  const run = readRun(state)
  if (!run) return undefined
  const region = runRegion(k, run)
  const fixed = run.fixed && k.content.hasKind(NET_MAP_KIND) ? (k.content.get(NET_MAP_KIND, run.fixed) as Record<string, unknown> | undefined) : undefined
  const name = isText(fixed?.name) ? fixed!.name as string : isText(region.name) ? region.name : run.region
  const what = run.kind === ACT_FACE ? '網內：委託的這一段在網路空間裡走' : fixed ? `網內的固定子網（${isText(region.name) ? region.name : run.region}）：竄網的這一趟正在走` : '網內的一個區：竄網的這一趟正在走'
  return { place: { rank: NET_PLACE_RANK, name, what, ref: { kind: REGION_KIND, id: run.region } } }
}
