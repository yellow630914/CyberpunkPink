// 系列設計師的整組檢查（規格 dev/work/quest-designer-v2.md 第 3.9 與第 9.2 節）：把組好的每一筆疊上世界試載入一次，錯誤分回大綱的哪一件。純函式，不跑 AI。
//
// 一筆載不進去，指到它的別筆也會跟著報「查不到」：那是連帶的，修好源頭就沒有了，不列也不回送。
// 每一條兩種寫法：line 給 AI（代號與稿的欄位），shown 給玩家（標題與中文欄位名）。

import type { WorldPack } from '../../../core'
import { clone } from '../../../core'
import { checkWorld, problemsOf } from '../../world/check'
import type { WorldContext, WorldProblem } from '../../world/types'
import { buildView, emptyPack, putEntry, replacePack } from '../../world/view'
import { deadFailEndings, designerErrorLines, withSuggestions } from '../problems'
import { SERIES_NEW_PERSON } from '../../../shell/ai/seriesDesigner'
import { assembleSeries } from './assemble'
import { itemOf, own, waitsForFail } from './common'
import { plainPersonPath } from './person'
import { reachNotes } from './reach'
import type { SeriesDesign, SeriesPackEntry, SeriesProblem } from './types'

type Lines = Pick<SeriesProblem, 'line' | 'shown'>

/** 一整個 id 出現在字裡（ev_x_e1 不算在 ev_x_e10 裡；旗標 s:<系列>:… 裡的系列 id 也不算）。 */
const wholeId = (id: string): RegExp => new RegExp(`(?<![A-Za-z0-9_.:-])${id.replace(/[.:]/g, '\\$&')}(?![A-Za-z0-9_-]|[.:][A-Za-z0-9_])`, 'g')

const FIELD_NAMES: Readonly<Record<string, string>> = {
  name: '標題', title: '標題', text: '正文', options: '選項', check: '檢定', need: '門檻', cast: '登場的人與場景的對象', adult_scene: '場景', circles: '對象',
  hint: '線索的一句話', where: '地點', block: '街區', marker: '設施', requires: '開始的條件', tags: '題材標籤', journal: '備忘錄', summary: '簡介',
  sections: '段落', members: '內容', start: '開頭', event: '事件', series: '系列', quest: '任務', lead: '線索',
}
const RESULT_NAMES: Readonly<Record<string, string>> = { success: '成功的結果', fail: '失敗的結果', any: '結果' }

/** 事件、線索、系列的路徑寫給玩家看：「選項 2 成功的結果第 1 項」。 */
const plainPath = (path: string): string => path
  .replace(/options\[(\d+)\]\.?/g, (_, i: string) => `選項 ${Number(i) + 1} `)
  .replace(/outcomes\.(success|fail|any)/g, (_, side: string) => RESULT_NAMES[side]!)
  .replace(/\.?\[(\d+)\]/g, (_, i: string) => `第 ${Number(i) + 1} 項`)
  .replace(/[A-Za-z_]+/g, (w) => own(FIELD_NAMES, w) ?? w)
  .replace(/\./g, ' ').trim()

/** 同一條路徑寫給 AI 看：換成它交的稿的欄位（稿沒有 outcomes 那一層，沒有檢定的結果寫在 success）。 */
const draftPath = (path: string): string => path.replace(/outcomes\.any/g, 'success').replace(/outcomes\./g, '').replace(/^cast$/, '登場的人加上場景的對象')

/** 拆成路徑與說明：試載入的訊息寫成「種類/id：路徑：說明」，欄位表的路徑另外給。 */
function splitProblem(p: WorldProblem, e: SeriesPackEntry): { path: string; msg: string } {
  const head = `${e.kind}/${e.entry.id}：`
  const msg = (p.msg.startsWith(head) ? p.msg.slice(head.length) : p.msg).replace(/\s*[\r\n]+\s*/g, ' ').trim()
  if (p.path !== '') return { path: p.path, msg }
  const m = /^([A-Za-z_][A-Za-z0-9_.[\]]*)(：| )(.+)$/s.exec(msg)
  return m ? { path: m[1]!, msg: m[3]! } : { path: '', msg }
}

