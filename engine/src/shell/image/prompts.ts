// L7 外殼：生圖的提示詞（PROMPTS 10.1 節：預處理與分鏡的規則、畫風、標籤對照、負面提示詞、微調與尺寸的預設）。
// 這是提示詞組裡 image 那一塊的暫時格式：M7-core-prompts 定提示詞組的格式之後搬過去。
// **預設從資料讀**（M7-image-fix 第 2 項）：engine/data/image/ 的 IMAGE_DEFAULTS 由 GameOptions.imageDefaults 傳進來（引擎不 import engine/data），
// 經 sanitizeImageDefaults 清過當預設；這裡的 DEFAULT_IMAGE_PROMPTS 是沒有資料時的退路，也是資料缺欄位時補的值。格式見 engine/data/image/README.md。
//
// 全員成年（H5）在生圖這一側是引擎固定的規則、沒有開關（DECISIONS 2026-12-04 第二批裁決第 7 條）：
// - IMAGE_H5_RULE 由 imageSystem 接在規則的最後，不在任何段落 id 底下：rules 的覆寫、之後的提示詞組與匯入都蓋不掉。
// - 年齡段的標籤（tags.age）只收 18 以上的段；預設是空的：資料給的預設也一律清空年齡段與成年體型（sanitizeImageDefaults），要填只能由玩家的提示詞組。
// - **預設的文字、標籤對照與負面提示詞都不寫年齡、未成年、幼態類的詞**（DECISIONS 2026-12-04「生圖的負面提示詞」）；負面的預設只有畫質類。
// H16（不寫血腥）是規則裡一段 id 為 hard.H16 的段落，一律帶著（第 20 張搬進提示詞組時變成玩家可關的硬規則開關）；不寫血腥的標籤或例子。

import { isRecord } from '../../core/util/sanitize'

/** H5 的生圖那一側：接在預處理與分鏡規則的最後。不是段落、沒有 id、沒有開關。 */
export const IMAGE_H5_RULE = '所有人物都是成年人，寫成年的體型。'
/** 人物資料的年齡下限（H5）：小於它的不畫；年齡段的標籤也只收從它以上的段。 */
export const ADULT_AGE = 18

export const IMAGE_PROMPT_TASK = 'image_prompt'
export const STORYBOARD_TASK = 'storyboard'
export type ImageTaskId = typeof IMAGE_PROMPT_TASK | typeof STORYBOARD_TASK

/** 兩個任務的規則段落 id（照順序）。hard.* 的段落不能被 rules 覆寫。 */
export const IMAGE_SECTION_IDS = ['role', 'framework', 'hard.H16', 'execution'] as const
export type ImageSectionId = (typeof IMAGE_SECTION_IDS)[number]
export const IMAGE_H16_SECTION = 'hard.H16'

/** H16 的生圖那一側（抽象地寫，不舉血腥的例子）。 */
const H16_TEXT = '不畫血腥的畫面：受傷與倒下用姿勢與神情帶過，不畫出傷口的細節。'

export const DEFAULT_IMAGE_RULES: Record<ImageTaskId, Record<ImageSectionId, string>> = {
  image_prompt: {
    role: '你把一個人物的資料換成生圖用的提示詞。',
    framework: [
      '照 <input> 的 mode 寫：tags 是英文標籤、用半形逗號分開；sentence 是一兩句英文的描述。',
      '只寫這個人物本身：外表、身材、穿著、義體、表情與姿勢。畫風、鏡頭、場景、畫質由程式另外接，不要寫。',
      'excerpt 是標籤對照的摘錄，照它寫；hint 是分鏡給這個人物的描述，照它的動作與表情寫。',
    ].join('\n'),
    'hard.H16': H16_TEXT,
    execution: '交 { "positive": "…" }，只交這一欄。',
  },
  storyboard: {
    role: '你是分鏡：從一段正文挑出要畫的畫面。',
    framework: [
      '挑最能代表這一段的畫面；一個畫面一句場景、每個入鏡的人一段描述；不寫數字。',
      'after 是插在第幾段之後（從 1 起，不超過段數；同一段之後只放一張）。',
      '每張最多 4 人，ref 只能用 cast 裡的；pov 是 first 時主角不入鏡。rating 不超過 cap。',
    ].join('\n'),
    'hard.H16': H16_TEXT,
    execution: '用 submit_storyboard 交 { "images": [ { "after", "rating", "scene", "characters": [ { "ref", "position", "prompt" } ] } ] }，張數不超過 count。',
  },
}

export interface ImageStyle {
  id: string
  name: string
  /** 接在正向提示詞最前面的畫風 */
  text: string
}

/**
 * 標籤對照的一條（鍵是事實的 key，或它的前綴：look.body 對到 look.body.bust_size）。
 * values：照值換；any：每個值都用這一串，`{v}` 換成值。都沒有對到的事實不出現。
 * topic：內容篩選的標籤（PROMPTS 第 8 節）：玩家關掉這個題材時，這一條不接。
 */
export interface ImageTagRule {
  topic?: string
  values?: Record<string, string>
  any?: string
}

