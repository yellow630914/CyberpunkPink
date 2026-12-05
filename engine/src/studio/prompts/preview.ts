// studio/prompts：預覽（PROMPTS 2.3、3.1、3.4、9.6；dev/work/M7-core-prompts.md「第 23 張」）。
// 把 game.prompts.preview 的 composed.blocks 整理成畫面要的列（位置、來源、字數、快取斷點、成人區塊）、世界書每一條的狀態與字數、
// 各段的總字數、世界書與城市的預算（9.6）、每一塊在哪一層（system、adult、tail、scene、request）與場景層的塊是留著的還是這一次新加的、場景層有沒有重排
// （M7-context-features；PROMPTS 3.5 節）。純函式：不改狀態、不改輸入；字數一律用 JS 字串長度（和世界書回答時算預算的方式一樣）。

import type { LoreHit, LoreStatus } from '../../core'
import { isRecord } from '../../core'
import type { BlockSource, Game, PromptBlock, PromptLayerId, PromptPreview, PromptRunOpts } from '../../shell'
import { LORE_BUDGET } from '../../shell'
import type { PromptProblem } from './check'
import { taskLoreOf } from './lore'

/** 世界書與城市常駐的預算（PROMPTS 9.6；M7-context-features 降成 2,000／1,000＋3,000／6,000，暫定）。 */
export const PROMPT_BUDGETS = {
  city: 1_500,
  /** 其他常駐 */
  constant: 2_000,
  /** 依區＋依層（1,000）加關鍵字（3,000） */
  triggered: 4_000,
  /** 成人常駐，另計、不算進合計 */
  adult: 2_000,
  /** 合計；玩家可調（任務頁的 lore.maxChars 取較小的） */
  total: LORE_BUDGET,
} as const

export const SOURCE_LABEL: Record<BlockSource, string> = {
  promptset: '你的提示詞組', defaults: '預設資料', code: '程式裡的退路', request: '這一次的覆寫', engine: '引擎固定接的',
  filter: '內容篩選', lore: '世界書', task: '任務給的資料', imported: '匯入的酒館預設', history: '對話紀錄',
}

/** 這個任務的世界書關著時，整組世界書標的字。 */
export const LORE_OFF_LABEL = '這個任務的世界書關著'

export const LORE_STATUS_LABEL: Record<LoreStatus, string> = {
  constant: '常駐', triggered: '這次觸發', idle: '沒命中', off: '停用', adult: '成人條目（這條路由不送）', filtered: '題材被內容篩選關掉',
  gated: '還沒揭露', over_budget: '超出預算',
}

/** 一塊所屬的段（總字數與畫面分組用）。 */
export type PreviewGroup =
  | 'rules' | 'hard' | 'style' | 'limits' | 'city' | 'shared' | 'scene_note' | 'lore' | 'instructions' | 'adult' | 'engine' | 'scene' | 'task_sections' | 'notes'
  /** 匯入的酒館預設（st.entry:、st.bridge、st.start、st.prefill）與對話紀錄（st.history:、st.turn）；M7-st-chat */
  | 'imported' | 'history'

export const GROUP_LABEL: Record<PreviewGroup, string> = {
  rules: '任務規則', hard: '硬規則', style: '文風', limits: '內容界線', city: '城市常駐', shared: '共用區塊', scene_note: '場景層的說明', lore: '常駐世界書', instructions: '前段自訂',
  adult: '成人區塊', engine: '輸出格式與 H5（引擎接的）', scene: '場景層', task_sections: '這一次的資料', notes: '後段自訂',
  imported: '匯入的酒館預設', history: '對話紀錄',
}

/** 場景層一塊的種類（地點、勢力、人、世界書）與中文名。 */
export type SceneKindId = 'place' | 'faction' | 'person' | 'lore'
export const SCENE_BLOCK_LABEL: Record<SceneKindId, string> = { place: '地點', faction: '勢力', person: '人', lore: '世界書' }

