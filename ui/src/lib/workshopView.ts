import type { Promptset, PromptProblem, PromptsCtx, PromptTargetInfo } from '@engine/src'
import { promptTree, targetLabel, taskIdOf } from '@engine/src'

/**
 * AI 工坊的整理（只整理，不寫規則）：左邊樹的分組與名字、檢查那一條要跳到哪一段、一組提示詞組的摘要。
 * 任務、文字槽與判讀的名字與分組是引擎給的（PromptsCtx.targets：任務的 TaskDef.name／group、功能登記的槽與判讀的 name；M7-engine-followups 第 10 項），
 * 這裡只轉成畫面要的樣子。引擎不認得的鍵照 id 顯示、歸到「其他」。
 */
export type TaskLabel = Pick<PromptTargetInfo, 'name' | 'group' | 'groupName'>

/** 提示詞組的鍵（任務 id、`text:<槽>`、`intent:<id>`）的名字與分組（引擎的 targetLabel）。 */
export const taskLabel = (ctx: Pick<PromptsCtx, 'targets'>, key: string): TaskLabel => targetLabel(ctx, key)

export interface TreeGroup { name: string; keys: string[] }

/** 左邊樹的分組（引擎的 promptTree：任務照分組、文字槽、判讀；通用的 text、intent 本身不列）。 */
export const treeGroups = (ctx: Pick<PromptsCtx, 'targets'>): TreeGroup[] => promptTree(ctx).map((g) => ({ name: g.name, keys: g.keys }))

/** 一個鍵的所有鍵（樹的順序）。 */
export const treeKeys = (ctx: Pick<PromptsCtx, 'targets'>): string[] => treeGroups(ctx).flatMap((g) => g.keys)

/** 左欄平常就看得到的任務（只是放在哪裡，不是規則）：玩家最常想改的幾個。其餘的在「進階」。 */
export const COMMON_TASKS: readonly string[] = ['narrate', 'judge', 'scene_turn', 'image_prompt']

/** 任務規則每一段的中文名；沒有名字的照代號顯示。 */
const SECTION_NAMES: Record<string, string> = {
  role: '角色', framework: '框架', execution: '執行', negative: '不要做', direction: '寫法指令', bystanders: '在場的人', scene: '場景', forced: '強制的情況',
  story: '玩家讀過的內容', next: '還沒發生的事', net: '網內的地點', stay: '沒有去成的地方', fixer: '中間人的名字', wear: '現在的穿著',
  places: '提到的地方', pronoun: '主角的人稱', goods: '物品與標價', outcomes: '每一種結果', general: '通則',
  outline: '大綱', plan: '系列大綱', nodes: '任務點', rewards: '報酬', series: '在系列裡的任務', person: '人物', events: '事件', rewrite: '重寫', adult: '成人場景', adult_person: '成人的人物',
}
export const sectionName = (section: string): string => SECTION_NAMES[section] ?? section

/** 這一組改過哪幾類（左欄的記號）：文風、共用的提示詞、世界書、生圖。任務另外照鍵算。 */
export function changedCats(set: Promptset): Set<TreeCat> {
  const has = (v: unknown): boolean => (Array.isArray(v) ? v.length > 0 : typeof v === 'object' && v !== null ? Object.keys(v).length > 0 : v !== undefined && v !== null)
  const out = new Set<TreeCat>()
  if (has(set.styles)) out.add('style')
  if ([set.hard, set.shared, set.vars, set.custom, set.regex, set.imported].some(has) || set.clean !== undefined) out.add('shared')
  if (has(set.lore)) out.add('lore')
  if (has(set.image)) out.add('image')
  return out
}

// ---- 共用的提示詞頁的分頁 ----
export type SharedSub = 'hard' | 'style' | 'blocks' | 'custom' | 'regex' | 'st'
export const SHARED_SUBS: Array<[SharedSub, string]> = [['hard', '硬規則'], ['style', '文風'], ['blocks', '共用區塊'], ['custom', '自訂條目'], ['regex', '正則與輸出清理'], ['st', '酒館預設']]

export type Cat = 'task' | 'chains' | 'shared' | 'lore' | 'image' | 'route' | 'usage' | 'log'
export const CAT_NAMES: Array<[Cat, string]> = [['task', '任務'], ['chains', '任務鏈'], ['shared', '共用的提示詞'], ['lore', '世界書'], ['image', '生圖'], ['route', '模型與路由'], ['usage', '用量'], ['log', '紀錄與回報']]

/** 左欄的一列：文風是「共用的提示詞」的一頁，單獨放一列 */
export type TreeCat = Exclude<Cat, 'task'> | 'style'
export const TREE_NAMES: Record<TreeCat, string> = { ...(Object.fromEntries(CAT_NAMES) as Record<Cat, string>), style: '文風' }
/** 平常看得到的，與收在「進階」裡的 */
export const TREE_TOP: readonly TreeCat[] = ['route', 'lore']
export const TREE_MORE: readonly TreeCat[] = ['shared', 'chains', 'image', 'usage', 'log']

/** 檢查的一條點下去要跳到哪裡（頁、任務、分頁，與要捲到的那一段的 DOM id）。 */
export interface Jump { cat: Cat | 'compare'; key?: string; sub?: SharedSub; focus?: string; side?: 'preview' | 'vars' | 'check' }

export const secId = (key: string, section: string): string => `sec-${key.replace(/[^A-Za-z0-9_-]/g, '_')}-${section}`
export const prePostId = (key: string, field: 'pre' | 'post'): string => `${field}-${key.replace(/[^A-Za-z0-9_-]/g, '_')}`

/** 檢查（或比較的一列）指到的位置。 */
export function jumpOf(p: Pick<PromptProblem, 'task' | 'section' | 'path'>, set: Promptset | null, ctx: Pick<PromptsCtx, 'tasks' | 'targets'>): Jump {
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
  if (path.startsWith('imported')) return { cat: 'shared', sub: 'st' }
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

/**
 * 「請 AI 看一下」的建議指到的那一塊（比較列的鍵：tasks.<鍵>.section.<段>、tasks.<鍵>.pre／post、shared.<區塊>、styles.<文風>.<欄>、custom.<條目>）跳到哪一段。
 * 認不得的鍵跳到「和預設比較」（那一頁照鍵列出每一塊）。
 */
export function jumpOfBlock(block: string): Jump {
  let m = /^tasks\.(.+)\.section\.([^.]+)$/.exec(block)
  if (m) return { cat: 'task', key: m[1]!, focus: secId(m[1]!, m[2]!) }
  m = /^tasks\.(.+)\.(pre|post)$/.exec(block)
  if (m) return { cat: 'task', key: m[1]!, focus: prePostId(m[1]!, m[2] as 'pre' | 'post') }
  m = /^shared\.(.+)$/.exec(block)
  if (m) return { cat: 'shared', sub: 'blocks', focus: `shared-${m[1]!}` }
  m = /^styles\.([^.]+)\./.exec(block)
  if (m) return { cat: 'shared', sub: 'style', focus: `style-${m[1]!}` }
  m = /^custom\.(.+)$/.exec(block)
  if (m) return { cat: 'shared', sub: 'custom', focus: `custom-${m[1]!}` }
  return { cat: 'compare' }
}
