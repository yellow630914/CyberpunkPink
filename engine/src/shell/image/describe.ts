// L7 外殼：立繪的描述模板、預處理的寫法與鏡頭優先規則（0ek-E；照 ElondiaRPG narrator/imageInfo.ts；PROMPTS 10.3 節、dev/adr/0117）。
// - 描述（semantic）：照提示詞組的模板（ImagePrompts.template）把人物資料填進去；一行的代號全是空的整行拿掉（portraitPrompt）。
//   穿在裡面的（hidden）標「穿在裡面」、身體背面的（back）標「身體背面」；構圖照事實的 frame 自動選（portraitComposition）。
// - 寫法（writing）：每個生圖來源各選一種（ImageSettings.writing）：內建的 Danbooru 標籤、英文句子、JSON、MOSS 版面，提示詞組裡自訂的，或 none（不預處理：描述原樣送出）。
//   沒選的照服務的預設：OpenAI 圖片不預處理，標籤模式 Danbooru，句子模式英文句子。
// - 回覆的整理（cleanWritten）：tags 去重的標籤；text 拿掉程式碼框；layout 要是有 caption 或 items 的 JSON，否則是錯誤（「AI 回的 MOSS 版面不是正確的 JSON，請再試一次」）。
// 只整理形狀、不看內容（不做詞表檢查：第二批裁決第 5 條）。

import type { GameState, ImageSubjectFact } from '../../core/types'
import { tagExcerpt } from './compose'
import type { ImagePrompts, ImageWriting, WritingOutput } from './prompts'
import { WRITING_NONE, styleText } from './prompts'
import { stripThinking } from '../ai/think'
import type { ImageSettings } from './settings'
import { SEX_FACT_KEY } from './subject'
import type { SubjectSheet } from './subject'
import type { ImageCaps, ImageProviderId } from './types'

/** 穿在裡面（被外衣蓋住的內衣褲、扣上的外套底下的；ImageSubjectFact.hidden）的標記：照鏡頭優先的規則不寫。 */
export const HIDDEN_MARK = '（穿在裡面）'
/** 在身體背面（ImageSubjectFact.back）的標記：正面的鏡頭不畫。 */
export const BACK_MARK = '（身體背面）'

/**
 * 先鏡頭、再人體、最後才是細節（所有內建的寫法與分鏡共用；照 ElondiaRPG 的 CAMERA_FIRST_RULES，把種族特徵換成義體）。
 * 生圖模型會把寫進提示詞的東西都畫出來：看不到的部位上的東西寫了，就會被搬到看得到的地方。
 */
export const CAMERA_FIRST_RULES = [
  '先鏡頭、再人體、最後才是細節（照這個順序決定，後一步不能推翻前一步）：',
  'A. 鏡頭：照描述的 Composition 決定入鏡範圍（upper body 是頭頂到腰、cowboy shot 是頭頂到大腿中段、full body 是頭頂到腳），以及觀眾看到這個人的哪一面（沒有特別理由時是正面）。不要為了讓某個刺青、飾品、義體或裝備入鏡而改鏡頭或朝向。',
  'B. 人體：在這個鏡頭裡排一個最自然、最正常的身體：一個主動作，兩隻手各做一件簡單的事或自然垂放，四肢與關節的方向正常。不要為了展示某個細節去指、去掀衣服、轉身或抬腿；有其他人時，互動要簡單合理，不要為了讓某件東西出現而安排多餘的動作或接觸。',
  'C. 素材篩選：描述給的是「這個人有什麼」，不是「這張圖要畫什麼」。外貌、服裝、配件、武器、義體、刺青與印記逐一檢查：在入鏡範圍內嗎？在看得到的那一面嗎（正面看不到背部與臀部，標「身體背面」的就是；背面看不到臉、胸前、小腹）？沒有被衣服蓋住嗎（標「穿在裡面」的內衣、衣服底下的東西）？沒有被姿勢或別的東西擋住嗎？任何一題答「否」就完全不寫：不要搬到別的部位、不要寫 hidden、not visible、under the clothes 這類字（寫了反而會畫出來）、也不要回頭改鏡頭或姿勢。',
  'D. 通過篩選的才寫，並寫出部位。髮色、眼睛、體型、看得到的義體與主要的服裝只要入鏡就一定要寫；不重要的小東西寫了會讓畫面變吵、或需要特別安排姿勢時，寧可省略。',
].join('\n')

