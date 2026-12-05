// L4 規則核心：寫到的風格查不查得到（M7-small-7，dev/adr/0062）。內容載入之後的資料檢查，只警告、不擋。
//
// 風格表是規則表 style_tag（core/content/styles.ts）。這裡收兩種寫法：
//   1. 內容種類自己的欄位：種類登記了 styles（ContentKindDef.styles；物品的 style_pick.from 與 style.tag、設計圖的 style.tag、零件的 style_tag、
//      SKIN 的 style……），登錄表的 styleRefs 列出來。
//   2. 條件：每一筆內容裡任何深度、kind 是登記了 styles 的條件（ConditionDef.styles；style、skin_style、has_outfit、wearing……）的物件。
// 查不到的每一處一句，開頭是「<種類>/<id>：」（packWarnings 照它找是哪個包）。風格表是空的（沒有規則包的世界、只測一個功能的測試）不查。
// 為什麼只警告：查不到的風格只是沒有名字、對不上任何服裝，引擎不會壞；玩家匯入的東西照原樣收（dev/project.md 最高準則），寫錯的由載入報告告訴他。

import { STYLE_KIND, styleIds } from '../content/styles'
import type { ContentRegistry } from '../content/registry'
import { isRecord } from '../util/sanitize'
import type { ConditionRegistry } from './conditions'

/** 一處寫到的風格：哪一筆、在哪裡、寫的是哪個 id。cond 是條件的種類（欄位的沒有）。 */
export interface StyleRef {
  kind: string
  id: string
  /** 欄位的位置（style_tag、style_pick.from[0]）或條件的位置（requires.of[1]） */
  at: string
  style: string
  cond?: string
}

/** 在一個值裡找寫了風格的條件（任何深度；陣列與物件都往下走）。 */
function walk(conditions: Pick<ConditionRegistry, 'stylesOf'>, v: unknown, at: string, out: Array<{ at: string; cond: string; style: string }>): void {
  if (Array.isArray(v)) return v.forEach((x, i) => walk(conditions, x, `${at}[${i}]`, out))
  if (!isRecord(v)) return
  if (typeof v.kind === 'string') for (const style of conditions.stylesOf(v)) out.push({ at, cond: v.kind, style })
  for (const [key, x] of Object.entries(v)) walk(conditions, x, at ? `${at}.${key}` : key, out)
}

/** 每一筆內容寫到的風格（欄位的在前，條件的在後；各自照種類註冊的順序、每一種照存的順序）。不看風格表。唯讀。 */
export function styleRefs(k: { content: ContentRegistry; conditions: Pick<ConditionRegistry, 'stylesOf'> }): StyleRef[] {
  const out: StyleRef[] = k.content.styleRefs().map((r) => ({ kind: r.kind, id: r.id, at: r.field, style: r.style }))
  for (const kind of k.content.kindIds()) {
    for (const e of k.content.list(kind)) {
      const found: Array<{ at: string; cond: string; style: string }> = []
      walk(k.conditions, e, '', found)
      for (const f of found) out.push({ kind, id: e.id, at: f.at, style: f.style, cond: f.cond })
    }
  }
  return out
}

/**
 * 風格表查不到的每一處一句警告（Feature.warnings 的寫法；contentWarnings 接在功能的警告後面）。風格表是空的不查。唯讀。
 * 例：「event/ev_x：requires.of[1] 的條件 style 寫的風格「女僕」不在風格表（style_tag）裡……」
 */
export function styleWarnings(k: { content: ContentRegistry; conditions: Pick<ConditionRegistry, 'stylesOf'> }): string[] {
  const known = new Set(styleIds(k.content))
  if (known.size === 0) return []
  const tail = `不在風格表（${STYLE_KIND}）裡：沒有名字可以顯示，也對不上任何服裝。風格的 id 照 LEWD_SYSTEM 第 2 節（英文小寫加底線，不寫中文名）；要新的風格，在 ${STYLE_KIND} 加一筆。`
  return styleRefs(k)
    .filter((r) => !known.has(r.style))
    .map((r) => `${r.kind}/${r.id}：${r.cond ? `${r.at || '這一筆'} 的條件 ${r.cond}` : r.at} 寫的風格「${r.style}」${tail}`)
}
