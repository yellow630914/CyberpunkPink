// L7 外殼：一份 AI 請求的組裝（PROMPTS 3.1 節的順序、13.4 節；dev/adr/0024 D4；dev/work/M7-core-prompts.md）。
//
// 任務宣告規則的段落（TaskDef.prompt：段落 id 與程式裡的退路文字、硬規則與文風的槽位、適用的硬規則、輸出格式），
// build 給這一次的變動後段（TaskPrompt.sections）與這一次的條件（on）、變數（vars）。組裝照這個順序：
//
//   system
//     1. 任務規則：每一段照「提示詞組的差異 → 這一次的覆寫（生圖的 rules）→ 預設資料 → 程式」取第一個有的；
//        $hard 槽位展開成開著、適用的硬規則（每條一行「H16 …」；文字照「預設資料的這個任務 → 任務自己的退路 → 預設資料的共用 → 程式」）；
//        $style 槽位接開著、套用到這個任務的文風（<style>；照一般路由選，成人路由多的放第 6 項）
//     2. <content_limits>：開著的硬規則摘要（H5 固定）＋被內容篩選關掉的題材，每項一句（句子在預設資料的 limits；沒有句子的不列）
//     3. <city>：城市常駐條目（預設資料 shared.city，提示詞組可以蓋）
//     4. <lore>：常駐的世界書（掛點 ai.lore 回 constant 的）
//     5. <instructions>：前段自訂（這個任務的 pre ＋ 目標是它、位置是 system 的自訂條目）      → 快取斷點①
//     6. （只在成人路由）<adult_style>（套用到成人、規則裡沒有的文風）、共用的成人區塊、成人的常駐世界書、成人的前段自訂 → 快取斷點②
//     7. 引擎接的尾巴：輸出格式那一句、H5 那一句（**一定在 system 的最後**；提示詞組、預設資料、匯入都蓋不掉）
//   messages（一則 user）
//     <worldbook>（觸發的世界書）、任務開頭的 <protagonist>／<actor>／<cast>、<data>（注入配方；recipe.ts）、任務其餘的各段、<notes>（後段自訂）、
//     <previous_error>（自動重試時；**一定在最後**）
//   注入配方（PROMPTS 3.2 節；dev/adr/0027 第六節）：預設資料或任務宣告了 recipe 才有 <data>；沒有配方、資料都是空的時請求和以前逐位元組相同。
//
// 寫正文（prose）而且提示詞組的匯入開著（stchat.ts 的 stActive）時，照酒館的排法轉接（M7-st-chat；PROMPTS 2.6）：
//   system 的最前面多開頭那一段 system 條目與橋接句；messages 變成多則（前段其餘 → 對話紀錄與深度注入 → late → 本次要求 → 預填）。
//   本次要求就是上面那一則 user；預填預設改成它最後一段指示（<previous_error> 之前），服務商收預填（supports.prefill）時改成最後一則 assistant。
//   請求的 messages 用 requestMessages 組（runTask 與預覽共用）。沒有匯入、匯入關著、不是寫正文時請求和以前逐位元組相同。
//
// 沒有宣告 prompt 的任務（只有測試與暫時的任務）照舊用 build 的 system，後面接 H5 那一句。
// 不做內容審查、不做詞表檢查：玩家的文字照原樣接（變數照換）。

import type { GameState } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import type { LoreHit, LoreQuery } from '../../core/state/hooks'
import { LORE_STATUSES } from '../../core/state/hooks'
import { readGuard } from '../../core/util/clone'
import { isRecord } from '../../core/util/sanitize'
import type { AiMessage, SystemPart } from './provider'
import { joinSystem } from './provider'
import type { HardId, PromptDefaults, PromptStyle, Promptset } from './promptset'
import { EMPTY_PROMPT_DEFAULTS, HARD_CODE_TEXT, HARD_H5_TEXT, HARD_NAMES, LIMIT_HARD, hardOn } from './promptset'
import type { TaskPrompt } from './tasks'
import { DEFAULT_LANGUAGE, fillVars } from './vars'
import type { StComposed } from './stchat'
import { ST_PREFILL_LEAD, composeSt, stActive } from './stchat'
import { IMAGE_H5_RULE } from '../image/prompts'
import type { RecipeItem } from './recipe'
import { dataBody, recipeData, sanitizeRecipeTune } from './recipe'

