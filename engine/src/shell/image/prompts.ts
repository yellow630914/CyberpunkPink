// L7 外殼：生圖的提示詞（PROMPTS 10.1 節：預處理與分鏡的規則、畫風、標籤對照、負面提示詞、微調與尺寸的預設）。
// 這是提示詞組裡 image 那一塊的暫時格式：M7-core-prompts 定提示詞組的格式之後搬過去。
// **預設從資料讀**（M7-image-fix 第 2 項）：engine/data/image/ 的 IMAGE_DEFAULTS 由 GameOptions.imageDefaults 傳進來（引擎不 import engine/data），
// 經 sanitizeImageDefaults 清過當預設；這裡的 DEFAULT_IMAGE_PROMPTS 是沒有資料時的退路，也是資料缺欄位時補的值。格式見 engine/data/image/README.md。
//
// 全員成年（H5）在生圖這一側是引擎固定的規則、沒有開關（DECISIONS 2026-12-04 第二批裁決第 7 條）：
// - IMAGE_H5_RULE 由 imageSystem 接在規則的最後，不在任何段落 id 底下：rules 的覆寫、之後的提示詞組與匯入都蓋不掉。
// - 年齡段的標籤（tags.age）只收 18 以上的段（資料的預設與玩家的提示詞組一樣）。預設資料照舊不寫年齡類的詞，這是寫資料的規則，引擎與測試都不做詞表檢查（使用者 2026-12-04）。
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

/**
 * 兩個任務的預設規則（0ek-E 照 ElondiaRPG 改寫）：
 * - image_prompt（預處理）：照 <writing>（這個服務選的寫法：內建的 Danbooru 標籤、英文句子、JSON、MOSS 版面或自訂的）把 <input> 的角色形象描述改寫成提示詞，
 *   等於 Elondia 的 preprocessPrompt（system 是寫法的指示，user 是「角色形象描述：…」）。
 * - storyboard（分鏡）：Elondia scenePrompt 的固定規則（1～4、7 與「外貌一字不差」）；會變的部分（這次要畫幾張、手動的位置、重新分鏡、
 *   不能分開描述每個人時的第 5 條、成人場景的第 6 條、鏡頭優先的第 8 條與服務的寫法）由任務照 <input> 接在 <task>、<rules>、<writing>。
 */
export const DEFAULT_IMAGE_RULES: Record<ImageTaskId, Record<ImageSectionId, string>> = {
  image_prompt: {
    role: '你是生圖提示詞的改寫器：照 <writing> 的寫法，把 <input> 的角色形象描述改寫成給生圖模型用的提示詞。',
    framework: [
      '描述裡標「穿在裡面」「身體背面」的東西照 <writing> 的鏡頭優先規則決定寫不寫（通常不寫）；「沒穿內衣」「沒穿內褲」照實畫。',
      'Required tags 那一行是標籤對照給的標籤，入鏡的照原樣保留。',
    ].join('\n'),
    'hard.H16': H16_TEXT,
    execution: '只交改寫後的結果本身（照 <writing> 要的格式），不要任何說明。',
  },
  storyboard: {
    role: '你是遊戲插圖的分鏡師：依 <input> 的紀錄設計插圖，交給 AI 生圖。',
    framework: [
      '1. characters 只放畫面上看得清楚的人，最多 4 人，從「可以登場的人」裡選，id 照寫；主角通常要在。其他人（路人、敵人）寫在 scene 裡。',
      '2. scene：人數（例如 2girls, 1boy）、地點與背景、時段與光線、氣氛、鏡頭與構圖。畫風、畫師與畫質詞由程式另外接在最後，不要寫；不要寫各角色的外貌細節。',
      '3. 每個角色的 prompt：照提供的外貌描述畫（髮色、眼睛、體型、義體不要改），加上服裝、表情、動作與姿勢；要和其他人的位置與互動對得上。',
      '4. position 是角色在畫面上的位置（left、center、right）；兩個人時通常一左一右。',
      '7. 不要寫出角色名字、地名或作品名稱。',
      '同一個角色在每一張的外貌寫法（髮色、眼睛、體型、義體）要一字不差（飾品這類細節照每一張的鏡頭決定畫不畫），服裝、表情、動作照那一刻寫。',
    ].join('\n'),
    'hard.H16': H16_TEXT,
    execution: '只輸出一個 JSON 物件（格式見 <task>），不要任何說明或程式碼框。',
  },
}

/** 不預處理（0ek-E，照 ElondiaRPG：模板組好的描述原樣送出）。 */
export const WRITING_NONE = 'none'
/** 內建的寫法（照 ElondiaRPG 的 BUILTIN_PREPROCESSORS；指示的全文在 describe.ts）。自訂的寫法不能用這幾個 id 與 none。 */
export const BUILTIN_WRITING_IDS = ['danbooru', 'english', 'json', 'moss'] as const
/** 寫法的回覆怎麼整理：tags 去重的標籤；text 拿掉程式碼框原樣送出（句子、JSON）；layout 是 MOSS 版面（要是有 caption 或 items 的 JSON）。 */
export const WRITING_OUTPUTS = ['tags', 'text', 'layout'] as const
export type WritingOutput = (typeof WRITING_OUTPUTS)[number]

