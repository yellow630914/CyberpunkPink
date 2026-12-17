// 任務設計師（dev/adr/0125 決定第 5 節；QD-2）：整條試載入的錯誤照路徑歸回階段，寫成一條一句的白話。純函式。

import type { ContentEntry } from '../../core'
import type { DesignerCatalog, DesignerRow, DesignerStage } from '../../shell/ai/questDesigner'
import { DESIGNER_SUGGEST } from '../../shell/ai/questDesigner'
import { checkEntryInPack } from '../world/check'
import type { WorldContext, WorldProblem } from '../world/types'
import type { DesignerProblem, QuestDesign } from './types'

type Design = Pick<QuestDesign, 'outline' | 'catalog'>

/** 把路徑拆成段（`nodes[1].options[0].check` → nodes、[1]、options、[0]、check）。 */
const segmentsOf = (path: string): string[] => path.match(/[A-Za-z_][A-Za-z0-9_]*|\[\d+\]/g) ?? []

/**
 * 這條路徑歸哪一階段（null 是程式寫的欄位，或對不到）。照順序看，先對到的算：
 * ①requires、set_flags、complete，或頂層的 tags、line → null；②effects、xp、reward → 報酬；③nodes[i].at → 大綱；
 * ④nodes[i] 底下的其他欄位 → 任務點；⑤start、endings、title、summary、id → 大綱；⑥都對不到 → null。
 */
export function stageOfPath(path: string): DesignerStage | null {
  const seg = segmentsOf(path)
  if (seg.some((s) => s === 'requires' || s === 'set_flags' || s === 'complete')) return null
  if (seg[0] === 'tags' || seg[0] === 'line') return null
  if (seg.some((s) => s === 'effects' || s === 'xp' || s === 'reward')) return 'rewards'
  if (seg[0] === 'nodes' && /^\[\d+\]$/.test(seg[1] ?? '')) return seg[2] === 'at' ? 'outline' : 'nodes'
  if (seg[0] === 'start' || seg[0] === 'endings' || seg[0] === 'title' || seg[0] === 'summary' || seg[0] === 'id') return 'outline'
  return null
}

// ---- 「查不到」後面附目錄裡最像的幾個 ----
// 暫時自己寫一份：QD-1 的 shell/ai/questDesigner.ts 會匯出 nearestIds（階段內的錯誤也用）；合併後換成 import 它。

function distance(a: string, b: string): number {
  const x = [...a.toLowerCase()]
  const y = [...b.toLowerCase()]
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j)
  for (let i = 1; i <= x.length; i++) {
    const cur = [i]
    for (let j = 1; j <= y.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[y.length]!
}

function nearest(word: string, rows: readonly DesignerRow[], n: number): DesignerRow[] {
  const w = word.toLowerCase()
  const score = (r: DesignerRow): number => (r.id.toLowerCase() === w || r.name.toLowerCase() === w ? -1 : Math.min(distance(word, r.id), distance(word, r.name)))
  return rows
    .map((r) => ({ r, s: score(r) }))
    .sort((a, b) => a.s - b.s || (a.r.id < b.r.id ? -1 : a.r.id > b.r.id ? 1 : 0))
    .slice(0, n)
    .map((x) => x.r)
}

const GROUP_OF_NOUN: Readonly<Record<string, keyof DesignerCatalog>> = {
  人: 'npcs', NPC: 'npcs', 街區: 'blocks', 區: 'districts', 要地: 'sites', 敵人: 'enemies',
  戰敗事件: 'defeats', 基本功: 'skills', 物品: 'items', 勢力: 'factions',
}
const NOUNS = Object.keys(GROUP_OF_NOUN).sort((a, b) => b.length - a.length).join('|')
const NOT_FOUND = new RegExp(`查不到(${NOUNS}) ([^\\s；（）：，。]+)`)
const ITEM_NOT_FOUND = /(物品) ([^\s；（）：，。]+) 查不到/

function withSuggestions(text: string, catalog: DesignerCatalog): string {
  const m = NOT_FOUND.exec(text) ?? ITEM_NOT_FOUND.exec(text)
  if (!m) return text
  const rows = catalog[GROUP_OF_NOUN[m[1]!]!] as readonly DesignerRow[] | undefined
  if (!Array.isArray(rows) || rows.length === 0) return text
  const near = nearest(m[2]!, rows, DESIGNER_SUGGEST).map((r) => (r.name === '' || r.name === r.id ? r.id : `${r.id}（${r.name}）`))
  if (near.length === 0) return text
  const at = m.index + m[0].length
  return `${text.slice(0, at)}；可以用：${near.join('、')}${text.slice(at)}`
}

/** 路徑與字頭：path 不空就用它；空的從 msg 的字頭「quest/<id>：<路徑>：」取。回傳拿掉字頭的 msg。 */
function splitMsg(p: WorldProblem, questId: string): { path: string; msg: string } {
  let msg = p.msg
  const head = `quest/${questId}：`
  if (msg.startsWith(head)) msg = msg.slice(head.length)
  if (p.path !== '') {
    if (msg.startsWith(`${p.path}：`)) msg = msg.slice(p.path.length + 1)
    return { path: p.path, msg }
  }
  const m = /^([A-Za-z_][A-Za-z0-9_.[\]]*)：(.*)$/s.exec(msg)
  return m ? { path: m[1]!, msg: m[2]! } : { path: '', msg }
}

/** 路徑寫成白話：nodes[i] → 任務點「<大綱第 i 個 beat 的 key>」；options[j] → 第 j+1 個選項。 */
function humanPath(path: string, design: Design): string {
  const keys = design.outline?.beats.map((b) => b.key) ?? []
  return path
    .replace(/nodes\[(\d+)\]/g, (_, i: string) => `任務點「${keys[Number(i)] ?? `第 ${Number(i) + 1} 個`}」`)
    .replace(/\.?options\[(\d+)\]/g, (_, j: string) => ` 第 ${Number(j) + 1} 個選項`)
    .replace(/」\./g, '」 ')
    .replace(/選項\./g, '選項 ')
}

/** 每一條 WorldProblem 變成 { problem, stage, line }（一條一句、不換行）。 */
export function designerErrorLines(problems: readonly WorldProblem[], design: Design, questId: string): DesignerProblem[] {
  return problems.map((problem) => {
    const { path, msg } = splitMsg(problem, questId)
    const where = path === '' ? '' : `${humanPath(path, design)}：`
    const text = withSuggestions(`${where}${msg}`, design.catalog)
    return { problem, stage: stageOfPath(path), line: text.replace(/\s*[\r\n]+\s*/g, ' ').trim() }
  })
}

/** 整條檢查：checkEntryInPack 的 self 交給 designerErrorLines（錯誤與警告都在）。 */
export function designerProblems(ctx: WorldContext, packId: string, quest: ContentEntry, design: Design): DesignerProblem[] {
  return designerErrorLines(checkEntryInPack(ctx, packId, 'quest', quest).self, design, String(quest.id))
}
