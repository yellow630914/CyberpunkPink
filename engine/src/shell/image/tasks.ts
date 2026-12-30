// L7 外殼：生圖的兩個 AI 任務（PROMPTS 10.3 節、AI_TASKS 4.6 節；dev/work/M7-image-core.md 第 3 項）。
// image_prompt（預處理）：人物資料 → 這個人物的正向提示詞。storyboard（分鏡）：一段正文 → 要畫的幾個畫面（submit_storyboard）。
// 兩個任務的規則由組裝照段落 id 取（M7-core-prompts；shell/ai/compose.ts）：role、framework、硬規則的槽位（H16 是開關，生圖自己的文字）、execution、negative；
// 段落文字照「提示詞組的差異 → 玩家的生圖提示詞（ImagePrompts.rules）→ 預設資料 tasks/image_prompt.json、storyboard.json → DEFAULT_IMAGE_RULES」取。
// 輸出格式那一句與 H5 那一句（IMAGE_H5_RULE）由引擎接在 system 的最後，沒有開關、蓋不掉。imageSystem 留著給舊的程式與測試看段落。
// 不寫死成人路由：adult 看這一張工作的路由（TaskCtx.adult）。
// 0ek-1（照 ElondiaRPG；dev/adr/0110）：**失敗不走退路**（onExhausted 是 wait）：沒有來源、被拒、空的、讀不出來時由 GameImages 停下寫原因、可以重試。
// 回覆照 Elondia 寬鬆地讀（output 是 text，自己取 JSON）：分鏡容忍程式碼框、前後的說明、after 寫成「第 7 段」「"7"」、多餘的逗號，被截斷時留下寫完的那幾張；
// 不認得的人、同一段重複的、超過張數的略過；預處理拿掉程式碼框與「tags:」字頭、標籤去重。
// 規則組（imagePromptFallback）只剩一個用處：AI 全關時的立繪（R1）。分鏡沒有規則組（AI 全關時紀錄插圖不畫）。
// 0ek-E（照 ElondiaRPG；dev/adr/0117）：
// - 預處理＝照這個服務選的寫法（<writing>：Danbooru 標籤、英文句子、JSON、MOSS 版面或自訂）改寫模板組好的角色形象描述（<input>）；回覆照寫法的整理方式整理（describe.ts 的 cleanWritten）。
// - 分鏡＝Elondia 的 scenePrompt：地點、時間、經過、玩家描述的做法、成人場景的說明、分段編號的正文（最多 6000 字）、可以登場的人的描述；
//   自動（AI 在上限內挑張數）、手動（玩家勾的位置、已經有的、續寫從哪段起、每個位置的方向）、重新分鏡（原本的分鏡與玩家的一句）三種；
//   每個人的提示詞一次寫完（不再每人問一次預處理，H5），照服務的寫法寫；MOSS 版面另外寫框。

import type { ClampNote } from '../../core/types'
import { isRecord } from '../../core/util/sanitize'
import type { TextFold } from '../../core/util/script'
import { matchByName } from '../../core/util/script'
import type { TaskCheck, TaskDef, TaskPrompt, TaskRegistry } from '../ai/tasks'
import type { PromptSlot, TaskPromptSpec } from '../ai/compose'
import { HARD_SLOT } from '../ai/compose'
import { hardList } from '../ai/promptset'
import { objectSchema } from '../ai/outputSchema'
import { dedupeTags, joinPrompt, positionCenter } from './compose'
import { BUILTIN_WRITINGS, CAMERA_FIRST_RULES, LAYOUT_BROKEN, MOSS_LAYOUT_RULES, MOSS_WRITING_RULES, cleanWritten } from './describe'
import { stripThinking } from '../ai/think'
import type { ImagePrompts, ImageTaskId, ImageWriting } from './prompts'
import { DEFAULT_IMAGE_RULES, IMAGE_PROMPT_TASK, STORYBOARD_TASK } from './prompts'
import type { CastEntry } from './report'
import { SCENE_CHARS_MAX, numberedParagraphs, ratingRank } from './report'
import type { ImageCaps, ImageRating, StoryboardChar, StoryboardImage, StoryboardItem } from './types'
import { IMAGE_RATINGS } from './types'

