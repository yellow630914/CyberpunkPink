// MOSS-Image 的版面 JSON（0bn；照 ElondiaRPG 的 mossLayout.ts 移植，docs/systems/PROMPTS.md 10.4 節的「MOSS-Image」）。
// AI 只寫「相對版面」：整張圖的描述、每個框佔畫面的百分比（x、y 各 0～100，原點在左上）；
// 程式依這一遍的畫布換算成 MOSS 要的座標（原點在畫面中心、單位是像素、[y1, x1, y2, x2]），高解析修復的第二遍換成放大後的畫布再算一次。
// AI 沒給框、給錯（超出範圍、左右寫反、太小）時由這裡修正；整段不是 JSON 時整段當描述，框由 defaultLayout 補。
// H5：這裡只整理版面的形狀（數字、範圍、標籤種類），不看描述文字的內容、不改寫、不擋。

export type LayoutLabel = 'character' | 'object' | 'text'
export const LAYOUT_LABELS: readonly LayoutLabel[] = ['character', 'object', 'text']

/** 一個框：x、y 是佔畫面的範圍（百分比，原點在左上） */
export interface LayoutItem {
  label: LayoutLabel
  caption: string
  x: [number, number]
  y: [number, number]
  /** label 是 text 時要畫出來的字 */
  text?: string
}

/** 相對版面（AI 寫的、程式組的；送出前換算成 MOSS 的版面 JSON） */
export interface RelativeLayout {
  /** 整張圖的描述（畫風、場景、鏡頭、光線、配色；人物細節寫在框裡） */
  caption: string
  items: LayoutItem[]
  /** 這張圖專屬的負面提示詞（接在這一張的負面後面） */
  negative?: string
}

/** 最多幾個框 */
export const LAYOUT_MAX_ITEMS = 24
/** 框的最小邊長（百分比） */
export const LAYOUT_MIN_SPAN = 3
/** latent 的邊長要是 16 的倍數（flux2 的 VAE） */
export const MOSS_LATENT_STEP = 16

const clamp = (v: number): number => Math.min(100, Math.max(0, v))
const str = (v: unknown, max = 2000): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const trimTail = (s: string): string => s.trim().replace(/[,，\s]+$/, '')

/** 一段範圍：[a, b]、"35-65"、"35–65%"；ratio 為真時是 0～1 的比例 */
function span(v: unknown, ratio: boolean): [number, number] | undefined {
  let pair: unknown[] | undefined
  if (Array.isArray(v)) pair = v
  else if (typeof v === 'string') pair = v.replace(/%/g, '').split(/\s*[-–~～,，]\s*/)
  if (!pair || pair.length < 2) return undefined
  let [a, b] = [Number(pair[0]), Number(pair[1])]
  if (!Number.isFinite(a) || !Number.isFinite(b)) return undefined
  if (ratio) [a, b] = [a * 100, b * 100]
  ;[a, b] = [clamp(Math.min(a, b)), clamp(Math.max(a, b))]
  // 太窄的框撐開到最小邊長（以中心為準，不超出畫面）
  if (b - a < LAYOUT_MIN_SPAN) {
    const mid = Math.min(100 - LAYOUT_MIN_SPAN / 2, Math.max(LAYOUT_MIN_SPAN / 2, (a + b) / 2))
    ;[a, b] = [mid - LAYOUT_MIN_SPAN / 2, mid + LAYOUT_MIN_SPAN / 2]
  }
  return [Math.round(a * 10) / 10, Math.round(b * 10) / 10]
}

/** 從文字裡挑出第一個 { 到最後一個 } 之間的 JSON 物件（容忍程式碼框與前後的說明）；回傳物件與它前後的字。 */
function jsonObject(text: string): { obj: Record<string, unknown>; before: string; after: string } | undefined {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return undefined
  try {
    const v = JSON.parse(text.slice(start, end + 1)) as unknown
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
    return { obj: v as Record<string, unknown>, before: text.slice(0, start), after: text.slice(end + 1) }
  } catch {
    return undefined
  }
}

/** 整理一個框：x、y 各一段範圍，或 box: [x1, y1, x2, y2]；數字都不超過 1 時當成比例。沒有描述、沒有範圍的回 undefined。 */
export function sanitizeItem(raw: unknown): LayoutItem | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const caption = str(r.caption ?? r.prompt ?? r.description, 1200)
  if (!caption) return undefined
  const box = Array.isArray(r.box) && r.box.length >= 4 ? r.box.map(Number) : undefined
  const nums = box ?? [...(Array.isArray(r.x) ? r.x : []), ...(Array.isArray(r.y) ? r.y : [])].map(Number)
  const ratio = nums.length >= 4 && nums.every((n) => Number.isFinite(n) && Math.abs(n) <= 1)
  const x = box ? span([box[0], box[2]], ratio) : span(r.x, ratio)
  const y = box ? span([box[1], box[3]], ratio) : span(r.y, ratio)
  if (!x || !y) return undefined
  const text = str(r.text, 60)
  let label: LayoutLabel = LAYOUT_LABELS.includes(r.label as LayoutLabel) ? (r.label as LayoutLabel) : 'object'
  // 文字框一定要有字；沒寫字的當成一般物件
  if (label === 'text' && !text) label = 'object'
  return { label, caption, x, y, ...(label === 'text' ? { text } : {}) }
}

