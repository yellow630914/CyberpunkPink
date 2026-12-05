// L6 功能 sites：要地的描述（k.prompts.desc 的 site；M7-context-features；dev/adr/0036；DATA 1.4 節；PROMPTS 3.2、3.5 節）。
//   site  rank 30  summary、look    here：主角在要地裡（活動 site、run.kind 是 site）時那一處要地，不在是空的    links：要地的擁有者（owner；勢力）
// 任務區域（area）不是這一種描述。state.location 在要地裡不動（W95），所以區與街區的描述照樣在場景層，要地排在它們之後。
// read 的名字用內容的 name。描述的字原樣送，不篩選、不改寫（最高準則）。純讀。

import type { Kernel } from '../../core'
import { descFieldIssues } from '../../core'
import { KIND, OWNER, SITE_DESC_FIELDS, readRun, siteOf } from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

export function installDescribers(k: Kernel): void {
  k.prompts.desc.define({
    kind: KIND, name: '要地', owner: OWNER, role: 'place', rank: 30, fields: SITE_DESC_FIELDS,
    read: (_s, id) => {
      const e = siteOf(k, id) as (Record<string, unknown> & { name: string }) | null
      if (!e) return null
      return { name: e.name, fields: SITE_DESC_FIELDS.flatMap((f): Array<[string, string]> => (isText(e[f.id]) ? [[f.id, e[f.id] as string]] : [])) }
    },
    here: (s) => {
      const run = readRun(s)
      return run && run.kind === 'site' ? [run.id] : []
    },
    links: (_s, id) => {
      const owner = siteOf(k, id)?.owner
      return isText(owner) ? [{ kind: 'faction', id: owner }] : []
    },
  })
}

/** 內容種類的 fieldProblems（只丟那一欄；W10）：格式與硬上限。 */
export const siteFieldProblems = (e: Record<string, unknown>) => descFieldIssues(e, SITE_DESC_FIELDS)