export type { StoryboardChar, StoryboardImage, StoryboardItem } from './types'

export const IMAGE_TASK_OWNER = 'shell/image'

export interface ImagePromptInput {
  /** 用途：立繪（0ek-E 起分鏡一次寫完每個人，不再每人問一次預處理） */
  purpose: 'portrait'
  /** 預處理之前的描述（模板組好的，或玩家記住、改過的；describe.ts 的 portraitDescription） */
  description: string
  /** 這個服務選的寫法（不預處理時不會問這個任務） */
  writing: ImageWriting
  mode: ImageCaps['promptMode']
  /** 標籤對照的摘錄（AI 全關時的規則組用；不送給 AI：描述裡的 Required tags 就是它） */
  excerpt: Array<{ key: string; value: string; tags: string }>
  /** 規則的覆寫（不進 <input>） */
  prompts: ImagePrompts
}

export interface ImagePromptOutput {
  positive: string
}

export interface StoryboardPlan {
  images: StoryboardImage[]
}

/** 分鏡要畫哪些位置（照 ElondiaRPG 的 SceneSegments）。after、kept、since 都是段落的編號（從 1 起）。 */
export type StoryboardSegments =
  | { kind: 'auto' }
  | { kind: 'manual'; after: number[]; kept: number[]; since?: number; notes: Record<string, string> }

/** 重新分鏡（D11，照 ElondiaRPG 的 SceneRevision）：原本的分鏡、玩家想改的一句、那張插圖畫的那一段。 */
export interface StoryboardRevision {
  plan: StoryboardImage
  note: string
  moment: string
}

