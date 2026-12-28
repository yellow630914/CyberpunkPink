// 任務設計師（dev/adr/0125 決定第 5 節；QD-2）：整條試載入的錯誤照路徑歸回階段，寫成一條一句的白話。純函式。

import type { ContentEntry } from '../../core'
import { isRecord } from '../../core'
import type { DesignerCatalog, DesignerRow, DesignerStage } from '../../shell/ai/questDesigner'
import { DESIGNER_SUGGEST, nearestIds } from '../../shell/ai/questDesigner'
import { checkEntryInPack } from '../world/check'
import type { WorldContext, WorldProblem } from '../world/types'
import type { DesignerProblem, QuestDesign } from './types'

type Design = Pick<QuestDesign, 'outline' | 'catalog'>

/** 把路徑拆成段（`nodes[1].options[0].check` → nodes、[1]、options、[0]、check）。 */
const segmentsOf = (path: string): string[] => path.match(/[A-Za-z_][A-Za-z0-9_]*|\[\d+\]/g) ?? []

/**
 * 這條路徑歸哪一階段（null 是程式寫的欄位，或對不到）。照順序看，先對到的算：
 * ①requires、set_flags、complete，或頂層的 tags、line → null；②effects、xp、reward → 報酬；③nodes[i].at、nodes[i].title（任務點的名字是大綱的 title）→ 大綱；
 * ④nodes[i] 底下的其他欄位 → 任務點；⑤start、endings、title、summary、id → 大綱；⑥都對不到 → null。
 */
export function stageOfPath(path: string): DesignerStage | null {
  const seg = segmentsOf(path)
  if (seg.some((s) => s === 'requires' || s === 'set_flags' || s === 'complete')) return null
  if (seg[0] === 'tags' || seg[0] === 'line') return null
  if (seg.some((s) => s === 'effects' || s === 'xp' || s === 'reward')) return 'rewards'
  if (seg[0] === 'nodes' && /^\[\d+\]$/.test(seg[1] ?? '')) return seg[2] === 'at' || seg[2] === 'title' ? 'outline' : 'nodes'
  if (seg[0] === 'start' || seg[0] === 'endings' || seg[0] === 'title' || seg[0] === 'summary' || seg[0] === 'id') return 'outline'
  return null
}

// ---- 「查不到」後面附目錄裡最像的幾個（nearestIds 是 shell 匯出的，階段內的錯誤也用同一個）----

const GROUP_OF_NOUN: Readonly<Record<string, keyof DesignerCatalog>> = {
  人: 'npcs', NPC: 'npcs', 街區: 'blocks', 區: 'districts', 要地: 'sites', 敵人: 'enemies',
  戰敗事件: 'defeats', 基本功: 'skills', 物品: 'items', 勢力: 'factions',
}
const NOUNS = Object.keys(GROUP_OF_NOUN).sort((a, b) => b.length - a.length).join('|')
const NOT_FOUND = new RegExp(`查不到(${NOUNS}) ([^\\s；（）：，。]+)`)
const ITEM_NOT_FOUND = /(物品) ([^\s；（）：，。]+) 查不到/