/** 規則裡硬規則的槽位。 */
export const HARD_SLOT = '$hard'
/** 規則裡文風的槽位（PROMPTS 6.6 節「放在硬規則的最後一條」、13.4 節「文風的槽位」）。 */
export const STYLE_SLOT = '$style'
/** 每個任務都有的四個段落 id（PROMPTS 13.4 節；照 ElondiaRPG 的分法）。任務可以有自己的段落（narrate 的 direction 這種）。 */
export const STANDARD_SECTION_IDS = ['role', 'framework', 'execution', 'negative'] as const
/** 世界書的字數預算（PROMPTS 9.6 節）。 */
export const LORE_BUDGET = 12_000
/** 文風的分類 media 對到的文字槽（PROMPTS 6.6 節「彈幕與標題（媒體的三個任務）」）。 */
export const MEDIA_TARGETS: readonly string[] = ['text:stream_goal', 'text:stream_chat', 'text:footage_caption']

/** 規則的一段：id、程式裡的退路文字（可以是幾行）、條件。 */
export interface PromptSectionSpec {
  id: string
  /** 程式裡的退路文字（沒有預設資料時送這個）；空字串就是程式沒有這一段 */
  text: string | readonly string[]
  /** 只在 build 的 on 有這個鍵時才送 */
  when?: string
  /** build 的 on 有這個鍵時不送 */
  unless?: string
}

export type PromptSlot = PromptSectionSpec | typeof HARD_SLOT | typeof STYLE_SLOT

/** 一個任務的提示詞宣告（TaskDef.prompt）。 */
export interface TaskPromptSpec {
  /** 規則的段落，照順序；$hard、$style 是槽位 */
  sections: readonly PromptSlot[]
  /** 適用的硬規則（不含 H5；hardList 拼） */
  hard: readonly HardId[]
  /** 輸出格式那一句（引擎接在 system 的最後、H5 之前；提示詞組改不到）。build 可以用 TaskPrompt.output 換一句 */
  output: string
  /** H5 那一句用哪一種：文字的任務（預設）或生圖（IMAGE_H5_RULE） */
  h5?: 'text' | 'image'
  /** 這個任務自己的硬規則退路文字（例：生圖的 H16）；排在預設資料的共用文字之前 */
  hardText?: Partial<Record<HardId, string>>
  /** 文風的分類：narrate（成人路由另外帶套用到 adult 的，放第 6 項）、judge、media（只對 MEDIA_TARGETS） */
  styles?: readonly string[]
  /** 這個任務自己給的變數（TaskPrompt.vars 的名字 → 說明；列進變數字典，AI 工坊的檢查認得） */
  vars?: Readonly<Record<string, string>>
  /** 帶不帶城市常駐條目（預設帶） */
  city?: boolean
  /** 問不問世界書（預設問） */
  lore?: boolean
  /** 帶不帶 <content_limits>（預設帶） */
  limits?: boolean
  /** 成人路由時帶的共用區塊（預設資料 shared 的鍵：adult_scene……） */
  adult?: readonly string[]
  /** 寫正文：輸出在驗證前經過正文正則與輸出清理（regex.ts 的 processProse） */
  prose?: boolean
  /** 注入配方的程式退路（預設資料 tasks/<鍵>.json 的 recipe 優先；dev/adr/0027 第六節）。沒寫就是不附資料 */
  recipe?: readonly RecipeItem[]
}

