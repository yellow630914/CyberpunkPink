import type { Promptset, PromptProblem, PromptsCtx } from '@engine/src'
import { taskIdOf } from '@engine/src'

/**
 * AI 工坊的整理（只整理，不寫規則）：左邊樹的分組與名字、檢查那一條要跳到哪一段、一組提示詞組的摘要。
 * 任務、文字槽與判讀有哪些是引擎登記的（PromptsCtx）；這裡只加畫面上的中文名字與分組。
 * 名字表之外的 id 照引擎的 id 顯示、歸到「其他」（引擎還沒有給任務與槽的名字，見工單回報）。
 */
export interface TaskLabel { name: string; group: string }

const G_TURN = '每一回合', G_ADULT = '成人場景', G_ON_DEMAND = '按需', G_TOOLS = '工具類'

/** 任務的名字與分組（AI_TASKS 第 4 節的分法）。 */
export const TASK_LABELS: Record<string, TaskLabel> = {
  judge: { name: '判定', group: G_TURN }, narrate: { name: '寫正文', group: G_TURN }, polish: { name: '潤色', group: G_TURN },
  reward: { name: '算回報', group: G_TURN }, relate: { name: '算關係', group: G_TURN },
  scene_gate: { name: '進不進場景', group: G_ADULT }, scene_turn: { name: '對方的行動', group: G_ADULT }, scene_talk: { name: '說話的判定', group: G_ADULT },
  sex_record: { name: '算性經歷', group: G_ADULT }, sink: { name: '算沉溺', group: G_ADULT }, tendency: { name: '算傾向', group: G_ADULT },
  design_part: { name: '訂做零件', group: G_ON_DEMAND },
  image_prompt: { name: '生成立繪、紀錄插圖', group: G_TOOLS }, storyboard: { name: '紀錄插圖的分鏡', group: G_TOOLS },
  prompt_review: { name: '請 AI 看一下', group: G_TOOLS }, connection_test: { name: '連線測試', group: G_TOOLS }, quest_designer: { name: '特殊任務生成', group: G_TOOLS },
}

/** 文字槽與判讀的名字（槽的 id → 名字）。 */
export const SLOT_NAMES: Record<string, string> = {
  stream_goal: '直播目標的說法', stream_chat: '彈幕', footage_caption: '素材的標題', clip_caption: '剪片的標題', post_text: '貼文', feed_text: '動態牆',
  pr_line: '對手的一句說法', auction_cert: '拍賣的鑑定書', auction_patter: '拍賣的口白',
}
export const INTENT_NAMES: Record<string, string> = { live_plan: '開播的判讀', cut_angle: '剪片的角度', pr_move: '對手的行動計畫' }

export const GROUP_SLOTS = '文字槽', GROUP_INTENTS = '判讀', GROUP_OTHER = '其他'

/** 提示詞組的鍵（任務 id、`text:<槽>`、`intent:<id>`）的名字與分組。 */
export function taskLabel(key: string): TaskLabel {
  const i = key.indexOf(':')
  if (i >= 0) {
    const head = key.slice(0, i), rest = key.slice(i + 1)
    if (head === 'text') return { name: SLOT_NAMES[rest] ?? rest, group: GROUP_SLOTS }
    if (head === 'intent') return { name: INTENT_NAMES[rest] ?? rest, group: GROUP_INTENTS }
  }
  return TASK_LABELS[key] ?? { name: key, group: GROUP_OTHER }
}

export interface TreeGroup { name: string; keys: string[] }

/** 左邊樹的分組：引擎登記的任務（照分組排）、文字槽、判讀。`text` 與 `intent` 兩個通用任務本身不列，由底下的槽與判讀代表。 */
export function treeGroups(ctx: Pick<PromptsCtx, 'tasks' | 'textSlots' | 'intents'>): TreeGroup[] {
  const order = [G_TURN, G_ADULT, G_ON_DEMAND, G_TOOLS, GROUP_OTHER]
  const buckets = new Map<string, string[]>(order.map((g) => [g, []]))
  for (const id of ctx.tasks.keys()) {
    if (id === 'text' || id === 'intent') continue
    buckets.get(taskLabel(id).group)!.push(id)
  }
  const out: TreeGroup[] = order.map((name) => ({ name, keys: buckets.get(name)! })).filter((g) => g.keys.length > 0)
  if (ctx.tasks.has('text') && ctx.textSlots.length) out.push({ name: GROUP_SLOTS, keys: ctx.textSlots.map((s) => `text:${s}`) })
  if (ctx.tasks.has('intent') && ctx.intents.length) out.push({ name: GROUP_INTENTS, keys: ctx.intents.map((s) => `intent:${s}`) })
  return out
}