/**
 * 讀相對版面：AI 的回覆（JSON）或程式組好的 JSON。不是 JSON 時整段當成描述、沒有框。
 * JSON 前後多出來的字（例如引擎接在前面的畫風、後面的微調）併進描述：前面的接在前，後面的接在後。
 */
export function parseLayout(text: string): RelativeLayout {
  const found = jsonObject(text)
  if (!found) return { caption: text.trim(), items: [] }
  const o = found.obj
  // 也接受 MOSS 原本的寫法（summary.caption）
  const summary = o.summary && typeof o.summary === 'object' ? (o.summary as Record<string, unknown>).caption : undefined
  const own = str(o.caption ?? summary ?? o.prompt, 8000)
  const items = (Array.isArray(o.items) ? o.items : []).map(sanitizeItem).filter((x): x is LayoutItem => !!x).slice(0, LAYOUT_MAX_ITEMS)
  const negative = Array.isArray(o.negative) ? o.negative.filter((x) => typeof x === 'string').join(', ') : str(o.negative, 1000)
  if (!own && !items.length) return { caption: text.trim(), items: [] }
  // 程式碼框的圍欄不算描述
  const outside = (t: string): string => trimTail(t.replace(/```[a-z]*/gi, '').replace(/^[\s,，]+/, ''))
  const caption = [outside(found.before), own, outside(found.after)].filter(Boolean).join(', ')
  return { caption, items, ...(negative ? { negative } : {}) }
}

/** 這段文字裡有相對版面（JSON 物件，有描述或框）嗎 */
export function isLayout(text: string): boolean {
  const o = jsonObject(text)?.obj
  return !!o && (typeof o.caption === 'string' || Array.isArray(o.items) || !!o.summary)
}

/** 相對版面寫成文字（存在紀錄裡，送出前再換算） */
export function layoutText(l: RelativeLayout): string {
  return JSON.stringify({ caption: l.caption, items: l.items, ...(l.negative ? { negative: l.negative } : {}) })
}

/**
 * 在提示詞後面加幾個詞（例如微調的 smile, happy）：版面的話接在整張圖的描述（caption）後面，一般的提示詞接在最後。
 * 版面接在 JSON 後面的字讀的時候雖然會併進描述，但存下來的文字還是乾淨的 JSON 比較好。
 */
export function appendPrompt(prompt: string, ...extra: Array<string | undefined>): string {
  const add = extra.map((x) => x?.trim()).filter(Boolean).join(', ')
  if (!add) return prompt
  if (!isLayout(prompt)) return [prompt.trim(), add].filter(Boolean).join(', ')
  const l = parseLayout(prompt)
  return layoutText({ ...l, caption: [trimTail(l.caption), add].filter(Boolean).join(', ') })
}

/** 換算成 MOSS 的版面 JSON：畫布 width × height，prefix（若有）接在描述前面 */
export function mossLayoutJson(l: RelativeLayout, width: number, height: number, prefix = ''): string {
  const px = (pct: number, size: number): number => Math.round((pct / 100) * size - size / 2)
  const caption = [trimTail(prefix), l.caption.trim()].filter(Boolean).join(', ')
  return JSON.stringify({
    summary: { meta: ['illustration'], canvas: 'single', caption },
    items: l.items.map((it) => ({
      label: it.label,
      caption: it.caption,
      ...(it.label === 'text' && it.text ? { text: it.text } : {}),
      bbox: [px(it.y[0], height), px(it.x[0], width), px(it.y[1], height), px(it.x[1], width)],
    })),
    bbox_coord_space: 'abs_centralized',
    bbox_format: 'yxyx',
  })
}

/** 高解析修復第二遍的畫布：放大後取 16 的倍數 */
export function enlargedCanvas(width: number, height: number, scale: number): { w: number; h: number } {
  const f = (v: number): number => Math.max(MOSS_LATENT_STEP, Math.round((v * scale) / MOSS_LATENT_STEP) * MOSS_LATENT_STEP)
  return { w: f(width), h: f(height) }
}

// ---- 沒有框時的預設框 ----

/** 單人立繪（直的畫布）：人物居中，上下幾乎滿版 */
export const PORTRAIT_BOX: Pick<LayoutItem, 'x' | 'y'> = { x: [20, 80], y: [3, 100] }

/**
 * 一張圖裡第 index 個、共 count 個人的預設框：有中心點（0～1）時以它為中心，沒有時從左到右平均分。
 * 人多時框窄一點、不讓框大面積重疊。
 */
export function characterBox(index: number, count: number, center?: { x: number; y: number }): Pick<LayoutItem, 'x' | 'y'> {
  const n = Math.max(1, count)
  const half = n <= 1 ? 25 : n === 2 ? 24 : n === 3 ? 17 : 12
  const cx = center && Number.isFinite(center.x) ? Math.min(1, Math.max(0, center.x)) * 100 : ((index + 0.5) / n) * 100
  // 靠邊時把整個框推回畫面裡，寬度不變
  const lo = Math.min(100 - 2 * half, Math.max(0, cx - half))
  return { x: [Math.round(lo * 10) / 10, Math.round((lo + 2 * half) * 10) / 10], y: n >= 3 ? [15, 98] : [8, 100] }
}

export interface LayoutChar { prompt: string; center?: { x: number; y: number } }

/**
 * 把引擎給的請求整理成相對版面（AI 的版面優先，缺的補預設）：
 * - positive 裡有版面 JSON：用它的描述與框（前後多出來的字併進描述）；
 * - 不是 JSON：整段 positive 當描述；
 * - 沒有任何人物框時：有 chars（一張多人分開描述）就每人一個框（描述是那個人的提示詞）；沒有 chars 又是直的畫布（立繪），整段描述當唯一一個人物框；橫的畫布沒有人物就只有描述。
 */
export function defaultLayout(positive: string, chars: readonly LayoutChar[] | undefined, width: number, height: number): RelativeLayout {
  const l = parseLayout(positive)
  if (l.items.some((i) => i.label === 'character')) return l
  const list = (chars ?? []).filter((c) => c.prompt.trim())
  const figures: LayoutItem[] = list.length
    ? list.map((c, i) => ({ label: 'character' as const, caption: c.prompt.trim().slice(0, 1200), ...characterBox(i, list.length, c.center) }))
    : height > width && l.caption ? [{ label: 'character' as const, caption: l.caption.slice(0, 1200), ...PORTRAIT_BOX }] : []
  return { ...l, items: [...figures, ...l.items].slice(0, LAYOUT_MAX_ITEMS) }
}

// ---- 給 AI 的寫法（預處理規則用；程式不看內容）----

/** caption 的寫法 */
export const MOSS_WRITING_RULES = [
  'caption 的寫法（英文）：',
  '- 開頭一行 Danbooru 標籤：人數與性別 → 外貌 → 服裝 → 動作與姿勢 → 構圖與鏡頭 → 場景（畫質詞與畫風由程式另外接，不要寫）。',
  '- 接著一句話總述這張圖（誰、在哪裡、在做什麼）。',
  '- 再分段寫自然語言，每段以標題開頭：Composition & Pose:（鏡頭距離、角度、人物在畫面的位置與姿勢）、Hair & Head Accessories:、Face & Expression:、Clothing & Details:（服裝逐件寫顏色、花紋、位置）、Lighting & Color:（光從哪來；配色寫主次：主色、輔色、點綴色，誰是最暗、誰是最亮的形狀）、Background:。',
  '- 鏡頭寫具體，例如 seen from a high angle from her left side, about 60 degrees off the front；a wide straight-on shot, horizontals level and verticals straight。不要寫 photograph（會畫成照片裡的照片）。',
  '- 不想出現的物件不要寫進 caption，連「沒有」「without」都不要寫（寫了反而會畫出來），放進 negative。屬性可以在 caption 糾正，同時把錯的版本放進 negative，例如 caption 寫 an armband (purple, not red)、negative 放 red armband。',
  '- 一陣風、一道光這類故事錨點要讓頭髮、衣物、落葉往同一個方向。',
].join('\n')

/** 框的寫法 */
export const MOSS_LAYOUT_RULES = [
  'items（框）的寫法：',
  '- 每個框佔畫面的範圍用百分比寫：x 是 [左, 右]、y 是 [上, 下]，原點在畫面左上角，0～100。不要寫像素。',
  '- label 只能是 character（人）、object（物件、身體部位、場景元素）、text（畫面上要出現的字，另外加 "text" 欄位寫那串字）。',
  '- 每個人一個 character 框，caption 寫這個人在這個鏡頭看得到的外觀、服裝、表情與姿勢（看不到的部位與素材不寫）。臉、每一隻看得到的手、手上拿的東西這類容易畫錯的部位各一個 object 框，caption 寫清楚在做什麼；畫面外、被擋住的部位不給框。重要的場景元素也可以各一個框。',
  '- 所有框的方向、左右要一致，一處矛盾就會畫反；框的位置要符合鏡頭與構圖。',
].join('\n')

/** 交給 AI 的完整指示：輸出格式、caption 與框的寫法。放進生圖預處理（image_prompt）的規則段落用。 */
export const MOSS_LAYOUT_INSTRUCTIONS = [
  '只輸出一個 JSON 物件，不要任何說明或程式碼框：',
  '{"caption": "整張圖的描述", "items": [{"label": "character", "caption": "這個人", "x": [20, 80], "y": [4, 100]}, {"label": "object", "caption": "her face, …", "x": [40, 60], "y": [8, 30]}], "negative": "這張圖專屬的負面標籤，逗號分隔"}',
  MOSS_WRITING_RULES,
  MOSS_LAYOUT_RULES,
].join('\n')