/** Danbooru 標籤的寫法（照 ElondiaRPG 的 DEFAULT_TAG_INSTRUCTIONS）。 */
export const DEFAULT_TAG_INSTRUCTIONS = [
  '你是 AI 繪圖提示詞的轉換器。把使用者給的角色形象描述轉成 Danbooru 標籤格式的提示詞，給動漫風格的生圖模型（NovelAI、Stable Diffusion 的動漫模型等）使用。',
  '規則：',
  '1. 只輸出一行英文標籤，用「, 」分隔；不要任何說明、編號、引號或程式碼框。',
  '2. 順序：人數與性別（1girl、1boy、1other……）→ 外貌（髮色、髮型、眼睛顏色、膚色、體型、義體，例如 cyborg, mechanical arm）→ 服裝與裝備 → 表情與姿勢 → 構圖（upper body、looking at viewer）→ 背景。畫質詞與畫風照描述的 Art style 寫在最後。',
  '3. 只用 Danbooru 上實際存在的標籤，空格不要換成底線；描述沒寫到的細節可以依角色設定合理補上，不要和描述衝突。',
  '4. 不要寫出角色名字或作品名稱。',
  '5. 大約 20～40 個標籤。',
  '6. 構圖照描述的 Composition（upper body、cowboy shot、full body）。刺青、印記、義體與裝備照下面的順序決定要不要寫；要寫的保留成標籤並寫出部位（例如 butterfly tattoo, thigh tattoo）。',
  '7. Required tags 那一行的標籤入鏡時原樣保留，不要省略或改寫。',
  CAMERA_FIRST_RULES,
].join('\n')

/** MOSS-Image 的寫法（照 ElondiaRPG 的 MOSS_WRITING_RULES）。 */
export const MOSS_WRITING_RULES = [
  'caption 的寫法（英文）：',
  '- 開頭一行 Danbooru 標籤：人數與性別 → 外貌 → 服裝 → 動作與姿勢 → 構圖與鏡頭 → 場景（畫質詞與畫風由程式另外接，不要寫）。',
  '- 接著一句話總述這張圖（誰、在哪裡、在做什麼）。',
  '- 再分段寫自然語言，每段以標題開頭：Composition & Pose:、Hair & Head Accessories:、Face & Expression:、Clothing & Details:（服裝逐件寫顏色、花紋、位置；刺青、印記與義體寫出部位）、Lighting & Color:（光從哪來；配色寫主次）、Background:。',
  '- 鏡頭寫具體，例如 seen from a high angle from her left side；不要寫 photograph（會畫成照片裡的照片）。',
  '- 不想出現的物件不要寫進 caption，連「沒有」「without」都不要寫（寫了反而會畫出來），放進 negative。',
  '- 一陣風、一道光這類故事錨點要讓頭髮、衣物往同一個方向。',
].join('\n')

/** MOSS-Image 版面的框怎麼寫（照 ElondiaRPG 的 MOSS_LAYOUT_RULES）。 */
export const MOSS_LAYOUT_RULES = [
  'items（框）的寫法：',
  '- 每個框佔畫面的範圍用百分比寫：x 是 [左, 右]、y 是 [上, 下]，原點在畫面左上角，0～100。不要寫像素。',
  '- label 只能是 character（人）、object（物件、身體部位、場景元素）、text（畫面上要出現的字，另外加 "text" 欄位寫那串字）。',
  '- 每個人一個 character 框，caption 寫這個人在這個鏡頭看得到的外觀、服裝、表情與姿勢（看不到的部位與素材不寫）。臉、每一隻看得到的手、手上拿的東西這類容易畫錯的部位各一個 object 框；畫面外、被擋住的部位不給框。',
  '- 所有框的方向、左右要一致，一處矛盾就會畫反；框的位置要符合鏡頭與構圖。',
].join('\n')