export interface StoryboardInput {
  paragraphs: string[]
  /** 候選人物：ref、名字、描述（describe.ts 的 castDescription；已經照路由篩過）。AI 把名字寫進 id 時照名字認 */
  cast: Array<CastEntry & { line: string; name?: string }>
  /** 最多幾張（自動照設定與段數；手動是勾的位置數；重新分鏡是 1） */
  count: number
  pov: 'first' | 'third'
  /** 評級的上限 */
  cap: ImageRating
  mode: ImageCaps['promptMode']
  /** 地點（報告的地名，沒有時是地點標籤）、時間、經過（摘要）、玩家描述的做法 */
  place: string
  time?: string
  summary?: string
  intent?: string
  /** 成人場景（整則走成人路由的紀錄） */
  adult?: boolean
  segments?: StoryboardSegments
  revise?: StoryboardRevision
  /** 這個服務選的寫法（沒有是不預處理：英文自然語言） */
  writing?: ImageWriting | null
  /** 服務能分開描述每個人（NovelAI V4 這類；caps.multiChar） */
  multi?: boolean
  /** 繁簡不分的比對鍵（k.textFold）：AI 用簡體寫的名字照樣認得人；沒有時只比原文 */
  fold?: TextFold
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

/**
 * 規則組（R1：AI 全關時的立繪）：照標籤對照把事實換成標籤（對不到的略過），接上給的描述。
 * 畫風不在這裡接，由組提示詞接。AI 開著時任何失敗都不用它（停下寫原因，0ek-1）。
 */
export function imagePromptFallback(input: Pick<ImagePromptInput, 'excerpt' | 'mode'> & { hint?: string }): ImagePromptOutput {
  const positive = joinPrompt(input.mode, [...input.excerpt.map((e) => e.tags), input.hint])
  // 標籤模式：同一個標籤只留一個（0g3 J4：身上三件衣服，每件的通用標籤各接一次）
  return { positive: input.mode === 'tags' ? dedupeTags(positive) : positive }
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
 * 讀預處理的回覆（舊的介面；0ek-E 起照寫法整理，見 describe.ts 的 cleanWritten）：mode 是 tags 時照 cleanTags 整理，其餘拿掉程式碼框與頭尾空白。
 * 只交 { "positive": "…" } 的取那一欄。讀不到是空字串。
 */
export function readImagePrompt(raw: unknown, mode?: ImageCaps['promptMode']): string {
  const got = cleanWritten(raw, mode === 'tags' ? 'tags' : 'text')
  return got.ok ? got.text : ''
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
      // 照 Elondia 的 preprocessPrompt：寫法的指示，接著「角色形象描述：…」（舊的輸入沒有寫法時照 mode 用內建的 Danbooru 標籤或英文句子）
      const writing = input.writing ?? BUILTIN_WRITINGS.find((w) => w.id === (input.mode === 'sentence' ? 'english' : 'danbooru'))!
      return {
        ...rulesOf(input.prompts, IMAGE_PROMPT_TASK),
        sections: [['writing', writing.instructions.trim()], ['input', `角色形象描述：\n${input.description ?? ''}`]],
      }
    },
    check(raw, input): TaskCheck<ImagePromptOutput> {
      // 不做詞表檢查、不限長度：照原樣交出去（第二批裁決第 5 條；照 Elondia 只看有沒有結果與版面的形狀）
      const got = cleanWritten(raw, input?.writing?.output ?? (input?.mode === 'sentence' ? 'text' : 'tags'))
      if (!got.ok) return { ok: false, errors: [got.reason === LAYOUT_BROKEN ? `(root)：${LAYOUT_BROKEN}；要交一個有 caption 與 items 的 JSON 物件` : '(root)：沒有交出結果；照 <writing> 的格式交改寫後的提示詞'] }
      return { ok: true, value: { positive: got.text } }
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
export function extractStoryboardJson(reply: string): StoryboardJson {
  // 寫在本文裡的思考先整段拿掉（裡面常有大括號，會擋住後面的 JSON）
  const text = stripThinking(reply)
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

/** MOSS 版面的一段範圍（百分比 [起, 迄]，夾在 0～100、至少 3）；不是兩個數字回 undefined。 */
function spanOf(v: unknown): [number, number] | undefined {
  if (!Array.isArray(v) || v.length < 2) return undefined
  let [a, b] = [Number(v[0]), Number(v[1])]
  if (!Number.isFinite(a) || !Number.isFinite(b)) return undefined
  if (Math.abs(a) <= 1 && Math.abs(b) <= 1) [a, b] = [a * 100, b * 100]
  ;[a, b] = [Math.min(100, Math.max(0, Math.min(a, b))), Math.min(100, Math.max(0, Math.max(a, b)))]
  if (b - a < 3) [a, b] = [Math.max(0, Math.min(97, (a + b) / 2 - 1.5)), Math.min(100, Math.max(3, (a + b) / 2 + 1.5))]
  return [Math.round(a * 10) / 10, Math.round(b * 10) / 10]
}

/** 分鏡的讀法要看的輸入：段數、候選人物、上限、評級上限；手動只收勾的位置（allowed）；重新分鏡固定在原本那一段（fixed）。 */
export type StoryboardReadInput = Pick<StoryboardInput, 'paragraphs' | 'cast' | 'count' | 'cap'> & Partial<Pick<StoryboardInput, 'segments' | 'revise' | 'fold'>>

/** 分鏡寫的 id 是哪一位：先比 ref、再比名字（寫法一樣的優先；繁簡寫法不同的只有一位對得上才算，撞在一起的不猜）。 */
function castMember(input: StoryboardReadInput, said: unknown): StoryboardReadInput['cast'][number] | undefined {
  if (typeof said !== 'string') return undefined
  const byRef = input.cast.find((m) => m.ref === said)
  if (byRef) return byRef
  const named = matchByName(input.cast, said, (m) => m.name, input.fold)
  return named.length === 1 || named[0]?.name === said ? named[0] : undefined
}

/**
 * 讀分鏡（純函式；照 ElondiaRPG sceneInfo.ts 的 parseScenePlans 與 parseScenePlan，寬鬆）：
 * - 沒有 images、只有一張（有 scene）的，當成插在最後一段之後（重新分鏡時是原本那一段）。
 * - after 不是 1～段數的整數、同一段重複的、手動時不是勾的位置、沒寫出畫面（scene）的那一張略過；照 after 排好，最多 count 張（多的略過）。
 * - 人物：id（或 ref、名字）照候選名單認，不認得的、重複的、prompt 是空的略過，最多 4 人；位置是 left、center、right（認不得的是 center），
 *   兩個人站在同一邊時拉開（左、右）；MOSS 版面的 x、y 照收（夾在 0～100）。items（框）、negative 照收。
 * - 評級：認不得的當 general；超過上限夾下來並記一筆（不是成人的紀錄上限是 general）。
 * 一張都沒有時不過（no_scene）。
 */
export function checkStoryboard(raw: unknown, input: StoryboardReadInput): TaskCheck<StoryboardPlan> {
  const r = isRecord(raw) ? raw : {}
  const n = input.paragraphs.length
  const fixed = input.revise?.plan.after
  const lastAt = fixed ?? n
  const list: unknown[] = Array.isArray(r.images) ? r.images : typeof r.scene === 'string' ? [{ ...r, after: r.after ?? lastAt }] : []
  const allowed = input.segments?.kind === 'manual' ? new Set(input.segments.after) : null
  const clamps: ClampNote[] = []
  const images: StoryboardImage[] = []
  list.forEach((img, i) => {
    if (!isRecord(img)) return
    const after = fixed ?? Number(img.after)
    if (!Number.isInteger(after) || after < 1 || after > Math.max(n, fixed ?? 0) || images.some((x) => x.after === after)) return
    if (allowed && !allowed.has(after)) return
    const scene = typeof img.scene === 'string' ? img.scene.trim() : ''
    if (!scene) return
    const characters: Array<StoryboardChar & { position: string }> = []
    for (const c of Array.isArray(img.characters) ? img.characters : []) {
      if (characters.length >= SCENE_CHARS_MAX || !isRecord(c)) continue
      const ref = typeof c.id === 'string' ? c.id : c.ref
      const who = castMember(input, ref)
      if (!who || characters.some((x) => x.ref === who.ref) || typeof c.prompt !== 'string' || !c.prompt.trim()) continue
      const x = spanOf(c.x), y = spanOf(c.y)
      characters.push({ ref: who.ref, position: positionWord(c.position), prompt: c.prompt.trim(), ...(x && y ? { x, y } : {}) })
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
    const items: StoryboardItem[] = (Array.isArray(img.items) ? img.items : []).flatMap((it): StoryboardItem[] => {
      if (!isRecord(it) || typeof it.caption !== 'string' || !it.caption.trim()) return []
      const x = spanOf(it.x), y = spanOf(it.y)
      if (!x || !y) return []
      const text = typeof it.text === 'string' && it.text.trim() ? it.text.trim() : ''
      return [{ label: it.label === 'text' && text ? 'text' : 'object', caption: it.caption.trim(), x, y, ...(it.label === 'text' && text ? { text } : {}) }]
    })
    const negative = typeof img.negative === 'string' ? img.negative.trim() : Array.isArray(img.negative) ? img.negative.filter((x) => typeof x === 'string').join(', ') : ''
    images.push({ after, rating, scene, characters, ...(items.length ? { items } : {}), ...(negative ? { negative } : {}) })
  })
  if (!images.length) return { ok: false, errors: [STORYBOARD_AI_ERRORS.no_scene] }
  return { ok: true, value: { images: images.sort((a, b) => a.after - b.after).slice(0, Math.max(1, input.count)) }, clamps }
}

/**
 * 讀分鏡的整段回覆：文字先照 extractStoryboardJson 取出 JSON（物件直接讀），再照 checkStoryboard 讀。
 * 被截斷而留下幾張時照樣過，記一筆「分鏡的回覆被截斷了，只畫寫完的那幾張。」。
 */
export function readStoryboard(raw: unknown, input: StoryboardReadInput): TaskCheck<StoryboardPlan> {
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

/** 一張分鏡的 JSON（重新分鏡時給 AI 看原本的；照 ElondiaRPG 的 planJson）。 */
export function planJson(plan: StoryboardImage): string {
  return JSON.stringify({
    rating: plan.rating, scene: plan.scene,
    characters: plan.characters.map((c) => ({ id: c.ref, position: c.position ?? 'center', ...(c.x && c.y ? { x: c.x, y: c.y } : {}), prompt: c.prompt })),
    ...(plan.items?.length ? { items: plan.items } : {}), ...(plan.negative ? { negative: plan.negative } : {}),
  })
}

/** 分鏡請求的 <task>：這次要做什麼與交的格式（照 ElondiaRPG scenePrompt 的 head）。 */
function storyboardHead(input: StoryboardInput): string {
  const layout = input.writing?.output === 'layout'
  const char = layout
    ? '{"id": "登場的人的 id", "position": "left | center | right", "x": [左, 右], "y": [上, 下], "prompt": "這個人"}'
    : '{"id": "登場的人的 id", "position": "left | center | right", "prompt": "這個人"}'
  const extra = layout ? ', "items": [{"label": "object", "caption": "她的右手……", "x": [左, 右], "y": [上, 下]}], "negative": "這張圖專屬的負面標籤"' : ''
  const one = `{"rating": "general | suggestive | explicit", "scene": "整體畫面", "characters": [${char}]${extra}}`
  if (input.revise) {
    return [
      '玩家要改一張已經畫好的插圖：照 <input> 的「原本的分鏡」改寫，交給 AI 重新生圖。',
      '只改玩家要求的部分，以及跟著要改的地方（例如換了動作，位置、互動與鏡頭也要對得上）；其他（人物外貌、場景、光線）照原本的寫，寫法也照原本的。玩家的要求和紀錄衝突時以玩家的為準。',
      `只輸出一個 JSON 物件：${one}`,
    ].join('\n')
  }
  const seg = input.segments ?? { kind: 'auto' as const }
  const lines: string[] = ['<input> 的紀錄正文已經分段、標上編號；依正文設計插在段落之間的插圖。']
  if (seg.kind === 'manual') {
    const notes = Object.entries(seg.notes).map(([a, t]) => [Number(a), t.trim()] as const).filter(([a, t]) => t && seg.after.includes(a)).sort((x, y) => x[0] - y[0])
    lines.push(`玩家指定了 ${seg.after.length} 個位置：${seg.after.map((a) => `第 ${a} 段之後`).join('、')}。每個位置畫一張，after 照寫那個段落的編號；每張畫「上一張之後到這一段為止」的內容裡最有代表性的瞬間。`
      + (seg.kept.length ? `${seg.kept.map((a) => `第 ${a} 段之後`).join('、')}已經有插圖（不用畫），也算「上一張」：不要再畫那些插圖之前的內容。` : '')
      + (seg.since ? `第 ${seg.since} 段起是這次續寫的段落：只畫續寫的內容，不要畫第 ${seg.since} 段之前的內容。` : ''))
    if (notes.length) lines.push(`玩家在這些位置補充了想畫的方向，照著畫（和正文衝突時以玩家的為準）：\n${notes.map(([a, t]) => `- 第 ${a} 段之後：${t}`).join('\n')}`)
  } else if (input.count <= 1) lines.push('挑出最能代表這段經過的一刻，畫一張，插在那一刻所在的段落之後（after 是那個段落的編號）。')
  else lines.push(`挑出 1～${input.count} 個畫面差別最大的時刻（例如進場、衝突的高潮、收尾），每個時刻一張，依時間順序，插在那一刻所在的段落之後（after 是那個段落的編號）。不要兩張畫同一件事；正文短、場面單純時少畫幾張。`)
  lines.push(`只輸出一個 JSON 物件：{"images": [{"after": 3, ${one.slice(1)}, ...]}`, 'after 只寫段落編號的阿拉伯數字（例如 3），不要加引號或任何字。')
  return lines.join('\n')
}

/** 分鏡請求的 <rules>：隨服務、評級上限、鏡頭而變的幾條（照 ElondiaRPG 的第 5、6、8 條；第一人稱是我們的）。 */
function storyboardRules(input: StoryboardInput): string {
  return [
    input.multi ? '' : '5. 這個生圖服務不能分開描述每個人：scene 也要簡短交代每個人在哪裡、在做什麼（例如 on the left, on the right）。',
    input.adult
      ? `6. rating：一般場景 general；有性暗示、裸露 suggestive；性行為 explicit。成人場景照實畫，不要迴避。${input.revise ? '' : '每一張分開標。'}`
      : '6. 不要裸露、性暗示的內容；rating 一律 general。',
    input.pov === 'first' ? '第一人稱鏡頭：鏡頭是主角的視線，主角不入鏡（characters 不放主角）。' : '',
    `8. 每一張圖都照下面的順序設計：先依這一刻決定整張圖的鏡頭（距離、角度）與每個人的位置、朝向；再排每個人最自然的姿勢與彼此的互動（互動要簡單合理，一處接觸只做一件事，不要為了讓某件裝備、飾品或義體入鏡而安排多餘的動作）；最後才依鏡頭篩選每個人的外貌素材。沒有 Composition 時，鏡頭由你依這一刻決定。\n${CAMERA_FIRST_RULES}`,
  ].filter(Boolean).join('\n')
}

/** 分鏡請求的 <writing>：scene 與每個人的 prompt 照這個服務的寫法寫（照 ElondiaRPG）。 */
function storyboardWriting(w: ImageWriting | null | undefined): string {
  if (w?.output === 'layout' && w.builtin) return `scene 是整張圖的描述（caption），每個人的 prompt 寫這個人的外貌、服裝、表情與姿勢，都照下面的寫法；每個人另外寫 x、y（這個人佔畫面的範圍），臉、手、道具與重要的場景元素寫在 items，這張圖專屬的負面標籤寫在 negative：\n${MOSS_WRITING_RULES}\n${MOSS_LAYOUT_RULES}`
  if (w) return `scene 與每個人的 prompt 都照這份指示的寫法寫（只套用寫法，輸出仍然是 <task> 的 JSON）：\n${w.instructions.trim()}`
  return 'scene 與每個人的 prompt 都用英文自然語言描述。'
}

/** 分鏡請求的 <input>：紀錄的地點、時間、經過、做法、成人場景、分段的正文、可以登場的人、重新分鏡的原本的分鏡與玩家的一句。 */
function storyboardUser(input: StoryboardInput): string {
  return [
    `地點：${input.place}`,
    input.time ? `時間：${input.time}` : '',
    input.summary ? `經過：${input.summary}` : '',
    input.intent ? `玩家描述的做法：${input.intent}` : '',
    input.adult ? '這段是成人場景：照正文畫。' : '',
    `\n紀錄正文（已分段）：\n${numberedParagraphs(input.paragraphs)}`,
    input.revise?.moment ? `\n這張插圖畫的是這一段：\n${input.revise.moment.slice(0, 800)}` : '',
    '\n可以登場的人：',
    ...input.cast.map((c) => `- id: ${c.ref}｜${c.name ?? ''}｜${c.role === 'player' ? '主角' : '其他人'}｜${c.line}`),
    ...(input.revise ? [`\n原本的分鏡：\n${planJson(input.revise.plan)}`, `\n玩家想改的地方：${input.revise.note.trim().slice(0, 200)}`] : []),
  ].filter(Boolean).join('\n')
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
            characters: { type: 'array', items: objectSchema({ id: { type: 'string' }, position: { type: 'string' }, prompt: { type: 'string' } }, ['id', 'prompt']) },
          }),
        },
      }),
    },
    // 沒有規則組：試到最後都沒過就停下（GameImages 寫原因、可以重試；0ek-1）
    onExhausted: 'wait',
    prompt: imagePromptSpec(STORYBOARD_TASK),
    build(input) {
      return {
        ...rulesOf(input.prompts, STORYBOARD_TASK),
        sections: [['task', storyboardHead(input)], ['rules', storyboardRules(input)], ['writing', storyboardWriting(input.writing)], ['input', storyboardUser(input)]],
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