/** 年齡段：人物的年齡在 min 以上（含）時接 tags。只收 min ≥ 18 的段（H5）。 */
export interface ImageAgeBand {
  min: number
  tags: string
}

export interface ImageTagMap {
  facts: Record<string, ImageTagRule>
  /** 年齡段的標籤（照人物資料固定接上；預設空的） */
  age: ImageAgeBand[]
  /** 成年的體型的標籤（照人物資料固定接上；預設空的） */
  body: string
  /** 第一人稱鏡頭的標籤 */
  pov: string
  /** 地點的標籤（鍵是設施、街區、行政區的 id） */
  places: Record<string, string>
  /** 地點沒有對到時的場景 */
  place: string
}

export interface ImageTweak {
  id: string
  name: string
  /** 接在原本的正向後面的一句；自己寫一句的預設是空的 */
  text: string
  /** 圖生圖的強度（0～1） */
  strength: number
}

export interface ImagePrompts {
  /** 目前用的畫風 id */
  style: string
  styles: ImageStyle[]
  tags: ImageTagMap
  /** 負面提示詞：一般與成人各一組（預設只有畫質類） */
  negative: { general: string; adult: string }
  tweaks: ImageTweak[]
  sizes: { portrait: { w: number; h: number }; scene: { w: number; h: number } }
  /** 任務規則的覆寫：任務 → 段落 id → 文字。hard.* 的段落不收 */
  rules: Partial<Record<ImageTaskId, Partial<Record<string, string>>>>
}

/** 預設的負面提示詞：只有畫質類（裁決）。 */
export const DEFAULT_NEGATIVE = 'lowres, worst quality, low quality, bad anatomy, bad hands, extra fingers, missing fingers, blurry, jpeg artifacts, watermark, signature, text'

export const DEFAULT_IMAGE_PROMPTS: ImagePrompts = {
  style: 'neon',
  styles: [
    { id: 'neon', name: '賽博龐克・霓虹', text: 'cyberpunk, neon lights, dark purple and black palette, night city' },
    { id: 'anime', name: '動畫', text: 'anime style, cel shading, cyberpunk, neon accents' },
    { id: 'painterly', name: '厚塗', text: 'digital painting, cyberpunk, moody lighting, purple haze' },
  ],
  tags: { facts: {}, age: [], body: '', pov: 'pov, first-person view', places: {}, place: 'cyberpunk city street, night, neon signs' },
  negative: { general: DEFAULT_NEGATIVE, adult: DEFAULT_NEGATIVE },
  tweaks: [
    { id: 'subtle', name: '小幅變化', text: 'same composition, slight variation', strength: 0.35 },
    { id: 'expression', name: '換表情', text: 'different facial expression', strength: 0.5 },
    { id: 'fix', name: '修正崩壞', text: 'clean details, correct anatomy', strength: 0.45 },
    { id: 'custom', name: '自己寫一句', text: '', strength: 0.5 },
  ],
  sizes: { portrait: { w: 832, h: 1216 }, scene: { w: 1216, h: 832 } },
  rules: {},
}

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)
const nonEmpty = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
const size = (v: unknown, d: { w: number; h: number }): { w: number; h: number } =>
  isRecord(v) && Number.isSafeInteger(v.w) && Number.isSafeInteger(v.h) && (v.w as number) > 0 && (v.h as number) > 0 ? { w: v.w as number, h: v.h as number } : { ...d }