/** MOSS 版面的預處理（立繪；照 ElondiaRPG 的 MOSS_LAYOUT_INSTRUCTIONS）。 */
export const MOSS_LAYOUT_INSTRUCTIONS = [
  '你是 MOSS-Image 生圖模型的構圖師。把使用者給的角色形象描述設計成一張版面，交給 AI 生圖。',
  'MOSS 會把寫進版面的東西都畫出來。所以先照下面的順序決定這張圖畫什麼，把決定寫在 plan（只給人檢查，程式不會送給生圖模型），caption 與 items 只寫 plan 裡留下來的東西。',
  '只輸出一個 JSON 物件，不要任何說明或程式碼框：',
  '{"plan": {"camera": "鏡頭距離、機位與角度", "facing": "觀眾看到的那一面", "frame": "入鏡範圍", "pose": "姿勢與兩隻手在做什麼", "kept": ["寫進去的素材"], "dropped": ["沒寫進去的素材：原因"]}, "caption": "整張圖的描述", "items": [{"label": "character", "caption": "這個人", "x": [20, 80], "y": [4, 100]}, {"label": "object", "caption": "她的臉……", "x": [40, 60], "y": [8, 30]}], "negative": "這張圖專屬的負面標籤，逗號分隔"}',
  CAMERA_FIRST_RULES,
  '規則：',
  '1. 構圖照描述的 Composition：upper body 時人物從頭頂到腰佔滿畫面大部分，cowboy shot 到大腿中段，full body 整個人入鏡；只有這一個人，居中、面向觀眾。',
  '2. 外貌照描述畫（髮色、眼睛、體型、義體不要改；Required tags 入鏡時原樣寫進去）。',
  '3. 不要寫出角色名字或作品名稱。',
  MOSS_WRITING_RULES,
  MOSS_LAYOUT_RULES,
].join('\n')

/** 內建的四種寫法（照 ElondiaRPG 的 BUILTIN_PREPROCESSORS）。 */
export const BUILTIN_WRITINGS: readonly ImageWriting[] = [
  { id: 'danbooru', name: 'Danbooru 標籤', output: 'tags', builtin: true, instructions: DEFAULT_TAG_INSTRUCTIONS },
  {
    id: 'english', name: '英文自然語言描述', output: 'text', builtin: true,
    instructions: [
      '你是 AI 繪圖提示詞的改寫器。把使用者給的角色形象描述改寫成一段給生圖模型（DALL·E、Flux、SDXL 的寫實模型等）用的英文描述。',
      '規則：',
      '1. 只輸出描述本身，一段英文，不要任何說明、引號或程式碼框。',
      '2. 先寫主體（人物、性別、成年的年齡感、義體），再寫外貌、服裝與裝備、表情與姿勢，最後寫構圖、光線與背景；畫風照描述的 Art style 寫在最後。',
      '3. 用具體的視覺詞彙；描述沒寫到的細節可以依角色設定合理補上，不要和描述衝突。',
      '4. 不要寫出角色名字或作品名稱。',
      '5. 大約 60～120 個英文單字。',
      '6. 構圖照描述的 Composition。刺青、印記、義體與裝備照下面的順序決定要不要寫；要寫的寫出部位。',
      '7. Required tags 那一行的標籤入鏡時照原樣寫進描述。',
      CAMERA_FIRST_RULES,
    ].join('\n'),
  },
  {
    id: 'json', name: 'JSON 結構化', output: 'text', builtin: true,
    instructions: [
      '你是 AI 繪圖提示詞的轉換器。把使用者給的角色形象描述轉成給生圖模型用的 JSON。',
      '規則：',
      '1. 只輸出一個 JSON 物件，不要任何說明或程式碼框。',
      '2. 欄位（值都用英文）：{"subject": "人物與性別", "appearance": "髮型、髮色、眼睛、體型、義體", "outfit": "服裝與裝備", "expression": "表情", "pose": "姿勢", "composition": "構圖", "background": "背景", "style": "畫風", "quality": "畫質詞"}。',
      '3. 描述沒寫到的細節可以依角色設定合理補上，不要和描述衝突；不要寫出角色名字或作品名稱。',
      '4. composition 照描述的 Composition。刺青、印記、義體與裝備照下面的順序決定要不要寫；要寫的寫進 outfit 或 appearance 並寫出部位。',
      '5. Required tags 那一行的標籤入鏡時原樣寫進 appearance。',
      CAMERA_FIRST_RULES,
    ].join('\n'),
  },
  { id: 'moss', name: 'MOSS 版面', output: 'layout', builtin: true, instructions: MOSS_LAYOUT_INSTRUCTIONS },
]

/** 全部的寫法：內建的四種在前，提示詞組裡自訂的接在後面（每一筆是副本）。 */
export function writingsOf(prompts: Pick<ImagePrompts, 'writings'>): ImageWriting[] {
  return [...BUILTIN_WRITINGS, ...prompts.writings].map((w) => ({ ...w }))
}

