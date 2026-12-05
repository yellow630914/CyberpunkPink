// L2 內容：服裝的風格。兩件事都在這裡：
//
// 一、風格表（M7-small-7，dev/adr/0063）：規則表 style_tag，一個風格一筆 { id, name, desc?, tendency? }，資料在規則包 engine/data/rules/style_tags.json
//    （LEWD_SYSTEM 第 2 節的風格表）。可蓋（overridable）：後面的包同 id 整筆取代（改名字、說明），新的 id 就是新的風格——基本世界與玩家的包都能加。
//    風格的 id 是寫在別處的那些：設計圖與物品的 style.tag、外皮零件的 style_tag、SKIN 的 style、條件 style／skin_style 的 tag、has_outfit 的 style、
//    wearing 子句的 style、style_pick 的 from、實例資料的 data.style／data.styles。誰寫了查不到的 id，載入之後只**警告**（core/rules/styleRefs.ts），不擋：
//    查不到的風格只是沒有名字、對不上任何服裝，不會壞；玩家匯入的東西照原樣收（dev/project.md 最高準則）。
//    介面讀 styleList（全部）與 styleChoices（照 style_pick 的 from），名字讀 styleName；查不到的退回 id。
//
// 二、拿到的時候要選風格的道具（ItemEntry.style_pick；M7-tuning-core MA13，dev/adr/0061 第七節）。
//    一夜限定的換裝包「買的時候選一個風格」、快速換裝「存三套風格」（ITEMS 第 9 節）：選的風格寫進那一疊的實例資料——
//    一個寫 data.style（字串），兩個以上寫 data.styles（字串的陣列）；features/gear 的條件 has_outfit 讀這兩格（gear/outfit.ts）。
//    誰問玩家選、誰寫：賣它的 features/trade（購物車的列帶 styles）與核心的效果 item（styles，任務報酬、AI 給的）；兩邊都用這裡的檢查與寫法。
//    from 寫了就只能從裡面選；沒寫是風格表裡的任何一個（trade 傳 styleIds 進 chosenStyleProblems 查；風格表是空的不查）。

import { isRecord } from '../util/sanitize'
import type { ContentEntry, ContentRegistry } from './registry'

/** 風格表的內容種類（規則表，可蓋）。 */
export const STYLE_KIND = 'style_tag'

/** 風格表的一筆（LEWD_SYSTEM 第 2 節的一列）。 */
export interface StyleEntry extends ContentEntry {
  /** 給玩家看的名字（例：女僕） */
  name: string
  /** 一兩句說明：這個風格底下有哪些子款（例：女僕裝，也包括執事的穿著。）；給編輯器與 AI 看，選填 */
  desc?: string
  /** 這個風格同時是扮相軸的傾向標籤（LEWD_SYSTEM 1.1 節：帶流竄 AI 的風格；沒有的只是穿著）。沒寫是否 */
  tendency?: boolean
}

/** 給介面的一列：id、名字（查不到的是 id）、是不是扮相的傾向。（不叫 StyleRow：studio/prompts 的 StyleRow 是文風） */
export interface StyleTagRow {
  id: string
  name: string
  tendency: boolean
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 風格表一筆的格式（id 的格式與重複由登錄表查）。多的鍵照收（規則表式的資料：沒有人讀而已）。 */
export function styleEntryProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name（給玩家看的名字）')
  if (e.desc !== undefined && !isText(e.desc)) p.push('desc 要是完整的句子（選填）')
  if (e.tendency !== undefined && typeof e.tendency !== 'boolean') p.push('tendency 要是 true 或 false（選填）')
  return p
}

/** 建 kernel 時註冊風格表（owner 是 core；可蓋）。registerCoreKinds 呼叫。 */
export function registerStyleKind(content: ContentRegistry): void {
  content.defineKind<StyleEntry>({ kind: STYLE_KIND, owner: 'core', overridable: true, validate: styleEntryProblems })
}

type StyleContent = Pick<ContentRegistry, 'hasKind' | 'list' | 'get'>

const rowOf = (e: StyleEntry): StyleTagRow => ({ id: e.id, name: isText(e.name) ? e.name : e.id, tendency: e.tendency === true })

/** 風格表的每一筆，照載入的順序（同 id 被後面的包取代時留在原位）。沒有這個種類或是空的回空陣列。唯讀。 */
export function styleList(content: StyleContent): StyleTagRow[] {
  return content.hasKind(STYLE_KIND) ? content.list<StyleEntry>(STYLE_KIND).map(rowOf) : []
}