export function checkSeries(ctx: WorldContext, packId: string, design: SeriesDesign): SeriesDesign {
  const d = clone(design)
  d.problems = []
  const view = buildView(ctx), { ids: madeIds, entries } = assembleSeries(view, d)
  if (entries.length === 0) return d
  let pack: WorldPack = ctx.packs.find((p) => p.id === packId) ?? emptyPack(packId)
  for (const e of entries) pack = putEntry(pack, e.kind, e.entry)
  const check = checkWorld({ ...ctx, packs: replacePack(ctx.packs, packId, pack) }, { schema: [packId] })

  const titleOf = (e: SeriesPackEntry): string => (e.kind === 'series' ? '整個系列' : `「${e.kind === 'npc' ? d.person!.name.trim() || '新的人' : itemOf(d, e.key!)?.title ?? ''}」`)
  const ids = entries.map((e) => ({ e, re: wholeId(e.entry.id) }))
  const mentions = (p: WorldProblem, self: SeriesPackEntry): SeriesPackEntry[] => ids.filter((x) => x.e !== self && p.msg.search(x.re) >= 0).map((x) => x.e)

  const rows = entries.flatMap((e) => problemsOf(check, packId, e.kind, e.entry.id).filter((p) => p.source !== 'pack' && p.code !== 'dead_fail').map((problem) => ({ e, problem, to: mentions(problem, e) })))
  // 源頭是自己有錯、沒有指到別筆的；指到源頭的、再指到那些的都是連帶
  const errors = rows.filter((r) => r.problem.level === 'error')
  const broken = new Set(errors.filter((r) => r.to.length === 0).map((r) => r.e))
  for (let grew = true; grew;) {
    grew = false
    for (const r of errors) if (!broken.has(r.e) && r.to.some((x) => broken.has(x))) { broken.add(r.e); grew = true }
  }

  const linesOf = (e: SeriesPackEntry, problem: WorldProblem): Lines => {
    const plain = (text: string): string => ids.reduce((s, x) => s.replace(new RegExp(`(?:(?:series|npc|quest|event|lead)/)?${x.re.source}`, 'g'), titleOf(x.e)), text)
    // 給 AI 的寫稿裡的代號：真的 id 它沒看過
    const person = ids.find((x) => x.e.kind === 'npc')
    const inDraft = (line: string): string => (person ? line.replace(person.re, SERIES_NEW_PERSON) : line)
    const quest = e.kind === 'quest' ? own(d.quests, e.key!) : undefined
    if (quest) {
      const { line, shown } = designerErrorLines([problem], { outline: quest.outline, catalog: d.catalog }, e.entry.id)[0]!
      return { line: inDraft(line), shown: `${titleOf(e)}${plain(shown)}` }
    }
    const { path, msg } = splitProblem(problem, e)
    const text = withSuggestions(msg, d.catalog)
    return {
      line: inDraft(`${e.kind === 'series' ? '系列' : e.kind === 'npc' ? '人物' : `事件 ${e.key}`}${path !== '' ? ` 的 ${draftPath(path)}` : ''}：${text}`),
      shown: `${titleOf(e)}${path !== '' ? (e.kind === 'npc' ? `的${plainPersonPath(path)}` : plainPath(path)) : ''}：${plain(text)}`,
    }
  }
  for (const { e, problem, to } of rows) {
    if (to.some((x) => broken.has(x))) continue
    // 指到別筆、那一筆卻沒有錯：是程式接錯，沒有哪一件可以改
    d.problems.push({ problem, key: problem.level === 'error' && to.length > 0 ? null : e.key, ...linesOf(e, problem) })
  }
  // 載得進去、可是失敗的結局走不到的任務：不連帶別筆，另外看
  for (const e of entries) {
    if (e.kind !== 'quest') continue
    for (const { problem, line, shown } of deadFailEndings(packId, e.entry, own(d.quests, e.key!)!, waitsForFail(d, e.key!))) d.problems.push({ problem, key: e.key, line, shown: `${titleOf(e)}${shown}` })
  }
  // 接不下去的、好感不夠的：只提醒，不擋也不回送
  d.problems.push(...reachNotes(view, d, madeIds, entries, packId))
  // 整個包或整個世界載不進去：不是哪一件的錯，各說一次
  for (const problem of check.problems) {
    if (problem.kind === undefined && (problem.source === 'world' || (problem.source === 'pack' && problem.pack === packId))) d.problems.push({ problem, key: null, line: problem.msg, shown: problem.msg })
  }
  return d
}

/** 事件由程式寫的格子（標題、時機、地點、先後在大綱改）：出錯時重寫這件事件也修不好。 */
const WIRED = ['id', 'name', 'scope', 'triggers', 'where', 'requires', 'guarantee_once', 'weight', 'tags']

/** 這件事件的這一條錯，AI 重寫稿就修得好嗎：線索只有那一句話是它寫的。 */
export function eventFixable(p: SeriesProblem): boolean {
  if (p.problem.level !== 'error') return false
  const path = p.problem.path !== '' ? p.problem.path : p.problem.msg.replace(/^[a-z_]+\/[^：]+：/, '')
  const field = /^[A-Za-z_]+/.exec(path)?.[0] ?? ''
  return p.problem.kind === 'lead' ? field === 'hint' : !WIRED.includes(field)
}