/** <data> 排在這幾個任務開頭的段落之後（PROMPTS 3.1 節第 9、10 項在第 11 項之前）。 */
export const DATA_AFTER_TAGS: readonly string[] = ['protagonist', 'actor', 'cast']

type SectionText = PromptSectionSpec['text'] | Omit<PromptSectionSpec, 'id'>

/**
 * 照標準的順序排規則的段落：role、framework、任務自己的段落、硬規則的槽位、（寫文字的任務）文風的槽位、execution、negative。
 * 程式裡沒有文字的段落寫空的（預設資料寫了就送）。
 */
export function ruleSections(o: { role?: SectionText; framework?: SectionText; extra?: readonly PromptSectionSpec[]; style?: boolean; execution?: SectionText; negative?: SectionText }): PromptSlot[] {
  const sec = (id: string, t: SectionText | undefined): PromptSectionSpec => (t === undefined ? { id, text: '' } : typeof t === 'string' || Array.isArray(t) ? { id, text: t as PromptSectionSpec['text'] } : { id, ...(t as Omit<PromptSectionSpec, 'id'>) })
  const out: PromptSlot[] = [sec('role', o.role), sec('framework', o.framework), ...(o.extra ?? []), HARD_SLOT as PromptSlot]
  if (o.style) out.push(STYLE_SLOT as PromptSlot)
  out.push(sec('execution', o.execution), sec('negative', o.negative))
  return out
}

/** 組裝要的環境：kernel 與狀態（變數、世界書、內容界線）、預設、提示詞組。都可以沒有（測試直接 runTask 時）。 */
export interface ComposeEnv {
  readonly k?: Kernel
  readonly state?: GameState
  readonly defaults?: PromptDefaults
  readonly promptset?: Promptset | null
}

/** imported 是匯入的酒館預設的條目與預填，history 是對話紀錄（報告的原話與正文；M7-st-chat）。 */
export type BlockSource = 'code' | 'defaults' | 'promptset' | 'request' | 'engine' | 'filter' | 'lore' | 'task' | 'imported' | 'history'

/** 預覽的一塊（AI 工坊逐塊顯示來源、字數、快取斷點）。 */
export interface PromptBlock {
  /**
   * rules.<段落>、hard.H16、style、content_limits、city、lore.constant、instructions、style.adult、adult.<區塊>、lore.adult、instructions.adult、output、h5；messages 的 worldbook、section.<標籤>、notes。
   * 匯入的酒館預設（M7-st-chat）：system 的 st.entry:<id>、st.bridge；messages 的 st.start、st.entry:<id>、st.history:<報告>:user|assistant、st.turn、st.prefill
   */
  id: string
  where: 'system' | 'messages'
  source: BlockSource
  text: string
  /** 這一塊之後是快取斷點 */
  cache?: boolean
  /** messages 的塊所在那一則的角色；沒寫是 user（M7-st-chat 才有 assistant） */
  role?: 'user' | 'assistant'
}

export interface ComposedPrompt {
  /** 提示詞組裡的鍵（任務的 id，或 text:<槽>、intent:<id>） */
  target: string
  system: string
  /** 有宣告 prompt 的任務才有（PROMPTS 3.1 節的快取斷點①②） */
  systemParts?: SystemPart[]
  /** user 那一則的各段（不含 <previous_error>） */
  sections: Array<[string, string]>
  blocks: PromptBlock[]
  /** 世界書的回答（成人的條目在一般路由改成 adult 的狀態） */
  lore: LoreHit[]
  /** 這一份用的變數與值 */
  vars: Record<string, string>
  /** 這一份送了的硬規則（照編號，H5 在最後） */
  hard: HardId[]
  /** 輸出要經過正文正則與輸出清理 */
  prose: boolean
  /** 匯入的酒館預設生效時的轉接（M7-st-chat）：本次要求之前的訊息、預填、取樣 */
  st?: StComposed
}