/** 預覽的一列（一塊）。 */
export interface PreviewRow {
  /** 這一塊的 id（rules.role、hard.H16、content_limits、city……；PromptBlock.id） */
  id: string
  /** 在整份請求裡的順序（0 起；system 的塊在前、messages 的塊在後） */
  index: number
  where: 'system' | 'messages'
  source: BlockSource
  sourceLabel: string
  group: PreviewGroup
  /** 這一塊的字數（text 的長度；<city> 這種外殼也算） */
  chars: number
  /** 這一塊之後是快取斷點 */
  cache: boolean
  /** 第幾個快取斷點：system 的是 1、2（①②），場景層的斷點是 0（標「場景」）；沒有斷點是 undefined */
  cacheNo?: number
  /** 這個斷點的名字（①、②、場景）；沒有斷點是 undefined */
  cacheLabel?: string
  /** 這一塊在請求的哪一層（system 一般的 system、adult 成人的 system、tail 輸出格式與 H5、scene 場景層、request 其餘） */
  layer: PromptLayerId
  /** 場景層的塊：這一次是留著的（kept）還是新加的（new）；不是場景層沒有 */
  scene?: 'kept' | 'new'
  /** 場景層的塊是哪一種（地點、勢力、人、世界書）與中文名 */
  sceneKind?: SceneKindId
  sceneKindLabel?: string
  /** 成人區塊：只在成人路由才有（<adult_style>、成人的共用區塊、成人的常駐世界書、成人的前段自訂） */
  adult: boolean
  text: string
}

/** 世界書的一列（composed.lore 的每一條）。 */
export interface PreviewLoreRow {
  id: string
  name: string
  status: LoreStatus
  statusLabel: string
  /** 會送出去（常駐或觸發） */
  sent: boolean
  adult: boolean
  /** 字數：送出的看送出的字；沒送的看條目原文（拿不到是 null）。原文不含變體，所以只是約數 */
  chars: number | null
  /** 這個字數是不是從原文估的（沒送的條目） */
  approx: boolean
}

export interface PreviewGroupTotal {
  group: PreviewGroup
  label: string
  chars: number
  /** 這一段有幾塊 */
  blocks: number
}

/** 預算的一行（PROMPTS 9.6）。 */
export interface PreviewBudget {
  id: 'city' | 'lore_constant' | 'lore_triggered' | 'lore_adult' | 'lore_total'
  label: string
  chars: number
  budget: number
  over: boolean
}

export interface PreviewView {
  task: string
  target: string
  adult: boolean
  rows: PreviewRow[]
  /** 場景層這一次是重排的（沒有場景層是 false） */
  sceneRebuilt: boolean
  /** 這個任務的世界書關著（只有預覽看得出來；開著是 false）：整組世界書標 LORE_OFF_LABEL */
  loreOff: boolean
  /** loreOff 時整組的標示（LORE_OFF_LABEL）；沒關是 undefined */
  loreOffLabel?: string
  lore: PreviewLoreRow[]
  groups: PreviewGroupTotal[]
  budgets: PreviewBudget[]
  chars: { system: number; messages: number; total: number }
  /** 送了的硬規則（照編號，H5 在最後）與這一組關掉的 */
  hard: PromptPreview['hard']
}

const ADULT_IDS = new Set(['style.adult', 'lore.adult', 'instructions.adult'])
const isAdultBlock = (id: string): boolean => ADULT_IDS.has(id) || id.startsWith('adult.')

/** 一塊的 id 屬於哪一段。 */
export function groupOf(id: string): PreviewGroup {
  if (id.startsWith('st.history:') || id === 'st.turn') return 'history'
  if (id.startsWith('st.')) return 'imported'
  if (id === 'rules' || id.startsWith('rules.')) return 'rules'
  if (id.startsWith('hard.')) return 'hard'
  if (id === 'style') return 'style'
  if (id === 'content_limits') return 'limits'
  if (id === 'city') return 'city'
  if (id.startsWith('shared.')) return 'shared'
  if (id === 'scene_note') return 'scene_note'
  if (id === 'lore.constant') return 'lore'
  if (id === 'instructions') return 'instructions'
  if (isAdultBlock(id)) return 'adult'
  if (id === 'output' || id === 'h5') return 'engine'
  if (id.startsWith('scene.')) return 'scene'
  if (id === 'notes') return 'notes'
  return 'task_sections'
}

const unwrap = (text: string, tag: string): string => {
  const open = `<${tag}>\n`, close = `\n</${tag}>`
  return text.startsWith(open) && text.endsWith(close) ? text.slice(open.length, text.length - close.length) : text
}