/** 這個服務的預設寫法（照 ElondiaRPG：OpenAI 圖片不預處理，標籤模式 Danbooru，句子模式英文句子）。 */
export function defaultWritingId(provider: ImageProviderId | undefined, caps: Pick<ImageCaps, 'promptMode'>): string {
  if (provider === 'openai_image') return WRITING_NONE
  return caps.promptMode === 'sentence' ? 'english' : 'danbooru'
}

/**
 * 一個來源用的寫法 id：ImageSettings.writing 選的（找得到才算：自訂的被刪掉了就回預設），沒選照服務的預設。none 是不預處理。
 */
export function writingIdFor(settings: Pick<ImageSettings, 'writing'>, prompts: Pick<ImagePrompts, 'writings'>, source: string, provider: ImageProviderId | undefined, caps: Pick<ImageCaps, 'promptMode'>): string {
  const want = Object.hasOwn(settings.writing, source) ? settings.writing[source] : undefined
  if (want === WRITING_NONE) return WRITING_NONE
  if (want && writingsOf(prompts).some((w) => w.id === want)) return want
  return defaultWritingId(provider, caps)
}

/** 照 id 拿寫法；none 或找不到是 null（不預處理）。 */
export function writingById(prompts: Pick<ImagePrompts, 'writings'>, id: string): ImageWriting | null {
  return id === WRITING_NONE ? null : writingsOf(prompts).find((w) => w.id === id) ?? null
}

// ---- 描述 ----

/** 模板的代號（ImagePrompts.template；照 ElondiaRPG 的代號，加上我們的 cyberware、tags、other、text）。 */
export const TEMPLATE_CODES = [
  'name', 'gender', 'race', 'role', 'level', 'appearance', 'text', 'cyberware', 'gear', 'tattoos', 'personality', 'allure', 'background', 'other', 'tags', 'composition', 'style',
] as const
export type TemplateCode = (typeof TEMPLATE_CODES)[number]

/** 立繪的構圖（照 ElondiaRPG 的 portraitComposition）：看得到的事實裡有 full_body 的拉到全身，有 cowboy_shot 的到大腿中段，其餘 upper body。穿在裡面、身體背面的不算。 */
export function compositionOf(facts: readonly ImageSubjectFact[]): 'upper body' | 'cowboy shot' | 'full body' {
  const seen = facts.filter((f) => f.hidden !== true && f.back !== true)
  if (seen.some((f) => f.frame === 'full_body')) return 'full body'
  if (seen.some((f) => f.frame === 'cowboy_shot')) return 'cowboy shot'
  return 'upper body'
}

/** 一條事實給預處理看的字：值，穿在裡面標「穿在裡面」、身體背面標「身體背面」。 */
export const markedValue = (f: ImageSubjectFact): string => `${f.value}${f.hidden === true ? HIDDEN_MARK : ''}${f.back === true ? BACK_MARK : ''}`

const GENDER_WORD: Readonly<Record<string, string>> = { female: 'female', male: 'male', neutral: 'androgynous' }
const label = (key: string, prefix: string): string => key.slice(prefix.length).split('.').join(' ').split('_').join(' ')

/**
 * 模板的每個代號的值（傳進來的人物資料要先照路由篩過：sheetView）。照 key 分：
 * look.gender → gender（成人的 sex 在篩過之後還在時接在後面）；look.*（其他）→ appearance（「名稱: 值」）；occupation、role → role；race、level、personality、background；
 * cyberware.* → cyberware；gear.*、vacuum.*（真空）→ gear；key 帶 tattoo 的 → tattoos；其他 → other。text 是人物資料的一段描述；allure 是氣質；
 * tags 是標籤對照的摘錄（穿在裡面、身體背面的事實不算）；composition 照 compositionOf；style 是目前的畫風。
 */