/** H5 那一句（引擎常數）。 */
export const h5Line = (kind: 'text' | 'image' = 'text'): string => `H5 ${kind === 'image' ? IMAGE_H5_RULE : HARD_H5_TEXT}`

/** user 那一則：每一段 <標籤>…</標籤>，接 tail（預填改成的指示），最後是 <previous_error>（只帶錯誤）。 */
export function renderSections(sections: ReadonlyArray<readonly [string, string]>, previousError: readonly string[] = [], tail: readonly string[] = []): string {
  const parts = sections.map(([tag, body]) => `<${tag}>\n${body}\n</${tag}>`)
  parts.push(...tail)
  if (previousError.length) parts.push(`<previous_error>\n${previousError.join('\n')}\n</previous_error>`)
  return parts.join('\n\n')
}

/** 送出時的選項：prefill 是這一次的服務商收預填（Provider.supports.prefill）。 */
export interface RequestOpts {
  prefill?: boolean
}

/** 預填改成指示時那一段（本次要求的最後、<previous_error> 之前）。 */
export const stPrefillLine = (text: string): string => `${ST_PREFILL_LEAD}\n${text}`

/**
 * 本次要求（組好的請求加上這一次的 <previous_error> 的 user 那一則）。匯入有預填而服務商不收預填時，最後多一段預填改成的指示。
 * AttemptLog.prompt 存這一段（不含對話紀錄與條目）。
 */
export const userText = (c: ComposedPrompt, previousError: readonly string[] = [], o: RequestOpts = {}): string =>
  renderSections(c.sections, previousError, c.st?.prefill !== undefined && !o.prefill ? [stPrefillLine(c.st.prefill)] : [])

/**
 * 這一次請求的 messages（runTask 與預覽共用）。沒有轉接時只有本次要求一則 user；有轉接時照順序接 c.st.before、本次要求、
 * （服務商收預填時）最後一則 assistant 的預填，相鄰同角色合成一則（中間空一行）。
 */
export function requestMessages(c: ComposedPrompt, previousError: readonly string[] = [], o: RequestOpts = {}): AiMessage[] {
  const user = userText(c, previousError, o)
  if (!c.st) return [{ role: 'user', content: user }]
  const list: AiMessage[] = [
    ...c.st.before.map((b): AiMessage => ({ role: b.role ?? 'user', content: b.text })),
    { role: 'user', content: user },
    ...(c.st.prefill !== undefined && o.prefill ? [{ role: 'assistant' as const, content: c.st.prefill }] : []),
  ]
  const out: AiMessage[] = []
  for (const m of list) {
    const last = out[out.length - 1]
    if (last && last.role === m.role) last.content = `${last.content}\n\n${m.content}`
    else out.push({ ...m })
  }
  return out
}

const lines = (t: string | readonly string[]): string => (typeof t === 'string' ? t : t.join('\n'))
const wrap = (tag: string, body: string): string => `<${tag}>\n${body}\n</${tag}>`

/** 被內容篩選關掉的標籤（狀態不完整時是空的）。 */
function contentOff(state: GameState | undefined): string[] {
  const off = isRecord(state?.rules) ? (state!.rules as { contentOff?: unknown }).contentOff : undefined
  return Array.isArray(off) ? off.filter((t): t is string => typeof t === 'string') : []
}

function validHit(h: unknown): h is LoreHit {
  return isRecord(h) && typeof h.id === 'string' && typeof h.name === 'string' && typeof h.text === 'string' && (LORE_STATUSES as readonly unknown[]).includes(h.status)
}

