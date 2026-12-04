import type { ChainTemplate, StepTemplate } from '@engine/src'

/**
 * 任務鏈的流程圖（AI 工坊的任務鏈分頁）：把引擎登記的模板（ChainTemplate）整理成流程圖要的樣子。
 * 只整理：誰接在誰後面、哪一步用哪個任務、條件與分支寫成一句話；程式、AI、套用三種步驟的分法是引擎的（StepTemplate.kind）。
 * deps 是依賴的步驟序號（從 1 起算），同一層（依賴都在前面）的步驟並排畫。
 */
export type StepKind = 'code' | 'ai' | 'wait' | 'apply'
export interface ChainStep {
  /** 節點上的名字 */
  n: string
  kind: StepKind
  /** AI 步驟用的任務（任務的 id；點它跳到任務頁） */
  task?: string
  deps: number[]
  /** 條件、分支、模式的一句話 */
  note?: string
  /** 引擎裡這一步的 id */
  id: string
}

/** 一步的一句話：條件（when）、分支（branch）、寫正文的模式（mode）。 */
function noteOf(s: StepTemplate): string | undefined {
  const parts: string[] = []
  if (s.when) parts.push(`條件：${s.when}`)
  if (s.branch) parts.push(`分支：${Object.entries(s.branch).map(([k, v]) => `${k} → ${v.join('、') || '（沒有）'}`).join('；')}`)
  if (s.mode) parts.push(`模式：${s.mode}`)
  return parts.length ? parts.join('。') : undefined
}

/** name：AI 步驟用的任務的名字（工坊傳 `(task) => ws.label(task).name`；沒給照任務 id）。 */
export function stepsOf(t: ChainTemplate, name: (task: string) => string = (task) => task): ChainStep[] {
  const index = new Map(t.steps.map((s, i) => [s.id, i + 1]))
  return t.steps.map((s): ChainStep => ({
    id: s.id,
    n: s.kind === 'ai' && s.task ? name(s.task) : s.kind === 'apply' ? '套用' : s.run ?? s.id,
    kind: s.kind,
    ...(s.task ? { task: s.task } : {}),
    deps: (s.needs ?? []).map((d) => index.get(d)).filter((d): d is number => d !== undefined),
    ...(noteOf(s) ? { note: noteOf(s) } : {}),
  }))
}

/** 流程圖的版面：每一步的層（依賴都在前一層以前）與在那一層的第幾個 */
export function chainLayout(steps: ChainStep[]) {
  const level: number[] = []
  steps.forEach((s, i) => { level[i] = s.deps.length ? Math.max(...s.deps.map((d) => (level[d - 1] ?? -1) + 1)) : 0 })
  const rowIn: number[] = []
  const count: Record<number, number> = {}
  steps.forEach((_, i) => { rowIn[i] = count[level[i]!] ?? 0; count[level[i]!] = rowIn[i]! + 1 })
  return { level, rowIn, cols: Math.max(0, ...level) + 1, rows: Math.max(1, ...Object.values(count)) }
}

/**
 * 引擎任務鏈的名字（只列已知的幾條；沒列的顯示引擎的 id）。
 * M7-deferred-entry 第 9 項：引擎的 ChainTemplate 只有 chain（id）、steps、hooks，沒有名字欄位，也沒有名字表可以讀，所以這張表還留在介面（見回報：要引擎補）。
 */
export const CHAIN_NAMES: Record<string, string> = {
  free_action: '自由行動', adult_action: '成人場景的一步', scene_round: '成人場景的一回合', battle_end: '戰鬥結束', narrated: '有正文的結果',
  narrated_gate: '有正文的結果（先判進不進場景）', part_unreg: '訂做零件',
}
export const chainName = (id: string): string => CHAIN_NAMES[id] ?? id

/** 這個任務被哪幾條鏈的哪幾步用到（任務頁的「用在哪」）。 */
export function usedIn(templates: readonly ChainTemplate[], task: string): Array<{ chain: string; steps: string[] }> {
  return templates
    .map((t) => ({ chain: t.chain, steps: t.steps.filter((s) => s.kind === 'ai' && s.task === task).map((s) => s.id) }))
    .filter((x) => x.steps.length > 0)
}
