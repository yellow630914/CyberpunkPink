// L7 外殼：生圖的兩個 AI 任務（PROMPTS 10.3 節、AI_TASKS 4.6 節；dev/work/M7-image-core.md 第 3 項）。
// image_prompt（預處理）：人物資料 → 這個人物的正向提示詞。storyboard（分鏡）：一段正文 → 要畫的幾個畫面（submit_storyboard）。
// 兩個任務的固定前段由 imageSystem 組：規則的段落（role、framework、hard.H16、execution）照順序，最後由引擎接 H5 那一句。
// 不寫死成人路由：adult 看這一張工作的路由（TaskCtx.adult）。AI 關著或失敗走規則的退路。

import type { ClampNote } from '../../core/types'
import { isRecord } from '../../core/util/sanitize'
import type { TaskCheck, TaskDef, TaskRegistry } from '../ai/tasks'
import { joinPrompt } from './compose'
import type { ImagePrompts } from './prompts'
import { IMAGE_PROMPT_TASK, STORYBOARD_TASK, imageSystem } from './prompts'
import type { CastEntry } from './report'
import { SCENE_CHARS_MAX, ratingRank } from './report'
import type { SubjectSheet } from './subject'
import type { ImageCaps, ImageRating } from './types'
import { IMAGE_RATINGS } from './types'

export const IMAGE_TASK_OWNER = 'shell/image'
/** 預處理的結果最長幾個字（超過算驗證不過）。 */
export const POSITIVE_MAX = 4000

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
  /** 候選人物：每個人一行摘要 */
  cast: Array<CastEntry & { line: string }>
  /** 要幾張（已經照手動 6、自動 4、段數夾過） */
  count: number
  pov: 'first' | 'third'
  /** 評級的上限 */
  cap: ImageRating
  /** 地點的標籤（退路的場景） */
  place: string
  mode: ImageCaps['promptMode']
  prompts: ImagePrompts
}

/** 給 AI 看的人物資料：傳進來的已經照路由篩過（sheetView），性別、私處、器官只在成人路由而且「身體的私密描寫」開著時在 facts 裡。 */
const sheetForAi = (s: SubjectSheet): Record<string, unknown> => ({
  ...(s.name ? { name: s.name } : {}), ...(s.age !== undefined ? { age: s.age } : {}),
  facts: s.facts.map((f) => ({ key: f.key, value: f.value })), ...(s.text ? { text: s.text } : {}),
})

/** 預處理的退路：照標籤對照把事實換成標籤（對不到的略過），接上分鏡給的描述。畫風由組提示詞接在最前面。 */
export function imagePromptFallback(input: Pick<ImagePromptInput, 'excerpt' | 'hint' | 'mode'>): ImagePromptOutput {
  return { positive: joinPrompt(input.mode, [...input.excerpt.map((e) => e.tags), input.hint]) }
}

export function imagePromptTask(): TaskDef<ImagePromptInput, ImagePromptOutput> {
  return {
    id: IMAGE_PROMPT_TASK,
    owner: IMAGE_TASK_OWNER,
    size: 'S',
    output: 'json',
    schema: { name: 'submit_image_prompt', schema: { type: 'object', required: ['positive'], properties: { positive: { type: 'string' } } } },
    onExhausted: 'fallback',
    build(input) {
      const body = { purpose: input.purpose, mode: input.mode, style: input.style, sheet: sheetForAi(input.sheet), excerpt: input.excerpt, ...(input.hint ? { hint: input.hint } : {}) }
      return { system: imageSystem(IMAGE_PROMPT_TASK, input.prompts), sections: [['input', JSON.stringify(body)]] }
    },
    check(raw): TaskCheck<ImagePromptOutput> {
      if (!isRecord(raw)) return { ok: false, errors: ['(root)：要交一個物件 { "positive": "…" }'] }
      if (typeof raw.positive !== 'string' || raw.positive.trim() === '') return { ok: false, errors: ['positive：要是一段不是空的文字'] }
      if (raw.positive.length > POSITIVE_MAX) return { ok: false, errors: [`positive：最多 ${POSITIVE_MAX} 字`] }
      // 不做詞表檢查：照原樣交出去（第二批裁決第 5 條）
      return { ok: true, value: { positive: raw.positive.trim() } }
    },
    fallback: (input) => imagePromptFallback(input),
  }
}

/** 分鏡的退路：一張，插在最後一段之後，評級 general，人物是主角加隊伍（第一人稱時沒有主角），場景用地點的標籤。 */
export function storyboardFallback(input: Pick<StoryboardInput, 'paragraphs' | 'cast' | 'pov' | 'place'>): StoryboardPlan {
  const characters = input.cast
    .filter((c) => (c.role === 'player' && input.pov !== 'first') || c.role === 'party')
    .slice(0, SCENE_CHARS_MAX)
    .map((c) => ({ ref: c.ref, prompt: '' }))
  return { images: [{ after: Math.max(1, input.paragraphs.length), rating: 'general', scene: input.place, characters }] }
}