/** 風格表裡所有的 id（styleList 的 id）。 */
export function styleIds(content: StyleContent): string[] {
  return styleList(content).map((r) => r.id)
}

/** 這個風格的名字；風格表查不到是 null（呼叫的人自己決定要退回 id 還是通用的一句）。 */
export function styleName(content: StyleContent, id: string): string | null {
  if (!content.hasKind(STYLE_KIND)) return null
  const e = content.get<StyleEntry>(STYLE_KIND, id)
  return e && isText(e.name) ? e.name : null
}

/**
 * 拿到這件道具時能選的風格（介面的選風格面板讀）：pick 寫了 from 就是 from 的那幾個（照 from 的順序；風格表查不到的名字是 id、tendency 是否），
 * 沒寫 from（或沒給 pick）是整張風格表（styleList）。和 chosenStyleProblems 收的一樣。唯讀。
 */
export function styleChoices(content: StyleContent, pick?: Pick<StylePick, 'from'>): StyleTagRow[] {
  if (!pick?.from) return styleList(content)
  const known = new Map(styleList(content).map((r) => [r.id, r]))
  return pick.from.map((id) => known.get(id) ?? { id, name: id, tendency: false })
}

/** 寫成 { tag, value } 的風格（設計圖、物品、SKIN 的 style）裡的 tag；不是這個形狀（含 'from_skin'、字串）回 null。 */
export function styleTagOf(v: unknown): string | null {
  return isRecord(v) && isText(v.tag) ? v.tag : null
}

// ---- 拿到時選風格（style_pick） ----

/** 一件道具最多存幾個風格（快速換裝的三套）。 */
export const STYLE_PICK_MAX = 3

export interface StylePick {
  /** 要選幾個（1～3） */
  count: number
  /** 只能從這幾個風格標籤裡選；沒寫是風格表裡的任何一個 */
  from?: string[]
}

/** 內容裡 style_pick 的格式。 */
export function stylePickProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['style_pick 要是 { count, from? }']
  const p: string[] = []
  for (const key of Object.keys(v)) if (!['count', 'from'].includes(key)) p.push(`style_pick 不認得的欄位 ${key}（可以寫：count、from）`)
  const count = v.count
  if (!(Number.isInteger(count) && (count as number) >= 1 && (count as number) <= STYLE_PICK_MAX)) p.push(`style_pick.count 要是 1～${STYLE_PICK_MAX} 的整數`)
  if (v.from !== undefined) {
    if (!(Array.isArray(v.from) && v.from.length > 0 && v.from.every(isText))) p.push('style_pick.from 要是風格標籤的陣列（至少一個）')
    else if (new Set(v.from).size !== v.from.length) p.push('style_pick.from 有重複的風格')
    else if (Number.isInteger(count) && v.from.length < (count as number)) p.push(`style_pick.from 只有 ${v.from.length} 個，不夠選 ${String(count)} 個`)
  }
  return p
}

/**
 * 選的風格對不對（一句一條，給玩家看）：pick 是那一件道具的 style_pick；沒有 style_pick 的道具不能選。
 * 要剛好選 count 個、不重複、不空；from 寫了就要在裡面。name 是道具的名字。
 * known 是風格表的 id（styleIds；M7-small-7）：from 沒寫時選的要在裡面；沒給或是空的不查（沒有風格表的世界）。
 */
export function chosenStyleProblems(pick: StylePick | undefined, styles: unknown, name: string, known?: readonly string[]): string[] {
  if (!pick) return [`${name}不用選風格。`]
  if (!(Array.isArray(styles) && styles.every(isText))) return [`${name}要選 ${pick.count} 個風格。`]
  if (styles.length !== pick.count) return [`${name}要選 ${pick.count} 個風格（選了 ${styles.length} 個）。`]
  if (new Set(styles).size !== styles.length) return [`${name}選的風格重複了。`]
  const pool = pick.from ?? (known && known.length > 0 ? known : undefined)
  const off = pool ? styles.filter((s) => !pool.includes(s)) : []
  return off.length ? [`${name}沒有「${off.join('、')}」這個風格可以選。`] : []
}

/** 選好的風格寫成實例資料：一個是 { style }，兩個以上是 { styles }。 */
export function styleData(styles: readonly string[]): Record<string, unknown> {
  return styles.length === 1 ? { style: styles[0]! } : { styles: [...styles] }
}