/** 一個鍵的所有鍵（樹的順序）。 */
export const treeKeys = (ctx: Pick<PromptsCtx, 'tasks' | 'textSlots' | 'intents'>): string[] => treeGroups(ctx).flatMap((g) => g.keys)

// ---- 共用的提示詞頁的分頁 ----
export type SharedSub = 'hard' | 'style' | 'blocks' | 'custom' | 'regex'
export const SHARED_SUBS: Array<[SharedSub, string]> = [['hard', '硬規則'], ['style', '文風'], ['blocks', '共用區塊'], ['custom', '自訂條目'], ['regex', '正則與輸出清理']]

export type Cat = 'task' | 'chains' | 'shared' | 'lore' | 'image' | 'route' | 'log'
export const CAT_NAMES: Array<[Cat, string]> = [['task', '任務'], ['chains', '任務鏈'], ['shared', '共用的提示詞'], ['lore', '世界書'], ['image', '生圖'], ['route', '模型與路由'], ['log', '紀錄與回報']]

/** 檢查的一條點下去要跳到哪裡（頁、任務、分頁，與要捲到的那一段的 DOM id）。 */
export interface Jump { cat: Cat | 'compare'; key?: string; sub?: SharedSub; focus?: string; side?: 'preview' | 'vars' | 'check' }

export const secId = (key: string, section: string): string => `sec-${key.replace(/[^A-Za-z0-9_-]/g, '_')}-${section}`
export const prePostId = (key: string, field: 'pre' | 'post'): string => `${field}-${key.replace(/[^A-Za-z0-9_-]/g, '_')}`

/** 檢查（或比較的一列）指到的位置。 */
export function jumpOf(p: Pick<PromptProblem, 'task' | 'section' | 'path'>, set: Promptset | null, ctx: Pick<PromptsCtx, 'tasks' | 'textSlots' | 'intents'>): Jump {
  const path = p.path
  if (path.startsWith('preview.')) return { cat: 'task', side: 'preview' }
  if (path.startsWith('hard.') || path === 'hard') return { cat: 'shared', sub: 'hard', focus: 'hard-switches' }
  if (path.startsWith('styles[')) return { cat: 'shared', sub: 'style', ...(p.section ? { focus: `style-${p.section}` } : {}) }
  if (path.startsWith('shared.') || path.startsWith('vars.')) return { cat: 'shared', sub: 'blocks', ...(p.section ? { focus: `shared-${p.section}` } : {}) }
  if (path.startsWith('regex[')) {
    const i = Number(/\[(\d+)\]/.exec(path)?.[1])
    const id = set?.regex[i]?.id
    return { cat: 'shared', sub: 'regex', ...(id ? { focus: `regex-${id}` } : {}) }
  }
  if (path.startsWith('clean')) return { cat: 'shared', sub: 'regex', focus: 'clean-list' }
  if (path.startsWith('custom[') && !p.task) {
    const i = Number(/\[(\d+)\]/.exec(path)?.[1])
    const id = p.section ?? set?.custom[i]?.id
    return { cat: 'shared', sub: 'custom', ...(id ? { focus: `custom-${id}` } : {}) }
  }
  if (p.task) {
    const known = ctx.tasks.has(taskIdOf(p.task)) && (treeKeys(ctx).includes(p.task))
    const field = /\.(pre|post)$/.exec(path)?.[1] as 'pre' | 'post' | undefined
    return {
      cat: 'task', ...(known ? { key: p.task } : {}),
      ...(field ? { focus: prePostId(p.task, field) } : p.section ? { focus: secId(p.task, p.section) } : {}),
    }
  }
  if (path === 'basedOn') return { cat: 'compare' }
  return { cat: 'task' }
}

/** 檢查的等級名字。 */
export const LEVEL_NAME = { error: '錯誤', warning: '警告', info: '提醒' } as const

/** 匯出檔的檔名（提示詞組的名字去掉不能放在檔名裡的字）。 */
export const exportFileName = (name: string): string => `${name.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || 'promptset'}.cpp-promptset.json`

/** 一組存在瀏覽器的提示詞組，在清單上的一行。 */
export interface SetRow { id: string; name: string; basedOn: string; changed: number; active: boolean; savedAt: string }
