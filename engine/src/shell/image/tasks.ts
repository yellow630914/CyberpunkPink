// L7 外殼：生圖的兩個 AI 任務（PROMPTS 10.3 節、AI_TASKS 4.6 節；dev/work/M7-image-core.md 第 3 項）。
// image_prompt（預處理）：人物資料 → 這個人物的正向提示詞。storyboard（分鏡）：一段正文 → 要畫的幾個畫面（submit_storyboard）。
// 兩個任務的規則由組裝照段落 id 取（M7-core-prompts；shell/ai/compose.ts）：role、framework、硬規則的槽位（H16 是開關，生圖自己的文字）、execution、negative；
// 段落文字照「提示詞組的差異 → 玩家的生圖提示詞（ImagePrompts.rules）→ 預設資料 tasks/image_prompt.json、storyboard.json → DEFAULT_IMAGE_RULES」取。
// 輸出格式那一句與 H5 那一句（IMAGE_H5_RULE）由引擎接在 system 的最後，沒有開關、蓋不掉。imageSystem 留著給舊的程式與測試看段落。
// 不寫死成人路由：adult 看這一張工作的路由（TaskCtx.adult）。
// 0ek-1（照 ElondiaRPG；dev/adr/0110）：**失敗不走退路**（onExhausted 是 wait）：沒有來源、被拒、空的、讀不出來時由 GameImages 停下寫原因、可以重試。
// 回覆照 Elondia 寬鬆地讀（output 是 text，自己取 JSON）：分鏡容忍程式碼框、前後的說明、after 寫成「第 7 段」「"7"」、多餘的逗號，被截斷時留下寫完的那幾張；
// 不認得的人、同一段重複的、超過張數的略過；預處理拿掉程式碼框與「tags:」字頭、標籤去重。
// 規則組（imagePromptFallback）只剩一個用處：AI 全關時的立繪（R1，等於 Elondia 的「不預處理」）。分鏡沒有規則組（AI 全關時紀錄插圖不畫）。

import type { ClampNote } from '../../core/types'
import { isRecord } from '../../core/util/sanitize'
import type { TaskCheck, TaskDef, TaskPrompt, TaskRegistry } from '../ai/tasks'
import type { PromptSlot, TaskPromptSpec } from '../ai/compose'
import { HARD_SLOT } from '../ai/compose'
import { hardList } from '../ai/promptset'
import { objectSchema } from '../ai/outputSchema'
import { dedupeTags, joinPrompt, positionCenter } from './compose'
import type { ImagePrompts, ImageTaskId } from './prompts'
import { DEFAULT_IMAGE_RULES, IMAGE_PROMPT_TASK, STORYBOARD_TASK } from './prompts'
import type { CastEntry } from './report'
import { SCENE_CHARS_MAX, ratingRank } from './report'
import type { SubjectSheet } from './subject'
import type { ImageCaps, ImageRating } from './types'
import { IMAGE_RATINGS } from './types'

export const IMAGE_TASK_OWNER = 'shell/image'

export interface ImagePromptInput {
  /** 用途：立繪，或一張分鏡裡的人物 */
  purpose: 'portrait' | 'scene'
  /** 給預處理看的人物資料（成人的事實已經照路由篩過：sheetView） */
  sheet: SubjectSheet
  mode: ImageCaps['promptMode']
  /** 畫風（給預處理參考；正向的畫風由組提示詞接） */
  style: string
  /** 標籤對照的摘錄 */
  excerpt: Array<{ key: string; value: string; tags: string }>
  /** 分鏡給這個人物的描述（立繪沒有） */
  hint?: string
  /** 規則的覆寫（不進 <input>） */
  prompts: ImagePrompts
}

export interface ImagePromptOutput {
  positive: string
}

export interface StoryboardChar {
  ref: string
  position?: string
  prompt: string
}

export interface StoryboardImage {
  /** 插在第幾段之後（從 1 起） */
  after: number
  rating: ImageRating
  scene: string
  characters: StoryboardChar[]
}

export interface StoryboardPlan {
  images: StoryboardImage[]
}

export interface StoryboardInput {
  paragraphs: string[]
  /** 候選人物：每個人一行摘要；name 是人物資料的名字（AI 把名字寫進 ref 時照名字認，照 Elondia） */
  cast: Array<CastEntry & { line: string; name?: string }>
  /** 要幾張（已經照手動 6、自動 4、段數夾過） */
  count: number
  pov: 'first' | 'third'
  /** 評級的上限 */
  cap: ImageRating
  /** 地點的標籤（給分鏡參考） */
  place: string
  mode: ImageCaps['promptMode']
  prompts: ImagePrompts
}