/** 實際生效的文風：提示詞組寫的照它的順序（對到預設的蓋過寫了的欄位），沒寫到的預設接在後面。builtin 標出是不是預設的。 */
export function effectiveStyles(defaults: PromptDefaults, set: Promptset | null | undefined): Array<PromptStyle & { builtin: boolean }> {
  const byId = new Map(defaults.styles.map((s) => [s.id, { ...s, builtin: true }]))
  const out: Array<PromptStyle & { builtin: boolean }> = []
  for (const s of set?.styles ?? []) {
    const base = byId.get(s.id)
    if (base) {
      out.push({ ...base, ...s, builtin: true } as PromptStyle & { builtin: boolean })
      byId.delete(s.id)
    } else if (typeof s.text === 'string' && s.text !== '') {
      out.push({ id: s.id, name: s.name ?? s.id, text: s.text, on: s.on !== false, applies: s.applies ?? [], ...(s.adult ? { adult: true } : {}), builtin: false })
    }
  }
  return [...out, ...byId.values()]
}

/**
 * 組一份請求（見檔頭）。env 沒給就是沒有預設資料、沒有提示詞組、沒有狀態：任務照程式裡的退路文字送，沒有世界書與篩選的句子。
 * explain 是 AI 工坊的預覽：世界書也問沒送出去的條目。
 */