export function portraitValues(sheet: SubjectSheet, prompts: ImagePrompts, rules: GameState['rules']): Record<TemplateCode, string> {
  const v: Record<TemplateCode, string[]> = Object.fromEntries(TEMPLATE_CODES.map((c) => [c, [] as string[]])) as unknown as Record<TemplateCode, string[]>
  let sex = ''
  for (const f of sheet.facts) {
    const k = f.key
    if (k === SEX_FACT_KEY) sex = f.value
    else if (k === 'look.gender') v.gender.push(GENDER_WORD[f.value] ?? f.value)
    else if (k.includes('tattoo')) v.tattoos.push(markedValue(f))
    else if (k.startsWith('look.body.')) v.appearance.push(`${label(k, 'look.body.')}: ${markedValue(f)}`)
    else if (k.startsWith('look.')) v.appearance.push(`${label(k, 'look.')}: ${markedValue(f)}`)
    else if (k === 'occupation' || k === 'role') v.role.push(f.value)
    else if (k === 'race' || k === 'level' || k === 'personality' || k === 'background') v[k].push(f.value)
    else if (k.startsWith('cyberware.')) v.cyberware.push(markedValue(f))
    else if (k.startsWith('gear.') || k.startsWith('vacuum.')) v.gear.push(markedValue(f))
    else v.other.push(markedValue(f))
  }
  if (sex) v.gender.push(`(${sex})`)
  const seen = { ...sheet, facts: sheet.facts.filter((f) => f.hidden !== true && f.back !== true) }
  const tags = tagExcerpt(seen, prompts, rules, { latinOnly: true }).map((e) => e.tags)
  return {
    name: sheet.name ?? '', gender: v.gender.join(' '), race: v.race.join('、'), role: v.role.join('、'), level: v.level.join('、'),
    appearance: v.appearance.join('; '), text: (sheet.text ?? '').replace(/\s*\n\s*/g, ' ').trim(), cyberware: v.cyberware.join('、'), gear: v.gear.join('、'),
    tattoos: v.tattoos.join('；'), personality: v.personality.join('、'), allure: sheet.allure ?? '', background: v.background.join(' ').slice(0, 200),
    other: v.other.join('、'), tags: [...new Set(tags.join(', ').split(',').map((t) => t.trim()).filter((t) => t !== ''))].join(', '),
    composition: compositionOf(sheet.facts), style: styleText(prompts),
  }
}

/**
 * 把模板的代號換成值（照 ElondiaRPG 的 portraitPrompt）：一行的代號全是空的整行拿掉；多出來的空白與逗號收掉。
 * 自訂的模板沒有 {composition} 而需要拉遠時，寫死的 upper body 換成需要的構圖。認不得的代號當空的。
 */
export function fillTemplate(template: string, values: Partial<Record<string, string>>): string {
  const composition = values.composition ?? 'upper body'
  let t = template
  if (!t.includes('{composition}') && composition !== 'upper body') t = t.replace(/upper[ -]body/gi, composition)
  return t
    .split('\n')
    .filter((line) => {
      const keys = [...line.matchAll(/\{(\w+)\}/g)].map((x) => x[1]!)
      return !keys.length || keys.some((k) => (values[k] ?? '').trim())
    })
    .map((line) => line.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? ''))
    .map((line) => line.replace(/ {2,}/g, ' ').replace(/,\s*,/g, ',').replace(/\s+([,.])/g, '$1').replace(/,\s*\./g, '.').trim())
    .filter(Boolean)
    .join('\n')
}

/** 立繪的描述（預處理之前的那一段；模板照提示詞組）。傳進來的人物資料要先照路由篩過（sheetView）。 */
export function portraitDescription(sheet: SubjectSheet, prompts: ImagePrompts, rules: GameState['rules']): string {
  return fillTemplate(prompts.template, portraitValues(sheet, prompts, rules))
}

/** 分鏡的候選人物的描述（照 ElondiaRPG 的 sceneCast）：性別與職業；外貌；義體；裝備（前 6 件）；刺青與印記；人物資料的描述。 */
export function castDescription(sheet: SubjectSheet, prompts: ImagePrompts, rules: GameState['rules']): string {
  const v = portraitValues(sheet, prompts, rules)
  const gear = sheet.facts.filter((f) => f.key.startsWith('gear.')).slice(0, 6).map(markedValue)
  return [
    [v.gender, v.race, v.role].filter(Boolean).join(' '),
    v.appearance && `外貌：${v.appearance}`,
    v.cyberware && `義體：${v.cyberware}`,
    gear.length ? `裝備：${gear.join('、')}` : '',
    v.tattoos && `刺青與印記：${v.tattoos}`,
    v.text && `描述：${v.text}`,
  ].filter(Boolean).join('；')
}

// ---- 回覆的整理 ----