/**
 * 生圖兩個任務的提示詞宣告：段落 role、framework、硬規則（H6、H9、H16；H16 用生圖自己的文字）、execution、negative；
 * DEFAULT_IMAGE_RULES 的 execution（交什麼格式）變成引擎接的輸出格式。不帶城市常駐條目與世界書；H5 用生圖那一句。
 */
export function imagePromptSpec(task: ImageTaskId): TaskPromptSpec {
  const d = DEFAULT_IMAGE_RULES[task]
  const sections: PromptSlot[] = [{ id: 'role', text: d.role }, { id: 'framework', text: d.framework }, HARD_SLOT, { id: 'execution', text: '' }, { id: 'negative', text: '' }]
  return { sections, hard: hardList(['H6', 'H9', 'H16']), hardText: { H16: d['hard.H16'] }, output: d.execution, h5: 'image', city: false, lore: false }
}

/** 玩家的生圖提示詞裡這個任務的段落覆寫（hard.* 早就被 sanitizeImagePrompts 丟掉）。 */
const rulesOf = (p: ImagePrompts | undefined, task: ImageTaskId): Pick<TaskPrompt, 'rules'> => {
  const r = p?.rules?.[task]
  const kept = r ? Object.fromEntries(Object.entries(r).filter((e): e is [string, string] => typeof e[1] === 'string' && !e[0].startsWith('hard'))) : {}
  return Object.keys(kept).length ? { rules: kept } : {}
}

/** 給 AI 看的人物資料：傳進來的已經照路由篩過（sheetView），性別、私處、器官只在成人路由而且「身體的私密描寫」開著時在 facts 裡。 */
const sheetForAi = (s: SubjectSheet): Record<string, unknown> => ({
  ...(s.name ? { name: s.name } : {}), ...(s.age !== undefined ? { age: s.age } : {}),
  facts: s.facts.map((f) => ({ key: f.key, value: f.value })), ...(s.text ? { text: s.text } : {}),
})

/**
 * 規則組（R1：AI 全關時的立繪，等於 ElondiaRPG 的「不預處理」）：照標籤對照把事實換成標籤（對不到的略過），接上分鏡給的描述。
 * 畫風不在這裡接，由組提示詞接。AI 開著時任何失敗都不用它（停下寫原因，0ek-1）。
 */
export function imagePromptFallback(input: Pick<ImagePromptInput, 'excerpt' | 'hint' | 'mode'>): ImagePromptOutput {
  const positive = joinPrompt(input.mode, [...input.excerpt.map((e) => e.tags), input.hint])
  // 標籤模式：同一個標籤只留一個（0g3 J4：身上三件衣服，每件的通用標籤各接一次）
  return { positive: input.mode === 'tags' ? dedupeTags(positive) : positive }
}

/** 拿掉程式碼框（```json、```）。 */
const stripFences = (text: string): string => text.replace(/```[a-z]*\n?/gi, '').replace(/```/g, '')

/**
 * 整理模型回傳的標籤（照 ElondiaRPG imageInfo.ts 的 cleanTags）：拿掉程式碼框與「tags:」這類字頭，換行改成逗號，
 * 逗號（半形、全形、頓號）分開，去頭尾的引號與多餘的空白，不分大小寫去掉重複，用「, 」接回去。只整理形狀，不看內容。
 * 冪等（0g7）：整理一遍之後，標籤頭尾可能又露出新的引號、空白或「tags:」字頭（例：「! '」拿掉引號後剩「! 」），
 * 所以整理到不再變為止（每一遍只會拿掉東西，很快收斂；最多 8 遍當保險）。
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

/** 從 start 起找配對的右括號（略過字串裡的括號）；找不到回 -1（照 ElondiaRPG sceneInfo.ts 的 closingBrace）。 */
function closingBrace(text: string, start: number): number {
  let depth = 0
  let inStr = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]!
    if (inStr) {
      if (ch === '\\') i++
      else if (ch === '"') inStr = false
    } else if (ch === '"') inStr = true
    else if (ch === '{' || ch === '[') depth++
    else if (ch === '}' || ch === ']') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