/** 檢查分鏡（純函式）：after 在段落範圍內、同一段只一張、ref 在名單內、每張最多 4 人、張數不超過 count；評級超過上限夾下來並記一筆。 */
export function checkStoryboard(raw: unknown, input: Pick<StoryboardInput, 'paragraphs' | 'cast' | 'count' | 'cap'>): TaskCheck<StoryboardPlan> {
  if (!isRecord(raw) || !Array.isArray(raw.images)) return { ok: false, errors: ['images：要交一個陣列'] }
  const errors: string[] = []
  const clamps: ClampNote[] = []
  const n = input.paragraphs.length
  const refs = new Set(input.cast.map((c) => c.ref))
  if (raw.images.length === 0) errors.push('images：至少要有一張')
  if (raw.images.length > input.count) errors.push(`images：最多 ${input.count} 張，交了 ${raw.images.length} 張`)
  const afters = new Set<number>()
  const images: StoryboardImage[] = []
  raw.images.forEach((img, i) => {
    const at = `images[${i}]`
    if (!isRecord(img)) return void errors.push(`${at}：要是一個物件`)
    const after = img.after
    if (typeof after !== 'number' || !Number.isInteger(after) || after < 1 || after > n) errors.push(`${at}.after：要是 1～${n} 的整數`)
    else if (afters.has(after)) errors.push(`${at}.after：第 ${after} 段之後已經有一張了`)
    else afters.add(after)
    let rating = img.rating as ImageRating
    if (!(IMAGE_RATINGS as readonly unknown[]).includes(rating)) errors.push(`${at}.rating：要是 ${IMAGE_RATINGS.join('、')} 之一`)
    else if (ratingRank(rating) > ratingRank(input.cap)) {
      clamps.push({ path: `${at}.rating`, from: rating, to: input.cap, limit: input.cap, notice: '這一段的插圖評級超過上限，降到上限。' })
      rating = input.cap
    }
    if (typeof img.scene !== 'string' || img.scene.trim() === '') errors.push(`${at}.scene：要是一段不是空的文字`)
    const chars = Array.isArray(img.characters) ? img.characters : null
    if (!chars) errors.push(`${at}.characters：要是一個陣列`)
    else if (chars.length > SCENE_CHARS_MAX) errors.push(`${at}.characters：最多 ${SCENE_CHARS_MAX} 人`)
    const seen = new Set<string>()
    const characters: StoryboardChar[] = []
    ;(chars ?? []).forEach((c, j) => {
      const cat = `${at}.characters[${j}]`
      if (!isRecord(c)) return void errors.push(`${cat}：要是一個物件`)
      if (typeof c.ref !== 'string' || !refs.has(c.ref)) return void errors.push(`${cat}.ref：「${String(c.ref)}」不在候選名單裡`)
      if (seen.has(c.ref)) return void errors.push(`${cat}.ref：「${c.ref}」重複了`)
      seen.add(c.ref)
      if (typeof c.prompt !== 'string' || c.prompt.trim() === '') return void errors.push(`${cat}.prompt：要是一段不是空的文字`)
      characters.push({ ref: c.ref, prompt: c.prompt.trim(), ...(typeof c.position === 'string' && c.position.trim() ? { position: c.position.trim() } : {}) })
    })
    if (typeof after === 'number' && typeof img.scene === 'string') images.push({ after, rating, scene: img.scene.trim(), characters })
  })
  if (errors.length) return { ok: false, errors }
  return { ok: true, value: { images: images.sort((a, b) => a.after - b.after) }, clamps }
}

export function storyboardTask(): TaskDef<StoryboardInput, StoryboardPlan> {
  return {
    id: STORYBOARD_TASK,
    owner: IMAGE_TASK_OWNER,
    size: 'M',
    output: 'json',
    schema: {
      name: 'submit_storyboard',
      schema: {
        type: 'object', required: ['images'],
        properties: {
          images: {
            type: 'array',
            items: {
              type: 'object', required: ['after', 'rating', 'scene', 'characters'],
              properties: {
                after: { type: 'integer' }, rating: { enum: [...IMAGE_RATINGS] }, scene: { type: 'string' },
                characters: { type: 'array', items: { type: 'object', required: ['ref', 'prompt'], properties: { ref: { type: 'string' }, position: { type: 'string' }, prompt: { type: 'string' } } } },
              },
            },
          },
        },
      },
    },
    onExhausted: 'fallback',
    build(input) {
      const body = { count: input.count, paragraphs: input.paragraphs.length, pov: input.pov, cap: input.cap, mode: input.mode, place: input.place, cast: input.cast.map((c) => ({ ref: c.ref, line: c.line })) }
      return {
        system: imageSystem(STORYBOARD_TASK, input.prompts),
        sections: [['input', JSON.stringify(body)], ['text', input.paragraphs.map((p, i) => `[${i + 1}] ${p}`).join('\n')]],
      }
    },
    check: (raw, input) => checkStoryboard(raw, input),
    fallback: (input) => storyboardFallback(input),
  }
}

/** 註冊兩個任務（Game.useKernel 叫）。 */
export function registerImageTasks(tasks: TaskRegistry): void {
  tasks.register(imagePromptTask())
  tasks.register(storyboardTask())
}