/** 拿掉程式碼框（```json、```）。 */
export const stripFences = (text: string): string => text.replace(/```[a-z]*\n?/gi, '').replace(/```/g, '')

/**
 * 整理模型回傳的標籤（照 ElondiaRPG imageInfo.ts 的 cleanTags）：拿掉程式碼框與「tags:」這類字頭，換行改成逗號，
 * 逗號（半形、全形、頓號）分開，去頭尾的引號與多餘的空白，不分大小寫去掉重複，用「, 」接回去。只整理形狀，不看內容。
 * 冪等（0g7）：整理到不再變為止（每一遍只會拿掉東西，很快收斂；最多 8 遍當保險）。
 */
export function cleanTags(text: string): string {
  let cur = cleanTagsOnce(text)
  for (let i = 0; i < 8; i++) {
    const next = cleanTagsOnce(cur)
    if (next === cur) break
    cur = next
  }
  return cur
}

function cleanTagsOnce(text: string): string {
  const body = stripFences(text)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^(tags?|標籤|prompt)\s*[:：]?$/i.test(l))
    .join(', ')
    .replace(/^(tags?|prompt|標籤)\s*[:：]\s*/i, '')
  const seen = new Set<string>()
  const tags: string[] = []
  for (const raw of body.split(/[,，、]/)) {
    const t = raw.trim().replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ').trim()
    if (!t || seen.has(t.toLowerCase())) continue
    seen.add(t.toLowerCase())
    tags.push(t)
  }
  return tags.join(', ')
}

/** MOSS 版面讀不出來時的原因（照 ElondiaRPG 的句子）。 */
export const LAYOUT_BROKEN = 'AI 回的 MOSS 版面不是正確的 JSON，請再試一次'

/** 從文字裡取第一個 { 到最後一個 } 的 JSON 物件；不是物件回 null。 */
function jsonObjectOf(text: string): Record<string, unknown> | null {
  const a = text.indexOf('{'), b = text.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    const v = JSON.parse(text.slice(a, b + 1)) as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * 讀 MOSS 版面（形狀的檢查，框的換算與修正在介面的 mossLayout.ts）：要是 JSON 物件，有 caption（文字）或 items（陣列）；
 * 只留 caption、items（是物件的）、negative。讀不出來回 null。
 */
export function readLayout(text: string): string | null {
  const o = jsonObjectOf(stripFences(text))
  if (!o || (typeof o.caption !== 'string' && !Array.isArray(o.items))) return null
  const items = Array.isArray(o.items) ? o.items.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) : []
  const caption = typeof o.caption === 'string' ? o.caption.trim() : ''
  if (!caption && !items.length) return null
  const negative = Array.isArray(o.negative) ? o.negative.filter((x) => typeof x === 'string').join(', ') : typeof o.negative === 'string' ? o.negative.trim() : ''
  return JSON.stringify({ caption, items, ...(negative ? { negative } : {}) })
}

/**
 * 照寫法的整理方式整理預處理的回覆（照 ElondiaRPG 的 cleanPreprocessed）：模型被要求交 { "positive": "…" }（只有這一欄）時先取出來；
 * tags → cleanTags；text → 拿掉程式碼框與頭尾空白；layout → readLayout（讀不出來是錯誤 LAYOUT_BROKEN）。沒有結果是 { ok: false, reason: 'empty' }。
 * 寫在本文裡的思考先整段拿掉（stripThinking）：只有思考的回覆算沒有結果。
 */
export function cleanWritten(raw: unknown, output: WritingOutput): { ok: true; text: string } | { ok: false; reason: string } {
  let body = typeof raw === 'string' ? raw : raw && typeof raw === 'object' && typeof (raw as { positive?: unknown }).positive === 'string' ? (raw as { positive: string }).positive : ''
  body = stripThinking(body)
  const o = jsonObjectOf(stripFences(body))
  if (o && Object.keys(o).length === 1 && typeof o.positive === 'string') body = stripThinking(o.positive)
  if (output === 'layout') {
    if (!stripFences(body).trim()) return { ok: false, reason: 'empty' }
    const l = readLayout(body)
    return l ? { ok: true, text: l } : { ok: false, reason: LAYOUT_BROKEN }
  }
  const text = output === 'tags' ? cleanTags(body) : stripFences(body).trim()
  return text ? { ok: true, text } : { ok: false, reason: 'empty' }
}