/**
 * 讀預處理的回覆（寬鬆，照 Elondia）：物件取 positive；文字先拿掉程式碼框，寫成 { "positive": "…" } 的取那一欄，否則整段就是結果。
 * mode 是 tags 時照 cleanTags 整理（去重、拿掉字頭），其餘只去頭尾的空白。讀不到是空字串。
 */
export function readImagePrompt(raw: unknown, mode?: ImageCaps['promptMode']): string {
  let body = ''
  if (isRecord(raw)) body = typeof raw.positive === 'string' ? raw.positive : ''
  else if (typeof raw === 'string') {
    body = stripFences(raw)
    const a = body.indexOf('{')
    const b = a >= 0 ? closingBrace(body, a) : -1
    if (b > a) {
      try {
        const obj = JSON.parse(body.slice(a, b + 1)) as unknown
        if (isRecord(obj) && typeof obj.positive === 'string') body = obj.positive
      } catch {
        // 不是 JSON（例：NovelAI 的 {強調}）：整段就是結果
      }
    }
  }
  return mode === 'tags' ? cleanTags(body) : stripFences(body).trim()
}

export function imagePromptTask(): TaskDef<ImagePromptInput, ImagePromptOutput> {
  return {
    id: IMAGE_PROMPT_TASK,
    name: '生成立繪、紀錄插圖',
    group: 'tools',
    owner: IMAGE_TASK_OWNER,
    size: 'S',
    // 自己讀回覆（寬鬆，照 Elondia）：不經 parseJsonLoose
    output: 'text',
    schema: { name: 'submit_image_prompt', schema: objectSchema({ positive: { type: 'string' } }) },
    // 試到最後都沒過就停下（GameImages 寫原因、可以重試），不自動用規則組（0ek-1）
    onExhausted: 'wait',
    prompt: imagePromptSpec(IMAGE_PROMPT_TASK),
    build(input) {
      const body = { purpose: input.purpose, mode: input.mode, style: input.style, sheet: sheetForAi(input.sheet), excerpt: input.excerpt, ...(input.hint ? { hint: input.hint } : {}) }
      return { ...rulesOf(input.prompts, IMAGE_PROMPT_TASK), sections: [['input', JSON.stringify(body)]] }
    },
    check(raw, input): TaskCheck<ImagePromptOutput> {
      // 不做詞表檢查、不限長度：照原樣交出去（第二批裁決第 5 條；照 Elondia 只看有沒有結果）
      const positive = readImagePrompt(raw, input?.mode)
      if (!positive) return { ok: false, errors: ['positive：沒有交出結果；要交 { "positive": "…" }，positive 是一段不是空的文字'] }
      return { ok: true, value: { positive } }
    },
    fallback: (input) => imagePromptFallback(input),
  }
}

/** 分鏡讀不出來的種類（GameImages 照它寫給玩家看的原因，照 ElondiaRPG sceneInfo.ts 的句子）。 */
export type StoryboardProblem = 'empty' | 'not_json' | 'truncated' | 'no_scene'

/** 每一種讀不出來的錯誤：帶進下一次請求的 <previous_error>（給 AI 看的）。 */
export const STORYBOARD_AI_ERRORS: Readonly<Record<StoryboardProblem, string>> = {
  empty: '(root)：回覆是空的；要交 { "images": [ … ] }',
  not_json: '(root)：回覆不是 JSON；要交 { "images": [ … ] }',
  truncated: '(root)：回覆被截斷了，沒有一張寫完；少寫幾張、每張寫短一點',
  no_scene: 'images：沒有一張寫出畫面；每張要有 after（第幾段之後）與 scene（畫面）',
}

export type StoryboardJson = { ok: true; raw: unknown; truncated: boolean } | { ok: false; problem: Exclude<StoryboardProblem, 'no_scene'>; excerpt?: string }

/**
 * 從分鏡的回覆裡取出 JSON（比一般的 JSON 寬鬆；照 ElondiaRPG sceneInfo.ts 的 extractSceneJson）：容忍 ```json 區塊、前後的說明、
 * after 寫成「第 7 段」「"7"」、多餘的逗號；回覆被截斷時留下 images 裡寫完的那幾張（truncated）。
 * 讀不出來時說是空的（empty）、不是 JSON（not_json，excerpt 是回覆的前 80 字）、還是被截斷而一張都沒寫完（truncated）。
 */