const SENT: readonly LoreStatus[] = ['constant', 'triggered']

const SCENE_KINDS_OF: readonly SceneKindId[] = ['place', 'faction', 'person', 'lore']

/** 一塊在請求的哪一層（PromptLayerId）：system 的塊分一般、成人、輸出格式與 H5；messages 的塊分場景層與其餘。 */
export function layerOf(id: string, where: 'system' | 'messages'): PromptLayerId {
  if (where === 'messages') return id.startsWith('scene.') ? 'scene' : 'request'
  if (id === 'output' || id === 'h5') return 'tail'
  return isAdultBlock(id) ? 'adult' : 'system'
}

/** 場景層的塊 id（scene.<place|faction|person|lore>:<ref>）的種類；不是的是 undefined。 */
function sceneKindOf(id: string): SceneKindId | undefined {
  const m = /^scene\.([a-z]+):/.exec(id)
  return m && (SCENE_KINDS_OF as readonly string[]).includes(m[1]!) ? (m[1] as SceneKindId) : undefined
}

/**
 * 整理一份預覽（純函式）。loreChars 查沒送出去的條目的原文字數；maxChars 是這個任務在提示詞組裡的世界書合計上限（和 9.6 的 12,000 取較小的）。
 */
export function previewView(
  p: PromptPreview,
  o: { loreChars?: (id: string) => number | undefined; maxChars?: number; loreOff?: boolean } = {},
): PreviewView {
  let cacheNo = 0
  const kept = new Map((p.composed.scene?.blocks ?? []).map((b) => [`scene.${b.kind}:${b.ref}`, b.status]))
  const rows: PreviewRow[] = p.composed.blocks.map((b: PromptBlock, index): PreviewRow => {
    const layer = layerOf(b.id, b.where)
    const cache = b.cache === true && (b.where === 'system' || layer === 'scene')
    const kind = layer === 'scene' ? sceneKindOf(b.id) : undefined
    const no = cache ? (layer === 'scene' ? 0 : ++cacheNo) : undefined
    return {
      id: b.id, index, where: b.where, source: b.source, sourceLabel: SOURCE_LABEL[b.source], group: groupOf(b.id), chars: b.text.length,
      cache, ...(no !== undefined ? { cacheNo: no, cacheLabel: no === 0 ? '場景' : no === 1 ? '①' : '②' } : {}), layer,
      ...(layer === 'scene' && kept.has(b.id) ? { scene: kept.get(b.id)! } : {}),
      ...(kind ? { sceneKind: kind, sceneKindLabel: SCENE_BLOCK_LABEL[kind] } : {}),
      adult: isAdultBlock(b.id), text: b.text,
    }
  })
  const lore: PreviewLoreRow[] = p.composed.lore.map((h: LoreHit): PreviewLoreRow => {
    const sent = SENT.includes(h.status)
    const own = h.text.length
    const real = sent || own > 0
    const guess = real ? undefined : o.loreChars?.(h.id)
    return {
      id: h.id, name: h.name, status: h.status, statusLabel: LORE_STATUS_LABEL[h.status], sent, adult: h.adult === true,
      chars: real ? own : guess ?? null, approx: guess !== undefined,
    }
  })
  const groups: PreviewGroupTotal[] = []
  for (const r of rows) {
    let g = groups.find((x) => x.group === r.group)
    if (!g) groups.push(g = { group: r.group, label: GROUP_LABEL[r.group], chars: 0, blocks: 0 })
    g.chars += r.chars
    g.blocks++
  }
  const sum = (f: (h: PreviewLoreRow) => boolean): number => lore.filter((h) => h.sent && f(h)).reduce((n, h) => n + (h.chars ?? 0), 0)
  const cityRow = rows.find((r) => r.id === 'city')
  const constant = sum((h) => h.status === 'constant' && !h.adult)
  const triggered = sum((h) => h.status === 'triggered')
  const adultConst = sum((h) => h.status === 'constant' && h.adult)
  const totalBudget = o.maxChars !== undefined && o.maxChars >= 0 ? Math.min(PROMPT_BUDGETS.total, o.maxChars) : PROMPT_BUDGETS.total
  const line = (id: PreviewBudget['id'], label: string, chars: number, budget: number): PreviewBudget => ({ id, label, chars, budget, over: chars > budget })
  const budgets: PreviewBudget[] = [
    line('city', '城市常駐', cityRow ? unwrap(cityRow.text, 'city').length : 0, PROMPT_BUDGETS.city),
    line('lore_constant', '其他常駐', constant, PROMPT_BUDGETS.constant),
    line('lore_triggered', '依區、依層與關鍵字', triggered, PROMPT_BUDGETS.triggered),
    line('lore_adult', '成人常駐', adultConst, PROMPT_BUDGETS.adult),
    line('lore_total', '世界書合計（不含成人常駐）', constant + triggered, totalBudget),
  ]
  const system = rows.filter((r) => r.where === 'system').reduce((n, r) => n + r.chars, 0)
  const messages = rows.filter((r) => r.where === 'messages').reduce((n, r) => n + r.chars, 0)
  const loreOff = o.loreOff === true
  return {
    task: p.task, target: p.target, adult: p.adult, rows, sceneRebuilt: p.composed.scene?.rebuilt === true, loreOff, ...(loreOff ? { loreOffLabel: LORE_OFF_LABEL } : {}),
    lore, groups, budgets, chars: { system, messages, total: system + messages }, hard: p.hard,
  }
}