/** 一種預處理的寫法（0ek-E，B3、I8；照 ElondiaRPG 的 ImagePreprocessor）。 */
export interface ImageWriting {
  id: string
  name: string
  /** 交給文字模型的指示（<writing>） */
  instructions: string
  output: WritingOutput
  /** 內建的（不能改，可以複製成自訂的；不存進提示詞組） */
  builtin?: boolean
}

/**
 * 立繪的描述模板（0ek-E，B2、I2；照 ElondiaRPG 的 DEFAULT_PORTRAIT_TEMPLATE，內容從我們的人物資料填）。代號見 describe.ts 的 TEMPLATE_CODES；
 * 一行的代號全是空的整行拿掉。自訂的模板沒有 {composition} 時，寫死的 upper body 換成需要的構圖。
 */
export const DEFAULT_PORTRAIT_TEMPLATE = [
  'A single-character portrait illustration for a cyberpunk role-playing game.',
  'Character: {name}, {gender} {race}, {role}.',
  'Appearance: {appearance}',
  'Description: {text}',
  'Cyberware and body modifications: {cyberware}',
  'Outfit and equipment: {gear}',
  'Tattoos and marks: {tattoos}',
  'Personality, shown through expression and pose: {personality}',
  'Allure: {allure}',
  'Background story hints: {background}',
  'Other details: {other}',
  'Required tags: {tags}',
  'Composition: {composition}, facing the viewer, simple softly lit background, only one person, no text, no watermark.',
  'Art style: {style}',
].join('\n')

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
  /** 這一個微調另外加的負面（0ek-E，照 ElondiaRPG 的修正崩壞） */
  negative?: string
  /** 插圖也給（0ek-E：照 Elondia 插圖只有小幅變化、修正崩壞與自己寫一句；沒寫的只給立繪） */
  scene?: boolean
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
  /** 立繪的描述模板（0ek-E；DEFAULT_PORTRAIT_TEMPLATE） */
  template: string
  /** 自訂的預處理寫法（0ek-E；內建的四種不存在這裡） */
  writings: ImageWriting[]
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
    { id: 'variation', name: '小幅變化', text: '', strength: 0.35, scene: true },
    { id: 'smile', name: '微笑', text: 'smile, happy', strength: 0.5 },
    { id: 'shy', name: '害羞', text: 'blush, shy, embarrassed', strength: 0.5 },
    { id: 'angry', name: '生氣', text: 'angry, frown', strength: 0.5 },
    { id: 'sad', name: '難過', text: 'sad, teary eyes', strength: 0.5 },
    { id: 'fix', name: '修正崩壞', text: 'detailed face, detailed hands', strength: 0.3, negative: 'bad hands, bad anatomy, deformed, extra fingers', scene: true },
    { id: 'custom', name: '自己寫一句', text: '', strength: 0.55, scene: true },
  ],
  sizes: { portrait: { w: 832, h: 1216 }, scene: { w: 1216, h: 832 } },
  template: DEFAULT_PORTRAIT_TEMPLATE,
  writings: [],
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
 * 缺不缺照這幾格整格算：style、styles、tags 的 facts、age、body、pov、places、place，negative 的 general、adult，tweaks，sizes 的 portrait、scene，
 * template（0ek-E：空的當沒給）、writings（0ek-E：自訂的寫法；id 不能是 none 或內建的、不能重複，output 要是 tags、text、layout），rules；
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
      ? [{ id: nonEmpty(x.id)!, name: nonEmpty(x.name) ?? nonEmpty(x.id)!, text: x.text, strength: x.strength, ...(nonEmpty(x.negative) ? { negative: nonEmpty(x.negative)! } : {}), ...(x.scene === true ? { scene: true } : {}) }] : []))
    : d.tweaks
  const taken = new Set<string>([WRITING_NONE, ...BUILTIN_WRITING_IDS])
  const writings = Array.isArray(r.writings)
    ? r.writings.flatMap((x): ImageWriting[] => {
      const id = isRecord(x) ? nonEmpty(x.id) : undefined
      if (!isRecord(x) || !id || taken.has(id) || typeof x.instructions !== 'string' || !(WRITING_OUTPUTS as readonly unknown[]).includes(x.output)) return []
      taken.add(id)
      return [{ id, name: nonEmpty(x.name) ?? id, instructions: x.instructions, output: x.output as WritingOutput }]
    })
    : d.writings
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
    template: nonEmpty(r.template) !== undefined ? (r.template as string) : d.template,
    writings,
    rules,
  }
}

/**
 * 資料給的預設（engine/data/image/ 的 IMAGE_DEFAULTS；GameOptions.imageDefaults）清成可以當 base 的樣子：缺的欄位用 DEFAULT_IMAGE_PROMPTS（程式裡的現值）。
 * 和玩家的提示詞組走同一套清理（年齡段只收 18 以上、hard.* 蓋不掉）；不另外清空年齡段與成年體型（使用者 2026-12-04）。沒給（undefined）就是程式裡的預設。
 */
export function sanitizeImageDefaults(raw: unknown): ImagePrompts {
  return sanitizeImagePrompts(raw)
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