export function extractStoryboardJson(text: string): StoryboardJson {
  const fenced = /```(?:json)?\s*([\s\S]*?)(?:```|$)/.exec(text)
  let body = (fenced ? fenced[1]! : text).trim()
  const start = body.indexOf('{')
  if (start < 0) {
    const t = text.trim()
    if (!t) return { ok: false, problem: 'empty' }
    return { ok: false, problem: 'not_json', excerpt: `${t.slice(0, 80)}${t.length > 80 ? '…' : ''}` }
  }
  body = body.slice(start)
    // after 只要數字："after": 第7段、"after": "7" → "after": 7
    .replace(/"after"\s*:\s*("?)[^\d\-",}\n]*?(-?\d+)[^,}\n]*?\1(?=\s*[,}\n])/g, '"after": $2')
    // 多餘的逗號
    .replace(/,(\s*[}\]])/g, '$1')
  const end = closingBrace(body, 0)
  if (end >= 0) {
    try {
      return { ok: true, raw: JSON.parse(body.slice(0, end + 1)) as unknown, truncated: false }
    } catch {
      const t = text.trim()
      return { ok: false, problem: 'not_json', excerpt: `${t.slice(0, 80)}${t.length > 80 ? '…' : ''}` }
    }
  }
  // 被截斷：留下 images 裡寫完的幾張
  const list = /"images"\s*:\s*\[/.exec(body)
  if (list) {
    const images: unknown[] = []
    let i = list.index + list[0].length
    for (;;) {
      const open = body.indexOf('{', i)
      if (open < 0) break
      const close = closingBrace(body, open)
      if (close < 0) break
      try {
        images.push(JSON.parse(body.slice(open, close + 1)))
      } catch {
        break
      }
      i = close + 1
    }
    if (images.length) return { ok: true, raw: { images }, truncated: true }
  }
  return { ok: false, problem: 'truncated' }
}

const POSITIONS = ['left', 'center', 'right'] as const
/** 位置的一句換成 left、center、right（認不得、沒寫的是 center，照 Elondia）。 */
function positionWord(pos: unknown): (typeof POSITIONS)[number] {
  const c = positionCenter(typeof pos === 'string' ? pos : undefined)
  return !c ? 'center' : c.x < 0.5 ? 'left' : c.x > 0.5 ? 'right' : 'center'
}

/**
 * 讀分鏡（純函式；照 ElondiaRPG sceneInfo.ts 的 parseScenePlans 與 parseScenePlan，寬鬆）：
 * - 沒有 images、只有一張（有 scene）的，當成插在最後一段之後。
 * - after 不是 1～段數的整數、同一段重複的、沒寫出畫面（scene）的那一張略過；照 after 排好，最多 count 張（多的略過）。
 * - 人物：ref 照候選名單認（也認名字），不認得的、重複的、prompt 是空的略過，最多 4 人；位置是 left、center、right（認不得的是 center），
 *   兩個人站在同一邊時拉開（左、右）。
 * - 評級：認不得的當 general；超過上限夾下來並記一筆（不是成人的紀錄上限是 general）。
 * 一張都沒有時不過（no_scene）。
 */
export function checkStoryboard(raw: unknown, input: Pick<StoryboardInput, 'paragraphs' | 'cast' | 'count' | 'cap'>): TaskCheck<StoryboardPlan> {
  const r = isRecord(raw) ? raw : {}
  const n = input.paragraphs.length
  const list: unknown[] = Array.isArray(r.images) ? r.images : typeof r.scene === 'string' ? [{ ...r, after: n }] : []
  const clamps: ClampNote[] = []
  const images: StoryboardImage[] = []
  list.forEach((img, i) => {
    if (!isRecord(img)) return
    const after = Number(img.after)
    if (!Number.isInteger(after) || after < 1 || after > n || images.some((x) => x.after === after)) return
    const scene = typeof img.scene === 'string' ? img.scene.trim() : ''
    if (!scene) return
    const characters: Array<StoryboardChar & { position: string }> = []
    for (const c of Array.isArray(img.characters) ? img.characters : []) {
      if (characters.length >= SCENE_CHARS_MAX || !isRecord(c)) continue
      const who = input.cast.find((m) => m.ref === c.ref || (m.name !== undefined && m.name === c.ref))
      if (!who || characters.some((x) => x.ref === who.ref) || typeof c.prompt !== 'string' || !c.prompt.trim()) continue
      characters.push({ ref: who.ref, position: positionWord(c.position), prompt: c.prompt.trim() })
    }
    // 兩個人都站在同一邊時拉開
    if (characters.length === 2 && characters[0]!.position === characters[1]!.position) {
      characters[0]!.position = 'left'
      characters[1]!.position = 'right'
    }
    let rating: ImageRating = (IMAGE_RATINGS as readonly unknown[]).includes(img.rating) ? (img.rating as ImageRating) : 'general'
    if (ratingRank(rating) > ratingRank(input.cap)) {
      clamps.push({ path: `images[${i}].rating`, from: rating, to: input.cap, limit: input.cap, notice: '這一段的插圖評級超過上限，降到上限。' })
      rating = input.cap
    }
    images.push({ after, rating, scene, characters })
  })
  if (!images.length) return { ok: false, errors: [STORYBOARD_AI_ERRORS.no_scene] }
  return { ok: true, value: { images: images.sort((a, b) => a.after - b.after).slice(0, Math.max(1, input.count)) }, clamps }
}