const strMap = (v: unknown): Record<string, string> =>
  isRecord(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string')) : {}

function tagRule(v: unknown): ImageTagRule | undefined {
  if (!isRecord(v)) return undefined
  const r: ImageTagRule = {}
  const topic = nonEmpty(v.topic), any = str(v.any), values = strMap(v.values)
  if (topic) r.topic = topic
  if (any !== undefined) r.any = any
  if (Object.keys(values).length) r.values = values
  return r.any !== undefined || r.values ? r : undefined
}

/**
 * 把外面來的生圖提示詞清乾淨，缺的欄位用 base（預設：程式裡的 DEFAULT_IMAGE_PROMPTS；Game 傳資料的預設）。
 * 缺不缺照這幾格整格算：style、styles、tags 的 facts、age、body、pov、places、place，negative 的 general、adult，tweaks，sizes 的 portrait、scene，rules；
 * 給了的那一格整格用給的（標籤對照 facts 不和預設逐條合併）。base 要是清過的（sanitizeImagePrompts 或 sanitizeImageDefaults 的結果）。
 * 年齡段只收 min ≥ 18 的（H5，沒有開關）；rules 的 hard.* 與不認得的段落丟掉。回傳的是新的物件，不和 base 共用。
 * 不檢查文字的內容（不做詞表檢查：第二批裁決第 5 條）。
 */
export function sanitizeImagePrompts(raw: unknown, base: ImagePrompts = DEFAULT_IMAGE_PROMPTS): ImagePrompts {
  const d = JSON.parse(JSON.stringify(base)) as ImagePrompts
  const r = isRecord(raw) ? raw : {}
  const styles = Array.isArray(r.styles)
    ? r.styles.flatMap((s): ImageStyle[] => (isRecord(s) && nonEmpty(s.id) && typeof s.text === 'string' ? [{ id: nonEmpty(s.id)!, name: nonEmpty(s.name) ?? nonEmpty(s.id)!, text: s.text }] : []))
    : d.styles
  const t = isRecord(r.tags) ? r.tags : {}
  const facts: Record<string, ImageTagRule> = {}
  if (isRecord(t.facts)) for (const [k, v] of Object.entries(t.facts)) { const rule = tagRule(v); if (k && rule) facts[k] = rule }
  const age = (Array.isArray(t.age) ? t.age : d.tags.age)
    .flatMap((b): ImageAgeBand[] => (isRecord(b) && typeof b.min === 'number' && Number.isFinite(b.min) && b.min >= ADULT_AGE && typeof b.tags === 'string' ? [{ min: b.min, tags: b.tags }] : []))
    .sort((a, b) => a.min - b.min)
  const n = isRecord(r.negative) ? r.negative : {}
  const tweaks = Array.isArray(r.tweaks)
    ? r.tweaks.flatMap((x): ImageTweak[] => (isRecord(x) && nonEmpty(x.id) && typeof x.text === 'string' && typeof x.strength === 'number' && x.strength >= 0 && x.strength <= 1
      ? [{ id: nonEmpty(x.id)!, name: nonEmpty(x.name) ?? nonEmpty(x.id)!, text: x.text, strength: x.strength }] : []))
    : d.tweaks
  const sz = isRecord(r.sizes) ? r.sizes : {}
  let rules: ImagePrompts['rules'] = d.rules
  if (isRecord(r.rules)) {
    rules = {}
    for (const task of [IMAGE_PROMPT_TASK, STORYBOARD_TASK] as const) {
      const over = r.rules[task]
      if (!isRecord(over)) continue
      const kept = Object.fromEntries(Object.entries(over).filter(([id, text]) => typeof text === 'string' && !id.startsWith('hard.') && (IMAGE_SECTION_IDS as readonly string[]).includes(id)))
      if (Object.keys(kept).length) rules[task] = kept as Record<string, string>
    }
  }
  const finalStyles = styles.length ? styles : d.styles.length ? d.styles : DEFAULT_IMAGE_PROMPTS.styles.map((x) => ({ ...x }))
  const want = nonEmpty(r.style) ?? d.style
  const style = finalStyles.some((x) => x.id === want) ? want : finalStyles[0]!.id
  return {
    style,
    styles: finalStyles,
    tags: {
      facts: isRecord(t.facts) ? facts : d.tags.facts,
      age,
      body: str(t.body) ?? d.tags.body,
      pov: str(t.pov) ?? d.tags.pov,
      places: isRecord(t.places) ? strMap(t.places) : d.tags.places,
      place: str(t.place) ?? d.tags.place,
    },
    negative: { general: str(n.general) ?? d.negative.general, adult: str(n.adult) ?? d.negative.adult },
    tweaks,
    sizes: { portrait: size(sz.portrait, d.sizes.portrait), scene: size(sz.scene, d.sizes.scene) },
    rules,
  }
}

/**
 * 資料給的預設（engine/data/image/ 的 IMAGE_DEFAULTS；GameOptions.imageDefaults）清成可以當 base 的樣子：缺的欄位用 DEFAULT_IMAGE_PROMPTS（程式裡的現值），
 * 再把年齡段（tags.age）與成年的體型（tags.body）清空：**預設的提示詞組不寫任何年齡類的詞**（使用者裁決；M7-image-fix 硬性），資料寫了也不收，
 * 要填只能由玩家的提示詞組（setPrompts、GameOptions.imagePrompts）。沒給（undefined）就是程式裡的預設。
 */
export function sanitizeImageDefaults(raw: unknown): ImagePrompts {
  const p = sanitizeImagePrompts(raw)
  p.tags.age = []
  p.tags.body = ''
  return p
}

/** 目前的畫風文字。 */
export function styleText(p: ImagePrompts): string {
  return (p.styles.find((s) => s.id === p.style) ?? p.styles[0])?.text ?? ''
}

/** 一個任務的規則段落（照 IMAGE_SECTION_IDS 的順序；rules 的覆寫只套在非 hard.* 的段落）。不含 H5 那一句。 */
export function imageRuleSections(task: ImageTaskId, p: ImagePrompts): Array<{ id: ImageSectionId; text: string }> {
  const over = p.rules[task] ?? {}
  return IMAGE_SECTION_IDS.map((id) => {
    const o = id.startsWith('hard.') ? undefined : over[id]
    return { id, text: typeof o === 'string' ? o : DEFAULT_IMAGE_RULES[task][id] }
  })
}

/** 任務的固定前段：每個段落照順序，最後由引擎接 H5 那一句（不在任何段落底下）。 */
export function imageSystem(task: ImageTaskId, p: ImagePrompts): string {
  const body = imageRuleSections(task, p).map((s) => s.text.trim()).filter((s) => s !== '')
  return [...body, IMAGE_H5_RULE].join('\n\n')
}