/** 預覽時查沒送出去的世界書條目的原文字數：從內容登錄表讀 lore_entry 的 content（沒有就是 undefined）。 */
export function loreCharsOf(game: Game): (id: string) => number | undefined {
  return (id) => {
    const e = game.k.content.get('lore_entry', id) as { content?: unknown } | undefined
    return typeof e?.content === 'string' ? e.content.length : undefined
  }
}

/** 這個任務在提示詞組裡的世界書合計上限（tasks[鍵].lore.maxChars）。 */
function maxCharsOf(game: Game, p: PromptPreview, promptset: unknown): number | undefined {
  const set: unknown = promptset === undefined ? game.prompts.promptset : promptset
  const tasks = isRecord(set) ? set.tasks : undefined
  if (!isRecord(tasks)) return undefined
  for (const key of p.target === p.task ? [p.task] : [p.target, p.task]) {
    const t = tasks[key]
    const lore = isRecord(t) ? t.lore : undefined
    if (isRecord(lore) && typeof lore.maxChars === 'number') return lore.maxChars
  }
  return undefined
}

/**
 * 預覽一個任務：呼叫 game.prompts.preview（不送、不改狀態）再整理。build 丟錯（輸入不合這個任務）照樣丟出。
 * opts 同 game.prompts.preview：adult、promptset（還沒存的或另一組；null 是全部照預設）、previousError。
 */
export function buildPreview(game: Game, task: string, input: unknown, opts: PromptRunOpts = {}): PreviewView & { preview: PromptPreview } {
  const preview = game.prompts.preview(task, input, opts)
  const maxChars = maxCharsOf(game, preview, opts.promptset)
  const set: unknown = opts.promptset === undefined ? game.prompts.promptset : opts.promptset
  const loreOff = !taskLoreOf(set, preview.target, { defaults: game.prompts.defaults }).on
  return { ...previewView(preview, { loreChars: loreCharsOf(game), loreOff, ...(maxChars !== undefined ? { maxChars } : {}) }), preview }
}

/** 預覽看得出來的問題（只提醒）：城市常駐與世界書各段超過預算、有條目因為超出預算沒送。 */
export function previewProblems(view: PreviewView): PromptProblem[] {
  const out: PromptProblem[] = []
  for (const b of view.budgets) {
    if (!b.over) continue
    out.push({
      level: 'warning', code: 'over_budget', task: view.target, path: `preview.${b.id}`,
      message: `${b.label}有 ${b.chars} 字，超過 ${b.budget} 字的預算。${b.id === 'city' ? '城市常駐不會被截，請自己刪減。' : '超出的條目這一份請求不會送。'}`,
    })
  }
  for (const h of view.lore) {
    if (h.status === 'over_budget') {
      out.push({ level: 'warning', code: 'lore_over_budget', task: view.target, path: `preview.lore.${h.id}`, message: `世界書「${h.name}」超出預算，這一份請求不會送。` })
    }
  }
  return out
}