/**
 * 讀分鏡的整段回覆：文字先照 extractStoryboardJson 取出 JSON（物件直接讀），再照 checkStoryboard 讀。
 * 被截斷而留下幾張時照樣過，記一筆「分鏡的回覆被截斷了，只畫寫完的那幾張。」。
 */
export function readStoryboard(raw: unknown, input: Pick<StoryboardInput, 'paragraphs' | 'cast' | 'count' | 'cap'>): TaskCheck<StoryboardPlan> {
  let truncated = false
  if (typeof raw === 'string') {
    const got = extractStoryboardJson(raw)
    if (!got.ok) return { ok: false, errors: [STORYBOARD_AI_ERRORS[got.problem]] }
    raw = got.raw
    truncated = got.truncated
  }
  const checked = checkStoryboard(raw, input)
  if (!checked.ok || !truncated) return checked
  return { ...checked, clamps: [...(checked.clamps ?? []), { path: 'images', from: 'truncated', to: checked.value.images.length, notice: '分鏡的回覆被截斷了，只畫寫完的那幾張。' }] }
}

/** 最後一次的回覆是哪一種讀不出來（GameImages 照它寫原因；讀得出來但一張都沒有是 no_scene）。 */
export function storyboardProblemOf(text: string): { problem: StoryboardProblem; excerpt?: string } {
  const got = extractStoryboardJson(text)
  return got.ok ? { problem: 'no_scene' } : { problem: got.problem, ...(got.excerpt !== undefined ? { excerpt: got.excerpt } : {}) }
}

export function storyboardTask(): TaskDef<StoryboardInput, StoryboardPlan> {
  return {
    id: STORYBOARD_TASK,
    name: '紀錄插圖的分鏡',
    group: 'tools',
    owner: IMAGE_TASK_OWNER,
    size: 'M',
    // 自己讀回覆（寬鬆，照 Elondia）：不經 parseJsonLoose
    output: 'text',
    schema: {
      name: 'submit_storyboard',
      // 每一層 additionalProperties: false（0an）
      schema: objectSchema({
        images: {
          type: 'array',
          items: objectSchema({
            after: { type: 'integer' }, rating: { enum: [...IMAGE_RATINGS] }, scene: { type: 'string' },
            characters: { type: 'array', items: objectSchema({ ref: { type: 'string' }, position: { type: 'string' }, prompt: { type: 'string' } }, ['ref', 'prompt']) },
          }),
        },
      }),
    },
    // 沒有規則組：試到最後都沒過就停下（GameImages 寫原因、可以重試；0ek-1）
    onExhausted: 'wait',
    prompt: imagePromptSpec(STORYBOARD_TASK),
    build(input) {
      const body = { count: input.count, paragraphs: input.paragraphs.length, pov: input.pov, cap: input.cap, mode: input.mode, place: input.place, cast: input.cast.map((c) => ({ ref: c.ref, line: c.line })) }
      return {
        ...rulesOf(input.prompts, STORYBOARD_TASK),
        sections: [['input', JSON.stringify(body)], ['text', input.paragraphs.map((p, i) => `[${i + 1}] ${p}`).join('\n')]],
      }
    },
    check: (raw, input) => readStoryboard(raw, input),
    // 介面要求每個任務有 fallback；分鏡沒有規則組，交一份空的（GameImages 不用它，試跑在 AI 關著時看到的就是空的）
    fallback: () => ({ images: [] }),
  }
}

/** 註冊兩個任務（Game.useKernel 叫）。 */
export function registerImageTasks(tasks: TaskRegistry): void {
  tasks.register(imagePromptTask())
  tasks.register(storyboardTask())
}