export function withSuggestions(text: string, catalog: DesignerCatalog): string {
  const m = NOT_FOUND.exec(text) ?? ITEM_NOT_FOUND.exec(text)
  if (!m) return text
  const rows = catalog[GROUP_OF_NOUN[m[1]!]!] as readonly DesignerRow[] | undefined
  if (!Array.isArray(rows) || rows.length === 0) return text
  const near = nearestIds(m[2]!, rows, DESIGNER_SUGGEST).map((r) => (r.name === '' || r.name === r.id ? r.id : `${r.id}（${r.name}）`))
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
function humanPath(path: string, design: Pick<QuestDesign, 'outline'>): string {
  const keys = design.outline?.beats.map((b) => b.key) ?? []
  return path
    .replace(/nodes\[(\d+)\]/g, (_, i: string) => `任務點「${keys[Number(i)] ?? `第 ${Number(i) + 1} 個`}」`)
    .replace(/\.?options\[(\d+)\]/g, (_, j: string) => ` 第 ${Number(j) + 1} 個選項`)
    .replace(/」\./g, '」 ')
    .replace(/選項\./g, '選項 ')
}

const FIELD_NAMES: Readonly<Record<string, string>> = {
  title: '標題', at: '地點', text: '文字', kind: '種類', check: '檢定', skill: '基本功', dc: '難度', options: '選項', option: '選項',
  effects: '效果', reward: '報酬', xp: '經驗', summary: '摘要', start: '開頭', endings: '結局', gist: '要做什麼', place: '地點',
  facility: '設施', combat: '戰鬥', enemies: '敵人', success: '成功', failure: '失敗', next: '下一步', after: '前面的點', ends: '之後', fail_ends: '失敗之後',
}

/** 給玩家看的路徑（QD-8）：任務點寫成它的標題（沒有標題寫「第 n 點」）、欄位名換成中文；不出現 key 代號與英文欄位名。 */
function plainPath(path: string, design: Pick<QuestDesign, 'outline'>): string {
  const beats = design.outline?.beats ?? []
  return path
    .replace(/nodes\[(\d+)\]/g, (_, i: string) => {
      const t = beats[Number(i)]?.title.trim() ?? ''
      return t === '' ? `第 ${Number(i) + 1} 點` : `第 ${Number(i) + 1} 點「${t}」`
    })
    .replace(/\.?options\[(\d+)\]/g, (_, j: string) => ` 第 ${Number(j) + 1} 個選項`)
    .replace(/endings\[(\d+)\]/g, (_, i: string) => { const t = design.outline?.endings?.[Number(i)]?.title.trim() ?? ''; return t === '' ? `第 ${Number(i) + 1} 個結局` : `結局「${t}」` })
    .replace(/\.?effects\[(\d+)\]/g, (_, i: string) => ` 第 ${Number(i) + 1} 項`)
    .replace(/[A-Za-z_][A-Za-z0-9_]*/g, (w) => FIELD_NAMES[w] ?? w)
    .replace(/」\./g, '」 ')
    .replace(/(點|選項)\./g, '$1 ')
    .replace(/\.(?=\S)/g, ' ')
}

/** 每一條 WorldProblem 變成 { problem, stage, line }（一條一句、不換行）。 */
export function designerErrorLines(problems: readonly WorldProblem[], design: Design, questId: string): DesignerProblem[] {
  return problems.map((problem) => {
    const { path, msg } = splitMsg(problem, questId)
    const where = path === '' ? '' : `${humanPath(path, design)}：`
    const text = withSuggestions(`${where}${msg}`, design.catalog)
    const plain = withSuggestions(`${path === '' ? '' : `${plainPath(path, design)}：`}${msg}`, design.catalog)
    const one = (t: string): string => t.replace(/\s*[\r\n]+\s*/g, ' ').trim()
    return { problem, stage: stageOfPath(path), line: one(text), shown: one(plain) }
  })
}

// ---- 走不到的失敗結局 ----

type Rec = Record<string, unknown>
const recs = (v: unknown): Rec[] => (Array.isArray(v) ? v.filter(isRecord) : [])
const endOf = (side: unknown): unknown => (isRecord(side) ? side.complete : undefined)

/**
 * 沒有任何任務點走得到的失敗結局（AI 把每一點的失敗都寫成往下走）。看接好線的 quest，不看稿的 fail_ends：最後幾點沒寫的，程式已經接到結局了。
 * needed 是有別件接在這條任務失敗之後：一個失敗的結局都走不到就是錯（只列第一個，改好一個就夠）；其他情況只提醒。
 * 每一條指到一個改得動的地方：最後一個失敗了還往下走（或可以再試）的檢定或戰鬥；沒有就是最後一個選擇任務點的最後一個選項；全是劇情的歸到大綱。
 */
export function deadFailEndings(packId: string, quest: ContentEntry, design: Pick<QuestDesign, 'outline'>, needed: boolean): DesignerProblem[] {
  const nodes = recs(quest.nodes)
  const sites = nodes.flatMap((n, i) => {
    const options = recs(n.options)
    return options.length > 0 ? options.map((o, j) => ({ path: `nodes[${i}].options[${j}]`, at: o, option: true })) : [{ path: `nodes[${i}]`, at: n, option: false }]
  })
  const risky = sites.filter((s) => s.at.check !== undefined || s.at.combat !== undefined)
  const reached = new Set([...sites.map((s) => endOf(s.at.success)), ...risky.map((s) => endOf(s.at.fail))])
  const failed = recs(quest.endings).filter((e) => e.failed === true)
  const dead = failed.filter((e) => !reached.has(e.id))
  const error = needed && dead.length === failed.length
  const fail = risky.filter((s) => endOf(s.at.fail) === undefined).at(-1) ?? risky.at(-1), pick = sites.filter((s) => s.option).at(-1)

  return (error ? dead.slice(0, 1) : dead).map((e): DesignerProblem => {
    const id = String(e.id), title = String(e.title ?? '') || id
    const why = `沒有任何任務點走得到${error ? '，系列裡接在這條任務失敗之後的永遠不會開' : ''}`
    const at = fail ? { path: `${fail.path}.fail_ends`, ai: `把這裡的 fail_ends 寫成 ${id}，fail 寫一句失敗了怎麼樣`, player: '這裡失敗之後改成走到它' }
      : pick ? { path: `${pick.path}.ends`, ai: `把這裡的 ends 寫成 ${id}，success 照這個結局寫`, player: '這裡選了之後改成走到它' }
        : { path: `endings[${recs(quest.endings).indexOf(e)}]`, ai: '把後面的一個任務點的 kind 改成 check、combat 或 choice，才失敗得了', player: '每一點都只有劇情，要有一點會失敗' }
    const shown = `${plainPath(at.path, design)}：失敗的結局「${title}」${why}。${at.player}。`
    return {
      problem: { level: error ? 'error' : 'warning', source: error ? 'load' : 'warning', path: at.path, msg: shown, kind: 'quest', id: String(quest.id), pack: packId },
      stage: fail || pick ? 'nodes' : 'outline', line: `${humanPath(at.path, design)}：失敗的結局 ${id} ${why}。${at.ai}。`, shown,
    }
  })
}

/** 整條檢查：checkEntryInPack 的 self 交給 designerErrorLines（錯誤與警告都在），加上走不到的失敗結局。 */
export function designerProblems(ctx: WorldContext, packId: string, quest: ContentEntry, design: Design & Pick<QuestDesign, 'needsFail'>): DesignerProblem[] {
  return [
    ...designerErrorLines(checkEntryInPack(ctx, packId, 'quest', quest).self, design, String(quest.id)),
    ...deadFailEndings(packId, quest, design, design.needsFail === true),
  ]
}