export function composePrompt(
  env: ComposeEnv | undefined,
  def: { id: string; prompt?: TaskPromptSpec },
  prompt: TaskPrompt,
  o: { adult: boolean; explain?: boolean },
): ComposedPrompt {
  const spec = def.prompt
  const target = prompt.target ?? def.id
  if (!spec) {
    // 沒有宣告的任務：照舊用 build 的 system，接上 H5 那一句
    const h5 = h5Line('text')
    const { system } = joinSystem([{ text: prompt.system ?? '' }, { text: h5 }])
    const blocks: PromptBlock[] = [
      ...(prompt.system ? [{ id: 'rules', where: 'system' as const, source: 'task' as const, text: prompt.system }] : []),
      { id: 'h5', where: 'system', source: 'engine', text: h5 },
      ...prompt.sections.map(([tag, body]) => ({ id: `section.${tag}`, where: 'messages' as const, source: 'task' as const, text: body })),
    ]
    return { target, system, sections: [...prompt.sections], blocks, lore: [], vars: { ...(prompt.vars ?? {}) }, hard: ['H5'], prose: false }
  }

  const defaults = env?.defaults ?? EMPTY_PROMPT_DEFAULTS
  const set = env?.promptset ?? null
  const state = env?.state
  const keys = target === def.id ? [def.id] : [target, def.id]
  const on = new Set(prompt.on ?? [])

  // ---- 變數：登錄表 → 組裝給的 → 任務這一次的；hard_rules、limits、style 組完再補
  const base: Record<string, string> = {}
  if (env?.k && state) Object.assign(base, env.k.prompts.vars.values(state))
  base.city = set?.vars.city ?? defaults.vars.city ?? ''
  base.currency = set?.vars.currency ?? defaults.vars.currency ?? ''
  base.language = set?.vars.language ?? defaults.vars.language ?? DEFAULT_LANGUAGE
  Object.assign(base, prompt.vars ?? {})
  const fill = (t: string): string => fillVars(t, base)

  // ---- 硬規則
  const hard = spec.hard.filter((h) => h !== 'H5' && hardOn(set, h))
  const hardBlocks: PromptBlock[] = []
  for (const h of hard) {
    let text: string | undefined, source: BlockSource = 'defaults'
    for (const key of keys) if (text === undefined) text = defaults.tasks[key]?.hard[h]
    if (text === undefined && spec.hardText?.[h] !== undefined) { text = spec.hardText[h]; source = 'code' }
    if (text === undefined) text = defaults.hard[h]
    if (text === undefined) { text = HARD_CODE_TEXT[h]; source = 'code' }
    const body = text === undefined ? '' : fill(text).trim()
    if (body) hardBlocks.push({ id: `hard.${h}`, where: 'system', source, text: `${h} ${body}` })
  }
  const h5 = h5Line(spec.h5)
  const sentHard: HardId[] = [...hardBlocks.map((b) => b.id.slice(5) as HardId), 'H5']

  // ---- 文風
  // 規則裡的 <style> 一律照一般路由選（一般與成人路由的 1～5 一字不差，PROMPTS 3.1 節）；
  // 成人路由另外把「套用到成人」而規則裡還沒有的（含成人向的）合成 <adult_style>，放在成人區塊的最前面（第 6 項）。
  const cats = (spec.styles ?? []).filter((c) => c !== 'media' || MEDIA_TARGETS.includes(target))
  const imported = isRecord(set?.imported) && (set!.imported as { on?: unknown }).on === true
  const all = cats.length === 0 ? [] : effectiveStyles(defaults, set).filter((s) => s.on && s.text.trim() !== '' && !(imported && s.builtin && spec.prose))
  const applies = (s: PromptStyle, list: readonly string[]): boolean => s.applies.some((a) => list.includes(a) || a === target || a === def.id)
  const styles = all.filter((s) => !s.adult && applies(s, cats))
  const adultCats = cats.includes('narrate') ? ['adult'] : []
  const adultStyles = !o.adult || adultCats.length === 0 ? [] : all.filter((s) => !styles.includes(s) && s.applies.includes('adult'))
  const styleBody = styles.map((s) => fill(s.text).trim()).filter((t) => t !== '').join('\n')
  const styleText = styleBody ? wrap('style', styleBody) : ''
  const adultStyleBody = adultStyles.map((s) => fill(s.text).trim()).filter((t) => t !== '').join('\n')

  // ---- 內容界線
  const limitNames = ['H5' as HardId, ...LIMIT_HARD.filter((h) => hardOn(set, h))].map((h) => (h === 'H5' ? `H5 ${HARD_NAMES.H5}（固定）` : `${h} ${HARD_NAMES[h]}`))
  const limitLines = [`開著的硬規則：${limitNames.join('、')}。`]
  for (const tag of contentOff(state)) {
    const s = defaults.limits[tag]
    if (typeof s === 'string' && s.trim() !== '') limitLines.push(fill(s).trim())
  }
  const limitsBody = limitLines.join('\n')
  const vars: Record<string, string> = { ...base, hard_rules: [...hardBlocks.map((b) => b.text), h5].join('\n'), limits: limitsBody, style: styleText }
  const fillAll = (t: string): string => fillVars(t, vars)

  // ---- 1. 任務規則
  const ruleBlocks: PromptBlock[] = []
  for (const slot of spec.sections) {
    if (slot === HARD_SLOT) { ruleBlocks.push(...hardBlocks); continue }
    if (slot === STYLE_SLOT) { if (styleText) ruleBlocks.push({ id: 'style', where: 'system', source: 'promptset', text: styleText }); continue }
    if (slot.when && !on.has(slot.when)) continue
    if (slot.unless && on.has(slot.unless)) continue
    let text: string | undefined, source: BlockSource = 'promptset'
    for (const key of keys) {
      if (text !== undefined) break
      const diff = set?.tasks[key]?.rules.diff ?? []
      for (let i = diff.length - 1; i >= 0; i--) if (diff[i]!.at === slot.id) { text = diff[i]!.replace; break }
    }
    if (text === undefined && prompt.rules?.[slot.id] !== undefined) { text = prompt.rules[slot.id]; source = 'request' }
    for (const key of keys) if (text === undefined && defaults.tasks[key]?.sections[slot.id] !== undefined) { text = defaults.tasks[key]!.sections[slot.id]; source = 'defaults' }
    if (text === undefined) { text = lines(slot.text); source = 'code' }
    const body = fillAll(text).trim()
    if (body) ruleBlocks.push({ id: `rules.${slot.id}`, where: 'system', source, text: body })
  }

  // ---- 世界書
  const scan = prompt.scan ?? prompt.sections.map(([, b]) => b).join('\n')
  let lore: LoreHit[] = []
  if (spec.lore !== false && env?.k && state) {
    const q: LoreQuery = {
      state, task: def.id, target, adult: o.adult, scan, budget: LORE_BUDGET,
      ...(set?.lore !== undefined ? { overrides: set.lore } : {}),
      ...(keys.map((k) => set?.tasks[k]?.lore).find((x) => x !== undefined) !== undefined ? { taskLore: keys.map((k) => set?.tasks[k]?.lore).find((x) => x !== undefined) } : {}),
      explain: o.explain === true,
    }
    const changed = env.k.strict ? readGuard(state) : null
    const answers = env.k.hooks.run('ai.lore', q)
    const paths = changed?.() ?? []
    if (paths.length) throw new Error(`ai.lore 的掛鉤直接改了狀態：${paths.join('、')}`)
    lore = answers.flatMap(({ result }) => (Array.isArray(result) ? result.filter(validHit) : []))
      .map((h) => (h.adult && !o.adult && (h.status === 'constant' || h.status === 'triggered') ? { ...h, status: 'adult' as const } : h))
  }
  const loreText = (list: LoreHit[]): string => list.map((h) => h.text.trim()).filter((t) => t !== '').join('\n\n')
  const loreConst = loreText(lore.filter((h) => h.status === 'constant' && !h.adult))
  const loreAdult = o.adult ? loreText(lore.filter((h) => h.status === 'constant' && h.adult)) : ''
  const loreTrig = loreText(lore.filter((h) => h.status === 'triggered' && (!h.adult || o.adult)))

  // ---- 自訂
  const pick = <T>(f: (key: string) => T | undefined): T | undefined => {
    for (const key of keys) { const v = f(key); if (v !== undefined) return v }
    return undefined
  }
  // ---- 注入配方（預設資料的 recipe → 任務宣告的；玩家在提示詞組調筆數、關掉選用的類別）
  let dataText = ''
  const recipe = pick((k) => defaults.tasks[k]?.recipe) ?? spec.recipe
  if (recipe?.length && env?.k && state) {
    const tune = sanitizeRecipeTune(pick((k) => set?.tasks[k]?.recipe))
    dataText = dataBody(recipeData(env.k, state, recipe, tune, { task: def.id, target, who: prompt.who ?? [], adult: o.adult, scan }))
  }

  const pre = pick((k) => set?.tasks[k]?.pre) ?? pick((k) => defaults.tasks[k]?.pre) ?? ''
  const post = pick((k) => set?.tasks[k]?.post) ?? pick((k) => defaults.tasks[k]?.post) ?? ''
  const customs = (position: 'system' | 'end', adultOnly: boolean): string[] => (set?.custom ?? [])
    .filter((c) => c.on && c.position === position && (c.adult === true) === adultOnly && (c.tasks.length === 0 || c.tasks.includes(target) || c.tasks.includes(def.id)))
    .map((c) => fillAll(c.text).trim()).filter((t) => t !== '')
  const instr = [fillAll(pre).trim(), ...customs('system', false)].filter((t) => t !== '').join('\n')
  const instrAdult = o.adult ? customs('system', true).join('\n') : ''
  const notes = [fillAll(post).trim(), ...customs('end', false), ...(o.adult ? customs('end', true) : [])].filter((t) => t !== '').join('\n')

  // ---- system 的各部分（每一部分是 systemParts 的一段）
  const city = spec.city === false ? '' : fillAll(set?.shared.city ?? defaults.shared.city ?? '').trim()
  const general: PromptBlock[][] = [
    ruleBlocks,
    spec.limits === false ? [] : [{ id: 'content_limits', where: 'system', source: 'filter', text: wrap('content_limits', limitsBody) }],
    city ? [{ id: 'city', where: 'system', source: set?.shared.city !== undefined ? 'promptset' : 'defaults', text: wrap('city', city) }] : [],
    loreConst ? [{ id: 'lore.constant', where: 'system', source: 'lore', text: wrap('lore', loreConst) }] : [],
    instr ? [{ id: 'instructions', where: 'system', source: 'promptset', text: wrap('instructions', instr) }] : [],
  ]
  const adultParts: PromptBlock[][] = !o.adult ? [] : [
    adultStyleBody ? [{ id: 'style.adult', where: 'system', source: 'promptset', text: wrap('adult_style', adultStyleBody) }] : [],
    ...(spec.adult ?? []).map((id): PromptBlock[] => {
      const t = fillAll(set?.shared[id] ?? defaults.shared[id] ?? '').trim()
      return t ? [{ id: `adult.${id}`, where: 'system', source: set?.shared[id] !== undefined ? 'promptset' : 'defaults', text: wrap(id, t) }] : []
    }),
    loreAdult ? [{ id: 'lore.adult', where: 'system', source: 'lore', text: wrap('lore', loreAdult) }] : [],
    instrAdult ? [{ id: 'instructions.adult', where: 'system', source: 'promptset', text: wrap('instructions', instrAdult) }] : [],
  ]
  const output = fillAll(prompt.output ?? spec.output).trim()
  const tail: PromptBlock[] = [...(output ? [{ id: 'output', where: 'system' as const, source: 'engine' as const, text: output }] : []), { id: 'h5', where: 'system', source: 'engine', text: h5 }]
  const markLast = (groups: PromptBlock[][]): void => {
    const last = [...groups].reverse().find((g) => g.length > 0)
    if (last) last[last.length - 1]!.cache = true
  }
  markLast(general)
  markLast(adultParts)
  const groups = [...general, ...adultParts, tail].filter((g) => g.length > 0)
  // 匯入的酒館預設（M7-st-chat）：開頭那一段 system 條目與橋接句排在最前面（不標快取斷點）；之後照舊
  const block = stActive(set, spec.prose === true)
  const st = block ? composeSt({ ...(env?.k ? { k: env.k } : {}), ...(state ? { state } : {}), block, task: def.id, target, chat: prompt.chat, vars, regex: set?.regex ?? [] }) : undefined
  const stPart = st && st.system.length > 0 ? [{ text: st.system.map((b) => b.text).join('\n\n') }] : []
  const { system, systemParts } = joinSystem([...stPart, ...groups.map((g) => ({ text: g.map((b) => b.text).join('\n'), ...(g[g.length - 1]!.cache ? { cache: true } : {}) }))])

  // ---- messages
  let lead = prompt.sections.findIndex(([tag]) => !DATA_AFTER_TAGS.includes(tag))
  if (lead < 0) lead = prompt.sections.length
  const sections: Array<[string, string]> = [
    ...(loreTrig ? [['worldbook', loreTrig] as [string, string]] : []),
    ...prompt.sections.slice(0, lead),
    ...(dataText ? [['data', dataText] as [string, string]] : []),
    ...prompt.sections.slice(lead),
    ...(notes ? [['notes', notes] as [string, string]] : []),
  ]
  const own = (tag: string): boolean => tag === 'worldbook' || tag === 'notes' || (tag === 'data' && dataText !== '')
  const blocks: PromptBlock[] = [
    ...(st?.system ?? []),
    ...groups.flat(),
    ...(st?.before ?? []),
    ...sections.map(([tag, body]): PromptBlock => ({ id: own(tag) ? tag : `section.${tag}`, where: 'messages', source: tag === 'worldbook' ? 'lore' : tag === 'notes' ? 'promptset' : own(tag) ? 'engine' : 'task', text: body })),
    ...(st?.prefill !== undefined ? [{ id: 'st.prefill', where: 'messages' as const, source: 'imported' as const, role: 'user' as const, text: stPrefillLine(st.prefill) }] : []),
  ]
  return { target, system, systemParts, sections, blocks, lore, vars, hard: sentHard, prose: spec.prose === true, ...(st ? { st } : {}) }
}
