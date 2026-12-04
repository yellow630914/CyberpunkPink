// 把匯入的結果放進一份提示詞組（給 M7-st-chat、M7-ui-st；PROMPTS 2.6「一個提示詞組只有一個匯入區塊」「要換就重新匯入覆蓋」）。
// 純函式：不改傳進來的提示詞組，回傳新的一份。
// - imported：整個換成這一次的 block 加 on（預設 true；開著時寫正文的內建文風自動停用，那是組裝的事）。
// - regex：先拿掉之前匯入的（from 是 SillyTavern），再接上這一次的。
// - clean：沒寫的從預設清單起算；這一次的標籤裡清單沒有的接在後面（已經有的不動，玩家改過的模式照留）。
// - lore：Promptset.lore.added 裡 id 相同的整筆換掉、新的接在後面；overrides 不動。

import { isRecord } from '../../core'
import { DEFAULT_CLEAN_TAGS } from '../../shell'
import type { Promptset } from '../../shell'
import type { StImportResult } from './types'
import { ST_FROM } from './types'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

export function applyStImport(set: Promptset, result: StImportResult, opts: { on?: boolean } = {}): Promptset {
  const out = clone(set)
  if (!result.ok) return out
  if (result.block) {
    out.imported = { ...clone(result.block), on: opts.on ?? true }
    out.regex = [...out.regex.filter((x) => x.from !== ST_FROM), ...clone(result.regex)]
  }
  if (result.cleanTags.length) {
    const clean = out.clean ? [...out.clean] : DEFAULT_CLEAN_TAGS.map((t) => ({ ...t }))
    for (const t of result.cleanTags) if (!clean.some((c) => c.tag === t.tag)) clean.push({ ...t })
    out.clean = clean
  }
  if (result.lore.length) {
    const lore = isRecord(out.lore) ? out.lore : {}
    const added = Array.isArray(lore.added) ? [...lore.added] : []
    for (const e of result.lore) {
      const i = added.findIndex((a) => isRecord(a) && a.id === e.id)
      if (i >= 0) added[i] = clone(e)
      else added.push(clone(e))
    }
    out.lore = { ...lore, added }
  }
  return out
}
